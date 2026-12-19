-- Comunidades de WhatsApp (nuestro propio «Sendflow»): campañas (Webinar, Meteórico, Evergreen) con grupos de WhatsApp,
-- enlace único que rota de grupo al llenarse, enlaces por origen, envíos a varias campañas con cola anti-bloqueo,
-- plantillas de secuencia con hitos y variables, fotos de métricas en cada hito, altas/bajas por persona y auditoría.
--
-- Cómo se enlaza con lo que ya hay:
--  · Números: los mismos de Conexiones › WhatsApp (mkt_credenciales «wa_…», modo "evo", servidor Evolution propio).
--    mkt_com_numeros solo guarda el estado de la sesión (semáforo) que comprueba la función mkt-comunidades.
--  · Grupos: mkt_com_grupos por jid (…@g.us). Los mensajes de esos grupos siguen entrando en mkt_mensajes/mkt_wa_grupos (bandeja).
--  · Personas: cada alta identifica o crea la persona del CRM por teléfono (mkt_crm_persona) y la marca «En WhatsApp»
--    (mkt_personas.com_*), para que otros módulos dejen de mandarle «únete al grupo».
--  · Embudo: agendas = mkt_citas y ventas = mkt_personas.venta_at de las personas que entraron, cruzando por teléfono/email.
-- Todo lleva prefijo mkt_com_. Nada toca tablas existentes salvo columnas nuevas en mkt_personas.

-- ─────────────────────────────── ajustes por empresa
create table if not exists public.mkt_com_ajustes (
  empresa_id uuid primary key references public.mkt_empresas(id) on delete cascade,
  pausa_min integer not null default 5,            -- segundos mínimos entre un grupo y el siguiente
  pausa_max integer not null default 15,           -- segundos máximos
  max_por_minuto integer not null default 6,       -- límite de mensajes por minuto y número
  tope integer not null default 850,               -- tope por defecto de cada grupo (WhatsApp admite 1.024)
  aviso_huecos integer not null default 150,       -- avisar cuando queden menos huecos que esto en la campaña
  ventana_baja_min integer not null default 120,   -- bajas que se atribuyen al último envío (minutos)
  alerta_webhook text,                             -- Slack u otro webhook para alertas (opcional)
  privado_activo boolean not null default false,   -- mensaje privado al entrar: DESACTIVADO por defecto
  privado_por_minuto integer not null default 0,   -- y con límite estricto si algún día se activa
  privado_texto text,
  auto jsonb not null default '{"entrar":{"marcar":true},"salir":{"accion":"etiqueta","etiqueta":"rescate-email","antes_de":""},"mover":{"congelar":true}}',
  base_url text not null default 'https://team.fitmanpower.com',
  salud_at timestamptz,                            -- última comprobación de los números
  reconciliar_at timestamptz,                      -- último repaso de miembros contra WhatsApp
  updated_at timestamptz not null default now()
);

-- ─────────────────────────────── estado de cada número (semáforo)
create table if not exists public.mkt_com_numeros (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  numero text not null,                            -- credencial «wa_…»
  instancia text,
  propio_jid text,                                 -- nuestro jid en WhatsApp (para saber si somos administradores)
  estado text not null default 'desconocido',      -- conectado | desconectado | desconocido
  comprobado_at timestamptz,
  error text,
  grupos_at timestamptz,                           -- última sincronización de grupos
  primary key (empresa_id, numero)
);

-- ─────────────────────────────── plantillas de secuencia
create table if not exists public.mkt_com_plantillas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  tipo text not null default 'webinar' check (tipo in ('webinar','meteorico','evergreen')),
  hitos jsonb not null default '[]',               -- [{k, nombre}]
  variables jsonb not null default '[]',           -- ["link_clase_1", …]
  mensajes jsonb not null default '[]',            -- [{id, hito, offset_min, tipo texto|imagen|video|audio, texto, media_ruta, mime}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_com_plantillas_emp on public.mkt_com_plantillas (empresa_id);

-- ─────────────────────────────── campañas
create table if not exists public.mkt_com_campanas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  tipo text not null check (tipo in ('webinar','meteorico','evergreen')),
  nombre text not null,
  slug text not null unique,                       -- enlace único: /wa/<slug>
  estado text not null default 'activa' check (estado in ('activa','pausada','cerrada','archivada')),
  tope integer,                                    -- tope por grupo (vacío = el de ajustes)
  numero text,                                     -- número con el que se crean grupos y se envía (vacío = el principal)
  plantilla_id uuid references public.mkt_com_plantillas(id) on delete set null,
  hitos jsonb not null default '[]',               -- [{k, nombre, at}]
  variables jsonb not null default '{}',           -- {link_clase_1: "https://…"}
  auto jsonb not null default '{}',                -- automatizaciones propias (si no, las de ajustes)
  congelada_at timestamptz,                        -- métricas históricas congeladas (al mover sus grupos)
  congelado jsonb,                                 -- foto de métricas al congelar
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_com_campanas_emp on public.mkt_com_campanas (empresa_id, tipo);

-- ─────────────────────────────── grupos (sincronizados, vinculados o creados)
create table if not exists public.mkt_com_grupos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid references public.mkt_com_campanas(id) on delete set null,   -- vacío = disponible (no vinculado)
  jid text not null,
  numero text,                                     -- número de la app que está en el grupo
  nombre text,
  descripcion text,
  invitacion text,                                 -- https://chat.whatsapp.com/…
  miembros integer not null default 0,
  admin boolean not null default false,            -- nuestro número es administrador
  cerrado boolean not null default false,          -- solo administradores escriben
  orden integer not null default 0,                -- orden de rotación dentro de la campaña
  origen text not null default 'vinculado' check (origen in ('vinculado','creado')),
  lleno_at timestamptz,
  vinculado_at timestamptz,
  sincronizado_at timestamptz,
  unique (empresa_id, jid)
);
create index if not exists mkt_com_grupos_camp on public.mkt_com_grupos (campana_id, orden);

