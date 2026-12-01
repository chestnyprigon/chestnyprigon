import { getMobileDeCount, MobileDeApiError } from "@/lib/mobile-de/api";
import { parseMobileDeFilters } from "@/lib/mobile-de/filters";
import { readCalculationPreference } from "@/lib/pricing/country-preference";
import { convertRoundedDisplayPriceBoundToBase, europePriceFilterFactor } from "@/lib/pricing/catalog-price-filter";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const search = [...params.entries()].reduce<Record<string, string | string[]>>((result, [key, value]) => {
    const existing = result[key];
    result[key] = existing === undefined ? value : Array.isArray(existing) ? [...existing, value] : [existing, value];
    return result;
  }, {});
  const parsed = parseMobileDeFilters(search);
  if (!parsed.valid) {
    return Response.json({ error: "Некорректные параметры фильтра" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const preference = await readCalculationPreference(Object.fromEntries(params.entries()));
    const factor = parsed.filters.price_min === undefined && parsed.filters.price_max === undefined
      ? 1
      : await europePriceFilterFactor(preference.destination, preference.currency);
    if (factor === null && (parsed.filters.price_min !== undefined || parsed.filters.price_max !== undefined)) {
      return Response.json({ error: "Курс для фильтра цены временно недоступен" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    const filters = {
      ...parsed.filters,
      ...(factor !== null && (parsed.filters.price_min !== undefined || parsed.filters.price_max !== undefined)
        ? { display_price_destination: preference.destination, display_price_currency: preference.currency, display_price_min: parsed.filters.price_min, display_price_max: parsed.filters.price_max }
        : {}),
      ...(parsed.filters.price_min !== undefined ? { price_min: String(convertRoundedDisplayPriceBoundToBase(Number(parsed.filters.price_min), factor, "min")) } : {}),
      ...(parsed.filters.price_max !== undefined ? { price_max: String(convertRoundedDisplayPriceBoundToBase(Number(parsed.filters.price_max), factor, "max")) } : {}),
    };
    const count = await getMobileDeCount(filters);
    return Response.json({ count }, { headers: { "Cache-Control": "private, max-age=0, must-revalidate" } });
  } catch (error) {
    const status = error instanceof MobileDeApiError && error.status === 429 ? 429 : 503;
    return Response.json({ error: "Не удалось посчитать объявления" }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
