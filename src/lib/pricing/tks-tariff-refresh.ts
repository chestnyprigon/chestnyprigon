export const CURRENT_RECYCLING_FEE_TARIFF_YEAR = 2027;

export type StoredRussiaSnapshot = {
  source: "korea" | "europe";
  listing_id: string;
  calculation: unknown;
};

/** Select only completed Vehicle Power TKS snapshots whose fee year is outdated or unknown. */
export function needsTksTariffRefresh(row: StoredRussiaSnapshot): boolean {
  if (!row.calculation || typeof row.calculation !== "object" || Array.isArray(row.calculation)) return false;
  const calculation = row.calculation as Record<string, unknown>;
  const tks = calculation.tks;
  if (!tks || typeof tks !== "object" || Array.isArray(tks)) return false;
  const metadata = tks as Record<string, unknown>;
  if (metadata.engine !== "koredigital-tks") return false;
  const estimatedDateYear = typeof metadata.estimatedClearanceDate === "string"
    ? Number(metadata.estimatedClearanceDate.slice(0, 4))
    : Number.NaN;
  const tariffYear = Number(metadata.recyclingFeeTariffYear ?? estimatedDateYear);
  return tariffYear !== CURRENT_RECYCLING_FEE_TARIFF_YEAR;
}
