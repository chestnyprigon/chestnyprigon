import "server-only";
import { unstable_cache } from "next/cache";
import { createSupabasePublicServerClient } from "@/lib/supabase/public-client";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { ChinaCatalogDetail, ChinaCatalogFacets, ChinaCatalogFilters, ChinaCatalogListing, ChinaCatalogPage } from "./types";
import { chinaModelFacet, chinaModelName } from "./model-names";

const PAGE_SIZE = 24;
function isStatementTimeout(error: { code?: string; message?: string } | null | undefined): boolean {
  return Boolean(error && (error.code === "57014" || /statement timeout|canceling statement/i.test(error.message || "")));
}

const LISTING_COLUMNS = [
  "sku_id","source_url","brand_id","brand_key","brand_name_en","brand_name_ru","series_id","series_name_latin","title_latin",
  "trim_profile_id","trim_name_latin","model_year","registration_year","mileage_km","price_cny","price_class","price_label_ru",
  "has_finance_offer","fuel_ru","displacement_cc","power_kw","power_hp","transmission_ru","drive_ru","seats","body_ru","photos_count",
  "range_km","city_ru","car_id","primary_image_url","source_checked_at","source_first_seen_at","source_last_seen_at",
  "inspection_report_status","inspection_display_label","inspection_source_provider","inspection_report_date",
  "has_defect_imgs_evidence","inspection_source_notice","has_reviewed_inspection_details",
].join(",");

type PublicListing = Database["public"]["Views"]["china_catalog_public_listings"]["Row"];
type PublicImage = Database["public"]["Views"]["china_catalog_public_images"]["Row"];
type PublicOption = Database["public"]["Views"]["china_catalog_public_trim_options"]["Row"];

function mapListing(row: PublicListing): ChinaCatalogListing {
  const model_name_latin = chinaModelName(row.brand_name_en, row.series_id, row.series_name_latin);
  return {
    sku_id: row.sku_id, source_url: row.source_url, brand_en: row.brand_name_en, brand_ru: row.brand_name_ru,
    series_id: row.series_id, series_ru: row.series_name_latin, model_name_latin,
    title_ru: null, title_latin: row.title_latin, trim_en: row.trim_name_latin,
    trim_match_status: row.trim_name_latin ? "normalized" : null, registration_year: row.registration_year,
    mileage_km: row.mileage_km, price_cny: Number(row.price_cny),
    price_class: row.price_class === "cash_price_negotiable" ? "cash_price_negotiable" : "fixed_cash_price",
    price_type_ru: row.price_label_ru, has_finance_offer: row.has_finance_offer, fuel_ru: row.fuel_ru,
    displacement_cc: row.displacement_cc, power_kw: row.power_kw, power_hp: row.power_hp,
    transmission_ru: row.transmission_ru, drive_ru: row.drive_ru, seats: row.seats, body_ru: row.body_ru,
    range_km: row.range_km, city_ru: row.city_ru, car_id: row.car_id, main_photo_url: row.primary_image_url,
    gallery_photo_urls: row.primary_image_url ? [row.primary_image_url] : [],
    photos_count: row.photos_count, inspection_report_status: row.inspection_report_status || "no_detailed_report",
    inspection_display_label: row.inspection_display_label || "Подробный отчёт осмотра не предоставлен",
    inspection_source_provider: row.inspection_source_provider || "none",
    has_defect_imgs_evidence: Boolean(row.has_defect_imgs_evidence),
    source_checked_at: row.source_checked_at,
  };
}

function filterQuery<T extends { ilike: (column: string, pattern: string) => T }>(query: T, value: string) {
  const escaped = value.trim().replace(/[\\%_]/g, "\\$&");
  return query.ilike("title_latin", `%${escaped}%`);
}

function applyFilters<T extends {
  eq: (column: string, value: string | number | boolean) => T;
  gte: (column: string, value: number) => T;
  lte: (column: string, value: number) => T;
  ilike: (column: string, pattern: string) => T;
  or: (filters: string) => T;
}>(query: T, filters: ChinaCatalogFilters) {
  if (filters.brand) query = query.eq("brand_key", filters.brand.toLowerCase());
  if (filters.model) query = query.eq("series_name_latin", filters.model);
  if (filters.registrationYearMin !== undefined) query = query.gte("registration_year", filters.registrationYearMin);
  if (filters.registrationYearMax !== undefined) query = query.lte("registration_year", filters.registrationYearMax);
  if (filters.mileageMin !== undefined) query = query.gte("mileage_km", filters.mileageMin);
  if (filters.mileageMax !== undefined) query = query.lte("mileage_km", filters.mileageMax);
  if (filters.displacementMin !== undefined && filters.displacementMin > 0) query = query.gte("displacement_cc", filters.displacementMin);
  if (filters.displacementMax !== undefined && filters.displacementMax < 10000) query = query.lte("displacement_cc", filters.displacementMax);
  if (filters.powerMinHp !== undefined && filters.powerMinHp > 0) query = query.gte("power_hp", filters.powerMinHp);
  if (filters.powerMaxHp !== undefined && filters.powerMaxHp < 5000) query = query.lte("power_hp", filters.powerMaxHp);
  if (filters.priceMin !== undefined) query = query.gte("price_cny", filters.priceMin);
  if (filters.priceMax !== undefined) query = query.lte("price_cny", filters.priceMax);
  if (filters.fuel) query = query.eq("fuel_ru", filters.fuel);
  if (filters.transmission) query = query.eq("transmission_ru", filters.transmission);
  if (filters.drive) query = query.eq("drive_ru", filters.drive);
  if (filters.bodyType) query = query.eq("body_ru", filters.bodyType);
  if (filters.priceClass) query = query.eq("price_class", filters.priceClass);
  if (filters.inspectionReport === "with") query = query.eq("inspection_report_status", "detailed_dongchedi_report");
  if (filters.inspectionReport === "without") query = query.or("inspection_report_status.is.null,inspection_report_status.neq.detailed_dongchedi_report");
  if (filters.query) query = filterQuery(query, filters.query);
  return query;
}

