import "server-only";
import type { ChinaCatalogDetail, ChinaCatalogFacets, ChinaCatalogFilters, ChinaCatalogPage } from "./types";

function backend() {
  if (process.env.NODE_ENV === "production") return "supabase" as const;
  const configured = process.env.CHINA_CATALOG_BACKEND?.trim();
  return configured === "supabase" ? "supabase" as const : "local" as const;
}

export async function getChinaCatalogPage(filters: ChinaCatalogFilters): Promise<ChinaCatalogPage> {
  if (backend() === "supabase") {
    const { getSupabaseChinaListings } = await import("./supabase-catalog");
    return getSupabaseChinaListings(filters);
  }
  const { getLocalChinaListings } = await import("./local-catalog");
  return getLocalChinaListings(filters);
}

export async function getChinaCatalogFacets(brand?: string): Promise<ChinaCatalogFacets> {
  if (backend() === "supabase") {
    const { getSupabaseChinaFacets } = await import("./supabase-catalog");
    return getSupabaseChinaFacets(brand);
  }
  const { getLocalChinaFacets } = await import("./local-catalog");
  return getLocalChinaFacets(brand);
}

export async function getChinaCatalogListing(skuId: string): Promise<ChinaCatalogDetail | null> {
  if (backend() === "supabase") {
    const { getSupabaseChinaListing } = await import("./supabase-catalog");
    return getSupabaseChinaListing(skuId);
  }
  const { getLocalChinaListing } = await import("./local-catalog");
  return getLocalChinaListing(skuId);
}

export { formatCny, formatKm } from "./format";
export type { ChinaCatalogDetail, ChinaCatalogFacets, ChinaCatalogFilters, ChinaCatalogListing, ChinaCatalogPage } from "./types";
