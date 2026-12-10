import "server-only";

import { customsDutyEur, vehicleAgeBand } from "@/lib/pricing/chestny-prigon-profile";
import { fetchCbrRates } from "@/lib/pricing/cbr-rates";
import { fetchNbrbChinaRates } from "@/lib/pricing/nbrb-rates";
import { calculateRussiaTks, resolveBestPowerRecord } from "@/lib/pricing/vehicle-power-tks";
import { EUROPE_BELARUS_PRICING_PROFILE } from "@/lib/pricing/europe-belarus";
import type { ChinaCatalogDetail } from "./types";
import { getChinaEngineDisplacementCc } from "./engine-displacement";

const CHINA_COMMERCIAL = { deliveryToHorgosUsd: 1_650, horgosToDestinationUsd: 2_500, transferCommission: 0.02, serviceUsd: 500, svhDeclarantEur: 150 } as const;
const BY_CLEARANCE_EUR = 40;
const round = (value: number) => Math.round(value * 100) / 100;

export type ChinaTurnkeyQuote = {
  destination: "BY" | "RU";
  complete: boolean;
  currency: "USD" | "RUB" | "EUR" | "BYN";
  total: number | null;
  subtotalKnown: number | null;
  missing: string[];
  assumptions: string[];
  rateDate: string | null;
  lines: Array<{ label: string; amount: number | null; currency: "USD" | "RUB" | "EUR" | "BYN" }>;
  government?: Record<string, number | null>;
  governmentRules?: string;
};

export type ChinaTurnkeyDisplayQuote = Pick<ChinaTurnkeyQuote, "destination" | "complete" | "currency" | "total" | "subtotalKnown" | "missing" | "rateDate" | "lines">;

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

