-- CRM: una ficha por persona que une todo lo que sabemos de ella desde que nos contacta.
--  · mkt_personas: la persona (nombre, email, teléfono, Instagram) y un resumen para listar y filtrar (etapa, origen, setter, closer, coach…).
--  · mkt_crm_llamadas: llamadas del histórico (hoja «📞 Llamadas» del Dashboard de marketing y ventas), con cualificación y atribución.
--  · persona_id en mkt_leads (conversaciones de Instagram) y mkt_citas (llamadas reservadas en los calendarios de la app).
-- mkt_crm_enlazar(eid) crea o encuentra la persona de cada conversación, llamada y cita (por Instagram, email o teléfono) y rehace el resumen.

create table if not exists public.mkt_personas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text,
  email text,
  telefono text,
  instagram text,                      -- @usuario sin @, en minúsculas
  ig_id text,                          -- id de Instagram (mkt_leads.usuario_id)
  tel9 text generated always as (nullif(right(regexp_replace(coalesce(telefono, ''), '\D', '', 'g'), 9), '')) stored,
  -- Resumen (lo rehace mkt_crm_enlazar; no se edita a mano)
  etapa text not null default 'nuevo', -- nuevo, conversacion, propuesta, enlace, agendada, llamada, cliente, perdida
  primer_at timestamptz,               -- primer contacto (DM, registro o reserva)
  ultimo_at timestamptz,               -- último movimiento
  canal text,                          -- Instagram, WhatsApp, Anuncio webinar…
  fuente text,                         -- zona del perfil (dm, reels, destacadas…) o sistema de captación
  palabra text,                        -- palabra clave o lead magnet
  reel_id text,                        -- última publicación por la que escribió antes de agendar (mkt_ig_media)
  anuncio text,
  angulo text,
  campana text,
  setter text,
  closer text,
  coach text,
  llamada_at timestamptz,              -- próxima llamada o la última
  llamada_estado text,
  venta_at timestamptz,
  importe numeric,
  -- Lo que se edita a mano
  cliente_id uuid,                     -- ficha en Clientes (mkt_cl_clientes) cuando ya es cliente
  notas text,
  etiquetas text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_personas_emp on public.mkt_personas (empresa_id, ultimo_at desc);
create index if not exists mkt_personas_ig on public.mkt_personas (empresa_id, ig_id);
create index if not exists mkt_personas_igu on public.mkt_personas (empresa_id, instagram);
create index if not exists mkt_personas_email on public.mkt_personas (empresa_id, lower(email));
create index if not exists mkt_personas_tel on public.mkt_personas (empresa_id, tel9);
create index if not exists mkt_personas_etapa on public.mkt_personas (empresa_id, etapa);
alter table public.mkt_personas enable row level security;
drop policy if exists leer on public.mkt_personas;
drop policy if exists cambiar on public.mkt_personas;
create policy leer on public.mkt_personas for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy cambiar on public.mkt_personas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));

create table if not exists public.mkt_crm_llamadas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  clave text not null,                 -- huella de la fila (nombre|email|teléfono|fecha de agenda) para no duplicar al reimportar
  origen text not null default 'sheet',
  fila integer,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  nombre text, email text, telefono text, instagram text,
  agenda_at timestamptz,               -- cuándo reservó
  llamada_at timestamptz,              -- cuándo es la llamada
  setter text,
  conversacion_url text,               -- documento con la conversación
  closer text,
  sistema text, subtipo text,
  estado text,
  observaciones text,
  fup text, fup_at date,
  cerrada text, oferta text, pago_fup boolean,
  pago_at date, inicio_programa date,
  coach text,
  objetivo text,
  alta boolean,
  recolectado numeric, contratado numeric, comision_setter numeric, comision_closer numeric,
  cualificacion jsonb not null default '{}', -- respuestas del formulario (trabajo, relación con la comida, peso…)
  atribucion jsonb not null default '{}',    -- anuncio, ángulo, campaña, conjunto, publicación IG, tipo de atribución…
  avatar text,
  notion_id text,
  actualizado timestamptz not null default now(),
  unique (empresa_id, clave)
);
create index if not exists mkt_crm_llamadas_persona on public.mkt_crm_llamadas (persona_id);
create index if not exists mkt_crm_llamadas_fecha on public.mkt_crm_llamadas (empresa_id, llamada_at desc);
alter table public.mkt_crm_llamadas enable row level security;
drop policy if exists leer on public.mkt_crm_llamadas;
create policy leer on public.mkt_crm_llamadas for select to authenticated using (public.mkt_es_miembro(empresa_id));