function facetPayload(value: Json, brand = ""): ChinaCatalogFacets {
  const payload = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, Json | undefined> : {};
  const facets = (key: string) => {
    const list = payload[key];
    if (!Array.isArray(list)) return [];
    return list.flatMap((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const row = item as Record<string, Json | undefined>;
      if (typeof row.value !== "string" || typeof row.label !== "string") return [];
      return [{ value: row.value, label: row.label, ...(typeof row.count === "number" ? { count: row.count } : {}) }];
    });
  };
  const ranges = payload.ranges && typeof payload.ranges === "object" && !Array.isArray(payload.ranges) ? payload.ranges as Record<string, Json | undefined> : {};
  const priceClasses = new Map<string, ChinaCatalogFacets["priceClasses"][number]>();
  for (const item of facets("priceClasses")) {
    const label = item.value === "cash_price_negotiable" ? "Цена обсуждается" : "Фиксированная полная цена";
    const existing = priceClasses.get(item.value);
    priceClasses.set(item.value, { value: item.value, label, count: (existing?.count || 0) + (item.count || 0) });
  }
  return {
    brands: facets("brands"), models: facets("models").map((item) => chinaModelFacet(brand, item)), fuels: facets("fuels"), transmissions: facets("transmissions"),
    drives: facets("drives"), bodyTypes: facets("bodyTypes"), priceClasses: [...priceClasses.values()], inspectionReports: facets("inspectionReports"),
    ranges: { count: Number(ranges.count || 0), priceMin: typeof ranges.priceMin === "number" ? ranges.priceMin : null,
      priceMax: typeof ranges.priceMax === "number" ? ranges.priceMax : null,
      yearMin: typeof ranges.yearMin === "number" ? ranges.yearMin : null,
      yearMax: typeof ranges.yearMax === "number" ? ranges.yearMax : null },
    preparedAt: null,
  };
}

async function getSupabaseChinaFacetsUncached(brand?: string) {
  const normalizedBrand = brand?.toLowerCase();
  // A single Postgres statement_timeout can happen while other catalogue
  // requests are being served. Retry only that transient error once so it
  // cannot turn the whole Server Component render into an error page.
  const request = () => createSupabasePublicServerClient().rpc("get_china_catalog_facets", {
    p_brand: normalizedBrand || null,
  });
  let response = await request();
  if (isStatementTimeout(response.error)) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    response = await request();
  }
  if (response.error) throw new Error(`China catalogue facets unavailable: ${response.error.message}`);

  if (!brand) {
    // The model selector is disabled until a make is chosen. Avoid building and
    // transferring hundreds of irrelevant model options on the initial page.
    const result = facetPayload(response.data, "");
    result.models = [];
    return result;
  }
  return facetPayload(response.data, normalizedBrand || "");
}

const getCachedSupabaseChinaFacets = unstable_cache(
  async (brand: string) => getSupabaseChinaFacetsUncached(brand || undefined),
  ["china-catalog-facets-v3-mercedes"],
  { revalidate: 300 },
);

export function getSupabaseChinaFacets(brand?: string): Promise<ChinaCatalogFacets> {
  return getCachedSupabaseChinaFacets(brand?.toLowerCase() || "");
}

