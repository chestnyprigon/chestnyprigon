create or replace function public.china_update_offer_quotes(p_quotes jsonb)
returns integer
language sql
security definer
set search_path = ''
as $$
  with input as (
    select x.sku_id,x.quote
    from jsonb_to_recordset(p_quotes) as x(sku_id text,quote jsonb)
    where x.sku_id is not null and jsonb_typeof(x.quote)='object'
  ), updated as (
    update public.china_offers o set quote=input.quote,updated_at=now()
    from input where o.sku_id=input.sku_id
    returning o.sku_id
  ) select count(*)::integer from updated;
$$;
revoke all on function public.china_update_offer_quotes(jsonb) from public,anon,authenticated;
grant execute on function public.china_update_offer_quotes(jsonb) to service_role;
