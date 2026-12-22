-- Emails masivos con Amazon SES: contactos, listas, campañas, cola con cupo diario (calentamiento del dominio),
-- bajas con un clic, rebotes y quejas. Amazon solo entrega; todo lo demás vive aquí. Envía la función mkt-emails.
--
-- Reglas de entregabilidad que se cumplen en la base de datos (no dependen de la pantalla):
--  · Nunca se manda a quien se dio de baja, rebotó o marcó spam (se mira al llenar la cola y otra vez al enviar).
--  · Cada contacto recibe una campaña una sola vez (único campaña + contacto).
--  · El cupo del día sube poco a poco y solo si el día anterior fue bien.
--  · Si los rebotes o las quejas se disparan, los envíos se paran solos.

-- ─────────────────────────────── ajustes por empresa
create table if not exists public.mkt_em_ajustes (
  empresa_id uuid primary key references public.mkt_empresas(id) on delete cascade,
  dominio text,                                    -- subdominio desde el que se envía (p. ej. news.fitmanpower.com)
  remitente text not null default '',              -- nombre que se ve
  usuario text not null default 'hola',            -- parte de delante de la @
  responder_a text,
  direccion text not null default '',              -- empresa y dirección postal del pie (obligatoria por ley)
  base_url text not null default 'https://team.fitmanpower.com',
  objetivo integer not null default 10000 check (objetivo between 50 and 1000000),   -- emails al día a los que se quiere llegar
  calentar boolean not null default true,
  hora_desde integer not null default 9 check (hora_desde between 0 and 23),
  hora_hasta integer not null default 21 check (hora_hasta between 1 and 24),
  listo boolean not null default false,            -- dominio verificado y Amazon da permiso (lo pone la función)
  ses jsonb not null default '{}',                 -- último estado leído de Amazon (sin claves)
  tema text,                                       -- canal de Amazon (SNS) por el que llegan rebotes y quejas
  avisos_ok boolean not null default false,        -- el canal está confirmado
  pausado_motivo text,
  salud_desde timestamptz not null default now(),  -- los rebotes y quejas se cuentan desde aquí (se mueve al reanudar)
  updated_at timestamptz not null default now()
);

-- ─────────────────────────────── listas y contactos
create table if not exists public.mkt_em_listas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  formularios uuid[] not null default '{}',        -- quien complete estos formularios entra solo
  created_at timestamptz not null default now()
);
create index if not exists mkt_em_listas_emp on public.mkt_em_listas (empresa_id);

create table if not exists public.mkt_em_contactos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  email text not null check (email = lower(email)),
  nombre text,
  estado text not null default 'activo' check (estado in ('activo','baja','rebote','queja')),
  estado_at timestamptz,
  motivo text,
  listas uuid[] not null default '{}',
  origen text,                                     -- de dónde salió (para poder demostrar el permiso)
  token uuid not null default gen_random_uuid() unique,   -- enlace de baja
  suaves integer not null default 0,               -- rebotes temporales seguidos
  enviado_at timestamptz,
  abierto_at timestamptz,
  clic_at timestamptz,
  created_at timestamptz not null default now(),
  unique (empresa_id, email)
);
create index if not exists mkt_em_contactos_listas on public.mkt_em_contactos using gin (listas);
create index if not exists mkt_em_contactos_estado on public.mkt_em_contactos (empresa_id, estado, created_at desc);

-- ─────────────────────────────── campañas y cola
create table if not exists public.mkt_em_campanas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  asunto text not null default '',
  previo text not null default '',                 -- texto que se ve junto al asunto
  bloques jsonb not null default '[]',
  listas uuid[] not null default '{}',
  segmento text not null default 'todos' check (segmento in ('todos','activos')),   -- activos = abrió o hizo clic en 90 días, o es nuevo (30 días)
  estado text not null default 'borrador' check (estado in ('borrador','programada','enviando','pausada','enviada','cancelada')),
  programada_at timestamptz,
  enlaces text[],                                  -- destino de cada enlace (el clic pasa por /ec/…)
  total integer not null default 0,
  enviados integer not null default 0,
  entregados integer not null default 0,
  abiertos integer not null default 0,
  clics integer not null default 0,
  rebotes integer not null default 0,
  quejas integer not null default 0,
  bajas integer not null default 0,
  fallidos integer not null default 0,
  whatsapps integer not null default 0,            -- personas que nos escribieron por WhatsApp desde este email
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  terminada_at timestamptz
);
create index if not exists mkt_em_campanas_emp on public.mkt_em_campanas (empresa_id, created_at desc);

