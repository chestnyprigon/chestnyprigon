/* eslint-disable @typescript-eslint/no-explicit-any -- rows are dynamic SQLite projections from a fixed, audited export query. */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { createClient } from "@supabase/supabase-js";
import { chinaListingTitle, chinaModelName } from "../src/lib/china/model-names";
import { resolveChinaEngineCrosswalk } from "../src/lib/china/engine-spec-crosswalk";

const dbPath = process.env.CHINA_CATALOG_DB_PATH || "/Users/koredigital/Developer/mobile.de/cars.china.publication.db";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Missing Supabase service environment; load .env.local before running.");
const dryRun = process.argv.includes("--dry-run");
if (!dryRun && !process.argv.includes("--apply")) throw new Error("Pass --dry-run or --apply.");
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const PY = String.raw`
import sqlite3,json,sys
path, table, offset, limit = sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
c=sqlite3.connect('file:'+path+'?mode=ro',uri=True); c.row_factory=sqlite3.Row
queries={
'listings': '''select c.*,p.registration_raw,p.model_year,p.price_type_raw,p.is_financial_price,p.listing_status,p.source_first_seen_at,p.source_last_checked_at,p.source_brand_id,p.dictionary_version,t.source_payload_json as trim_profile_payload_json,t.car_name_raw as source_trim_name
from publication_candidates_localized c join prepared_cars p using(sku_id) left join prepared_trim_profiles t using(car_id) where (p.fuel_ru is null or p.fuel_ru <> 'Электромобиль') order by c.sku_id limit ? offset ?''',
'images': '''select ph.sku_id,ph.position,ph.photo_url,ph.is_main from prepared_photos ph join publication_candidates_localized c using(sku_id) join prepared_cars p using(sku_id) where (p.fuel_ru is null or p.fuel_ru <> 'Электромобиль') order by ph.sku_id,ph.position limit ? offset ?''',
'inspections': '''select s.* from prepared_inspection_summary s join publication_candidates_localized c using(sku_id) join prepared_cars p using(sku_id) where (p.fuel_ru is null or p.fuel_ru <> 'Электромобиль') order by s.sku_id limit ? offset ?''',
'profiles': '''select p.*,c.brand_en,c.series_id,c.model_year,c.series_ru from prepared_trim_profiles p join (select distinct car_id,brand_en,series_id,model_year,series_ru from prepared_cars where (fuel_ru is null or fuel_ru <> 'Электромобиль') and sku_id in (select sku_id from publication_candidates_localized)) c using(car_id) order by p.car_id limit ? offset ?''',
'options': '''select row_number() over (partition by o.car_id order by o.category_ru,o.option_name,o.value_ru)-1 as position,o.* from publication_trim_options o where o.car_id in (select distinct p.car_id from prepared_cars p join publication_candidates_localized c using(sku_id) where (p.fuel_ru is null or p.fuel_ru <> 'Электромобиль') and p.car_id is not null) order by o.car_id,position limit ? offset ?''',
'tags': '''select t.* from publication_tags t join publication_candidates_localized c using(sku_id) join prepared_cars p using(sku_id) where (p.fuel_ru is null or p.fuel_ru <> 'Электромобиль') order by t.sku_id,t.category,t.normalized_key limit ? offset ?'''
}
for r in c.execute(queries[table],(limit,offset)):
 row=dict(r)
 if table == 'listings':
  if 'engine_options' not in locals():
   engine_options={}
   for option in c.execute('''select car_id,option_name,value_ru from publication_trim_options where category_ru='Двигатель' and option_name in ('Рабочий объём, мл','Рабочий объём, л','Максимальная мощность, кВт','Максимальная мощность, л.с.')'''):
    engine_options.setdefault(option['car_id'],{}).setdefault(option['option_name'],set()).add(option['value_ru'])
  row['source_engine_options']={name:next(iter(values)) for name,values in engine_options.get(row['car_id'],{}).items() if len(values)==1}
  peer_key=lambda x:(x['brand_en'],x['series_id'],x['model_year'],x['registration_year'],x['fuel_ru'],x['trim_raw'])
  if 'peer_specs' not in locals():
   peer_specs={}
   for peer in c.execute('''select brand_en,series_id,model_year,registration_year,fuel_ru,trim_raw,displacement_cc,power_kw,power_hp from prepared_cars where (displacement_cc is not null or power_kw is not null or power_hp is not null)'''):
    key=peer_key(peer); peer_specs.setdefault(key,set()).add((peer['displacement_cc'],peer['power_kw'],peer['power_hp']))
  candidates=peer_specs.get(peer_key(row),set())
  if len(candidates)==1:
   cc,kw,hp=next(iter(candidates)); row['peer_engine_specs']={'displacement_cc':cc,'power_kw':kw,'power_hp':hp}
 print(json.dumps(row,ensure_ascii=False,separators=(',',':')))
`;

