-- Phase 2. Local preparation only; apply after a separate hosted migration approval.
alter table public.marketplace_businesses add column if not exists approved_countries text[] not null default '{}';
update public.marketplace_businesses b set approved_countries = coalesce((select array_agg(x) from public.marketplace_applications a, jsonb_array_elements_text(a.details->'shipsTo') x where a.id=b.id and x in ('CA','US')),array[b.country]) where cardinality(b.approved_countries)=0;
create or replace function public.marketplace_seed_countries() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin if cardinality(new.approved_countries)=0 then select coalesce(array_agg(x),array[new.country]) into new.approved_countries from marketplace_applications a,jsonb_array_elements_text(a.details->'shipsTo') x where a.id=new.id and x in ('CA','US'); end if; return new; end $$;
create trigger marketplace_business_countries before insert on public.marketplace_businesses for each row execute function public.marketplace_seed_countries();

create table public.marketplace_categories (
 id text primary key, name text not null check(length(name) between 1 and 100), parent_id text references public.marketplace_categories(id), food boolean not null default false, active boolean not null default true, sort_order integer not null default 0, check(id<>parent_id)
);
insert into public.marketplace_categories(id,name,food,sort_order) values
 ('category-1','Food & Beverages',true,0),('category-2','Health & Wellness',false,1),('category-3','Vitamins & Supplements',false,2),('category-4','Personal Care',false,3),('category-5','Farm & Fresh Products',true,4),('category-6','Pantry Essentials',true,5);

