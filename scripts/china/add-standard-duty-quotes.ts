import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { customsDutyEur, vehicleAgeBand } from "../../src/lib/pricing/chestny-prigon-profile";
import type { Database } from "../../src/lib/supabase/database.types";
import type { Offer } from "../../src/lib/china/turnkey-pricing";

dotenv.config({ path: ".env.local" });

type Listing = Pick<Database["public"]["Views"]["china_catalog_public_listings"]["Row"], "sku_id" | "price_cny" | "registration_year" | "displacement_cc">;
type Stored = Pick<Offer, "sku_id" | "quote">;
const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const listings: Listing[] = [];
  const offers: Stored[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client.from("china_catalog_public_listings")
      .select("sku_id,price_cny,registration_year,displacement_cc").order("sku_id").range(offset, offset + 999);
    if (error) throw error;
    listings.push(...data as Listing[]);
    if (data.length < 1000) break;
  }
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client.from("china_offers").select("sku_id,quote").order("sku_id").range(offset, offset + 999);
    if (error) throw error;
    offers.push(...data as Stored[]);
    if (data.length < 1000) break;
  }
  const cars = new Map(listings.map((row) => [row.sku_id, row]));
  let ready = 0;
  const updates = offers.flatMap((offer) => {
    const car = cars.get(offer.sku_id);
    const quote = offer.quote;
    if (!car || !quote.full || !car.registration_year || !car.price_cny) return [];
    const sourcePrice = quote.by.find(([label]) => label === "Автомобиль")?.[1];
    const svh = quote.by.find(([label]) => label === "СВХ и декларант")?.[1];
    const euroToUsd = typeof svh === "number" ? svh / 150 : NaN;
    const usdByn = quote.rates?.byn;
    if (!sourcePrice || !Number.isFinite(euroToUsd) || euroToUsd <= 0 || !usdByn) return [];
    const ageBand = vehicleAgeBand(`${car.registration_year}-01-01`, new Date());
    const duty = customsDutyEur({ priceEur: sourcePrice / euroToUsd, engineCc: Number(car.displacement_cc), ageBand, preferential: false });
    if (!duty) return [];
    const withoutPreferential = quote.by.map(([label, value]) => label === "Таможенная пошлина" ? [label, duty * euroToUsd] as [string, number] : [label, value] as [string, number]);
    ready++;
    return [{ sku_id: offer.sku_id, quote: { ...quote, byWithoutPreferential: withoutPreferential } }];
  });
  const dryRun = process.argv.includes("--dry-run");
  if (!dryRun) for (let offset = 0; offset < updates.length; offset += 300) {
    const { error } = await client.rpc("china_update_offer_quotes", {
      p_quotes: updates.slice(offset, offset + 300),
    });
    if (error) throw error;
  }
  console.log(JSON.stringify({ listings: listings.length, offers: offers.length, ready, dryRun }));
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
