import "server-only";

import { unstable_cache } from "next/cache";
import { mobileDeModelKey, normalizeMobileDeModels } from "./models";

import { createSupabaseEuropePublicServerClient } from "@/lib/supabase/public-client";
import { normalizeMobileDeField, normalizeMobileDeOptions } from "./localization";
import { mobileDeFilterAliases, normalizeMobileDeFilterOptions } from "./filter-values";
import { mobileDeMakeKey } from "./makes";
import { EUROPE_CATALOG_MODEL_PRIORITIES, EUROPE_HOMEPAGE_MODEL_PRIORITIES, homepageModelPostgrestFilter, selectHomepagePriorityRows } from "@/lib/catalog/homepage-model-priorities";
import type { MobileDeFacets, MobileDeFilters, MobileDeListing, MobileDeListingPage } from "./types";

const listingColumns = [
  "master_id", "source_id", "title", "make", "model", "first_registration",
  "first_registration_precision", "registration_year", "mileage_km", "engine_cc", "power_ps",
  "price_amount", "price_currency", "price_category", "fuel_type", "transmission", "drive", "body_type",
  "transport_class", "customer_cohort", "model_group", "pricing_mode", "source_gross_amount", "reported_net_amount", "price_basis",
  "color", "description", "options", "source_url", "primary_image_url", "source_updated_at", "last_seen_at",
  "verified_at", "updated_at",
].join(",");

function normalizedQuery(filters: MobileDeFilters) {
  return JSON.stringify(Object.fromEntries(Object.entries(filters).filter(([key, value]) => key !== "cursor" && value).sort(([a], [b]) => a.localeCompare(b))));
}

function cursorFor(offset: number, query: string) {
  return Buffer.from(JSON.stringify({ version: 1, offset, query })).toString("base64url");
}

function offsetFromCursor(cursor: string | undefined, query: string) {
  if (!cursor) return 0;
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { version?: number; offset?: number; query?: string };
    if (value.version !== 1 || value.query !== query || !Number.isSafeInteger(value.offset) || value.offset! < 0 || value.offset! > 100_000) {
      throw new Error("Invalid page cursor");
    }
    return value.offset!;
  } catch {
    throw new Error("Invalid Europe catalogue cursor");
  }
}

function literalIlikePattern(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/([%_])/g, "\\$1");
}

function applyMakeFilter<T extends { ilike: (column: string, pattern: string) => T; or: (filters: string) => T }>(query: T, make: string) {
  const key = mobileDeMakeKey(make);
  if (key === "mercedesbenz") return query.ilike("make", "%mercedes%");
  if (key === "volkswagen") return query.or("make.ilike.*Volkswagen*,make.ilike.VW");
  if (key === "citroen") return query.or("make.ilike.*Citroen*,make.ilike.*Citroën*");
  return query.ilike("make", literalIlikePattern(make));
}

function displayPriceColumn(destination: NonNullable<MobileDeFilters["display_price_destination"]>, currency: NonNullable<MobileDeFilters["display_price_currency"]>) {
  if (destination === "by") return currency === "USD" ? "belarus_total_usd" : "belarus_total_byn";
  if (currency === "USD") return "russia_total_usd";
  if (currency === "EUR") return "russia_total_eur";
  return "russia_total_rub";
}

function applyPriceFilter<T extends { gte: (column: string, value: number) => T; lte: (column: string, value: number) => T; or: (filters: string) => T }>(query: T, filters: MobileDeFilters) {
  if (filters.display_price_currency) {
    const calculatedColumn = displayPriceColumn(filters.display_price_destination ?? "ru", filters.display_price_currency);
    const calculatedBounds = [
      filters.display_price_min !== undefined ? `${calculatedColumn}.gte.${Number(filters.display_price_min)}` : null,
      filters.display_price_max !== undefined ? `${calculatedColumn}.lte.${Number(filters.display_price_max)}` : null,
    ].filter((value): value is string => value !== null);
    if (!calculatedBounds.length) return query;

    // Cards with a stored Russian estimate use the same rounded amount as the
    // filter. Other active Europe cards display a converted source EUR price.
    const sourceBounds = [
      filters.price_min !== undefined ? `price_amount.gte.${Number(filters.price_min)}` : null,
      filters.price_max !== undefined ? `price_amount.lte.${Number(filters.price_max)}` : null,
    ].filter((value): value is string => value !== null);
    const branches = [`and(${calculatedBounds.join(",")})`];
    if (sourceBounds.length) branches.push(`and(${calculatedColumn}.is.null,${sourceBounds.join(",")})`);
    return query.or(branches.join(","));
  }

  if (filters.price_min !== undefined) query = query.gte("price_amount", Number(filters.price_min));
  if (filters.price_max !== undefined) query = query.lte("price_amount", Number(filters.price_max));
  return query;
}