async function *source(table: string, startOffset = 0, limit = 1000) {
  let offset = startOffset;
  while (true) {
    const proc = spawn("python3", ["-c", PY, dbPath, table, String(offset), String(limit)], { stdio: ["ignore", "pipe", "inherit"] });
    const completion = new Promise<number | null>((resolve, reject) => { proc.on("error", reject); proc.on("close", resolve); });
    const rl = createInterface({ input: proc.stdout });
    let count = 0;
    for await (const line of rl) { count++; yield JSON.parse(line) as Record<string, any>; }
    const code = await completion;
    if (code !== 0) throw new Error(`SQLite export failed for ${table} at ${offset}`);
    if (count < limit) break;
    offset += count;
  }
}

async function upload(table: string, conflict: string, map: (row: Record<string, any>) => Record<string, any>, batchSize = 500) {
  let batch: Record<string, any>[] = [];
  const { count, error: countError } = await supabase.from(table).select("*", { count: "exact", head: true });
  if (countError) throw new Error(`${table} count failed: ${countError.message}`);
  let done = count || 0;
  console.log(`${dryRun ? "DRY" : "RESUME"} ${table} starting_offset=${done}`);
  const flush = async () => {
    if (!batch.length) return;
    if (!dryRun) {
      const { error } = await supabase.from(table).upsert(batch as any, { onConflict: conflict, ignoreDuplicates: false });
      if (error) throw new Error(`${table} upsert at ${done}: ${error.message}`);
    }
    done += batch.length; batch = [];
    if (done % 5000 === 0 || done < batchSize || !dryRun) console.log(`${dryRun ? "DRY" : "LOAD"} ${table}: ${done}`);
  };
  for await (const row of source(table === "china_catalog_listings" ? "listings" : table === "china_catalog_images" ? "images" : table === "china_catalog_inspections" ? "inspections" : table === "china_catalog_trim_profiles" ? "profiles" : table === "china_catalog_trim_options" ? "options" : "tags", done)) {
    batch.push(map(row)); if (batch.length >= batchSize) await flush();
  }
  await flush(); console.log(`${dryRun ? "DRY" : "LOAD"} ${table} total=${done}`);
}

const NORMALIZATION_VERSION = "china-publication-2026-12-11-engine-crosswalk-v1";
const SOURCE_SCHEMA_VERSION = "dongchedi-bulk-2026-11-26";
const parseDate = (value: unknown) => value ? new Date(String(value)).toISOString() : null;

const configCache = new Map<string, Record<string, string>>();

