-- Landings: test A/B y registros (conversiones).
-- ab = null (sin test) o { activo, desde, pesos: { a: 50, b: 50 }, variantes: [{ id: "b", nombre, borrador, publicado }] }.
-- La versión A es la propia página (borrador/publicado de siempre). Cada visita cae siempre en la misma versión.
alter table public.mkt_lan_paginas add column if not exists ab jsonb;
grant update (ab) on public.mkt_lan_paginas to authenticated;
drop trigger if exists mkt_lan_tocado on public.mkt_lan_paginas;
create trigger mkt_lan_tocado before update of nombre, grupo, slug, activo, borrador, publicado, ab on public.mkt_lan_paginas
  for each row execute function public.mkt_lan_tocado();

-- Registros: quien termina un formulario de la app que está dentro de la landing.
alter table public.mkt_lan_paginas add column if not exists conversiones integer not null default 0;
alter table public.mkt_lan_dias add column if not exists conversiones integer not null default 0;

-- Resultados por versión y día.
create table if not exists public.mkt_lan_ab_dias (
  pagina_id uuid not null references public.mkt_lan_paginas(id) on delete cascade,
  variante text not null check (variante ~ '^[a-z0-9]{1,8}$'),
  dia date not null,
  visitas integer not null default 0,
  clics integer not null default 0,
  conversiones integer not null default 0,
  primary key (pagina_id, variante, dia)
);
alter table public.mkt_lan_ab_dias enable row level security;
drop policy if exists leer on public.mkt_lan_ab_dias;
create policy leer on public.mkt_lan_ab_dias for select to authenticated
  using (pagina_id in (select id from public.mkt_lan_paginas where empresa_id in (select public.mkt_mis_empresas())));

alter table public.mkt_lan_eventos add column if not exists variante text;

-- Página pública: lo publicado y, si hay test activo, las versiones publicadas con su reparto.
create or replace function public.mkt_lan_publica(s text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nombre', nombre, 'contenido', publicado, 'publicado_at', publicado_at,
    'ab', case when (ab->>'activo')::boolean then jsonb_build_object(
      'pesos', ab->'pesos',
      'variantes', coalesce((select jsonb_agg(jsonb_build_object('id', v->>'id', 'contenido', v->'publicado'))
                             from jsonb_array_elements(ab->'variantes') v where v->'publicado' is not null), '[]'::jsonb)) end)
  from public.mkt_lan_paginas where slug = s and activo and publicado is not null;
$$;

-- Contador: visita, clic o registro (conversion), con la versión del test si la hay.
drop function if exists public.mkt_lan_evento(text, text);
create or replace function public.mkt_lan_evento(s text, tipo text, v text default null) returns void
language plpgsql security definer set search_path = public as $$
declare pid uuid; hoy date := (now() at time zone 'Europe/Madrid')::date;
  vi int := (tipo = 'visita')::int; cl int := (tipo = 'clic')::int; co int := (tipo = 'conversion')::int;
begin
  if tipo not in ('visita', 'clic', 'conversion') then return; end if;
  update public.mkt_lan_paginas set visitas = visitas + vi, clics = clics + cl, conversiones = conversiones + co
  where slug = s and activo and publicado is not null returning id into pid;
  if pid is null then return; end if;
  insert into public.mkt_lan_dias as d (pagina_id, dia, visitas, clics, conversiones) values (pid, hoy, vi, cl, co)
  on conflict (pagina_id, dia) do update set visitas = d.visitas + vi, clics = d.clics + cl, conversiones = d.conversiones + co;
  if v ~ '^[a-z0-9]{1,8}$' then
    insert into public.mkt_lan_ab_dias as d (pagina_id, variante, dia, visitas, clics, conversiones) values (pid, v, hoy, vi, cl, co)
    on conflict (pagina_id, variante, dia) do update set visitas = d.visitas + vi, clics = d.clics + cl, conversiones = d.conversiones + co;
  end if;
end $$;
revoke all on function public.mkt_lan_evento(text, text, text) from public;
grant execute on function public.mkt_lan_evento(text, text, text) to anon, authenticated;

-- Medición (mapa de calor, scroll, vídeo) con la versión del test.
drop function if exists public.mkt_lan_registrar(text, text, boolean, jsonb);
create or replace function public.mkt_lan_registrar(s text, visita text, movil boolean, eventos jsonb, v text default null) returns void
language plpgsql security definer set search_path = public as $$
declare pid uuid; ver timestamptz; e jsonb; n int := 0; va text := case when v ~ '^[a-z0-9]{1,8}$' then v end;
begin
  if visita !~ '^[a-z0-9]{8,32}$' or jsonb_typeof(eventos) <> 'array' then return; end if;
  select id, publicado_at into pid, ver from public.mkt_lan_paginas where slug = s and activo and publicado is not null;
  if pid is null then return; end if;
  for e in select * from jsonb_array_elements(eventos) loop
    n := n + 1; exit when n > 60;
    if e->>'t' = 'clic' then
      insert into public.mkt_lan_eventos (pagina_id, visita, tipo, bloque, x, y, movil, version, variante)
      values (pid, visita, 'clic', left(e->>'b', 40), least(greatest((e->>'x')::real, 0), 1), least(greatest((e->>'y')::real, 0), 1), movil, ver, va);
    elsif e->>'t' in ('scroll', 'video') then
      update public.mkt_lan_eventos x set valor = greatest(x.valor, (e->>'v')::real), extra = coalesce((e->>'d')::real, x.extra)
       where x.pagina_id = pid and x.visita = mkt_lan_registrar.visita and x.tipo = e->>'t' and x.bloque is not distinct from left(e->>'b', 40);
      if not found then
        insert into public.mkt_lan_eventos (pagina_id, visita, tipo, bloque, valor, extra, movil, version, variante)
        values (pid, visita, e->>'t', left(e->>'b', 40), (e->>'v')::real, (e->>'d')::real, movil, ver, va);
      end if;
    end if;
  end loop;
exception when others then return;
end $$;
revoke all on function public.mkt_lan_registrar(text, text, boolean, jsonb, text) from public;
grant execute on function public.mkt_lan_registrar(text, text, boolean, jsonb, text) to anon, authenticated;
