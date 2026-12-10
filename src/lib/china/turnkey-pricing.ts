import "server-only";

import { customsDutyEur, vehicleAgeBand } from "@/lib/pricing/chestny-prigon-profile";
import { fetchCbrRates } from "@/lib/pricing/cbr-rates";
import { fetchNbrbChinaRates } from "@/lib/pricing/nbrb-rates";
import { calculateRussiaTks } from "@/lib/pricing/vehicle-power-tks";
import { EUROPE_BELARUS_PRICING_PROFILE } from "@/lib/pricing/europe-belarus";
import type { ChinaCatalogDetail } from "./types";

const CHINA_COMMERCIAL = { deliveryToHorgosUsd: 1_650, horgosToDestinationUsd: 2_500, transferCommission: 0.02, serviceUsd: 500, svhDeclarantEur: 150 } as const;
const BY_CLEARANCE_EUR = 40;
const round = (value: number) => Math.round(value * 100) / 100;

export type ChinaTurnkeyQuote = {
  destination: "BY" | "RU";
  complete: boolean;
  currency: "USD" | "RUB";
  total: number | null;
  totalRange: [number, number] | null;
  subtotalKnown: number | null;
  missing: string[];
  assumptions: string[];
  rateDate: string | null;
  lines: Array<{ label: string; amount: number | null; currency: "USD" | "RUB" | "EUR" | "BYN"; note?: string }>;
  government?: Record<string, number | null>;
  governmentRules?: string;
};

function requiredPrice(car: ChinaCatalogDetail) {
  if (!car.price_cny || car.price_cny <= 0) throw new Error("У объявления нет достоверной цены в юанях.");
  return car.price_cny;
}

function fuelKind(value: string | null) {
  const text = (value ?? "").toLowerCase();
  if (/纯电|纯电动|电动|electric|электро/u.test(text) && !/混合|hybrid|插电/u.test(text)) return "electric";
  if (/插电|混合|增程|hybrid|phev|hev/u.test(text)) return "hybrid";
  return "ice";
}

function russianPowertrain(value: string | null): "ice" | "electric" | "hybrid_parallel" | "hybrid_sequential" | "hybrid_phev" {
  const text = (value ?? "").toLowerCase();
  if (fuelKind(value) === "electric") return "electric";
  if (fuelKind(value) !== "hybrid") return "ice";
  if (/增程|range[ -]?extender|sequential|串联/u.test(text)) return "hybrid_sequential";
  if (/插电|plug[ -]?in|phev/u.test(text)) return "hybrid_phev";
  return "hybrid_parallel";
}

function ageBoundaries(year: number, now: Date) {
  return [vehicleAgeBand(`${year}-01-01`, now), vehicleAgeBand(`${year}-12-31`, now)];
}

