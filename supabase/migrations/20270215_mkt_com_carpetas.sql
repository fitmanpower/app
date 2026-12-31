-- Campañas de Comunidades en carpetas y con orden a mano (Carlos, 31-dic). Mismo modelo que los lead magnets: una carpeta por campaña, sin anidar.
-- Borrar una carpeta no borra sus campañas: quedan sin carpeta. No cambia nada de lo que ya hay ni toca envíos.
create table if not exists public.mkt_com_carpetas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (empresa_id, id)
);
alter table public.mkt_com_carpetas enable row level security;
create policy leer on public.mkt_com_carpetas for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy crear on public.mkt_com_carpetas for insert to authenticated with check (public.mkt_edita(empresa_id, '{comunidades}'));
create policy editar on public.mkt_com_carpetas for update to authenticated using (public.mkt_edita(empresa_id, '{comunidades}')) with check (public.mkt_edita(empresa_id, '{comunidades}'));
create policy borrar on public.mkt_com_carpetas for delete to authenticated using (public.mkt_edita(empresa_id, '{comunidades}'));
revoke all on public.mkt_com_carpetas from anon;

-- La carpeta tiene que ser de la misma empresa que la campaña.
alter table public.mkt_com_campanas add column if not exists carpeta_id uuid;
alter table public.mkt_com_campanas add column if not exists orden integer;   -- vacío = aún sin colocar: sale la primera
alter table public.mkt_com_campanas add constraint mkt_com_campanas_carpeta foreign key (empresa_id, carpeta_id)
  references public.mkt_com_carpetas (empresa_id, id) on delete set null (carpeta_id);
create index if not exists mkt_com_campanas_carpeta on public.mkt_com_campanas (carpeta_id) where carpeta_id is not null;

-- Una copia (a mano, por la secuencia o por el lanzamiento) nace en la carpeta de la original.
create or replace function public.mkt_com_carpeta_heredar() returns trigger language plpgsql security definer set search_path = public as $$
begin
  select carpeta_id into new.carpeta_id from mkt_com_campanas where id = new.origen_id and empresa_id = new.empresa_id;
  return new;
end $$;
revoke all on function public.mkt_com_carpeta_heredar() from public, anon, authenticated;
create trigger mkt_com_carpeta_heredar before insert on public.mkt_com_campanas for each row
  when (new.origen_id is not null and new.carpeta_id is null) execute function public.mkt_com_carpeta_heredar();

-- Guarda de una vez el orden de las campañas. Con los permisos de quien llama.
create or replace function public.mkt_com_ordenar(eid uuid, ids uuid[]) returns void language plpgsql set search_path = public as $$
begin
  if not mkt_edita(eid, '{comunidades}') then raise exception 'Sin acceso'; end if;
  update mkt_com_campanas c set orden = t.n from unnest(ids) with ordinality t(id, n) where c.id = t.id and c.empresa_id = eid and c.orden is distinct from t.n;
end $$;
revoke all on function public.mkt_com_ordenar(uuid, uuid[]) from public, anon;
grant execute on function public.mkt_com_ordenar(uuid, uuid[]) to authenticated;
