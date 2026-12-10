import type { ExchangeRates } from "./chestny-prigon-profile";

export const NBRB_DAILY_URL = "https://api.nbrb.by/exrates/rates?periodicity=0";

function decimal(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** Official daily rates used to convert Belarusian statutory payments. */
export async function fetchNbrbRates(signal?: AbortSignal): Promise<ExchangeRates> {
  const response = await fetch(NBRB_DAILY_URL, { next: { revalidate: 86_400 }, ...(signal ? { signal } : {}) });
  if (!response.ok) throw new Error(`NBRB returned ${response.status}`);
  const rows = await response.json() as Array<{ Cur_Abbreviation?: string; Cur_OfficialRate?: number; Cur_Scale?: number; Date?: string }>;
  const find = (currency: string) => rows.find((row) => row.Cur_Abbreviation === currency);
  const usd = find("USD");
  const eur = find("EUR");
  const usdByn = decimal(usd?.Cur_OfficialRate) && decimal(usd?.Cur_Scale) ? Number(usd!.Cur_OfficialRate) / Number(usd!.Cur_Scale) : null;
  const eurByn = decimal(eur?.Cur_OfficialRate) && decimal(eur?.Cur_Scale) ? Number(eur!.Cur_OfficialRate) / Number(eur!.Cur_Scale) : null;
  if (!usdByn || !eurByn) throw new Error("NBRB daily USD/EUR rates are unavailable");
  return { usdByn, eurByn, rateDate: (eur?.Date ?? usd?.Date ?? new Date().toISOString()).slice(0, 10), source: "nbrb" };
}

export type NbrbChinaRates = ExchangeRates & { cnyByn: number; usdPerCny: number };

/** Official daily NBRB rates for CNY, USD and EUR, normalized for each currency scale. */
export async function fetchNbrbChinaRates(signal?: AbortSignal): Promise<NbrbChinaRates> {
  // CNY quote requests are infrequent and must not share a stale Next data-cache
  // entry with the older USD/EUR-only pricing context.
  const response = await fetch(NBRB_DAILY_URL, { cache: "no-store", ...(signal ? { signal } : {}) });
  if (!response.ok) throw new Error(`NBRB returned ${response.status}`);
  const rows = await response.json() as Array<{ Cur_Abbreviation?: string; Cur_OfficialRate?: number; Cur_Scale?: number; Date?: string }>;
  const perUnit = (currency: string) => {
    const row = rows.find((item) => item.Cur_Abbreviation === currency);
    const rate = decimal(row?.Cur_OfficialRate);
    const scale = decimal(row?.Cur_Scale);
    return rate && scale ? rate / scale : null;
  };
  const usdByn = perUnit("USD");
  const eurByn = perUnit("EUR");
  const cnyByn = perUnit("CNY");
  if (!usdByn || !eurByn || !cnyByn) throw new Error("NBRB daily CNY/USD/EUR rates are unavailable");
  return {
    usdByn,
    eurByn,
    cnyByn,
    usdPerCny: cnyByn / usdByn,
    rateDate: (rows.find((row) => row.Cur_Abbreviation === "CNY")?.Date ?? new Date().toISOString()).slice(0, 10),
    source: "nbrb",
  };
}
