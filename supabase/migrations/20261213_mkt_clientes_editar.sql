-- Clientes fase 2: crear y editar clientas, seguimiento semanal y pagos desde la app nueva.
-- Escribe en las tablas de la app antigua (misma forma que ella) solo a través de estas funciones,
-- que comprueban que quien llama puede editar en la empresa.

create or replace function public.mkt_cli_org_editor(eid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select e.org_clientes from public.mkt_empresas e where e.id = eid and public.mkt_es_miembro(eid, true);
$$;

-- Lista de coaches (perfiles de la app antigua) para elegir en la ficha.
create or replace function public.mkt_cli_coaches(eid uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare org uuid := public.mkt_cli_org(eid);
begin
  if org is null then raise exception 'sin acceso'; end if;
  return coalesce((select json_agg(x order by x.nombre) from (
    select p.id, p.name as nombre from public.profiles p
     where p.organization_id = org and coalesce(p.active, true) and p.role in ('coach', 'head_coach')) x), '[]'::json);
end $$;

-- Crear (cid null) o editar una clienta. Devuelve su id.
create or replace function public.mkt_cli_guardar(eid uuid, cid bigint, d jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare org uuid := public.mkt_cli_org_editor(eid); nuevo bigint;
begin
  if org is null then raise exception 'sin permiso para editar'; end if;
  if cid is null then
    if coalesce(trim(d->>'nombre'), '') = '' then raise exception 'falta el nombre'; end if;
    insert into public.clients (organization_id, name, surname, phone, coach_id, start_date, duration, weight_init, weight_goal, no_gym, notes, status)
    values (org, trim(d->>'nombre'), nullif(trim(d->>'apellidos'), ''), nullif(trim(d->>'telefono'), ''),
            nullif(d->>'coach_id', '')::uuid, nullif(d->>'inicio', '')::date, nullif(d->>'semanas', '')::int,
            nullif(d->>'peso_ini', '')::numeric, nullif(d->>'peso_obj', '')::numeric, coalesce((d->>'sin_gym')::boolean, false),
            nullif(d->>'notas', ''), coalesce(nullif(d->>'estado', ''), 'activo'))
    returning id into nuevo;
    return nuevo;
  end if;
  if not exists (select 1 from public.clients where id = cid and organization_id = org) then raise exception 'cliente no encontrado'; end if;
  update public.clients set
    name        = case when d ? 'nombre' then coalesce(nullif(trim(d->>'nombre'), ''), name) else name end,
    surname     = case when d ? 'apellidos' then nullif(trim(d->>'apellidos'), '') else surname end,
    phone       = case when d ? 'telefono' then nullif(trim(d->>'telefono'), '') else phone end,
    coach_id    = case when d ? 'coach_id' then nullif(d->>'coach_id', '')::uuid else coach_id end,
    start_date  = case when d ? 'inicio' then nullif(d->>'inicio', '')::date else start_date end,
    duration    = case when d ? 'semanas' then nullif(d->>'semanas', '')::int else duration end,
    weight_init = case when d ? 'peso_ini' then nullif(d->>'peso_ini', '')::numeric else weight_init end,
    weight_goal = case when d ? 'peso_obj' then nullif(d->>'peso_obj', '')::numeric else weight_goal end,
    no_gym      = case when d ? 'sin_gym' then coalesce((d->>'sin_gym')::boolean, false) else no_gym end,
    notes       = case when d ? 'notas' then nullif(d->>'notas', '') else notes end,
    status      = case when d ? 'estado' then coalesce(nullif(d->>'estado', ''), status) else status end
  where id = cid;
  return cid;
end $$;

-- Guardar (o crear) la semana de seguimiento de una clienta. semana = lunes.
create or replace function public.mkt_cli_semana(eid uuid, cid bigint, semana date, d jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare org uuid := public.mkt_cli_org_editor(eid); dias jsonb := coalesce(d->'dias', '[]'::jsonb);
begin
  if org is null then raise exception 'sin permiso para editar'; end if;
  if not exists (select 1 from public.clients where id = cid and organization_id = org) then raise exception 'cliente no encontrado'; end if;
  semana := date_trunc('week', semana)::date;
  if not exists (select 1 from public.tracking where client_id = cid and week_start = semana) then
    insert into public.tracking (client_id, week_start, organization_id) values (cid, semana, org);
  end if;
  update public.tracking set
    mon_train = coalesce((dias->>0)::boolean, false), tue_train = coalesce((dias->>1)::boolean, false),
    wed_train = coalesce((dias->>2)::boolean, false), thu_train = coalesce((dias->>3)::boolean, false),
    fri_train = coalesce((dias->>4)::boolean, false), sat_train = coalesce((dias->>5)::boolean, false),
    sun_train = coalesce((dias->>6)::boolean, false), train_apuntado = true,
    weight = nullif(d->>'peso', '')::numeric, weight_comment = nullif(d->>'nota_peso', ''),
    steps = nullif(d->>'pasos', '')::int, form_semanal = coalesce((d->>'formulario')::boolean, false),
    notes = nullif(d->>'notas', ''),
    problema_contratiempo = coalesce((d->>'contratiempo')::boolean, false),
    problema_no_responde = coalesce((d->>'no_responde')::boolean, false),
    problema_no_cumple = coalesce((d->>'no_cumple')::boolean, false),
    problema_detalle = nullif(d->>'problema_detalle', '')
  where client_id = cid and week_start = semana;
end $$;

-- Crear (pid null) o editar un pago; con d.borrar=true lo marca como eliminado (como la app antigua).
create or replace function public.mkt_cli_pago(eid uuid, cid bigint, pid uuid, d jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare org uuid := public.mkt_cli_org_editor(eid); nuevo uuid;
begin
  if org is null then raise exception 'sin permiso para editar'; end if;
  if not exists (select 1 from public.clients where id = cid and organization_id = org) then raise exception 'cliente no encontrado'; end if;
  if pid is null then
    insert into public.pagos (client_id, organization_id, importe, fecha_pago, fecha_vencimiento, estado, metodo_pago, concepto, fase, tipo_venta, closer, setter, numero_cuota, origen, marcado_por, marcado_at)
    values (cid, org, (d->>'importe')::numeric, coalesce(nullif(d->>'fecha', '')::date, current_date),
            case when d->>'estado' = 'pendiente' then nullif(d->>'fecha', '')::date end,
            coalesce(nullif(d->>'estado', ''), 'pagado'), coalesce(nullif(d->>'metodo', ''), 'stripe'),
            nullif(d->>'concepto', ''), nullif(d->>'fase', ''), nullif(d->>'tipo_venta', ''),
            nullif(d->>'closer', ''), nullif(d->>'setter', ''), coalesce(nullif(d->>'cuota', '')::int, 1), 'app', auth.uid(), now())
    returning id into nuevo;
    return nuevo;
  end if;
  if not exists (select 1 from public.pagos where id = pid and client_id = cid) then raise exception 'pago no encontrado'; end if;
  update public.pagos set
    importe     = case when d ? 'importe' then (d->>'importe')::numeric else importe end,
    fecha_pago  = case when d ? 'fecha' then coalesce(nullif(d->>'fecha', '')::date, fecha_pago) else fecha_pago end,
    estado      = case when d ? 'estado' then coalesce(nullif(d->>'estado', ''), estado) else estado end,
    metodo_pago = case when d ? 'metodo' then coalesce(nullif(d->>'metodo', ''), metodo_pago) else metodo_pago end,
    concepto    = case when d ? 'concepto' then nullif(d->>'concepto', '') else concepto end,
    fase        = case when d ? 'fase' then nullif(d->>'fase', '') else fase end,
    tipo_venta  = case when d ? 'tipo_venta' then nullif(d->>'tipo_venta', '') else tipo_venta end,
    eliminado   = case when (d->>'borrar')::boolean then true else eliminado end,
    marcado_por = auth.uid(), marcado_at = now(), updated_at = now()
  where id = pid;
  return pid;
end $$;

-- La ficha devuelve también el id de coach y los campos de semana que se editan.
create or replace function public.mkt_cli_ficha(eid uuid, cid bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare org uuid := public.mkt_cli_org(eid); r json;
begin
  if org is null then raise exception 'sin acceso'; end if;
  if not exists (select 1 from public.clients where id = cid and organization_id = org) then raise exception 'cliente no encontrado'; end if;
  select json_build_object(
    'cliente', (select row_to_json(x) from (
        select c.id, c.name as nombre, c.surname as apellidos, c.phone as telefono, c.status as estado,
               c.start_date as inicio, c.duration as semanas, c.weight_init as peso_ini, c.weight_goal as peso_obj,
               c.no_gym as sin_gym, c.notes as notas, c.menu1_date as menu1, c.plan1_date as plan1,
               c.llamada_cada, c.created_at as alta, p.name as coach, c.coach_id
          from public.clients c left join public.profiles p on p.id = c.coach_id where c.id = cid) x),
    'onboarding', (select row_to_json(x) from (
        select has_pathologies as patologias, pathology_type as patologia, contract_signed as contrato,
               goal_notes_f1 as objetivo, image_permission as permiso_imagen, reserva_pagada
          from public.client_onboarding where client_id = cid order by created_at desc limit 1) x),
    'seguimiento', coalesce((select json_agg(x order by x.semana desc) from (
        select t.week_start as semana, t.weight as peso, t.weight_comment as nota_peso, t.steps as pasos,
               (t.mon_train::int + t.tue_train::int + t.wed_train::int + t.thu_train::int + t.fri_train::int + t.sat_train::int + t.sun_train::int) as entrenos,
               json_build_array(t.mon_train, t.tue_train, t.wed_train, t.thu_train, t.fri_train, t.sat_train, t.sun_train) as dias,
               t.form_semanal as formulario, t.notes as notas,
               t.problema_contratiempo as contratiempo, t.problema_no_responde as no_responde, t.problema_no_cumple as no_cumple, t.problema_detalle,
               nullif(concat_ws(', ', case when t.problema_contratiempo then 'contratiempo' end, case when t.problema_no_responde then 'no responde' end,
                                 case when t.problema_no_cumple then 'no cumple' end, nullif(t.problema_detalle, '')), '') as problemas
          from public.tracking t where t.client_id = cid) x), '[]'::json),
    'pagos', coalesce((select json_agg(x order by x.fecha desc nulls first) from (
        select g.id, coalesce(g.fecha_pago, g.fecha_vencimiento) as fecha, g.importe, g.estado, g.fase, g.numero_cuota as cuota,
               g.metodo_pago as metodo, g.concepto, g.tipo_venta, g.closer, g.setter
          from public.pagos g where g.client_id = cid and not coalesce(g.eliminado, false)) x), '[]'::json),
    'renovaciones', coalesce((select json_agg(x order by x.creada desc) from (
        select r.created_at as creada, r.estado, r.fecha_renovacion as fecha, r.semanas_renovacion as semanas, r.importe,
               r.num_cuotas as cuotas, r.ticket_nombre as ticket, r.motivo_baja, r.fecha_baja, r.notas
          from public.renovaciones r where r.client_id = cid) x), '[]'::json),
    'pausas', coalesce((select json_agg(x order by x.inicio desc nulls last) from (
        select a.estado, a.fecha_inicio as inicio, coalesce(a.fecha_fin, a.fecha_fin_prevista) as fin, a.motivo, a.semanas_descontadas as semanas
          from public.pausas a where a.client_id = cid) x), '[]'::json),
    'llamadas', coalesce((select json_agg(x order by x.numero) from (
        select l.numero, l.tipo, l.fecha_programada as programada, l.fecha_agendada as agendada, l.hora_agendada as hora, l.notas, l.grabacion_url as grabacion
          from public.llamadas l where l.client_id = cid) x), '[]'::json),
    'menus', coalesce((select json_agg(x order by x.numero) from (
        select m.numero_menu as numero, m.fecha_limite as limite, m.fecha_entrega as entrega, m.drive_url as enlace, m.notas
          from public.menu_entregas m where m.client_id = cid) x), '[]'::json),
    'fotos', coalesce((select json_agg(x order by x.semana desc, x.tipo) from (
        select f.week_number as semana, f.photo_type as tipo, f.storage_path as ruta, f.etiqueta
          from public.client_photos f where f.client_id = cid) x), '[]'::json)
  ) into r;
  return r;
end $$;

revoke all on function public.mkt_cli_org_editor(uuid) from public, anon;
revoke all on function public.mkt_cli_coaches(uuid) from public, anon;
revoke all on function public.mkt_cli_guardar(uuid, bigint, jsonb) from public, anon;
revoke all on function public.mkt_cli_semana(uuid, bigint, date, jsonb) from public, anon;
revoke all on function public.mkt_cli_pago(uuid, bigint, uuid, jsonb) from public, anon;
grant execute on function public.mkt_cli_coaches(uuid) to authenticated;
grant execute on function public.mkt_cli_guardar(uuid, bigint, jsonb) to authenticated;
grant execute on function public.mkt_cli_semana(uuid, bigint, date, jsonb) to authenticated;
grant execute on function public.mkt_cli_pago(uuid, bigint, uuid, jsonb) to authenticated;
