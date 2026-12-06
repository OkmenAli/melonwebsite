begin;
-- Hosted service_role cannot read auth.users directly. Elevate only this
-- service-only function, whose empty search_path and qualified references prevent
-- object shadowing. No Auth table grants are added for API roles.
alter function public.marketplace_save_application(uuid,text,jsonb,integer,boolean,text)
  security definer;
alter function public.marketplace_save_application(uuid,text,jsonb,integer,boolean,text)
  set search_path = '';
revoke all on function public.marketplace_save_application(uuid,text,jsonb,integer,boolean,text)
  from public,anon,authenticated;
grant execute on function public.marketplace_save_application(uuid,text,jsonb,integer,boolean,text)
  to service_role;
commit;
