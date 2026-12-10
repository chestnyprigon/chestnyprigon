import { NextResponse } from "next/server";
import { getChinaCatalogListing } from "@/lib/china/catalog";
import { calculateChinaBelarusQuote, calculateChinaRussiaQuote } from "@/lib/china/turnkey-pricing";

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
  const body = await request.json().catch(() => null) as { destination?: unknown } | null;
  if (body?.destination !== "BY" && body?.destination !== "RU") return NextResponse.json({ error: "Выберите Беларусь или Россию." }, { status: 400 });
  try {
    const car = await getChinaCatalogListing(id);
    if (!car) return NextResponse.json({ error: "Объявление не найдено." }, { status: 404 });
    const quote = body.destination === "BY" ? await calculateChinaBelarusQuote(car) : await calculateChinaRussiaQuote(car);
    return NextResponse.json({ quote }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Unable to calculate China turnkey price", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось рассчитать стоимость." }, { status: 503 });
  }
}
