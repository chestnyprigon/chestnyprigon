// Snapshot of vehicle-power e2d8934: ../vehicle-power/src/tks/core/types.ts
export type TksPowertrain = "ice" | "electric" | "hybrid_parallel" | "hybrid_sequential" | "hybrid_phev";
export type TksHybridTopology = "parallel" | "sequential";
export type TksPowerBasis = "combustion_rated" | "electric_peak" | "electric_30min" | "system_combined";
export type TksPowerConfidence = "CONFIRMED" | "PROBABLE" | "ESTIMATED";
export type TksCurrency = "RUB" | "KRW" | "USD" | "EUR" | "KZT";

export interface TksInput {
  correlation?: string;
  vehicle: {
    price: { amount: number; currency: TksCurrency };
    firstRegistration?: { year: number; month?: number; day?: number };
    modelYear?: number;
    engineCc: number | null;
    powertrain: TksPowertrain;
    hybridTopology?: TksHybridTopology;
    power: {
      calculationPowerKw: number;
      basis: TksPowerBasis;
      confidence: TksPowerConfidence;
      sourceRef: string;
      researchRef?: string;
      combustionPowerKw?: number;
      electricPeakPowerKw?: number;
      electric30MinPowerKw?: number;
      systemCombinedPowerKw?: number;
      hybridDvsAboveElectric30Min?: boolean;
    };
  };
  calculationDate?: string;
  clearanceDays?: number;
  officialRates?: {
    rubPerUnit: Record<TksCurrency, number>;
    effectiveDate: string;
    fetchedAt: string;
    source: string;
  };
}

/** Explicit pickup/8704 calculation profile. Its mass is an input assumption, never a vehicle specification. */
export interface TksPickupInput extends Omit<TksInput, "vehicle"> {
  calculationProfile: "pickup_v1";
  vehicle: TksInput["vehicle"] & {
    powertrain: "ice" | "electric" | "hybrid_parallel" | "hybrid_sequential" | "hybrid_phev";
    fuelType: "gasoline" | "diesel" | "electric" | "gasoline_electric" | "diesel_electric";
  };
  pickup: {
    /** TKS pickup contour expects technically permissible maximum mass in metric tonnes. */
    maximumPermissibleMassKg: number;
    massProvenance: { type: "customer_assumption"; reference: string };
    importer: "individual" | "legal_entity";
    classification: "pickup_8704_assumed";
  };
}

export interface TksPickupResult {
  engine: "koredigital-tks";
  calculationProfile: "pickup_v1";
  rulesVersion: string;
  calculationDate: string;
  estimatedClearanceDate: string;
  preliminary: true;
  classification: { position: "8704"; status: "assumed_preliminary"; basis: "pickup_8704_assumed"; tnVedCode: string };
  assumptions: { maximumPermissibleMassKg: number; provenance: { type: "customer_assumption"; reference: string } };
  importer: "individual" | "legal_entity";
  age: { yearsAtClearance: number; referenceDate: string; basis: string; assumed: boolean };
  customsValueRub: number;
  dutyRub: number;
  exciseRub: 0;
  vatRub: number;
  recyclingFeeRub: number;
  /** Calendar year of the legally scheduled recycling-fee coefficient selected from estimated clearance date. */
  recyclingFeeTariffYear?: number;
  customsProcessingFeeRub: number;
  officialSubtotalRub: number;
  rates: TksRateSnapshot;
  ruleProvenance: Array<{ component: string; source: string; rule: string }>;
  disclaimer: string;
}

export interface TksRateSnapshot {
  rubPerUnit: Record<TksCurrency, number>;
  effectiveDate: string;
  fetchedAt: string;
  source: string;
}

export interface TksResult {
  engine: "koredigital-tks";
  rulesVersion: string;
  calculationDate: string;
  estimatedClearanceDate: string;
  vehicle: {
    price: { amount: number; currency: TksCurrency };
    engineCc: number | null;
    powertrain: TksPowertrain;
    hybridTopology: TksHybridTopology | null;
  };
  age: { yearsAtClearance: number; referenceDate: string; basis: string; assumed: boolean };
  power: {
    calculationPowerKw: number;
    calculationBasis: TksPowerBasis;
    calculationRule: "vehicle_power_calculation" | "parallel_component_sum" | "electric_30min";
    confidence: TksPowerConfidence;
    sourceRef: string;
    researchRef: string | null;
    components: Record<string, number | null>;
    hybridDvsAboveElectric30Min: boolean | null;
  };
  customsValueRub: number;
  dutyRub: number;
  exciseRub: number;
  vatRub: number;
  recyclingFeeRub: number;
  /** Calendar year of the legally scheduled recycling-fee coefficient selected from estimated clearance date. */
  recyclingFeeTariffYear?: number;
  customsProcessingFeeRub: number;
  officialSubtotalRub: number;
  rates: TksRateSnapshot;
  ruleProvenance: Array<{ component: string; source: string; rule: string }>;
  disclaimer: string;
}
