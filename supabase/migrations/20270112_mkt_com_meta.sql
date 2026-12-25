-- Comunidades: evento de conversión a Meta cuando alguien entra en un grupo, y métricas completas por enlace.
--  · Cada campaña decide en ⚙ Ajustes › Meta si manda el evento (píxel, nombre del evento, valor, orígenes). Se guarda en auto.meta.
--  · Al entrar alguien: mkt_com_eventos.meta_estado = 'pendiente' (una vez por persona y campaña) y la función mkt-comunidades
--    lo manda por la API de conversiones (teléfono cifrado + IP, navegador, fbc y fbp del clic en el enlace).
--  · mkt_com_clics.meta guarda IP, fbc y fbp solo en campañas con el evento activo; la función lo borra al mandarlo.
--  · mkt_com_origenes: por enlace, clics, entradas, siguen, bajas, agendas, ventas y eventos mandados a Meta.
-- Solo añade columnas y funciones (mkt_com_rotar_info se cambia por la misma con un dato más): no cambia ni borra datos guardados.

alter table public.mkt_com_clics add column if not exists meta jsonb;
alter table public.mkt_com_eventos
  add column if not exists clic_id bigint,
  add column if not exists meta_estado text check (meta_estado in ('pendiente', 'ok', 'error', 'sin_datos')),
  add column if not exists meta_at timestamptz,
  add column if not exists meta_error text;
create index if not exists mkt_com_eventos_meta on public.mkt_com_eventos (meta_estado) where meta_estado = 'pendiente';
create index if not exists mkt_com_eventos_tel on public.mkt_com_eventos (campana_id, tel) where tipo = 'alta';

