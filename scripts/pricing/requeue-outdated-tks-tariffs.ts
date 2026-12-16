import path from "node:path";
import { config as loadEnvironment } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { needsTksTariffRefresh, CURRENT_RECYCLING_FEE_TARIFF_YEAR } from "../../src/lib/pricing/tks-tariff-refresh";
import type { Database } from "../../src/lib/supabase/database.types";

loadEnvironment({ path: path.resolve(process.cwd(), ".env.local"), quiet: true });

const PAGE_SIZE = 500;
const WRITE_BATCH_SIZE = Math.min(25, Math.max(1, Number(process.env.RUSSIA_TKS_REQUEUE_UPDATE_BATCH_SIZE) || 10));
const MAX_SCAN_ROWS = 100_000;
type Snapshot = { source: "korea" | "europe"; listing_id: string; tks: unknown; status: "ready"; revision: number };

async function main() {
  const write = process.argv.includes("--write");
  const writeLimitArg = process.argv.slice(2).find((arg) => arg.startsWith("--write-limit="));
  const writeLimit = writeLimitArg ? Number(writeLimitArg.slice("--write-limit=".length)) : Number.POSITIVE_INFINITY;
  if (!(writeLimit === Number.POSITIVE_INFINITY || Number.isSafeInteger(writeLimit) && writeLimit > 0 && writeLimit <= MAX_SCAN_ROWS)) throw new Error("write_limit_must_be_1_to_100000");
  if (write && process.env.RUSSIA_TKS_TARIFF_REQUEUE_WRITE !== "true") throw new Error("write_requires_RUSSIA_TKS_TARIFF_REQUEUE_WRITE=true");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) throw new Error("Chestny Prigon Supabase credentials are required");
  if (new URL(url).hostname !== "ojnybjomttolhsfgkdqq.supabase.co") throw new Error("Unexpected Supabase project; refusing to scan another database");
  const client = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const stale: Array<{ source: Snapshot["source"]; listing_id: string; revision: number }> = [];
  let offset = 0;
  while (true) {
    const { data, error } = await client.from("russia_price_snapshots")
      .select("source,listing_id,tks:calculation->tks,status,revision")
      .eq("status", "ready")
      .order("source", { ascending: true })
      .order("listing_id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(`Could not scan ready Russia snapshots (${error.code ?? "unknown error"})`);
    const rows = (data ?? []) as Snapshot[];
    for (const row of rows) if (needsTksTariffRefresh({ source: row.source, listing_id: row.listing_id, calculation: { tks: row.tks } })) stale.push({ source: row.source, listing_id: row.listing_id, revision: row.revision });
    if (offset + rows.length > MAX_SCAN_ROWS) throw new Error(`Scan exceeded safety limit of ${MAX_SCAN_ROWS} ready rows; refusing an unbounded scan`);
    if (rows.length && (offset + rows.length) % 5_000 === 0) console.log(JSON.stringify({ event: "tks_tariff_scan_progress", scanned: offset + rows.length, selected: stale.length }));
    if (rows.length < PAGE_SIZE) break;
    offset += rows.length;
  }

  console.log(JSON.stringify({ mode: write ? "write" : "dry-run", tariffYear: CURRENT_RECYCLING_FEE_TARIFF_YEAR, selected: stale.length, sample: stale.slice(0, 5).map(({ source, listing_id }) => ({ source, listingId: listing_id })) }));
  if (!write || stale.length === 0) return;

  const selectedForWrite = stale.slice(0, writeLimit);

  const now = new Date().toISOString();
  const groups = new Map<Snapshot["source"], Array<{ listing_id: string; revision: number }>>();
  for (const row of selectedForWrite) {
    if (!/^[a-zA-Z0-9_-]+$/.test(row.listing_id)) throw new Error("Unsafe listing id in snapshot; refusing to build a batched compare-and-set filter");
    const group = groups.get(row.source) ?? [];
    group.push({ listing_id: row.listing_id, revision: row.revision });
    groups.set(row.source, group);
  }
  let markedStale = 0;
  for (const [source, rows] of groups) {
    for (let offset = 0; offset < rows.length; offset += WRITE_BATCH_SIZE) {
      const batch = rows.slice(offset, offset + WRITE_BATCH_SIZE);
      // Each OR arm compares both listing ID and revision. A concurrently refreshed row is not invalidated.
      const revisionGuards = batch.map((row) => `and(listing_id.eq.${row.listing_id},revision.eq.${row.revision})`).join(",");
      const { data, error } = await client.from("russia_price_snapshots").update({
        status: "stale", next_refresh_at: now, last_error_code: null, updated_at: now,
      }).eq("source", source).eq("status", "ready").or(revisionGuards).select("listing_id");
      if (error) throw new Error(`Could not enqueue ${source} TKS refresh (${error.code ?? "unknown error"})`);
      markedStale += data?.length ?? 0;
      if (markedStale > 0 && markedStale % 1_000 < (data?.length ?? 0)) console.log(JSON.stringify({ event: "tks_tariff_enqueue_progress", markedStale, selected: selectedForWrite.length }));
    }
  }
  console.log(JSON.stringify({ event: "tks_tariff_refresh_enqueued", selected: selectedForWrite.length, markedStale, skippedConcurrentUpdates: selectedForWrite.length - markedStale, deferred: stale.length - selectedForWrite.length }));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(JSON.stringify({ event: "tks_tariff_refresh_failed", message }));
  process.exitCode = 1;
});
