create or replace function public.get_mobile_de_catalog_facets(p_make text default null)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with visible as materialized (
    select make, model, fuel_type, transmission, drive, body_type, price_amount,
           registration_year, production_year, mileage_km, power_ps
    from public.mobile_de_catalog_listings
    where catalog_visible
      and (nullif(btrim(p_make), '') is null or make = p_make)
  )
  select jsonb_build_object(
    'makes', case when nullif(btrim(p_make), '') is null then coalesce((
      select jsonb_agg(make order by make)
      from (select distinct make from visible where nullif(btrim(make), '') is not null) makes
    ), '[]'::jsonb) else null end,
    'models', case when nullif(btrim(p_make), '') is not null then coalesce((
      select jsonb_agg(model order by model)
      from (select distinct model from visible where nullif(btrim(model), '') is not null) models
    ), '[]'::jsonb) else null end,
    'fuel_types', coalesce((select jsonb_agg(value order by value) from (select distinct fuel_type as value from visible where nullif(btrim(fuel_type), '') is not null) values_), '[]'::jsonb),
    'transmissions', coalesce((select jsonb_agg(value order by value) from (select distinct transmission as value from visible where nullif(btrim(transmission), '') is not null) values_), '[]'::jsonb),
    'drives', coalesce((select jsonb_agg(value order by value) from (select distinct drive as value from visible where nullif(btrim(drive), '') is not null) values_), '[]'::jsonb),
    'body_types', coalesce((select jsonb_agg(value order by value) from (select distinct body_type as value from visible where nullif(btrim(body_type), '') is not null) values_), '[]'::jsonb),
    'ranges', jsonb_build_object(
      'count', (select count(*) from visible),
      'price_min', (select min(price_amount) from visible),
      'price_max', (select max(price_amount) from visible),
      'year_min', (select min(production_year) from visible),
      'year_max', (select max(production_year) from visible),
      'registration_year_min', (select min(registration_year) from visible),
      'registration_year_max', (select max(registration_year) from visible),
      'mileage_min', (select min(mileage_km) from visible),
      'mileage_max', (select max(mileage_km) from visible),
      'power_min', (select min(power_ps) from visible),
      'power_max', (select max(power_ps) from visible)
    )
  );
$$;

revoke all on function public.get_mobile_de_catalog_facets(text) from public, anon, authenticated;
grant execute on function public.get_mobile_de_catalog_facets(text) to anon, authenticated, service_role;
