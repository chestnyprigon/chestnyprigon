alter table public.vehicles
  add column russia_total_rub bigint,
  add column russia_total_usd bigint,
  add column russia_total_eur bigint;

comment on column public.vehicles.russia_total_rub is
  'Rounded total Russian preliminary price in RUB, synchronized from the current Russia price snapshot for catalogue filtering.';
comment on column public.vehicles.russia_total_usd is
  'Rounded display total in USD using the exchange rate stored in the current Russia price snapshot.';
comment on column public.vehicles.russia_total_eur is
  'Rounded display total in EUR using the exchange rate stored in the current Russia price snapshot.';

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

  -- The current public card is a Korea vehicle. Ignore Europe snapshots here;
  -- those use a separate catalogue table and are not part of this filter fix.
  if snapshot_source <> 'korea'
    or snapshot_listing_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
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

  update public.vehicles as vehicle
  set russia_total_rub = total_rub,
      russia_total_usd = total_usd,
      russia_total_eur = total_eur
  where vehicle.id::text = snapshot_listing_id
    and (vehicle.russia_total_rub, vehicle.russia_total_usd, vehicle.russia_total_eur)
      is distinct from (total_rub, total_usd, total_eur);

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

create trigger russia_price_snapshots_sync_filter_columns
after insert or update or delete on public.russia_price_snapshots
for each row execute function public.sync_russia_price_filter_columns();

revoke all on function public.sync_russia_price_filter_columns() from public, anon, authenticated;

-- Backfill all current snapshots once. The live catalogue currently has a
-- ready Russian calculation for every public active Korea vehicle.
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
  where source = 'korea' and destination = 'RU' and calculation is not null
)
update public.vehicles as vehicle
set russia_total_rub = snapshot_prices.total_rub,
    russia_total_usd = snapshot_prices.total_usd,
    russia_total_eur = snapshot_prices.total_eur
from snapshot_prices
where vehicle.id::text = snapshot_prices.listing_id
  and (vehicle.russia_total_rub, vehicle.russia_total_usd, vehicle.russia_total_eur)
    is distinct from (snapshot_prices.total_rub, snapshot_prices.total_usd, snapshot_prices.total_eur);

create index vehicles_public_russia_total_rub_idx
  on public.vehicles (russia_total_rub, id)
  where is_public and status = 'active' and russia_total_rub is not null;
create index vehicles_public_russia_total_usd_idx
  on public.vehicles (russia_total_usd, id)
  where is_public and status = 'active' and russia_total_usd is not null;
create index vehicles_public_russia_total_eur_idx
  on public.vehicles (russia_total_eur, id)
  where is_public and status = 'active' and russia_total_eur is not null;
