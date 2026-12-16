export type Quote = {
  full: boolean;
  date: string;
  rates: { usd: number; eur: number; byn: number };
  ru: [string, number][];
  by: [string, number][];
  byWithoutPreferential?: [string, number][];
};
export type Offer = {
  sku_id: string;
  model: string;
  hp: number | null;
  fuel: string | null;
  body: string | null;
  drive: string | null;
  gearbox: string | null;
  trim_label: string | null;
  by_usd: number;
  by_byn: number;
  ru_rub: number;
  ru_usd: number;
  ru_eur: number;
  quote: Quote;
};
export type Currency = "RUB" | "USD" | "BYN" | "EUR";
export type Market = "ru" | "by";
export function priceKey(market: Market, currency: Currency) {
  return market === "by"
    ? currency === "BYN"
      ? "by_byn"
      : "by_usd"
    : currency === "EUR"
      ? "ru_eur"
      : currency === "USD"
        ? "ru_usd"
        : "ru_rub";
}
export function money(n: number, c: Currency) {
  return (
    new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(n) +
    " " +
    { USD: "$", EUR: "€", RUB: "₽", BYN: "BYN" }[c]
  );
}
export function display(o: Offer, d: Market, c: Currency, preferential = true) {
  if (d === "by" && preferential && o.quote.full) {
    const totalByn = lines(o, d, c, preferential).reduce((sum, row) => sum + row.amount, 0) * (c === "BYN" ? 1 : o.quote.rates.byn);
    const usd = totalByn / o.quote.rates.byn;
    const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
    const byn = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
    return c === "BYN"
      ? `${byn.format(Math.round(totalByn))} BYN (≈ $${fmt.format(Math.round(usd))})`
      : `$${fmt.format(Math.round(usd))} (≈ ${byn.format(Math.round(totalByn))} BYN)`;
  }
  if (d === "by" && !preferential && o.quote.full && o.quote.byWithoutPreferential) {
    const total = o.quote.byWithoutPreferential.reduce((sum, [, value]) => sum + value, 0);
    const totalByn = total * o.quote.rates.byn;
    const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
    const byn = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
    return c === "BYN"
      ? `${byn.format(Math.round(totalByn))} BYN (≈ $${fmt.format(Math.round(total))})`
      : `$${fmt.format(Math.round(total))} (≈ ${byn.format(Math.round(totalByn))} BYN)`;
  }
  const pair = c === "BYN" ? "USD" : "BYN";
  return (
    money(o[priceKey(d, c)], c) +
    (d === "by" ? " (≈ " + money(o[priceKey(d, pair)], pair) + ")" : "")
  );
}
export function lines(o: Offer, d: Market, c: Currency, preferential = true) {
  const r = o.quote.rates;
  const factor =
    d === "by"
      ? c === "BYN"
        ? r.byn
        : 1
      : 1 / (c === "USD" ? r.usd : c === "EUR" ? r.eur : 1);
  const sourceLines = d === "by" && !preferential && o.quote.byWithoutPreferential
    ? o.quote.byWithoutPreferential
    : o.quote[d];
  return sourceLines.map(([label, value]) => ({
    label,
    amount: value * factor,
    currency: c,
  }));
}
export const notice = (full: boolean) =>
  full
    ? "Стоимость предварительная. Итоговый расчёт уточните у менеджера."
    : "Стоимость предварительная, без учёта государственных платежей. Для окончательного расчёта обратитесь к менеджеру.";
