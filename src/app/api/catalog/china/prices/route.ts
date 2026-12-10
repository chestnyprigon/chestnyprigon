import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { getChinaCatalogListing } from "@/lib/china/catalog";
import { calculateChinaBelarusQuote, calculateChinaRussiaQuote } from "@/lib/china/turnkey-pricing";
import { fetchCbrRates, type RubExchangeRates } from "@/lib/pricing/cbr-rates";
import { fetchNbrbChinaRates } from "@/lib/pricing/nbrb-rates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Destination = "BY" | "RU";
type Currency = "USD" | "BYN" | "RUB" | "EUR";

const quoteFor = unstable_cache(async (skuId: string, destination: Destination) => {
  const car = await getChinaCatalogListing(skuId);
  if (!car) return null;
  const quote = destination === "BY" ? await calculateChinaBelarusQuote(car) : await calculateChinaRussiaQuote(car);
  return quote.complete && quote.total !== null ? quote.total : null;
}, ["china-catalog-turnkey-price-v1"], { revalidate: 1_800 });

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;
const requests = new Map<string, { count: number; expiresAt: number }>();

function allowed(request: Request) {
  const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? "unknown";
  const now = Date.now();
  const current = requests.get(key);
  if (!current || current.expiresAt <= now) { requests.set(key, { count: 1, expiresAt: now + WINDOW_MS }); return true; }
  if (current.count >= MAX_REQUESTS_PER_WINDOW) return false;
  current.count += 1;
  return true;
}

function targetCurrencyAmount(amount: number, destination: Destination, currency: Currency, rates: {
  rub: RubExchangeRates | null;
  by: { usdByn: number } | null;
}) {
  if (destination === "BY") return currency === "BYN" ? amount * rates.by!.usdByn : amount;
  if (currency === "RUB") return amount;
  return amount / (currency === "USD" ? rates.rub!.USD : rates.rub!.EUR);
}

export async function POST(request: Request) {
  if (!allowed(request)) return NextResponse.json({ prices: {} }, { status: 429, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null) as { skuIds?: unknown; destination?: unknown; currency?: unknown } | null;
  if (!Array.isArray(body?.skuIds) || body.skuIds.length < 1 || body.skuIds.length > 24
    || body.skuIds.some((id) => typeof id !== "string" || !/^\d{1,24}$/.test(id))
    || (body.destination !== "BY" && body.destination !== "RU")) {
    return NextResponse.json({ prices: {} }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const destination = body.destination;
  const allowedCurrencies: Currency[] = destination === "BY" ? ["USD", "BYN"] : ["RUB", "USD", "EUR"];
  if (typeof body.currency !== "string" || !allowedCurrencies.includes(body.currency as Currency)) {
    return NextResponse.json({ prices: {} }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const currency = body.currency as Currency;
  const ids = [...new Set(body.skuIds as string[])];
  try {
    const rates = destination === "BY"
      ? { by: await fetchNbrbChinaRates(), rub: null }
      : { rub: await fetchCbrRates(), by: null };
    if (destination === "RU" && !rates.rub) throw new Error("Rates unavailable");
    const prices: Record<string, number | null> = {};
    let cursor = 0;
    const worker = async () => {
      while (cursor < ids.length) {
        const index = cursor++;
        const skuId = ids[index]!;
        try {
          const amount = await quoteFor(skuId, destination);
          prices[skuId] = amount === null ? null : targetCurrencyAmount(amount, destination, currency, rates);
        } catch {
          prices[skuId] = null;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, ids.length) }, worker));
    return NextResponse.json({ prices }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ prices: {} }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
