import { NextResponse } from "next/server";
import { readOffers } from "@/lib/china/supabase-catalog";
import { lines, priceKey, type Currency } from "@/lib/china/turnkey-pricing";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^\d{1,24}$/.test(id))
    return NextResponse.json(
      { error: "Некорректный автомобиль." },
      { status: 400 },
    );
  const body = (await request.json().catch(() => null)) as {
    destination?: unknown;
    currency?: unknown;
  } | null;
  if (body?.destination !== "BY" && body?.destination !== "RU")
    return NextResponse.json(
      { error: "Выберите Беларусь или Россию." },
      { status: 400 },
    );
  const currenciesAllowed =
    body.destination === "BY" ? ["USD", "BYN"] : ["RUB", "USD", "EUR"];
  if (
    typeof body.currency !== "string" ||
    !currenciesAllowed.includes(body.currency)
  )
    return NextResponse.json(
      { error: "Выберите доступную валюту." },
      { status: 400 },
    );
  const d = body.destination === "RU" ? "ru" : "by";
  const c = body.currency as Currency;
  const key = priceKey(d, c);
  const o = (await readOffers([id])).get(id);
  if (!o)
    return NextResponse.json(
      { error: "Объявление не найдено" },
      { status: 404 },
    );
  return NextResponse.json({
    quote: {
      destination: body.destination,
      currency: c,
      complete: o.quote.full,
      total: o[key],
      subtotalKnown: o[key],
      lines: lines(o, d, c),
      rateDate: o.quote.date,
      missing: [],
    },
  });
}
