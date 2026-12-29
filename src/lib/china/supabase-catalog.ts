import "server-only";
import { unstable_cache } from "next/cache";
import { createSupabasePublicServerClient } from "@/lib/supabase/public-client";
import type { Database, Json } from "@/lib/supabase/database.types";
import type {
  ChinaCatalogDetail,
  ChinaCatalogFacets,
  ChinaCatalogFilters,
  ChinaCatalogListing,
  ChinaCatalogPage,
  ChinaInspectionSummary,
} from "./types";
import type { Offer } from "./turnkey-pricing";

const PAGE_SIZE = 24;
function isStatementTimeout(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  return Boolean(
    error &&
    (error.code === "57014" ||
      /statement timeout|canceling statement/i.test(error.message || "")),
  );
}

const LISTING_COLUMNS = [
  "sku_id",
  "source_url",
  "brand_id",
  "brand_key",
  "brand_name_en",
  "brand_name_ru",
  "series_id",
  "series_name_latin",
  "title_latin",
  "trim_profile_id",
  "trim_name_latin",
  "model_year",
  "registration_year",
  "mileage_km",
  "price_cny",
  "price_class",
  "price_label_ru",
  "has_finance_offer",
  "fuel_ru",
  "displacement_cc",
  "power_kw",
  "power_hp",
  "transmission_ru",
  "drive_ru",
  "seats",
  "body_ru",
  "photos_count",
  "range_km",
  "city_ru",
  "car_id",
  "primary_image_url",
  "source_checked_at",
  "source_first_seen_at",
  "source_last_seen_at",
  "inspection_report_status",
  "inspection_display_label",
  "inspection_source_provider",
  "inspection_report_date",
  "has_defect_imgs_evidence",
  "inspection_source_notice",
  "has_reviewed_inspection_details",
].join(",");

type PublicListing =
  Database["public"]["Views"]["china_catalog_public_listings"]["Row"];
type PublicImage =
  Database["public"]["Views"]["china_catalog_public_images"]["Row"];
type PublicOption =
  Database["public"]["Views"]["china_catalog_public_trim_options"]["Row"];

function mapListing(row: PublicListing, offer: Offer): ChinaCatalogListing {
  const model_name_latin = offer.model;
  return {
    offer,
    sku_id: row.sku_id,
    source_url: row.source_url,
    brand_en: row.brand_name_en,
    brand_ru: row.brand_name_ru,
    series_id: row.series_id,
    series_ru: row.series_name_latin,
    model_name_latin,
    title_ru: null,
    title_latin: row.brand_name_en + " " + offer.model,
    trim_en: offer.trim_label,
    trim_match_status: row.trim_name_latin ? "normalized" : null,
    registration_year: row.registration_year,
    mileage_km: row.mileage_km,
    price_cny: Number(row.price_cny),
    price_class:
      row.price_class === "cash_price_negotiable"
        ? "cash_price_negotiable"
        : "fixed_cash_price",
    price_type_ru: row.price_label_ru,
    has_finance_offer: row.has_finance_offer,
    fuel_ru: offer.fuel,
    displacement_cc: row.displacement_cc,
    power_kw: row.power_kw,
    power_hp: offer.hp,
    transmission_ru: row.transmission_ru ?? offer.gearbox,
    drive_ru: row.drive_ru ?? offer.drive,
    seats: row.seats,
    body_ru: offer.body,
    range_km: row.range_km,
    city_ru: row.city_ru,
    car_id: row.car_id,
    main_photo_url: row.primary_image_url,
    gallery_photo_urls: row.primary_image_url ? [row.primary_image_url] : [],
    photos_count: row.photos_count,
    inspection_report_status:
      row.inspection_report_status || "no_detailed_report",
    inspection_display_label:
      row.inspection_display_label || "Подробный отчёт осмотра не предоставлен",
    inspection_source_provider: row.inspection_source_provider || "none",
    has_defect_imgs_evidence: Boolean(row.has_defect_imgs_evidence),
    source_checked_at: row.source_checked_at,
  };
}

