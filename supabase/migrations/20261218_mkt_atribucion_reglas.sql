-- Reglas de atribución de reservas (IA o setter, y cuánto cobra cada uno). Se editan en un sitio y cada
-- calendario elige cuáles usa cuando su setter es «Atribución automática».
--  · mkt_atribucion_reglas.cfg: ReglasAtrib de src/ventas/atribucion.ts (participación, mensajes de cierre, importes, dueños de prompt).
--  · mkt_agendas.atribucion_id: reglas del calendario (null = sin atribución automática).
--  · mkt_citas.atribucion_setter: resultado guardado en la reserva ({tipo, pagos[], participan[], porque[], sin_autor, reglas, at, manual?}).
create table if not exists public.mkt_atribucion_reglas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  nombre text not null,
  cfg jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_atribucion_reglas_empresa on public.mkt_atribucion_reglas (empresa_id);
alter table public.mkt_atribucion_reglas enable row level security;
drop policy if exists leer on public.mkt_atribucion_reglas;
create policy leer on public.mkt_atribucion_reglas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists crear on public.mkt_atribucion_reglas;
create policy crear on public.mkt_atribucion_reglas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
drop policy if exists editar on public.mkt_atribucion_reglas;
create policy editar on public.mkt_atribucion_reglas for update to authenticated using (public.mkt_es_miembro(empresa_id, true));
drop policy if exists borrar on public.mkt_atribucion_reglas;
create policy borrar on public.mkt_atribucion_reglas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

alter table public.mkt_agendas
  add column if not exists atribucion_id uuid references public.mkt_atribucion_reglas(id) on delete set null;
alter table public.mkt_citas
  add column if not exists atribucion_setter jsonb;  -- (mkt_citas.atribucion ya existe: son los parámetros del enlace)