async function getSupabaseChinaListingsUncached(filters: ChinaCatalogFilters): Promise<ChinaCatalogPage> {
  const client = createSupabasePublicServerClient();
  const page = Math.max(1, Math.min(10_000, Math.trunc(filters.page || 1)));
  const offset = (page - 1) * PAGE_SIZE;
  const order = filters.sort === "price-asc" ? { column: "price_cny", ascending: true }
    : filters.sort === "price-desc" ? { column: "price_cny", ascending: false }
      : filters.sort === "mileage-asc" ? { column: "mileage_km", ascending: true }
        : { column: "source_checked_at", ascending: false };
  const readListingPage = async () => {
    let query = client.from("china_catalog_public_listings").select(LISTING_COLUMNS, { count: "exact" });
    query = applyFilters(query, filters);
    return query.order(order.column, { ascending: order.ascending, nullsFirst: false })
      .order("sku_id", { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
  };
  const fetchListingPage = async () => {
    let result = await readListingPage();
    if (isStatementTimeout(result.error)) {
      await new Promise((resolve) => setTimeout(resolve, 120));
      result = await readListingPage();
    }
    return result;
  };
  const [listingResult, facets] = await Promise.all([
    fetchListingPage(),
    getSupabaseChinaFacets(filters.brand),
  ]);
  const { data, error, count } = listingResult;
  if (error) throw new Error(`China catalogue query failed: ${error.message}`);
  const items = ((data || []) as unknown as PublicListing[]).map(mapListing);
  if (items.length) {
    const imagesResult = await client.from("china_catalog_public_images")
      .select("sku_id,position,public_url,is_primary")
      .in("sku_id", items.map((item) => item.sku_id))
      .order("is_primary", { ascending: false })
      .order("position", { ascending: true });
    if (imagesResult.error) throw new Error("China catalogue images unavailable");
    const imageUrls = new Map<string, string[]>(items.map((item) => [item.sku_id, item.main_photo_url ? [item.main_photo_url] : []]));
    for (const image of (imagesResult.data || []) as Pick<PublicImage, "sku_id" | "position" | "public_url" | "is_primary">[]) {
      const urls = imageUrls.get(image.sku_id) || [];
      if (image.public_url && !urls.includes(image.public_url) && urls.length < 5) urls.push(image.public_url);
      imageUrls.set(image.sku_id, urls);
    }
    for (const item of items) item.gallery_photo_urls = imageUrls.get(item.sku_id)?.slice(0, 5) || item.gallery_photo_urls;
  }
  return { items, total: count || 0, page, pageSize: PAGE_SIZE, facets };
}

const getCachedSupabaseChinaListings = unstable_cache(
  async (filters: ChinaCatalogFilters) => getSupabaseChinaListingsUncached(filters),
  ["china-catalog-listings-v3-mercedes"],
  { revalidate: 60 },
);

export function getSupabaseChinaListings(filters: ChinaCatalogFilters): Promise<ChinaCatalogPage> {
  return getCachedSupabaseChinaListings(filters);
}

async function getSupabaseChinaListingUncached(skuId: string): Promise<ChinaCatalogDetail | null> {
  const client = createSupabasePublicServerClient();
  const { data: raw, error } = await client.from("china_catalog_public_listings")
    .select(LISTING_COLUMNS).eq("sku_id", skuId).maybeSingle();
  if (error) throw new Error(`China catalogue detail query failed: ${error.message}`);
  if (!raw) return null;
  const row = raw as unknown as PublicListing;
  const base = mapListing(row);
  const [imagesResult, optionsResult] = await Promise.all([
    client.from("china_catalog_public_images").select("sku_id,position,public_url,is_primary,width,height")
      .eq("sku_id", skuId).order("position", { ascending: true }),
    row.car_id ? client.from("china_catalog_public_trim_options").select("car_id,position,category_ru,option_name_ru,value_ru")
      .eq("car_id", row.car_id).order("position", { ascending: true }) : Promise.resolve({ data: [], error: null }),
  ]);
  for (const result of [imagesResult, optionsResult]) if (result.error) throw new Error("China catalogue detail data unavailable");
  const images = (imagesResult.data || []) as PublicImage[];
  const options = (optionsResult.data || []) as PublicOption[];
  return {
    ...base,
    photos: images.map((image) => ({ position: image.position, photo_url: image.public_url, is_main: image.is_primary, category_ru: null })),
    trim_options: options.map((item) => ({ category_ru: item.category_ru, option_name: item.option_name_ru, value_ru: item.value_ru })),
    tags: [],
    inspection: row.inspection_report_status ? {
      report_status: row.inspection_report_status, display_label_ru: row.inspection_display_label || "Отчёт осмотра",
      source_provider: row.inspection_source_provider || "none", report_date_raw: row.inspection_report_date,
      has_defect_imgs_evidence: Boolean(row.has_defect_imgs_evidence),
      source_notice_ru: row.inspection_source_notice || "Статус отчёта не подтверждает отсутствие повреждений.",
    } : null,
    source_last_checked_at: row.source_checked_at,
  };
}

const getCachedSupabaseChinaListing = unstable_cache(
  async (skuId: string) => getSupabaseChinaListingUncached(skuId),
  ["china-catalog-listing-detail-v2-no-bev"],
  { revalidate: 60 },
);

export function getSupabaseChinaListing(skuId: string): Promise<ChinaCatalogDetail | null> {
  return getCachedSupabaseChinaListing(skuId);
}