-- ─────────────────────────────── altas y bajas: igual que antes, apuntando el clic y si toca mandar el evento a Meta
create or replace function public.mkt_com_participantes(eid uuid, p_jid text, accion text, tels text[], cuando timestamptz default now(), aproximado boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  g mkt_com_grupos; c mkt_com_campanas; a mkt_com_ajustes; t text; pid uuid; env uuid; cl bigint; enl uuid; n int := 0;
  reglas jsonb; r jsonb; ev text; tp int; me text;
begin
  select * into g from mkt_com_grupos where empresa_id = eid and jid = p_jid;
  if not found or g.campana_id is null then return 0; end if;   -- grupo no vinculado a ninguna campaña
  select * into c from mkt_com_campanas where id = g.campana_id;
  a := mkt_com_ajustes_de(eid);
  reglas := coalesce(c.auto->'reglas', '[]');
  if jsonb_typeof(reglas) <> 'array' then reglas := '[]'; end if;
  ev := case accion when 'add' then 'entra' when 'remove' then 'sale' end;
  if ev is null then return 0; end if;
  foreach t in array coalesce(tels, '{}') loop
    t := regexp_replace(coalesce(t, ''), '[^0-9a-z:]', '', 'g');
    continue when length(t) < 6;
    pid := null; env := null; enl := null; cl := null; me := null;
    if accion = 'add' then
      if exists (select 1 from mkt_com_miembros where grupo_id = g.id and tel = t and baja_at is null) then continue; end if;
      if t ~ '^\d+$' then
        select id into pid from mkt_personas where empresa_id = eid and tel9 = right(t, 9) limit 1;
        if pid is null then pid := mkt_crm_persona(eid, null, null, '+' || t, null, null, cuando); end if;
        if pid is not null then
          update mkt_personas set com_en_grupo = true, com_campana_id = c.id, com_alta_at = cuando, com_baja_at = null,
                 canal = coalesce(canal, 'WhatsApp') where id = pid;
        end if;
      end if;
      insert into mkt_com_miembros (grupo_id, tel, empresa_id, persona_id, alta_at, baja_at) values (g.id, t, eid, pid, cuando, null)
        on conflict (grupo_id, tel) do update set alta_at = excluded.alta_at, baja_at = null, persona_id = coalesce(excluded.persona_id, mkt_com_miembros.persona_id);
      -- Origen estimado: el clic de entrada más reciente de esta campaña (últimos 15 min) aún sin atribuir.
      select id, enlace_id into cl, enl from mkt_com_clics where campana_id = c.id and tipo = 'entrada' and not usado and at between cuando - interval '15 minutes' and cuando + interval '1 minute'
        order by at desc limit 1 for update skip locked;
      if cl is not null then update mkt_com_clics set usado = true where id = cl; end if;
      -- Evento a Meta (⚙ Ajustes › Meta): una vez por persona y campaña, solo de los orígenes elegidos. Lo manda la función.
      me := case when coalesce((c.auto->'meta'->>'activo')::boolean, false) and coalesce(c.auto->'meta'->>'pixel_id', '') ~ '^\d{6,}$'
                  and (jsonb_typeof(c.auto->'meta'->'origenes') is distinct from 'array' or jsonb_array_length(c.auto->'meta'->'origenes') = 0
                       or c.auto->'meta'->'origenes' ? coalesce(enl::text, 'principal'))
                  and not exists (select 1 from mkt_com_eventos x where x.campana_id = c.id and x.tel = t and x.tipo = 'alta' and x.meta_estado in ('pendiente', 'ok'))
                 then 'pendiente' end;
      insert into mkt_com_eventos (empresa_id, campana_id, grupo_id, tel, persona_id, tipo, at, aprox, enlace_id, clic_id, meta_estado)
      values (eid, c.id, g.id, t, pid, 'alta', cuando, aproximado, enl, cl, me);
      update mkt_com_grupos set miembros = miembros + 1 where id = g.id;
    else
      update mkt_com_miembros set baja_at = cuando where grupo_id = g.id and tel = t and baja_at is null returning persona_id into pid;
      if not found then
        if t ~ '^\d+$' then select id into pid from mkt_personas where empresa_id = eid and tel9 = right(t, 9) limit 1; end if;
      end if;
      -- Atribución: último envío a este grupo dentro de la ventana.
      select q.envio_id into env from mkt_com_cola q where q.grupo_id = g.id and q.estado = 'enviado'
        and q.enviado_at between cuando - make_interval(mins => a.ventana_baja_min) and cuando order by q.enviado_at desc limit 1;
      insert into mkt_com_eventos (empresa_id, campana_id, grupo_id, tel, persona_id, tipo, at, aprox, envio_id) values (eid, c.id, g.id, t, pid, 'baja', cuando, aproximado, env);
      update mkt_com_grupos set miembros = greatest(miembros - 1, 0), lleno_at = null where id = g.id;
      if pid is not null then
        update mkt_personas set com_en_grupo = exists (select 1 from mkt_com_miembros m where m.persona_id = pid and m.baja_at is null), com_baja_at = cuando where id = pid;
      end if;
    end if;
    -- Reglas de la campaña para este evento (las del repaso periódico también cuentan: llegan con hora aproximada).
    for r in select x from jsonb_array_elements(reglas) x
              where x->>'cuando' = ev and coalesce((x->>'activa')::boolean, true) loop
      if r->>'accion' = 'etiqueta' and pid is not null and coalesce(trim(r->>'valor'), '') <> '' then
        update mkt_personas set etiquetas = array(select distinct unnest(coalesce(etiquetas, '{}') || array[trim(r->>'valor')])) where id = pid;
      elsif r->>'accion' = 'privado' and ev = 'entra' and t ~ '^\d{8,15}$' and coalesce(trim(r->>'valor'), '') <> '' then
        -- Se espera un poco (por defecto 2–5 min) para que no parezca automático y no coincida con el pico de entradas.
        insert into mkt_com_privados (empresa_id, campana_id, grupo_id, regla_id, persona_id, tel, via, numero, proximo_at)
        values (eid, c.id, g.id, r->>'id', pid, t, case when r->>'via' = 'api' then 'api' else 'cola' end, nullif(r->>'numero', ''),
                greatest(cuando, now()) + make_interval(mins => coalesce(nullif(r->>'espera_min', '')::int, 2)) + random() * interval '3 minutes')
        on conflict (campana_id, regla_id, tel) do nothing;
      elsif r->>'accion' = 'webhook' and coalesce(r->>'valor', '') ~ '^https://' then
        perform net.http_post(
          url := r->>'valor',
          headers := jsonb_build_object('content-type', 'application/json'),
          body := jsonb_build_object('evento', ev, 'at', cuando, 'aproximado', aproximado,
                    'telefono', case when t ~ '^\d+$' then '+' || t end, 'persona_id', pid,
                    'campana', jsonb_build_object('id', c.id, 'nombre', c.nombre),
                    'grupo', jsonb_build_object('id', g.id, 'nombre', g.nombre, 'jid', g.jid)),
          timeout_milliseconds := 10000);
      end if;
    end loop;
    n := n + 1;
  end loop;
  -- Grupo lleno → la rotación pasa al siguiente (lo hace mkt_com_rotar por miembros < tope); se apunta cuándo.
  select * into g from mkt_com_grupos where id = g.id;
  tp := mkt_com_tope(c);
  update mkt_com_grupos set lleno_at = coalesce(lleno_at, now()) where id = g.id and miembros >= tp and lleno_at is null;
  if found and not exists (select 1 from mkt_com_log where empresa_id = eid and tipo = 'rotador' and datos->>'grupo' = g.id::text and at > now() - interval '6 hours') then
    perform mkt_com_log_add(eid, 'aviso', 'rotador', format('«%s» ha llegado al tope (%s). El enlace pasa al siguiente grupo.', coalesce(g.nombre, g.jid), tp), jsonb_build_object('campana', c.id, 'grupo', g.id));
  end if;
  return n;
end $$;
revoke all on function public.mkt_com_participantes(uuid, text, text, text[], timestamptz, boolean) from public, anon, authenticated;

-- ─────────────────────────────── rotador: guarda los datos del clic para Meta (si la campaña lo usa)
drop function if exists public.mkt_com_rotar_info(text, boolean, text, text, boolean, text);
create or replace function public.mkt_com_rotar_info(s text, contar boolean default true, p_ua text default null, p_plataforma text default null, p_in_app boolean default null, p_app text default null, p_meta jsonb default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c mkt_com_campanas; e mkt_com_enlaces; g mkt_com_grupos; tp int; huecos int; a mkt_com_ajustes; se mkt_com_series; nombre text; deep boolean;
begin
  select * into se from mkt_com_series where slug = s;
  if found then
    -- La que capta ahora; si no hay, la última que empezó a captar; si tampoco, la próxima.
    select * into c from mkt_com_campanas where serie_id = se.id and estado = 'activa'
      order by (capta_desde <= now() and (capta_hasta is null or capta_hasta > now())) desc nulls last,
               case when capta_desde <= now() then capta_desde end desc nulls last, capta_desde asc nulls last, created_at desc
      limit 1;
  else
    select * into e from mkt_com_enlaces where slug = s;
    if found then select * into c from mkt_com_campanas where id = e.campana_id;
    else select * into c from mkt_com_campanas where slug = s; end if;
  end if;
  if c.id is null or c.estado = 'archivada' then return null; end if;
  nombre := c.nombre; deep := coalesce(c.deep_linking_enabled, true);
  tp := mkt_com_tope(c);
  -- Primer grupo (por orden) que tiene enlace y no ha llegado al tope.
  select * into g from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera and miembros < tp order by orden, vinculado_at limit 1;
  if g.id is null then  -- todos llenos: el último, y alerta
    select * into g from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera order by orden desc, vinculado_at desc limit 1;
    if not exists (select 1 from mkt_com_log where empresa_id = c.empresa_id and tipo = 'rotador' and datos->>'campana' = c.id::text and datos->>'lleno' = '1' and at > now() - interval '1 hour') then
      perform mkt_com_log_add(c.empresa_id, 'error', 'rotador', format('«%s»: todos los grupos están llenos. Crea o vincula otro grupo.', c.nombre), jsonb_build_object('campana', c.id, 'lleno', '1'));
    end if;
  end if;
  if g.id is null then return jsonb_build_object('url', null, 'nombre', nombre, 'deep_linking', deep); end if;
  if contar then
    insert into mkt_com_clics (empresa_id, campana_id, tipo, enlace_id, grupo_id, ua, plataforma, in_app, app, meta)
    values (c.empresa_id, c.id, 'entrada', e.id, g.id, left(p_ua, 400),
            case when p_plataforma in ('ios', 'android', 'desktop') then p_plataforma end, p_in_app,
            case when p_app in ('instagram', 'facebook', 'tiktok') then p_app end,
            -- IP, fbc y fbp solo si la campaña manda eventos a Meta (para que empareje la entrada con quien vio el anuncio).
            case when coalesce((c.auto->'meta'->>'activo')::boolean, false) and jsonb_typeof(p_meta) = 'object' then
              jsonb_strip_nulls(jsonb_build_object('ip', left(p_meta->>'ip', 60), 'fbc', left(p_meta->>'fbc', 300), 'fbp', left(p_meta->>'fbp', 120), 'url', left(p_meta->>'url', 300)))
            end);
    a := mkt_com_ajustes_de(c.empresa_id);
    select coalesce(sum(greatest(tp - miembros, 0)), 0) into huecos from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera;
    if huecos < a.aviso_huecos and not exists (select 1 from mkt_com_log where empresa_id = c.empresa_id and tipo = 'rotador' and datos->>'campana' = c.id::text and at > now() - interval '1 hour') then
      perform mkt_com_log_add(c.empresa_id, 'aviso', 'rotador', format('«%s»: quedan %s huecos en sus grupos.', c.nombre, huecos), jsonb_build_object('campana', c.id, 'huecos', huecos));
    end if;
  end if;
  return jsonb_build_object('url', g.invitacion, 'nombre', nombre, 'deep_linking', deep);
end $$;
revoke all on function public.mkt_com_rotar_info(text, boolean, text, text, boolean, text, jsonb) from public;
grant execute on function public.mkt_com_rotar_info(text, boolean, text, text, boolean, text, jsonb) to anon, authenticated;

-- ─────────────────────────────── cron: también despierta a la función si hay eventos a Meta por mandar
create or replace function public.mkt_com_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare
  ult bigint := nullif((select valor from mkt_config where clave = 'com_tick_req'), '')::bigint;
  ult_at timestamptz := nullif((select valor from mkt_config where clave = 'com_tick_at'), '')::timestamptz;
  req bigint;
begin
  perform mkt_com_snapshots_tick();
  if ult is not null and ult_at > now() - interval '160 seconds' and not exists (select 1 from net._http_response where id = ult) then return; end if;
  if not exists (select 1 from mkt_com_envios where estado = 'programado' and programado_at <= now())
     and not exists (select 1 from mkt_com_cola where estado = 'pendiente' and proximo_at <= now() + interval '1 minute')
     and not exists (select 1 from mkt_com_ajustes where salud_at is null or salud_at < now() - interval '5 minutes')
     and not exists (select 1 from mkt_com_grupos where info_at is null and not fuera)
     and not exists (select 1 from mkt_com_privados where estado = 'pendiente' and proximo_at <= now())
     and not exists (select 1 from mkt_com_numeros where estado = 'conectado' and (grupos_at is null or grupos_at < now() - interval '60 minutes'))
     and not exists (select 1 from mkt_com_reglas_fecha())
     and not exists (select 1 from mkt_com_necesitan_grupo())
     and not exists (select 1 from mkt_com_pasos_tocan())
     and not exists (select 1 from mkt_com_eventos where meta_estado = 'pendiente')
  then return; end if;
  req := net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-comunidades?accion=tick',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
  insert into mkt_config (clave, valor) values ('com_tick_req', req::text), ('com_tick_at', now()::text) on conflict (clave) do update set valor = excluded.valor;
end $$;
revoke all on function public.mkt_com_tick() from public, anon, authenticated;

-- ─────────────────────────────── métricas por enlace (origen)
create or replace function public.mkt_com_origenes(eid uuid, cid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin acceso'; end if;
  if not exists (select 1 from mkt_com_campanas where id = cid and empresa_id = eid) then return null; end if;
  return coalesce((select jsonb_agg(o order by o.principal desc, o.creado) from (
    select coalesce(e.id::text, 'principal') as id, coalesce(e.origen, 'Enlace principal') as origen, e.id is null as principal, e.created_at as creado,
           (select count(*) from mkt_com_clics k where k.campana_id = cid and k.tipo = 'entrada' and k.enlace_id is not distinct from e.id) as clics,
           count(a.id) as entradas,
           count(a.id) filter (where exists (select 1 from mkt_com_miembros m where m.grupo_id = a.grupo_id and m.tel = a.tel and m.baja_at is null)) as siguen,
           count(a.id) filter (where a.meta_estado = 'ok') as meta_ok,
           count(a.id) filter (where a.meta_estado in ('error', 'sin_datos')) as meta_error,
           count(distinct a.persona_id) filter (where exists (
             select 1 from mkt_personas x join mkt_citas ci on ci.empresa_id = x.empresa_id and ci.created_at >= a.at
              and ((x.tel9 is not null and right(regexp_replace(coalesce(ci.telefono, ''), '\D', '', 'g'), 9) = x.tel9) or (x.email is not null and lower(ci.email) = lower(x.email)))
             where x.id = a.persona_id)) as agendas,
           count(distinct a.persona_id) filter (where exists (select 1 from mkt_personas x where x.id = a.persona_id and x.venta_at >= a.at)) as ventas
      from (select id, origen, created_at from mkt_com_enlaces where campana_id = cid union all select null, null, null) e
      left join mkt_com_eventos a on a.campana_id = cid and a.tipo = 'alta' and a.enlace_id is not distinct from e.id
     group by e.id, e.origen, e.created_at) o), '[]');
end $$;
revoke all on function public.mkt_com_origenes(uuid, uuid) from public, anon;
grant execute on function public.mkt_com_origenes(uuid, uuid) to authenticated;
