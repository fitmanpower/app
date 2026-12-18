-- Orígenes de leads en 3 niveles (Carlos, 18-dic):
--   captacion  = sistema de captación (instagram, webinar, vsl, quiz, meteorico, facebook, tiktok, youtube, podcast, email, referidos…)
--   subsistema = solo Instagram (dm_info, inbound_reel, inbound_stories, lm_reel, lm_stories, boton, wa_landing, bienvenida, revisar o uno propio)
--   subtipo (CTA, ya existía) y contenido_id (reel o story concreto).
-- Los calendarios llevan solo el primer nivel, y un tipo: leads, clientes, contratacion u otro (solo «leads» cuenta como captación).
alter table public.mkt_leads add column if not exists captacion text;
alter table public.mkt_leads add column if not exists subsistema text;
alter table public.mkt_leads add column if not exists contenido_id text;
alter table public.mkt_personas add column if not exists captacion text;
alter table public.mkt_personas add column if not exists subsistema text;
alter table public.mkt_agendas add column if not exists tipo text not null default 'leads';
create index if not exists mkt_leads_subsistema on public.mkt_leads (empresa_id, subsistema, primer_at);

-- Subsistema a partir de lo que ya guardaba el script (para las filas anteriores a los 3 niveles).
create or replace function public.mkt_subsistema_de(sistema text, fuente text, motivo text, canal text) returns text
language sql immutable as $$
  select case
    when canal = 'WA' then case when sistema ilike 'WA:landing%' or fuente = 'enlace' then 'wa_landing' else null end
    when sistema = 'BIENV' then 'bienvenida'
    when sistema = 'COMENT' then 'bienvenida'
    when sistema = 'BOTON' then 'boton'
    when sistema = 'DM' then case when fuente = 'dm' then 'dm_info' else 'revisar' end
    when sistema = 'INB' then case when fuente in ('stories', 'destacadas') then 'inbound_stories' else 'inbound_reel' end
    when sistema = 'LM' then case when fuente in ('stories', 'destacadas') then 'lm_stories' else 'lm_reel' end
    when sistema = 'RETO' then null
    else 'revisar' end
$$;

update public.mkt_leads set
  captacion = case when excluido = 'webinar/reto' or sistema = 'RETO' then 'webinar' else 'instagram' end,
  subsistema = public.mkt_subsistema_de(sistema, fuente, motivo, canal)
where captacion is null;

-- Calendarios (Carlos 18-dic): «Orgánico» → Instagram; «La última bala» → Meteórico;
-- Cómete la Diabetes es otro negocio que se configurará más adelante → tipo «otro», sin sistema.
update public.mkt_agendas set fuente = 'instagram' where fuente = 'organico';
update public.mkt_agendas set fuente = 'meteorico' where fuente = 'oferta';
update public.mkt_agendas set tipo = 'otro' where fuente = 'diabetes';

-- Origen de la persona: el sistema del calendario de Leads en el que reservó y, si no reservó, el de su conversación
-- más reciente (como el resto del resumen del CRM). El subsistema solo si el sistema es el de esa conversación.
create or replace function public.mkt_persona_origen_rehacer(pid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cal text; atr text; eid uuid; l record; cap text; sub text;
begin
  if pid is null then return; end if;
  select a.fuente, lower(coalesce(c.atribucion::text, '')), c.empresa_id into cal, atr, eid
    from mkt_citas c join mkt_agendas a on a.id = c.agenda_id
   where c.persona_id = pid and a.tipo = 'leads' and coalesce(a.fuente, '') <> '' order by c.created_at desc limit 1;
  select captacion, subsistema into l from mkt_leads
   where persona_id = pid and captacion is not null and (excluido is null or excluido = 'webinar/reto')
   order by coalesce(ultimo_at, primer_at) desc limit 1;
  cap := coalesce(cal, l.captacion);
  sub := case when cap = l.captacion then l.subsistema end;
  -- Subsistema propio de ese sistema (p. ej. un tipo de Meteórico) por el texto de su enlace (utm…).
  if sub is null and cal is not null and atr <> '' then
    select s->>'k' into sub
      from mkt_empresas e, jsonb_array_elements(coalesce(e.perfil_cfg->'origenes'->'subsPropios', '[]'::jsonb)) s
     where e.id = eid and s->>'sistema' = cal
       and exists (select 1 from jsonb_array_elements_text(coalesce(s->'utm', '[]'::jsonb)) u where length(u) >= 2 and atr like '%' || lower(u) || '%')
     limit 1;
  end if;
  update mkt_personas set captacion = cap, subsistema = sub
  where id = pid and (captacion, subsistema) is distinct from (cap, sub);
end $$;
revoke all on function public.mkt_persona_origen_rehacer(uuid) from public, anon, authenticated;

create or replace function public.mkt_leads_origen_persona() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform mkt_persona_origen_rehacer(new.persona_id);
  return null;
end $$;
drop trigger if exists mkt_leads_origen_persona on public.mkt_leads;
create trigger mkt_leads_origen_persona after insert or update of captacion, subsistema, persona_id on public.mkt_leads
  for each row execute function public.mkt_leads_origen_persona();

create or replace function public.mkt_citas_origen_persona() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform mkt_persona_origen_rehacer(new.persona_id);
  return null;
end $$;
drop trigger if exists mkt_citas_origen_persona on public.mkt_citas;
create trigger mkt_citas_origen_persona after insert or update of agenda_id, persona_id on public.mkt_citas
  for each row execute function public.mkt_citas_origen_persona();

-- Rellenar las personas que ya existen.
update public.mkt_personas p set captacion = x.captacion, subsistema = x.subsistema
from (
  select p2.id,
    coalesce(cal.fuente, l.captacion) captacion,
    case when coalesce(cal.fuente, l.captacion) = l.captacion then l.subsistema end subsistema
  from mkt_personas p2
  left join lateral (select a.fuente from mkt_citas c join mkt_agendas a on a.id = c.agenda_id
    where c.persona_id = p2.id and a.tipo = 'leads' and coalesce(a.fuente, '') <> '' order by c.created_at desc limit 1) cal on true
  left join lateral (select captacion, subsistema from mkt_leads
    where persona_id = p2.id and captacion is not null and (excluido is null or excluido = 'webinar/reto')
    order by coalesce(ultimo_at, primer_at) desc limit 1) l on true
) x where p.id = x.id and (p.captacion, p.subsistema) is distinct from (x.captacion, x.subsistema);

-- Cifras por sistema y subsistema de un periodo (pantalla de orígenes).
create or replace function public.mkt_origenes_resumen2(eid uuid, desde timestamptz)
returns table (captacion text, subsistema text, contactos bigint, conversaciones bigint, propuestas bigint, enlaces bigint, agendas bigint, ventas bigint)
language sql stable security invoker set search_path to 'public' as $$
  select l.captacion, l.subsistema, count(*), count(l.respuesta_at), count(l.propuesta_at), count(l.enlace_at),
    count(coalesce(l.agenda_at, l.agenda_aviso_at)), count(l.venta_at)
  from mkt_leads l
  where l.empresa_id = eid and (l.excluido is null or l.excluido = 'webinar/reto') and l.primer_at >= desde
  group by 1, 2;
$$;
grant execute on function public.mkt_origenes_resumen2(uuid, timestamptz) to authenticated;
