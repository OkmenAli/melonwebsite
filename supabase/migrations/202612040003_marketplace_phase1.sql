begin;
create table public.marketplace_profiles (
  user_id uuid primary key references auth.users(id),
  full_name text not null check (length(full_name) between 1 and 160),
  created_at timestamptz not null default now()
);
create table public.marketplace_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id),
  status text not null default 'draft' check (status in ('draft','submitted','under_review','additional_information_required','approved','rejected','suspended')),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 16000),
  country text not null check (country in ('CA','US')),
  logo_path text,
  review_message text not null default '' check (length(review_message) <= 2000),
  version integer not null default 1,
  terms_version text,
  consent_at timestamptz,
  submitted_at timestamptz,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index marketplace_applications_review on public.marketplace_applications(status, country, created_at desc);
create table public.marketplace_settings (
  country text primary key check (country in ('CA','US')),
  currency text not null,
  monthly_minor integer check (monthly_minor between 0 and 1000000),
  annual_minor integer check (annual_minor between 0 and 10000000),
  pricing_approved boolean not null default false,
  commission_bps integer not null default 200 check (commission_bps between 0 and 10000),
  free_months integer not null default 3 check (free_months between 0 and 36),
  launch_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((country='CA' and currency='CAD') or (country='US' and currency='USD'))
);
insert into public.marketplace_settings(country,currency) values ('CA','CAD'),('US','USD');
create table public.marketplace_businesses (
  id uuid primary key references public.marketplace_applications(id),
  owner_id uuid not null unique references auth.users(id),
  country text not null references public.marketplace_settings(country),
  status text not null check (status in ('approved','suspended','rejected')),
  approved_at timestamptz not null,
  certifications_verified boolean not null default false
);
create table public.marketplace_memberships (
  business_id uuid primary key references public.marketplace_businesses(id),
  status text not null default 'prelaunch' check (status in ('prelaunch','free','expired','paid','suspended')),
  free_starts_at timestamptz,
  free_expires_at timestamptz,
  extension_until timestamptz,
  extension_reason text,
  subscription_reference text,
  auto_enroll boolean not null default false check (auto_enroll = false),
  check (free_expires_at is null or free_expires_at >= free_starts_at)
);
create table public.marketplace_admin_events (
  id bigint generated always as identity primary key,
  application_id uuid references public.marketplace_applications(id),
  actor text not null,
  action text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
-- Future commerce tables deliberately have no client grants or public policies.
create table public.marketplace_storefronts (
  business_id uuid primary key references public.marketplace_businesses(id),
  slug text unique, published boolean not null default false
);
create table public.marketplace_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.marketplace_businesses(id),
  status text not null default 'draft' check (status in ('draft','pending','approved','archived'))
);
create table public.marketplace_product_markets (
  product_id uuid not null references public.marketplace_products(id),
  country text not null references public.marketplace_settings(country),
  currency text not null,
  price_minor bigint check (price_minor >= 0), available boolean not null default false,
  primary key(product_id,country),
  check ((country='CA' and currency='CAD') or (country='US' and currency='USD'))
);
do $$ declare t text; begin
  foreach t in array array['marketplace_profiles','marketplace_applications','marketplace_settings','marketplace_businesses','marketplace_memberships','marketplace_admin_events','marketplace_storefronts','marketplace_products','marketplace_product_markets'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
grant select on public.marketplace_profiles,public.marketplace_applications,public.marketplace_businesses,public.marketplace_memberships to authenticated;
create policy own_profile on public.marketplace_profiles for select to authenticated using(user_id=(select auth.uid()));
create policy own_application on public.marketplace_applications for select to authenticated using(user_id=(select auth.uid()));
create policy own_business on public.marketplace_businesses for select to authenticated using(owner_id=(select auth.uid()));
create policy own_membership on public.marketplace_memberships for select to authenticated using(exists(select 1 from public.marketplace_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));

-- All application writes enter through the validated website server; users cannot
-- grant themselves approval or mutate an application while it is being reviewed.
create function public.marketplace_save_application(p_user uuid,p_name text,p_details jsonb,p_version integer,p_submit boolean,p_terms text)
returns public.marketplace_applications language plpgsql security invoker set search_path='' as $$
declare a public.marketplace_applications; k text;
begin
  if not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then raise exception 'Verified account required'; end if;
  if length(p_name) not between 1 and 160 or p_details->>'country' not in ('CA','US') then raise exception 'Invalid application'; end if;
  insert into public.marketplace_profiles(user_id,full_name) values(p_user,p_name) on conflict(user_id) do nothing;
  insert into public.marketplace_applications(user_id,country) values(p_user,p_details->>'country') on conflict(user_id) do nothing;
  select * into a from public.marketplace_applications where user_id=p_user for update;
  if a.version<>p_version or a.status not in ('draft','additional_information_required') then raise exception 'Application changed; reload before saving' using errcode='40001'; end if;
  if exists(select 1 from public.marketplace_businesses where id=a.id and country<>p_details->>'country') then raise exception 'Approved business country requires administrative review'; end if;
  if p_submit then
    foreach k in array array['businessName','businessType','representativeName','position','email','phone','address','city','region','postalCode','description'] loop
      if coalesce(length(trim(p_details->>k)),0)=0 then raise exception 'Missing required field'; end if;
    end loop;
    if p_terms is distinct from 'phase1-2026-12-04' or jsonb_array_length(p_details->'shipsTo') < 1 then raise exception 'Terms and shipping required'; end if;
  end if;
  update public.marketplace_applications set details=p_details,country=p_details->>'country',
    status=case when p_submit then 'submitted' else status end,
    terms_version=case when p_submit then p_terms else terms_version end,
    consent_at=case when p_submit then now() else consent_at end,
    submitted_at=case when p_submit then now() else submitted_at end,
    version=version+1,updated_at=now() where id=a.id returning * into a;
  return a;
end $$;

create function public.marketplace_review_application(p_id uuid,p_version integer,p_status text,p_note text,p_actor text)
returns void language plpgsql security invoker set search_path='' as $$
declare a public.marketplace_applications; s public.marketplace_settings; start_at timestamptz;
begin
  select * into a from public.marketplace_applications where id=p_id for update;
  if not found or a.version<>p_version then raise exception 'Application changed' using errcode='40001'; end if;
  if not ((a.status in ('submitted','under_review') and p_status in ('under_review','additional_information_required','approved','rejected'))
    or (a.status='additional_information_required' and p_status in ('under_review','rejected'))
    or (a.status='approved' and p_status='suspended') or (a.status='suspended' and p_status in ('approved','rejected'))
    or (a.status='rejected' and p_status='additional_information_required')) then raise exception 'Invalid transition'; end if;
  if p_status in ('additional_information_required','rejected','suspended') and length(trim(p_note))=0 then raise exception 'Reason required'; end if;
  update public.marketplace_applications set status=p_status,review_message=p_note,version=version+1,updated_at=now(),approved_at=case when p_status='approved' then coalesce(approved_at,now()) else approved_at end where id=p_id;
  if p_status='approved' then
    insert into public.marketplace_businesses(id,owner_id,country,status,approved_at) values(a.id,a.user_id,a.country,'approved',coalesce(a.approved_at,now()))
    on conflict(id) do update set status='approved';
    select * into s from public.marketplace_settings where country=a.country;
    start_at:=case when s.launch_at is null then null else greatest(s.launch_at,coalesce(a.approved_at,now())) end;
    insert into public.marketplace_memberships(business_id,status,free_starts_at,free_expires_at)
    values(a.id,case when start_at is null or start_at>now() then 'prelaunch' else 'free' end,start_at,start_at+make_interval(months=>s.free_months))
    on conflict(business_id) do nothing;
  elsif p_status in ('suspended','rejected') then
    update public.marketplace_businesses set status=p_status where id=a.id;
  end if;
  insert into public.marketplace_admin_events(application_id,actor,action,note) values(p_id,p_actor,p_status,p_note);
end $$;
revoke all on function public.marketplace_save_application(uuid,text,jsonb,integer,boolean,text) from public,anon,authenticated;
revoke all on function public.marketplace_review_application(uuid,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.marketplace_save_application(uuid,text,jsonb,integer,boolean,text) to service_role;
grant execute on function public.marketplace_review_application(uuid,integer,text,text,text) to service_role;
create function public.marketplace_update_settings(p_country text,p_monthly integer,p_annual integer,p_commission integer,p_months integer,p_launch timestamptz,p_actor text)
returns void language plpgsql security invoker set search_path='' as $$
declare s public.marketplace_settings;
begin
  select * into s from public.marketplace_settings where country=p_country for update;
  if not found then raise exception 'Invalid country'; end if;
  -- Once announced, changing launch would silently alter promised membership dates.
  if s.launch_at is not null and s.launch_at is distinct from p_launch then raise exception 'Launch date already established'; end if;
  update public.marketplace_settings set monthly_minor=p_monthly,annual_minor=p_annual,pricing_approved=false,
    commission_bps=p_commission,free_months=p_months,launch_at=p_launch,updated_at=now() where country=p_country;
  if s.launch_at is null and p_launch is not null then
    update public.marketplace_memberships m set
      free_starts_at=greatest(p_launch,b.approved_at),
      free_expires_at=greatest(p_launch,b.approved_at)+make_interval(months=>p_months),
      status=case when greatest(p_launch,b.approved_at)>now() then 'prelaunch' else 'free' end
    from public.marketplace_businesses b where b.id=m.business_id and b.country=p_country and m.free_starts_at is null;
  end if;
  insert into public.marketplace_admin_events(actor,action,note) values(p_actor,'settings',p_country);
end $$;
revoke all on function public.marketplace_update_settings(text,integer,integer,integer,integer,timestamptz,text) from public,anon,authenticated;
grant execute on function public.marketplace_update_settings(text,integer,integer,integer,integer,timestamptz,text) to service_role;
-- Existing restrictive bucket policy remains intact. Logos enter pending-uploads
-- through an authorized, size/type-checked server route, never a public bucket.
commit;
