-- Renovaciones (/servicio/renovaciones): cuánto le queda a cada clienta. El coach ve las suyas; quien tenga «renovaciones_todas», las de todo el equipo.
-- El programa cuenta desde la semana 0 que pone el coach y dura lo que dice el contrato. Las cuentas se hacen en src/servicio/renovaciones.ts; aquí, los datos y el permiso.
-- No borra nada guardado. Cambia datos solo en mkt_puestos (Coach pasa a ver «Renovaciones» y se añade el puesto Head coach, sin personas).
-- Lee «clients», «pausas» y «profiles» (la app anterior); no las toca.

-- Lo que se corrige a mano: cuándo fue la semana 0 y cuánto dura.
create table if not exists public.mkt_cl_renovaciones (
  cliente_id uuid primary key references public.mkt_cl_clientes(id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  semana0 date,
  semanas integer check (semanas between 1 and 520),   -- duración total desde la semana 0
  nota text,
  por uuid,
  updated_at timestamptz not null default now()
);
alter table public.mkt_cl_renovaciones enable row level security; -- sin políticas: solo se usa con las dos funciones de abajo

/** Fichas de clientas de quien pregunta, por su email o su usuario. */
create or replace function public.mkt_cl_es_su_coach(eid uuid, p_coach uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mkt_cl_equipo e where e.id = p_coach and e.empresa_id = eid
    and (e.user_id = auth.uid() or lower(trim(e.email)) = lower(coalesce(auth.jwt()->>'email', '-'))));
$$;
revoke all on function public.mkt_cl_es_su_coach(uuid, uuid) from public, anon, authenticated;

create or replace function public.mkt_renovaciones(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare todas boolean := mkt_ve_apartado(p_empresa, 'renovaciones_todas'); yo text := lower(coalesce(auth.jwt()->>'email', '-')); org uuid; r jsonb;
begin
  if not todas and not mkt_ve_apartado(p_empresa, 'renovaciones') then raise exception 'sin permiso'; end if;
  select org_clientes into org from mkt_empresas where id = p_empresa;
  with k as materialized (
    select c.*, mkt_nombre_palabras(c.nombre) w, mkt_tel9(c.telefono) t9 from mkt_cl_clientes c
    where c.empresa_id = p_empresa and coalesce(c.extra->>'demo', '') <> 'true'
  ), a as materialized (
    select c.id, trim(concat_ws(' ', c.name, c.surname)) nombre, c.status, c.start_date, c.duration, mkt_nombre_palabras(concat_ws(' ', c.name, c.surname)) w, mkt_tel9(c.phone) t9,
      p.name coach, lower(trim(p.email)) coach_email,
      -- Semanas parada: mientras la pausa sigue abierta, hasta hoy.
      (select coalesce(sum(greatest(0, coalesce(x.fecha_fin, current_date) - x.fecha_inicio)), 0) from pausas x where x.client_id = c.id and x.estado in ('activa', 'finalizada') and x.fecha_inicio <= current_date)::int pausa
    from clients c left join profiles p on p.id = c.coach_id where org is not null and c.organization_id = org
  ), une as materialized ( -- la misma persona en las dos apps, con la regla de mkt_ghl_traer
    select k.id cliente_id, a.id anterior_id, row_number() over (partition by k.id order by (a.t9 = k.t9) desc nulls last, (a.status = 'activo') desc, a.start_date desc nulls last, a.id desc) n
    from k join a on (a.t9 = k.t9 and a.w && k.w) or (cardinality(a.w) > 1 and cardinality(k.w) > 1 and (a.w <@ k.w or k.w <@ a.w))
  ), filas as (
    select k.id cliente_id, k.nombre, coalesce(e.nombre, a.coach, (select c.coach from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.estado = 'activa' order by c.fecha desc limit 1)) coach,
      coalesce(mkt_cl_es_su_coach(p_empresa, k.coach_id), false) or (k.coach_id is null and a.coach_email = yo) suya,
      a.start_date ant_inicio, a.duration ant_semanas, a.pausa ant_pausa, coalesce(k.extra->>'traspaso', '') = 'ghl' traspaso,
      -- Primera planificación en esta app: lo que manda la clienta a hacer, no los mensajes ni los recordatorios que salen solos.
      (select min(t.fecha) from mkt_cl_tareas t where t.cliente_id = k.id and t.tipo in ('workout', 'cardio', 'habito', 'nutri') and coalesce(t.extra->>'auto', '') = '') plan,
      m.semana0, m.semanas, m.nota, m.updated_at::date ajustado,
      coalesce((select jsonb_agg(jsonb_build_object('programa', c.programa, 'fecha', coalesce(c.inicio, c.fecha), 'meses', c.meses, 'extra', c.tiempo_extra) order by coalesce(c.inicio, c.fecha), c.created_at)
        from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.estado = 'activa' and c.meses > 0), '[]') compras,
      coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'programa', t.programa, 'fecha', (t.firmado_at at time zone 'Europe/Madrid')::date, 'duracion', t.valores->>'duracion') order by t.firmado_at)
        from mkt_contratos t join mkt_personas p on p.id = t.persona_id where p.cliente_id = k.id and t.estado = 'firmado' and t.para = 'cliente'
          and not exists (select 1 from mkt_compras c where c.id = t.compra_id and c.estado = 'activa' and c.meses > 0)), '[]') contratos
    from k left join une u on u.cliente_id = k.id and u.n = 1 left join a on a.id = u.anterior_id
      left join mkt_cl_equipo e on e.id = k.coach_id left join mkt_cl_renovaciones m on m.cliente_id = k.id
    where k.estado = 'activo'
      -- Baja en la app anterior, donde hoy se lleva el día a día, salvo que después haya comprado aquí.
      and (a.id is null or a.status = 'activo' or exists (select 1 from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.estado = 'activa' and c.created_at > now() - interval '1 year'))
    union all
    -- Activas de la app anterior que aún no tienen ficha aquí.
    select null, a.nombre, a.coach, a.coach_email = yo, a.start_date, a.duration, a.pausa, false, null, null, null, null, null, '[]', '[]'
    from a where a.status = 'activo' and not exists (select 1 from une u where u.anterior_id = a.id)
  )
  select coalesce(jsonb_agg(to_jsonb(f) order by f.nombre), '[]') into r from filas f where todas or f.suya;
  return jsonb_build_object('todas', todas, 'filas', r);
