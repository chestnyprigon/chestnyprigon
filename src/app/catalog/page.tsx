import type { Metadata } from "next";
import { PremiumCatalog } from "@/components/catalog/PremiumCatalog";
import { loadCatalogPage, type CatalogSearch } from "@/lib/catalog/load-catalog";
import { readCalculationPreference } from "@/lib/pricing/country-preference";
import { convertPriceBoundToBase, koreaPriceFilterFactor } from "@/lib/pricing/catalog-price-filter";
import { CATALOG_MAX_MILEAGE_KM, CATALOG_MAX_PRICE_USD, catalogYearFrom, catalogYearTo } from "@/lib/catalog/catalog-rules";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Каталог автомобилей из Кореи — Честный пригон",
  description: "Подбор автомобилей из Южной Кореи с доставкой в Беларусь и ценами в долларах США.",
};

function integer(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function decimal(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const preference = await readCalculationPreference(params);
  const get = (name: string) => typeof params[name] === "string" ? params[name] : undefined;
  const search: CatalogSearch = {
    includeCount: false,
    page: integer(get("page"), 1), query: get("q"), brand: get("brand"), model: get("model"), generation: get("generation"), trim: get("trim"), fuel: get("fuel"),
    yearFrom: integer(get("yearFrom"), catalogYearFrom()), yearTo: integer(get("yearTo"), catalogYearTo()),
    minEngine: integer(get("minEngine"), 0), maxEngine: integer(get("maxEngine"), 8_000),
    minPowerPs: Math.min(500, Math.max(0, integer(get("minPowerPs"), 0))),
    maxPowerPs: get("maxPowerPs") === undefined ? undefined : Math.min(500, Math.max(0, integer(get("maxPowerPs"), 500))),
    minPrice: decimal(get("minPrice"), 0), maxPrice: decimal(get("maxPrice"), CATALOG_MAX_PRICE_USD), minMileage: integer(get("minMileage"), 0), maxMileage: integer(get("maxMileage"), CATALOG_MAX_MILEAGE_KM),
    transmission: get("transmission"), drive: get("drive"), bodyType: get("bodyType"),
    accidents: get("accidents") === "clear" ? "clear" : get("accidents") === "with" ? "with" : undefined,
    sort: get("sort") === "price-asc" ? "price-asc" : get("sort") === "price-desc" ? "price-desc" : "newest",
  };
  const hasPriceFilter = get("minPrice") !== undefined || get("maxPrice") !== undefined;
  const factor = preference.destination === "ru" || !hasPriceFilter
    ? 1
    : await koreaPriceFilterFactor(preference.destination, preference.currency);
  const priceConversionUnavailable = factor === null && hasPriceFilter;
  const maxPriceDefault = preference.destination === "ru" ? 100_000_000 : CATALOG_MAX_PRICE_USD;
  const catalogSearch = { ...search,
    priceCurrency: preference.currency,
    russiaPriceFilter: preference.destination === "ru" && hasPriceFilter,
    minPrice: priceConversionUnavailable ? 0 : get("minPrice") === undefined ? search.minPrice : convertPriceBoundToBase(search.minPrice ?? 0, factor, 0, "up"),
    maxPrice: priceConversionUnavailable ? CATALOG_MAX_PRICE_USD : get("maxPrice") === undefined ? maxPriceDefault : preference.destination === "ru" ? search.maxPrice : convertPriceBoundToBase(search.maxPrice ?? CATALOG_MAX_PRICE_USD, factor, 0, "down"),
  };
  const catalog = await loadCatalogPage(catalogSearch, preference.destination);
  return <PremiumCatalog key={`${JSON.stringify(search)}:${preference.destination}:${preference.currency}`} catalog={catalog} initialSearch={search} destination={preference.destination.toUpperCase() as "BY" | "RU"} currency={preference.currency} priceConversionUnavailable={priceConversionUnavailable} />;
}
