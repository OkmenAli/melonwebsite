begin;
-- Phase 4 has no commercial launch. A later reviewed migration must unlock this.
alter table public.marketplace_settings add constraint marketplace_soft_launch_only check (launch_at is null);

create table public.marketplace_uploads (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  business_id uuid references public.marketplace_businesses(id),
  purpose text not null check (purpose in ('catalog','logo')),
  object_path text not null unique,
  bytes bigint not null check(bytes between 1 and 10485760),
  status text not null check(status in ('reserved','stored','retired','deleting')),
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now()
);
create index marketplace_upload_owner on public.marketplace_uploads(user_id);
alter table public.marketplace_uploads enable row level security;
revoke all on public.marketplace_uploads from public,anon,authenticated;
grant all on public.marketplace_uploads to service_role;

-- Existing files count against the quota but are never removed by this migration.
insert into public.marketplace_uploads(id,user_id,business_id,purpose,object_path,bytes,status)
select a.id,b.owner_id,b.id,'catalog',a.object_path,a.bytes,'stored'
from public.marketplace_catalog_assets a join public.marketplace_businesses b on b.id=a.business_id;
insert into public.marketplace_uploads(id,user_id,purpose,object_path,bytes,status)
select gen_random_uuid(),a.user_id,'logo',a.logo_path,
  greatest(1,least(10485760,coalesce((o.metadata->>'size')::bigint,4194304))),'stored'
from public.marketplace_applications a join storage.objects o on o.bucket_id='pending-uploads' and o.name=a.logo_path
where a.logo_path is not null on conflict(object_path) do nothing;

create function public.marketplace_upload_reserve(p_user uuid,p_id uuid,p_purpose text,p_bytes integer)
returns text language plpgsql security definer set search_path='' as $$
declare b uuid; total bigint; files integer; path text; cap bigint; maxfiles integer;
begin
  perform 1 from auth.users where id=p_user and email_confirmed_at is not null for update;
  if not found then raise exception 'Verified account required'; end if;
  select id into b from public.marketplace_businesses where owner_id=p_user and status='approved';
  if p_purpose='catalog' and b is null then raise exception 'Approved business required'; end if;
  if p_purpose='logo' and not exists(select 1 from public.marketplace_applications where user_id=p_user and status in ('draft','additional_information_required')) then raise exception 'Editable application required'; end if;
  if p_purpose not in ('catalog','logo') or p_bytes not between 1 and 4194304 then raise exception 'Invalid upload'; end if;
  cap:=case when b is null then 20971520 else 104857600 end;
  maxfiles:=case when b is null then 10 else 200 end;
  select coalesce(sum(bytes),0),count(*) into total,files from public.marketplace_uploads where user_id=p_user;
  if total+p_bytes>cap or files>=maxfiles then raise exception 'Storage quota reached' using errcode='P0002'; end if;
  path:=case when p_purpose='catalog' then 'catalog/'||b::text else 'seller-logos/'||p_user::text end||'/'||p_id::text||'.png';
  insert into public.marketplace_uploads(id,user_id,business_id,purpose,object_path,bytes,status) values(p_id,p_user,b,p_purpose,path,p_bytes,'reserved');
  return path;
end $$;

create function public.marketplace_upload_finalize(p_user uuid,p_id uuid,p_version integer default null)
returns integer language plpgsql security definer set search_path='' as $$
declare u public.marketplace_uploads; old_path text; v integer;
begin
  select * into u from public.marketplace_uploads where id=p_id and user_id=p_user for update;
  if not found or u.status<>'reserved' or u.created_at<now()-interval '10 minutes' then raise exception 'Upload reservation expired'; end if;
  if u.purpose='catalog' then
    perform 1 from public.marketplace_businesses where id=u.business_id and owner_id=p_user and status='approved' for share;
    if not found then raise exception 'Approved business required'; end if;
    insert into public.marketplace_catalog_assets(id,business_id,object_path,bytes,mime) values(u.id,u.business_id,u.object_path,u.bytes,'image/png');
    v:=0;
  else
    select logo_path into old_path from public.marketplace_applications where user_id=p_user and version=p_version and status in ('draft','additional_information_required') for update;
    if not found then raise exception 'Application changed' using errcode='40001'; end if;
    update public.marketplace_applications set logo_path=u.object_path,version=version+1,updated_at=now() where user_id=p_user returning version into v;
    update public.marketplace_uploads set status='retired',changed_at=now() where object_path=old_path and purpose='logo' and user_id=p_user and status='stored';
  end if;
  update public.marketplace_uploads set status='stored',changed_at=now() where id=p_id;
  return v;
end $$;

create function public.marketplace_upload_cleanup_claim(p_user uuid,p_id uuid default null)
returns table(id uuid,object_path text) language plpgsql security definer set search_path='' as $$
begin
  return query with candidates as (
    select u.id from public.marketplace_uploads u where u.user_id=p_user
    and ((p_id is not null and u.id=p_id and u.status='reserved') or
      (p_id is null and (u.status='retired' or (u.status='reserved' and u.created_at<now()-interval '1 hour') or (u.status='deleting' and u.changed_at<now()-interval '10 minutes'))))
    and not exists(select 1 from public.marketplace_catalog_assets a where a.object_path=u.object_path)
    and not exists(select 1 from public.marketplace_applications a where a.logo_path=u.object_path)
    order by u.created_at for update of u skip locked limit 5
  ) update public.marketplace_uploads u set status='deleting',changed_at=now() from candidates c where u.id=c.id returning u.id,u.object_path;
end $$;
create function public.marketplace_upload_cleanup_finish(p_user uuid,p_id uuid)
returns void language sql security invoker set search_path='' as $$
  delete from public.marketplace_uploads u where u.user_id=p_user and u.id=p_id and u.status='deleting'
    and not exists(select 1 from public.marketplace_catalog_assets a where a.object_path=u.object_path)
    and not exists(select 1 from public.marketplace_applications a where a.logo_path=u.object_path);
$$;
revoke all on function public.marketplace_upload_reserve(uuid,uuid,text,integer),public.marketplace_upload_finalize(uuid,uuid,integer),public.marketplace_upload_cleanup_claim(uuid,uuid),public.marketplace_upload_cleanup_finish(uuid,uuid) from public,anon,authenticated;
grant execute on function public.marketplace_upload_reserve(uuid,uuid,text,integer),public.marketplace_upload_finalize(uuid,uuid,integer),public.marketplace_upload_cleanup_claim(uuid,uuid),public.marketplace_upload_cleanup_finish(uuid,uuid) to service_role;

-- Only the server can read encrypted MFA state or perform a compare-and-swap.
create table public.marketplace_admin_security (
  id text primary key check(id='admin'),
  payload jsonb not null,
  version uuid not null default gen_random_uuid()
);
alter table public.marketplace_admin_security enable row level security;
revoke all on public.marketplace_admin_security from public,anon,authenticated;
grant select,insert,update on public.marketplace_admin_security to service_role;
commit;
