// Snapshot of vehicle-power e2d8934: ../vehicle-power/src/power/components.ts
import type { TksPowerBasis as PowerBasis, TksPowertrain as Propulsion } from './types';

export const PARALLEL_HYBRID_P30_PEAK_RATIO = 0.45;
export const ELECTRIC_VEHICLE_P30_PEAK_RATIO = 0.45;
const roundKw = (value: number) => Number(value.toFixed(4));

export type CalculationMeasurement = { basis: PowerBasis; kw: number };
export type CalculationComponentsInput = {
  propulsion: Propulsion;
  topology?: 'parallel' | 'sequential';
  measurements: CalculationMeasurement[];
};
export type CalculationComponents = {
  calculationPowerKw: number;
  basis: PowerBasis;
  combustionPowerKw?: number;
  electricPeakPowerKw?: number;
  electric30MinPowerKw?: number;
  systemCombinedPowerKw?: number;
  derivedP30?: { ratio: number; peakKw: number; p30Kw: number; method: 'electric_motor_peak_ratio_45_percent' | 'electric_vehicle_peak_ratio_45_percent' };
};

/**
 * Selects only TKS-compatible power bases. Peak-based estimates are opt-in so
 * persisted PowerRecords must contain derived P30 and its provenance before
 * the strict TKS adapter accepts them.
 */
export function resolveCalculationComponents(
  input: CalculationComponentsInput,
  options: { allowParallelHybridPeakFallback?: boolean; allowElectricPeakFallback?: boolean } = {},
): CalculationComponents | null {
  const get = (basis: PowerBasis) => input.measurements.find(item => item.basis === basis && Number.isFinite(item.kw) && item.kw > 0)?.kw;
  const combustion = get('combustion_rated');
  const peak = get('electric_peak');
  const measuredP30 = get('electric_30min');
  const system = get('system_combined');
  const sequential = input.propulsion === 'hybrid_sequential' || input.propulsion === 'hybrid_phev' && input.topology === 'sequential';
  const parallel = input.propulsion === 'hybrid_parallel' || input.propulsion === 'hybrid_phev' && input.topology === 'parallel';

  if (input.propulsion === 'hybrid_phev' && !input.topology) return null;
  if (input.propulsion === 'ice') {
    return combustion == null ? null : {
      calculationPowerKw: combustion,
      basis: 'combustion_rated',
      combustionPowerKw: combustion,
      ...(peak != null ? { electricPeakPowerKw: peak } : {}),
      ...(measuredP30 != null ? { electric30MinPowerKw: measuredP30 } : {}),
      ...(system != null ? { systemCombinedPowerKw: system } : {}),
    };
  }
  if (input.propulsion === 'electric' || sequential) {
    let p30 = measuredP30;
    let derivedP30: CalculationComponents['derivedP30'];
    if (input.propulsion === 'electric' && p30 == null && options.allowElectricPeakFallback && peak != null) {
      p30 = roundKw(peak * ELECTRIC_VEHICLE_P30_PEAK_RATIO);
      derivedP30 = { ratio: ELECTRIC_VEHICLE_P30_PEAK_RATIO, peakKw: peak, p30Kw: p30, method: 'electric_vehicle_peak_ratio_45_percent' };
    }
    return p30 == null ? null : {
      calculationPowerKw: p30,
      basis: 'electric_30min',
      ...(combustion != null ? { combustionPowerKw: combustion } : {}),
      ...(peak != null ? { electricPeakPowerKw: peak } : {}),
      electric30MinPowerKw: p30,
      ...(system != null ? { systemCombinedPowerKw: system } : {}),
      ...(derivedP30 ? { derivedP30 } : {}),
    };
  }
  if (parallel) {
    if (combustion == null) return null;
    let p30 = measuredP30;
    let derivedP30: CalculationComponents['derivedP30'];
    if (p30 == null && options.allowParallelHybridPeakFallback && peak != null) {
      p30 = roundKw(peak * PARALLEL_HYBRID_P30_PEAK_RATIO);
      derivedP30 = { ratio: PARALLEL_HYBRID_P30_PEAK_RATIO, peakKw: peak, p30Kw: p30, method: 'electric_motor_peak_ratio_45_percent' };
    }
    if (p30 == null) return null;
    return {
      calculationPowerKw: combustion + p30,
      basis: 'system_combined',
      combustionPowerKw: combustion,
      ...(peak != null ? { electricPeakPowerKw: peak } : {}),
      electric30MinPowerKw: p30,
      ...(system != null ? { systemCombinedPowerKw: system } : {}),
      ...(derivedP30 ? { derivedP30 } : {}),
    };
  }
  return null;
}