create table if not exists public.mkt_em_cola (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid not null references public.mkt_em_campanas(id) on delete cascade,
  contacto_id uuid not null references public.mkt_em_contactos(id) on delete cascade,
  token uuid not null default gen_random_uuid() unique,
  estado text not null default 'pendiente' check (estado in ('pendiente','enviando','enviado','fallido','revisar','omitido')),
  prioridad smallint not null default 0,           -- primero quien abre: así el dominio coge buena fama antes
  intentos integer not null default 0,
  proximo_at timestamptz not null default now(),
  tomado_at timestamptz,
  enviado_at timestamptz,
  mid text,
  entregado_at timestamptz,
  abierto_at timestamptz,
  clic_at timestamptz,
  rebote_at timestamptz,
  rebote text,                                     -- duro | suave
  queja_at timestamptz,
  baja_at timestamptz,
  clicados integer[] not null default '{}',        -- qué enlaces ha pulsado
  codigo text unique,                              -- «(ref k7m2qxa)» del mensaje de WhatsApp: dice quién nos escribe
  wa_clic_at timestamptz,                          -- pulsó un enlace de WhatsApp
  wa_at timestamptz,                               -- y nos escribió
  persona_id uuid,                                 -- su ficha del CRM, cuando nos escribe
  error text,
  unique (campana_id, contacto_id)
);
create index if not exists mkt_em_cola_pend on public.mkt_em_cola (empresa_id, prioridad desc, id) where estado = 'pendiente';
create index if not exists mkt_em_cola_enviando on public.mkt_em_cola (tomado_at) where estado = 'enviando';
create index if not exists mkt_em_cola_enviado on public.mkt_em_cola (empresa_id, enviado_at) where enviado_at is not null;
create index if not exists mkt_em_cola_contacto on public.mkt_em_cola (contacto_id);

create table if not exists public.mkt_em_clics (
  campana_id uuid not null references public.mkt_em_campanas(id) on delete cascade,
  n integer not null,
  clics integer not null default 0,
  primary key (campana_id, n)
);

create table if not exists public.mkt_em_dias (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  dia date not null,
  cupo integer not null,
  enviados integer not null default 0,
  rebotes integer not null default 0,
  quejas integer not null default 0,
  primary key (empresa_id, dia)
);

-- ─────────────────────────────── permisos
alter table public.mkt_em_ajustes enable row level security;
alter table public.mkt_em_listas enable row level security;
alter table public.mkt_em_contactos enable row level security;
alter table public.mkt_em_campanas enable row level security;
alter table public.mkt_em_cola enable row level security;
alter table public.mkt_em_clics enable row level security;
alter table public.mkt_em_dias enable row level security;
create policy leer on public.mkt_em_ajustes for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy leer on public.mkt_em_listas for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy crear on public.mkt_em_listas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_em_listas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy leer on public.mkt_em_contactos for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy leer on public.mkt_em_campanas for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy crear on public.mkt_em_campanas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true) and estado = 'borrador');
-- Solo se edita en borrador; los cambios de estado van por mkt_em_programar y mkt_em_accion.
create policy editar on public.mkt_em_campanas for update to authenticated
  using (public.mkt_es_miembro(empresa_id, true) and estado = 'borrador') with check (public.mkt_es_miembro(empresa_id, true) and estado = 'borrador');
create policy borrar on public.mkt_em_campanas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true) and estado = 'borrador');
create policy leer on public.mkt_em_cola for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy leer on public.mkt_em_clics for select to authenticated using (campana_id in (select id from public.mkt_em_campanas));
create policy leer on public.mkt_em_dias for select to authenticated using (public.mkt_es_miembro(empresa_id));
-- Los contadores y los enlaces no se tocan desde el navegador; el token de baja no se enseña.
revoke insert, update on public.mkt_em_campanas from authenticated, anon;
grant insert (empresa_id, nombre, asunto, previo, bloques, listas, segmento) on public.mkt_em_campanas to authenticated;
grant update (nombre, asunto, previo, bloques, listas, segmento, updated_at) on public.mkt_em_campanas to authenticated;
revoke select on public.mkt_em_contactos from authenticated, anon;
grant select (id, empresa_id, email, nombre, estado, estado_at, motivo, listas, origen, suaves, enviado_at, abierto_at, clic_at, created_at) on public.mkt_em_contactos to authenticated;
revoke select on public.mkt_em_cola from authenticated, anon;
grant select (id, empresa_id, campana_id, contacto_id, estado, enviado_at, entregado_at, abierto_at, clic_at, rebote_at, rebote, queja_at, baja_at, clicados, wa_clic_at, wa_at, persona_id, error) on public.mkt_em_cola to authenticated;

create or replace function public.mkt_em_email_ok(e text) returns boolean language sql immutable as $$
  select e ~ '^[a-z0-9._%+''-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$' and length(e) <= 254 and e !~ '\.\.' and e !~ '(^\.|\.@)';
$$;

