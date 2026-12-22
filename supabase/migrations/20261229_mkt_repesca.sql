-- Repesca de leads no cerrados (Prellamadas).
-- 1) Listas configurables por empresa: motivos de no cierre y tipos de lead (mkt_empresas.repesca_cfg = {motivos: [], tipos: []}).
-- 2) Cada llamada guarda su tipo de lead (mkt_citas.tipo_lead); la persona queda etiquetada «No cierre: <motivo>» y «Tipo: <tipo>».
-- 3) Repescas (mkt_repescas): a quién volver a escribir (estados, motivos, tipos y antigüedad de la llamada) y para qué (p. ej. un lanzamiento).
--    mkt_repesca_marcas: lo que el closer marca a mano de cada lead (interesada, no interesada, descartada…). «Escrito» sale solo de los mensajes.
-- No borra ni cambia datos guardados: solo añade columnas, tablas y funciones, y etiqueta personas desde ahora.

alter table public.mkt_empresas add column if not exists repesca_cfg jsonb not null default '{}'::jsonb;
alter table public.mkt_citas add column if not exists tipo_lead text;

create or replace function public.mkt_repesca_cfg_guardar(eid uuid, cfg jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Solo quien edita puede cambiar las listas'; end if;
  update public.mkt_empresas set repesca_cfg = jsonb_build_object(
    'motivos', coalesce(cfg->'motivos', '[]'::jsonb), 'tipos', coalesce(cfg->'tipos', '[]'::jsonb)) where id = eid;
end $$;
revoke all on function public.mkt_repesca_cfg_guardar(uuid, jsonb) from public, anon;
grant execute on function public.mkt_repesca_cfg_guardar(uuid, jsonb) to authenticated;

-- Guardar desde Prellamadas: igual que antes + tipo de lead.
create or replace function public.mkt_closer_guardar(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.mkt_citas;
  quien text;
  r jsonb;
begin
  select * into c from public.mkt_citas where id = p_id;
  if c.id is null then raise exception 'Llamada no encontrada'; end if;
  if not (mkt_es_miembro(c.empresa_id, true) or mkt_closer_ve(c.empresa_id, c.equipo_id)) then
    raise exception 'No puedes cambiar esta llamada';
  end if;
  if p ? 'estado' and not ((p->>'estado') = any (mkt_estados_cita())) then
    raise exception 'Estado no válido';
  end if;

  update public.mkt_citas set
    estado           = case when p ? 'estado' then p->>'estado' else estado end,
    resultado_motivo = case when p ? 'resultado_motivo' then nullif(p->>'resultado_motivo','') else resultado_motivo end,
    resultado_at     = case when p ? 'estado' and (p->>'estado') is distinct from estado and mkt_estado_hecha(p->>'estado') then now() else resultado_at end,
    fup_at           = case when p ? 'fup_at' then nullif(p->>'fup_at','')::timestamptz else fup_at end,
    freno            = case when p ? 'freno' then nullif(p->>'freno','') else freno end,
    oferta_id        = case when p ? 'oferta_id' then nullif(p->>'oferta_id','')::uuid else oferta_id end,
    pago_metodo      = case when p ? 'pago_metodo' then nullif(p->>'pago_metodo','') else pago_metodo end,
    contratado       = case when p ? 'contratado' then nullif(p->>'contratado','')::numeric else contratado end,
    recolectado      = case when p ? 'recolectado' then nullif(p->>'recolectado','')::numeric else recolectado end,
    comision         = case when p ? 'comision' then nullif(p->>'comision','')::numeric else comision end,
    inicio_programa  = case when p ? 'inicio_programa' then nullif(p->>'inicio_programa','')::date else inicio_programa end,
    coach            = case when p ? 'coach' then nullif(p->>'coach','') else coach end,
    pago_ok          = case when p ? 'pago_ok' and mkt_es_miembro(c.empresa_id, true) then coalesce((p->>'pago_ok')::boolean, false) else pago_ok end,
    grupo_wa         = case when p ? 'grupo_wa' and mkt_es_miembro(c.empresa_id, true) then coalesce((p->>'grupo_wa')::boolean, false) else grupo_wa end,
    notas_coach      = case when p ? 'notas_coach' then nullif(p->>'notas_coach','') else notas_coach end,
    tipo_lead        = case when p ? 'tipo_lead' then nullif(trim(p->>'tipo_lead'),'') else tipo_lead end,
    updated_at       = now()
  where id = p_id;

  if coalesce(trim(p->>'nota_nueva'), '') <> '' then
    select coalesce(e.nombre, u.email) into quien
      from auth.users u left join public.mkt_equipo e on e.user_id = u.id and e.empresa_id = c.empresa_id
      where u.id = auth.uid() limit 1;
    update public.mkt_citas
      set notas_closer = coalesce(notas_closer, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('t', now(), 'quien', quien, 'texto', trim(p->>'nota_nueva')))
      where id = p_id;
  end if;

  select to_jsonb(x) into r from public.mkt_citas x where x.id = p_id;
  return r;
end $$;
grant execute on function public.mkt_closer_guardar(uuid, jsonb) to authenticated;

-- Etiquetas de la persona: una sola «No cierre: …» y una sola «Tipo: …» (las de la última llamada que las pone).
create or replace function public.mkt_cita_etiquetas_repesca() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  no_cierre text := case when new.estado = 'no_cerrada' and coalesce(trim(new.resultado_motivo), '') <> '' then 'No cierre: ' || trim(new.resultado_motivo) end;
  tipo text := case when coalesce(trim(new.tipo_lead), '') <> '' then 'Tipo: ' || trim(new.tipo_lead) end;
  compra boolean := new.estado in ('cerrada', 'reserva');
begin
  if new.persona_id is null or (no_cierre is null and tipo is null and not compra) then return new; end if;
  update public.mkt_personas p set etiquetas = (
    select coalesce(array_agg(distinct e order by e), '{}') from unnest(
      array(select x from unnest(coalesce(p.etiquetas, '{}')) x
            where not ((no_cierre is not null or compra) and x like 'No cierre: %') and not (tipo is not null and x like 'Tipo: %'))
      || array_remove(array[no_cierre, tipo], null)) e)
  where p.id = new.persona_id;
  return new;
end $$;
drop trigger if exists mkt_cita_etiquetas_repesca on public.mkt_citas;
create trigger mkt_cita_etiquetas_repesca after insert or update of estado, resultado_motivo, tipo_lead, persona_id on public.mkt_citas
  for each row execute function public.mkt_cita_etiquetas_repesca();

create table if not exists public.mkt_repescas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  objetivo text,               -- p. ej. «Invitar al lanzamiento de febrero»
  mensaje text,                -- texto de partida para escribirles
  estados text[] not null default '{no_cerrada}',
  motivos text[] not null default '{}',   -- vacío = todos
  tipos text[] not null default '{}',     -- vacío = todos
  meses_min int not null default 0,       -- llamada hace al menos N meses
  activa boolean not null default true,
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists mkt_repescas_empresa on public.mkt_repescas (empresa_id, created_at desc);
alter table public.mkt_repescas enable row level security;
drop policy if exists "leer mkt_repescas" on public.mkt_repescas;
create policy "leer mkt_repescas" on public.mkt_repescas for select using (mkt_es_miembro(empresa_id));
drop policy if exists "crear mkt_repescas" on public.mkt_repescas;
create policy "crear mkt_repescas" on public.mkt_repescas for insert with check (mkt_es_miembro(empresa_id, true));
drop policy if exists "editar mkt_repescas" on public.mkt_repescas;
create policy "editar mkt_repescas" on public.mkt_repescas for update using (mkt_es_miembro(empresa_id, true));
drop policy if exists "borrar mkt_repescas" on public.mkt_repescas;
create policy "borrar mkt_repescas" on public.mkt_repescas for delete using (mkt_es_miembro(empresa_id, true));

create table if not exists public.mkt_repesca_marcas (
  repesca_id uuid not null references public.mkt_repescas(id) on delete cascade,
  cita_id uuid not null references public.mkt_citas(id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  estado text not null check (estado in ('escrito', 'interesada', 'no_interesada', 'descartada')),
  nota text,
  por uuid default auth.uid(),
  por_nombre text,
  at timestamptz not null default now(),
  primary key (repesca_id, cita_id)
);
alter table public.mkt_repesca_marcas enable row level security;
drop policy if exists "leer mkt_repesca_marcas" on public.mkt_repesca_marcas;
create policy "leer mkt_repesca_marcas" on public.mkt_repesca_marcas for select using (mkt_es_miembro(empresa_id));

-- Marcar un lead de una repesca (quien edita, o el closer de la llamada y su responsable). Estado vacío = quitar la marca.
create or replace function public.mkt_repesca_marcar(p_repesca uuid, p_cita uuid, p_estado text, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.mkt_citas;
  quien text;
begin
  select * into c from public.mkt_citas where id = p_cita;
  if c.id is null or not exists (select 1 from public.mkt_repescas r where r.id = p_repesca and r.empresa_id = c.empresa_id) then
    raise exception 'Repesca o llamada no encontrada';
  end if;
  if not (mkt_es_miembro(c.empresa_id, true) or mkt_closer_ve(c.empresa_id, c.equipo_id)) then raise exception 'No puedes marcar esta llamada'; end if;
  if coalesce(p_estado, '') = '' then
    delete from public.mkt_repesca_marcas where repesca_id = p_repesca and cita_id = p_cita;
    return;
  end if;
  select coalesce(e.nombre, u.email) into quien from auth.users u
    left join public.mkt_equipo e on e.user_id = u.id and e.empresa_id = c.empresa_id where u.id = auth.uid() limit 1;
  insert into public.mkt_repesca_marcas (repesca_id, cita_id, empresa_id, estado, nota, por, por_nombre)
    values (p_repesca, p_cita, c.empresa_id, p_estado, nullif(trim(p_nota), ''), auth.uid(), quien)
  on conflict (repesca_id, cita_id) do update set estado = excluded.estado, nota = coalesce(excluded.nota, mkt_repesca_marcas.nota),
    por = excluded.por, por_nombre = excluded.por_nombre, at = now();
end $$;
revoke all on function public.mkt_repesca_marcar(uuid, uuid, text, text) from public, anon;
grant execute on function public.mkt_repesca_marcar(uuid, uuid, text, text) to authenticated;
