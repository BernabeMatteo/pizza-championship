-- Install once in a dedicated Supabase project as its database administrator.
begin;
create schema pizza_private;
revoke all on schema pizza_private from public, anon, authenticated;

create table pizza_private.event (
  singleton boolean primary key default true check (singleton),
  owner_id uuid references auth.users(id),
  revision bigint not null default 0,
  phase text not null default 'acquisti' check (phase in ('acquisti','assaggi','finale')),
  draft jsonb not null default '{"purchases":[],"guests":[],"rounds":[],"ballots":[],"powers":[]}',
  published jsonb,
  spada jsonb
);
insert into pizza_private.event (singleton) values (true);
alter table pizza_private.event enable row level security;
revoke all on pizza_private.event from public, anon, authenticated;

create function pizza_private.label(v text, n int) returns text
language plpgsql immutable set search_path = '' as $$
declare normalized text := btrim(regexp_replace(v, '[[:space:]]+', ' ', 'g'));
begin
  if normalized is null or length(normalized) not between 1 and n then
    raise exception 'Un campo obbligatorio è vuoto o troppo lungo.';
  end if;
  return normalized;
end $$;

create function public.pizza_public() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('phase', phase,
    'names',jsonb_build_object('vizier',draft#>>'{config,names,vizier}','title',draft#>>'{config,names,title}',
      'bonus',draft#>>'{config,names,bonus}','malus',draft#>>'{config,names,malus}',
      'spendingAward',draft#>>'{config,names,spendingAward}'),
    'products', case when phase = 'acquisti' then (
      select coalesce(jsonb_agg(jsonb_build_object('brand',p->>'brand','product',p->>'product') order by lower(p->>'brand'),lower(p->>'product')),'[]')
      from jsonb_array_elements(draft->'purchases') p
    ) else '[]'::jsonb end,
    'results',case when phase in ('assaggi','finale') then published end,
    'spada', case when phase = 'finale' and spada is not null then spada || jsonb_build_object('winner',
      coalesce((select a->>'name' from jsonb_array_elements(draft#>'{config,aliases}') a
       where a->>'id'=lower(normalize(spada->>'winner')) limit 1),spada->>'winner')) end)
  from pizza_private.event where singleton
$$;

create function public.pizza_submit(buyer text, brand text, product text, store text, price integer)
returns void language plpgsql security definer set search_path = '' as $$
declare e pizza_private.event%rowtype;
begin
  buyer := pizza_private.label(buyer,80);
  brand := pizza_private.label(brand,100);
  product := pizza_private.label(product,160);
  store := pizza_private.label(store,140);
  if price is null or price not between 0 and 99999999 then raise exception 'Prezzo non valido.'; end if;
  select * into strict e from pizza_private.event where singleton for update;
  if e.phase <> 'acquisti' then raise exception 'Il registro acquisti è chiuso.'; end if;
  select coalesce((select n from (
      select jsonb_array_elements_text(e.draft->'guests') n union all
      select p->>'buyer' from jsonb_array_elements(e.draft->'purchases') p
    ) names where lower(normalize(n)) = lower(normalize(buyer)) or exists (
      select from jsonb_array_elements(e.draft#>'{config,aliases}') a where a->>'id'=lower(normalize(n))
      and lower(normalize(a->>'name'))=lower(normalize(buyer))) limit 1), buyer) into buyer;
  if exists (select from jsonb_array_elements(e.draft->'purchases') p
    where lower(p->>'brand')=lower(brand) and lower(p->>'product')=lower(product)) then
    raise exception 'Questa marca e questo prodotto sono già nel registro.';
  end if;
  update pizza_private.event set revision=revision+1, draft=jsonb_set(draft,'{purchases}',(draft->'purchases') ||
    jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'buyer',buyer,'brand',brand,'product',product,'store',store,'price',price)))
    where singleton;
end $$;

create function pizza_private.require_owner(e pizza_private.event) returns void language plpgsql stable set search_path = '' as $$
begin
  if e.owner_id is null or auth.uid() is distinct from e.owner_id then raise exception 'Area riservata al Gran Visir.' using errcode='42501'; end if;
end $$;

create function public.pizza_admin_read() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e pizza_private.event%rowtype;
begin
  select * into strict e from pizza_private.event where singleton;
  perform pizza_private.require_owner(e);
  return jsonb_build_object('revision',e.revision,'phase',e.phase,'draft',e.draft,'spada',e.spada);
end $$;

create function pizza_private.roster(d jsonb) returns table(name text) language sql immutable set search_path = '' as $$
  select min(n) from (
    select jsonb_array_elements_text(d->'guests') as n
    union all select p->>'buyer' from jsonb_array_elements(d->'purchases') p
  ) names where length(trim(n))>0 group by lower(normalize(n))
$$;

create function public.pizza_admin_save(expected bigint, next_phase text, changes jsonb, standings jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare e pizza_private.event%rowtype; field text;
begin
  select * into strict e from pizza_private.event where singleton for update;
  perform pizza_private.require_owner(e);
  if expected is distinct from e.revision then raise exception 'Registro aggiornato da un’altra sessione. Riprova sui dati aggiornati.' using errcode='40001'; end if;
  if next_phase is null or next_phase not in ('acquisti','assaggi','finale') or
     (e.phase='acquisti' and next_phase='finale') or (e.phase<>'acquisti' and next_phase='acquisti') then
    raise exception 'Passaggio di fase non consentito.';
  end if;
  foreach field in array array['purchases','guests','rounds','ballots','powers'] loop
    if jsonb_typeof(changes->field) is distinct from 'array' then raise exception 'Registro incompleto.'; end if;
  end loop;
  if next_phase in ('assaggi','finale') and (jsonb_typeof(standings->'pizzas') is distinct from 'array' or
     jsonb_typeof(standings->'estimators') is distinct from 'array' or jsonb_typeof(standings->'spending') is distinct from 'array') then
    raise exception 'Classifiche mancanti.';
  end if;
  if e.spada is not null and
    (select array_agg(name order by name) from pizza_private.roster(e.draft)) is distinct from
    (select array_agg(name order by name) from pizza_private.roster(changes)) then
    raise exception 'I partecipanti sono definitivi dopo il sorteggio.';
  end if;
  update pizza_private.event set phase=next_phase, revision=revision+1, draft=changes,
    published=case when next_phase in ('assaggi','finale') then standings end where singleton;
end $$;

create function public.pizza_draw(expected bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare e pizza_private.event%rowtype; result jsonb;
begin
  select * into strict e from pizza_private.event where singleton for update;
  perform pizza_private.require_owner(e);
  if e.spada is not null then return e.spada; end if;
  if e.revision is distinct from expected or e.phase <> 'finale' then raise exception 'Aggiorna i dati e pubblica il finale prima del sorteggio.'; end if;
  select jsonb_build_object('winner',name,'count',count(*) over(),'recordedAt',now()) into result
    from pizza_private.roster(e.draft) order by random() limit 1;
  if result is null then raise exception 'Nessun partecipante.'; end if;
  update pizza_private.event set spada=result, revision=revision+1 where singleton;
  return result;
end $$;

revoke all on all functions in schema pizza_private from public, anon, authenticated;
revoke all on function public.pizza_public(), public.pizza_submit(text,text,text,text,int),
 public.pizza_admin_read(),public.pizza_admin_save(bigint,text,jsonb,jsonb),public.pizza_draw(bigint) from public, anon, authenticated;
grant execute on function public.pizza_public(), public.pizza_submit(text,text,text,text,int) to anon, authenticated;
grant execute on function public.pizza_admin_read(),public.pizza_admin_save(bigint,text,jsonb,jsonb),public.pizza_draw(bigint) to authenticated;
commit;
