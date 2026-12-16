export type Quote = {
  full: boolean;
  date: string;
  rates: { usd: number; eur: number; byn: number };
  ru: [string, number][];
  by: [string, number][];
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
export function display(o: Offer, d: Market, c: Currency) {
  const pair = c === "BYN" ? "USD" : "BYN";
  return (
    money(o[priceKey(d, c)], c) +
    (d === "by" ? " (≈ " + money(o[priceKey(d, pair)], pair) + ")" : "")
  );
}
export function lines(o: Offer, d: Market, c: Currency) {
  const r = o.quote.rates;
  const factor =
    d === "by"
      ? c === "BYN"
        ? r.byn
        : 1
      : 1 / (c === "USD" ? r.usd : c === "EUR" ? r.eur : 1);
  return o.quote[d].map(([label, value]) => ({
    label,
    amount: value * factor,
    currency: c,
  }));
}
export const notice = (full: boolean) =>
  full
    ? "Стоимость предварительная. Итоговый расчёт уточните у менеджера."
    : "Стоимость предварительная, без учёта государственных платежей. Для окончательного расчёта обратитесь к менеджеру.";
