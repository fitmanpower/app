-- Lead magnets en carpetas (Carlos, 31-dic). Mismo modelo que los formularios: una carpeta por lead magnet, sin anidar.
-- Borrar una carpeta no borra sus lead magnets: quedan sin carpeta.
create table if not exists public.mkt_lm_carpetas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (empresa_id, id)
);
alter table public.mkt_lm_carpetas enable row level security;
create policy leer on public.mkt_lm_carpetas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_lm_carpetas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_lm_carpetas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_lm_carpetas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
revoke all on public.mkt_lm_carpetas from anon;

-- La carpeta tiene que ser de la misma empresa que el lead magnet.
alter table public.mkt_lm_paginas add column if not exists carpeta_id uuid;
alter table public.mkt_lm_paginas add constraint mkt_lm_paginas_carpeta foreign key (empresa_id, carpeta_id)
  references public.mkt_lm_carpetas (empresa_id, id) on delete set null (carpeta_id);
create index if not exists mkt_lm_paginas_carpeta on public.mkt_lm_paginas (carpeta_id) where carpeta_id is not null;
