-- The China public trim-options view and its RLS policy both resolve listing
-- visibility by car_id. Without this partial index, PostgreSQL repeatedly
-- scans the published listings table and the public detail query times out.
create index if not exists china_catalog_visible_car_id_idx
  on public.china_catalog_listings (car_id)
  where publication_status = 'published'
    and source_status = 'active'
    and not source_is_presale
    and not source_is_financial_price
    and registration_year between 2023 and 2025
    and mileage_km <= 150000;
