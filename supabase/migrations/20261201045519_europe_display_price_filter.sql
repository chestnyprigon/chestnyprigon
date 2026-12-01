alter table public.mobile_de_catalog_listings
  add column belarus_total_byn bigint,
  add column belarus_total_usd bigint,
  add column russia_total_rub bigint,
  add column russia_total_usd bigint,
  add column russia_total_eur bigint;

comment on column public.mobile_de_catalog_listings.belarus_total_byn is
  'Rounded Europe turnkey display total in BYN, refreshed from the current daily NBRB rates.';
comment on column public.mobile_de_catalog_listings.belarus_total_usd is
  'Rounded Europe turnkey display total in USD, refreshed from the current daily NBRB rates.';
comment on column public.mobile_de_catalog_listings.russia_total_rub is
  'Rounded Russian preliminary turnkey price in RUB from the current Russia price snapshot.';
comment on column public.mobile_de_catalog_listings.russia_total_usd is
  'Rounded Russian preliminary turnkey price in USD using the snapshot exchange rate.';
comment on column public.mobile_de_catalog_listings.russia_total_eur is
  'Rounded Russian preliminary turnkey price in EUR using the snapshot exchange rate.';

create or replace function public.europe_belarus_price_filter_values(
  source_price_eur numeric,
  first_registration text,
  engine_cc integer,
  transport_class text,
  pricing_mode text,
  eur_byn numeric,
  usd_byn numeric
)
returns table(total_byn bigint, total_usd bigint)
language plpgsql
stable
security invoker
set search_path = pg_catalog, public
as $$
declare
  registration_date date;
  age_band integer;
  ec_service_eur numeric;
  translation_eur numeric;
  subtotal_eur numeric;
  full_duty_eur numeric;
  customs_duty_eur numeric;
  recycling_fee_byn numeric;
  customs_and_recycling_byn numeric;
  rounded_total_byn numeric;
begin
  if source_price_eur is null or source_price_eur <= 0
    or eur_byn is null or eur_byn <= 0
    or usd_byn is null or usd_byn <= 0 then
    return;
  end if;

  -- The card uses a source-price conversion when it cannot calculate a
  -- Belarus turnkey total (including vans and consultation-only listings).
  if pricing_mode = 'manager_consultation' or transport_class = 'VAN'
    or engine_cc is null or engine_cc <= 0 then
    total_byn := round(source_price_eur * eur_byn)::bigint;
    total_usd := round(source_price_eur * eur_byn / usd_byn)::bigint;
    return next;
    return;
  end if;

  begin
    if first_registration ~ '^\d{4}-\d{2}$' then
      registration_date := (first_registration || '-01')::date;
    elsif first_registration ~ '^\d{4}-\d{2}-\d{2}$' then
      registration_date := first_registration::date;
    end if;
  exception when others then
    registration_date := null;
  end;

  if registration_date is null or registration_date > current_date then
    total_byn := round(source_price_eur * eur_byn)::bigint;
    total_usd := round(source_price_eur * eur_byn / usd_byn)::bigint;
    return next;
    return;
  end if;

  if current_date <= registration_date + interval '3 years' then
    age_band := 1;
  elsif current_date <= registration_date + interval '5 years' then
    age_band := 2;
  else
    age_band := 3;
  end if;

  if age_band = 1 then
    if source_price_eur <= 8500 then
      full_duty_eur := greatest(source_price_eur * 0.54, engine_cc * 2.5);
    elsif source_price_eur <= 16700 then
      full_duty_eur := greatest(source_price_eur * 0.48, engine_cc * 3.5);
    elsif source_price_eur <= 42300 then
      full_duty_eur := greatest(source_price_eur * 0.48, engine_cc * 5.5);
    elsif source_price_eur <= 84500 then
      full_duty_eur := greatest(source_price_eur * 0.48, engine_cc * 7.5);
    elsif source_price_eur <= 169000 then
      full_duty_eur := greatest(source_price_eur * 0.48, engine_cc * 15);
    else
      full_duty_eur := greatest(source_price_eur * 0.48, engine_cc * 20);
    end if;
  else
    if age_band = 2 then
      full_duty_eur := engine_cc * case
        when engine_cc <= 1000 then 1.5 when engine_cc <= 1500 then 1.7
        when engine_cc <= 1800 then 2.5 when engine_cc <= 2300 then 2.7
        when engine_cc <= 3000 then 3 else 3.6 end;
    else
      full_duty_eur := engine_cc * case
        when engine_cc <= 1000 then 3 when engine_cc <= 1500 then 3.2
        when engine_cc <= 1800 then 3.5 when engine_cc <= 2300 then 4.8
        when engine_cc <= 3000 then 5 else 5.7 end;
    end if;
  end if;

  ec_service_eur := round(source_price_eur * 0.025, 2);
  translation_eur := round((source_price_eur + ec_service_eur) * 0.015, 2);
  subtotal_eur := round(source_price_eur + ec_service_eur + translation_eur + 2200 + 1000, 2);
  customs_duty_eur := round(full_duty_eur * 0.5, 2);
  recycling_fee_byn := case when age_band = 1 then 624.92 else 1282.02 end;
  customs_and_recycling_byn := round(customs_duty_eur * eur_byn + recycling_fee_byn, 2);
  rounded_total_byn := round(subtotal_eur * eur_byn + customs_and_recycling_byn, 2);
  total_byn := round(rounded_total_byn)::bigint;
  total_usd := round(rounded_total_byn / usd_byn)::bigint;
  return next;
