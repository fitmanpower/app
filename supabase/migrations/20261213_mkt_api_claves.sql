-- Claves API de la app: para que otra IA o programa (p. ej. Grok) lea y trabaje con los datos de la empresa
-- a través de la función mkt-api. La clave solo se muestra una vez; aquí se guarda su huella (sha256).
-- RLS activado y sin políticas: el navegador solo la toca a través de las funciones de abajo (solo admin).
create table if not exists public.mkt_api_claves (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  prefijo text not null,                 -- primeros caracteres, para reconocerla en la lista
  huella text not null unique,           -- sha256 hex de la clave completa
  escribir boolean not null default false,
  codigo boolean not null default false, -- puede leer el código y proponer cambios (PR en GitHub)
  creada_por uuid,
  created_at timestamptz not null default now(),
  ultimo_uso timestamptz,
  usos integer not null default 0,
  revocada_at timestamptz
);
alter table public.mkt_api_claves enable row level security;

-- Registro de lo que hace cada clave (solo escrituras y cambios de código), para poder revisarlo.
create table if not exists public.mkt_api_registro (
  id bigserial primary key,
  clave_id uuid not null references public.mkt_api_claves(id) on delete cascade,
  empresa_id uuid not null,
  at timestamptz not null default now(),
  accion text not null,
  detalle jsonb not null default '{}'::jsonb
);
alter table public.mkt_api_registro enable row level security;
create index if not exists mkt_api_registro_clave on public.mkt_api_registro (clave_id, at desc);

-- Crear una clave (solo admin). Devuelve la clave completa: no se vuelve a poder ver.
create or replace function public.mkt_crear_clave_api(eid uuid, p_nombre text, p_escribir boolean default false, p_codigo boolean default false)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  if not public.mkt_es_admin(eid) then raise exception 'Solo un administrador puede crear claves API'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Ponle un nombre a la clave'; end if;
  k := 'fmp_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.mkt_api_claves (empresa_id, nombre, prefijo, huella, escribir, codigo, creada_por)
    values (eid, left(trim(p_nombre), 60), left(k, 10), encode(extensions.digest(k, 'sha256'), 'hex'), coalesce(p_escribir, false), coalesce(p_codigo, false), auth.uid());
  return k;
end $$;
revoke all on function public.mkt_crear_clave_api(uuid, text, boolean, boolean) from public, anon;
grant execute on function public.mkt_crear_clave_api(uuid, text, boolean, boolean) to authenticated;

-- Lista de claves (sin la clave), con su último uso.
create or replace function public.mkt_claves_api(eid uuid)
returns table (id uuid, nombre text, prefijo text, escribir boolean, codigo boolean, created_at timestamptz, ultimo_uso timestamptz, usos integer, revocada_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.nombre, c.prefijo, c.escribir, c.codigo, c.created_at, c.ultimo_uso, c.usos, c.revocada_at
  from public.mkt_api_claves c where c.empresa_id = eid and public.mkt_es_admin(eid) order by c.revocada_at nulls first, c.created_at desc;
$$;
revoke all on function public.mkt_claves_api(uuid) from public, anon;
grant execute on function public.mkt_claves_api(uuid) to authenticated;

-- Revocar una clave: deja de funcionar al momento.
create or replace function public.mkt_revocar_clave_api(eid uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.mkt_es_admin(eid) then raise exception 'Solo un administrador puede revocar claves API'; end if;
  update public.mkt_api_claves set revocada_at = now() where id = p_id and empresa_id = eid and revocada_at is null;
end $$;
revoke all on function public.mkt_revocar_clave_api(uuid, uuid) from public, anon;
grant execute on function public.mkt_revocar_clave_api(uuid, uuid) to authenticated;

-- Últimas acciones hechas con las claves (escrituras y cambios de código).
create or replace function public.mkt_registro_api(eid uuid, p_limite integer default 50)
returns table (at timestamptz, clave text, accion text, detalle jsonb)
language sql stable security definer set search_path = public as $$
  select r.at, c.nombre, r.accion, r.detalle from public.mkt_api_registro r join public.mkt_api_claves c on c.id = r.clave_id
  where r.empresa_id = eid and public.mkt_es_admin(eid) order by r.at desc limit least(greatest(p_limite, 1), 200);
$$;
revoke all on function public.mkt_registro_api(uuid, integer) from public, anon;
grant execute on function public.mkt_registro_api(uuid, integer) to authenticated;

-- Uso de una clave (lo llama la función mkt-api con service role).
create or replace function public.mkt_api_uso(p_id uuid) returns void language sql security definer set search_path = public as $$
  update public.mkt_api_claves set ultimo_uso = now(), usos = usos + 1 where id = p_id;
$$;
revoke all on function public.mkt_api_uso(uuid) from public, anon, authenticated;
grant execute on function public.mkt_api_uso(uuid) to service_role;

-- Columnas de las tablas mkt_ (para que la API se describa sola). Solo service role.
create or replace function public.mkt_api_columnas() returns table (tabla text, columna text, tipo text)
language sql stable security definer set search_path = public as $$
  select c.table_name::text, c.column_name::text, c.data_type::text from information_schema.columns c
  where c.table_schema = 'public' and c.table_name like 'mkt\_%' order by c.table_name, c.ordinal_position;
$$;
revoke all on function public.mkt_api_columnas() from public, anon, authenticated;
grant execute on function public.mkt_api_columnas() to service_role;
