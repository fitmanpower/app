-- Credenciales de las conexiones (claves API, tokens OAuth, apps de Meta/Google). Solo las lee el servidor
-- (service role): RLS activado y sin políticas → el navegador no puede leerlas nunca.
create table if not exists public.mkt_credenciales (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  herramienta text not null,
  secreto text not null,
  datos jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, herramienta)
);
alter table public.mkt_credenciales enable row level security;

-- Estados de OAuth en curso (para validar la vuelta de Meta/Google). Solo servidor.
create table if not exists public.mkt_oauth_estados (
  estado text primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  herramienta text not null,
  user_id uuid not null,
  vuelta text not null,
  created_at timestamptz not null default now()
);
alter table public.mkt_oauth_estados enable row level security;

create or replace function public.mkt_es_admin(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mkt_miembros m where m.empresa_id = eid and m.user_id = auth.uid() and m.rol = 'admin');
$$;

-- Guardar o quitar una credencial desde la app (solo admin). secreto vacío = desconectar.
create or replace function public.mkt_guardar_credencial(eid uuid, herr text, secreto text, datos jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.mkt_es_admin(eid) then raise exception 'Solo un administrador puede conectar herramientas'; end if;
  if herr !~ '^[a-z0-9_]{2,40}$' then raise exception 'Herramienta no válida'; end if;
  if coalesce(trim(secreto), '') = '' then
    delete from public.mkt_credenciales where empresa_id = eid and herramienta = herr;
    insert into public.mkt_conexiones (empresa_id, herramienta, estado, detalle, updated_at)
      values (eid, herr, 'pendiente', 'Desconectada', now())
      on conflict (empresa_id, herramienta) do update set estado = 'pendiente', detalle = 'Desconectada', cfg = '{}'::jsonb, updated_at = now();
    return;
  end if;
  insert into public.mkt_credenciales (empresa_id, herramienta, secreto, datos, updated_at)
    values (eid, herr, trim(secreto), coalesce(datos, '{}'::jsonb), now())
    on conflict (empresa_id, herramienta) do update set secreto = excluded.secreto, datos = excluded.datos, updated_at = now();
  insert into public.mkt_conexiones (empresa_id, herramienta, estado, detalle, updated_at)
    values (eid, herr, 'comprobando', 'Comprobando…', now())
    on conflict (empresa_id, herramienta) do update set estado = 'comprobando', detalle = 'Comprobando…', updated_at = now();
end $$;
revoke all on function public.mkt_guardar_credencial(uuid, text, text, jsonb) from public, anon;
grant execute on function public.mkt_guardar_credencial(uuid, text, text, jsonb) to authenticated;

-- Qué credenciales hay guardadas (sin el secreto), para pintar la pantalla.
create or replace function public.mkt_credenciales_guardadas(eid uuid)
returns table (herramienta text, datos jsonb, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.herramienta, c.datos - 'refresh_token', c.updated_at from public.mkt_credenciales c
  where c.empresa_id = eid and public.mkt_es_miembro(eid);
$$;
revoke all on function public.mkt_credenciales_guardadas(uuid) from public, anon;
grant execute on function public.mkt_credenciales_guardadas(uuid) to authenticated;
