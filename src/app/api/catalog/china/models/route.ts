import { parseParams } from "@/lib/china/filters";
import { searchChina } from "@/lib/china/supabase-catalog";
import { priceKey } from "@/lib/china/turnkey-pricing";
export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const { filters, errors } = parseParams(params);
  if (errors.length) return Response.json({ errors }, { status: 400 });
  const c = params.currency;
  const { facets, total } = await searchChina({
    ...filters,
    priceKey: priceKey(
      params.destination === "ru" ? "ru" : "by",
      c === "RUB" || c === "EUR" || c === "BYN" ? c : "USD",
    ),
  });
  return Response.json({ facets, total, models: facets.models });
}