-- ─────────────────────────────── enlaces por origen (UTM) y clics
create table if not exists public.mkt_com_enlaces (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid not null references public.mkt_com_campanas(id) on delete cascade,
  origen text not null,                            -- Anuncios, Orgánico IG, Email, Página de gracias…
  slug text not null unique,                       -- /wa/<slug-campaña>-<origen>
  utm jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists public.mkt_com_cortos (     -- acortador interno de los enlaces dentro de los mensajes
  codigo text primary key,                           -- /wl/<codigo>
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid references public.mkt_com_campanas(id) on delete cascade,
  envio_id uuid,
  destino text not null,
  created_at timestamptz not null default now()
);
create index if not exists mkt_com_cortos_envio on public.mkt_com_cortos (envio_id);
create table if not exists public.mkt_com_clics (
  id bigserial primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid references public.mkt_com_campanas(id) on delete cascade,
  tipo text not null check (tipo in ('entrada','mensaje')),  -- entrada = enlace al grupo; mensaje = enlace dentro de un envío
  enlace_id uuid references public.mkt_com_enlaces(id) on delete set null,
  grupo_id uuid references public.mkt_com_grupos(id) on delete set null,
  envio_id uuid,
  codigo text,
  usado boolean not null default false,            -- ya se atribuyó a una entrada real (origen)
  at timestamptz not null default now()
);
create index if not exists mkt_com_clics_camp on public.mkt_com_clics (campana_id, tipo, at);

-- ─────────────────────────────── envíos y cola
create table if not exists public.mkt_com_envios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campanas uuid[] not null default '{}',
  grupos uuid[],                                   -- solo estos grupos (p. ej. mensaje de transición a los movidos); vacío = todos
  tipo text not null default 'texto' check (tipo in ('texto','imagen','video','audio')),
  texto text,
  media_ruta text,                                 -- mkt-wa/<empresa>/comunidades/…
  mime text,
  programado_at timestamptz,                       -- vacío = borrador
  hito text,                                       -- si viene de plantilla: hito y desfase (se recalcula si cambia el hito)
  offset_min integer,
  plantilla_msg text,
  motivo text,                                     -- manual | secuencia | transicion
  estado text not null default 'programado' check (estado in ('borrador','programado','enviando','enviado','con_fallos','cancelado')),
  total integer not null default 0,
  enviados integer not null default 0,
  fallidos integer not null default 0,
  creado_por uuid,
  created_at timestamptz not null default now(),
  terminado_at timestamptz
);
create index if not exists mkt_com_envios_prog on public.mkt_com_envios (estado, programado_at);
create index if not exists mkt_com_envios_camp on public.mkt_com_envios using gin (campanas);

create table if not exists public.mkt_com_cola (
  id bigserial primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  envio_id uuid not null references public.mkt_com_envios(id) on delete cascade,
  campana_id uuid references public.mkt_com_campanas(id) on delete set null,
  grupo_id uuid references public.mkt_com_grupos(id) on delete set null,
  jid text not null,
  numero text,
  clave text not null unique,                      -- idempotencia: <envío>:<grupo>. Nunca se manda dos veces.
  texto text,                                      -- ya con variables y enlaces acortados
  estado text not null default 'pendiente' check (estado in ('pendiente','enviando','enviado','fallido','revisar','cancelado')),
  intentos integer not null default 0,
  proximo_at timestamptz not null default now(),
  tomado_at timestamptz,
  enviado_at timestamptz,
  mid text,
  error text
);
create index if not exists mkt_com_cola_pend on public.mkt_com_cola (estado, proximo_at);
create index if not exists mkt_com_cola_envio on public.mkt_com_cola (envio_id);

-- ─────────────────────────────── miembros, altas y bajas
create table if not exists public.mkt_com_miembros (
  grupo_id uuid not null references public.mkt_com_grupos(id) on delete cascade,
  tel text not null,                               -- solo dígitos (o id oculto «lid:…» si WhatsApp no da el número)
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  persona_id uuid,
  alta_at timestamptz,                             -- vacío = ya estaba al vincular el grupo
  baja_at timestamptz,
  primary key (grupo_id, tel)
);
create index if not exists mkt_com_miembros_tel on public.mkt_com_miembros (empresa_id, tel);
create table if not exists public.mkt_com_eventos (
  id bigserial primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid references public.mkt_com_campanas(id) on delete set null,
  grupo_id uuid references public.mkt_com_grupos(id) on delete set null,
  tel text not null,
  persona_id uuid,
  tipo text not null check (tipo in ('alta','baja')),
  at timestamptz not null default now(),
  aprox boolean not null default false,            -- detectado en el repaso periódico (hora aproximada)
  envio_id uuid,                                   -- baja: último envío en la ventana de atribución
  enlace_id uuid,                                  -- alta: origen estimado (clic más reciente sin usar)
  antes_de text                                    -- baja: hito que aún no había llegado (p. ej. «Clase de venta»)
);
create index if not exists mkt_com_eventos_camp on public.mkt_com_eventos (campana_id, tipo, at);
create index if not exists mkt_com_eventos_envio on public.mkt_com_eventos (envio_id) where envio_id is not null;

