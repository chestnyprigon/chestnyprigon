import "server-only";

import { fetchCbrRates } from "@/lib/pricing/cbr-rates";
import { fetchNbrbChinaRates } from "@/lib/pricing/nbrb-rates";
import type { CalculationDestination, DisplayCurrency } from "@/lib/pricing/country-preference";

export async function getChinaPriceRate(destination: CalculationDestination, currency: DisplayCurrency) {
  try {
    if (destination === "by") {
      const rates = await fetchNbrbChinaRates();
      const factor = currency === "BYN" ? rates.cnyByn : rates.usdPerCny;
      return Number.isFinite(factor) && factor > 0 ? { factor, rateDate: rates.rateDate } : null;
    }
    const rates = await fetchCbrRates();
    if (!rates) return null;
    const factor = currency === "RUB" ? rates.CNY : currency === "USD" ? rates.CNY / rates.USD : rates.CNY / rates.EUR;
    return Number.isFinite(factor) && factor > 0 ? { factor, rateDate: null } : null;
  } catch {
    return null;
  }
}

export function convertChinaPrice(priceCny: number | null | undefined, factor: number | null | undefined) {
  if (typeof priceCny !== "number" || !Number.isFinite(priceCny) || priceCny <= 0 || typeof factor !== "number" || !Number.isFinite(factor) || factor <= 0) return null;
  return Math.round(priceCny * factor);
}

export function formatChinaDisplayPrice(priceCny: number | null | undefined, factor: number | null | undefined, currency: DisplayCurrency) {
  const amount = convertChinaPrice(priceCny, factor);
  if (amount === null) return "Цена уточняется";
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}
