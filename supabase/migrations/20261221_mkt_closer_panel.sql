-- Panel de closers (Prellamadas): resultado de cada llamada, follow-up, cierre y datos del alta, sobre la propia cita.
-- El estado de la llamada sigue siendo mkt_citas.estado (el de Calendarios); aquí se añade lo que pasa DESPUÉS de la llamada.

alter table public.mkt_citas
  add column if not exists resultado text check (resultado in ('sin_cerrar','en_fup','reserva','cerrada','no_entra')),
  add column if not exists resultado_motivo text,
  add column if not exists resultado_at timestamptz,
  add column if not exists fup_at timestamptz,
  add column if not exists freno text,
  -- Historial de notas del closer: [{t, quien, texto}]
  add column if not exists notas_closer jsonb not null default '[]'::jsonb,
  -- Cierre / reserva
  add column if not exists oferta_id uuid,
  add column if not exists pago_metodo text,
  add column if not exists contratado numeric,
  add column if not exists recolectado numeric,
  add column if not exists comision numeric,
  add column if not exists inicio_programa date,
  add column if not exists coach text,
  add column if not exists pago_ok boolean not null default false,
  add column if not exists grupo_wa boolean not null default false,
  add column if not exists notas_coach text;

create index if not exists mkt_citas_fup_idx on public.mkt_citas (empresa_id, fup_at) where fup_at is not null;
create index if not exists mkt_citas_resultado_idx on public.mkt_citas (empresa_id, resultado) where resultado is not null;

-- Ofertas que puede elegir el closer (lista cerrada). precio = precio base del programa, sin financiación.
create table if not exists public.mkt_ofertas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  precio numeric,
  comision_pct numeric not null default 10,
  activa boolean not null default true,
  orden integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.mkt_ofertas enable row level security;
drop policy if exists "leer mkt_ofertas" on public.mkt_ofertas;
create policy "leer mkt_ofertas" on public.mkt_ofertas for select using (mkt_es_miembro(empresa_id));
drop policy if exists "crear mkt_ofertas" on public.mkt_ofertas;
create policy "crear mkt_ofertas" on public.mkt_ofertas for insert with check (mkt_es_miembro(empresa_id, true));
drop policy if exists "editar mkt_ofertas" on public.mkt_ofertas;
create policy "editar mkt_ofertas" on public.mkt_ofertas for update using (mkt_es_miembro(empresa_id, true));
drop policy if exists "borrar mkt_ofertas" on public.mkt_ofertas;
create policy "borrar mkt_ofertas" on public.mkt_ofertas for delete using (mkt_es_miembro(empresa_id, true));

-- Gente a cargo: cada persona del equipo puede tener un responsable (otra persona del equipo).
-- Un closer ve sus llamadas; quien tiene gente a su cargo ve también las de ellos (y las de los que están a cargo de ellos); un admin, todas.
alter table public.mkt_equipo add column if not exists responsable_id uuid references public.mkt_equipo(id) on delete set null;

