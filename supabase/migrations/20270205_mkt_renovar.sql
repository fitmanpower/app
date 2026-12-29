-- Renovar desde Servicio › Renovaciones: apuntar la reserva y el programa, y después el pago con su forma de pago.
-- Una renovación es una venta más (mkt_compras y mkt_cobros), sin llamada: por eso los contratos y Finanzas la tratan como a las demás, sin cambiar nada allí.
-- No borra ni cambia nada guardado. Lee «clients» (la app anterior); no la toca.

alter table public.mkt_compras add column if not exists renovacion boolean not null default false;   -- apuntada desde Renovaciones

-- La de 20270204, que ahora también dice la renovación en marcha y quién es en la app anterior.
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
    select k.id cliente_id, null::bigint anterior_id, k.nombre, coalesce(e.nombre, a.coach, (select c.coach from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.estado = 'activa' order by c.fecha desc limit 1)) coach,
      coalesce(mkt_cl_es_su_coach(p_empresa, k.coach_id), false) or (k.coach_id is null and a.coach_email = yo) suya,
      a.start_date ant_inicio, a.duration ant_semanas, a.pausa ant_pausa, coalesce(k.extra->>'traspaso', '') = 'ghl' traspaso,
      -- Primera planificación en esta app: lo que manda la clienta a hacer, no los mensajes ni los recordatorios que salen solos.
      (select min(t.fecha) from mkt_cl_tareas t where t.cliente_id = k.id and t.tipo in ('workout', 'cardio', 'habito', 'nutri') and coalesce(t.extra->>'auto', '') = '') plan,
      coalesce(m.semana0, n.semana0) semana0, coalesce(m.semanas, n.semanas) semanas, coalesce(m.nota, n.nota) nota, coalesce(m.updated_at, n.updated_at)::date ajustado,
      coalesce((select jsonb_agg(jsonb_build_object('programa', c.programa, 'fecha', coalesce(c.inicio, c.fecha), 'meses', c.meses, 'extra', c.tiempo_extra, 'renovacion', c.renovacion) order by coalesce(c.inicio, c.fecha), c.created_at)
        from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.estado = 'activa' and c.meses > 0), '[]') compras,
      coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'programa', t.programa, 'fecha', (t.firmado_at at time zone 'Europe/Madrid')::date, 'duracion', t.valores->>'duracion') order by t.firmado_at)
        from mkt_contratos t join mkt_personas p on p.id = t.persona_id where p.cliente_id = k.id and t.estado = 'firmado' and t.para = 'cliente'
          and not exists (select 1 from mkt_compras c where c.id = t.compra_id and c.estado = 'activa' and c.meses > 0)), '[]') contratos,
      -- La última renovación apuntada aquí: con reserva o ya pagada.
      (select jsonb_build_object('id', c.id, 'persona_id', c.persona_id, 'estado', c.estado, 'programa', c.programa, 'oferta_id', c.oferta_id, 'fecha', c.fecha, 'inicio', c.inicio, 'contratado', c.contratado,
          'cobrado', (select coalesce(sum(b.importe), 0) from mkt_cobros b where b.compra_id = c.id and b.cobrado_el is not null),
          'contrato', (select jsonb_build_object('id', t.id, 'estado', t.estado, 'caduca', t.caduca_at) from mkt_contratos t where t.compra_id = c.id and t.estado <> 'anulado' order by t.enviado_at desc limit 1))
        from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.renovacion and c.estado in ('reserva', 'activa') order by c.estado = 'reserva' desc, c.created_at desc limit 1) renueva
    from k left join une u on u.cliente_id = k.id and u.n = 1 left join a on a.id = u.anterior_id
      left join mkt_cl_equipo e on e.id = k.coach_id left join mkt_cl_renovaciones m on m.cliente_id = k.id
      left join mkt_cl_renovaciones_anterior n on n.anterior_id = a.id and n.empresa_id = p_empresa and m.cliente_id is null
    where k.estado = 'activo'
      -- Baja en la app anterior, donde hoy se lleva el día a día, salvo que después haya comprado aquí.
      and (a.id is null or a.status = 'activo' or exists (select 1 from mkt_compras c join mkt_personas p on p.id = c.persona_id where p.cliente_id = k.id and c.estado = 'activa' and c.created_at > now() - interval '1 year'))
    union all
    -- Activas de la app anterior que aún no tienen ficha aquí.
    select null, a.id, a.nombre, a.coach, a.coach_email = yo, a.start_date, a.duration, a.pausa, false, null, n.semana0, n.semanas, n.nota, n.updated_at::date, '[]', '[]', null
    from a left join mkt_cl_renovaciones_anterior n on n.anterior_id = a.id and n.empresa_id = p_empresa where a.status = 'activo' and not exists (select 1 from une u where u.anterior_id = a.id)
  )
  select coalesce(jsonb_agg(to_jsonb(f) order by f.nombre), '[]') into r from filas f where todas or f.suya;
  return jsonb_build_object('todas', todas, 'filas', r);
