import "server-only";

import { loadPricingContext } from "@/lib/pricing/pricing-context";
import { fetchCbrRates } from "@/lib/pricing/cbr-rates";
import type { CalculationDestination, DisplayCurrency } from "@/lib/pricing/country-preference";

/** Number of selected-currency units per one USD in the Korean catalogue. */
export async function koreaPriceFilterFactor(destination: CalculationDestination, currency: DisplayCurrency) {
  if (currency === "USD") return 1;
  if (destination === "by") {
    const { exchangeRates } = await loadPricingContext();
    return currency === "BYN" ? exchangeRates.usdByn : 1;
  }
  const rates = await fetchCbrRates();
  if (!rates) return null;
  if (currency === "RUB") return rates.USD;
  if (currency === "EUR") return rates.USD / rates.EUR;
  return 1;
}

/** Number of selected-currency units per one EUR in the European catalogue. */
export async function europePriceFilterFactor(destination: CalculationDestination, currency: DisplayCurrency) {
  if (currency === "EUR") return 1;
  if (destination === "by") {
    const { exchangeRates } = await loadPricingContext();
    if (currency === "BYN") return exchangeRates.eurByn;
    if (currency === "USD") return exchangeRates.eurByn / exchangeRates.usdByn;
    return 1;
  }
  const rates = await fetchCbrRates();
  if (!rates) return null;
  if (currency === "RUB") return rates.EUR;
  if (currency === "USD") return rates.EUR / rates.USD;
  return 1;
}

export function convertPriceBoundToBase(value: number, factor: number | null, precision = 2, direction: "up" | "down" | "nearest" = "nearest") {
  if (!factor || !Number.isFinite(factor) || factor <= 0) return value;
  const scale = 10 ** precision;
  const scaled = value / factor * scale;
  const rounded = direction === "up" ? Math.ceil(scaled - 1e-9) : direction === "down" ? Math.floor(scaled + 1e-9) : Math.round(scaled);
  return rounded / scale;
}
