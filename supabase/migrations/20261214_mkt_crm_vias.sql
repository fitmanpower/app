-- CRM: todas las vías por las que una persona nos ha contactado, por cuál agenda cada llamada,
-- y nueva fase cuando cancela (o no asiste) y vuelve a entrar al embudo.
--  · mkt_crm_vias_de(pid): lista de vías (conversación nueva por zona del perfil, reel/CTA, respuesta a story, reserva en calendario,
--    anuncio de la hoja). Se calcula al momento; no se guarda.
--  · mkt_citas.via: la vía por la que agendó (la última antes de reservar, o el UTM/anuncio si vino con él). La pone un disparador.
--  · mkt_personas.agenda_via (texto de la última reserva), ciclo_at (cuándo volvió a entrar tras cancelar).

alter table public.mkt_citas add column if not exists via jsonb;
alter table public.mkt_personas add column if not exists agenda_via text;
alter table public.mkt_personas add column if not exists ciclo_at timestamptz;

create or replace function public.mkt_crm_vias_de(pid uuid)
returns table (at timestamptz, tipo text, detalle text, ref text)
language sql stable security definer set search_path = public as $$
  -- Conversación nueva de Instagram: la zona del perfil por la que escribió (DM info, botón, stories, reel, bienvenida…).
  select l.primer_at, coalesce(l.fuente, 'otros'), nullif(concat_ws(' · ', nullif(l.subtipo, ''), nullif(l.motivo, '')), ''), l.conv_id
  from mkt_leads l where l.persona_id = pid and l.excluido is null and l.primer_at is not null
  union all
  -- Cada vez que pide algo de un reel (comenta la palabra o la escribe por DM).
  select t.at, 'reel', t.cta, t.ig_media_id
  from mkt_leads l join mkt_peticiones_t t on t.empresa_id = l.empresa_id and t.conv_id = l.conv_id
  where l.persona_id = pid and l.excluido is null
  union all
  -- Respuestas a stories (una por día).
  select min(m.at), 'story', null, min(m.story)
  from mkt_mensajes m where m.persona_id = pid and not m.nos and m.story is not null
  group by date_trunc('day', m.at)
  union all
  -- Reservas en los calendarios de la app.
  select c.created_at, 'calendario', concat_ws(' · ', a.nombre, nullif(c.enlace, '')), c.id::text
  from mkt_citas c left join mkt_agendas a on a.id = c.agenda_id
  where c.persona_id = pid and c.estado <> 'reagendada'
  union all
  -- Histórico de la hoja de llamadas: el anuncio por el que vino.
  select coalesce(k.agenda_at, k.llamada_at), 'anuncio', concat_ws(' · ', nullif(k.atribucion->>'Anuncio', ''), nullif(k.atribucion->>'Campaña', '')), k.clave
  from mkt_crm_llamadas k where k.persona_id = pid and nullif(k.atribucion->>'Anuncio', '') is not null
$$;

-- Lo que ve la app: solo miembros de la empresa de esa persona.
create or replace function public.mkt_crm_vias(pid uuid)
returns table (at timestamptz, tipo text, detalle text, ref text)
language sql stable security definer set search_path = public as $$
  select v.* from mkt_crm_vias_de(pid) v
  where exists (select 1 from mkt_personas p where p.id = pid and mkt_es_miembro(p.empresa_id))
  order by v.at
$$;
revoke all on function public.mkt_crm_vias_de(uuid) from public, anon, authenticated;
revoke all on function public.mkt_crm_vias(uuid) from public, anon;
grant execute on function public.mkt_crm_vias(uuid) to authenticated;