end $$;
revoke all on function public.mkt_renovaciones(uuid) from public, anon;
grant execute on function public.mkt_renovaciones(uuid) to authenticated;

/** Corrige la semana 0 o la duración: el coach, de las suyas. Con todo vacío se vuelve a lo automático. */
create or replace function public.mkt_renovacion_ajustar(p_cliente uuid, p_semana0 date, p_semanas integer, p_nota text) returns void
language plpgsql security definer set search_path = public as $$
declare k mkt_cl_clientes; suya boolean;
begin
  select * into k from mkt_cl_clientes where id = p_cliente;
  if k.id is null then raise exception 'Esa clienta ya no existe'; end if;
  if not mkt_ve_apartado(k.empresa_id, 'renovaciones_todas') then
    if not mkt_ve_apartado(k.empresa_id, 'renovaciones') then raise exception 'sin permiso'; end if;
    select exists (select 1 from jsonb_array_elements(mkt_renovaciones(k.empresa_id)->'filas') f where f->>'cliente_id' = p_cliente::text) into suya;
    if not suya then raise exception 'sin permiso'; end if;
  end if;
  if p_semana0 is null and p_semanas is null and nullif(trim(p_nota), '') is null then delete from mkt_cl_renovaciones where cliente_id = p_cliente; return; end if;
  insert into mkt_cl_renovaciones (cliente_id, empresa_id, semana0, semanas, nota, por) values (p_cliente, k.empresa_id, p_semana0, p_semanas, nullif(trim(left(p_nota, 500)), ''), auth.uid())
  on conflict (cliente_id) do update set semana0 = excluded.semana0, semanas = excluded.semanas, nota = excluded.nota, por = excluded.por, updated_at = now();
end $$;
revoke all on function public.mkt_renovacion_ajustar(uuid, date, integer, text) from public, anon;
grant execute on function public.mkt_renovacion_ajustar(uuid, date, integer, text) to authenticated;

update public.mkt_puestos set apartados = array_append(apartados, 'renovaciones') where clave = 'coach' and not ('renovaciones' = any(apartados));
insert into public.mkt_puestos (empresa_id, clave, nombre, nivel, apartados, orden)
select empresa_id, 'head_coach', 'Head coach', nivel, array_append(apartados, 'renovaciones_todas'), orden + 1 from public.mkt_puestos where clave = 'coach'
on conflict (empresa_id, clave) do nothing;
