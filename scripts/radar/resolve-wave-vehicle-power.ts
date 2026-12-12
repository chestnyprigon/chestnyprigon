import { createHash } from "node:crypto";
import path from "node:path";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { screenStaging } from "../encar/staging-gate";
import { vehiclePowerRecordIssue } from "../encar/vehicle-power-gate";

config({ path: path.resolve(process.cwd(), ".env.local"), quiet: true });

const RUN_ID = process.argv.find((arg) => arg.startsWith("--run-id="))?.slice(9)?.trim();
const WAVE_NUMBER = Number(process.argv.find((arg) => arg.startsWith("--wave-number="))?.slice(14));
const CONCURRENCY = Number(process.argv.find((arg) => arg.startsWith("--concurrency="))?.slice(14) ?? 2);
const REFRESH_RESOLVED_IDS = new Set((process.argv.find((arg) => arg.startsWith("--refresh-resolved-ids="))?.slice(23) ?? "")
  .split(",").map((id) => id.trim()).filter(Boolean));
const BASE = process.env.VEHICLE_POWER_API_BASE_URL?.trim().replace(/\/+$/, "");
const TOKEN = process.env.VEHICLE_POWER_RESOLVE_TOKEN?.trim();
function required(value: string | undefined, name: string) {
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function powertrainFor(fuel: string, hybrid: boolean, typeHint = "") {
  const value = `${fuel} ${typeHint}`.toLowerCase();
  // Volvo B5/B6 badges denote 48V mild-hybrid trims even when Encar labels
  // the fuel as gasoline only.
  if (/volvo.{0,24}\bb[56]\b/u.test(value)) return "hybrid_parallel";
  // Match HEV/PHEV as standalone markers. An unbounded `hev` also matches
  // inside "Chevrolet", incorrectly classifying every Chevrolet as a hybrid.
  if (hybrid || /hybrid|(?:^|[^\p{L}\p{N}])(?:hev|phev)(?:$|[^\p{L}\p{N}])|하이브리드|가솔린\s*\+\s*전기|디젤\s*\+\s*전기/u.test(value)) {
    // An Encar trim such as "1.8 E" followed by Korean "하이브리드" is not
    // proof of a plug-in hybrid. Require explicit PHEV/plug-in or English E-Hybrid.
    if (/phev|plug[ -]?in|플러그인|(?:^|[^\p{L}\p{N}])e[- ]?hybrid(?:$|[^\p{L}\p{N}])|(?:^|[^\p{L}\p{N}])e[- ]?performance(?:$|[^\p{L}\p{N}])/u.test(value)
        || /\bbmw\b.{0,32}\b(?:225e|330e|530e|745e|745le|m5)\b/u.test(value)
        // These Encar trims name Mercedes plug-in models by their e suffix,
        // without spelling out PHEV/plug-in in the fuel or badge fields.
        || /\b(?:gle|glc|e|c|s)\s*\d{3}e\b/u.test(value)
        || /volvo.{0,16}\bt8\b/u.test(value)) return "hybrid_phev";
    if (/series|sequential|range[ -]?extender|직렬/u.test(value)) return "hybrid_sequential";
    return "hybrid_parallel";
  }
  if (/electric|전기|\bev\b/u.test(value)) return "electric";
  return "ice";
}
function tksUsable(power: Record<string, unknown>) {
  const propulsion = String(power.propulsion ?? "");
  const measurements = Array.isArray(power.measurements) ? power.measurements as Array<Record<string, unknown>> : [];
  const has = (basis: string) => measurements.some((item) => item.basis === basis
    && typeof item.kw === "number" && Number.isFinite(item.kw) && Number(item.kw) > 0);
  if (propulsion === "ice") return has("combustion_rated");
  if (propulsion === "electric" || propulsion === "hybrid_sequential") return has("electric_30min");
  if (propulsion === "hybrid_parallel" || propulsion === "hybrid_phev") return has("combustion_rated") && has("electric_30min");
  return false;
}

async function main() {
  const runId = required(RUN_ID, "--run-id");
  if (!Number.isInteger(WAVE_NUMBER) || WAVE_NUMBER < 1) throw new Error("Pass a positive --wave-number");
  if (!Number.isInteger(CONCURRENCY) || CONCURRENCY < 1 || CONCURRENCY > 3) throw new Error("--concurrency must be 1..3");
  required(BASE, "VEHICLE_POWER_API_BASE_URL");
  required(TOKEN, "VEHICLE_POWER_RESOLVE_TOKEN");
  const db = createClient(required(process.env.NEXT_PUBLIC_SUPABASE_URL, "NEXT_PUBLIC_SUPABASE_URL"),
    required(process.env.SUPABASE_SERVICE_ROLE_KEY, "SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  const [runResult, waveResult] = await Promise.all([
    db.from("chestny_enrichment_runs").select("id,status,rules").eq("id", runId).single(),
    db.from("chestny_enrichment_waves").select("id,wave_number,status").eq("run_id", runId).eq("wave_number", WAVE_NUMBER).single(),
  ]);
  if (runResult.error) throw new Error(`Could not read run: ${runResult.error.message}`);
  if (waveResult.error) throw new Error(`Could not read wave: ${waveResult.error.message}`);
  const runData = runResult.data;
  const waveData = waveResult.data;
  if (!runData || !waveData) throw new Error("Run or wave was not found");
  if (record(runData.rules).powerGate !== "vehicle_power_required") throw new Error("Run is not configured with the Vehicle Power publication gate");
  if (!["screening", "ready", "completed"].includes(waveData.status)) throw new Error(`Wave ${WAVE_NUMBER} has not completed screening`);

  const queue = await db.from("chestny_enrichment_queue").select("source_listing_id,status")
    .eq("run_id", runId).eq("wave_id", waveData.id).eq("status", "succeeded");
  if (queue.error) throw new Error(`Could not read screened wave candidates: ${queue.error.message}`);
  const ids = (queue.data ?? []).map((item) => String(item.source_listing_id));
  const stageRows: Array<Record<string, unknown>> = [];
  for (let i = 0; i < ids.length; i += 25) {
    const stage = await db.from("chestny_catalog_staging")
      .select("source_listing_id,source_url,candidate_snapshot,encar_payload,image_urls,report_status,enrichment_status,updated_at")
      .in("source_listing_id", ids.slice(i, i + 25));
    if (stage.error) throw new Error(`Could not read staged vehicles: ${stage.error.message}`);
    stageRows.push(...(stage.data ?? []));
  }
  const eligible = stageRows.map((row) => ({ row, screened: screenStaging(row) }))
    .filter(({ screened }) => screened.screening.decision === "approved");
  const existing = new Map<string, { status: string; attempt_count: number; configuration_fingerprint: string | null; first_attempt_at: string; power_record: unknown }>();
  for (let i = 0; i < ids.length; i += 100) {
    const saved = await db.from("chestny_catalog_power_resolutions")
      .select("source_listing_id,status,attempt_count,configuration_fingerprint,first_attempt_at,power_record")
      .eq("run_id", runId).in("source_listing_id", ids.slice(i, i + 100));
    if (saved.error) throw new Error(`Could not read saved power resolutions (apply migration 20261113120000_catalog_vehicle_power_gate.sql): ${saved.error.message}`);
    for (const item of saved.data ?? []) existing.set(item.source_listing_id, item);
  }

  const outcomes: Array<{ id: string; status: string; reason: string; confidence?: string }> = [];
  let cursor = 0;
  async function resolveNext() {
    while (cursor < eligible.length) {
      const item = eligible[cursor++];
      const id = String(item.row.source_listing_id);
      const prior = existing.get(id);
      const normalized = item.screened.normalized;
      if (!normalized) continue;
      const snapshot = record(item.row.candidate_snapshot);
      // A Korean LPG bi-fuel listing can be exposed as gasoline + LPG while
      // Vehicle Power's combustion catalog is keyed to LPG. Normalize only
      // this non-electrified fuel combination for catalog matching.
      const powerFuelType = /lpg|lpi|엘피지/i.test(normalized.fuelType)
        && /gasoline|가솔린/i.test(normalized.fuelType)
        ? "lpg"
        : normalized.fuelType;
      const listingModel = normalized.manufacturer === "Porsche" && normalized.model === "718"
        && /boxster|박스터/i.test(String(snapshot.Model ?? "")) ? "718" : normalized.model;
      const badgeDetail = String(snapshot.BadgeDetail ?? "");
      const normalizedTrim = String(normalized.trim ?? "");
      // Encar also places short chassis codes such as C7, 4G, L33, G15 and
      // G70 in BadgeDetail. These identify a generation, not an engine trim;
      // passing them as a trim blocks otherwise exact make/model/year/cc matches.
      const ordinalGenerationTrim = /^\d+(?:st|nd|rd|th)$/i.test(normalizedTrim)
        && /세대/.test(`${badgeDetail} ${String(snapshot.Model ?? "")}`);
      const generationOnlyTrim = ordinalGenerationTrim || (normalizedTrim === badgeDetail
        && /^(?:\d[A-Z]\d?|[A-Z]{1,2}\d{2,3}|L\d{2,3}|G\d{2}|9\d{2})$/i.test(normalizedTrim));
      const trim = generationOnlyTrim ? undefined : normalized.trim;
      const badge = generationOnlyTrim ? String(snapshot.Badge ?? "") : undefined;
      const input = {
        brand: normalized.manufacturer, model: listingModel,
        // Encar's normalizer often puts a translated/display model label in
        // `generation`. Vehicle Power treats generations as a hard identity
        // boundary, so omit that lossy field and match using model/year/cc/trim.
        ...(trim ? { trim } : {}),
        ...(badge ? { badge } : {}),
        fuelType: powerFuelType,
        ...(normalized.driveType ? { driveType: normalized.driveType } : {}),
        market: "South Korea", year: normalized.modelYear,
        ...(normalized.firstRegistrationDate ? { firstRegistrationYear: Number(normalized.firstRegistrationDate.slice(0, 4)) } : {}),
        ...(normalized.engineCc ? { engineCc: normalized.engineCc } : {}),
        powertrain: normalized.manufacturer === "Mercedes-Benz"
          && normalized.engineCc === 2999
          && /\b(?:AMG\s+)?E53e\b/i.test(`${normalized.trim ?? ""} ${String(snapshot.Badge ?? "")}`)
          // Encar labels the W214 plug-in model as "AMG E53e"; recognize it
          // explicitly so it matches the PHEV record rather than parallel HEV.
          ? "hybrid_phev"
          : normalized.manufacturer === "Porsche"
          && normalized.model === "911"
          && normalized.modelYear >= 2024
          && normalized.engineCc === 3591
          && /(?:targa|타르가|carrera|카레라)\s*(?:4\s*)?gts|spirit\s*70/i.test(`${normalized.trim ?? ""} ${String(snapshot.Badge ?? "")}`)
          // 992.2 Carrera GTS, Targa 4 GTS, and Spirit 70 use Porsche's T-Hybrid,
          // although Encar labels fuel as gasoline and may expose only a Korean badge.
          ? "hybrid_parallel"
          : powertrainFor(
            normalized.fuelType,
            item.screened.screening.isHybrid,
            `${normalized.manufacturer} ${normalized.model} ${normalized.trim ?? ""} ${String(record(item.row.candidate_snapshot).EvType ?? "")} ${String(record(item.row.candidate_snapshot).Badge ?? "")}`,
          ),
        correlation: { source: "encar", sourceListingId: id },
      };
      const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
      if (prior?.status === "resolved" && !REFRESH_RESOLVED_IDS.has(id)) {
        const savedRecord = record(prior.power_record);
        outcomes.push({ id, status: "resolved", reason: "already_resolved",
          confidence: String(savedRecord.resolutionClass ?? "CLASS_NOT_RECORDED").toUpperCase() });
        continue;
      }
      const timestamp = new Date().toISOString();
      let status = "retryable_error";
      let reasonCode = "vehicle_power_request_failed";
      let reasonDetail: string | null = null;
      let powerRecord: Record<string, unknown> | null = null;
      let responseBody: Record<string, unknown> | null = null;
      let referenceVersion: string | null = null;
      try {
        const response = await fetch(`${BASE}/v1/power/resolve`, {
          method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", Accept: "application/json" },
          // The Encar run only consults the approved Vehicle Power catalog.
          // Research of missing configurations is a separate, user-directed task;
          // do not enqueue background research while a catalog wave is running.
          body: JSON.stringify({ ...input, researchMode: "catalog_only" }), cache: "no-store", signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) throw new Error(`Vehicle Power returned HTTP ${response.status}`);
        responseBody = record(await response.json());
        referenceVersion = typeof responseBody.referenceVersion === "string" ? responseBody.referenceVersion : null;
        const returned = record(responseBody.record);
        const selections = Array.isArray(responseBody.selectionCandidates) ? responseBody.selectionCandidates : [];
        if (responseBody.status === "REVIEW_REQUIRED" || selections.length > 1) {
          status = "ambiguous"; reasonCode = "multiple_or_review_required_matches";
        } else if (responseBody.status === "NOT_FOUND" || !Object.keys(returned).length) {
          status = "not_found"; reasonCode = "vehicle_power_record_not_found";
        } else {
          const issue = vehiclePowerRecordIssue(returned);
          if (issue) {
            status = "incompatible_power"; reasonCode = issue;
          } else if (!tksUsable(returned)) {
            status = "incompatible_power"; reasonCode = "missing_tks_compatible_measurement";
          } else if (returned.propulsion !== input.powertrain) {
            status = "ambiguous"; reasonCode = "resolved_powertrain_does_not_match_vehicle";
          } else {
            status = "resolved"; reasonCode = "source_backed_tks_compatible_power_found"; powerRecord = returned;
          }
        }
      } catch (error) {
        reasonDetail = (error instanceof Error ? error.message : String(error)).slice(0, 500);
      }
      const saved = await db.from("chestny_catalog_power_resolutions").upsert({
        run_id: runId, wave_id: waveData.id, source_listing_id: id, status, reason_code: reasonCode,
        reason_detail: reasonDetail, configuration_fingerprint: fingerprint, reference_version: referenceVersion,
        power_record: powerRecord, response: responseBody,
        attempt_count: (prior?.attempt_count ?? 0) + 1, first_attempt_at: prior?.first_attempt_at ?? timestamp, last_attempt_at: timestamp,
        resolved_at: status === "resolved" ? timestamp : null,
      }, { onConflict: "run_id,source_listing_id" });
      if (saved.error) throw new Error(`Could not persist power resolution for ${id}: ${saved.error.message}`);
      outcomes.push({ id, status, reason: reasonCode,
        ...(powerRecord ? { confidence: String(powerRecord.resolutionClass ?? "CLASS_NOT_RECORDED").toUpperCase() } : {}) });
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => resolveNext()));
  const counts: Record<string, number> = {};
  const confidenceCounts: Record<string, number> = {};
  for (const outcome of outcomes) counts[outcome.status] = (counts[outcome.status] ?? 0) + 1;
  for (const outcome of outcomes) if (outcome.status === "resolved") {
    const confidence = outcome.confidence ?? "CLASS_NOT_RECORDED";
    confidenceCounts[confidence] = (confidenceCounts[confidence] ?? 0) + 1;
  }
  console.log(JSON.stringify({ runId, waveNumber: WAVE_NUMBER, screenedApproved: eligible.length,
    alreadyResolved: outcomes.filter((item) => item.reason === "already_resolved").length,
    attempted: outcomes.length, counts, confidenceCounts, reasonCounts: outcomes.reduce<Record<string, number>>((acc, item) => {
      if (item.reason !== "already_resolved") acc[item.reason] = (acc[item.reason] ?? 0) + 1;
      return acc;
    }, {}), publicationExecuted: false }, null, 2));
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
