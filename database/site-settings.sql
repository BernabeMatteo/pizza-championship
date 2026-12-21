-- Apply after event.sql. Installing these functions does not change event data.
begin;

create or replace function public.pizza_site() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.pizza_public() || jsonb_build_object('labels',coalesce((
    select jsonb_object_agg(k,v) from jsonb_each(
      case when jsonb_typeof(draft#>'{config,labels}')='object'
        then draft#>'{config,labels}' else '{}'::jsonb end
    ) as labels(k,v) where jsonb_typeof(v)='string'
  ),'{}'::jsonb)) from pizza_private.event where singleton
$$;

create or replace function public.pizza_admin_reset(expected bigint, confirmation text)
returns void language plpgsql security definer set search_path = '' as $$
declare e pizza_private.event%rowtype;
begin
  select * into strict e from pizza_private.event where singleton for update;
  perform pizza_private.require_owner(e);
  if confirmation is distinct from 'RESET' then raise exception 'Per ricominciare scrivi RESET.'; end if;
  if expected is distinct from e.revision then
    raise exception 'Il registro è cambiato. Controlla i dati aggiornati e conferma di nuovo.' using errcode='40001';
  end if;
  update pizza_private.event set phase=default,
    draft=jsonb_build_object(
      'purchases','[]'::jsonb,'guests','[]'::jsonb,'rounds','[]'::jsonb,
      'ballots','[]'::jsonb,'powers','[]'::jsonb,
      'config',case when jsonb_typeof(e.draft->'config')='object'
        then (e.draft->'config')-'aliases' else '{}'::jsonb end
    ),
    published=null, spada=null, revision=revision+1 where singleton;
end $$;

revoke all on function public.pizza_site(),public.pizza_admin_reset(bigint,text) from public, anon, authenticated;
grant execute on function public.pizza_site() to anon, authenticated;
grant execute on function public.pizza_admin_reset(bigint,text) to authenticated;
notify pgrst,'reload schema';
commit;
