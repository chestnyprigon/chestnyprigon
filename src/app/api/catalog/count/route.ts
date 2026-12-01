import { NextResponse } from "next/server";
import { loadCatalogCount, type CatalogSearch } from "@/lib/catalog/load-catalog";
import { CATALOG_MAX_MILEAGE_KM, CATALOG_MAX_PRICE_USD, catalogYearFrom, catalogYearTo } from "@/lib/catalog/catalog-rules";
import { readCalculationPreference } from "@/lib/pricing/country-preference";
import { convertPriceBoundToBase, koreaPriceFilterFactor } from "@/lib/pricing/catalog-price-filter";

export const dynamic = "force-dynamic";

function integer(value: string | null | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function decimal(value: string | null | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const get = (name: string) => searchParams.get(name) ?? undefined;
  const preference = await readCalculationPreference(Object.fromEntries(searchParams.entries()));
  const hasPriceFilter = get("minPrice") !== undefined || get("maxPrice") !== undefined;
  const factor = preference.destination === "ru" || !hasPriceFilter
    ? 1
    : await koreaPriceFilterFactor(preference.destination, preference.currency);
  if (factor === null && hasPriceFilter) {
    return NextResponse.json({ error: "Курс для фильтра цены временно недоступен" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const search: CatalogSearch = {
    page: 1,
    perPage: 12,
    query: get("q"),
    brand: get("brand"),
    model: get("model"),
    trim: get("trim"),
    fuel: get("fuel"),
    yearFrom: integer(get("yearFrom"), catalogYearFrom()),
    yearTo: integer(get("yearTo"), catalogYearTo()),
    minEngine: integer(get("minEngine"), 0),
    maxEngine: integer(get("maxEngine"), 8_000),
    minPowerPs: Math.min(500, Math.max(0, integer(get("minPowerPs"), 0))),
    maxPowerPs: get("maxPowerPs") === undefined ? undefined : Math.min(500, Math.max(0, integer(get("maxPowerPs"), 500))),
    priceCurrency: preference.currency,
    russiaPriceFilter: preference.destination === "ru" && (decimal(get("minPrice"), 0) > 0 || get("maxPrice") !== undefined),
    minPrice: get("minPrice") === undefined ? 0 : preference.destination === "ru" ? decimal(get("minPrice"), 0) : convertPriceBoundToBase(decimal(get("minPrice"), 0), factor, 0, "up"),
    maxPrice: get("maxPrice") === undefined ? preference.destination === "ru" ? 100_000_000 : CATALOG_MAX_PRICE_USD : preference.destination === "ru" ? decimal(get("maxPrice"), 100_000_000) : convertPriceBoundToBase(decimal(get("maxPrice"), CATALOG_MAX_PRICE_USD), factor, 0, "down"),
    minMileage: integer(get("minMileage"), 0),
    maxMileage: integer(get("maxMileage"), CATALOG_MAX_MILEAGE_KM),
    transmission: get("transmission"),
    drive: get("drive"),
    bodyType: get("bodyType"),
    accidents: get("accidents") === "clear" ? "clear" : get("accidents") === "with" ? "with" : undefined,
  };
  const total = await loadCatalogCount(search, preference.destination);
  return NextResponse.json(
    { total },
    { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } },
  );
}