export async function calculateChinaBelarusQuote(car: ChinaCatalogDetail): Promise<ChinaTurnkeyQuote> {
  const priceCny = requiredPrice(car);
  const rates = await fetchNbrbChinaRates();
  const priceUsd = priceCny * rates.usdPerCny;
  const priceEur = (priceCny * rates.cnyByn) / rates.eurByn;
  const commissionUsd = priceUsd * CHINA_COMMERCIAL.transferCommission;
  const commercialUsd = priceUsd + CHINA_COMMERCIAL.deliveryToHorgosUsd + CHINA_COMMERCIAL.horgosToDestinationUsd + commissionUsd + CHINA_COMMERCIAL.serviceUsd;
  const kind = fuelKind(car.fuel_ru);
  const assumptions = ["Комиссия 2% рассчитана только от цены автомобиля.", "Курс пересчёта CNY/BYN/USD/EUR — официальный курс НБРБ на указанную дату.", "Коммерческие строки взяты из тарифов заказчика и текущего профиля ЧП для СВХ/оформления/утилизационного сбора."];
  let dutyMin: number | null = null;
  let dutyMax: number | null = null;
  let recyclingMinByn: number | null = null;
  let recyclingMaxByn: number | null = null;
  let ageNote: string | undefined;
  const missing: string[] = [];
  const bands = car.registration_year ? ageBoundaries(car.registration_year, new Date()) : null;
  if (kind === "electric") {
    missing.push("Государственный расчёт для электромобиля требует отдельного подтверждения применимого таможенного режима.");
  } else if (!car.registration_year) {
    missing.push("Нет года первой регистрации для определения возрастной категории пошлины.");
  } else if (!car.displacement_cc) {
    missing.push("Нет объёма двигателя для расчёта пошлины.");
  } else {
    const dues = bands?.map((ageBand) => ageBand ? customsDutyEur({ priceEur, engineCc: car.displacement_cc, ageBand, preferential: true }) : null) ?? [];
    if (dues.some((value) => value === null)) missing.push("Не удалось определить возрастную категорию пошлины.");
    else {
      const nums = dues as number[];
      dutyMin = Math.min(...nums);
      dutyMax = Math.max(...nums);
      if (dutyMin !== dutyMax) ageNote = "Диапазон учитывает отсутствие точной даты первой регистрации: возможна граница возрастной категории в течение года.";
      if (kind === "hybrid") assumptions.push("Для гибрида применена действующая в профиле ЧП формула ДВС; окончательная классификация силовой установки требует проверки документов.");
    }
  }
  const recycling = bands?.map((ageBand) => ageBand === "up_to_three_years"
    ? EUROPE_BELARUS_PRICING_PROFILE.recyclingFeeByn.upToThreeYears
    : ageBand ? EUROPE_BELARUS_PRICING_PROFILE.recyclingFeeByn.overThreeYears : null) ?? [];
  if (recycling.length && recycling.every((value): value is 624.92 | 1_282.02 => value !== null)) {
    recyclingMinByn = Math.min(...recycling);
    recyclingMaxByn = Math.max(...recycling);
  }
  const governmentFixedEur = CHINA_COMMERCIAL.svhDeclarantEur + BY_CLEARANCE_EUR;
  const fixedUsd = governmentFixedEur * rates.eurByn / rates.usdByn;
  const recycleLowUsd = recyclingMinByn === null ? 0 : recyclingMinByn / rates.usdByn;
  const recycleHighUsd = recyclingMaxByn === null ? 0 : recyclingMaxByn / rates.usdByn;
  const totalLow = dutyMin === null ? null : round(commercialUsd + fixedUsd + dutyMin * rates.eurByn / rates.usdByn + recycleLowUsd);
  const totalHigh = dutyMax === null ? null : round(commercialUsd + fixedUsd + dutyMax * rates.eurByn / rates.usdByn + recycleHighUsd);
  return {
    destination: "BY", complete: missing.length === 0, currency: "USD", total: totalLow === totalHigh ? totalLow : null,
    totalRange: totalLow !== null && totalHigh !== null ? [totalLow, totalHigh] : null,
    subtotalKnown: round(commercialUsd + fixedUsd + recycleLowUsd), missing,
    assumptions,
    rateDate: rates.rateDate,
    lines: [
      { label: "Автомобиль по цене объявления", amount: round(priceUsd), currency: "USD", note: `${priceCny.toLocaleString("ru-RU")} CNY` },
      { label: "Доставка до Хоргоса с пакетом", amount: CHINA_COMMERCIAL.deliveryToHorgosUsd, currency: "USD" },
      { label: "Хоргос — Минск", amount: CHINA_COMMERCIAL.horgosToDestinationUsd, currency: "USD" },
      { label: "Комиссия за перевод · 2% от цены авто", amount: round(commissionUsd), currency: "USD" },
      { label: "Услуга", amount: CHINA_COMMERCIAL.serviceUsd, currency: "USD" },
      { label: "СВХ и декларант · профиль ЧП", amount: CHINA_COMMERCIAL.svhDeclarantEur, currency: "EUR" },
      { label: "Таможенное оформление · профиль ЧП", amount: BY_CLEARANCE_EUR, currency: "EUR" },
      { label: "Таможенная пошлина · предварительно", amount: dutyMin === dutyMax ? dutyMin : null, currency: "EUR", note: ageNote ?? (dutyMin !== null && dutyMax !== null ? `${dutyMin}–${dutyMax} EUR` : missing[0]) },
      { label: "Утилизационный сбор", amount: recyclingMinByn === recyclingMaxByn ? recyclingMinByn : null, currency: "BYN", note: recyclingMinByn !== null && recyclingMaxByn !== null && recyclingMinByn !== recyclingMaxByn ? `${recyclingMinByn}–${recyclingMaxByn} BYN` : recyclingMinByn !== null ? `${recyclingMinByn} BYN · по профилю каталога Европы` : "Нужен год регистрации" },
    ],
    government: { dutyMinEur: dutyMin, dutyMaxEur: dutyMax, svhDeclarantEur: CHINA_COMMERCIAL.svhDeclarantEur, utilizationMinByn: recyclingMinByn, utilizationMaxByn: recyclingMaxByn, customsClearanceEur: BY_CLEARANCE_EUR, totalMinUsd: totalLow, totalMaxUsd: totalHigh },
    governmentRules: "Пошлина предварительно рассчитана по той же формуле и льготному коэффициенту 50%, что использует профиль ЧП. Утилизационный сбор взят из возрастной таблицы текущего калькулятора Европы. Подтвердить таможенную классификацию и право на льготу до сделки.",
  };
}

