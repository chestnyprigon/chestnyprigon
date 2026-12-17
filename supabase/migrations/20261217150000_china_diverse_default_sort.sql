-- Interleave fresh listings by brand for the default China catalog order.
-- Filtering and counts remain unchanged; explicit price/mileage sorts remain strict.
create or replace function public.china_search(f jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$
with base as materialized (
 select o.sku_id,l.brand_key brand,l.brand_name_en label,o.model,o.fuel,o.gearbox,o.drive,o.body,
 l.registration_year yr,l.mileage_km km,l.displacement_cc cc,o.hp,l.source_checked_at checked,
 case
   when l.reviewed_report_ru is not null and l.inspection_report_status='detailed_dongchedi_report' then 'with'
   when l.reviewed_report_ru is not null and l.inspection_report_status='detailed_third_party_report' then 'partner'
   when l.inspection_report_status is null or l.inspection_report_status='no_detailed_report' then 'without'
   else 'unavailable'
 end inspection,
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
ranked as materialized (
 select *,row_number() over(partition by brand order by checked desc nulls last,sku_id) brand_position
 from matched
),
page as (
 select sku_id from ranked order by
 case when coalesce(f->>'sort','newest')='newest' then brand_position end asc nulls last,
 case when f->>'sort'='price-asc' then price end asc nulls last,
 case when f->>'sort'='price-desc' then price end desc nulls last,
 case when f->>'sort'='mileage-asc' then km end asc nulls last,
 case when coalesce(f->>'sort','newest')='newest' then checked end desc nulls last,
 brand,sku_id
 limit 24 offset (greatest(1,coalesce((f->>'page')::int,1))-1)*24
),
opts as (
 select 'brands' k,brand v,label,count(*) n from base group by 2,3
 union all select 'models',model,model,count(*) from scoped where misses <@ array['model'] and nullif(f->>'brand','') is not null group by 2
 union all select 'fuels',fuel,fuel,count(*) from scoped where misses <@ array['fuel'] and fuel is not null group by 2
 union all select 'transmissions',gearbox,gearbox,count(*) from scoped where misses <@ array['gearbox'] and gearbox is not null group by 2
 union all select 'bodyTypes',body,body,count(*) from scoped where misses <@ array['body'] and body is not null group by 2
 union all select 'drives',drive,drive,count(*) from scoped where misses <@ array['drive'] and drive is not null group by 2
 union all select 'inspectionReports',inspection,case inspection when 'with' then 'Полный отчёт Dongchedi' when 'partner' then 'Сторонний подробный отчёт' when 'without' then 'Без подробного отчёта' else 'Содержание отчёта недоступно' end,count(*) from scoped where misses <@ array['inspection'] group by inspection
), grouped as (select k,jsonb_agg(jsonb_build_object('value',v,'label',label,'count',n) order by label) items from opts group by k)
select jsonb_build_object('total',(select count(*) from matched),'ids',coalesce((select jsonb_agg(sku_id) from page),'[]'),
'facets',(select jsonb_object_agg(k,items) from grouped)||jsonb_build_object('ranges',(select jsonb_build_object('count',count(*),'yearMin',min(yr),'yearMax',max(yr),'priceMin',min(price),'priceMax',max(price)) from base)))
$$;
revoke all on function public.china_search(jsonb) from public;
grant execute on function public.china_search(jsonb) to anon,authenticated,service_role;
