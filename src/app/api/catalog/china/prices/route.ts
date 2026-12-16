import { NextResponse } from "next/server";
import { readOffers } from "@/lib/china/supabase-catalog";
import { priceKey, type Currency } from "@/lib/china/turnkey-pricing";
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    skuIds?: unknown;
    destination?: unknown;
    currency?: unknown;
  } | null;
  if (
    !Array.isArray(body?.skuIds) ||
    body.skuIds.length < 1 ||
    body.skuIds.length > 24 ||
    body.skuIds.some(
      (id) => typeof id !== "string" || !/^\d{1,24}$/.test(id),
    ) ||
    (body.destination !== "BY" && body.destination !== "RU")
  ) {
    return NextResponse.json(
      { prices: {} },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const destination = body.destination;
  const allowedCurrencies: Currency[] =
    destination === "BY" ? ["USD", "BYN"] : ["RUB", "USD", "EUR"];
  if (
    typeof body.currency !== "string" ||
    !allowedCurrencies.includes(body.currency as Currency)
  ) {
    return NextResponse.json(
      { prices: {} },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const d = body.destination === "RU" ? "ru" : "by";
  const c = body.currency as Currency;
  const key = priceKey(d, c);
  const offers = await readOffers(body.skuIds as string[]);
  return NextResponse.json({
    prices: Object.fromEntries([...offers].map(([id, o]) => [id, o[key]])),
  });
}