export async function calculateChinaRussiaQuote(car: ChinaCatalogDetail): Promise<ChinaTurnkeyQuote> {
  const priceCny = requiredPrice(car);
  const cbr = await fetchCbrRates();
  if (!cbr) throw new Error("Не удалось получить официальный курс ЦБ РФ для CNY/USD/EUR.");
  const priceRub = priceCny * cbr.CNY;
  const commissionRub = priceRub * CHINA_COMMERCIAL.transferCommission;
  const deliveryRub = CHINA_COMMERCIAL.deliveryToHorgosUsd * cbr.USD;
  const onwardDeliveryRub = CHINA_COMMERCIAL.horgosToDestinationUsd * cbr.USD;
  const serviceRub = CHINA_COMMERCIAL.serviceUsd * cbr.USD;
  const svhRub = CHINA_COMMERCIAL.svhDeclarantEur * cbr.EUR;
  const known = round(priceRub + commissionRub + deliveryRub + onwardDeliveryRub + serviceRub + svhRub);
  const assumptions = ["Комиссия 2% рассчитана только от цены автомобиля.", "Цена автомобиля пересчитана в RUB по курсу CNY ЦБ РФ; долларовые расходы — по курсу USD, тариф СВХ — по EUR.", "Возраст автомобиля передан в ТКС только по году первой регистрации; ТКС может отметить возраст как оценочный."];
  const missing: string[] = [];
  const lines: ChinaTurnkeyQuote["lines"] = [
    { label: "Автомобиль по цене объявления", amount: round(priceRub), currency: "RUB", note: `${priceCny.toLocaleString("ru-RU")} CNY` },
    { label: "Доставка до Хоргоса с пакетом", amount: round(deliveryRub), currency: "RUB", note: "$1 650" },
    { label: "Хоргос — Москва", amount: round(onwardDeliveryRub), currency: "RUB", note: "$2 500 · тот же тариф, что до Минска" },
    { label: "Комиссия за перевод · 2% от цены авто", amount: round(commissionRub), currency: "RUB" },
    { label: "Услуга", amount: round(serviceRub), currency: "RUB", note: "$500" },
    { label: "СВХ и декларант · профиль ЧП", amount: round(svhRub), currency: "RUB", note: "$150 в EUR по курсу ЦБ РФ" },
  ];
  let government: Record<string, number | null> | undefined;
  let governmentRules: string | undefined;
  if (!car.registration_year) missing.push("Нет года первой регистрации для расчёта ТКС.");
  const kind = fuelKind(car.fuel_ru);
  if (!car.power_kw && !car.power_hp) missing.push("Нет мощности двигателя для расчёта ТКС.");
  if (car.registration_year && (car.power_kw || car.power_hp)) {
    try {
      const powerKw = car.power_kw ?? (car.power_hp! / 1.3596216173);
      const electric = kind === "electric";
      const hybrid = kind === "hybrid";
      const tks = await calculateRussiaTks({ vehicle: {
        price: { amount: priceRub, currency: "RUB" },
        firstRegistration: { year: car.registration_year }, modelYear: car.registration_year,
        engineCc: car.displacement_cc,
        powertrain: russianPowertrain(car.fuel_ru),
        power: { calculationPowerKw: electric ? powerKw * 0.45 : powerKw, basis: electric ? "electric_30min" : hybrid ? "system_combined" : "combustion_rated", confidence: "ESTIMATED", sourceRef: `dongchedi:${car.sku_id}:listing-power` },
      } });
      government = { customsValueRub: tks.customsValueRub, dutyRub: tks.dutyRub, exciseRub: tks.exciseRub, vatRub: tks.vatRub, recyclingFeeRub: tks.recyclingFeeRub, customsProcessingFeeRub: tks.customsProcessingFeeRub, officialSubtotalRub: tks.officialSubtotalRub };
      governmentRules = `${tks.engine}; правила ${tks.rulesVersion}; мощность передана как оценочная из карточки источника.`;
      lines.push({ label: "Государственные платежи по расчёту ТКС", amount: round(tks.officialSubtotalRub), currency: "RUB", note: "Пошлина, акциз, НДС, утильсбор и таможенный сбор" });
    } catch {
      missing.push("ТКС не вернул расчёт государственных платежей; требуется повторная проверка.");
    }
  }
  if (!car.displacement_cc && kind !== "electric") missing.push("Нет объёма двигателя; государственная сумма ТКС может требовать уточнения по документам.");
  return {
    destination: "RU", complete: government?.officialSubtotalRub != null && missing.length === 0, currency: "RUB",
    total: government?.officialSubtotalRub != null && missing.length === 0 ? round(known + government.officialSubtotalRub) : null,
    totalRange: null, subtotalKnown: government?.officialSubtotalRub != null ? round(known + government.officialSubtotalRub) : known,
    missing, assumptions, rateDate: null, lines, government, governmentRules,
  };
}