function facetPayload(value: Json): ChinaCatalogFacets {
  const payload =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, Json | undefined>)
      : {};
  const facets = (key: string) => {
    const list = payload[key];
    if (!Array.isArray(list)) return [];
    return list.flatMap((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const row = item as Record<string, Json | undefined>;
      if (typeof row.value !== "string" || typeof row.label !== "string")
        return [];
      return [
        {
          value: row.value,
          label: row.label,
          ...(typeof row.count === "number" ? { count: row.count } : {}),
        },
      ];
    });
  };
  const ranges =
    payload.ranges &&
    typeof payload.ranges === "object" &&
    !Array.isArray(payload.ranges)
      ? (payload.ranges as Record<string, Json | undefined>)
      : {};
  const priceClasses = new Map<
    string,
    ChinaCatalogFacets["priceClasses"][number]
  >();
  for (const item of facets("priceClasses")) {
    const label =
      item.value === "cash_price_negotiable"
        ? "Цена обсуждается"
        : "Фиксированная полная цена";
    const existing = priceClasses.get(item.value);
    priceClasses.set(item.value, {
      value: item.value,
      label,
      count: (existing?.count || 0) + (item.count || 0),
    });
  }
  return {
    brands: facets("brands"),
    models: facets("models"),
    fuels: facets("fuels"),
    transmissions: facets("transmissions"),
    drives: facets("drives"),
    bodyTypes: facets("bodyTypes"),
    priceClasses: [...priceClasses.values()],
    inspectionReports: facets("inspectionReports"),
    ranges: {
      count: Number(ranges.count || 0),
      priceMin: typeof ranges.priceMin === "number" ? ranges.priceMin : null,
      priceMax: typeof ranges.priceMax === "number" ? ranges.priceMax : null,
      yearMin: typeof ranges.yearMin === "number" ? ranges.yearMin : null,
      yearMax: typeof ranges.yearMax === "number" ? ranges.yearMax : null,
    },
    preparedAt: null,
  };
}

export async function readOffers(ids: string[]) {
  const { data, error } = await createSupabasePublicServerClient()
    .from("china_offers")
    .select("*")
    .in("sku_id", ids);
  if (error) throw Error(error.message);
  return new Map<string, Offer>((data ?? []).map((o) => [o.sku_id, o]));
}
export const searchChina = unstable_cache(
  async (filters: ChinaCatalogFilters) => {
    const request = () =>
      createSupabasePublicServerClient().rpc("china_search", {
        f: filters as Json,
      });
    let result = await request();
    if (isStatementTimeout(result.error)) result = await request();
    if (result.error) throw Error(result.error.message);
    const { ids, total, facets } = result.data as unknown as {
      ids: string[];
      total: number;
      facets: Json;
    };
    return { ids, total, facets: facetPayload(facets) };
  },
  ["china-search-v7"],
  { revalidate: 60 },
);
export async function getSupabaseChinaFacets(brand?: string) {
  return (await searchChina({ brand })).facets;
}

async function getSupabaseChinaListingsUncached(
  filters: ChinaCatalogFilters,
): Promise<ChinaCatalogPage> {
  const client = createSupabasePublicServerClient();
  const page = filters.page || 1;
  const { ids, total, facets } = await searchChina(filters);
  if (!ids.length)
    return { items: [], total, page, pageSize: PAGE_SIZE, facets };
  const [cars, offers, imagesResult] = await Promise.all([
    client
      .from("china_catalog_public_listings")
      .select(LISTING_COLUMNS)
      .in("sku_id", ids),
    readOffers(ids),
    client
      .from("china_catalog_public_images")
      .select("sku_id,position,public_url,is_primary")
      .in("sku_id", ids)
      .order("is_primary", { ascending: false })
      .order("position"),
  ]);
  if (cars.error) throw Error(cars.error.message);
  const rows = new Map(
    (cars.data as unknown as PublicListing[]).map((r) => [r.sku_id, r]),
  );
  const items = ids.flatMap((id) =>
    rows.has(id) && offers.has(id)
      ? [mapListing(rows.get(id)!, offers.get(id)!)]
      : [],
  );
  {
    if (imagesResult.error)
      throw new Error("China catalogue images unavailable");
    const imageUrls = new Map<string, string[]>(
      items.map((item) => [
        item.sku_id,
        item.main_photo_url ? [item.main_photo_url] : [],
      ]),
    );
    for (const image of (imagesResult.data || []) as Pick<
      PublicImage,
      "sku_id" | "position" | "public_url" | "is_primary"
    >[]) {
      const urls = imageUrls.get(image.sku_id) || [];
      if (
        image.public_url &&
        !urls.includes(image.public_url) &&
        urls.length < 5
      )
        urls.push(image.public_url);
      imageUrls.set(image.sku_id, urls);
    }
    for (const item of items)
      item.gallery_photo_urls =
        imageUrls.get(item.sku_id)?.slice(0, 5) || item.gallery_photo_urls;
  }
  return { items, total, page, pageSize: PAGE_SIZE, facets };
}