function sourceConfigValues(row: Record<string, any>): Record<string, string> {
  const cacheKey = String(row.car_id ?? "");
  const cached = configCache.get(cacheKey);
  if (cached) return cached;
  const payload = row.trim_profile_payload_json;
  if (typeof payload !== "string") {
    configCache.set(cacheKey, {});
    return {};
  }
  try {
    const root = JSON.parse(payload) as { data?: { car_info?: Array<{ info?: Record<string, unknown> }> } };
    const info = root.data?.car_info?.[0]?.info ?? {};
    const values: Record<string, string> = {};
    for (const [key, value] of Object.entries(info)) {
      const text = value && typeof value === "object" && "value" in value
        ? String((value as { value?: unknown }).value ?? "").trim()
        : typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
      if (text && text !== "-" && text !== "待查") values[key] = text;
    }
    configCache.set(cacheKey, values);
    return values;
  } catch {
    configCache.set(cacheKey, {});
    return {};
  }
}

function sourceConfigValue(row: Record<string, any>, key: string): string | null {
  return sourceConfigValues(row)[key] ?? null;
}

function sourceEngineOption(row: Record<string, any>, name: string): string | null {
  const options = row.source_engine_options && typeof row.source_engine_options === "object" ? row.source_engine_options as Record<string, unknown> : {};
  const value = options[name];
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : null;
}

function firstNumber(value: string | null) {
  if (!value) return null;
  const match = value.replace(/,/g, ".").match(/\d+(?:\.\d+)?/);
  const number = match ? Number(match[0]) : NaN;
  return Number.isFinite(number) && number > 0 ? number : null;
}

function chinaEngineSpecs(row: Record<string, any>) {
  const ccSource = sourceEngineOption(row, "Рабочий объём, мл") ?? sourceConfigValue(row, "cylinder_volume_ml") ?? sourceConfigValue(row, "displacement");
  const literSource = sourceEngineOption(row, "Рабочий объём, л") ?? sourceConfigValue(row, "capacity_l");
  const crosswalk = resolveChinaEngineCrosswalk({ brand: row.brand_en, seriesId: row.series_id, trim: row.trim_raw, fuel: row.fuel_ru, year: row.model_year });
  const peer = row.peer_engine_specs && typeof row.peer_engine_specs === "object" ? row.peer_engine_specs : {};
  const displacement = Number(row.displacement_cc) > 0
    ? Number(row.displacement_cc)
    : firstNumber(ccSource) ?? crosswalk?.displacementCc ?? (firstNumber(literSource) ? Math.round(firstNumber(literSource)! * 1000) : Number(peer.displacement_cc) > 0 ? Number(peer.displacement_cc) : null);

  // Dongchedi separates rated combustion-engine power from electric/system power.
  // Never substitute energy_elect_max_power, total_electric_power or system_power here.
  const isHybrid = /hybrid|phev|hev|гибрид|增程|混合|插电/iu.test(String(row.fuel_ru ?? ""));
  const directKw = sourceEngineOption(row, "Максимальная мощность, кВт") ?? sourceConfigValue(row, "engine_max_power") ?? sourceConfigValue(row, "max_power") ?? crosswalk?.powerKw ?? (isHybrid ? null : row.power_kw ?? peer.power_kw);
  const directHp = sourceEngineOption(row, "Максимальная мощность, л.с.") ?? sourceConfigValue(row, "max_horsepower") ?? crosswalk?.powerHp ?? (isHybrid ? null : row.power_hp ?? peer.power_hp);
  const descriptionHp = sourceConfigValue(row, "engine_description")?.match(/(\d{2,4})\s*马力/u)?.[1];
  const powerHp = Number(directHp) > 0 ? Number(directHp) : firstNumber(descriptionHp ?? null);
  const powerKw = firstNumber(typeof directKw === "number" ? String(directKw) : directKw)
    ?? (powerHp ? Math.round(powerHp / 1.3596216173 * 100) / 100 : null);
  return {
    displacement_cc: displacement ? Math.round(displacement) : null,
    power_kw: powerKw,
    power_hp: powerHp ? Math.round(powerHp) : powerKw ? Math.round(powerKw * 1.3596216173) : null,
  };
}

