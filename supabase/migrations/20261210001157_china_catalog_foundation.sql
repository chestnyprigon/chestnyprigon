-- China catalogue foundation. Source images are served from the source CDN;
-- source observation timestamps remain visible and are refreshed after launch.

create schema if not exists china_private;
revoke all on schema china_private from public, anon, authenticated;
grant usage on schema china_private to service_role;

create table if not exists public.china_catalog_listings (
  sku_id text primary key,
  source_url text not null,
  brand_id integer not null,
  brand_key text not null,
  brand_name_en text not null,
  brand_name_ru text not null,
  series_id text,
  series_name_ru text not null,
  series_name_latin text not null,
  title_ru text not null,
  title_latin text not null,
  trim_profile_id text,
  trim_name_latin text,
  model_year smallint,
  registration_year smallint not null check (registration_year between 1900 and 2100),
  registration_date_raw text,
  mileage_km integer not null check (mileage_km >= 0),
  price_cny numeric(14,2) not null check (price_cny > 0),
  price_type_raw text not null,
  price_class text not null check (price_class in ('fixed_cash_price','cash_price_negotiable')),
  price_label_ru text not null,
  has_finance_offer boolean not null default false,
  source_is_financial_price boolean not null default false,
  source_is_presale boolean not null default false,
  source_status text not null check (source_status in ('active','inactive','unknown')),
  fuel_ru text,
  displacement_cc integer check (displacement_cc is null or displacement_cc > 0),
  power_kw numeric(8,2) check (power_kw is null or power_kw > 0),
  power_hp numeric(8,2) check (power_hp is null or power_hp > 0),
  transmission_ru text,
  drive_ru text,
  seats smallint check (seats is null or seats between 1 and 20),
  body_ru text,
  range_km integer check (range_km is null or range_km > 0),
  city_ru text,
  car_id text,
  primary_image_url text,
  photos_count integer not null default 0 check (photos_count >= 0),
  publication_status text not null default 'draft' check (publication_status in ('draft','published','hidden')),
  source_first_seen_at timestamptz,
  source_last_seen_at timestamptz,
  source_checked_at timestamptz not null,
  source_schema_version text not null,
  normalization_version text not null,
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint china_catalog_publishable_record check (
    publication_status <> 'published' or (
      source_status = 'active'
      and not source_is_presale
      and not source_is_financial_price
      and registration_year between 2023 and 2025
      and mileage_km <= 150000
      and price_cny > 0
      and price_class in ('fixed_cash_price','cash_price_negotiable')
      and nullif(btrim(brand_name_ru),'') is not null
      and nullif(btrim(series_name_latin),'') is not null
      and nullif(btrim(title_latin),'') is not null
      and nullif(btrim(primary_image_url),'') is not null
    )
  )
);

create table if not exists public.china_catalog_images (
  id bigint generated always as identity primary key,
  sku_id text not null references public.china_catalog_listings(sku_id) on delete cascade,
  position integer not null check (position >= 0),
  public_url text not null,
  is_primary boolean not null default false,
  media_status text not null default 'ready' check (media_status in ('pending','ready','failed')),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  imported_at timestamptz not null default now(),
  unique (sku_id, position),
  unique (sku_id, public_url)
);