-- ─────────────────────────────── contactos: importar, cambiar, quitar
-- filas = [{email, nombre}]. No reactiva a nadie: quien se dio de baja, rebotó o se quejó se queda como está.
create or replace function public.mkt_em_importar(eid uuid, lista uuid, filas jsonb, p_origen text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tot int; buenos int; nuevos int; excl int;
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  if not exists (select 1 from mkt_em_listas where id = lista and empresa_id = eid) then raise exception 'Lista no encontrada'; end if;
  if jsonb_typeof(filas) <> 'array' or jsonb_array_length(filas) > 5000 then raise exception 'Máximo 5.000 filas por tanda'; end if;
  if coalesce(trim(p_origen), '') = '' then raise exception 'Falta de dónde salen los contactos'; end if;
  tot := jsonb_array_length(filas);
  with f as (
    select distinct on (e) e, nullif(left(trim(x->>'nombre'), 120), '') n
    from (select x, lower(trim(x->>'email')) e from jsonb_array_elements(filas) x) y where mkt_em_email_ok(e) order by e
  ), ins as (
    insert into mkt_em_contactos as c (empresa_id, email, nombre, listas, origen)
    select eid, e, n, array[lista], left(trim(p_origen), 200) from f
    on conflict (empresa_id, email) do update set
      nombre = coalesce(c.nombre, excluded.nombre),
      listas = case when lista = any(c.listas) then c.listas else c.listas || lista end
    returning (xmax = 0) nuevo, estado
  )
  select count(*), count(*) filter (where nuevo), count(*) filter (where estado <> 'activo') into buenos, nuevos, excl from ins;
  return jsonb_build_object('recibidos', tot, 'validos', buenos, 'nuevos', nuevos, 'excluidos', excl);
end $$;

-- accion: quitar_lista | baja | reactivar (solo quien se dio de baja; nunca rebotes ni quejas)
create or replace function public.mkt_em_contacto_accion(eid uuid, ids uuid[], accion text, lista uuid default null) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  if accion = 'quitar_lista' then
    update mkt_em_contactos set listas = array_remove(listas, lista) where empresa_id = eid and id = any(ids);
  elsif accion = 'baja' then
    update mkt_em_contactos set estado = 'baja', estado_at = now(), motivo = 'A mano' where empresa_id = eid and id = any(ids) and estado = 'activo';
  elsif accion = 'reactivar' then
    update mkt_em_contactos set estado = 'activo', estado_at = now(), motivo = 'Reactivado a mano' where empresa_id = eid and id = any(ids) and estado = 'baja';
  else raise exception 'Acción no válida'; end if;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.mkt_em_borrar_lista(eid uuid, lista uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  if exists (select 1 from mkt_em_campanas where empresa_id = eid and lista = any(listas) and estado in ('programada','enviando','pausada')) then
    raise exception 'Hay una campaña en marcha con esta lista';
  end if;
  update mkt_em_contactos set listas = array_remove(listas, lista) where empresa_id = eid and lista = any(listas);
  update mkt_em_campanas set listas = array_remove(listas, lista) where empresa_id = eid and lista = any(listas) and estado = 'borrador';
  delete from mkt_em_listas where id = lista and empresa_id = eid;
end $$;

-- Quien completa un formulario enlazado a una lista entra en ella. Un fallo aquí nunca rompe el formulario.
create or replace function public.mkt_em_de_formulario() returns trigger
language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(new.email)); ls uuid[];
begin
  if new.completada_at is null or not coalesce(mkt_em_email_ok(e), false) then return new; end if;
  if tg_op = 'UPDATE' and old.completada_at is not null and old.email is not distinct from new.email then return new; end if;
  select array_agg(id) into ls from mkt_em_listas where empresa_id = new.empresa_id and new.formulario_id = any(formularios);
  if ls is null then return new; end if;
  insert into mkt_em_contactos as c (empresa_id, email, nombre, listas, origen)
  values (new.empresa_id, e, nullif(trim(new.nombre), ''), ls, 'Formulario: ' || coalesce((select nombre from mkt_frm_formularios where id = new.formulario_id), ''))
  on conflict (empresa_id, email) do update set nombre = coalesce(c.nombre, excluded.nombre),
    listas = (select array_agg(distinct x) from unnest(c.listas || excluded.listas) x);
  return new;
exception when others then raise warning 'mkt_em_de_formulario: %', sqlerrm; return new;
end $$;
drop trigger if exists mkt_em_de_formulario on public.mkt_frm_respuestas;
create trigger mkt_em_de_formulario after insert or update of completada_at, email on public.mkt_frm_respuestas
  for each row execute function public.mkt_em_de_formulario();

-- ─────────────────────────────── a quién llega una campaña
create or replace function public.mkt_em_destinatarios(eid uuid, ls uuid[], seg text) returns setof public.mkt_em_contactos
language sql stable security definer set search_path = public as $$
  select * from mkt_em_contactos c
  where c.empresa_id = eid and c.estado = 'activo' and c.listas && ls
    and (seg <> 'activos' or greatest(c.abierto_at, c.clic_at) > now() - interval '90 days' or c.created_at > now() - interval '30 days');
$$;
create or replace function public.mkt_em_contar(eid uuid, ls uuid[], seg text) returns integer
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin permiso'; end if;
  return (select count(*) from mkt_em_destinatarios(eid, ls, seg));
end $$;
-- Números de cada lista: total y a cuántos se les puede escribir.
create or replace function public.mkt_em_listas_cuenta(eid uuid) returns table (lista uuid, total bigint, activos bigint)
language sql stable security definer set search_path = public as $$
  select l, count(*), count(*) filter (where c.estado = 'activo') from mkt_em_contactos c, unnest(c.listas) l
  where c.empresa_id = eid and mkt_es_miembro(eid) group by l;
$$;

-- ─────────────────────────────── cupo del día (calentamiento)
-- Primer día 200. Cada día que se usa al menos el 60 % del cupo y va bien, sube un 35 % hasta el objetivo (unos 13 días de envío hasta 10.000).
-- Si el último día fue mal (rebotes > 3 % o quejas > 0,1 %), baja a la mitad. Tras 30 días sin enviar, se vuelve a la mitad.
create or replace function public.mkt_em_cupo(eid uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
declare a mkt_em_ajustes; d mkt_em_dias; hoy date := (now() at time zone 'Europe/Madrid')::date; c int; tope int;
begin
  select * into a from mkt_em_ajustes where empresa_id = eid;
  if not found then return 0; end if;
  tope := least(a.objetivo, coalesce((a.ses->>'max24')::numeric, a.objetivo)::int);
  if not a.calentar then return tope; end if;
  select cupo into c from mkt_em_dias where empresa_id = eid and dia = hoy;
  if found then return least(c, tope); end if;
  select * into d from mkt_em_dias where empresa_id = eid and enviados > 0 and dia < hoy order by dia desc limit 1;
  if not found then return least(200, tope); end if;
  if d.dia < hoy - 30 or (d.enviados >= 100 and (d.rebotes > d.enviados * 0.03 or (d.quejas >= 2 and d.quejas > d.enviados * 0.001))) then
    return least(greatest(200, d.cupo / 2), tope);
  end if;
  if d.enviados >= d.cupo * 0.6 then return least(ceil(d.cupo * 1.35)::int, tope); end if;
  return least(d.cupo, tope);
end $$;

-- Cuántos emails se pueden mandar ahora mismo.
create or replace function public.mkt_em_hueco(eid uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
declare a mkt_em_ajustes; h int := extract(hour from now() at time zone 'Europe/Madrid');
begin
  select * into a from mkt_em_ajustes where empresa_id = eid;
  if not found or not a.listo or a.pausado_motivo is not null or h < a.hora_desde or h >= a.hora_hasta then return 0; end if;
  return greatest(0, mkt_em_cupo(eid) - coalesce((select enviados from mkt_em_dias where empresa_id = eid and dia = (now() at time zone 'Europe/Madrid')::date), 0));
end $$;

-- ─────────────────────────────── cola
-- La función llama a preparar con los enlaces ya sacados del contenido.
create or replace function public.mkt_em_preparar(cid uuid, urls text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare c mkt_em_campanas; n int;
begin
  select * into c from mkt_em_campanas where id = cid and estado = 'programada' for update;
  if not found then return 0; end if;
  insert into mkt_em_cola (empresa_id, campana_id, contacto_id, prioridad)
  select c.empresa_id, c.id, d.id, case when d.clic_at > now() - interval '60 days' then 3 when d.abierto_at > now() - interval '60 days' then 2 when d.enviado_at is null then 1 else 0 end
  from mkt_em_destinatarios(c.empresa_id, c.listas, c.segmento) d on conflict (campana_id, contacto_id) do nothing;
  get diagnostics n = row_count;
  update mkt_em_campanas set estado = 'enviando', enlaces = coalesce(urls, '{}'), total = n where id = cid;
  return n;
end $$;

-- Coge hasta n emails respetando cupo, horario, pausa y el estado del contacto. El cupo se descuenta aquí.
create or replace function public.mkt_em_tomar(eid uuid, n integer)
returns table (id bigint, campana_id uuid, token uuid, email text, nombre text, baja uuid, intentos integer)
language plpgsql security definer set search_path = public as $$
declare hoy date := (now() at time zone 'Europe/Madrid')::date; libres int; cup int; cogidos int;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_em' || eid::text));
  cup := mkt_em_cupo(eid);
  libres := least(n, mkt_em_hueco(eid));
  if libres <= 0 then return; end if;
  update mkt_em_cola q set estado = 'omitido', error = 'Ya no recibe emails (' || c.estado || ')'
    from mkt_em_contactos c, mkt_em_campanas k
    where q.empresa_id = eid and q.estado = 'pendiente' and c.id = q.contacto_id and k.id = q.campana_id and k.estado = 'enviando' and c.estado <> 'activo';
  return query
  with sel as (
    select q.id from mkt_em_cola q join mkt_em_campanas k on k.id = q.campana_id
    where q.empresa_id = eid and q.estado = 'pendiente' and q.proximo_at <= now() and k.estado = 'enviando'
    order by k.programada_at, q.prioridad desc, q.id limit libres for update of q skip locked
  ), up as (
    update mkt_em_cola q set estado = 'enviando', tomado_at = now(), intentos = q.intentos + 1 from sel where q.id = sel.id returning q.*
  )
  select up.id, up.campana_id, up.token, c.email, c.nombre, c.token, up.intentos from up join mkt_em_contactos c on c.id = up.contacto_id;
  get diagnostics cogidos = row_count;
  if cogidos > 0 then
    insert into mkt_em_dias as d (empresa_id, dia, cupo, enviados) values (eid, hoy, cup, cogidos)
    on conflict (empresa_id, dia) do update set enviados = d.enviados + cogidos;
  end if;
end $$;

-- Resultado de una tanda: [{id, e: enviado|fallido|pendiente|revisar, mid, error}]. «pendiente» = no salió, se reintenta y devuelve el cupo.
create or replace function public.mkt_em_resultado(eid uuid, filas jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare vueltos int;
begin
  update mkt_em_cola q set estado = x.e, mid = coalesce(x.mid, q.mid), error = left(x.error, 300),
    enviado_at = case when x.e = 'enviado' then now() else q.enviado_at end,
    proximo_at = case when x.e = 'pendiente' then now() + make_interval(mins => 2 * q.intentos) else q.proximo_at end
  from jsonb_to_recordset(filas) as x(id bigint, e text, mid text, error text) where q.id = x.id and q.empresa_id = eid;
  update mkt_em_contactos c set enviado_at = now() from mkt_em_cola q, jsonb_to_recordset(filas) as x(id bigint, e text)
    where q.id = x.id and x.e = 'enviado' and c.id = q.contacto_id;
  select count(*) into vueltos from jsonb_to_recordset(filas) as x(id bigint, e text) where x.e in ('pendiente', 'fallido');
  update mkt_em_dias set enviados = greatest(0, enviados - vueltos) where empresa_id = eid and dia = (now() at time zone 'Europe/Madrid')::date;
end $$;

-- ─────────────────────────────── avisos de Amazon (entregado, rebote, queja)
create or replace function public.mkt_em_evento(eid uuid, qid bigint, tipo text, detalle text) returns void
language plpgsql security definer set search_path = public as $$
declare q mkt_em_cola; a mkt_em_ajustes; env int; reb int; que int; hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  select * into q from mkt_em_cola where id = qid and empresa_id = eid for update;
  if not found then return; end if;
  if tipo = 'entregado' then
    if q.entregado_at is null then
      update mkt_em_cola set entregado_at = now() where id = qid;
      update mkt_em_contactos set suaves = 0 where id = q.contacto_id and suaves > 0;
    end if;
    return;
  elsif tipo in ('duro', 'suave') then
    if q.rebote_at is not null then return; end if;     -- Amazon puede repetir el aviso
    update mkt_em_cola set rebote_at = now(), rebote = tipo, error = left(detalle, 300) where id = qid;
    if tipo = 'duro' then
      update mkt_em_contactos set estado = 'rebote', estado_at = now(), motivo = left(detalle, 200) where id = q.contacto_id and estado in ('activo', 'baja');
      update mkt_em_dias set rebotes = rebotes + 1 where empresa_id = eid and dia = hoy;
    else  -- buzón lleno o servidor caído: a los 5 seguidos se deja de escribir
      update mkt_em_contactos set suaves = suaves + 1, estado = case when suaves >= 4 and estado = 'activo' then 'rebote' else estado end,
        estado_at = case when suaves >= 4 and estado = 'activo' then now() else estado_at end, motivo = case when suaves >= 4 and estado = 'activo' then 'Cinco rebotes temporales seguidos' else motivo end
        where id = q.contacto_id;
      return;
    end if;
  elsif tipo = 'queja' then
    if q.queja_at is not null then return; end if;
    update mkt_em_cola set queja_at = now() where id = qid;
    update mkt_em_contactos set estado = 'queja', estado_at = now(), motivo = 'Lo marcó como spam' where id = q.contacto_id;
    update mkt_em_dias set quejas = quejas + 1 where empresa_id = eid and dia = hoy;
  else return;
  end if;
  -- Freno automático, antes de que Amazon revise la cuenta (lo hace al 5 % de rebotes o al 0,1 % de quejas).
  select * into a from mkt_em_ajustes where empresa_id = eid;
  if a.pausado_motivo is not null then return; end if;
  select count(*), count(*) filter (where rebote = 'duro'), count(*) filter (where queja_at is not null) into env, reb, que
    from mkt_em_cola where empresa_id = eid and enviado_at >= greatest(now() - interval '48 hours', a.salud_desde);
  if env >= 100 and reb >= 5 and reb > env * 0.04 then
    update mkt_em_ajustes set pausado_motivo = format('Demasiados emails rebotan (%s de %s). La lista tiene direcciones que no existen: límpiala antes de seguir.', reb, env) where empresa_id = eid;
  elsif env >= 100 and que >= 3 and que > env * 0.002 then
    update mkt_em_ajustes set pausado_motivo = format('Demasiada gente lo marca como spam (%s de %s). Escribe solo a quien lo ha pedido y abre tus emails.', que, env) where empresa_id = eid;
  end if;
end $$;

-- ─────────────────────────────── acciones de campaña desde el panel
create or replace function public.mkt_em_programar(cid uuid, cuando timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
declare c mkt_em_campanas; a mkt_em_ajustes;
begin
  select * into c from mkt_em_campanas where id = cid for update;
  if not found or not mkt_es_miembro(c.empresa_id, true) then raise exception 'Sin permiso'; end if;
  if c.estado <> 'borrador' then raise exception 'La campaña ya está en marcha'; end if;
  select * into a from mkt_em_ajustes where empresa_id = c.empresa_id;
  if a.listo is not true then raise exception 'Falta terminar la conexión con Amazon SES (pestaña Entregabilidad)'; end if;
  if trim(a.direccion) = '' or trim(a.remitente) = '' then raise exception 'Faltan el nombre del remitente o la dirección postal del pie (pestaña Entregabilidad)'; end if;
  if trim(c.asunto) = '' then raise exception 'Falta el asunto'; end if;
  if jsonb_array_length(c.bloques) = 0 then raise exception 'El email está vacío'; end if;
  if not exists (select 1 from mkt_em_destinatarios(c.empresa_id, c.listas, c.segmento)) then raise exception 'No hay nadie a quien enviarlo: elige una lista con contactos'; end if;
  update mkt_em_campanas set estado = 'programada', programada_at = greatest(cuando, now()) where id = cid;
end $$;
create or replace function public.mkt_em_accion(cid uuid, accion text) returns void
language plpgsql security definer set search_path = public as $$
declare c mkt_em_campanas;
begin
  select * into c from mkt_em_campanas where id = cid for update;
  if not found or not mkt_es_miembro(c.empresa_id, true) then raise exception 'Sin permiso'; end if;
  if accion = 'pausar' and c.estado = 'enviando' then update mkt_em_campanas set estado = 'pausada' where id = cid;
  elsif accion = 'reanudar' and c.estado = 'pausada' then update mkt_em_campanas set estado = 'enviando' where id = cid;
  elsif accion = 'borrador' and c.estado = 'programada' then update mkt_em_campanas set estado = 'borrador', programada_at = null where id = cid;
  elsif accion = 'cancelar' and c.estado in ('enviando', 'pausada') then
    update mkt_em_campanas set estado = 'cancelada', terminada_at = now() where id = cid;
    update mkt_em_cola set estado = 'omitido', error = 'Campaña cancelada' where campana_id = cid and estado = 'pendiente';
  else raise exception 'No se puede hacer eso ahora'; end if;
end $$;
create or replace function public.mkt_em_reanudar(eid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede reanudar los envíos'; end if;
  update mkt_em_ajustes set pausado_motivo = null, salud_desde = now() where empresa_id = eid;
end $$;
-- Resumen para la pantalla: cupo de hoy y cuánto queda.
create or replace function public.mkt_em_resumen(eid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin permiso'; end if;
  return jsonb_build_object('cupo', mkt_em_cupo(eid), 'hueco', mkt_em_hueco(eid),
    'pendientes', (select count(*) from mkt_em_cola q join mkt_em_campanas k on k.id = q.campana_id where q.empresa_id = eid and q.estado = 'pendiente' and k.estado = 'enviando'),
    'contactos', (select jsonb_object_agg(estado, n) from (select estado, count(*) n from mkt_em_contactos where empresa_id = eid group by 1) t));
end $$;

-- ─────────────────────────────── parte pública (enlaces de los emails; solo con el token)
create or replace function public.mkt_em_baja_ver(t uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('email', regexp_replace(c.email, '^(.).*(@.*)$', '\1•••\2'), 'baja', c.estado <> 'activo', 'marca', coalesce(nullif(a.remitente, ''), 'FitManPower'))
  from mkt_em_contactos c left join mkt_em_ajustes a on a.empresa_id = c.empresa_id where c.token = t;
$$;
create or replace function public.mkt_em_baja(t uuid, c uuid default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare x mkt_em_contactos;
begin
  select * into x from mkt_em_contactos where token = t for update;
  if not found then return false; end if;
  if x.estado = 'activo' then
    update mkt_em_contactos set estado = 'baja', estado_at = now(), motivo = 'Desde el email' where id = x.id;
    update mkt_em_cola set baja_at = now() where campana_id = c and contacto_id = x.id;
  end if;
  return true;
end $$;
create or replace function public.mkt_em_volver(t uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update mkt_em_contactos set estado = 'activo', estado_at = now(), motivo = 'Volvió a apuntarse' where token = t and estado = 'baja';
  return found;
end $$;
-- Código corto sin letras que se confundan (7 de 31: imposible acertar uno a mano).
create or replace function public.mkt_em_codigo() returns text language sql volatile as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + get_byte(b, i) % 31, 1), '') from (select extensions.gen_random_bytes(7) b) x, generate_series(0, 6) i;
$$;
-- Enlace de WhatsApp con el código de la persona al final del mensaje ya escrito. Los de grupo y los cortos (wa.me/message/…) no admiten texto.
create or replace function public.mkt_em_enlace_wa(u text, cod text) returns text language sql immutable as $$
  select case
    when u !~* '^https?://(wa\.me/\d+|(api|web)\.whatsapp\.com/send)' then null
    when u ~* '[?&]text=[^&#]+' then regexp_replace(u, '([?&]text=[^&#]+)', '\1%20(ref%20' || cod || ')', 'i')
    else regexp_replace(u, '[?&]text=(?=&|#|$)', '', 'i') || case when position('?' in regexp_replace(u, '[?&]text=(?=&|#|$)', '', 'i')) > 0 then '&' else '?' end || 'text=%C2%A1Hola!%20Te%20escribo%20por%20tu%20email%20(ref%20' || cod || ')' end;
$$;
-- Devuelve el destino del enlace n de la campaña; con el token cuenta el clic de esa persona y, si es de WhatsApp, añade su código.
create or replace function public.mkt_em_clic(c uuid, n integer, t uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare u text; q mkt_em_cola; cod text; w text;
begin
  select enlaces[n + 1] into u from mkt_em_campanas where id = c;
  if u is null then return null; end if;
  if t is null then return u; end if;
  select * into q from mkt_em_cola where token = t and campana_id = c for update;
  if not found then return u; end if;
  if mkt_em_enlace_wa(u, 'x') is not null then
    cod := coalesce(q.codigo, mkt_em_codigo());
    w := mkt_em_enlace_wa(u, cod);
  end if;
  update mkt_em_cola set clic_at = coalesce(clic_at, now()), abierto_at = coalesce(abierto_at, now()),
    clicados = case when n = any(clicados) then clicados else clicados || n end,
    codigo = coalesce(codigo, cod), wa_clic_at = case when w is not null then coalesce(wa_clic_at, now()) else wa_clic_at end where id = q.id;
  update mkt_em_contactos set clic_at = now(), abierto_at = now() where id = q.contacto_id;
  insert into mkt_em_clics as k (campana_id, n, clics) values (c, n, 1) on conflict on constraint mkt_em_clics_pkey do update set clics = k.clics + 1;
  return coalesce(w, u);
end $$;

-- Llega un WhatsApp con «(ref …)»: sabemos de qué email viene y quién es. Se une su email a su ficha del CRM y se deja una nota en el chat.
-- Si el email ya es de otra persona con otro teléfono (se lo reenviaron), solo se deja la nota: no se mezclan fichas.
create or replace function public.mkt_em_whatsapp() returns trigger
language plpgsql security definer set search_path = public as $$
declare cod text; q mkt_em_cola; k mkt_em_contactos; camp text; t9 text; p mkt_personas; pid uuid; otra boolean;
begin
  if new.nos or new.canal <> 'WA' or new.contacto like '%@g.us' or new.texto !~* '\(ref [a-z2-9]{7}\)' then return null; end if;
  cod := lower((regexp_match(new.texto, '\(ref ([a-z2-9]{7})\)', 'i'))[1]);
  select * into q from mkt_em_cola where codigo = cod and empresa_id = new.empresa_id for update;
  if not found then return null; end if;
  select * into k from mkt_em_contactos where id = q.contacto_id;
  select nombre into camp from mkt_em_campanas where id = q.campana_id;
  select * into p from mkt_personas where id = new.persona_id;
  pid := p.id; t9 := right(regexp_replace(new.contacto, '\D', '', 'g'), 9);
  otra := (p.email is not null and lower(p.email) <> k.email)
    or exists (select 1 from mkt_personas x where x.empresa_id = new.empresa_id and lower(x.email) = k.email and x.tel9 is not null and x.tel9 <> t9);
  if not otra then pid := mkt_crm_persona(new.empresa_id, k.nombre, k.email, '+' || regexp_replace(new.contacto, '\D', '', 'g'), null, null, new.at); end if;
  if q.wa_at is null then
    update mkt_em_cola set wa_at = new.at, persona_id = pid where id = q.id;
    insert into mkt_mensajes (mid, empresa_id, canal, contacto, persona_id, at, nos, texto, origen)
    values ('nota:em:' || q.id, new.empresa_id, 'NOTA', pid::text, pid, new.at, true,
      case when otra then format('✉️ Escribe desde el email «%s», enviado a %s. Ese email no coincide con esta ficha: puede que se lo hayan reenviado.', camp, k.email)
        else format('✉️ Escribe desde el email «%s» (%s).', camp, k.email) end, 'lead') on conflict (mid) do nothing;
  end if;
  return null;
exception when others then raise warning 'mkt_em_whatsapp: %', sqlerrm; return null;   -- nunca impedir que entre el mensaje
end $$;
-- «zz»: va la última, cuando el mensaje ya tiene persona y resumen.
drop trigger if exists mkt_zz_em_whatsapp on public.mkt_mensajes;
create trigger mkt_zz_em_whatsapp after insert on public.mkt_mensajes for each row execute function public.mkt_em_whatsapp();

create or replace function public.mkt_em_abrir(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cto uuid;
begin
  update mkt_em_cola set abierto_at = now() where token = t and abierto_at is null returning contacto_id into cto;
  if cto is not null then update mkt_em_contactos set abierto_at = now() where id = cto; end if;
end $$;

-- ─────────────────────────────── cada minuto
create or replace function public.mkt_em_recontar(cid uuid) returns void
language sql security definer set search_path = public as $$
  update mkt_em_campanas k set enviados = s.env, entregados = s.ent, abiertos = s.abi, clics = s.cli, rebotes = s.reb, quejas = s.que, bajas = s.baj, fallidos = s.fal, whatsapps = s.wa,
    estado = case when k.estado = 'enviando' and s.quedan = 0 then 'enviada' else k.estado end,
    terminada_at = case when k.estado = 'enviando' and s.quedan = 0 then now() else k.terminada_at end
  from (select count(*) filter (where enviado_at is not null) env, count(*) filter (where entregado_at is not null) ent, count(*) filter (where abierto_at is not null) abi,
      count(*) filter (where clic_at is not null) cli, count(*) filter (where rebote_at is not null) reb, count(*) filter (where queja_at is not null) que,
      count(*) filter (where baja_at is not null) baj, count(*) filter (where wa_at is not null) wa, count(*) filter (where estado in ('fallido', 'revisar')) fal, count(*) filter (where estado in ('pendiente', 'enviando')) quedan
    from mkt_em_cola where campana_id = cid) s
  where k.id = cid;
$$;
create or replace function public.mkt_em_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare
  ult bigint := nullif((select valor from mkt_config where clave = 'em_tick_req'), '')::bigint;
  ult_at timestamptz := nullif((select valor from mkt_config where clave = 'em_tick_at'), '')::timestamptz;
  req bigint; k uuid;
begin
  -- Cortados a mitad (más de 10 min «enviando»): no se repiten, porque pueden haber salido.
  update mkt_em_cola set estado = 'revisar', error = 'Se cortó a mitad de envío; no se repite para no mandarlo dos veces' where estado = 'enviando' and tomado_at < now() - interval '10 minutes';
  for k in select id from mkt_em_campanas where estado = 'enviando'
    or (extract(minute from now())::int % 10 = 0 and estado in ('pausada', 'enviada', 'cancelada') and programada_at > now() - interval '15 days') loop
    perform mkt_em_recontar(k);
  end loop;
  if ult is not null and ult_at > now() - interval '160 seconds' and not exists (select 1 from net._http_response where id = ult) then return; end if;
  if not exists (select 1 from mkt_em_campanas where estado = 'programada' and programada_at <= now())
     and not exists (select 1 from mkt_em_ajustes a where mkt_em_hueco(a.empresa_id) > 0
       and exists (select 1 from mkt_em_cola q join mkt_em_campanas c on c.id = q.campana_id where q.empresa_id = a.empresa_id and q.estado = 'pendiente' and q.proximo_at <= now() and c.estado = 'enviando'))
  then return; end if;
  req := net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-emails?accion=tick',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
  insert into mkt_config (clave, valor) values ('em_tick_req', req::text), ('em_tick_at', now()::text) on conflict (clave) do update set valor = excluded.valor;
end $$;

-- ─────────────────────────────── quién puede llamar a cada función
do $$ declare f record; begin
  for f in select oid::regprocedure s, proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'mkt\_em\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    execute format('grant execute on function %s to service_role', f.s);
    if f.proname in ('mkt_em_importar','mkt_em_contacto_accion','mkt_em_borrar_lista','mkt_em_contar','mkt_em_listas_cuenta','mkt_em_programar','mkt_em_accion','mkt_em_reanudar','mkt_em_resumen') then
      execute format('grant execute on function %s to authenticated', f.s);
    elsif f.proname in ('mkt_em_baja_ver','mkt_em_baja','mkt_em_volver','mkt_em_clic','mkt_em_abrir') then
      execute format('grant execute on function %s to anon, authenticated', f.s);
    end if;
  end loop;
end $$;

select cron.schedule('mkt-em-tick', '* * * * *', 'select public.mkt_em_tick()');