-- ─────────────────────────────── fotos de métricas en cada hito, movimientos y auditoría
create table if not exists public.mkt_com_snapshots (
  id bigserial primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid not null references public.mkt_com_campanas(id) on delete cascade,
  hito text not null,
  nombre text not null,
  at timestamptz not null default now(),
  activos integer not null,
  entradas integer not null,
  bajas integer not null,
  retencion numeric,                               -- activos ÷ entradas (o miembros iniciales + entradas)
  unique (campana_id, hito)
);
create table if not exists public.mkt_com_movimientos (
  id bigserial primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  grupo_id uuid references public.mkt_com_grupos(id) on delete set null,
  de uuid, a uuid,
  transicion jsonb not null default '{}',
  por uuid,
  at timestamptz not null default now()
);
create table if not exists public.mkt_com_log (
  id bigserial primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nivel text not null default 'info' check (nivel in ('info','aviso','error')),
  tipo text not null,                              -- envio, fallo, alta, baja, snapshot, movimiento, sesion, rotador, grupos…
  texto text not null,
  datos jsonb not null default '{}',
  visto boolean not null default false,            -- alertas: vistas en la barra superior
  notificado boolean not null default false,       -- alertas: ya mandadas al webhook externo (Slack…)
  at timestamptz not null default now()
);
create index if not exists mkt_com_log_emp on public.mkt_com_log (empresa_id, at desc);
create index if not exists mkt_com_log_alertas on public.mkt_com_log (empresa_id, visto) where nivel <> 'info';

-- ─────────────────────────────── persona «En WhatsApp»
alter table public.mkt_personas add column if not exists com_en_grupo boolean not null default false;
alter table public.mkt_personas add column if not exists com_campana_id uuid;
alter table public.mkt_personas add column if not exists com_alta_at timestamptz;
alter table public.mkt_personas add column if not exists com_baja_at timestamptz;

-- ─────────────────────────────── seguridad: leer = miembro; escribir = editor (las acciones de WhatsApp van por la función)
do $$ declare t text; begin
  foreach t in array array['mkt_com_ajustes','mkt_com_numeros','mkt_com_plantillas','mkt_com_campanas','mkt_com_grupos','mkt_com_enlaces',
    'mkt_com_cortos','mkt_com_clics','mkt_com_envios','mkt_com_cola','mkt_com_miembros','mkt_com_eventos','mkt_com_snapshots','mkt_com_movimientos','mkt_com_log'] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'leer') then
    execute format('create policy leer on public.%I for select to authenticated using (public.mkt_es_miembro(empresa_id))', t);
    end if;
  end loop;
  foreach t in array array['mkt_com_ajustes','mkt_com_plantillas','mkt_com_campanas','mkt_com_enlaces','mkt_com_envios'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'editar') then
    execute format('create policy editar on public.%I for all to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true))', t);
    end if;
  end loop;
  -- Grupos: el editor cambia campaña y orden (vincular, rotación); lo de WhatsApp (nombre, foto…) lo hace la función.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mkt_com_grupos' and policyname = 'editar') then
  create policy editar on public.mkt_com_grupos for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mkt_com_log' and policyname = 'visto') then
  create policy visto on public.mkt_com_log for update to authenticated using (public.mkt_es_miembro(empresa_id)) with check (public.mkt_es_miembro(empresa_id));
  end if;
end $$;
do $$ begin alter publication supabase_realtime add table public.mkt_com_cola; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.mkt_com_log; exception when duplicate_object then null; end $$;

-- ─────────────────────────────── utilidades
create or replace function public.mkt_com_ajustes_de(eid uuid) returns public.mkt_com_ajustes
language plpgsql security definer set search_path = public as $$
declare a mkt_com_ajustes;
begin
  select * into a from mkt_com_ajustes where empresa_id = eid;
  if not found then insert into mkt_com_ajustes (empresa_id) values (eid) on conflict do nothing returning * into a;
    if a is null then select * into a from mkt_com_ajustes where empresa_id = eid; end if;
  end if;
  return a;
end $$;
revoke all on function public.mkt_com_ajustes_de(uuid) from public, anon, authenticated;

create or replace function public.mkt_com_log_add(eid uuid, niv text, tip text, txt text, dat jsonb default '{}') returns void
language sql security definer set search_path = public as $$
  insert into mkt_com_log (empresa_id, nivel, tipo, texto, datos) values (eid, niv, tip, left(txt, 1000), coalesce(dat, '{}'));
$$;
revoke all on function public.mkt_com_log_add(uuid, text, text, text, jsonb) from public, anon, authenticated;

-- Tope de una campaña (el suyo o el de ajustes).
create or replace function public.mkt_com_tope(c public.mkt_com_campanas) returns integer language sql stable security definer set search_path = public as $$
  select coalesce(c.tope, (select tope from mkt_com_ajustes where empresa_id = c.empresa_id), 850);
$$;
revoke all on function public.mkt_com_tope(public.mkt_com_campanas) from public, anon;

