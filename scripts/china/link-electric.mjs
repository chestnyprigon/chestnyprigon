import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);
const { mapping, profiles } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const options = [],
  rows = [],
  seen = new Set();
let last = "",
  count = 0;
for (;;) {
  const { data, error } = await db
    .from("china_catalog_listings")
    .select("brand_key,series_id,sku_id")
    .eq("fuel_ru", "Электромобиль")
    .eq("publication_status", "published")
    .is("car_id", null)
    .gt("sku_id", last)
    .order("sku_id")
    .limit(1000);
  if (error) throw error;
  if (!data.length) break;
  last = data.at(-1).sku_id;
  for (const car of data) {
    const car_id = mapping[car.sku_id],
      p = profiles[car_id];
    if (!p || p.series_id !== car.series_id) continue;
    count++;
    if (seen.has(car_id)) continue;
    seen.add(car_id);
    const normalization_version = "china-ev-20261216";
    rows.push({
      car_id,
      series_id: p.series_id,
      brand_key: car.brand_key,
      model_year: p.model_year,
      display_name_ru: "Электромобиль",
      normalization_version,
    });
    p.options.forEach(([category_ru, option_name_ru, value_ru], position) =>
      options.push({
        car_id,
        position,
        category_ru,
        option_name_ru,
        value_ru,
        normalization_version,
      }),
    );
  }
}
console.log({ count, profiles: rows.length, options: options.length });
if (process.argv.includes("--apply")) {
  for (const [name, list, onConflict] of [
    ["profiles", rows, "car_id"],
    ["options", options, "car_id,position"],
  ]) {
    for (let i = 0; i < list.length; i += 1000) {
      const { error } = await db
        .from("china_catalog_trim_" + name)
        .upsert(list.slice(i, i + 1000), {
          onConflict,
          ignoreDuplicates: true,
        });
      if (error) throw error;
    }
  }
}
