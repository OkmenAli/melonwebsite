-- Phase 3: prepare locally; do not apply to hosted Supabase without approval.
create table public.marketplace_home_content (
 country text primary key check(country in ('CA','US')),
 enabled boolean not null default true,
 title text not null check(length(title) between 1 and 90),
 description text not null check(length(description) between 1 and 260),
 sections text[] not null default array['hero','categories','featured','businesses','recent','producers'],
 check(sections <@ array['hero','categories','featured','businesses','recent','producers']::text[])
);
insert into public.marketplace_home_content(country,title,description) select c,'Food, wellness & everyday essentials.','Meet the independent makers bringing more care to your everyday essentials. Explore food, wellness and more, all in one place.' from unnest(array['CA','US']) c;
alter table public.marketplace_home_content enable row level security;
revoke all on public.marketplace_home_content from public,anon,authenticated;
grant all on public.marketplace_home_content to service_role;
create index marketplace_catalog_public_kind on public.marketplace_catalog(kind,updated_at desc,id) where visible and published is not null;
create index marketplace_catalog_category on public.marketplace_catalog((published->>'category'),(published->>'subcategory')) where visible;
create index marketplace_catalog_search on public.marketplace_catalog using gin(to_tsvector('simple',coalesce(published->>'name','')||' '||coalesce(published->>'brand','')||' '||coalesce(published->>'description','')||' '||coalesce(published->>'ingredients',''))) where visible;
create index marketplace_catalog_markets on public.marketplace_catalog using gin((published->'markets')) where visible;

-- Service-only projection. No anonymous table grants, draft snapshots, private
-- application fields or other-country inventory leave this boundary.
create function public.marketplace_public_rows(p_country text)
returns table(id uuid,slug text,kind text,featured boolean,updated_at timestamptz,in_stock boolean,business_type text,business_claims jsonb,store_slug text,store_name text,payload jsonb)
language sql stable security invoker as $$
 select e.id,e.slug,e.kind,e.featured,e.updated_at,
   case when e.kind='product' then (m.value->>'inventory')::integer>0 else false end,
   coalesce(profile.published->>'businessType',a.details->>'businessType','Independent business'),
   coalesce(profile.published->'certifications',a.details->'certifications','[]'::jsonb),
   s.slug,coalesce(s.published->>'name',e.published->>'brand',''),
   case when e.kind='product' then
     (e.published - array['sku','shippingOrigin','weight','dimensions','markets']) || jsonb_build_object('sku','','shippingOrigin','','weight','','dimensions','','markets',jsonb_build_array(m.value || '{"inventory":0}'::jsonb))
   else e.published end
 from public.marketplace_catalog e
 join public.marketplace_businesses b on b.id=e.business_id and b.status='approved' and p_country=any(b.approved_countries)
 join public.marketplace_home_content h on h.country=p_country and h.enabled
 left join public.marketplace_applications a on a.id=b.id
 left join public.marketplace_catalog profile on profile.business_id=b.id and profile.kind='profile'
 left join public.marketplace_catalog s on s.business_id=b.id and s.kind='storefront' and s.visible and s.published is not null and s.status not in ('archived','suspended')
 left join lateral (select value from jsonb_array_elements(e.published->'markets') where value->>'country'=p_country and (value->>'available')::boolean limit 1) m on e.kind='product'
 where p_country in ('CA','US') and e.visible and e.published is not null and e.kind in ('product','storefront') and e.status not in ('archived','suspended')
 and (e.kind='storefront' or (m.value is not null and exists(select 1 from public.marketplace_categories c where c.id=e.published->>'category' and c.active and c.parent_id is null) and (coalesce(e.published->>'subcategory','')='' or exists(select 1 from public.marketplace_categories c where c.id=e.published->>'subcategory' and c.parent_id=e.published->>'category' and c.active))));
$$;
revoke all on function public.marketplace_public_rows(text) from public,anon,authenticated;
grant execute on function public.marketplace_public_rows(text) to service_role;