end;
$$;

create or replace function public.refresh_europe_belarus_price_filter_columns()
returns void
language sql
security invoker
set search_path = pg_catalog, public
as $$
  with calculated_prices as (
    select listing.master_id, calculated.total_byn, calculated.total_usd
    from public.mobile_de_catalog_listings as listing
    cross join public.pricing_exchange_rates as rates
    cross join lateral public.europe_belarus_price_filter_values(
      listing.price_amount, listing.first_registration, listing.engine_cc,
      listing.transport_class, listing.pricing_mode, rates.eur_byn, rates.usd_byn
    ) as calculated
    where rates.id = 'nbrb-daily'
  )
  update public.mobile_de_catalog_listings as listing
  set belarus_total_byn = calculated.total_byn,
      belarus_total_usd = calculated.total_usd
  from calculated_prices as calculated
  where listing.master_id = calculated.master_id
    and (listing.belarus_total_byn, listing.belarus_total_usd)
      is distinct from (calculated.total_byn, calculated.total_usd);
$$;

create or replace function public.sync_europe_belarus_price_filter_columns()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  update public.mobile_de_catalog_listings as listing
  set belarus_total_byn = calculated.total_byn,
      belarus_total_usd = calculated.total_usd
  from public.pricing_exchange_rates as rates
  cross join lateral public.europe_belarus_price_filter_values(
    new.price_amount, new.first_registration, new.engine_cc,
    new.transport_class, new.pricing_mode, rates.eur_byn, rates.usd_byn
  ) as calculated
  where listing.master_id = new.master_id
    and rates.id = 'nbrb-daily'
    and (listing.belarus_total_byn, listing.belarus_total_usd)
      is distinct from (calculated.total_byn, calculated.total_usd);
  return new;
end;
$$;

create trigger mobile_de_sync_belarus_price_filter_insert
after insert on public.mobile_de_catalog_listings
for each row execute function public.sync_europe_belarus_price_filter_columns();
create trigger mobile_de_sync_belarus_price_filter_update
after update of price_amount, first_registration, engine_cc, transport_class, pricing_mode
on public.mobile_de_catalog_listings
for each row execute function public.sync_europe_belarus_price_filter_columns();

create or replace function public.refresh_europe_belarus_price_filter_on_rate_change()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.id = 'nbrb-daily' then
    if tg_op = 'INSERT' then
      perform public.refresh_europe_belarus_price_filter_columns();
    elsif (new.rate_date, new.eur_byn, new.usd_byn) is distinct from (old.rate_date, old.eur_byn, old.usd_byn) then
      perform public.refresh_europe_belarus_price_filter_columns();
    end if;
  end if;
  return new;