end $$;
revoke all on function public.mkt_renovaciones(uuid) from public, anon;
grant execute on function public.mkt_renovaciones(uuid) to authenticated;

/** Es de las suyas, o ve las de todo el equipo. */
create or replace function public.mkt_renovacion_puede(eid uuid, p_cliente uuid, p_anterior bigint) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_ve_apartado(eid, 'renovaciones') and not mkt_ve_apartado(eid, 'renovaciones_todas') then return false; end if;
  return exists (select 1 from jsonb_array_elements(mkt_renovaciones(eid)->'filas') f where (p_cliente is not null and f->>'cliente_id' = p_cliente::text) or (p_cliente is null and f->>'anterior_id' = p_anterior::text));
end $$;
revoke all on function public.mkt_renovacion_puede(uuid, uuid, bigint) from public, anon, authenticated;

/** Su persona del CRM, donde se guardan las ventas. A quien solo está en la app anterior se le crea la ficha con lo que se sabe de allí. */
create or replace function public.mkt_renovacion_persona(eid uuid, p_cliente uuid, p_anterior bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare k mkt_cl_clientes; a record; r uuid;
begin
  if p_cliente is null then
    select c.id, trim(concat_ws(' ', c.name, c.surname)) nombre, nullif(trim(c.phone), '') tel, c.start_date into a from clients c join mkt_empresas e on e.org_clientes = c.organization_id where c.id = p_anterior and e.id = eid;
    if a.id is null then raise exception 'Esa clienta ya no existe'; end if;
    insert into mkt_cl_clientes (empresa_id, nombre, telefono, estado, alta, extra) values (eid, a.nombre, a.tel, 'activo', a.start_date, jsonb_build_object('anterior', a.id)) returning * into k;
  else select * into k from mkt_cl_clientes where id = p_cliente and empresa_id = eid; end if;
  select id into r from mkt_personas where empresa_id = eid and cliente_id = k.id order by created_at limit 1;
  if r is null then
    -- El teléfono solo vale si también coincide algún nombre: en una familia se comparte.
    select id into r from mkt_personas where empresa_id = eid and cliente_id is null
      and (lower(trim(email)) = lower(nullif(trim(k.email), '')) or (tel9 = mkt_tel9(k.telefono) and mkt_nombre_palabras(nombre) && mkt_nombre_palabras(k.nombre))) order by created_at limit 1;
    if r is not null then update mkt_personas set cliente_id = k.id where id = r;
    else insert into mkt_personas (empresa_id, nombre, email, telefono, etapa, cliente_id) values (eid, k.nombre, nullif(trim(k.email), ''), k.telefono, 'cliente', k.id) returning id into r; end if;
  end if;
  return r;
end $$;
revoke all on function public.mkt_renovacion_persona(uuid, uuid, bigint) from public, anon, authenticated;

/** Apunta la reserva (p.fase = 'reserva') o el pago ('pago'), con o sin reserva antes. Devuelve la venta. */
create or replace function public.mkt_renovacion_guardar(p_empresa uuid, p_cliente uuid, p_anterior bigint, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  o record; f mkt_oferta_formas; c mkt_compras; per uuid; dia date := coalesce(nullif(p->>'fecha', '')::date, (now() at time zone 'Europe/Madrid')::date);
  cobra numeric := round(nullif(p->>'recolectado', '')::numeric, 2); antes numeric; prog text; pago boolean := p->>'fase' = 'pago'; met text := nullif(left(trim(p->>'metodo'), 60), '');
begin
  if not mkt_renovacion_puede(p_empresa, p_cliente, p_anterior) then raise exception 'sin permiso'; end if;
  if coalesce(p->>'fase', '') not in ('reserva', 'pago') then raise exception 'Falta decir si es la reserva o el pago'; end if;
  if dia > (now() at time zone 'Europe/Madrid')::date then raise exception 'La fecha del pago no puede ser futura'; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_renovar' || coalesce(p_cliente::text, p_anterior::text)));
  select ofe.id, ofe.nombre, ofe.precio, ofe.producto_id, pr.meses into o from mkt_ofertas ofe join mkt_productos pr on pr.id = ofe.producto_id where ofe.id = nullif(p->>'oferta_id', '')::uuid and ofe.empresa_id = p_empresa and pr.tipo <> 'reserva';
  if o.id is null then raise exception 'Elige el programa'; end if;
  if coalesce(cobra, 0) <= 0 then raise exception 'Pon lo que ha pagado'; end if;
  per := mkt_renovacion_persona(p_empresa, p_cliente, p_anterior);
  select * into c from mkt_compras where persona_id = per and renovacion and estado = 'reserva' limit 1;
  if not pago and c.id is not null then raise exception 'Ya tiene una reserva apuntada'; end if;
  if c.id::text is distinct from nullif(p->>'compra', '') then raise exception 'Su renovación ha cambiado mientras tanto: recarga la página'; end if;
  -- Finanzas reconoce una renovación por el nombre del programa.
  prog := case when o.nombre ~* 'renov' then o.nombre else 'Renovación · ' || o.nombre end;
  if c.id is null then
    insert into mkt_compras (empresa_id, persona_id, producto_id, oferta_id, programa, forma, contratado, meses, fecha, coach, estado, renovacion, creado_por)
    values (p_empresa, per, o.producto_id, o.id, prog, met, o.precio, o.meses, dia, nullif(trim(p->>'coach'), ''), 'reserva', true, auth.uid()) returning * into c;
  end if;
  if not pago then perform mkt_compra_plan(c.id, cobra, dia); return c.id; end if;

  select coalesce(sum(importe), 0) into antes from mkt_cobros where compra_id = c.id and cobrado_el is not null;
  if cobra < antes then raise exception 'Lo cobrado no puede ser menos que la reserva que ya pagó'; end if;
  select * into f from mkt_oferta_formas where id = nullif(p->>'forma_id', '')::uuid and oferta_id = o.id;
  update mkt_compras set producto_id = o.producto_id, oferta_id = o.id, programa = prog, forma_id = f.id, forma = nullif(p->>'forma', ''), cuotas = greatest(coalesce(nullif(p->>'cuotas', '')::int, 1), 1),
    contratado = nullif(p->>'contratado', '')::numeric, meses = o.meses, pagos_medida = mkt_pagos_medida(p->'pagos_medida'), fecha = dia, inicio = nullif(p->>'inicio', '')::date,
    coach = coalesce(coach, nullif(trim(p->>'coach'), '')), estado = 'activa', updated_at = now() where id = c.id;
  perform mkt_compra_plan(c.id, cobra, dia);
  if met is not null then update mkt_cobros set metodo = met where compra_id = c.id and cobrado_el is not null and origen = 'cierre' and concepto <> 'Reserva' and jsonb_array_length(coalesce(mkt_pagos_medida(p->'pagos_medida'), '[]')) = 0; end if;
  -- Lo que duraba hasta hoy queda fijo y la renovación se suma: si también la apuntan en la app anterior, no cuenta dos veces.
  if nullif(p->>'base_semanas', '')::int between 1 and 520 and nullif(p->>'base_semana0', '') is not null then
    insert into mkt_cl_renovaciones as m (cliente_id, empresa_id, semana0, semanas, nota, por)
    select x.cliente_id, p_empresa, (p->>'base_semana0')::date, (p->>'base_semanas')::int, nullif(trim(left(p->>'base_nota', 500)), ''), auth.uid() from mkt_personas x where x.id = per
    on conflict (cliente_id) do update set semana0 = coalesce(m.semana0, excluded.semana0), semanas = excluded.semanas, updated_at = now() where m.semanas is null;
  end if;
  return c.id;
end $$;

/** Quita una reserva: apuntada por error (se borra) o porque al final no renueva (lo cobrado se queda). */
create or replace function public.mkt_renovacion_quitar(p_compra uuid, p_error boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c mkt_compras; cl uuid;
begin
  select * into c from mkt_compras where id = p_compra and renovacion;
  select cliente_id into cl from mkt_personas where id = c.persona_id;
  if c.id is null or cl is null or not mkt_renovacion_puede(c.empresa_id, cl, null) then raise exception 'sin permiso'; end if;
  if c.estado <> 'reserva' then raise exception 'Ya está pagada: se cambia en su ficha del CRM'; end if;
  if p_error then delete from mkt_compras where id = c.id;
  else update mkt_compras set estado = 'anulada', updated_at = now() where id = c.id; end if;
end $$;
do $$
declare f text;
begin
  foreach f in array array['mkt_renovacion_guardar(uuid, uuid, bigint, jsonb)', 'mkt_renovacion_quitar(uuid, boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
