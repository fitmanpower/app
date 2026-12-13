-- Apartado Clientes (fase 1: listado y ficha, solo lectura).
-- Lee las tablas de la app antigua (clients, tracking, pagos, renovaciones, pausas, llamadas, menús, fotos)
-- sin tocarlas: funciones SECURITY DEFINER que comprueban que quien llama es miembro de la empresa.

alter table public.mkt_empresas add column if not exists org_clientes uuid;
comment on column public.mkt_empresas.org_clientes is 'organization_id de la app antigua cuyos clientes ve esta empresa.';
update public.mkt_empresas set org_clientes = '6923c26b-426f-4172-b260-e0a528ef1de0'
 where id = '05db256a-9901-4d37-b18a-bb3a19a547be' and org_clientes is null;

create or replace function public.mkt_cli_org(eid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select e.org_clientes from public.mkt_empresas e where e.id = eid and public.mkt_es_miembro(eid);
$$;

create or replace function public.mkt_cli_listado(eid uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare org uuid := public.mkt_cli_org(eid);
begin
  if org is null then raise exception 'sin acceso'; end if;
  return coalesce((
    select json_agg(x order by x.estado, x.inicio desc nulls last) from (
      select c.id, c.name as nombre, c.surname as apellidos, c.phone as telefono,
             c.status as estado, c.start_date as inicio, c.duration as semanas,
             c.weight_init as peso_ini, c.weight_goal as peso_obj, c.no_gym as sin_gym,
             p.name as coach,
             coalesce(pz.semanas, 0) as semanas_pausa,
             case when c.start_date is not null and c.duration is not null
                  then c.start_date + ((c.duration + coalesce(pz.semanas, 0)) * 7) end as fin,
             tk.peso_ult, tk.ult_semana, tk.entrenos_4s, tk.forms_4s,
             pg.pagado, pg.ult_pago, pg.pendientes,
             exists (select 1 from public.pausas a where a.client_id = c.id and a.estado = 'activa') as en_pausa,
             (select r.estado from public.renovaciones r where r.client_id = c.id order by r.created_at desc limit 1) as renovacion
        from public.clients c
        left join public.profiles p on p.id = c.coach_id
        left join lateral (
          select sum(coalesce(a.semanas_descontadas, 0))::int as semanas from public.pausas a
           where a.client_id = c.id and a.estado in ('activa', 'finalizada')) pz on true
        left join lateral (
          select (select t2.weight from public.tracking t2 where t2.client_id = c.id and t2.weight is not null order by t2.week_start desc limit 1) as peso_ult,
                 max(t.week_start) filter (where t.weight is not null or t.form_semanal or t.mon_train or t.tue_train or t.wed_train or t.thu_train or t.fri_train or t.sat_train or t.sun_train) as ult_semana,
                 sum((t.mon_train::int + t.tue_train::int + t.wed_train::int + t.thu_train::int + t.fri_train::int + t.sat_train::int + t.sun_train::int))
                   filter (where t.week_start >= current_date - 28) as entrenos_4s,
                 count(*) filter (where t.week_start >= current_date - 28 and t.form_semanal) as forms_4s
            from public.tracking t where t.client_id = c.id) tk on true
        left join lateral (
          select sum(g.importe) filter (where g.estado = 'pagado') as pagado,
                 max(g.fecha_pago) filter (where g.estado = 'pagado') as ult_pago,
                 count(*) filter (where g.estado = 'pendiente') as pendientes
            from public.pagos g where g.client_id = c.id and not coalesce(g.eliminado, false)) pg on true
       where c.organization_id = org
    ) x), '[]'::json);
end $$;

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
               c.llamada_cada, c.created_at as alta, p.name as coach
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

revoke all on function public.mkt_cli_org(uuid) from public, anon;
revoke all on function public.mkt_cli_listado(uuid) from public, anon;
revoke all on function public.mkt_cli_ficha(uuid, bigint) from public, anon;
grant execute on function public.mkt_cli_listado(uuid) to authenticated;
grant execute on function public.mkt_cli_ficha(uuid, bigint) to authenticated;