async function main() {
await upload("china_catalog_listings", "sku_id", (r) => {
  const model = chinaModelName(r.brand_en, r.series_id, r.series_ru);
  const title = chinaListingTitle(r.brand_en, model, r.registration_year);
  if (/[\u0400-\u04FF]/u.test(model + title)) throw new Error(`Cyrillic model/title: ${r.sku_id}`);
  const priceClass = r.price_class === "cash_price_negotiable" ? "cash_price_negotiable" : "fixed_cash_price";
  const engine = chinaEngineSpecs(r);
  return {
    sku_id:r.sku_id,source_url:r.source_url,brand_id:r.source_brand_id,brand_key:r.brand_en.toLowerCase().replace(/[^a-z0-9]+/g,"-"),brand_name_en:r.brand_en,brand_name_ru:r.brand_ru,
    series_id:r.series_id,series_name_ru:r.series_ru,series_name_latin:model,title_ru:r.title_ru,title_latin:title,trim_profile_id:r.car_id,trim_name_latin:r.trim_en,
    model_year:r.model_year,registration_year:r.registration_year,registration_date_raw:r.registration_raw,mileage_km:r.mileage_km,price_cny:r.price_cny,
    price_type_raw:r.price_type_raw||r.price_type_ru,price_class:priceClass,price_label_ru:r.price_type_ru,has_finance_offer:Boolean(r.has_finance_offer),
    source_is_financial_price:Boolean(r.is_financial_price),source_is_presale:false,source_status:"active",fuel_ru:r.fuel_ru,displacement_cc:engine.displacement_cc,
    power_kw:engine.power_kw,power_hp:engine.power_hp,transmission_ru:r.transmission_ru,drive_ru:r.drive_ru,seats:r.seats,body_ru:r.body_ru,range_km:r.range_km,
    city_ru:r.city_ru,car_id:r.car_id,primary_image_url:r.main_photo_url,photos_count:r.photos_count||0,publication_status:"published",
    source_first_seen_at:parseDate(r.source_first_seen_at),source_last_seen_at:parseDate(r.source_last_checked_at),source_checked_at:parseDate(r.source_last_checked_at),
    source_schema_version:SOURCE_SCHEMA_VERSION,normalization_version:NORMALIZATION_VERSION,
  };
}, 1000);
await upload("china_catalog_images", "sku_id,position", (r) => ({ sku_id:r.sku_id,position:r.position,public_url:r.photo_url,is_primary:Boolean(r.is_main),media_status:"ready" }), 1000);
await upload("china_catalog_inspections", "sku_id", (r) => ({ sku_id:r.sku_id,report_status:r.report_status,display_label_ru:r.display_label_ru,source_provider:r.source_provider,report_date_raw:r.report_date_raw,
  has_defect_imgs_evidence:Boolean(r.has_defect_imgs_evidence),has_reviewed_inspection_details:false,source_notice_ru:r.source_notice_ru,reviewed_report_ru:null }), 1000);
await upload("china_catalog_trim_profiles", "car_id", (r) => ({ car_id:r.car_id,brand_key:r.brand_en.toLowerCase().replace(/[^a-z0-9]+/g,"-"),series_id:r.series_id,model_year:r.model_year,
  display_name_ru:r.car_name_latin||r.car_name_raw||r.series_ru,normalization_version:NORMALIZATION_VERSION }), 1000);
await upload("china_catalog_trim_options", "car_id,position", (r) => ({ car_id:r.car_id,position:r.position,category_ru:r.category_ru||"Прочее",option_name_ru:r.option_name,value_ru:r.value_ru,normalization_version:NORMALIZATION_VERSION }), 2500);
await upload("china_catalog_tags", "sku_id,category,label_ru", (r) => ({ sku_id:r.sku_id,category:r.category,label_ru:r.translation_ru,evidence_status:r.evidence_status }), 1500);
}

main().catch((error) => { console.error(error instanceof Error ? error.stack : "Import failed"); process.exit(1); });
