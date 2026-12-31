-- Renovaciones: semana 0 y duración puestas aparte (p. ej. las de Notion) también para quien solo está en la app anterior y aún no tiene ficha.
-- anterior_id es clients.id, sin clave ajena: esa tabla es de la app anterior y no se toca. Cuando tenga ficha, siguen valiendo hasta que se corrijan en ella.
create table if not exists public.mkt_cl_renovaciones_anterior (
  anterior_id bigint primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  semana0 date,
  semanas integer check (semanas between 1 and 520),
  nota text,
  updated_at timestamptz not null default now()
);
alter table public.mkt_cl_renovaciones_anterior enable row level security; -- sin políticas: solo se lee con mkt_renovaciones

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
      coalesce(m.semana0, n.semana0) semana0, coalesce(m.semanas, n.semanas) semanas, coalesce(m.nota, n.nota) nota, coalesce(m.updated_at, n.updated_at)::date ajustado,
      coalesce((select jsonb_agg(jsonb_build_object('programa', c.programa, 'fecha', coalesce(c.inicio, c.fecha), 'meses', c.meses, 'extra', c.tiempo_extra) order by coalesce(c.inicio, c.fecha), c.created_at)
        from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.estado = 'activa' and c.meses > 0), '[]') compras,
      coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'programa', t.programa, 'fecha', (t.firmado_at at time zone 'Europe/Madrid')::date, 'duracion', t.valores->>'duracion') order by t.firmado_at)
        from mkt_contratos t join mkt_personas p on p.id = t.persona_id where p.cliente_id = k.id and t.estado = 'firmado' and t.para = 'cliente'
          and not exists (select 1 from mkt_compras c where c.id = t.compra_id and c.estado = 'activa' and c.meses > 0)), '[]') contratos
    from k left join une u on u.cliente_id = k.id and u.n = 1 left join a on a.id = u.anterior_id
      left join mkt_cl_equipo e on e.id = k.coach_id left join mkt_cl_renovaciones m on m.cliente_id = k.id
      left join mkt_cl_renovaciones_anterior n on n.anterior_id = a.id and n.empresa_id = p_empresa and m.cliente_id is null
    where k.estado = 'activo'
      -- Baja en la app anterior, donde hoy se lleva el día a día, salvo que después haya comprado aquí.
      and (a.id is null or a.status = 'activo' or exists (select 1 from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.estado = 'activa' and c.created_at > now() - interval '1 year'))
    union all
    -- Activas de la app anterior que aún no tienen ficha aquí.
    select null, a.nombre, a.coach, a.coach_email = yo, a.start_date, a.duration, a.pausa, false, null, n.semana0, n.semanas, n.nota, n.updated_at::date, '[]', '[]'
    from a left join mkt_cl_renovaciones_anterior n on n.anterior_id = a.id and n.empresa_id = p_empresa where a.status = 'activo' and not exists (select 1 from une u where u.anterior_id = a.id)
  )
  select coalesce(jsonb_agg(to_jsonb(f) order by f.nombre), '[]') into r from filas f where todas or f.suya;
  return jsonb_build_object('todas', todas, 'filas', r);
end $$;
revoke all on function public.mkt_renovaciones(uuid) from public, anon;
grant execute on function public.mkt_renovaciones(uuid) to authenticated;