type ListingFilterQuery = {
  ilike: (column: string, pattern: string) => ListingFilterQuery;
  or: (filters: string) => ListingFilterQuery;
  in: (column: string, values: string[]) => ListingFilterQuery;
  gte: (column: string, value: number) => ListingFilterQuery;
  lte: (column: string, value: number) => ListingFilterQuery;
};

async function applyListingFilters<T>(query: T, filters: MobileDeFilters): Promise<{ query: T }> {
  let filtered = query as unknown as ListingFilterQuery;
  if (filters.make) filtered = applyMakeFilter(filtered, filters.make);
  if (filters.model) {
    const aliases = filters.make ? await matchingModelValues(filters.make, filters.model) : [];
    filtered = aliases.length ? filtered.in("model", aliases) : filtered.ilike("model", literalIlikePattern(filters.model));
  }
  if (filters.fuel_type) filtered = filtered.in("fuel_type", mobileDeFilterAliases("fuel_type", filters.fuel_type));
  if (filters.transmission) filtered = filtered.in("transmission", mobileDeFilterAliases("transmission", filters.transmission));
  if (filters.drive) filtered = filtered.in("drive", mobileDeFilterAliases("drive", filters.drive));
  if (filters.body_type) filtered = filtered.in("body_type", mobileDeFilterAliases("body_type", filters.body_type));
  filtered = applyPriceFilter(filtered, filters);
  if (filters.registration_year_min) filtered = filtered.gte("registration_year", Number(filters.registration_year_min));
  if (filters.registration_year_max) filtered = filtered.lte("registration_year", Number(filters.registration_year_max));
  if (filters.mileage_min) filtered = filtered.gte("mileage_km", Number(filters.mileage_min));
  if (filters.mileage_max) filtered = filtered.lte("mileage_km", Number(filters.mileage_max));
  if (filters.power_min) filtered = filtered.gte("power_ps", Number(filters.power_min));
  if (filters.power_max) filtered = filtered.lte("power_ps", Number(filters.power_max));
  if (filters.engine_cc_min) filtered = filtered.gte("engine_cc", Number(filters.engine_cc_min));
  if (filters.engine_cc_max) filtered = filtered.lte("engine_cc", Number(filters.engine_cc_max));
  return { query: filtered as unknown as T };
}

function priorityTargetFilter(target: (typeof EUROPE_CATALOG_MODEL_PRIORITIES)[number]) {
  return homepageModelPostgrestFilter([target], { make: "make", models: ["model", "title"] });
}

