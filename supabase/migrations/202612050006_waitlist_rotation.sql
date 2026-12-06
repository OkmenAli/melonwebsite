begin;
-- Additive lookup; preserve all original IDs, payloads, consent and unique(role,email).
create function public.waitlist_find_registration(p_role text,p_email text)
returns jsonb language sql security invoker set search_path='' as $$
  select payload from public.marketplace_waitlist_registrations
  where role=p_role and email=p_email;
$$;
revoke all on function public.waitlist_find_registration(text,text) from public,anon,authenticated;
grant execute on function public.waitlist_find_registration(text,text) to service_role;
commit;