create or replace function public.mkt_closer_visibles(eid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with recursive yo as (
    select e.id from mkt_equipo e where e.empresa_id = eid and e.user_id = auth.uid()
  ), cargo as (
    select id from yo
    union
    select e.id from mkt_equipo e join cargo c on e.responsable_id = c.id where e.empresa_id = eid
  )
  select jsonb_build_object(
    'admin', exists (select 1 from mkt_miembros m where m.empresa_id = eid and m.user_id = auth.uid() and m.rol = 'admin'),
    'yo', (select coalesce(jsonb_agg(id), '[]'::jsonb) from yo),
    'ids', (select coalesce(jsonb_agg(id), '[]'::jsonb) from cargo)
  ) where mkt_es_miembro(eid);
$$;
grant execute on function public.mkt_closer_visibles(uuid) to authenticated;

-- ¿Puede quien llama ver/cambiar las llamadas de este closer? (admin, el propio closer o su responsable).
create or replace function public.mkt_closer_ve(eid uuid, equipo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((v->>'admin')::boolean, false) or (equipo is not null and v->'ids' ? equipo::text)
  from (select public.mkt_closer_visibles(eid) v) x;
$$;
grant execute on function public.mkt_closer_ve(uuid, uuid) to authenticated;

-- Bandeja de WhatsApp de Prellamadas: solo leads de llamadas de venta (calendarios de tipo «leads»), del closer y de su gente a cargo.
create or replace function public.mkt_conv_closer(eid uuid, q text default ''::text, solo_sin_leer boolean default false, pagina integer default 0)
returns setof public.mkt_personas language sql stable security definer set search_path to 'public' as $function$
  with mias as (
    select c.persona_id, max(c.inicio) as ult
    from mkt_citas c left join mkt_agendas a on a.id = c.agenda_id
    where c.empresa_id = eid and c.persona_id is not null and coalesce(a.tipo, 'leads') = 'leads'
      and mkt_closer_ve(eid, c.equipo_id)
    group by c.persona_id
  )
  select p.* from mkt_personas p join mias on mias.persona_id = p.id
  where p.empresa_id = eid and mkt_es_miembro(eid)
    and (coalesce(q, '') = '' or p.nombre ilike '%' || q || '%' or p.telefono ilike '%' || q || '%' or p.instagram ilike '%' || q || '%')
    and (not solo_sin_leer or p.sin_leer > 0)
  order by mias.ult desc nulls last
  limit 50 offset greatest(pagina, 0) * 50;
$function$;

-- Guardar desde el panel: lo puede hacer quien edita la empresa, el closer de esa llamada o su responsable (aunque su puesto sea de solo lectura).
-- p: campos a cambiar (solo los de la lista) y, opcional, nota_nueva (se añade al historial con fecha y autor).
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
  if p ? 'estado' and (p->>'estado') not in ('agendada','pendiente_setteo','confirmada','contactada','pendiente_reagenda','realizada','realizada_no_cualifica','cerrada','no_cerrada','no_cualifica_pre','no_asiste','cancelada') then
    raise exception 'Estado no válido';
  end if;

  update public.mkt_citas set
    estado           = case when p ? 'estado' then p->>'estado' else estado end,
    resultado        = case when p ? 'resultado' then nullif(p->>'resultado','') else resultado end,
    resultado_motivo = case when p ? 'resultado_motivo' then nullif(p->>'resultado_motivo','') else resultado_motivo end,
    resultado_at     = case when p ? 'resultado' and (p->>'resultado') is distinct from resultado then now() else resultado_at end,
    fup_at           = case when p ? 'fup_at' then nullif(p->>'fup_at','')::timestamptz else fup_at end,
    freno            = case when p ? 'freno' then nullif(p->>'freno','') else freno end,
    oferta_id        = case when p ? 'oferta_id' then nullif(p->>'oferta_id','')::uuid else oferta_id end,
    pago_metodo      = case when p ? 'pago_metodo' then nullif(p->>'pago_metodo','') else pago_metodo end,
    contratado       = case when p ? 'contratado' then nullif(p->>'contratado','')::numeric else contratado end,
    recolectado      = case when p ? 'recolectado' then nullif(p->>'recolectado','')::numeric else recolectado end,
    comision         = case when p ? 'comision' then nullif(p->>'comision','')::numeric else comision end,
    inicio_programa  = case when p ? 'inicio_programa' then nullif(p->>'inicio_programa','')::date else inicio_programa end,
    coach            = case when p ? 'coach' then nullif(p->>'coach','') else coach end,
    -- Pago OK y grupo de WhatsApp se ponen solos (pago completo / alta automática); a mano solo quien edita la empresa.
    pago_ok          = case when p ? 'pago_ok' and mkt_es_miembro(c.empresa_id, true) then coalesce((p->>'pago_ok')::boolean, false) else pago_ok end,
    grupo_wa         = case when p ? 'grupo_wa' and mkt_es_miembro(c.empresa_id, true) then coalesce((p->>'grupo_wa')::boolean, false) else grupo_wa end,
    notas_coach      = case when p ? 'notas_coach' then nullif(p->>'notas_coach','') else notas_coach end,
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
