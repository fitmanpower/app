-- Comunidades de WhatsApp, versión sencilla (tipo Sendflow):
-- · La campaña solo necesita nombre (el tipo queda por defecto y no se enseña).
-- · Las automatizaciones van dentro de cada campaña: mkt_com_campanas.auto = {"reglas": [...]}.
--     {id, cuando: entra|sale|lleno|fecha, accion: etiqueta|webhook|crear_grupo|cerrar|abrir|nombre|descripcion, valor, at, activa, hecho_at, …}
--   entra/sale (etiqueta, webhook) se hacen aquí, en SQL; lleno (crear grupo) y fecha (cambios en los grupos) los hace la función.
-- · Sincronizar grupos ya no usa fetchAllGroups (se cuelga con cientos de grupos): la lista sale de los chats del servidor
--   y los datos de cada grupo (miembros, si somos admin…) se leen uno a uno, poco a poco → columnas info_at y fuera.
-- Sin sentencias de borrado: se puede aplicar sin aviso de confirmación.

alter table public.mkt_com_campanas alter column tipo set default 'evergreen';

alter table public.mkt_com_grupos
  add column if not exists foto text,
  add column if not exists info_at timestamptz,                 -- última lectura de sus datos (vacío = pendiente)
  add column if not exists fuera boolean not null default false; -- nuestro número ya no está en el grupo
create index if not exists mkt_com_grupos_info on public.mkt_com_grupos (empresa_id, numero, info_at nulls first) where not fuera;

-- ─────────────────────────────── mensajes privados al entrar (regla «entra → privado»)
-- Nunca se manda dos veces el mismo privado de una regla a la misma persona (unique). Dos vías:
--   via = 'cola': por un número del servidor propio (QR), con cola de seguridad: pocos por hora y día y pausas largas.
--   via = 'api' : por el número de la API oficial de Meta (plantilla aprobada).
create table if not exists public.mkt_com_privados (
  id bigserial primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid references public.mkt_com_campanas(id) on delete cascade,
  grupo_id uuid references public.mkt_com_grupos(id) on delete set null,
  regla_id text not null,
  persona_id uuid,
  tel text not null,
  via text not null check (via in ('cola','api')),
  numero text,                                     -- credencial «wa_…» por la que sale
  estado text not null default 'pendiente' check (estado in ('pendiente','enviando','enviado','fallido','omitido','cancelado')),
  proximo_at timestamptz not null default now(),
  intentos integer not null default 0,
  enviado_at timestamptz,
  error text,
  at timestamptz not null default now(),
  unique (campana_id, regla_id, tel)
);
create index if not exists mkt_com_privados_pend on public.mkt_com_privados (estado, proximo_at);
create index if not exists mkt_com_privados_num on public.mkt_com_privados (numero, enviado_at);
alter table public.mkt_com_privados enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'mkt_com_privados' and policyname = 'mkt_com_privados_leer') then
    create policy mkt_com_privados_leer on public.mkt_com_privados for select to authenticated using (mkt_es_miembro(empresa_id));
  end if;
end $$;

-- ─────────────────────────────── altas y bajas con las reglas de la campaña
create or replace function public.mkt_com_participantes(eid uuid, p_jid text, accion text, tels text[], cuando timestamptz default now(), aproximado boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  g mkt_com_grupos; c mkt_com_campanas; a mkt_com_ajustes; t text; pid uuid; env uuid; cl bigint; enl uuid; n int := 0;
  reglas jsonb; r jsonb; ev text; tp int;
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
    pid := null; env := null; enl := null; cl := null;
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
      insert into mkt_com_eventos (empresa_id, campana_id, grupo_id, tel, persona_id, tipo, at, aprox, enlace_id) values (eid, c.id, g.id, t, pid, 'alta', cuando, aproximado, enl);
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

-- Campañas que necesitan un grupo nuevo (regla «lleno → crear grupo»): quedan menos huecos que el margen.
create or replace function public.mkt_com_necesitan_grupo() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from mkt_com_campanas c
   where c.estado = 'activa'
     and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) r
                  where r->>'cuando' = 'lleno' and r->>'accion' = 'crear_grupo' and coalesce((r->>'activa')::boolean, true))
     and coalesce(nullif(c.auto->>'auto_grupo_at', '')::timestamptz, '-infinity') < now() - interval '10 minutes'
     and (select coalesce(sum(greatest(mkt_com_tope(c) - g.miembros, 0)), 0) from mkt_com_grupos g where g.campana_id = c.id and g.invitacion is not null)
         < coalesce((select max(nullif(r->>'margen', '')::int) from jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) r where r->>'cuando' = 'lleno'), 50);
$$;
revoke all on function public.mkt_com_necesitan_grupo() from public, anon, authenticated;

-- Reglas con fecha que ya tocan.
create or replace function public.mkt_com_reglas_fecha() returns table (campana_id uuid, regla jsonb)
language sql stable security definer set search_path = public as $$
  select c.id, r from mkt_com_campanas c, jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) r
   where c.estado <> 'archivada' and r->>'cuando' = 'fecha' and coalesce((r->>'activa')::boolean, true)
     and coalesce(r->>'hecho_at', '') = '' and nullif(r->>'at', '')::timestamptz <= now();
$$;
revoke all on function public.mkt_com_reglas_fecha() from public, anon, authenticated;

-- ─────────────────────────────── cron: también despierta a la función si hay grupos por leer, reglas que tocan
-- o toca repasar la lista de grupos de un número (cada hora).
create or replace function public.mkt_com_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare
  ult bigint := nullif((select valor from mkt_config where clave = 'com_tick_req'), '')::bigint;
  ult_at timestamptz := nullif((select valor from mkt_config where clave = 'com_tick_at'), '')::timestamptz;
  req bigint;
begin
  perform mkt_com_snapshots_tick();
  -- La llamada anterior aún sigue (sin respuesta y lanzada hace menos de 160 s): no se lanza otra.
  if ult is not null and ult_at > now() - interval '160 seconds' and not exists (select 1 from net._http_response where id = ult) then return; end if;
  if not exists (select 1 from mkt_com_envios where estado = 'programado' and programado_at <= now())
     and not exists (select 1 from mkt_com_cola where estado = 'pendiente' and proximo_at <= now() + interval '1 minute')
     and not exists (select 1 from mkt_com_ajustes where salud_at is null or salud_at < now() - interval '5 minutes')
     and not exists (select 1 from mkt_com_grupos where info_at is null and not fuera)
     and not exists (select 1 from mkt_com_privados where estado = 'pendiente' and proximo_at <= now())
     and not exists (select 1 from mkt_com_numeros where estado = 'conectado' and (grupos_at is null or grupos_at < now() - interval '60 minutes'))
     and not exists (select 1 from mkt_com_reglas_fecha())
     and not exists (select 1 from mkt_com_necesitan_grupo())
  then return; end if;
  req := net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-comunidades?accion=tick',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
  insert into mkt_config (clave, valor) values ('com_tick_req', req::text), ('com_tick_at', now()::text) on conflict (clave) do update set valor = excluded.valor;
end $$;
revoke all on function public.mkt_com_tick() from public, anon, authenticated;