create function public.marketplace_browse(p_query jsonb) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb; parent text; c text:=p_query->>'country'; pg integer:=coalesce((p_query->>'page')::integer,1); begin
 if c not in ('CA','US') or pg<1 or pg>1000 then raise exception 'Invalid browsing request'; end if;
 select parent_id into parent from marketplace_categories where id=p_query->>'category' and active;
 if parent is not null then p_query:=p_query||jsonb_build_object('subcategory',p_query->>'category','category',parent); end if;
 with rows as not materialized(select * from marketplace_public_rows(c)),
 filtered as (
 select r.*,coalesce((r.payload->'markets'->0->>'price_minor')::integer,0) price,
 case when lower(r.payload->>'name')=lower(coalesce(p_query->>'q','')) then 2 else 1 end relevance
 from rows r where r.kind='product'
 and (coalesce(p_query->>'category','')='' or r.payload->>'category'=p_query->>'category')
 and (coalesce(p_query->>'subcategory','')='' or r.payload->>'subcategory'=p_query->>'subcategory')
 and (coalesce(p_query->>'brand','')='' or r.store_slug=p_query->>'brand')
 and (coalesce(p_query->>'claim','')='' or r.payload->'claims' ? (p_query->>'claim'))
 and (coalesce(p_query->>'available','')='' or r.in_stock=(p_query->>'available'='in_stock'))
 and (coalesce(p_query->>'producer','')='' or (p_query->>'producer'='farm' and lower(r.business_type) in ('farm','ranch')) or (p_query->>'producer'='small_business' and lower(r.business_type)='small business'))
 and (r.payload->'markets'->0->>'price_minor')::numeric between coalesce((p_query->>'min')::numeric,0)*100 and coalesce((p_query->>'max')::numeric,1000000)*100
 and (coalesce(p_query->>'q','')='' or
 to_tsvector('simple',coalesce(r.payload->>'name','')||' '||coalesce(r.payload->>'brand','')||' '||coalesce(r.payload->>'description','')||' '||coalesce(r.payload->>'ingredients','')||' '||r.store_name||' '||coalesce((select string_agg(name,' ') from marketplace_categories where id in (r.payload->>'category',r.payload->>'subcategory')),'')) @@ websearch_to_tsquery('simple',p_query->>'q'))
 ), page_rows as (select * from filtered order by
 case when p_query->>'sort'='price_asc' then price end asc,
 case when p_query->>'sort'='price_desc' then price end desc,
 case when p_query->>'sort'='relevance' then relevance end desc,
 updated_at desc,id limit 24 offset (pg-1)*24)
 select jsonb_build_object(
 'products',coalesce((select jsonb_agg(to_jsonb(p)-array['price','relevance']) from page_rows p),'[]'::jsonb),
 'total',(select count(*) from filtered),
 'featured',coalesce((select jsonb_agg(to_jsonb(x)) from (select r.* from rows r where kind='product' and (case when coalesce(p_query->>'brand','')='' then featured else store_slug=p_query->>'brand' and exists(select 1 from rows s where s.kind='storefront' and s.slug=p_query->>'brand' and s.payload->'featured' ? r.id::text) end) order by updated_at desc,id limit 12) x),'[]'::jsonb),
 'recent',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from rows where kind='product' and (coalesce(p_query->>'category','')='' or payload->>'category'=p_query->>'category') order by updated_at desc,id limit 4) x),'[]'::jsonb),
 'businesses',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from rows where kind='storefront' and (case when coalesce(p_query->>'q','')='' then featured else to_tsvector('simple',coalesce(payload->>'name','')||' '||coalesce(payload->>'description','')) @@ websearch_to_tsquery('simple',p_query->>'q') end) order by updated_at desc,id limit 4) x),'[]'::jsonb),
 'producers',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from rows where kind='storefront' and lower(business_type) in ('farm','ranch','small business') order by updated_at desc,id limit 4) x),'[]'::jsonb),
 'categories',coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order,x.id) from marketplace_categories x where active and (parent_id is null or exists(select 1 from marketplace_categories parent where parent.id=x.parent_id and parent.active))),'[]'::jsonb),
 'claims',coalesce((select jsonb_agg(distinct claim) from rows r,jsonb_array_elements_text(r.payload->'claims') claim where r.kind='product' and (coalesce(p_query->>'category','')='' or r.payload->>'category'=p_query->>'category')),'[]'::jsonb),
 'content',(select to_jsonb(h) from marketplace_home_content h where country=c)) into result;
 return result;
end $$;
revoke all on function public.marketplace_browse(jsonb) from public,anon,authenticated;
grant execute on function public.marketplace_browse(jsonb) to service_role;

create function public.marketplace_home_save(p_value jsonb,p_actor text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update marketplace_home_content set enabled=(p_value->>'enabled')::boolean,title=p_value->>'title',description=p_value->>'description',sections=array(select jsonb_array_elements_text(p_value->'sections')) where country=p_value->>'country';
 if not found then raise exception 'Unknown country'; end if;
 insert into marketplace_catalog_events(actor,action,note) values(p_actor,'homepage_update',p_value->>'country');
end $$;
revoke all on function public.marketplace_home_save(jsonb,text) from public,anon,authenticated;
grant execute on function public.marketplace_home_save(jsonb,text) to service_role;

create function public.marketplace_feature(p_id uuid,p_version integer,p_featured boolean,p_actor text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update marketplace_catalog e set featured=p_featured,version=version+1 where e.id=p_id and e.version=p_version and e.visible and e.kind<>'profile' and exists(select 1 from marketplace_businesses b where b.id=e.business_id and b.status='approved');
 if not found then raise exception 'Refresh the published listing before updating' using errcode='40001'; end if;
 insert into marketplace_catalog_events(entry_id,entry_version,actor,action) values(p_id,p_version+1,p_actor,case when p_featured then 'feature' else 'unfeature' end);
end $$;
revoke all on function public.marketplace_feature(uuid,integer,boolean,text) from public,anon,authenticated;
grant execute on function public.marketplace_feature(uuid,integer,boolean,text) to service_role;

create or replace function public.marketplace_catalog_activity_add(p_id uuid,p_country text,p_interest boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from marketplace_public_rows(p_country) where id=p_id) then raise exception 'Not public'; end if;
 insert into marketplace_catalog_activity(entry_id,country,views,interest) values(p_id,p_country,case when p_interest then 0 else 1 end,case when p_interest then 1 else 0 end) on conflict(entry_id,country,day) do update set views=marketplace_catalog_activity.views+excluded.views,interest=marketplace_catalog_activity.interest+excluded.interest;
end $$;
