import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

dotenv.config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
if (!url || !serviceKey)
  throw new Error("Supabase service credentials are not available in .env.local");

async function main() {
  const path = process.argv[2] || "output/china-inspection-reports.jsonl";
  const rows = readFileSync(path, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { sku_id: string; reviewed_report_ru: object });
  const client = createClient(url!, serviceKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  let updated = 0;
  for (let offset = 0; offset < rows.length; offset += 40) {
    const { data, error } = await client.rpc("china_import_inspection_reports", {
      p_reports: rows.slice(offset, offset + 40),
    });
    if (error) throw new Error(`Report batch ${offset} failed: ${error.message}`);
    updated += Number(data || 0);
    if ((offset + 40) % 400 === 0 || offset + 40 >= rows.length)
      console.log(JSON.stringify({ processed: Math.min(offset + 40, rows.length), updated }));
  }
  console.log(JSON.stringify({ inputRows: rows.length, updated }));
}

void main();