end;
$$;

create trigger pricing_exchange_rates_refresh_europe_filter
after insert or update of rate_date, eur_byn, usd_byn on public.pricing_exchange_rates
for each row execute function public.refresh_europe_belarus_price_filter_on_rate_change();

revoke all on function public.europe_belarus_price_filter_values(numeric, text, integer, text, text, numeric, numeric)
  from public, anon, authenticated;
revoke all on function public.refresh_europe_belarus_price_filter_columns()
  from public, anon, authenticated;
revoke all on function public.sync_europe_belarus_price_filter_columns()
  from public, anon, authenticated;
revoke all on function public.refresh_europe_belarus_price_filter_on_rate_change()
  from public, anon, authenticated;
grant execute on function public.europe_belarus_price_filter_values(numeric, text, integer, text, text, numeric, numeric) to service_role;
grant execute on function public.refresh_europe_belarus_price_filter_columns() to service_role;
grant execute on function public.sync_europe_belarus_price_filter_columns() to service_role;
grant execute on function public.refresh_europe_belarus_price_filter_on_rate_change() to service_role;

select public.refresh_europe_belarus_price_filter_columns();

create or replace function public.sync_russia_price_filter_columns()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  snapshot_source text;
  snapshot_listing_id text;
  total_rub bigint;
  total_usd bigint;
  total_eur bigint;
  rub_per_usd numeric;
  rub_per_eur numeric;
  calculation_value jsonb;
