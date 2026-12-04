-- Prepared only. Apply exclusively to the approved melon-marketplace project.
begin;
create table public.marketplace_waitlist_registrations (
  path text primary key check (path ~ '^marketplace-waitlist/v1/registrations/[a-f0-9]{64}\.json$'),
  payload jsonb not null,
  version uuid not null default gen_random_uuid(),
  id text generated always as (payload->>'id') stored not null unique,
  role text generated always as (payload->>'role') stored not null check (role in ('buyer','seller')),
  email text generated always as (payload->>'email') stored not null,
  country text generated always as (payload->>'country') stored not null check (country in ('US','Canada')),
  business_name text generated always as (payload->>'businessName') stored,
  category text generated always as (payload->>'category') stored,
  business_link text generated always as (payload->>'businessLink') stored,
  signup_at text generated always as (payload->>'signupAt') stored not null,
  consent_at text generated always as (payload->>'consentAt') stored not null,
  unsubscribed_at text generated always as (payload->>'unsubscribedAt') stored,
  check (path = 'marketplace-waitlist/v1/registrations/' || id || '.json'),
  check (email = lower(trim(email)) and length(email) between 3 and 254),
  check (payload ?& array['consentText','consentVersion','unsubscribedAt']),
  unique(role,email)
);
-- Lossless payload retains exact original consent text, timestamps and future fields.
create table public.marketplace_waitlist_state (
  path text primary key check (path ~ '^marketplace-waitlist/v1/(rate|challenges|sessions)/'),
  payload jsonb not null,
  version uuid not null default gen_random_uuid(),
  expires_at timestamptz not null
);
create index marketplace_waitlist_state_expiry on public.marketplace_waitlist_state(expires_at);
alter table public.marketplace_waitlist_registrations enable row level security;
alter table public.marketplace_waitlist_state enable row level security;
revoke all on public.marketplace_waitlist_registrations, public.marketplace_waitlist_state from public, anon, authenticated;
grant select,insert,update,delete on public.marketplace_waitlist_registrations, public.marketplace_waitlist_state to service_role;

create function public.waitlist_read(p_path text) returns jsonb language sql security invoker set search_path = '' as $$
  select jsonb_build_object('value',payload,'etag',version::text)
  from public.marketplace_waitlist_registrations where path=p_path
  union all
  select jsonb_build_object('value',payload,'etag',version::text)
  from public.marketplace_waitlist_state where path=p_path and expires_at>now();
$$;
create function public.waitlist_write(p_path text,p_value jsonb,p_etag text default null,p_ttl_days integer default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare changed integer;
begin
  if p_path like 'marketplace-waitlist/v1/registrations/%' then
    if p_ttl_days is not null then raise exception 'Registrations cannot expire'; end if;
    if p_etag is null then
      insert into public.marketplace_waitlist_registrations(path,payload) values(p_path,p_value);
    else
      update public.marketplace_waitlist_registrations set payload=p_value,version=gen_random_uuid()
        where path=p_path and version::text=p_etag;
      get diagnostics changed = row_count;
      if changed=0 then raise exception 'Concurrent update' using errcode='40001'; end if;
    end if;
  else
    if p_ttl_days is null or p_ttl_days not between 1 and 7 then raise exception 'Invalid expiry'; end if;
    delete from public.marketplace_waitlist_state where path=p_path and expires_at<=now();
    if p_etag is null then
      insert into public.marketplace_waitlist_state(path,payload,expires_at)
        values(p_path,p_value,now()+make_interval(days=>p_ttl_days));
    else
      update public.marketplace_waitlist_state set payload=p_value,version=gen_random_uuid(),expires_at=now()+make_interval(days=>p_ttl_days)
        where path=p_path and version::text=p_etag;
      get diagnostics changed = row_count;
      if changed=0 then raise exception 'Concurrent update' using errcode='40001'; end if;
    end if;
  end if;
end; $$;
create function public.waitlist_remove(p_path text) returns void language plpgsql security invoker set search_path = '' as $$
begin
  -- Runtime deletion is needed only for logout. No registration deletion API.
  if p_path not like 'marketplace-waitlist/v1/sessions/%' then raise exception 'Removal not allowed'; end if;
  delete from public.marketplace_waitlist_state where path=p_path;
end; $$;
create function public.waitlist_paths(p_prefix text,p_after text default '') returns setof text language sql security invoker set search_path = '' as $$
  select path from (
    select path from public.marketplace_waitlist_registrations
    union all select path from public.marketplace_waitlist_state where expires_at>now()
  ) p where starts_with(path,p_prefix) and path>p_after order by path limit 500;
$$;
revoke all on function public.waitlist_read(text), public.waitlist_write(text,jsonb,text,integer), public.waitlist_remove(text), public.waitlist_paths(text,text) from public,anon,authenticated;
grant execute on function public.waitlist_read(text), public.waitlist_write(text,jsonb,text,integer), public.waitlist_remove(text), public.waitlist_paths(text,text) to service_role;
commit;
