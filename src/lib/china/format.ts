const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

export function formatCny(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? `${number.format(value)} ¥` : "Цена не указана";
}

export function formatKm(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? `${number.format(value)} км` : "Пробег не указан";
}
