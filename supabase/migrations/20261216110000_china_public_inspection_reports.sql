-- Expose only the curated Russian inspection summary for published listings.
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
       i.has_reviewed_inspection_details,i.reviewed_report_ru
from public.china_catalog_listings l
left join public.china_catalog_inspections i using (sku_id)
where l.publication_status = 'published'
  and l.source_status = 'active'
  and not l.source_is_presale
  and not l.source_is_financial_price
  and l.registration_year between 2023 and 2025
  and l.mileage_km <= 150000;

grant select (sku_id,report_status,display_label_ru,source_provider,report_date_raw,
  has_defect_imgs_evidence,has_reviewed_inspection_details,source_notice_ru,reviewed_report_ru)
  on public.china_catalog_inspections to anon,authenticated;

-- Import in bounded chunks from the local, allowlisted report normalizer.
create or replace function public.china_import_inspection_reports(p_reports jsonb)
returns integer
language sql
security definer
set search_path = ''
as $$
  with input as (
    select x.sku_id,x.reviewed_report_ru
    from jsonb_to_recordset(p_reports) as x(sku_id text,reviewed_report_ru jsonb)
    where x.sku_id is not null and jsonb_typeof(x.reviewed_report_ru) = 'object'
  ), updated as (
    update public.china_catalog_inspections i
       set reviewed_report_ru = input.reviewed_report_ru
      from input
      join public.china_catalog_listings l on l.sku_id = input.sku_id
     where i.sku_id = input.sku_id
       and i.report_status = 'detailed_dongchedi_report'
       and l.publication_status = 'published'
       and l.source_status = 'active'
       and not l.source_is_presale
       and not l.source_is_financial_price
    returning i.sku_id
  )
  select count(*)::integer from updated;
$$;
revoke all on function public.china_import_inspection_reports(jsonb) from public,anon,authenticated;
grant execute on function public.china_import_inspection_reports(jsonb) to service_role;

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
 union all select 'inspectionReports',inspection,case inspection when 'with' then 'Полный отчёт Dongchedi' when 'partner' then 'Сторонний подробный отчёт' when 'without' then 'Без подробного отчёта' else 'Содержание отчёта недоступно' end,count(*) from scoped where misses <@ array['inspection'] group by inspection
), grouped as (select k,jsonb_agg(jsonb_build_object('value',v,'label',label,'count',n) order by label) items from opts group by k)
select jsonb_build_object('total',(select count(*) from matched),'ids',coalesce((select jsonb_agg(sku_id) from page),'[]'),
'facets',(select jsonb_object_agg(k,items) from grouped)||jsonb_build_object('ranges',(select jsonb_build_object('count',count(*),'yearMin',min(yr),'yearMax',max(yr),'priceMin',min(price),'priceMax',max(price)) from base)))
$$;
revoke all on function public.china_search(jsonb) from public;
grant execute on function public.china_search(jsonb) to anon,authenticated,service_role;
