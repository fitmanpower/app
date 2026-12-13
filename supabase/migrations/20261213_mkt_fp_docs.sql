-- Módulo Clientes (paquete «Fitmanpower»): cada documento de cada colección (clients, tasks, programs…) como JSON.
create table if not exists public.mkt_fp_docs (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  col text not null,
  id text not null,
  doc jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (empresa_id, col, id)
);
alter table public.mkt_fp_docs enable row level security;
create policy fp_leer on public.mkt_fp_docs for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy fp_crear on public.mkt_fp_docs for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy fp_cambiar on public.mkt_fp_docs for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy fp_borrar on public.mkt_fp_docs for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
