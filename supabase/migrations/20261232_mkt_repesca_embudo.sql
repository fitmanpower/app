-- Repescas dentro de los embudos (Carlos 22-dic): en el mapa del embudo se pone la pieza «Repesca» y el closer, en vez de
-- escribir un nombre, elige el embudo y la edición (fecha). Sus métricas (repescables, escritos, responden, se unen)
-- se guardan en la repesca y se suman en la edición del embudo, en las métricas de esa pieza.
-- Solo añade columnas y una función; las repescas ya creadas siguen igual (sin embudo).

alter table public.mkt_repescas add column if not exists embudo_id uuid references public.mkt_embudos(id) on delete set null;
alter table public.mkt_repescas add column if not exists edicion_id uuid references public.mkt_embudo_ediciones(id) on delete set null;
alter table public.mkt_repescas add column if not exists paso_id text;
alter table public.mkt_repescas add column if not exists metricas jsonb;
alter table public.mkt_repescas add column if not exists metricas_at timestamptz;
create index if not exists mkt_repescas_edicion on public.mkt_repescas (edicion_id) where edicion_id is not null;

-- La repesca la crea el closer: cualquier miembro puede crearla y editarla (borrar, solo editor).
drop policy if exists "crear mkt_repescas" on public.mkt_repescas;
create policy "crear mkt_repescas" on public.mkt_repescas for insert with check (mkt_es_miembro(empresa_id));
drop policy if exists "editar mkt_repescas" on public.mkt_repescas;
create policy "editar mkt_repescas" on public.mkt_repescas for update using (mkt_es_miembro(empresa_id)) with check (mkt_es_miembro(empresa_id));

-- Guarda las métricas de una repesca y suma las de todas las repescas de esa edición y pieza en la edición del embudo.
-- p_metricas: {"total":n,"escritos":n,"responden":n,"se_unen":n}; p_claves: {"total":"repesca_repescables",…} (solo claves repesca_*).
create or replace function public.mkt_repesca_metricas_guardar(p_repesca uuid, p_metricas jsonb, p_claves jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r public.mkt_repescas; k text; v text; suma numeric; va jsonb;
begin
  select * into r from public.mkt_repescas where id = p_repesca;
  if r.id is null or not public.mkt_es_miembro(r.empresa_id) then raise exception 'Sin permiso'; end if;
  if jsonb_typeof(p_metricas) is distinct from 'object' then raise exception 'Métricas no válidas'; end if;
  update public.mkt_repescas set metricas = p_metricas, metricas_at = now() where id = r.id;
  if r.edicion_id is null or jsonb_typeof(p_claves) is distinct from 'object' then return; end if;
  va := '{}'::jsonb;
  for k, v in select key, value #>> '{}' from jsonb_each(p_claves) loop
    if v !~ '^repesca_[a-z0-9_]+$' or k !~ '^[a-z_]+$' then continue; end if;
    select coalesce(sum(case when jsonb_typeof(x.metricas -> k) = 'number' then (x.metricas ->> k)::numeric end), 0) into suma
    from public.mkt_repescas x
    where x.edicion_id = r.edicion_id and x.paso_id is not distinct from r.paso_id and x.metricas is not null;
    va := va || jsonb_build_object(v, suma);
  end loop;
  update public.mkt_embudo_ediciones set valores_auto = coalesce(valores_auto, '{}'::jsonb) || va
  where id = r.edicion_id and empresa_id = r.empresa_id;
end $$;
revoke all on function public.mkt_repesca_metricas_guardar(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.mkt_repesca_metricas_guardar(uuid, jsonb, jsonb) to authenticated;