create table if not exists public.china_catalog_trim_profiles (
  car_id text primary key,
  brand_key text not null,
  series_id text,
  model_year smallint,
  display_name_ru text not null,
  normalization_version text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.china_catalog_trim_options (
  id bigint generated always as identity primary key,
  car_id text not null references public.china_catalog_trim_profiles(car_id) on delete cascade,
  position integer not null check (position >= 0),
  category_ru text not null,
  option_name_ru text not null,
  value_ru text,
  normalization_version text not null,
  unique (car_id, position)
);

create table if not exists public.china_catalog_inspections (
  sku_id text primary key references public.china_catalog_listings(sku_id) on delete cascade,
  report_status text not null check (report_status in (
    'detailed_dongchedi_report','detailed_third_party_report','no_detailed_report'
  )),
  display_label_ru text not null,
  source_provider text not null check (source_provider in ('dongchedi','third_party','none')),
  report_date_raw text,
  has_defect_imgs_evidence boolean not null default false,
  has_reviewed_inspection_details boolean not null default false,
  source_notice_ru text not null,
  reviewed_report_ru jsonb check (reviewed_report_ru is null or jsonb_typeof(reviewed_report_ru) = 'object'),
  normalized_at timestamptz not null default now(),
  constraint china_inspection_provider_status check (
    (report_status = 'detailed_dongchedi_report' and source_provider = 'dongchedi') or
    (report_status = 'detailed_third_party_report' and source_provider = 'third_party') or
    (report_status = 'no_detailed_report' and source_provider = 'none')
  )
);

create table if not exists public.china_catalog_tags (
  id bigint generated always as identity primary key,
  sku_id text not null references public.china_catalog_listings(sku_id) on delete cascade,
  category text not null,
  label_ru text not null,
  evidence_status text not null default 'source_claim_unverified'
    check (evidence_status in ('source_claim_unverified','verified_by_report')),
  unique (sku_id, category, label_ru)
);

-- Untranslated and source-specific payloads are deliberately separated from
-- every exposed table and public view.
create table if not exists china_private.source_listing_payloads (
  sku_id text primary key references public.china_catalog_listings(sku_id) on delete cascade,
  listing_payload jsonb not null check (jsonb_typeof(listing_payload) = 'object'),
  title_raw text,
  series_raw text,
  trim_raw text,
  component_types text[] not null default '{}',
  source_collected_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists china_private.source_media (
  id bigint generated always as identity primary key,
  sku_id text not null references public.china_catalog_listings(sku_id) on delete cascade,
  position integer not null check (position >= 0),
  source_url text not null,
  source_category text,
  content_type text,
  last_checked_at timestamptz,
  unique (sku_id, position)
);

-- Public CDN URLs live in china_catalog_images. This private table holds only
-- source response metadata that must not be exposed through PostgREST.

create table if not exists china_private.inspection_payloads (
  sku_id text not null references public.china_catalog_listings(sku_id) on delete cascade,
  component_type text not null,
  endpoint text not null,
  raw_payload jsonb not null,
  captured_at timestamptz not null,
  primary key (sku_id, component_type, endpoint)
);

create table if not exists china_private.import_batches (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_sha256 text not null,
  source_schema_version text not null,
  normalization_version text not null,
  batch_status text not null default 'prepared' check (batch_status in ('prepared','loading','completed','failed')),
  source_listing_count integer not null default 0 check (source_listing_count >= 0),
  staged_count integer not null default 0 check (staged_count >= 0),
  published_count integer not null default 0 check (published_count >= 0),
  rejected_count integer not null default 0 check (rejected_count >= 0),
  error_summary jsonb not null default '[]'::jsonb check (jsonb_typeof(error_summary) = 'array'),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists china_catalog_visible_registration_idx
  on public.china_catalog_listings (registration_year desc, sku_id)
  where publication_status = 'published' and source_status = 'active' and not source_is_presale and not source_is_financial_price;
create index if not exists china_catalog_visible_brand_series_idx
  on public.china_catalog_listings (brand_key, series_id, registration_year desc, sku_id)
  where publication_status = 'published' and source_status = 'active' and not source_is_presale and not source_is_financial_price;
create index if not exists china_catalog_visible_price_idx
  on public.china_catalog_listings (price_cny, sku_id)
  where publication_status = 'published' and source_status = 'active' and not source_is_presale and not source_is_financial_price;
create index if not exists china_catalog_visible_mileage_idx
  on public.china_catalog_listings (mileage_km, sku_id)
  where publication_status = 'published' and source_status = 'active' and not source_is_presale and not source_is_financial_price;
create index if not exists china_catalog_images_listing_position_idx
  on public.china_catalog_images (sku_id, position) where media_status = 'ready';
create index if not exists china_catalog_trim_options_profile_idx
  on public.china_catalog_trim_options (car_id, category_ru, position);
create index if not exists china_catalog_tags_listing_idx
  on public.china_catalog_tags (sku_id, category);
create index if not exists china_private_source_media_listing_idx
  on china_private.source_media (sku_id, position);

create or replace view public.china_catalog_public_listings
with (security_invoker = true)
as
select l.sku_id,l.source_url,l.brand_id,l.brand_key,l.brand_name_en,l.brand_name_ru,
       l.series_id,l.series_name_latin,l.title_latin,l.trim_profile_id,l.trim_name_latin,
       l.model_year,l.registration_year,l.mileage_km,l.price_cny,l.price_class,l.price_label_ru,
       l.has_finance_offer,l.fuel_ru,l.displacement_cc,l.power_kw,l.power_hp,l.transmission_ru,
       l.drive_ru,l.seats,l.body_ru,l.range_km,l.city_ru,l.car_id,l.primary_image_url,l.photos_count,
       l.source_checked_at,l.source_first_seen_at,l.source_last_seen_at,
       i.report_status as inspection_report_status,i.display_label_ru as inspection_display_label,
       i.source_provider as inspection_source_provider,i.report_date_raw as inspection_report_date,
       i.has_defect_imgs_evidence,i.source_notice_ru as inspection_source_notice,
       i.has_reviewed_inspection_details
from public.china_catalog_listings l
left join public.china_catalog_inspections i using (sku_id)
where l.publication_status = 'published'
  and l.source_status = 'active'
  and not l.source_is_presale
  and not l.source_is_financial_price
  and l.registration_year between 2023 and 2025
  and l.mileage_km <= 150000
;

create or replace view public.china_catalog_public_images
with (security_invoker = true)
as
select i.sku_id,i.position,i.public_url,i.is_primary,i.width,i.height
from public.china_catalog_images i
join public.china_catalog_listings l using (sku_id)
where i.media_status = 'ready'
  and l.publication_status = 'published'
  and l.source_status = 'active'
  and not l.source_is_presale
  and not l.source_is_financial_price
  and l.registration_year between 2023 and 2025
  and l.mileage_km <= 150000
;

create or replace view public.china_catalog_public_trim_options
with (security_invoker = true)
as
select o.car_id,o.position,o.category_ru,o.option_name_ru,o.value_ru
from public.china_catalog_trim_options o
join public.china_catalog_trim_profiles p using (car_id)
where exists (
  select 1 from public.china_catalog_listings l
  where l.car_id = o.car_id
    and l.publication_status = 'published'
    and l.source_status = 'active'
    and not l.source_is_presale and not l.source_is_financial_price
    and l.registration_year between 2023 and 2025 and l.mileage_km <= 150000
);

create or replace view public.china_catalog_public_tags
with (security_invoker = true)
as
select t.sku_id,t.category,t.label_ru,t.evidence_status
from public.china_catalog_tags t
join public.china_catalog_public_listings l using (sku_id);

alter table public.china_catalog_listings enable row level security;
alter table public.china_catalog_images enable row level security;
alter table public.china_catalog_trim_profiles enable row level security;
alter table public.china_catalog_trim_options enable row level security;
alter table public.china_catalog_inspections enable row level security;
alter table public.china_catalog_tags enable row level security;
alter table china_private.source_listing_payloads enable row level security;
alter table china_private.source_media enable row level security;
alter table china_private.inspection_payloads enable row level security;
alter table china_private.import_batches enable row level security;

create policy china_catalog_public_select on public.china_catalog_listings
  for select to anon,authenticated using (
    publication_status = 'published'
    and source_status = 'active'
    and not source_is_presale
    and not source_is_financial_price
    and registration_year between 2023 and 2025
    and mileage_km <= 150000
  );
create policy china_catalog_images_public_select on public.china_catalog_images
  for select to anon,authenticated using (
    media_status = 'ready' and exists (
      select 1 from public.china_catalog_listings l where l.sku_id = china_catalog_images.sku_id
        and l.publication_status = 'published' and l.source_status = 'active'
        and not l.source_is_presale and not l.source_is_financial_price
        and l.registration_year between 2023 and 2025 and l.mileage_km <= 150000
    )
  );
create policy china_catalog_trim_profiles_public_select on public.china_catalog_trim_profiles
  for select to anon,authenticated using (
    exists (select 1 from public.china_catalog_listings l where l.car_id = china_catalog_trim_profiles.car_id
      and l.publication_status = 'published' and l.source_status = 'active'
      and not l.source_is_presale and not l.source_is_financial_price
      and l.registration_year between 2023 and 2025 and l.mileage_km <= 150000
      )
  );
create policy china_catalog_trim_options_public_select on public.china_catalog_trim_options
  for select to anon,authenticated using (
    exists (select 1 from public.china_catalog_trim_profiles p join public.china_catalog_listings l using (car_id)
      where p.car_id = china_catalog_trim_options.car_id
        and l.publication_status = 'published' and l.source_status = 'active'
        and not l.source_is_presale and not l.source_is_financial_price
        and l.registration_year between 2023 and 2025 and l.mileage_km <= 150000
        )
  );
create policy china_catalog_inspections_public_select on public.china_catalog_inspections
  for select to anon,authenticated using (
    exists (select 1 from public.china_catalog_listings l where l.sku_id = china_catalog_inspections.sku_id
      and l.publication_status = 'published' and l.source_status = 'active'
      and not l.source_is_presale and not l.source_is_financial_price
      and l.registration_year between 2023 and 2025 and l.mileage_km <= 150000
      )
  );
create policy china_catalog_tags_public_select on public.china_catalog_tags
  for select to anon,authenticated using (
    exists (select 1 from public.china_catalog_listings l where l.sku_id = china_catalog_tags.sku_id
      and l.publication_status = 'published' and l.source_status = 'active'
      and not l.source_is_presale and not l.source_is_financial_price
      and l.registration_year between 2023 and 2025 and l.mileage_km <= 150000
      )
  );

revoke all on public.china_catalog_listings,public.china_catalog_images,public.china_catalog_trim_profiles,
  public.china_catalog_trim_options,public.china_catalog_inspections,public.china_catalog_tags
  from public,anon,authenticated;
grant select (
  sku_id,source_url,brand_id,brand_key,brand_name_en,brand_name_ru,series_id,series_name_latin,title_latin,
  trim_profile_id,trim_name_latin,model_year,registration_year,mileage_km,price_cny,price_class,price_label_ru,
  has_finance_offer,fuel_ru,displacement_cc,power_kw,power_hp,transmission_ru,drive_ru,seats,body_ru,range_km,
  city_ru,car_id,primary_image_url,photos_count,source_checked_at,source_first_seen_at,source_last_seen_at,
  source_status,source_is_presale,source_is_financial_price,publication_status
) on public.china_catalog_listings to anon,authenticated;
grant select (sku_id,position,public_url,is_primary,media_status,width,height)
  on public.china_catalog_images to anon,authenticated;
grant select (car_id) on public.china_catalog_trim_profiles to anon,authenticated;
grant select (car_id,position,category_ru,option_name_ru,value_ru)
  on public.china_catalog_trim_options to anon,authenticated;
grant select (sku_id,report_status,display_label_ru,source_provider,report_date_raw,has_defect_imgs_evidence,has_reviewed_inspection_details,source_notice_ru)
  on public.china_catalog_inspections to anon,authenticated;
grant select (sku_id,category,label_ru,evidence_status) on public.china_catalog_tags to anon,authenticated;
grant all on public.china_catalog_listings,public.china_catalog_images,public.china_catalog_trim_profiles,
  public.china_catalog_trim_options,public.china_catalog_inspections,public.china_catalog_tags to service_role;
revoke all on public.china_catalog_public_listings,public.china_catalog_public_images,
  public.china_catalog_public_trim_options,public.china_catalog_public_tags from public,anon,authenticated;
grant select on public.china_catalog_public_listings,public.china_catalog_public_images,
  public.china_catalog_public_trim_options,public.china_catalog_public_tags to anon,authenticated,service_role;
revoke all on all tables in schema china_private from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema china_private to service_role;
grant usage,select on all sequences in schema china_private to service_role;
grant usage,select on sequence public.china_catalog_images_id_seq to service_role;
grant usage,select on sequence public.china_catalog_trim_options_id_seq to service_role;
grant usage,select on sequence public.china_catalog_tags_id_seq to service_role;

create or replace function public.get_china_catalog_facets(p_brand text default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with visible as materialized (
    select brand_key,brand_name_en,brand_name_ru,series_name_latin,fuel_ru,transmission_ru,drive_ru,body_ru,
           price_class,price_label_ru,registration_year,price_cny,
           coalesce(inspection_report_status,'no_detailed_report') as inspection_report_status
    from public.china_catalog_public_listings
    where nullif(btrim(p_brand),'') is null or brand_key = p_brand
  )
  select jsonb_build_object(
    'brands',coalesce((select jsonb_agg(jsonb_build_object('value',brand_key,'label',brand_name_ru,'count',n) order by brand_name_ru)
      from (select brand_key,brand_name_ru,count(*) n from visible group by brand_key,brand_name_ru) b),'[]'::jsonb),
    'models',coalesce((select jsonb_agg(jsonb_build_object('value',series_name_latin,'label',series_name_latin,'count',n) order by series_name_latin)
      from (select series_name_latin,count(*) n from visible where series_name_latin is not null group by series_name_latin) m),'[]'::jsonb),
    'fuels',coalesce((select jsonb_agg(jsonb_build_object('value',v,'label',v) order by v) from (select distinct fuel_ru v from visible where fuel_ru is not null) x),'[]'::jsonb),
    'transmissions',coalesce((select jsonb_agg(jsonb_build_object('value',v,'label',v) order by v) from (select distinct transmission_ru v from visible where transmission_ru is not null) x),'[]'::jsonb),
    'drives',coalesce((select jsonb_agg(jsonb_build_object('value',v,'label',v) order by v) from (select distinct drive_ru v from visible where drive_ru is not null) x),'[]'::jsonb),
    'bodyTypes',coalesce((select jsonb_agg(jsonb_build_object('value',v,'label',v) order by v) from (select distinct body_ru v from visible where body_ru is not null) x),'[]'::jsonb),
    'priceClasses',coalesce((select jsonb_agg(jsonb_build_object('value',price_class,'label',price_label_ru,'count',n) order by price_class)
      from (select price_class,price_label_ru,count(*) n from visible group by price_class,price_label_ru) p),'[]'::jsonb),
    'inspectionReports',coalesce((select jsonb_agg(jsonb_build_object('value',value,'label',label,'count',n) order by value)
      from (select case when inspection_report_status = 'detailed_dongchedi_report' then 'with' else 'without' end as value,
                   case when inspection_report_status = 'detailed_dongchedi_report' then 'Полный отчёт Dongchedi' else 'Без полного отчёта' end as label,
                   count(*) n from visible group by value,label) i),'[]'::jsonb),
    'ranges',jsonb_build_object('count',(select count(*) from visible),'priceMin',(select min(price_cny) from visible),
      'priceMax',(select max(price_cny) from visible),'yearMin',(select min(registration_year) from visible),
      'yearMax',(select max(registration_year) from visible))
  );
$$;
revoke all on function public.get_china_catalog_facets(text) from public;
grant execute on function public.get_china_catalog_facets(text) to anon,authenticated,service_role;

comment on schema china_private is 'Restricted source payloads and importer bookkeeping for the China vehicle catalogue.';
comment on table public.china_catalog_listings is 'China catalogue normalized listing rows; source observation timestamps are retained and listings are refreshed after launch.';
comment on table public.china_catalog_images is 'Public image references point to the original source CDN; image bytes are not copied into the catalogue database.';
comment on table public.china_catalog_trim_options is 'Normalized factory configuration reference data; not proof that equipment is fitted to the used vehicle.';
comment on table public.china_catalog_inspections is 'Inspection report availability and reviewed public summary; absence never means no defects.';
comment on table public.china_catalog_tags is 'Translated source or seller tags; unverified claims remain explicitly marked.';
