// Snapshot of vehicle-power e2d8934: ../vehicle-power/src/tks/core/calculate.ts
import {
  tksCustomsFeeRub, tksDutyVolumeRate, tksNewPriceRate,
  tksUtilCoefficientKwForPropulsion, tksStpExciseRub,
} from "./rules";
import type { TksInput, TksRateSnapshot, TksResult } from "./types";
import { resolveCalculationComponents } from "./components";

export const TKS_ENGINE_VERSION = "koredigital-ru-individual-tks-2026.06";
export const TKS_RULES_SOURCE = "TL Auto src/server/calc/tks-rules.ts; extracted without modification from 1442f11367883ec7dcc17ddf1305ec9e7b7cb3e5";
const UTIL_BASE_RUB = 20_000;
const DEFAULT_CLEARANCE_DAYS = 30;
const roundRub = (value: number) => Math.round(value * 100) / 100;

function clearanceDate(from: Date, days: number) {
  const result = new Date(from);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function registrationDate(input: TksInput): { date: Date; basis: string; assumed: boolean } {
  const reg = input.vehicle.firstRegistration;
  if (reg) {
    const month = reg.month ?? 6;
    const day = reg.day ?? 15;
    const normalized = new Date(Date.UTC(reg.year, month - 1, day));
    if (normalized.getUTCFullYear() !== reg.year || normalized.getUTCMonth() !== month - 1 || normalized.getUTCDate() !== day) throw new Error("firstRegistration is not a calendar date");
    return {
      date: normalized,
      basis: reg.day != null ? "first_registration_exact" : reg.month != null ? "first_registration_month_midpoint" : "first_registration_year_midyear_fallback",
      assumed: reg.day == null,
    };
  }
  if (input.vehicle.modelYear == null) throw new Error("firstRegistration or modelYear is required");
  return { date: new Date(Date.UTC(input.vehicle.modelYear, 5, 15)), basis: "model_year_midyear_fallback", assumed: true };
}

function calcDuty(priceRub: number, engineCc: number, ageYears: number, eurRub: number) {
  const priceEur = priceRub / eurRub;
  let eurPerCc: number;
  let percent = 0;
  if (ageYears < 3) {
    const band = tksNewPriceRate(priceEur);
    eurPerCc = band.eurPerCc;
    percent = band.percent;
  } else if (ageYears <= 5) {
    eurPerCc = tksDutyVolumeRate("from_3_to_5", engineCc);
  } else {
    // TL Auto's source calculator deliberately uses the same >5-year volume table
    // for both its 5–7 and over-7 bands, as the source table values are identical.
    eurPerCc = tksDutyVolumeRate("over_7", engineCc);
  }
  const byVolume = engineCc * eurPerCc * eurRub;
  const byValue = ageYears < 3 ? priceEur * percent * eurRub : 0;
  return { rub: roundRub(Math.max(byVolume, byValue)), eurPerCc, percent };
}

export function calculateTks(input: TksInput, rates: TksRateSnapshot): TksResult {
  const v = input.vehicle;
  const topology = v.powertrain === "hybrid_phev" ? v.hybridTopology : v.powertrain === "hybrid_sequential" ? "sequential" : v.powertrain === "hybrid_parallel" ? "parallel" : undefined;
  if (v.powertrain === "hybrid_phev" && !topology) throw new Error("hybrid_topology_required");
  const sequential = topology === "sequential";
  const calcDate = input.calculationDate ? new Date(input.calculationDate) : new Date();
  if (!Number.isFinite(calcDate.getTime())) throw new Error("calculationDate is invalid");
  const days = input.clearanceDays ?? DEFAULT_CLEARANCE_DAYS;
  if (!Number.isInteger(days) || days < 0 || days > 180) throw new Error("clearanceDays must be from 0 to 180");
  const clearance = clearanceDate(calcDate, days);
  const reg = registrationDate(input);
  const ageYears = (clearance.getTime() - reg.date.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
  if (ageYears < 0) throw new Error("firstRegistration is after the clearance date");
  const cc = v.engineCc ?? 0;
  const p = v.power;
  const confidenceAllowed = ["CONFIRMED", "PROBABLE", "ESTIMATED"].includes(p.confidence);
  if (!confidenceAllowed) throw new Error("Power confidence is unsupported");
  if (v.powertrain === "electric" && p.basis !== "electric_30min") throw new Error("electric_30min_power_required");
  if (sequential && p.basis === "electric_peak") throw new Error("electric_30min_power_required");
  if (v.powertrain === "ice" && p.basis !== "combustion_rated") throw new Error("combustion_rated_power_required");
  const parallel = topology === "parallel";
  if (parallel && (p.combustionPowerKw == null || p.electric30MinPowerKw == null)) throw new Error("parallel_hybrid_components_required");
  if (v.powertrain === "electric" && v.engineCc !== null) throw new Error("electric vehicles must have engineCc=null");
  if (v.powertrain !== "electric" && (v.engineCc == null || v.engineCc <= 0)) throw new Error("combustion engine displacement is required");

  // TKS parallel-hybrid rule: declared ICE rating + maximum 30-minute electric
  // motor power. Electric peak and published system output are evidence only.
  const components = resolveCalculationComponents({
    propulsion: v.powertrain,
    topology,
    measurements: [
      { basis: "combustion_rated" as const, kw: p.combustionPowerKw ?? (p.basis === "combustion_rated" ? p.calculationPowerKw : Number.NaN) },
      { basis: "electric_peak" as const, kw: p.electricPeakPowerKw ?? Number.NaN },
      { basis: "electric_30min" as const, kw: p.electric30MinPowerKw ?? (p.basis === "electric_30min" ? p.calculationPowerKw : Number.NaN) },
      { basis: "system_combined" as const, kw: p.systemCombinedPowerKw ?? (p.basis === "system_combined" ? p.calculationPowerKw : Number.NaN) },
    ],
  });
  if (!components) throw new Error(v.powertrain === "electric" || sequential ? "electric_30min_power_required" : parallel ? "parallel_hybrid_components_required" : "combustion_rated_power_required");
  const dvsKw = components.combustionPowerKw;
  const electricCalcKw = components.electric30MinPowerKw;
  const selectedKw = components.calculationPowerKw;
  const calculationRule = v.powertrain === "electric" || sequential ? "electric_30min" : parallel ? "parallel_component_sum" : "vehicle_power_calculation";
  if (!Number.isFinite(selectedKw) || selectedKw <= 0) throw new Error("calculation power must be positive");
  const propulsion = v.powertrain === "hybrid_phev" ? (sequential ? "hybrid_sequential" : "hybrid_parallel") : v.powertrain;
  const stp = propulsion === "electric" || sequential;
  const customValue = v.price.amount * rates.rubPerUnit[v.price.currency];
  const dutyRub = stp ? roundRub(customValue * 0.15) : calcDuty(customValue, cc, ageYears, rates.rubPerUnit.EUR).rub;
  const excise = stp ? roundRub(tksStpExciseRub(selectedKw)) : 0;
  const vat = stp ? roundRub((customValue + dutyRub + excise) * 0.22) : 0;
  const recyclingFeeTariffYear = clearance.getUTCFullYear() >= 2027 ? 2027 : 2026;
  const utility = tksUtilCoefficientKwForPropulsion(selectedKw, cc, ageYears < 3 ? "under_3" : "older", propulsion, recyclingFeeTariffYear);
  const recycling = Math.round(UTIL_BASE_RUB * utility);
  const processing = tksCustomsFeeRub(customValue);
  const subtotal = roundRub(dutyRub + excise + vat + recycling + processing);
  return {
    engine: "koredigital-tks", rulesVersion: TKS_ENGINE_VERSION,
    calculationDate: calcDate.toISOString(), estimatedClearanceDate: clearance.toISOString(),
    vehicle: { price: v.price, engineCc: v.engineCc, powertrain: v.powertrain, hybridTopology: topology ?? null },
    age: { yearsAtClearance: Number(ageYears.toFixed(3)), referenceDate: reg.date.toISOString(), basis: reg.basis, assumed: reg.assumed },
    power: {
      calculationPowerKw: selectedKw, calculationBasis: (stp && (v.powertrain === "electric" || sequential) ? "electric_30min" : parallel ? "system_combined" : p.basis),
      calculationRule,
      confidence: p.confidence, sourceRef: p.sourceRef, researchRef: p.researchRef ?? null,
      components: { combustionPowerKw: dvsKw ?? null, electricPeakPowerKw: components.electricPeakPowerKw ?? null, electric30MinPowerKw: electricCalcKw ?? null, systemCombinedPowerKw: components.systemCombinedPowerKw ?? null },
      hybridDvsAboveElectric30Min: dvsKw != null && electricCalcKw != null ? dvsKw > electricCalcKw : p.hybridDvsAboveElectric30Min ?? null,
    },
    customsValueRub: roundRub(customValue), dutyRub, exciseRub: excise, vatRub: vat,
    recyclingFeeRub: recycling, recyclingFeeTariffYear, customsProcessingFeeRub: processing, officialSubtotalRub: subtotal,
    rates, ruleProvenance: [
      { component: "duty", source: TKS_RULES_SOURCE, rule: "individual vehicle duty by age, customs value and engine displacement; STP 15% where source logic requires" },
      { component: "excise", source: TKS_RULES_SOURCE, rule: "2026 STP power bands in RUB per 0.75 kW; electric continuous/30-minute power" },
      { component: "vat", source: TKS_RULES_SOURCE, rule: "22% STP tax base (customs value + duty + excise)" },
      { component: "recycling_fee", source: TKS_RULES_SOURCE, rule: "2026/2027 utilization coefficient by propulsion, age, displacement and power" },
      { component: "customs_processing_fee", source: TKS_RULES_SOURCE, rule: "customs value fee bands" },
    ],
    disclaimer: "Предварительный расчёт; итог зависит от документов автомобиля и даты оформления. PROBABLE/ESTIMATED power inputs retain their original confidence and source provenance.",
  };
}
