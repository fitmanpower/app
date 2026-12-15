-- Nutrición (FITMANPOWER Nutrition, como el prototipo del kit): menús mensuales de cada clienta (Menú 1 a 6)
-- y plantillas de menú del equipo. La semana va entera en «semana» (7 días × comidas, cada plato con sus
-- ingredientes en raciones). Los ajustes de nutrición de la clienta (comidas, raciones, evaluación) van en
-- mkt_cl_clientes.extra.nutri.
create table if not exists public.mkt_cl_menus (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  tipo text not null default 'menu',            -- menu | plantilla
  cliente_id uuid references public.mkt_cl_clientes(id) on delete cascade,
  numero int check (numero between 1 and 6),    -- Menú 1…6 (solo tipo menu)
  mes date,                                      -- día 1 del mes en que se desbloquea
  estado text not null default 'borrador',      -- borrador | publicado
  nombre text,                                   -- nombre de la plantilla
  comidas text[] not null default '{}',
  semana jsonb not null default '[]',
  cambios jsonb not null default '[]',           -- cambios de la clienta: pendiente | ok | deshecho
  extra jsonb not null default '{}',
  creado timestamptz not null default now()
);
create index if not exists mkt_cl_menus_cliente on public.mkt_cl_menus (cliente_id, numero);
create unique index if not exists mkt_cl_menus_uno on public.mkt_cl_menus (cliente_id, numero) where tipo = 'menu';

alter table public.mkt_cl_menus enable row level security;
create policy eq_leer on public.mkt_cl_menus for select to authenticated using (empresa_id in (select mkt_mis_empresas()));
create policy eq_crear on public.mkt_cl_menus for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy eq_cambiar on public.mkt_cl_menus for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy eq_borrar on public.mkt_cl_menus for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
