export type ChinaCatalogFilters = {
  priceKey?: string;
  query?: string;
  brand?: string;
  model?: string;
  registrationYearMin?: number;
  registrationYearMax?: number;
  mileageMin?: number;
  mileageMax?: number;
  displacementMin?: number;
  displacementMax?: number;
  powerMinHp?: number;
  powerMaxHp?: number;
  priceMin?: number;
  priceMax?: number;
  fuel?: string;
  transmission?: string;
  drive?: string;
  bodyType?: string;
  priceClass?: "fixed_cash_price" | "cash_price_negotiable";
  inspectionReport?: "with" | "partner" | "without";
  sort?: "newest" | "price-asc" | "price-desc" | "mileage-asc";
  page?: number;
};

export type ChinaCatalogListing = {
  offer?: import("./turnkey-pricing").Offer;
  sku_id: string;
  source_url: string;
  brand_en: string;
  brand_ru: string;
  series_id: string | null;
  series_ru: string | null;
  model_name_latin: string;
  title_ru: string | null;
  title_latin: string;
  trim_en: string | null;
  trim_match_status: string | null;
  registration_year: number | null;
  mileage_km: number | null;
  price_cny: number | null;
  price_class: "fixed_cash_price" | "cash_price_negotiable";
  price_type_ru: string | null;
  has_finance_offer: boolean;
  fuel_ru: string | null;
  displacement_cc: number | null;
  power_kw: number | null;
  power_hp: number | null;
  transmission_ru: string | null;
  drive_ru: string | null;
  seats: number | null;
  body_ru: string | null;
  range_km: number | null;
  city_ru: string | null;
  car_id: string | null;
  main_photo_url: string | null;
  gallery_photo_urls: string[];
  photos_count: number;
  inspection_report_status: string;
  inspection_display_label: string;
  inspection_source_provider: string;
  has_defect_imgs_evidence: boolean;
  source_checked_at?: string | null;
};

export type ChinaCatalogFacet = {
  value: string;
  label: string;
  count?: number;
};

export type ChinaCatalogFacets = {
  brands: ChinaCatalogFacet[];
  models: ChinaCatalogFacet[];
  fuels: ChinaCatalogFacet[];
  transmissions: ChinaCatalogFacet[];
  drives: ChinaCatalogFacet[];
  bodyTypes: ChinaCatalogFacet[];
  priceClasses: ChinaCatalogFacet[];
  inspectionReports: ChinaCatalogFacet[];
  ranges: { count: number; priceMin: number | null; priceMax: number | null; yearMin: number | null; yearMax: number | null };
  preparedAt: string | null;
};

export type ChinaCatalogPage = {
  items: ChinaCatalogListing[];
  total: number;
  page: number;
  pageSize: number;
  facets: ChinaCatalogFacets;
};

export type ChinaGalleryPhoto = { position: number; photo_url: string; is_main: boolean; category_ru: string | null };
export type ChinaCatalogOption = { category_ru: string; option_name: string; value_ru: string | null };
export type ChinaCatalogTag = { translation_ru: string; category: string; evidence_status: string };
export type ChinaInspectionSummary = {
  report_status: string;
  display_label_ru: string;
  source_provider: string;
  report_date_raw: string | null;
  has_defect_imgs_evidence: boolean;
  source_notice_ru: string;
  reviewed_report_ru: {
    version: number;
    provider: string;
    date: string | null;
    totalChecks: number | null;
    totalScore: number | null;
    remarks: number;
    sections: { name: string; passed?: number; repaired?: number; remarks?: number; score?: number; photoCount?: number }[];
    evidencePhotos: { category: string; url: string }[];
    sourceNotice: string;
    battery?: { score: number; categories: { name: string; score: number }[] };
  } | null;
};

export type ChinaCatalogDetail = ChinaCatalogListing & {
  photos: ChinaGalleryPhoto[];
  trim_options: ChinaCatalogOption[];
  tags: ChinaCatalogTag[];
  inspection: ChinaInspectionSummary | null;
  source_last_checked_at: string | null;
};
