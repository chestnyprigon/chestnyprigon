import type { ChinaCatalogDetail } from "./types";

export function getChinaEngineDisplacementCc(car: Pick<ChinaCatalogDetail, "displacement_cc" | "trim_options">) {
  if (car.displacement_cc && car.displacement_cc > 0) return { cc: car.displacement_cc, source: "milliliters" as const };

  for (const option of car.trim_options) {
    const name = option.option_name.toLowerCase();
    if (!/(?:об[ъь]?[её]м двигателя|排量|engine displacement|engine capacity)/i.test(name) || !option.value_ru) continue;
    const value = Number(option.value_ru.trim().replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) continue;
    if (/(?:мл|cm\s?³|cm3|\bcc\b)/i.test(name)) return { cc: Math.round(value), source: "milliliters" as const };
    if (/(?:литр|,\s*л|\sл(?:\.|$)|\bl\b|liter|litre)/i.test(name)) return { cc: Math.round(value * 1000), source: "liters" as const };
  }

  return null;
}