const getCachedSupabaseChinaListings = unstable_cache(
  async (filters: ChinaCatalogFilters) =>
    getSupabaseChinaListingsUncached(filters),
  ["china-catalog-listings-v5-offers"],
  { revalidate: 60 },
);

export function getSupabaseChinaListings(
  filters: ChinaCatalogFilters,
): Promise<ChinaCatalogPage> {
  return getCachedSupabaseChinaListings(filters);
}

async function getSupabaseChinaListingUncached(
  skuId: string,
): Promise<ChinaCatalogDetail | null> {
  const client = createSupabasePublicServerClient();
  const { data: raw, error } = await client
    .from("china_catalog_public_listings")
    .select(`${LISTING_COLUMNS},reviewed_report_ru`)
    .eq("sku_id", skuId)
    .maybeSingle();
  if (error)
    throw new Error(`China catalogue detail query failed: ${error.message}`);
  if (!raw) return null;
  const row = raw as unknown as PublicListing & { reviewed_report_ru: ChinaInspectionSummary["reviewed_report_ru"] };

  const [offers, imagesResult, optionsResult] = await Promise.all([
    readOffers([skuId]),
    client
      .from("china_catalog_public_images")
      .select("sku_id,position,public_url,is_primary,width,height")
      .eq("sku_id", skuId)
      .order("position", { ascending: true }),
    row.car_id
      ? client
          .from("china_catalog_public_trim_options")
          .select("car_id,position,category_ru,option_name_ru,value_ru")
          .eq("car_id", row.car_id)
          .order("position", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const result of [imagesResult, optionsResult])
    if (result.error)
      throw new Error("China catalogue detail data unavailable");
  if (!offers.has(skuId)) return null;
  const images = (imagesResult.data || []) as PublicImage[];
  const imageUrls = new Set<string>();
  const photos: ChinaCatalogDetail["photos"] = [];
  const primaryUrl = row.primary_image_url;
  if (primaryUrl) {
    imageUrls.add(primaryUrl);
    photos.push({
      position: -1,
      photo_url: primaryUrl,
      is_main: true,
      category_ru: null,
    });
  }
  for (const image of images) {
    if (!image.public_url || imageUrls.has(image.public_url)) continue;
    imageUrls.add(image.public_url);
    photos.push({
      position: image.position,
      photo_url: image.public_url,
      is_main: image.is_primary,
      category_ru: null,
    });
  }
  const options = (optionsResult.data || []) as PublicOption[];
  return {
    ...mapListing(row, offers.get(skuId)!),
    photos,
    trim_options: options.map((item) => ({
      category_ru: item.category_ru,
      option_name: item.option_name_ru,
      value_ru: item.value_ru,
    })),
    tags: [],
    inspection: row.inspection_report_status
      ? {
          report_status: row.inspection_report_status,
          display_label_ru: row.inspection_display_label || "Отчёт осмотра",
          source_provider: row.inspection_source_provider || "none",
          report_date_raw: row.inspection_report_date,
          has_defect_imgs_evidence: Boolean(row.has_defect_imgs_evidence),
          source_notice_ru:
            row.inspection_source_notice ||
            "Статус отчёта не подтверждает отсутствие повреждений.",
          reviewed_report_ru: row.reviewed_report_ru,
        }
      : null,
    source_last_checked_at: row.source_checked_at,
  };
}

const getCachedSupabaseChinaListing = unstable_cache(
  async (skuId: string) => getSupabaseChinaListingUncached(skuId),
  ["china-catalog-listing-detail-v7-benefit-quotes"],
  { revalidate: 60 },
);

export function getSupabaseChinaListing(
  skuId: string,
): Promise<ChinaCatalogDetail | null> {
  return getCachedSupabaseChinaListing(skuId);
}
