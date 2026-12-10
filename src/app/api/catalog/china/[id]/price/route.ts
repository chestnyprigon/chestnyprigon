import { NextResponse } from "next/server";
import { getChinaCatalogListing } from "@/lib/china/catalog";
import { calculateChinaBelarusQuote, calculateChinaRussiaQuote } from "@/lib/china/turnkey-pricing";
import type { ChinaTurnkeyDisplayQuote } from "@/lib/china/turnkey-pricing";
import { fetchCbrRates } from "@/lib/pricing/cbr-rates";
import { fetchNbrbChinaRates } from "@/lib/pricing/nbrb-rates";

export const dynamic = "force-dynamic";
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

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!allowed(request)) return NextResponse.json({ error: "Слишком много запросов. Повторите через минуту." }, { status: 429, headers: { "Cache-Control": "no-store" } });
  const { id } = await params;
  if (!/^\d{1,24}$/.test(id)) return NextResponse.json({ error: "Некорректный автомобиль." }, { status: 400 });
  const body = await request.json().catch(() => null) as { destination?: unknown; currency?: unknown } | null;
  if (body?.destination !== "BY" && body?.destination !== "RU") return NextResponse.json({ error: "Выберите Беларусь или Россию." }, { status: 400 });
  const currenciesAllowed = body.destination === "BY" ? ["USD", "BYN"] : ["RUB", "USD", "EUR"];
  if (typeof body.currency !== "string" || !currenciesAllowed.includes(body.currency)) return NextResponse.json({ error: "Выберите доступную валюту." }, { status: 400 });
  try {
    const car = await getChinaCatalogListing(id);
    if (!car) return NextResponse.json({ error: "Объявление не найдено." }, { status: 404 });
    const quote = body.destination === "BY" ? await calculateChinaBelarusQuote(car) : await calculateChinaRussiaQuote(car);
    const targetCurrency = body.currency as "USD" | "BYN" | "RUB" | "EUR";
    if (body.destination === "BY") {
      const rates = await fetchNbrbChinaRates();
      quote.rateDate = rates.rateDate;
      const toByn = (amount: number, source: "USD" | "BYN" | "RUB" | "EUR") => {
        const byn = source === "BYN" ? amount : source === "USD" ? amount * rates.usdByn : source === "EUR" ? amount * rates.eurByn : amount;
        return targetCurrency === "BYN" ? byn : byn / rates.usdByn;
      };
      if (quote.total !== null) quote.total = targetCurrency === "BYN" ? quote.total * rates.usdByn : quote.total;
      if (quote.totalRange) quote.totalRange = quote.totalRange.map((amount) => targetCurrency === "BYN" ? amount * rates.usdByn : amount) as [number, number];
      if (quote.subtotalKnown !== null) quote.subtotalKnown = targetCurrency === "BYN" ? quote.subtotalKnown * rates.usdByn : quote.subtotalKnown;
      quote.lines = quote.lines.map((line) => ({
        ...line,
        amount: line.amount === null ? null : toByn(line.amount, line.currency),
        range: line.range ? [toByn(line.range[0], line.currency), toByn(line.range[1], line.currency)] : undefined,
        currency: targetCurrency,
      }));
    } else {
      const rates = await fetchCbrRates();
      if (!rates) throw new Error("Не удалось получить курс ЦБ РФ для выбранной валюты.");
      const rubPerTarget = targetCurrency === "RUB" ? 1 : targetCurrency === "USD" ? rates.USD : rates.EUR;
      const rate = 1 / rubPerTarget;
      if (quote.total !== null) quote.total *= rate;
      if (quote.totalRange) quote.totalRange = quote.totalRange.map((amount) => amount * rate) as [number, number];
      if (quote.subtotalKnown !== null) quote.subtotalKnown *= rate;
      quote.lines = quote.lines.map((line) => ({ ...line, amount: line.amount === null ? null : line.amount * rate, currency: targetCurrency }));
    }
    quote.currency = targetCurrency as typeof quote.currency;
    const displayQuote: ChinaTurnkeyDisplayQuote = {
      destination: quote.destination,
      complete: quote.complete,
      currency: quote.currency,
      total: quote.total,
      totalRange: quote.totalRange,
      subtotalKnown: quote.subtotalKnown,
      rateDate: quote.rateDate,
      lines: quote.lines,
    };
    return NextResponse.json({ quote: displayQuote }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Unable to calculate China turnkey price", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось рассчитать стоимость." }, { status: 503 });
  }
}