-- ─────────────────────────────── rotador: /wa/<slug> → grupo activo de la campaña
-- slug = el de la campaña o el de un enlace por origen. Devuelve la invitación (o null si no hay grupo con enlace).
create or replace function public.mkt_com_rotar(s text, contar boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare
  c mkt_com_campanas; e mkt_com_enlaces; g mkt_com_grupos; tp int; huecos int; a mkt_com_ajustes;
begin
  select * into e from mkt_com_enlaces where slug = s;
  if found then select * into c from mkt_com_campanas where id = e.campana_id;
  else select * into c from mkt_com_campanas where slug = s; end if;
  if c.id is null or c.estado = 'archivada' then return null; end if;
  tp := mkt_com_tope(c);
  -- Primer grupo (por orden) que tiene enlace y no ha llegado al tope.
  select * into g from mkt_com_grupos where campana_id = c.id and invitacion is not null and miembros < tp order by orden, vinculado_at limit 1;
  if g.id is null then  -- todos llenos: el último, y alerta
    select * into g from mkt_com_grupos where campana_id = c.id and invitacion is not null order by orden desc, vinculado_at desc limit 1;
    if not exists (select 1 from mkt_com_log where empresa_id = c.empresa_id and tipo = 'rotador' and datos->>'campana' = c.id::text and datos->>'lleno' = '1' and at > now() - interval '1 hour') then
      perform mkt_com_log_add(c.empresa_id, 'error', 'rotador', format('«%s»: todos los grupos están llenos. Crea o vincula otro grupo.', c.nombre), jsonb_build_object('campana', c.id, 'lleno', '1'));
    end if;
  end if;
  if g.id is null then return null; end if;
  if contar then
    insert into mkt_com_clics (empresa_id, campana_id, tipo, enlace_id, grupo_id) values (c.empresa_id, c.id, 'entrada', e.id, g.id);
    -- Pocos huecos libres en toda la campaña → aviso (una vez por hora).
    a := mkt_com_ajustes_de(c.empresa_id);
    select coalesce(sum(greatest(tp - miembros, 0)), 0) into huecos from mkt_com_grupos where campana_id = c.id and invitacion is not null;
    if huecos < a.aviso_huecos and not exists (select 1 from mkt_com_log where empresa_id = c.empresa_id and tipo = 'rotador' and datos->>'campana' = c.id::text and at > now() - interval '1 hour') then
      perform mkt_com_log_add(c.empresa_id, 'aviso', 'rotador', format('«%s»: quedan %s huecos en sus grupos.', c.nombre, huecos), jsonb_build_object('campana', c.id, 'huecos', huecos));
    end if;
  end if;
  return g.invitacion;
end $$;
revoke all on function public.mkt_com_rotar(text, boolean) from public;
grant execute on function public.mkt_com_rotar(text, boolean) to anon, authenticated;

-- Acortador: /wl/<codigo> → destino, contando el clic por campaña y envío.
create or replace function public.mkt_com_corto(c text, contar boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare k mkt_com_cortos;
begin
  select * into k from mkt_com_cortos where codigo = c;
  if not found then return null; end if;
  if contar then insert into mkt_com_clics (empresa_id, campana_id, tipo, envio_id, codigo) values (k.empresa_id, k.campana_id, 'mensaje', k.envio_id, k.codigo); end if;
  return k.destino;
end $$;
revoke all on function public.mkt_com_corto(text, boolean) from public;
grant execute on function public.mkt_com_corto(text, boolean) to anon, authenticated;

-- ─────────────────────────────── altas y bajas (desde el webhook o el repaso periódico; solo la función con service role)
-- tels: teléfonos (solo dígitos). accion: add | remove (otras se ignoran).
create or replace function public.mkt_com_participantes(eid uuid, p_jid text, accion text, tels text[], cuando timestamptz default now(), aproximado boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  g mkt_com_grupos; c mkt_com_campanas; a mkt_com_ajustes; t text; pid uuid; env uuid; cl bigint; enl uuid; antes text; n int := 0;
  auto jsonb; h jsonb; tp int;
begin
  select * into g from mkt_com_grupos where empresa_id = eid and jid = p_jid;
  if not found or g.campana_id is null then return 0; end if;   -- grupo no vinculado a ninguna campaña
  select * into c from mkt_com_campanas where id = g.campana_id;
  a := mkt_com_ajustes_de(eid);
  auto := a.auto || coalesce(c.auto, '{}');
  foreach t in array coalesce(tels, '{}') loop
    t := regexp_replace(coalesce(t, ''), '[^0-9a-z:]', '', 'g');
    continue when length(t) < 6;
    if accion = 'add' then
      if exists (select 1 from mkt_com_miembros where grupo_id = g.id and tel = t and baja_at is null) then continue; end if;
      pid := null;
      if t ~ '^\d+$' then
        select id into pid from mkt_personas where empresa_id = eid and tel9 = right(t, 9) limit 1;
        if pid is null then pid := mkt_crm_persona(eid, null, null, '+' || t, null, null, cuando); end if;
        if coalesce((auto->'entrar'->>'marcar')::boolean, true) and pid is not null then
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
      n := n + 1;
    elsif accion = 'remove' then
      update mkt_com_miembros set baja_at = cuando where grupo_id = g.id and tel = t and baja_at is null returning persona_id into pid;
      if not found then
        if t ~ '^\d+$' then select id into pid from mkt_personas where empresa_id = eid and tel9 = right(t, 9) limit 1; end if;
      end if;
      -- Atribución: último envío a este grupo dentro de la ventana.
      select q.envio_id into env from mkt_com_cola q where q.grupo_id = g.id and q.estado = 'enviado'
        and q.enviado_at between cuando - make_interval(mins => a.ventana_baja_min) and cuando order by q.enviado_at desc limit 1;
      -- Hito que aún no había llegado (para el rescate).
      antes := null;
      if coalesce(auto->'salir'->>'antes_de', '') <> '' then
        select x->>'nombre' into antes from jsonb_array_elements(c.hitos) x
         where x->>'k' = auto->'salir'->>'antes_de' and nullif(x->>'at', '')::timestamptz > cuando limit 1;
      end if;
      insert into mkt_com_eventos (empresa_id, campana_id, grupo_id, tel, persona_id, tipo, at, aprox, envio_id, antes_de) values (eid, c.id, g.id, t, pid, 'baja', cuando, aproximado, env, antes);
      update mkt_com_grupos set miembros = greatest(miembros - 1, 0), lleno_at = null where id = g.id;
      if pid is not null then
        update mkt_personas set com_en_grupo = exists (select 1 from mkt_com_miembros m where m.persona_id = pid and m.baja_at is null), com_baja_at = cuando where id = pid;
        -- Acción configurable al salir: etiqueta (p. ej. «rescate-email»), solo si se fue antes del hito elegido (si hay).
        if auto->'salir'->>'accion' = 'etiqueta' and coalesce(auto->'salir'->>'etiqueta', '') <> ''
           and (coalesce(auto->'salir'->>'antes_de', '') = '' or antes is not null) then
          update mkt_personas set etiquetas = array(select distinct unnest(etiquetas || array[auto->'salir'->>'etiqueta'])) where id = pid;
        end if;
      end if;
      n := n + 1;
    end if;
  end loop;
  -- Grupo lleno → la rotación pasa al siguiente (lo hace mkt_com_rotar por miembros < tope); se apunta cuándo.
  tp := mkt_com_tope(c);
  update mkt_com_grupos set lleno_at = coalesce(lleno_at, now()) where id = g.id and miembros >= tp;
  if found and not exists (select 1 from mkt_com_log where empresa_id = eid and tipo = 'rotador' and datos->>'grupo' = g.id::text and at > now() - interval '6 hours') then
    perform mkt_com_log_add(eid, 'aviso', 'rotador', format('«%s» ha llegado al tope (%s). El enlace pasa al siguiente grupo.', coalesce(g.nombre, g.jid), tp), jsonb_build_object('campana', c.id, 'grupo', g.id));
  end if;
  return n;
end $$;
revoke all on function public.mkt_com_participantes(uuid, text, text, text[], timestamptz, boolean) from public, anon, authenticated;

-- ─────────────────────────────── métricas de una campaña (para la tarjeta, el embudo y la congelación)
create or replace function public.mkt_com_metricas_int(cid uuid, hasta timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c mkt_com_campanas; r jsonb; hs timestamptz := coalesce(hasta, now());
  clics int; entradas int; bajas int; activos int; iniciales int; clics_msg int; agendas int; ventas int; importe numeric;
begin
  select * into c from mkt_com_campanas where id = cid;
  if not found then return null; end if;
  if c.congelada_at is not null and c.congelado is not null and hasta is null then return c.congelado || jsonb_build_object('congelada', true); end if;
  select count(*) into clics from mkt_com_clics where campana_id = cid and tipo = 'entrada' and at <= hs;
  select count(*) into clics_msg from mkt_com_clics where campana_id = cid and tipo = 'mensaje' and at <= hs;
  select count(*) filter (where tipo = 'alta'), count(*) filter (where tipo = 'baja') into entradas, bajas from mkt_com_eventos where campana_id = cid and at <= hs;
  select coalesce(sum(miembros), 0) into activos from mkt_com_grupos where campana_id = cid;
  select count(*) into iniciales from mkt_com_miembros m join mkt_com_grupos g on g.id = m.grupo_id where g.campana_id = cid and m.alta_at is null;
  -- Agendas y ventas de quienes entraron en la campaña (por persona; cruzada por teléfono/email en el CRM).
  with p as (select distinct e.persona_id, min(e.at) as alta from mkt_com_eventos e where e.campana_id = cid and e.tipo = 'alta' and e.persona_id is not null and e.at <= hs group by e.persona_id),
  pe as (select p.persona_id, p.alta, x.email, x.tel9, x.venta_at, x.importe from p join mkt_personas x on x.id = p.persona_id)
  select (select count(distinct pe.persona_id) from pe where exists (select 1 from mkt_citas ci where ci.empresa_id = c.empresa_id and ci.created_at >= pe.alta and ci.created_at <= hs
            and ((pe.tel9 is not null and right(regexp_replace(coalesce(ci.telefono, ''), '\D', '', 'g'), 9) = pe.tel9) or (pe.email is not null and lower(ci.email) = lower(pe.email))))),
         (select count(*) from pe where pe.venta_at >= pe.alta and pe.venta_at <= hs),
         (select coalesce(sum(pe.importe), 0) from pe where pe.venta_at >= pe.alta and pe.venta_at <= hs)
    into agendas, ventas, importe;
  r := jsonb_build_object(
    'clics', clics, 'entradas', entradas, 'bajas', bajas, 'activos', activos, 'iniciales', iniciales,
    'clic_entrada', case when clics > 0 then round(entradas::numeric / clics, 4) end,
    'retencion', case when entradas + iniciales > 0 then round(activos::numeric / (entradas + iniciales), 4) end,
    'clics_mensajes', clics_msg, 'agendas', agendas, 'ventas', ventas, 'importe', importe,
    'grupos', (select count(*) from mkt_com_grupos where campana_id = cid),
    'huecos', (select coalesce(sum(greatest(mkt_com_tope(c) - miembros, 0)), 0) from mkt_com_grupos where campana_id = cid and invitacion is not null),
    'calculado_at', now());
  return r;
end $$;
revoke all on function public.mkt_com_metricas_int(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.mkt_com_metricas(eid uuid, cids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := '{}'; x uuid;
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin acceso'; end if;
  foreach x in array coalesce(cids, '{}') loop
    if exists (select 1 from mkt_com_campanas where id = x and empresa_id = eid) then r := r || jsonb_build_object(x::text, mkt_com_metricas_int(x)); end if;
  end loop;
  return r;
end $$;
revoke all on function public.mkt_com_metricas(uuid, uuid[]) from public, anon;
grant execute on function public.mkt_com_metricas(uuid, uuid[]) to authenticated;

-- Embudo completo, desglose por origen, rankings y evolución diaria de una campaña.
create or replace function public.mkt_com_embudo(eid uuid, cid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c mkt_com_campanas; base jsonb; act int;
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin acceso'; end if;
  select * into c from mkt_com_campanas where id = cid and empresa_id = eid;
  if not found then return null; end if;
  base := mkt_com_metricas_int(cid);
  act := greatest(coalesce((base->>'activos')::int, 0), 1);
  return jsonb_build_object(
    'metricas', base,
    'hitos', coalesce((select jsonb_agg(jsonb_build_object('hito', s.hito, 'nombre', s.nombre, 'at', s.at, 'activos', s.activos, 'entradas', s.entradas, 'bajas', s.bajas, 'retencion', s.retencion) order by s.at)
                       from mkt_com_snapshots s where s.campana_id = cid), '[]'),
    'origenes', coalesce((select jsonb_agg(o) from (
        select coalesce(e.origen, 'Enlace principal') as origen,
               count(k.id) filter (where k.tipo = 'entrada') as clics,
               (select count(*) from mkt_com_eventos ev where ev.campana_id = cid and ev.tipo = 'alta' and ev.enlace_id is not distinct from e.id) as entradas
          from mkt_com_enlaces e full join (select * from mkt_com_clics where campana_id = cid and tipo = 'entrada') k on k.enlace_id = e.id
         where e.id is null or e.campana_id = cid
         group by e.id, e.origen) o), '[]'),
    'envios', coalesce((select jsonb_agg(x order by x.programado_at desc nulls last) from (
        select v.id, v.tipo, left(coalesce(v.texto, ''), 160) as texto, v.programado_at, v.estado, v.motivo,
               (select count(*) from mkt_com_cola q where q.envio_id = v.id and q.campana_id = cid and q.estado = 'enviado') as entregados,
               (select count(*) from mkt_com_cola q where q.envio_id = v.id and q.campana_id = cid and q.estado in ('fallido','revisar')) as fallidos,
               (select count(*) from mkt_com_clics k where k.envio_id = v.id and k.campana_id = cid) as clics,
               (select count(*) from mkt_com_eventos ev where ev.envio_id = v.id and ev.campana_id = cid) as bajas,
               (select coalesce(sum(g.miembros), 0) from mkt_com_grupos g where g.campana_id = cid) as miembros
          from mkt_com_envios v where cid = any(v.campanas) and v.estado <> 'borrador' limit 300) x), '[]'),
    'top_ctr', coalesce((select jsonb_agg(x) from (
        select v.id, left(coalesce(v.texto, ''), 120) as texto, v.tipo, v.programado_at,
               round((select count(*) from mkt_com_clics k where k.envio_id = v.id and k.campana_id = cid)::numeric / act, 4) as ctr
          from mkt_com_envios v where cid = any(v.campanas) and v.estado in ('enviado','con_fallos') order by 5 desc limit 10) x), '[]'),
    'top_bajas', coalesce((select jsonb_agg(x) from (
        select v.id, left(coalesce(v.texto, ''), 120) as texto, v.tipo, v.programado_at,
               (select count(*) from mkt_com_eventos ev where ev.envio_id = v.id and ev.campana_id = cid) as bajas,
               round((select count(*) from mkt_com_eventos ev where ev.envio_id = v.id and ev.campana_id = cid)::numeric / act, 4) as tasa
          from mkt_com_envios v where cid = any(v.campanas) and v.estado in ('enviado','con_fallos') order by 5 desc limit 10) x), '[]'),
    'dias', coalesce((select jsonb_agg(d order by d.dia) from (
        select date_trunc('day', at)::date as dia, count(*) filter (where tipo = 'alta') as altas, count(*) filter (where tipo = 'baja') as bajas
          from mkt_com_eventos where campana_id = cid group by 1) d), '[]'),
    'iniciales', (base->>'iniciales')::int
  );
end $$;
revoke all on function public.mkt_com_embudo(uuid, uuid) from public, anon;
grant execute on function public.mkt_com_embudo(uuid, uuid) to authenticated;

-- ─────────────────────────────── foto de métricas en cada hito (la toma el cron al llegar la hora)
create or replace function public.mkt_com_snapshots_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare c mkt_com_campanas; h jsonb; m jsonb; n int := 0;
begin
  for c in select * from mkt_com_campanas where estado in ('activa','pausada') and congelada_at is null and jsonb_array_length(hitos) > 0 loop
    for h in select * from jsonb_array_elements(c.hitos) loop
      continue when nullif(h->>'at', '') is null or (h->>'at')::timestamptz > now() or (h->>'at')::timestamptz < now() - interval '1 day';
      continue when exists (select 1 from mkt_com_snapshots where campana_id = c.id and hito = h->>'k');
      m := mkt_com_metricas_int(c.id);
      insert into mkt_com_snapshots (empresa_id, campana_id, hito, nombre, at, activos, entradas, bajas, retencion)
      values (c.empresa_id, c.id, h->>'k', coalesce(nullif(h->>'nombre', ''), h->>'k'), now(), (m->>'activos')::int, (m->>'entradas')::int, (m->>'bajas')::int, (m->>'retencion')::numeric)
      on conflict (campana_id, hito) do nothing;
      perform mkt_com_log_add(c.empresa_id, 'info', 'snapshot', format('«%s» · %s: %s activos, retención %s %%', c.nombre, coalesce(nullif(h->>'nombre', ''), h->>'k'), m->>'activos', coalesce(round((m->>'retencion')::numeric * 100)::text, '—')), jsonb_build_object('campana', c.id, 'hito', h->>'k'));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function public.mkt_com_snapshots_tick() from public, anon, authenticated;

-- ─────────────────────────────── secuencia: la hora de cada envío de plantilla sigue a su hito
-- Al cambiar los hitos de una campaña, los envíos pendientes que dependen de ellos se recolocan solos.
create or replace function public.mkt_com_recolocar() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.hitos is distinct from old.hitos then
    update mkt_com_envios v set programado_at = (h->>'at')::timestamptz + make_interval(mins => coalesce(v.offset_min, 0))
      from jsonb_array_elements(new.hitos) h
     where v.estado = 'programado' and v.campanas = array[new.id] and v.hito = h->>'k' and nullif(h->>'at', '') is not null;
  end if;
  return new;
end $$;
create or replace trigger mkt_com_recolocar after update of hitos on public.mkt_com_campanas for each row execute function public.mkt_com_recolocar();

-- Genera la secuencia de una campaña a partir de su plantilla (cancela la anterior pendiente y la rehace).
create or replace function public.mkt_com_generar_secuencia(eid uuid, cid uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare c mkt_com_campanas; p mkt_com_plantillas; m jsonb; h jsonb; n int := 0; cuando timestamptz;
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin acceso'; end if;
  select * into c from mkt_com_campanas where id = cid and empresa_id = eid;
  if c.plantilla_id is null then raise exception 'La campaña no tiene plantilla'; end if;
  select * into p from mkt_com_plantillas where id = c.plantilla_id;
  update mkt_com_envios set estado = 'cancelado' where campanas = array[cid] and motivo = 'secuencia' and estado in ('programado','borrador');
  for m in select * from jsonb_array_elements(p.mensajes) loop
    select x into h from jsonb_array_elements(c.hitos) x where x->>'k' = m->>'hito' limit 1;
    cuando := case when nullif(h->>'at', '') is null then null else (h->>'at')::timestamptz + make_interval(mins => coalesce((m->>'offset_min')::int, 0)) end;
    continue when cuando is not null and cuando < now();     -- lo que ya pasó no se manda
    insert into mkt_com_envios (empresa_id, campanas, tipo, texto, media_ruta, mime, programado_at, hito, offset_min, plantilla_msg, motivo, estado, creado_por)
    values (eid, array[cid], coalesce(m->>'tipo', 'texto'), m->>'texto', nullif(m->>'media_ruta', ''), nullif(m->>'mime', ''), cuando, m->>'hito', coalesce((m->>'offset_min')::int, 0), m->>'id', 'secuencia',
            case when cuando is null then 'borrador' else 'programado' end, auth.uid());
    n := n + 1;
  end loop;
  perform mkt_com_log_add(eid, 'info', 'envio', format('Secuencia de «%s» generada desde «%s»: %s mensajes.', c.nombre, p.nombre, n), jsonb_build_object('campana', cid));
  return n;
end $$;
revoke all on function public.mkt_com_generar_secuencia(uuid, uuid) from public, anon;
grant execute on function public.mkt_com_generar_secuencia(uuid, uuid) to authenticated;

-- ─────────────────────────────── cola: tomar el siguiente mensaje (uno a la vez, sin carreras)
create or replace function public.mkt_com_tomar() returns public.mkt_com_cola
language plpgsql security definer set search_path = public as $$
declare q mkt_com_cola; a mkt_com_ajustes; recientes int;
begin
  -- Los que se quedaron «enviando» más de 5 min: no se reenvían (podrían haber salido); quedan para revisar y se avisa.
  for q in update mkt_com_cola set estado = 'revisar', error = 'Se cortó a mitad de envío: compruébalo en el grupo antes de reenviar'
            where estado = 'enviando' and tomado_at < now() - interval '5 minutes' returning * loop
    perform mkt_com_log_add(q.empresa_id, 'error', 'fallo', 'Un envío se cortó a mitad: revísalo en el grupo (no se reenvía para no duplicarlo).', jsonb_build_object('cola', q.id, 'envio', q.envio_id));
  end loop;
  for q in select * from mkt_com_cola where estado = 'pendiente' and proximo_at <= now() order by proximo_at, id for update skip locked loop
    a := mkt_com_ajustes_de(q.empresa_id);
    select count(*) into recientes from mkt_com_cola where empresa_id = q.empresa_id and numero is not distinct from q.numero and estado in ('enviado','enviando') and coalesce(enviado_at, tomado_at) > now() - interval '1 minute';
    continue when recientes >= greatest(a.max_por_minuto, 1);
    update mkt_com_cola set estado = 'enviando', tomado_at = now(), intentos = intentos + 1 where id = q.id returning * into q;
    return q;
  end loop;
  return null;
end $$;
revoke all on function public.mkt_com_tomar() from public, anon, authenticated;

-- Cierra los envíos cuya cola ha terminado.
create or replace function public.mkt_com_cerrar_envios() returns void language sql security definer set search_path = public as $$
  update mkt_com_envios v set
    enviados = s.ok, fallidos = s.ko,
    estado = case when s.pend > 0 then 'enviando' when s.ko > 0 then 'con_fallos' else 'enviado' end,
    terminado_at = case when s.pend = 0 then coalesce(v.terminado_at, now()) end
  from (select envio_id, count(*) filter (where estado = 'enviado') ok, count(*) filter (where estado in ('fallido','revisar')) ko,
               count(*) filter (where estado in ('pendiente','enviando')) pend
          from mkt_com_cola group by envio_id) s
  where s.envio_id = v.id and v.estado = 'enviando';
$$;
revoke all on function public.mkt_com_cerrar_envios() from public, anon, authenticated;

-- ─────────────────────────────── mover grupos entre campañas (congelar métricas de la de origen)
-- Solo la parte de datos; renombrar/descripción/mensaje de transición los hace la función mkt-comunidades.
create or replace function public.mkt_com_mover_int(eid uuid, grupos uuid[], destino uuid, congelar boolean, trans jsonb, uid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare origenes uuid[]; o uuid; d mkt_com_campanas; g mkt_com_grupos; ord int;
begin
  select * into d from mkt_com_campanas where id = destino and empresa_id = eid;
  if not found then raise exception 'Campaña de destino no encontrada'; end if;
  select array_agg(distinct campana_id) into origenes from mkt_com_grupos where id = any(grupos) and empresa_id = eid and campana_id is not null and campana_id <> destino;
  -- Congelar primero: la foto queda con sus grupos dentro (no se contaminan los datos de esa edición).
  if congelar then
    foreach o in array coalesce(origenes, '{}') loop
      update mkt_com_campanas set congelado = mkt_com_metricas_int(o), congelada_at = now() where id = o and congelada_at is null;
      perform mkt_com_log_add(eid, 'info', 'movimiento', format('Métricas de «%s» congeladas al mover sus grupos.', (select nombre from mkt_com_campanas where id = o)), jsonb_build_object('campana', o));
    end loop;
  end if;
  select coalesce(max(orden), 0) into ord from mkt_com_grupos where campana_id = destino;
  for g in select * from mkt_com_grupos where id = any(grupos) and empresa_id = eid order by orden loop
    ord := ord + 1;
    update mkt_com_grupos set campana_id = destino, orden = ord, vinculado_at = now() where id = g.id;
    insert into mkt_com_movimientos (empresa_id, grupo_id, de, a, transicion, por) values (eid, g.id, g.campana_id, destino, coalesce(trans, '{}'), uid);
    perform mkt_com_log_add(eid, 'info', 'movimiento', format('«%s» movido a «%s».', coalesce(g.nombre, g.jid), d.nombre), jsonb_build_object('grupo', g.id, 'de', g.campana_id, 'a', destino));
  end loop;
  -- Las personas activas de esos grupos pasan a la campaña nueva.
  update mkt_personas p set com_campana_id = destino from mkt_com_miembros m where m.grupo_id = any(grupos) and m.baja_at is null and m.persona_id = p.id;
  return jsonb_build_object('movidos', coalesce(array_length(grupos, 1), 0), 'congeladas', coalesce(origenes, '{}'));
end $$;
revoke all on function public.mkt_com_mover_int(uuid, uuid[], uuid, boolean, jsonb, uuid) from public, anon, authenticated;

-- ─────────────────────────────── cron: cada minuto
-- 1) fotos de hitos (SQL)  2) si hay envíos que tocan, cola pendiente, o toca comprobar números (cada 5 min) → llama a la función.
--    La comprobación de números repasa también los miembros de los grupos cada 10 min (altas/bajas aunque falte el webhook).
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
  then return; end if;
  req := net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-comunidades?accion=tick',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
  insert into mkt_config (clave, valor) values ('com_tick_req', req::text), ('com_tick_at', now()::text) on conflict (clave) do update set valor = excluded.valor;
end $$;
revoke all on function public.mkt_com_tick() from public, anon, authenticated;

-- cron.schedule con un nombre que ya existe actualiza ese trabajo (no se duplica).
select cron.schedule('mkt-com-tick', '* * * * *', 'select public.mkt_com_tick()');
