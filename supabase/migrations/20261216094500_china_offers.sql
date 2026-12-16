create table public.china_offers (
 sku_id text primary key references public.china_catalog_listings on delete cascade,
 model text not null, fuel text, body text, hp numeric, gearbox text, drive text, trim_label text,
 by_usd int not null, by_byn int not null, ru_rub int not null, ru_eur int not null, ru_usd int not null,
 quote jsonb not null, updated_at timestamptz default now()
);
alter table public.china_offers enable row level security;
revoke all on public.china_offers from public,anon,authenticated;
grant select on public.china_offers to anon,authenticated;
grant all on public.china_offers to service_role;
create policy visible_offer on public.china_offers for select to anon,authenticated
using (sku_id in (select sku_id from public.china_catalog_public_listings));

create function public.china_search(f jsonb) returns jsonb language sql stable security invoker set search_path='' as $$
with base as materialized (
 select o.sku_id,l.brand_key brand,l.brand_name_en label,o.model,o.fuel,o.gearbox,o.drive,o.body,
 l.registration_year yr,l.mileage_km km,l.displacement_cc cc,o.hp,l.source_checked_at checked,
 case l.inspection_report_status when 'detailed_dongchedi_report' then 'with' when 'detailed_third_party_report' then 'partner' else 'without' end inspection,
 case f->>'priceKey' when 'ru_rub' then ru_rub when 'ru_usd' then ru_usd when 'ru_eur' then ru_eur when 'by_byn' then by_byn else by_usd end price
 from public.china_offers o join public.china_catalog_public_listings l using(sku_id)
), scoped as materialized (
 select *,array_remove(array[
 case when brand<>lower(nullif(f->>'brand','')) then 'brand' end,
 case when model<>nullif(f->>'model','') then 'model' end,
 case when coalesce(fuel,'')<>nullif(f->>'fuel','') then 'fuel' end,
 case when coalesce(gearbox,'')<>nullif(f->>'transmission','') then 'gearbox' end,
 case when coalesce(body,'')<>nullif(f->>'bodyType','') then 'body' end,
 case when coalesce(drive,'')<>nullif(f->>'drive','') then 'drive' end,
 case when inspection<>nullif(f->>'inspectionReport','') then 'inspection' end],null) misses
 from base where yr between coalesce((f->>'registrationYearMin')::int,2023) and coalesce((f->>'registrationYearMax')::int,2025)
 and km between coalesce((f->>'mileageMin')::int,0) and coalesce((f->>'mileageMax')::int,150000)
 and price between coalesce((f->>'priceMin')::int,0) and coalesce((f->>'priceMax')::int,2000000000)
 and (coalesce((f->>'displacementMin')::int,0)=0 or cc >= (f->>'displacementMin')::int)
 and (coalesce((f->>'displacementMax')::int,10000)=10000 or cc <= (f->>'displacementMax')::int)
 and (coalesce((f->>'powerMinHp')::int,0)=0 or hp >= (f->>'powerMinHp')::int)
 and (coalesce((f->>'powerMaxHp')::int,5000)=5000 or hp <= (f->>'powerMaxHp')::int)
), matched as materialized (select * from scoped where cardinality(misses)=0),
page as (select sku_id from matched order by
 case f->>'sort' when 'price-asc' then price when 'price-desc' then -price when 'mileage-asc' then km end,
 checked desc nulls last,sku_id limit 24 offset (greatest(1,(f->>'page')::int)-1)*24),
opts as (
 select 'brands' k,brand v,label,count(*) n from base group by 2,3
 union all select 'models',model,model,count(*) from scoped where misses <@ array['model'] and nullif(f->>'brand','') is not null group by 2
 union all select 'fuels',fuel,fuel,count(*) from scoped where misses <@ array['fuel'] and fuel is not null group by 2
 union all select 'transmissions',gearbox,gearbox,count(*) from scoped where misses <@ array['gearbox'] and gearbox is not null group by 2
 union all select 'bodyTypes',body,body,count(*) from scoped where misses <@ array['body'] and body is not null group by 2
 union all select 'drives',drive,drive,count(*) from scoped where misses <@ array['drive'] and drive is not null group by 2
 union all select 'inspectionReports',inspection,inspection,count(*) from scoped where misses <@ array['inspection'] and inspection is not null group by 2
), grouped as (select k,jsonb_agg(jsonb_build_object('value',v,'label',label,'count',n) order by label) items from opts group by k)
select jsonb_build_object('total',(select count(*) from matched),'ids',coalesce((select jsonb_agg(sku_id) from page),'[]'),
'facets',(select jsonb_object_agg(k,items) from grouped)||jsonb_build_object('ranges',(select jsonb_build_object('count',count(*),'yearMin',min(yr),'yearMax',max(yr),'priceMin',min(price),'priceMax',max(price)) from base)))
$$;
revoke all on function public.china_search(jsonb) from public;
grant execute on function public.china_search(jsonb) to anon,authenticated,service_role;
