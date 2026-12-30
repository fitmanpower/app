-- Nutrición: el recetario de FITMANPOWER (2.028 recetas) y la base completa de alimentos (38.684), con las verduras ya libres.
-- Solo añade dos tablas: no borra ni cambia nada guardado. Los datos se cargan aparte, no están en el repositorio.
create table if not exists public.mkt_nutri_recetas (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  id text not null,                      -- R0001…, PF001…
  datos jsonb not null,                  -- nombre, comida, etiquetas, ingredientes [id del alimento, cantidad de 1 ración], pasos
  creado timestamptz not null default now(),
  primary key (empresa_id, id)
);

create table if not exists public.mkt_nutri_alimentos (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  id text not null,                      -- G… genérico, F… hoja del equipo, S… supermercado, P… añadido a mano
  nombre text not null,
  busca text not null,                   -- nombre y marca en minúsculas y sin tildes
  tipo text not null check (tipo in ('P','C','G','PC','PG','CG','PCG','V')), -- V = libre, no cuenta raciones
  unidad text not null check (unidad in ('g','ml','ud')),
  racion numeric check (racion > 0),     -- cantidad exacta que hace 1 ración; vacío en los libres
  proteinas numeric, hidratos numeric, grasas numeric, kcal numeric, -- por 100 g, 100 ml o 1 unidad
  casera text not null default '',
  categoria text,
  marca text,
  origen smallint not null default 3,    -- 0 genérico | 1 hoja del equipo | 2 supermercado | 3 añadido a mano
  creado timestamptz not null default now(),
  primary key (empresa_id, id),
  check (tipo = 'V' or racion is not null)
);

alter table public.mkt_nutri_recetas enable row level security;
alter table public.mkt_nutri_alimentos enable row level security;
drop policy if exists eq_leer on public.mkt_nutri_recetas;
drop policy if exists eq_leer on public.mkt_nutri_alimentos;
drop policy if exists eq_crear on public.mkt_nutri_alimentos;
drop policy if exists eq_borrar on public.mkt_nutri_alimentos;
create policy eq_leer on public.mkt_nutri_recetas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy eq_leer on public.mkt_nutri_alimentos for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
-- El equipo solo añade o quita alimentos propios; los de la base no se tocan desde la app.
create policy eq_crear on public.mkt_nutri_alimentos for insert to authenticated with check (origen = 3 and public.mkt_es_miembro(empresa_id, true));
create policy eq_borrar on public.mkt_nutri_alimentos for delete to authenticated using (origen = 3 and public.mkt_es_miembro(empresa_id, true));