-- Vía por la que agenda una cita: UTM / anuncio si la reserva lo trae; si no, la última vía antes de reservar.
create or replace function public.mkt_cita_via(pid uuid, antes timestamptz, atr jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when coalesce(atr->>'utm_source', atr->>'utm_campaign', atr->>'fbclid', atr->>'ad_id', atr->>'anuncio') is not null then
      jsonb_build_object('tipo', 'anuncio', 'detalle', nullif(concat_ws(' · ', atr->>'utm_source', atr->>'utm_campaign', atr->>'utm_content', atr->>'anuncio'), ''), 'at', antes)
    else (select jsonb_build_object('tipo', v.tipo, 'detalle', v.detalle, 'ref', v.ref, 'at', v.at)
          from mkt_crm_vias_de(pid) v where v.tipo <> 'calendario' and v.at <= antes order by v.at desc limit 1)
  end
$$;
revoke all on function public.mkt_cita_via(uuid, timestamptz, jsonb) from public, anon, authenticated;

-- Al reservar: su persona (ya lo hace mkt_citas_persona), y aquí la vía.
create or replace function public.mkt_citas_via() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.via is null and new.persona_id is not null then
    new.via := mkt_cita_via(new.persona_id, coalesce(new.created_at, now()), new.atribucion);
  end if;
  return new;
end $$;
drop trigger if exists mkt_citas_via on public.mkt_citas;
-- «zz» para que corra después de mkt_citas_persona (los disparadores van por orden alfabético).
drop trigger if exists zz_mkt_citas_via on public.mkt_citas;
create trigger zz_mkt_citas_via before insert on public.mkt_citas for each row execute function public.mkt_citas_via();

-- Citas que ya había.
update public.mkt_citas c set via = public.mkt_cita_via(c.persona_id, c.created_at, c.atribucion)
where c.via is null and c.persona_id is not null;

-- Resumen de la persona: igual que antes, más agenda_via y la nueva fase si cancela y vuelve a entrar.
create or replace function public.mkt_crm_resumen(eid uuid, pid uuid)
returns void language sql security definer set search_path = public as $function$
  with lead as (
    select distinct on (persona_id) persona_id, fuente, sistema, subtipo, primer_at, respuesta_at, propuesta_at, enlace_at,
      coalesce(agenda_at, agenda_aviso_at) agenda_at, venta_at, importe, ultimo_at
    from mkt_leads where empresa_id = eid and persona_id is not null and (pid is null or persona_id = pid)
    order by persona_id, coalesce(ultimo_at, primer_at) desc
  ), lead_ini as (
    select persona_id, min(primer_at) primer_at, max(coalesce(ultimo_at, primer_at)) ultimo_at
    from mkt_leads where empresa_id = eid and persona_id is not null and (pid is null or persona_id = pid) group by 1
  ), llam as (
    select distinct on (persona_id) * from (
      select persona_id, llamada_at, agenda_at, estado, closer, setter, coach, sistema,
        lower(coalesce(cerrada, '')) in ('si', 'sí', 'depósito', 'deposito') or (coalesce(cerrada, '') = '' and contratado > 0) cerrada,
        coalesce(pago_at::timestamptz, case when contratado > 0 then llamada_at end) venta_at, contratado importe,
        atribucion->>'Anuncio' anuncio, coalesce(nullif(atribucion->>'Ángulo anuncio', ''), nullif(atribucion->>'Ángulo', '')) angulo,
        atribucion->>'Campaña' campana, atribucion->>'Canal' canal,
        llamada_at cambio_at, nullif(atribucion->>'Anuncio', '') via_txt
      from mkt_crm_llamadas where empresa_id = eid and persona_id is not null and (pid is null or persona_id = pid)
      union all
      select c.persona_id, c.inicio, c.created_at,
        case c.estado when 'agendada' then 'Pendiente' when 'pendiente_setteo' then 'Pendiente' when 'confirmada' then 'Pendiente'
          when 'contactada' then 'Pendiente' when 'realizada' then 'Realizada' when 'cerrada' then 'Realizada'
          when 'no_cerrada' then 'Realizada' when 'cancelada' then 'Cancelada' when 'no_asiste' then 'No asiste'
          when 'pendiente_reagenda' then 'Pendiente de reagendar' else c.estado end,
        e.nombre, c.setter, null, a.nombre, c.estado = 'cerrada', null, null,
        c.atribucion->>'anuncio', c.atribucion->>'angulo', c.atribucion->>'campana', a.nombre,
        greatest(c.updated_at, c.inicio), nullif(concat_ws(': ', c.via->>'tipo', c.via->>'detalle'), '')
      from mkt_citas c left join mkt_equipo e on e.id = c.equipo_id left join mkt_agendas a on a.id = c.agenda_id
      where c.empresa_id = eid and c.persona_id is not null and c.estado <> 'reagendada' and (pid is null or c.persona_id = pid)
    ) x order by persona_id, llamada_at desc nulls last
  ), venta as (
    select distinct on (persona_id) persona_id, coalesce(pago_at::timestamptz, llamada_at) venta_at, contratado importe, coach
    from mkt_crm_llamadas where empresa_id = eid and persona_id is not null and (pid is null or persona_id = pid)
      and (lower(coalesce(cerrada, '')) in ('si', 'sí', 'depósito', 'deposito') or (coalesce(cerrada, '') = '' and contratado > 0))
    order by persona_id, llamada_at desc nulls last
  ), reel as (
    select distinct on (l.persona_id) l.persona_id, t.ig_media_id
    from mkt_leads l join mkt_peticiones_t t on t.empresa_id = l.empresa_id and t.conv_id = l.conv_id
    left join llam on llam.persona_id = l.persona_id
    where l.empresa_id = eid and l.persona_id is not null and (pid is null or l.persona_id = pid)
      and (llam.agenda_at is null or t.at <= llam.agenda_at)
    order by l.persona_id, t.at desc
  ), entradas as (
    -- Cada entrada al embudo con sus pasos: una petición de reel o una conversación nueva.
    select l.persona_id, t.at, t.respuesta_at, t.propuesta_at, t.enlace_at, t.agenda_at
    from mkt_leads l join mkt_peticiones_t t on t.empresa_id = l.empresa_id and t.conv_id = l.conv_id
    where l.empresa_id = eid and l.persona_id is not null and l.excluido is null and (pid is null or l.persona_id = pid)
    union all
    select persona_id, primer_at, respuesta_at, propuesta_at, enlace_at, coalesce(agenda_at, agenda_aviso_at)
    from mkt_leads where empresa_id = eid and persona_id is not null and excluido is null and (pid is null or persona_id = pid)
  ), vuelta as (
    -- Canceló o no vino y después volvió a entrar: la fase empieza de nuevo desde esa entrada.
    select distinct on (e.persona_id) e.*
    from entradas e join llam on llam.persona_id = e.persona_id
    where llam.estado ilike any (array['cancel%', 'no asist%', 'no show%', 'pendiente de reagendar']) and e.at > llam.cambio_at
    order by e.persona_id, e.at desc
  ), todo as (
    select p.id,
      least(li.primer_at, ll.agenda_at, p.primer_at) primer_at,
      greatest(li.ultimo_at, ll.llamada_at, ll.agenda_at, v.venta_at, vt.at) ultimo_at,
      case
        when v.persona_id is not null or p.cliente_id is not null then 'cliente'
        when ll.estado ilike 'pendiente%' and ll.estado <> 'Pendiente de reagendar' or (ll.llamada_at > now() and not coalesce(ll.estado ilike any (array['cancel%', 'no %']), false)) then 'agendada'
        when vt.persona_id is not null then case
          when vt.agenda_at is not null then 'agendada' when vt.enlace_at is not null then 'enlace'
          when vt.propuesta_at is not null then 'propuesta' when vt.respuesta_at is not null then 'conversacion' else 'nuevo' end
        when ll.estado = 'Pendiente de reagendar' then 'agendada'
        when ll.estado ilike any (array['cancel%', 'no cualifica%', 'no asist%', 'no show%', 'no responde%', '%no cualifica%']) then 'perdida'
        when ll.persona_id is not null then 'llamada'
        when l.agenda_at is not null then 'agendada'
        when l.enlace_at is not null then 'enlace'
        when l.propuesta_at is not null then 'propuesta'
        when l.respuesta_at is not null then 'conversacion'
        else 'nuevo' end etapa,
      coalesce(nullif(ll.canal, ''), case when l.persona_id is not null then 'Instagram' end, nullif(ll.sistema, '')) canal,
      coalesce(l.fuente, nullif(ll.sistema, '')) fuente,
      nullif(l.subtipo, '') palabra,
      rl.ig_media_id reel_id,
      nullif(ll.anuncio, '') anuncio, nullif(ll.angulo, '') angulo, nullif(ll.campana, '') campana,
      nullif(ll.setter, '') setter, nullif(ll.closer, '') closer, coalesce(nullif(v.coach, ''), nullif(ll.coach, '')) coach,
      ll.llamada_at, ll.estado llamada_estado,
      coalesce(v.venta_at, l.venta_at) venta_at, coalesce(v.importe, l.importe) importe,
      ll.via_txt agenda_via, vt.at ciclo_at
    from mkt_personas p
    left join lead l on l.persona_id = p.id
    left join lead_ini li on li.persona_id = p.id
    left join llam ll on ll.persona_id = p.id
    left join venta v on v.persona_id = p.id
    left join reel rl on rl.persona_id = p.id
    left join vuelta vt on vt.persona_id = p.id
    where p.empresa_id = eid and (pid is null or p.id = pid)
  )
  update mkt_personas p set primer_at = t.primer_at, ultimo_at = coalesce(t.ultimo_at, t.primer_at), etapa = t.etapa, canal = t.canal,
    fuente = t.fuente, palabra = t.palabra, reel_id = t.reel_id, anuncio = t.anuncio, angulo = t.angulo, campana = t.campana,
    setter = t.setter, closer = t.closer, coach = t.coach, llamada_at = t.llamada_at, llamada_estado = t.llamada_estado,
    venta_at = t.venta_at, importe = t.importe, agenda_via = t.agenda_via, ciclo_at = t.ciclo_at, updated_at = now()
  from todo t where p.id = t.id
    and (p.etapa, p.ultimo_at, p.llamada_estado, p.reel_id, p.closer, p.coach, p.importe, p.primer_at, p.canal, p.anuncio, p.angulo, p.campana, p.fuente, p.palabra, p.setter, p.llamada_at, p.venta_at, p.agenda_via, p.ciclo_at)
    is distinct from (t.etapa, coalesce(t.ultimo_at, t.primer_at), t.llamada_estado, t.reel_id, t.closer, t.coach, t.importe, t.primer_at, t.canal, t.anuncio, t.angulo, t.campana, t.fuente, t.palabra, t.setter, t.llamada_at, t.venta_at, t.agenda_via, t.ciclo_at);
$function$;

-- Al cambiar el estado de una cita (cancelar, no asiste…) se recalcula la persona al momento.
create or replace function public.mkt_citas_persona_resumen() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.persona_id is not null and (tg_op = 'INSERT' or new.estado is distinct from old.estado or new.inicio is distinct from old.inicio) then
    perform mkt_crm_resumen(new.empresa_id, new.persona_id);
  end if;
  return null;
end $$;
drop trigger if exists mkt_citas_persona_resumen on public.mkt_citas;
create trigger mkt_citas_persona_resumen after insert or update on public.mkt_citas for each row execute function public.mkt_citas_persona_resumen();

-- Después de aplicar: select public.mkt_crm_resumen(id, null) from public.mkt_empresas; (recalcula todas las personas).