begin
  if tg_op = 'DELETE' then
    snapshot_source := old.source;
    snapshot_listing_id := old.listing_id;
    calculation_value := null;
  else
    snapshot_source := new.source;
    snapshot_listing_id := new.listing_id;
    calculation_value := new.calculation;
  end if;

  if snapshot_listing_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if calculation_value ->> 'totalRub' ~ '^[0-9]+([.][0-9]+)?$' then
    total_rub := round((calculation_value ->> 'totalRub')::numeric)::bigint;
  end if;
  if calculation_value #>> '{rates,rubPerUnit,USD}' ~ '^[0-9]+([.][0-9]+)?$' then
    rub_per_usd := (calculation_value #>> '{rates,rubPerUnit,USD}')::numeric;
    if total_rub is not null and rub_per_usd > 0 then
      total_usd := round((calculation_value ->> 'totalRub')::numeric / rub_per_usd)::bigint;
    end if;
  end if;
  if calculation_value #>> '{rates,rubPerUnit,EUR}' ~ '^[0-9]+([.][0-9]+)?$' then
    rub_per_eur := (calculation_value #>> '{rates,rubPerUnit,EUR}')::numeric;
    if total_rub is not null and rub_per_eur > 0 then
      total_eur := round((calculation_value ->> 'totalRub')::numeric / rub_per_eur)::bigint;
    end if;
  end if;

  if snapshot_source = 'korea' then
    update public.vehicles as vehicle
    set russia_total_rub = total_rub,
        russia_total_usd = total_usd,
        russia_total_eur = total_eur
    where vehicle.id::text = snapshot_listing_id
      and (vehicle.russia_total_rub, vehicle.russia_total_usd, vehicle.russia_total_eur)
        is distinct from (total_rub, total_usd, total_eur);
  elsif snapshot_source = 'europe' then
    if exists (
      select 1 from public.mobile_de_catalog_listings as listing
      where listing.master_id::text = snapshot_listing_id
        and (listing.transport_class = 'VAN' or listing.pricing_mode = 'manager_consultation' or listing.engine_cc is null)
    ) then
      total_rub := null;
      total_usd := null;
      total_eur := null;
    end if;
    update public.mobile_de_catalog_listings as listing
    set russia_total_rub = total_rub,
        russia_total_usd = total_usd,
        russia_total_eur = total_eur
    where listing.master_id::text = snapshot_listing_id
      and (listing.russia_total_rub, listing.russia_total_usd, listing.russia_total_eur)
        is distinct from (total_rub, total_usd, total_eur);
  end if;

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

create or replace view public.mobile_de_catalog_public_listings
with (security_barrier = true)
as
select master_id, source_id, title, make, model, production_year, first_registration,
       first_registration_precision, registration_year, mileage_km, engine_cc, power_ps,
       price_amount, price_currency, price_category, fuel_type, transmission, drive, body_type,
       color, description, options, source_url, primary_image_url, source_updated_at,
       last_seen_at, verified_at, updated_at, transport_class, customer_cohort, model_group,
       source_gross_amount, reported_net_amount, price_basis, pricing_mode,
       belarus_total_byn, belarus_total_usd, russia_total_rub, russia_total_usd, russia_total_eur
from public.mobile_de_catalog_listings
where catalog_visible;

-- Fill the calculated-price columns from existing snapshots. Listings without
-- a Russia calculation keep NULL and are filtered through their displayed
-- source-price fallback in the catalogue query.
with snapshot_prices as (
  select
    listing_id,
    case when calculation ->> 'totalRub' ~ '^[0-9]+([.][0-9]+)?$'
      then round((calculation ->> 'totalRub')::numeric)::bigint end as total_rub,
    case when calculation ->> 'totalRub' ~ '^[0-9]+([.][0-9]+)?$'
          and calculation #>> '{rates,rubPerUnit,USD}' ~ '^[0-9]+([.][0-9]+)?$'
          and (calculation #>> '{rates,rubPerUnit,USD}')::numeric > 0
      then round((calculation ->> 'totalRub')::numeric / (calculation #>> '{rates,rubPerUnit,USD}')::numeric)::bigint end as total_usd,
    case when calculation ->> 'totalRub' ~ '^[0-9]+([.][0-9]+)?$'
          and calculation #>> '{rates,rubPerUnit,EUR}' ~ '^[0-9]+([.][0-9]+)?$'
          and (calculation #>> '{rates,rubPerUnit,EUR}')::numeric > 0
      then round((calculation ->> 'totalRub')::numeric / (calculation #>> '{rates,rubPerUnit,EUR}')::numeric)::bigint end as total_eur
  from public.russia_price_snapshots
  where source = 'europe' and destination = 'RU' and calculation is not null
)
update public.mobile_de_catalog_listings as listing
set russia_total_rub = snapshot_prices.total_rub,
    russia_total_usd = snapshot_prices.total_usd,
    russia_total_eur = snapshot_prices.total_eur
from snapshot_prices
where listing.master_id::text = snapshot_prices.listing_id
  and listing.transport_class <> 'VAN'
  and listing.pricing_mode <> 'manager_consultation'
  and listing.engine_cc is not null
  and (listing.russia_total_rub, listing.russia_total_usd, listing.russia_total_eur)
    is distinct from (snapshot_prices.total_rub, snapshot_prices.total_usd, snapshot_prices.total_eur);

create index mobile_de_visible_russia_total_rub_idx
  on public.mobile_de_catalog_listings (russia_total_rub, master_id)
  where catalog_visible and russia_total_rub is not null;
create index mobile_de_visible_russia_total_usd_idx
  on public.mobile_de_catalog_listings (russia_total_usd, master_id)
  where catalog_visible and russia_total_usd is not null;
create index mobile_de_visible_russia_total_eur_idx
  on public.mobile_de_catalog_listings (russia_total_eur, master_id)
  where catalog_visible and russia_total_eur is not null;

create index mobile_de_visible_belarus_total_byn_idx
  on public.mobile_de_catalog_listings (belarus_total_byn, master_id)
  where catalog_visible and belarus_total_byn is not null;
create index mobile_de_visible_belarus_total_usd_idx
  on public.mobile_de_catalog_listings (belarus_total_usd, master_id)
  where catalog_visible and belarus_total_usd is not null;