async function readPriorityListings(client: ReturnType<typeof createSupabaseEuropePublicServerClient>, filters: MobileDeFilters) {
  const perTarget = await Promise.all(EUROPE_CATALOG_MODEL_PRIORITIES.map(async (target) => {
    const targetFilter = priorityTargetFilter(target);
    if (!targetFilter) return [] as MobileDeListing[];
    let query = client.from("mobile_de_catalog_public_listings").select(listingColumns).eq("transport_class", "CAR");
    query = (await applyListingFilters(query, filters)).query;
    const { data, error } = await query.or(targetFilter)
      .order("source_updated_at", { ascending: false, nullsFirst: false })
      .order("master_id", { ascending: true }).limit(1);
    if (error) throw new Error(`Europe priority listing query failed: ${error.message}`);
    return ((data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => mapListing(row));
  }));
  const unique = [...new Map(perTarget.flat().map((listing) => [listing.master_id, listing])).values()];
  return selectHomepagePriorityRows(unique, EUROPE_CATALOG_MODEL_PRIORITIES.length, EUROPE_CATALOG_MODEL_PRIORITIES, (listing) => ({ make: listing.make, modelFields: [listing.model, listing.title] }));
}

async function readCount(client: ReturnType<typeof createSupabaseEuropePublicServerClient>, filters: MobileDeFilters, transportClass?: "CAR" | "VAN") {
  let query = client.from("mobile_de_catalog_public_listings").select("master_id", { count: "exact", head: true });
  query = (await applyListingFilters(query, filters)).query;
  if (transportClass) query = query.eq("transport_class", transportClass);
  const { count, error } = await query;
  if (error) throw new Error(`Europe Supabase count query failed: ${error.message}`);
  return count ?? 0;
}

function mapListing(row: Record<string, unknown>, gallery?: Array<Record<string, unknown>>): MobileDeListing {
  const options = normalizeMobileDeOptions(row.options);
  const images = gallery?.map((item) => ({
    url: String(item.source_url),
    position: Number(item.position),
    is_primary: item.is_primary === true,
  })) ?? [];
  const primaryUrl = typeof row.primary_image_url === "string" ? row.primary_image_url : images[0]?.url ?? null;
  return {
    master_id: String(row.master_id),
    source: "mobile_de",
    source_id: String(row.source_id),
    title: String(row.title),
    make: typeof row.make === "string" ? row.make : null,
    model: typeof row.model === "string" ? row.model : null,
    first_registration: row.first_registration ? { value: String(row.first_registration), precision: String(row.first_registration_precision) } : null,
    mileage_km: typeof row.mileage_km === "number" ? row.mileage_km : null,
    engine_cc: typeof row.engine_cc === "number" ? row.engine_cc : null,
    power: { value: typeof row.power_ps === "number" ? row.power_ps : null, unit: "PS", label_ru: "л. с." },
    price: {
      amount: typeof row.price_amount === "number" ? row.price_amount : null,
      currency: typeof row.price_currency === "string" ? row.price_currency : "EUR",
      type: "source_asking",
      basis: row.price_basis === "netto" || row.price_basis === "brutto" ? row.price_basis : "unknown",
      gross_amount: typeof row.source_gross_amount === "number" ? row.source_gross_amount : null,
      provenance: row.price_provenance && typeof row.price_provenance === "object" && !Array.isArray(row.price_provenance) ? row.price_provenance as Record<string, unknown> : null,
    },
    net_price: typeof row.reported_net_amount === "number" && row.reported_net_amount > 0
      ? { amount: row.reported_net_amount, currency: "EUR", type: "source_netto", basis: "netto", status: "source_reported", source_path: "price.nt.amount" }
      : null,
    transport_class: row.transport_class === "VAN" ? "VAN" : "CAR",
    customer_cohort: typeof row.customer_cohort === "string" ? row.customer_cohort : null,
    model_group: typeof row.model_group === "string" ? row.model_group : null,
    pricing_mode: row.pricing_mode === "manager_consultation" ? "manager_consultation" : "calculated",
    primary_image: primaryUrl ? { url: primaryUrl, position: 0, is_primary: true } : null,
    freshness: { availability: "unknown", source_updated_at: typeof row.source_updated_at === "string" ? row.source_updated_at : null, master_updated_at: typeof row.updated_at === "string" ? row.updated_at : null, last_successful_source_check_at: typeof row.verified_at === "string" ? row.verified_at : null },
    fuel_type: typeof row.fuel_type === "string" ? row.fuel_type : null,
    transmission: typeof row.transmission === "string" ? row.transmission : null,
    drive: normalizeMobileDeField(row.drive, "drive"),
    body_type: normalizeMobileDeField(row.body_type, "body"),
    color: normalizeMobileDeField(row.color, "color"),
    description: typeof row.description === "string" ? row.description : null,
    options,
    ...(gallery ? { gallery: images } : {}),
  };
}

export async function getSupabaseMobileDeListings(filters: MobileDeFilters): Promise<MobileDeListingPage> {
  const client = createSupabaseEuropePublicServerClient();
  const queryKey = normalizedQuery(filters);
  const offset = offsetFromCursor(filters.cursor, queryKey);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const sort = filters.sort || "priority";
  if (sort === "priority") {
    const [total, carCount, featured] = await Promise.all([
      readCount(client, filters),
      readCount(client, filters, "CAR"),
      readPriorityListings(client, filters),
    ]);
    const featuredIds = new Set(featured.map((listing) => listing.master_id));
    const carRestCount = Math.max(0, carCount - featuredIds.size);
    const vanCount = Math.max(0, total - carCount);
    const segments = [
      { key: "featured" as const, count: featured.length },
      { key: "cars" as const, count: carRestCount },
      { key: "vans" as const, count: vanCount },
    ];
    const results: MobileDeListing[] = [];
    let cursorOffset = offset;
    let remaining = limit;
    let segmentStart = 0;
    for (const segment of segments) {
      const segmentEnd = segmentStart + segment.count;
      if (remaining > 0 && cursorOffset < segmentEnd) {
        const localOffset = Math.max(0, cursorOffset - segmentStart);
        const take = Math.min(remaining, segment.count - localOffset);
        if (segment.key === "featured") results.push(...featured.slice(localOffset, localOffset + take));
        if (segment.key === "cars" || segment.key === "vans") {
          let pageQuery = client.from("mobile_de_catalog_public_listings").select(listingColumns)
            .eq("transport_class", segment.key === "cars" ? "CAR" : "VAN");
          pageQuery = (await applyListingFilters(pageQuery, filters)).query;
          if (segment.key === "cars" && featuredIds.size) {
            pageQuery = pageQuery.not("master_id", "in", `(${[...featuredIds].map((id) => `"${id.replace(/"/g, "\\\"")}"`).join(",")})`);
          }
          const { data, error } = await pageQuery
            .order("source_updated_at", { ascending: false, nullsFirst: false })
            .order("master_id", { ascending: true })
            .range(localOffset, localOffset + take - 1);
          if (error) throw new Error(`Europe priority page query failed: ${error.message}`);
          results.push(...((data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => mapListing(row)));
        }
        remaining -= take;
        cursorOffset += take;
      }
      segmentStart = segmentEnd;
    }
    const nextOffset = offset + results.length;
    const hasMore = nextOffset < total;
    return {
      api_version: "mobile-de-supabase/v1",
      data: results,
      page: { limit, has_more: hasMore, next_cursor: hasMore ? cursorFor(nextOffset, queryKey) : null },
    };
  }

  let query = client.from("mobile_de_catalog_public_listings").select(listingColumns, { count: "exact" });
  query = (await applyListingFilters(query, filters)).query;
  const sortBy: Record<string, { column: string; ascending: boolean }> = {
    price_asc: { column: filters.display_price_currency && filters.display_price_destination ? displayPriceColumn(filters.display_price_destination, filters.display_price_currency) : "price_amount", ascending: true },
    price_desc: { column: filters.display_price_currency && filters.display_price_destination ? displayPriceColumn(filters.display_price_destination, filters.display_price_currency) : "price_amount", ascending: false },
    mileage_asc: { column: "mileage_km", ascending: true }, mileage_desc: { column: "mileage_km", ascending: false },
    updated_asc: { column: "source_updated_at", ascending: true }, updated_desc: { column: "source_updated_at", ascending: false },
  };
  const ordering = sortBy[sort] || sortBy.updated_desc;
  const { data, error, count } = await query
    .order(ordering.column, { ascending: ordering.ascending, nullsFirst: false })
    .order("master_id", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw new Error(`Europe Supabase listing query failed: ${error.message}`);
  const rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
  const total = count ?? 0;
  const nextOffset = offset + rows.length;
  const hasMore = nextOffset < total;
  return {
    api_version: "mobile-de-supabase/v1",
    data: rows.map((row) => mapListing(row)),
    page: { limit, has_more: hasMore, next_cursor: hasMore ? cursorFor(nextOffset, queryKey) : null },
  };
}

/** Bounded, target-only candidate read for the Europe homepage showcase. */
export async function getSupabaseMobileDeHomepageListings(limit = 12): Promise<MobileDeListingPage> {
  const client = createSupabaseEuropePublicServerClient();
  const targetRows = await Promise.all(EUROPE_HOMEPAGE_MODEL_PRIORITIES.map(async (target) => {
    const targetFilter = homepageModelPostgrestFilter([target], {
      make: "make",
      models: ["model", "title"],
    });
    if (!targetFilter) return [] as MobileDeListing[];
    const { data, error } = await client.from("mobile_de_catalog_public_listings")
      .select(listingColumns)
      .or(targetFilter)
      .order("source_updated_at", { ascending: false, nullsFirst: false })
      .order("master_id", { ascending: true })
      // A few newest announcements may use Mobile.de's shared "photos coming
      // soon" placeholder. Read a wider candidate window so those listings
      // don't take a homepage slot when real photos are available.
      .limit(20);
    if (error) throw new Error(`Europe homepage listing query failed: ${error.message}`);
    const rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
    const ids = rows.map((row) => String(row.master_id));
    const { data: galleryRows, error: galleryError } = ids.length
      ? await client.from("mobile_de_catalog_public_images").select("master_id,source_url,position,is_primary").in("master_id", ids).order("position", { ascending: true })
      : { data: [], error: null };
    if (galleryError) throw new Error(`Europe homepage image query failed: ${galleryError.message}`);
    const galleries = new Map<string, Array<Record<string, unknown>>>();
    for (const image of (galleryRows ?? []) as unknown as Array<Record<string, unknown>>) {
      const id = String(image.master_id);
      galleries.set(id, [...(galleries.get(id) ?? []), image]);
    }
    return rows.map((row) => mapListing(row, galleries.get(String(row.master_id)) ?? []));
  }));
  const rows = [...new Map(targetRows.flat().map((listing) => [listing.master_id, listing])).values()];
  const imageUseCounts = new Map<string, number>();
  for (const listing of rows) {
    const urls = new Set([listing.primary_image?.url, ...(listing.gallery ?? []).map((image) => image.url)].filter((url): url is string => Boolean(url)));
    for (const url of urls) imageUseCounts.set(url, (imageUseCounts.get(url) ?? 0) + 1);
  }
  const photoQualifiedRows = rows.flatMap((listing) => {
    const primaryUrl = listing.primary_image?.url;
    // Mobile.de can assign the same stock placeholder to different vehicles.
    // Repeated primary URLs are not useful car photos; prefer a unique gallery
    // image where possible and omit the listing if none exists.
    if (primaryUrl && (imageUseCounts.get(primaryUrl) ?? 0) > 1) {
      const realImage = (listing.gallery ?? []).find((image) => image.url !== primaryUrl && imageUseCounts.get(image.url) === 1);
      if (realImage) listing.primary_image = { ...realImage, is_primary: true };
      else listing.primary_image = null;
    }
    return listing.primary_image?.url ? [listing] : [];
  });
  const selected = selectHomepagePriorityRows(photoQualifiedRows, Math.max(1, Math.min(12, limit)), EUROPE_HOMEPAGE_MODEL_PRIORITIES, (listing) => ({
    make: listing.make,
    modelFields: [listing.model, listing.title],
  }));
  return {
    api_version: "mobile-de-supabase/home-showcase-v1",
    data: selected,
    page: { limit: Math.max(1, Math.min(12, limit)), has_more: false, next_cursor: null },
  };
}

export async function getSupabaseMobileDeCount(filters: MobileDeFilters): Promise<number> {
  const client = createSupabaseEuropePublicServerClient();
  return readCount(client, filters);
}

export async function getSupabaseMobileDeListing(masterId: string): Promise<MobileDeListing | null> {
  const client = createSupabaseEuropePublicServerClient();
  const [listingResult, imagesResult] = await Promise.all([
    client.from("mobile_de_catalog_public_listings").select(listingColumns).eq("master_id", masterId).maybeSingle(),
    client.from("mobile_de_catalog_public_images").select("source_url,position,is_primary").eq("master_id", masterId).order("position", { ascending: true }),
  ]);
  const { data, error } = listingResult;
  if (error) throw new Error(`Europe Supabase detail query failed: ${error.message}`);
  if (imagesResult.error) throw new Error(`Europe Supabase gallery query failed: ${imagesResult.error.message}`);
  if (!data) return null;
  return mapListing(data as unknown as Record<string, unknown>, (imagesResult.data ?? []) as unknown as Array<Record<string, unknown>>);
}

const readRawFacets = unstable_cache(async (make?: string): Promise<MobileDeFacets> => {
  const client = createSupabaseEuropePublicServerClient();
  const readFacets = async (selectedMake: string | null) => {
    const { data, error } = await client.rpc("get_mobile_de_catalog_facets", { p_make: selectedMake });
    if (error) throw new Error(`Europe Supabase facets query failed: ${error.message}`);
    return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
  };
  const row = await readFacets(null);
  const strings = (source: Record<string, unknown>, key: string) => Array.isArray(source[key]) ? source[key]!.filter((value): value is string => typeof value === "string") : [];
  const rawMakes = strings(row, "makes");
  if (!make) {
    const ranges = row.ranges && typeof row.ranges === "object" && !Array.isArray(row.ranges) ? row.ranges as MobileDeFacets["ranges"] : undefined;
    return {
      makes: rawMakes,
      fuel_types: strings(row, "fuel_types"),
      transmissions: strings(row, "transmissions"),
      drives: strings(row, "drives"),
      body_types: strings(row, "body_types"),
      ranges,
    };
  }

  const aliases = rawMakes.filter((value) => mobileDeMakeKey(value) === mobileDeMakeKey(make));
  const selectedRows = await Promise.all((aliases.length ? aliases : [make]).map(readFacets));
  const merge = (key: string) => [...new Set(selectedRows.flatMap((source) => strings(source, key)))];
  const rangeRows = selectedRows.flatMap((source) => source.ranges && typeof source.ranges === "object" && !Array.isArray(source.ranges) ? [source.ranges as Record<string, unknown>] : []);
  const ranges: NonNullable<MobileDeFacets["ranges"]> = {};
  for (const rangeKey of new Set(rangeRows.flatMap((range) => Object.keys(range)))) {
    const numbers = rangeRows.map((range) => range[rangeKey]).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    if (!numbers.length) continue;
    if (rangeKey.endsWith("_min")) ranges[rangeKey] = Math.min(...numbers);
    else if (rangeKey.endsWith("_max")) ranges[rangeKey] = Math.max(...numbers);
    else if (rangeKey === "count") ranges[rangeKey] = numbers.reduce((sum, value) => sum + value, 0);
    else ranges[rangeKey] = numbers[0];
  }
  return {
    makes: aliases,
    models: merge("models"),
    fuel_types: merge("fuel_types"),
    transmissions: merge("transmissions"),
    drives: merge("drives"),
    body_types: merge("body_types"),
    ranges,
  };
}, ["mobile-de-raw-facets-v2"], { revalidate: 300 });

async function matchingModelValues(make: string, model: string) {
  const key = mobileDeModelKey(model, make);
  const facets = await readRawFacets(make);
  return (facets.models ?? []).filter((value) => mobileDeModelKey(value, make) === key);
}

export async function getSupabaseMobileDeFacets(make?: string): Promise<MobileDeFacets> {
  const facets = await readRawFacets(make);
  return {
    ...facets,
    models: make ? normalizeMobileDeModels(facets.models ?? [], make) : facets.models,
    fuel_types: normalizeMobileDeFilterOptions("fuel_type", facets.fuel_types ?? []),
    transmissions: normalizeMobileDeFilterOptions("transmission", facets.transmissions ?? []),
    drives: normalizeMobileDeFilterOptions("drive", facets.drives ?? []),
    body_types: normalizeMobileDeFilterOptions("body_type", facets.body_types ?? []),
  };
}
