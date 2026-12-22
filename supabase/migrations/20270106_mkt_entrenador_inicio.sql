-- Inicio del entrenador: qué tareas del día ha marcado cada persona del equipo.
-- El marco semanal (qué toca cada día) está en src/entrenador/semana.ts. No borra ni cambia datos guardados;
-- solo añade el apartado nuevo al puesto Coach.

create table if not exists public.mkt_ent_hechas (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  tarea text not null check (length(tarea) between 1 and 60),
  hecha_at timestamptz not null default now(),
  primary key (empresa_id, user_id, fecha, tarea)
);

alter table public.mkt_ent_hechas enable row level security;
-- Cada uno marca las suyas (también con permiso de solo ver); los administradores ven las de todos.
drop policy if exists leer on public.mkt_ent_hechas;
create policy leer on public.mkt_ent_hechas for select to authenticated
  using (public.mkt_es_miembro(empresa_id) and (user_id = (select auth.uid()) or public.mkt_es_admin(empresa_id)));
drop policy if exists marcar on public.mkt_ent_hechas;
create policy marcar on public.mkt_ent_hechas for insert to authenticated
  with check (public.mkt_es_miembro(empresa_id) and user_id = (select auth.uid()));
drop policy if exists desmarcar on public.mkt_ent_hechas;
create policy desmarcar on public.mkt_ent_hechas for delete to authenticated
  using (public.mkt_es_miembro(empresa_id) and user_id = (select auth.uid()));

update public.mkt_puestos set apartados = array(select distinct unnest(apartados || '{entrenador}'::text[])) where clave = 'coach';