export async function calculateChinaBelarusQuote(car: ChinaCatalogDetail): Promise<ChinaTurnkeyQuote> {
  const priceCny = requiredPrice(car);
  const rates = await fetchNbrbChinaRates();
  const priceUsd = priceCny * rates.usdPerCny;
  const priceEur = (priceCny * rates.cnyByn) / rates.eurByn;
  const commissionUsd = priceUsd * CHINA_COMMERCIAL.transferCommission;
  const commercialUsd = priceUsd + CHINA_COMMERCIAL.deliveryToHorgosUsd + CHINA_COMMERCIAL.horgosToDestinationUsd + commissionUsd + CHINA_COMMERCIAL.serviceUsd;
  const kind = fuelKind(car.fuel_ru);
  const assumptions = ["Комиссия 2% рассчитана только от цены автомобиля.", "Курс пересчёта CNY/BYN/USD/EUR — официальный курс НБРБ на указанную дату.", "Коммерческие строки взяты из тарифов заказчика и текущего профиля ЧП для СВХ/оформления/утилизационного сбора."];
  const engineDisplacement = getChinaEngineDisplacementCc(car);
  if (engineDisplacement?.source === "liters") assumptions.push("Объём двигателя взят из комплектации в литрах и переведён в см³ для предварительного расчёта.");
  let dutyEur: number | null = null;
  let recyclingByn: number | null = null;
  const missing: string[] = [];
  const ageBand = car.registration_year ? vehicleAgeBand(`${car.registration_year}-01-01`, new Date()) : null;
  if (kind === "electric") {
    missing.push("Государственный расчёт для электромобиля требует отдельного подтверждения применимого таможенного режима.");
  } else if (!car.registration_year) {
    missing.push("Нет года первой регистрации для определения возрастной категории пошлины.");
  } else if (!ageBand) {
    missing.push("Не удалось определить возрастную категорию автомобиля.");
  } else if (!engineDisplacement) {
    missing.push("Нет объёма двигателя для расчёта пошлины.");
  } else {
    dutyEur = customsDutyEur({ priceEur, engineCc: engineDisplacement.cc, ageBand, preferential: true });
    if (kind === "hybrid") assumptions.push("Для гибрида использованы характеристики двигателя внутреннего сгорания.");
  }
  if (ageBand) recyclingByn = ageBand === "up_to_three_years"
    ? EUROPE_BELARUS_PRICING_PROFILE.recyclingFeeByn.upToThreeYears
    : EUROPE_BELARUS_PRICING_PROFILE.recyclingFeeByn.overThreeYears;
  const governmentFixedEur = CHINA_COMMERCIAL.svhDeclarantEur + BY_CLEARANCE_EUR;
  const fixedUsd = governmentFixedEur * rates.eurByn / rates.usdByn;
  const knownDutyUsd = dutyEur === null ? 0 : dutyEur * rates.eurByn / rates.usdByn;
  const knownRecyclingUsd = recyclingByn === null ? 0 : recyclingByn / rates.usdByn;
  const total = dutyEur !== null && recyclingByn !== null ? round(commercialUsd + fixedUsd + knownDutyUsd + knownRecyclingUsd) : null;
  return {
    destination: "BY", complete: total !== null && missing.length === 0, currency: "USD", total,
    subtotalKnown: round(commercialUsd + fixedUsd + knownDutyUsd + knownRecyclingUsd), missing,
    assumptions,
    rateDate: rates.rateDate,
    lines: [
      { label: "Автомобиль", amount: round(priceUsd), currency: "USD" },
      { label: "Доставка до Хоргоса с пакетом", amount: CHINA_COMMERCIAL.deliveryToHorgosUsd, currency: "USD" },
      { label: "Доставка Хоргос — Минск", amount: CHINA_COMMERCIAL.horgosToDestinationUsd, currency: "USD" },
      { label: "Комиссия за перевод", amount: round(commissionUsd), currency: "USD" },
      { label: "Услуги компании", amount: CHINA_COMMERCIAL.serviceUsd, currency: "USD" },
      { label: "СВХ и декларант", amount: CHINA_COMMERCIAL.svhDeclarantEur, currency: "EUR" },
      { label: "Таможенная пошлина", amount: dutyEur, currency: "EUR" },
      { label: "Утилизационный сбор", amount: recyclingByn, currency: "BYN" },
      { label: "Таможенное оформление", amount: BY_CLEARANCE_EUR, currency: "EUR" },
    ],
    government: { dutyEur, svhDeclarantEur: CHINA_COMMERCIAL.svhDeclarantEur, utilizationByn: recyclingByn, customsClearanceEur: BY_CLEARANCE_EUR, totalUsd: total },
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
  const engineDisplacement = getChinaEngineDisplacementCc(car);
  if (engineDisplacement?.source === "liters") assumptions.push("Объём двигателя взят из комплектации в литрах и переведён в см³ для предварительного расчёта.");
  const missing: string[] = [];
  const lines: ChinaTurnkeyQuote["lines"] = [
    { label: "Автомобиль", amount: round(priceRub), currency: "RUB" },
    { label: "Доставка до Хоргоса с пакетом", amount: round(deliveryRub), currency: "RUB" },
    { label: "Доставка Хоргос — Москва", amount: round(onwardDeliveryRub), currency: "RUB" },
    { label: "Комиссия за перевод", amount: round(commissionRub), currency: "RUB" },
    { label: "Услуги компании", amount: round(serviceRub), currency: "RUB" },
    { label: "СВХ и декларант", amount: round(svhRub), currency: "RUB" },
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
      const powertrain = russianPowertrain(car.fuel_ru);
      const baseVehicle = {
        price: { amount: priceRub, currency: "RUB" as const },
        firstRegistration: { year: car.registration_year }, modelYear: car.registration_year,
        engineCc: engineDisplacement?.cc ?? null, powertrain,
      };
      let hybridPowerRecord: Awaited<ReturnType<typeof resolveBestPowerRecord>> | null = null;
      if (hybrid) {
        try {
          const resolved = await resolveBestPowerRecord({
            brand: car.brand_en,
            model: car.model_name_latin,
            ...(car.trim_en ? { trim: car.trim_en } : {}),
            year: car.registration_year,
            firstRegistrationYear: car.registration_year,
            ...(engineDisplacement?.cc ? { engineCc: engineDisplacement.cc } : {}),
            ...(car.fuel_ru ? { fuelType: car.fuel_ru } : {}),
            market: "China",
            powertrain,
            combustionKw: powerKw,
          });
          if (resolved.propulsion === powertrain) hybridPowerRecord = resolved;
        } catch {
          // Use the same project fallback as the Korea/Europe TKS path when no China power record matches.
        }
      }
      const estimatedHybridSystemKw = round(powerKw * 1.1125);
      const tks = hybrid
        ? await calculateRussiaTks({
          vehicle: {
            ...baseVehicle,
            ...(hybridPowerRecord ? { powerRecord: hybridPowerRecord } : {
              power: {
                calculationPowerKw: estimatedHybridSystemKw,
                basis: "system_combined" as const,
                confidence: "ESTIMATED" as const,
                sourceRef: `dongchedi:${car.sku_id}:hybrid-system-estimate`,
                combustionPowerKw: powerKw,
                electric30MinPowerKw: round(powerKw * 0.1125),
                systemCombinedPowerKw: estimatedHybridSystemKw,
                hybridDvsAboveElectric30Min: true,
              },
            }),
          },
        })
        : await calculateRussiaTks({
          vehicle: {
            ...baseVehicle,
            power: { calculationPowerKw: electric ? powerKw * 0.45 : powerKw, basis: electric ? "electric_30min" : "combustion_rated", confidence: "ESTIMATED", sourceRef: `dongchedi:${car.sku_id}:listing-power` },
          },
        });
      government = { customsValueRub: tks.customsValueRub, dutyRub: tks.dutyRub, exciseRub: tks.exciseRub, vatRub: tks.vatRub, recyclingFeeRub: tks.recyclingFeeRub, customsProcessingFeeRub: tks.customsProcessingFeeRub, officialSubtotalRub: tks.officialSubtotalRub };
      governmentRules = `${tks.engine}; правила ${tks.rulesVersion}; мощность передана как оценочная из карточки источника.`;
      const governmentItems = [
        ["Таможенная пошлина", tks.dutyRub],
        ["Акциз", tks.exciseRub],
        ["НДС", tks.vatRub],
        ["Утилизационный сбор", tks.recyclingFeeRub],
        ["Таможенный сбор за оформление", tks.customsProcessingFeeRub],
      ] as const;
      lines.push(...governmentItems.filter(([, amount]) => amount > 0).map(([label, amount]) => ({ label, amount: round(amount), currency: "RUB" as const })));
    } catch {
      missing.push("ТКС не вернул расчёт государственных платежей; требуется повторная проверка.");
    }
  }
  if (!engineDisplacement && kind !== "electric") missing.push("Нет объёма двигателя для расчёта ТКС.");
  return {
    destination: "RU", complete: government?.officialSubtotalRub != null && missing.length === 0, currency: "RUB",
    total: government?.officialSubtotalRub != null && missing.length === 0 ? round(known + government.officialSubtotalRub) : null,
    subtotalKnown: government?.officialSubtotalRub != null ? round(known + government.officialSubtotalRub) : known,
    missing, assumptions, rateDate: null, lines, government, governmentRules,
  };
}
