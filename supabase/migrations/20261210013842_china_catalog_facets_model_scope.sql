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
    where nullif(btrim(p_brand),'') is null or brand_key = lower(p_brand)
  )
  select jsonb_build_object(
    'brands',coalesce((select jsonb_agg(jsonb_build_object('value',brand_key,'label',brand_name_ru,'count',n) order by brand_name_ru)
      from (select brand_key,brand_name_ru,count(*) n from visible group by brand_key,brand_name_ru) b),'[]'::jsonb),
    'models',case when nullif(btrim(p_brand),'') is null then '[]'::jsonb else
      coalesce((select jsonb_agg(jsonb_build_object('value',series_name_latin,'label',series_name_latin,'count',n) order by series_name_latin)
        from (select series_name_latin,count(*) n from visible where series_name_latin is not null group by series_name_latin) m),'[]'::jsonb) end,
    'fuels',coalesce((select jsonb_agg(jsonb_build_object('value',v,'label',v) order by v) from (select distinct fuel_ru v from visible where fuel_ru is not null) x),'[]'::jsonb),
    'transmissions',coalesce((select jsonb_agg(jsonb_build_object('value',v,'label',v) order by v) from (select distinct transmission_ru v from visible where transmission_ru is not null) x),'[]'::jsonb),
    'drives',coalesce((select jsonb_agg(jsonb_build_object('value',v,'label',v) order by v) from (select distinct drive_ru v from visible where drive_ru is not null) x),'[]'::jsonb),
    'bodyTypes',coalesce((select jsonb_agg(jsonb_build_object('value',v,'label',v) order by v) from (select distinct body_ru v from visible where body_ru is not null) x),'[]'::jsonb),
    'priceClasses',coalesce((select jsonb_agg(jsonb_build_object('value',price_class,'label',label,'count',n) order by price_class)
      from (select price_class,
                   case when price_class = 'cash_price_negotiable' then 'Цена обсуждается' else 'Фиксированная полная цена' end as label,
                   count(*) n
            from visible group by price_class) p),'[]'::jsonb),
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
