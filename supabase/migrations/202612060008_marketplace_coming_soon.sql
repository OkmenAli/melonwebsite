-- Keep the existing country/approval projection, then redact before browse filters
-- and sorting run. Hidden prices cannot be inferred through price-range queries.
alter function public.marketplace_public_rows(text) rename to marketplace_public_rows_internal;
revoke all on function public.marketplace_public_rows_internal(text) from public,anon,authenticated;
grant execute on function public.marketplace_public_rows_internal(text) to service_role;

create function public.marketplace_public_rows(p_country text)
returns table(id uuid,slug text,kind text,featured boolean,updated_at timestamptz,in_stock boolean,business_type text,business_claims jsonb,store_slug text,store_name text,payload jsonb)
language sql stable security invoker set search_path='' as $$
 select r.id,r.slug,r.kind,r.featured,r.updated_at,
   case when r.kind='product' and r.payload->'comingSoon'='true'::jsonb then false else r.in_stock end,
   r.business_type,r.business_claims,r.store_slug,r.store_name,
   case when r.kind='product' and r.payload->'comingSoon'='true'::jsonb and r.payload->'hidePrice'='true'::jsonb
   then jsonb_set(r.payload,'{markets}',coalesce((
     select jsonb_agg(m || '{"price_minor":0,"compare_at_minor":null}'::jsonb)
     from jsonb_array_elements(r.payload->'markets') m
   ),'[]'::jsonb)) else r.payload end
 from public.marketplace_public_rows_internal(p_country) r;
$$;
revoke all on function public.marketplace_public_rows(text) from public,anon,authenticated;
grant execute on function public.marketplace_public_rows(text) to service_role;
