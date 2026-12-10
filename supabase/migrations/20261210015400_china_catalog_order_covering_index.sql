create index china_catalog_visible_catalog_order_cover_idx
  on public.china_catalog_listings (source_checked_at desc nulls last, sku_id asc)
  include (registration_year, mileage_km, price_cny)
  where publication_status = 'published'
    and source_status = 'active'
    and not source_is_presale
    and not source_is_financial_price
    and registration_year >= 2023
    and registration_year <= 2025
    and mileage_km <= 150000;