-- The draft and published snapshots are intentionally independent. Private profile
-- records are never returned by the public lookup or public image authorization.
create table public.marketplace_catalog (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.marketplace_businesses(id), kind text not null check(kind in ('profile','storefront','product')),
 slug text not null unique check(slug ~ '^[a-z0-9][a-z0-9-]{0,200}$'), draft jsonb not null check(octet_length(draft::text)<=50000), published jsonb check(octet_length(published::text)<=50000),
 status text not null default 'draft' check(status in ('draft','pending_review','additional_information_required','approved','rejected','published','archived','suspended')),
 visible boolean not null default false, version integer not null default 1 check(version>0), note text not null default '' check(length(note)<=2000), featured boolean not null default false, updated_at timestamptz not null default now(),
 check(not visible or (published is not null and kind <> 'profile' and status not in ('archived','suspended')))
);
create unique index marketplace_single_profile_storefront on public.marketplace_catalog(business_id,kind) where kind in ('profile','storefront');
create index marketplace_catalog_owner on public.marketplace_catalog(business_id,updated_at desc);
create table public.marketplace_catalog_assets (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.marketplace_businesses(id), object_path text not null unique, bytes integer not null check(bytes between 1 and 4194304), mime text not null check(mime='image/png'), created_at timestamptz not null default now()
);
create table public.marketplace_catalog_events (
 id bigint generated always as identity primary key, business_id uuid references public.marketplace_businesses(id), entry_id uuid references public.marketplace_catalog(id), entry_version integer, actor text not null, action text not null, note text not null default '', created_at timestamptz not null default now()
);
create table public.marketplace_catalog_activity (
 entry_id uuid not null references public.marketplace_catalog(id), country text not null check(country in ('CA','US')), day date not null default current_date, views bigint not null default 0 check(views>=0), interest bigint not null default 0 check(interest>=0), primary key(entry_id,country,day)
);
do $$ declare t text; begin foreach t in array array['marketplace_categories','marketplace_catalog','marketplace_catalog_assets','marketplace_catalog_events','marketplace_catalog_activity'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop; end $$;
grant usage,select on sequence public.marketplace_catalog_events_id_seq to service_role;
grant select on public.marketplace_catalog,public.marketplace_catalog_assets to authenticated;
create policy own_catalog_read on public.marketplace_catalog for select to authenticated using(exists(select 1 from public.marketplace_businesses b where b.id=business_id and b.owner_id=auth.uid()));
create policy own_assets_read on public.marketplace_catalog_assets for select to authenticated using(exists(select 1 from public.marketplace_businesses b where b.id=business_id and b.owner_id=auth.uid()));

create function public.marketplace_catalog_save(p_user uuid,p_id uuid,p_kind text,p_version integer,p_payload jsonb,p_action text) returns public.marketplace_catalog language plpgsql security definer set search_path=public,pg_temp as $$
declare b marketplace_businesses; e marketplace_catalog; aid text; begin
 select * into b from marketplace_businesses where owner_id=p_user and status='approved' for update;
 if b.id is null then raise exception 'Approved business required' using errcode='42501'; end if;
 if p_kind not in ('product','storefront','profile') or p_action not in ('save','submit','archive','duplicate') then raise exception 'Invalid operation'; end if;
 if p_id is not null then
 select * into e from marketplace_catalog where id=p_id and business_id=b.id and kind=p_kind for update;
 if e.id is null then raise exception 'Not found' using errcode='42501'; end if;
 if e.version<>p_version then raise exception 'Version conflict' using errcode='40001'; end if;
 if e.status='suspended' then raise exception 'Suspended by administrator' using errcode='42501'; end if;
 end if;
 if p_action='archive' then update marketplace_catalog set visible=false,status='archived',version=version+1,updated_at=now() where id=e.id returning * into e; return e; end if;
 if p_action='duplicate' and p_kind<>'product' then raise exception 'Only products may be duplicated'; end if;
 if p_kind='product' and exists(select 1 from jsonb_array_elements(p_payload->'markets') m where not (m->>'country'=any(b.approved_countries)) or m->>'currency'<>case m->>'country' when 'CA' then 'CAD' when 'US' then 'USD' else '' end or (m->>'price_minor')::numeric<0 or (m->>'price_minor')::numeric<>trunc((m->>'price_minor')::numeric) or (m->>'inventory')::numeric<0 or (m->>'inventory')::numeric<>trunc((m->>'inventory')::numeric)) then raise exception 'Invalid market'; end if;
 for aid in select value from jsonb_array_elements_text(case when p_kind='product' then coalesce(p_payload->'images','[]'::jsonb) else jsonb_build_array(p_payload->>'logo',case when p_kind='storefront' then p_payload->>'banner' end) end) where value is not null loop
 if not exists(select 1 from marketplace_catalog_assets where id::text=aid and business_id=b.id) then raise exception 'Image ownership violation' using errcode='42501'; end if; end loop;
 if p_kind='storefront' and exists(select 1 from jsonb_array_elements_text(coalesce(p_payload->'products','[]'::jsonb)||coalesce(p_payload->'featured','[]'::jsonb)) x where not exists(select 1 from marketplace_catalog c where c.id::text=x and c.business_id=b.id and c.kind='product')) then raise exception 'Product ownership violation' using errcode='42501'; end if;
 if p_id is null or p_action='duplicate' then
 insert into marketplace_catalog(business_id,kind,slug,draft) values(b.id,p_kind,p_kind||'-'||gen_random_uuid()::text,p_payload) returning * into e;
 else update marketplace_catalog set draft=p_payload where id=e.id; end if;
 update marketplace_catalog set draft=p_payload,status=case when p_action='submit' then 'pending_review' else 'draft' end,version=version+1,updated_at=now() where id=e.id returning * into e;
 insert into marketplace_catalog_events(business_id,entry_id,entry_version,actor,action) values(b.id,e.id,e.version,p_user::text,p_action);
 return e; end $$;

create function public.marketplace_catalog_review(p_id uuid,p_version integer,p_decision text,p_note text,p_featured boolean,p_actor text) returns public.marketplace_catalog language plpgsql security definer set search_path=public,pg_temp as $$
declare e marketplace_catalog; begin
 select * into e from marketplace_catalog where id=p_id for update;
 if e.id is null or e.version<>p_version then raise exception 'Version conflict' using errcode='40001'; end if;
 if p_decision not in ('approve','publish','reject','corrections','suspend','unpublish') then raise exception 'Invalid decision'; end if;
 if p_decision in ('reject','corrections','suspend') and length(trim(p_note))=0 then raise exception 'Reason required'; end if;
 if p_decision in ('approve','publish') and (e.status not in ('pending_review','approved') or not exists(select 1 from marketplace_businesses where id=e.business_id and status='approved')) then raise exception 'Review submitted changes first'; end if;
 if e.kind='profile' and p_decision='publish' then raise exception 'Profiles are private'; end if;
 update marketplace_catalog set
 published=case when p_decision in ('approve','publish') then draft else published end,
 visible=case when p_decision='publish' then true when p_decision in ('suspend','unpublish') then false else visible end,
 status=case p_decision when 'approve' then 'approved' when 'publish' then 'published' when 'reject' then 'rejected' when 'corrections' then 'additional_information_required' when 'suspend' then 'suspended' else 'approved' end,
 note=p_note,featured=p_featured,version=version+1,updated_at=now() where id=p_id returning * into e;
 if e.kind='profile' and p_decision='approve' then update marketplace_businesses set approved_countries=ARRAY(select jsonb_array_elements_text(e.draft->'shipsTo')) where id=e.business_id; end if;
 insert into marketplace_catalog_events(business_id,entry_id,entry_version,actor,action,note) values(e.business_id,e.id,e.version,p_actor,p_decision,p_note);
 return e; end $$;

create function public.marketplace_catalog_activity_add(p_id uuid,p_country text,p_interest boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_country not in ('CA','US') or not exists(select 1 from marketplace_catalog e join marketplace_businesses b on b.id=e.business_id where e.id=p_id and e.kind<>'profile' and e.visible and b.status='approved' and p_country=any(b.approved_countries) and (e.kind='storefront' or exists(select 1 from jsonb_array_elements(e.published->'markets') m where m->>'country'=p_country and (m->>'available')::boolean))) then raise exception 'Not public'; end if;
 insert into marketplace_catalog_activity(entry_id,country,views,interest) values(p_id,p_country,case when p_interest then 0 else 1 end,case when p_interest then 1 else 0 end) on conflict(entry_id,country,day) do update set views=marketplace_catalog_activity.views+excluded.views,interest=marketplace_catalog_activity.interest+excluded.interest;
end $$;
create function public.marketplace_membership_extend(p_id uuid,p_until timestamptz,p_note text,p_actor text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare m marketplace_memberships; begin select * into m from marketplace_memberships where business_id=p_id for update;
 if m.business_id is null or length(trim(p_note))=0 or m.free_starts_at is null or p_until<=greatest(m.free_expires_at,m.extension_until,now()) then raise exception 'An extension must increase an established free period'; end if;
 update marketplace_memberships set extension_until=p_until,extension_reason=p_note where business_id=p_id;
 insert into marketplace_catalog_events(business_id,actor,action,note) values(p_id,p_actor,'membership_extension',p_note); end $$;
revoke all on function public.marketplace_catalog_save(uuid,uuid,text,integer,jsonb,text),public.marketplace_catalog_review(uuid,integer,text,text,boolean,text),public.marketplace_catalog_activity_add(uuid,text,boolean),public.marketplace_membership_extend(uuid,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.marketplace_catalog_save(uuid,uuid,text,integer,jsonb,text),public.marketplace_catalog_review(uuid,integer,text,text,boolean,text),public.marketplace_catalog_activity_add(uuid,text,boolean),public.marketplace_membership_extend(uuid,timestamptz,text,text) to service_role;
-- Reserved bucket policies from migration 002 remain unchanged: browser uploads and
-- direct access are denied. Sanitized assets use private pending-uploads only.
create function public.marketplace_category_save(p_value jsonb,p_actor text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(701204);
 if p_value->>'parent_id' is not null and (p_value->>'parent_id'=p_value->>'id' or not exists(select 1 from marketplace_categories where id=p_value->>'parent_id' and parent_id is null) or exists(select 1 from marketplace_categories where parent_id=p_value->>'id')) then raise exception 'Invalid category parent'; end if;
 insert into marketplace_categories(id,name,parent_id,food,active,sort_order) values(p_value->>'id',p_value->>'name',p_value->>'parent_id',(p_value->>'food')::boolean,(p_value->>'active')::boolean,(p_value->>'sort_order')::integer) on conflict(id) do update set name=excluded.name,parent_id=excluded.parent_id,food=excluded.food,active=excluded.active,sort_order=excluded.sort_order;
 insert into marketplace_catalog_events(actor,action,note) values(p_actor,'category_update',p_value->>'id');
end $$;
revoke all on function public.marketplace_category_save(jsonb,text) from public,anon,authenticated;
grant execute on function public.marketplace_category_save(jsonb,text) to service_role;
