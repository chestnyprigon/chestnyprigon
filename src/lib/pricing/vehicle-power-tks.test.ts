import assert from "node:assert/strict";
import test from "node:test";
import { calculateRussiaTks, compactPowerRecordForTks, resolveBestPowerRecord } from "./vehicle-power-tks";

test("Chestny Prigon resolver requests Vehicle Power catalog-only and never enables AI research", async () => {
  const priorBaseUrl = process.env.VEHICLE_POWER_API_BASE_URL;
  const priorToken = process.env.VEHICLE_POWER_RESOLVE_TOKEN;
  const priorFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;
  process.env.VEHICLE_POWER_API_BASE_URL = "https://power.koredigital.co.kr";
  process.env.VEHICLE_POWER_RESOLVE_TOKEN = "test-token";
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({
      status: "NOT_FOUND",
      resolutionClass: "INSUFFICIENT_DATA",
      referenceVersion: "test-reference",
    }), { status: 200, headers: { "content-type": "application/json" } });
  };

  try {
    await assert.rejects(
      resolveBestPowerRecord({ brand: "Toyota", model: "Prius", year: 2026, engineCc: 1987 }),
      /No usable preliminary power record/,
    );
    assert.equal(requestBody?.researchMode, "catalog_only");
  } finally {
    globalThis.fetch = priorFetch;
    if (priorBaseUrl == null) delete process.env.VEHICLE_POWER_API_BASE_URL;
    else process.env.VEHICLE_POWER_API_BASE_URL = priorBaseUrl;
    if (priorToken == null) delete process.env.VEHICLE_POWER_RESOLVE_TOKEN;
    else process.env.VEHICLE_POWER_RESOLVE_TOKEN = priorToken;
  }
});

const samplePowerRecord = () => ({
  contractVersion: "power-record-v1",
  propulsion: "hybrid_parallel",
  measurements: [
    { basis: "combustion_rated", kw: 110, original: { value: 149.56, unit: "PS" } },
    { basis: "electric_30min", kw: 30, original: { value: 30, unit: "kW" } },
  ],
  resolutionClass: "ESTIMATED",
  rationale: "preliminary estimate",
  approvalState: "provisional",
  origin: { project: "vehicle-power", recordId: "spec-1", revision: "2" },
  configurationFingerprint: "fingerprint-1",
  sources: [{
    source: "CarWiki", sourceUrl: "https://example.test/spec", title: "Vehicle specification",
    evidenceTier: "T2", rawHtml: "x".repeat(200_000), extractedText: "y".repeat(200_000),
  }],
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
});

test("TKS payload compacts scraped evidence while preserving power and provenance", () => {
  const original = samplePowerRecord();
  const compact = compactPowerRecordForTks(original) as typeof original;
  assert.equal(compact.measurements.length, 2);
  assert.equal(compact.origin.recordId, "spec-1");
  assert.equal(compact.origin.revision, "2");
  assert.equal(compact.configurationFingerprint, "fingerprint-1");
  assert.equal(compact.resolutionClass, "ESTIMATED");
  assert.deepEqual(compact.sources, [{ source: "CarWiki", sourceUrl: "https://example.test/spec", title: "Vehicle specification", evidenceTier: "T2" }]);
  assert.ok(JSON.stringify(compact).length < 2_000);
  assert.equal(JSON.stringify(original).length > 400_000, true);
});

test("TKS calculation sends a bounded PowerRecord and leaves the caller's cached record unchanged", async () => {
  const previous = {
    baseUrl: process.env.VEHICLE_POWER_API_BASE_URL,
    token: process.env.VEHICLE_POWER_TKS_TOKEN,
    fetch: globalThis.fetch,
  };
  const powerRecord = samplePowerRecord();
  let sentBody: Record<string, any> | undefined;
  process.env.VEHICLE_POWER_API_BASE_URL = "https://power.koredigital.co.kr";
  process.env.VEHICLE_POWER_TKS_TOKEN = "test-token";
  globalThis.fetch = async (_input, init) => {
    sentBody = JSON.parse(String(init?.body)) as Record<string, any>;
    return new Response(JSON.stringify({}), { status: 200 });
  };
  try {
    await assert.rejects(calculateRussiaTks({
      vehicle: {
        price: { amount: 1_000_000, currency: "KRW" }, engineCc: 1_999,
        powertrain: "hybrid_parallel", powerRecord,
      },
    }), /response did not match/);
    assert.ok(JSON.stringify(sentBody).length < 5_000);
    assert.equal(sentBody?.vehicle.powerRecord.origin.recordId, "spec-1");
    assert.equal(sentBody?.vehicle.powerRecord.sources[0].sourceUrl, "https://example.test/spec");
    assert.equal(JSON.stringify(powerRecord).length > 400_000, true);
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.baseUrl == null) delete process.env.VEHICLE_POWER_API_BASE_URL;
    else process.env.VEHICLE_POWER_API_BASE_URL = previous.baseUrl;
    if (previous.token == null) delete process.env.VEHICLE_POWER_TKS_TOKEN;
    else process.env.VEHICLE_POWER_TKS_TOKEN = previous.token;
  }
});
