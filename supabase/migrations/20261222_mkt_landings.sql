-- Landings: constructor de páginas propio (sustituye a los embudos/sitios de GHL poco a poco).
-- Cada landing tiene un borrador (lo que se edita) y lo publicado (lo que ve la gente en team.fitmanpower.com/p/<slug>).
-- «grupo» = embudo al que pertenece (Webinar, VSL…) para ordenarlas en la lista, como los pasos de un embudo.

create table if not exists public.mkt_lan_paginas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  grupo text not null default '',
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 80),
  activo boolean not null default false,          -- el enlace público funciona solo si está activo y publicado
  borrador jsonb not null default '{}'::jsonb,
  publicado jsonb,
  publicado_at timestamptz,
  visitas integer not null default 0,
  clics integer not null default 0,
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_lan_paginas_empresa on public.mkt_lan_paginas (empresa_id, grupo, created_at desc);

-- Visitas y clics por día (para ver la evolución y comparar versiones).
create table if not exists public.mkt_lan_dias (
  pagina_id uuid not null references public.mkt_lan_paginas(id) on delete cascade,
  dia date not null,
  visitas integer not null default 0,
  clics integer not null default 0,
  primary key (pagina_id, dia)
);

create or replace function public.mkt_lan_tocado() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists mkt_lan_tocado on public.mkt_lan_paginas;
create trigger mkt_lan_tocado before update of nombre, grupo, slug, activo, borrador, publicado on public.mkt_lan_paginas
  for each row execute function public.mkt_lan_tocado();

alter table public.mkt_lan_paginas enable row level security;
alter table public.mkt_lan_dias enable row level security;
create policy leer on public.mkt_lan_paginas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_lan_paginas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_lan_paginas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_lan_paginas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
create policy leer on public.mkt_lan_dias for select to authenticated
  using (pagina_id in (select id from public.mkt_lan_paginas where empresa_id in (select public.mkt_mis_empresas())));
-- Los contadores solo los cambia mkt_lan_evento.
revoke update on public.mkt_lan_paginas from authenticated;
grant update (nombre, grupo, slug, activo, borrador, publicado, publicado_at) on public.mkt_lan_paginas to authenticated;

-- Página pública: solo lo publicado y activo (sin saltarse nada más de la tabla).
create or replace function public.mkt_lan_publica(s text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nombre', nombre, 'contenido', publicado, 'publicado_at', publicado_at)
  from public.mkt_lan_paginas where slug = s and activo and publicado is not null;
$$;
revoke all on function public.mkt_lan_publica(text) from public;
grant execute on function public.mkt_lan_publica(text) to anon, authenticated;

-- Contador de visitas y clics (no guarda nada de la persona).
create or replace function public.mkt_lan_evento(s text, tipo text) returns void
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if tipo not in ('visita', 'clic') then return; end if;
  update public.mkt_lan_paginas set
    visitas = visitas + (tipo = 'visita')::int, clics = clics + (tipo = 'clic')::int
  where slug = s and activo and publicado is not null returning id into pid;
  if pid is null then return; end if;
  insert into public.mkt_lan_dias as d (pagina_id, dia, visitas, clics)
  values (pid, (now() at time zone 'Europe/Madrid')::date, (tipo = 'visita')::int, (tipo = 'clic')::int)
  on conflict (pagina_id, dia) do update set visitas = d.visitas + excluded.visitas, clics = d.clics + excluded.clics;
end $$;
revoke all on function public.mkt_lan_evento(text, text) from public;
grant execute on function public.mkt_lan_evento(text, text) to anon, authenticated;

-- Imágenes de las landings: en el almacenamiento público mkt-portadas/landings/<empresa_id>/…
drop policy if exists "mkt landings subir" on storage.objects;
create policy "mkt landings subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'mkt-portadas' and (storage.foldername(name))[1] = 'landings'
    and public.mkt_es_miembro(((storage.foldername(name))[2])::uuid, true));

-- ── Medición: clics (mapa de calor), hasta dónde bajan y cuánto ven de cada vídeo ─────────────────────────────────
-- visita = número al azar de cada vez que se abre la página (no se guarda nada de la persona).
-- clic: bloque (o sección) pulsado y posición dentro de él (x, y de 0 a 1) · scroll: valor = % máximo de la página visto
-- video: bloque del vídeo, valor = segundo máximo visto, extra = duración del vídeo.
create table if not exists public.mkt_lan_eventos (
  id bigint generated always as identity primary key,
  pagina_id uuid not null references public.mkt_lan_paginas(id) on delete cascade,
  visita text not null,
  tipo text not null check (tipo in ('clic', 'scroll', 'video')),
  bloque text, x real, y real, valor real, extra real,
  movil boolean not null default false,
  version timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists mkt_lan_eventos_pagina on public.mkt_lan_eventos (pagina_id, created_at desc);
alter table public.mkt_lan_eventos enable row level security;
create policy leer on public.mkt_lan_eventos for select to authenticated
  using (pagina_id in (select id from public.mkt_lan_paginas where empresa_id in (select public.mkt_mis_empresas())));

-- Registra un paquete de eventos de una visita (máx. 60 por llamada). scroll y video se guardan como «máximo»:
-- se actualiza la fila de esa visita en vez de añadir otra.
create or replace function public.mkt_lan_registrar(s text, visita text, movil boolean, eventos jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare pid uuid; ver timestamptz; e jsonb; n int := 0;
begin
  if visita !~ '^[a-z0-9]{8,32}$' or jsonb_typeof(eventos) <> 'array' then return; end if;
  select id, publicado_at into pid, ver from public.mkt_lan_paginas where slug = s and activo and publicado is not null;
  if pid is null then return; end if;
  for e in select * from jsonb_array_elements(eventos) loop
    n := n + 1; exit when n > 60;
    if e->>'t' = 'clic' then
      insert into public.mkt_lan_eventos (pagina_id, visita, tipo, bloque, x, y, movil, version)
      values (pid, visita, 'clic', left(e->>'b', 40), least(greatest((e->>'x')::real, 0), 1), least(greatest((e->>'y')::real, 0), 1), movil, ver);
    elsif e->>'t' in ('scroll', 'video') then
      update public.mkt_lan_eventos v set valor = greatest(v.valor, (e->>'v')::real), extra = coalesce((e->>'d')::real, v.extra)
       where v.pagina_id = pid and v.visita = mkt_lan_registrar.visita and v.tipo = e->>'t' and v.bloque is not distinct from left(e->>'b', 40);
      if not found then
        insert into public.mkt_lan_eventos (pagina_id, visita, tipo, bloque, valor, extra, movil, version)
        values (pid, visita, e->>'t', left(e->>'b', 40), (e->>'v')::real, (e->>'d')::real, movil, ver);
      end if;
    end if;
  end loop;
exception when others then return; -- un evento mal formado no rompe la página
end $$;
revoke all on function public.mkt_lan_registrar(text, text, boolean, jsonb) from public;
grant execute on function public.mkt_lan_registrar(text, text, boolean, jsonb) to anon, authenticated;
create index if not exists mkt_lan_eventos_visita on public.mkt_lan_eventos (pagina_id, visita, tipo);
