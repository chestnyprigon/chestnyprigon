import type { ChinaCatalogFilters } from "./types";
export type SearchParams = Record<string, string | string[] | undefined>;
export type PageFilters = ChinaCatalogFilters & { page: number };
export const SORTS = [
  ["newest", "Свежие по разным маркам"],
  ["price-asc", "Сначала дешевле"],
  ["price-desc", "Сначала дороже"],
  ["mileage-asc", "Сначала с меньшим пробегом"],
] as const;
export const INSPECTION_FILTERS = [
  ["with", "С полным отчётом Dongchedi"],
  ["partner", "Сторонний подробный отчёт"],
  ["without", "Без подробного отчёта"],
] as const;
export function parseParams(params: SearchParams): {
  filters: PageFilters;
  errors: string[];
} {
  const errors: string[] = [];
  const read = (key: string) => {
    const value = params[key];
    if (Array.isArray(value)) {
      errors.push(`Параметр «${key}» должен быть указан один раз.`);
      return "";
    }
    return value?.trim() || "";
  };
  const integer = (key: string, fallback: number, min: number, max: number) => {
    const value = read(key);
    if (!value) return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
      errors.push(`Проверьте значение фильтра «${key}».`);
      return fallback;
    }
    return parsed;
  };
  const sortRaw = read("sort");
  const inspectionRaw = read("inspection");
  const sort = SORTS.some(([value]) => value === sortRaw)
    ? (sortRaw as PageFilters["sort"])
    : "newest";
  if (sortRaw && sort !== sortRaw)
    errors.push("Выберите доступную сортировку.");
  const inspectionReport = INSPECTION_FILTERS.some(
    ([value]) => value === inspectionRaw,
  )
    ? (inspectionRaw as PageFilters["inspectionReport"])
    : undefined;
  if (inspectionRaw && inspectionReport !== inspectionRaw)
    errors.push("Выберите доступный вариант отчёта осмотра.");
  const boundedText = (key: string) => {
    const item = read(key);
    if (item.length > 100 || /[\x00-\x1f]/.test(item)) {
      errors.push(`Проверьте значение фильтра «${key}».`);
      return "";
    }
    return item;
  };
  const brand = boundedText("brand").toLowerCase();
  const original = boundedText("model");
  const model =
    brand === "mercedes-benz"
      ? original.replace(/ (Import|Overseas|PHEV|Electric)$/i, "")
      : original;
  const filters: PageFilters = {
    brand,
    model,
    registrationYearMin: integer("year_min", 2023, 2023, 2025),
    registrationYearMax: integer("year_max", 2025, 2023, 2025),
    mileageMin: integer("mileage_min", 0, 0, 150000),
    mileageMax: integer("mileage_max", 150000, 0, 150000),
    displacementMin: integer("engine_min", 0, 0, 10000),
    displacementMax: integer("engine_max", 10000, 0, 10000),
    powerMinHp: integer("power_min", 0, 0, 5000),
    powerMaxHp: integer("power_max", 5000, 0, 5000),
    priceMin: integer("price_min", 0, 0, 2_000_000_000),
    priceMax: integer("price_max", 2_000_000_000, 0, 2_000_000_000),
    fuel: boundedText("fuel"),
    transmission: boundedText("transmission"),
    drive: boundedText("drive"),
    bodyType: boundedText("body_type"),
    inspectionReport,
    sort,
    page: integer("page", 1, 1, 10_000),
  };
  if (filters.model && !filters.brand)
    errors.push("Сначала выберите марку, затем модель.");
  if (filters.registrationYearMin! > filters.registrationYearMax!)
    errors.push("Год «от» не должен превышать год «до».");
  if (filters.mileageMin! > filters.mileageMax!)
    errors.push("Пробег «от» не должен превышать пробег «до».");
  if (filters.displacementMin! > filters.displacementMax!)
    errors.push("Объём двигателя «от» не должен превышать «до».");
  if (filters.powerMinHp! > filters.powerMaxHp!)
    errors.push("Мощность «от» не должна превышать «до».");
  if (filters.priceMin! > filters.priceMax!)
    errors.push("Цена «от» не должна превышать цену «до».");
  return { filters, errors };
}