alter table public.mkt_leads add column if not exists persona_id uuid references public.mkt_personas(id) on delete set null;
alter table public.mkt_citas add column if not exists persona_id uuid references public.mkt_personas(id) on delete set null;
create index if not exists mkt_leads_persona on public.mkt_leads (persona_id);
create index if not exists mkt_citas_persona on public.mkt_citas (persona_id);

-- Normaliza un @usuario de Instagram («@Ana.P », «https://instagram.com/ana.p», «No tengo» → null).
create or replace function public.mkt_ig_norm(t text) returns text language sql immutable as $$
  select case when x ~ '^[a-z0-9._]{2,30}$' and x not in ('no', 'notengo', 'ninguno', 'nada', 'na', 'no.tengo') then x end
  from (select regexp_replace(lower(regexp_replace(coalesce(t, ''), '^.*instagram\.com/', '')), '[@/\s]|\?.*$', '', 'g') x) s;
$$;

-- Busca la persona por Instagram, email o teléfono; si no existe la crea. Completa los datos que le falten.
create or replace function public.mkt_crm_persona(eid uuid, p_nombre text, p_email text, p_tel text, p_ig text, p_ig_id text, p_at timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  pid uuid;
  ig text := mkt_ig_norm(p_ig);
  em text := nullif(lower(trim(coalesce(p_email, ''))), '');
  t9 text := nullif(right(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g'), 9), '');
begin
  if length(coalesce(t9, '')) < 9 then t9 := null; end if;
  if em is not null and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then em := null; end if;
  if p_ig_id is not null then select id into pid from mkt_personas where empresa_id = eid and ig_id = p_ig_id limit 1; end if;
  if pid is null and em is not null then select id into pid from mkt_personas where empresa_id = eid and lower(email) = em limit 1; end if;
  if pid is null and t9 is not null then select id into pid from mkt_personas where empresa_id = eid and tel9 = t9 limit 1; end if;
  if pid is null and ig is not null then select id into pid from mkt_personas where empresa_id = eid and instagram = ig limit 1; end if;
  if pid is null then
    insert into mkt_personas (empresa_id, nombre, email, telefono, instagram, ig_id, primer_at)
    values (eid, nullif(trim(p_nombre), ''), em, nullif(trim(p_tel), ''), ig, p_ig_id, p_at) returning id into pid;
  else
    update mkt_personas set
      nombre = coalesce(case when nombre is null or nombre = instagram then nullif(trim(p_nombre), '') end, nombre),
      email = coalesce(email, em), telefono = coalesce(telefono, nullif(trim(p_tel), '')),
      instagram = coalesce(instagram, ig), ig_id = coalesce(ig_id, p_ig_id)
    where id = pid;
  end if;
  return pid;
end $$;
revoke all on function public.mkt_crm_persona(uuid, text, text, text, text, text, timestamptz) from public, anon, authenticated;

-- Enlaza conversaciones, llamadas del histórico y citas con su persona y rehace el resumen de cada persona.
create or replace function public.mkt_crm_enlazar(eid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; n_leads int := 0; n_llam int := 0; n_citas int := 0;
begin
  -- 1) Conversaciones de Instagram (sin clientas ni equipo): la persona es el usuario de Instagram.
  insert into mkt_personas (empresa_id, nombre, instagram, ig_id, primer_at)
  select distinct on (l.usuario_id) eid, l.usuario, mkt_ig_norm(l.usuario), l.usuario_id, l.primer_at
  from mkt_leads l
  where l.empresa_id = eid and l.persona_id is null and l.excluido is null and l.usuario_id is not null
    and not exists (select 1 from mkt_personas p where p.empresa_id = eid and p.ig_id = l.usuario_id)
  order by l.usuario_id, l.primer_at;
  if found then analyze mkt_personas; end if; -- con la tabla recién llena, sin esto el planificador va fila a fila
  update mkt_leads l set persona_id = p.id from mkt_personas p
  where l.empresa_id = eid and l.persona_id is null and l.excluido is null and p.empresa_id = eid and p.ig_id = l.usuario_id;
  get diagnostics n_leads = row_count;

  -- 2) Llamadas del histórico y 3) citas de la app: por email, teléfono o Instagram.
  for r in select id, nombre, email, telefono, instagram, coalesce(agenda_at, llamada_at) at from mkt_crm_llamadas where empresa_id = eid and persona_id is null loop
    update mkt_crm_llamadas set persona_id = mkt_crm_persona(eid, r.nombre, r.email, r.telefono, r.instagram, null, r.at) where id = r.id;
    n_llam := n_llam + 1;
  end loop;
  for r in select id, nombre, email, telefono, instagram, created_at at from mkt_citas where empresa_id = eid and persona_id is null and estado <> 'reagendada' loop
    update mkt_citas set persona_id = mkt_crm_persona(eid, r.nombre, r.email, r.telefono, r.instagram, null, r.at) where id = r.id;
    n_citas := n_citas + 1;
  end loop;
  -- Las reagendadas van con la persona de la cita original.
  update mkt_citas c set persona_id = o.persona_id from mkt_citas o where c.empresa_id = eid and c.persona_id is null and c.reagendada_de = o.id;

  perform mkt_crm_resumen(eid, null);
  return jsonb_build_object('conversaciones', n_leads, 'llamadas', n_llam, 'citas', n_citas);
end $$;
revoke all on function public.mkt_crm_enlazar(uuid) from public, anon, authenticated;

-- Rehace el resumen (etapa, origen, setter, closer, coach, próxima llamada…) de todas las personas o de una.
create or replace function public.mkt_crm_resumen(eid uuid, pid uuid) returns void language sql security definer set search_path = public as $$
  with lead as (
    select distinct on (persona_id) persona_id, fuente, sistema, subtipo, primer_at, respuesta_at, propuesta_at, enlace_at,
      coalesce(agenda_at, agenda_aviso_at) agenda_at, venta_at, importe, ultimo_at
    from mkt_leads where empresa_id = eid and persona_id is not null and (pid is null or persona_id = pid)
    order by persona_id, coalesce(ultimo_at, primer_at) desc
  ), lead_ini as (
    select persona_id, min(primer_at) primer_at, max(coalesce(ultimo_at, primer_at)) ultimo_at
    from mkt_leads where empresa_id = eid and persona_id is not null and (pid is null or persona_id = pid) group by 1
  ), llam as ( -- la llamada más reciente (del histórico o de la app)
    select distinct on (persona_id) * from (
      select persona_id, llamada_at, agenda_at, estado, closer, setter, coach, sistema,
        lower(coalesce(cerrada, '')) in ('si', 'sí', 'depósito', 'deposito') or (coalesce(cerrada, '') = '' and contratado > 0) cerrada,
        coalesce(pago_at::timestamptz, case when contratado > 0 then llamada_at end) venta_at, contratado importe,
        atribucion->>'Anuncio' anuncio, coalesce(nullif(atribucion->>'Ángulo anuncio', ''), nullif(atribucion->>'Ángulo', '')) angulo,
        atribucion->>'Campaña' campana, atribucion->>'Canal' canal
      from mkt_crm_llamadas where empresa_id = eid and persona_id is not null and (pid is null or persona_id = pid)
      union all
      select c.persona_id, c.inicio, c.created_at,
        case c.estado when 'agendada' then 'Pendiente' when 'pendiente_setteo' then 'Pendiente' when 'confirmada' then 'Pendiente'
          when 'contactada' then 'Pendiente' when 'realizada' then 'Realizada' when 'cerrada' then 'Realizada'
          when 'no_cerrada' then 'Realizada' when 'cancelada' then 'Cancelada' when 'no_asiste' then 'No asiste'
          when 'pendiente_reagenda' then 'Pendiente de reagendar' else c.estado end,
        e.nombre, c.setter, null, a.nombre, c.estado = 'cerrada', null, null,
        c.atribucion->>'anuncio', c.atribucion->>'angulo', c.atribucion->>'campana', a.nombre
      from mkt_citas c left join mkt_equipo e on e.id = c.equipo_id left join mkt_agendas a on a.id = c.agenda_id
      where c.empresa_id = eid and c.persona_id is not null and c.estado <> 'reagendada' and (pid is null or c.persona_id = pid)
    ) x order by persona_id, llamada_at desc nulls last
  ), venta as ( -- la última llamada cerrada
    select distinct on (persona_id) persona_id, coalesce(pago_at::timestamptz, llamada_at) venta_at, contratado importe, coach
    from mkt_crm_llamadas where empresa_id = eid and persona_id is not null and (pid is null or persona_id = pid)
      and (lower(coalesce(cerrada, '')) in ('si', 'sí', 'depósito', 'deposito') or (coalesce(cerrada, '') = '' and contratado > 0))
    order by persona_id, llamada_at desc nulls last
  ), reel as ( -- última publicación por la que escribió (antes de agendar si agendó)
    select distinct on (l.persona_id) l.persona_id, t.ig_media_id
    from mkt_leads l join mkt_peticiones_t t on t.empresa_id = l.empresa_id and t.conv_id = l.conv_id
    left join llam on llam.persona_id = l.persona_id
    where l.empresa_id = eid and l.persona_id is not null and (pid is null or l.persona_id = pid)
      and (llam.agenda_at is null or t.at <= llam.agenda_at)
    order by l.persona_id, t.at desc
  ), todo as (
    select p.id,
      least(li.primer_at, ll.agenda_at, p.primer_at) primer_at,
      greatest(li.ultimo_at, ll.llamada_at, ll.agenda_at, v.venta_at) ultimo_at,
      case
        when v.persona_id is not null or p.cliente_id is not null then 'cliente'
        when ll.estado ilike 'pendiente%' or (ll.llamada_at > now() and not coalesce(ll.estado ilike any (array['cancel%', 'no %']), false)) then 'agendada'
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
      coalesce(v.venta_at, l.venta_at) venta_at, coalesce(v.importe, l.importe) importe
    from mkt_personas p
    left join lead l on l.persona_id = p.id
    left join lead_ini li on li.persona_id = p.id
    left join llam ll on ll.persona_id = p.id
    left join venta v on v.persona_id = p.id
    left join reel rl on rl.persona_id = p.id
    where p.empresa_id = eid and (pid is null or p.id = pid)
  )
  update mkt_personas p set primer_at = t.primer_at, ultimo_at = coalesce(t.ultimo_at, t.primer_at), etapa = t.etapa, canal = t.canal,
    fuente = t.fuente, palabra = t.palabra, reel_id = t.reel_id, anuncio = t.anuncio, angulo = t.angulo, campana = t.campana,
    setter = t.setter, closer = t.closer, coach = t.coach, llamada_at = t.llamada_at, llamada_estado = t.llamada_estado,
    venta_at = t.venta_at, importe = t.importe, updated_at = now()
  from todo t where p.id = t.id and (p.etapa, p.ultimo_at, p.llamada_estado, p.reel_id, p.closer, p.coach, p.importe)
    is distinct from (t.etapa, coalesce(t.ultimo_at, t.primer_at), t.llamada_estado, t.reel_id, t.closer, t.coach, t.importe)
    or p.primer_at is distinct from t.primer_at or p.canal is distinct from t.canal or p.anuncio is distinct from t.anuncio
    or p.fuente is distinct from t.fuente or p.setter is distinct from t.setter or p.llamada_at is distinct from t.llamada_at;
$$;
revoke all on function public.mkt_crm_resumen(uuid, uuid) from public, anon, authenticated;

-- Desde la app (miembros): reenlazar todo.
create or replace function public.mkt_crm_actualizar(eid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin acceso'; end if;
  return mkt_crm_enlazar(eid);
end $$;
revoke all on function public.mkt_crm_actualizar(uuid) from public, anon;
grant execute on function public.mkt_crm_actualizar(uuid) to authenticated;

-- Cada hora (después del script de conversaciones, minuto 23): enlazar lo nuevo.
select cron.unschedule('mkt-crm-enlazar') where exists (select 1 from cron.job where jobname = 'mkt-crm-enlazar');
select cron.schedule('mkt-crm-enlazar', '35 * * * *', $$select public.mkt_crm_enlazar(id) from public.mkt_empresas$$);

-- Cada hora (minuto 30): importar la hoja «📞 Llamadas» (si Google Sheets está conectado); la importación ya enlaza.
create or replace function public.mkt_crm_lanzar_sheet() returns bigint
language sql security definer set search_path = public, extensions as $$
  select net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-crm?accion=sheet',
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
$$;
revoke execute on function public.mkt_crm_lanzar_sheet() from public, anon, authenticated;
select cron.unschedule('mkt-crm-sheet') where exists (select 1 from cron.job where jobname = 'mkt-crm-sheet');
select cron.schedule('mkt-crm-sheet', '30 * * * *', $$select public.mkt_crm_lanzar_sheet() where exists (select 1 from public.mkt_credenciales where herramienta = 'sheets')$$);
