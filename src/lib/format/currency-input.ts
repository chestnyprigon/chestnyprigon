export function parseCurrencyInput(value: string) {
  const normalized = value.replace(/[\s\u00a0\u202f]/g, "").replace(/,/g, ".").replace(/[^\d.]/g, "");
  const dot = normalized.indexOf(".");
  return dot < 0 ? normalized : `${normalized.slice(0, dot)}.${normalized.slice(dot + 1).replace(/\./g, "")}`;
}

export function formatCurrencyInput(value: string) {
  const normalized = parseCurrencyInput(value);
  if (!normalized) return "";
  const [integer, fraction] = normalized.split(".");
  const grouped = (integer || "0").replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

export function priceCurrencyLabel(currency: "USD" | "BYN" | "RUB" | "EUR") {
  return currency;
}
