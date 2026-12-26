-- Al cerrar una venta (o añadir un programa a mano), la persona del CRM queda unida a su ficha de Clientes; si no tiene, se crea.
-- Los datos del programa no se copian: la ficha los lee de mkt_compras. Solo crea funciones y un disparador; no cambia nada guardado.

create or replace function public.mkt_venta_cliente() returns trigger
language plpgsql security definer set search_path = public as $$
declare c mkt_compras; p mkt_personas; cl uuid; co uuid; ws text[];
begin
  if tg_op = 'DELETE' then c := old; else c := new; end if;
  select * into p from mkt_personas where id = c.persona_id;
  if p.id is null then return null; end if;

  if tg_op <> 'DELETE' and c.estado = 'activa' then
    ws := mkt_nombre_palabras(p.nombre);
    select id into cl from mkt_cl_clientes where id = p.cliente_id and empresa_id = c.empresa_id;
    if cl is null and nullif(trim(p.email), '') is not null then
      select id into cl from mkt_cl_clientes where empresa_id = c.empresa_id and lower(trim(email)) = lower(trim(p.email)) and coalesce(extra->>'demo', '') <> 'true' order by creado limit 1;
    end if;
    -- El teléfono solo vale si también coincide algún nombre: en una familia se comparte.
    if cl is null and length(coalesce(p.tel9, mkt_tel9(p.telefono))) = 9 then
      select id into cl from mkt_cl_clientes where empresa_id = c.empresa_id and mkt_tel9(telefono) = coalesce(p.tel9, mkt_tel9(p.telefono)) and mkt_nombre_palabras(nombre) && ws
        and coalesce(extra->>'demo', '') <> 'true' order by creado limit 1;
    end if;
    -- El coach se elige solo si su nombre encaja con uno, y solo uno, del equipo de Clientes.
    if cardinality(mkt_nombre_palabras(c.coach)) > 0 then
      select (array_agg(e.id))[1] into co from mkt_cl_equipo e where e.empresa_id = c.empresa_id and coalesce(e.email, '') not like '%@ejemplo.com'
        and (mkt_nombre_palabras(e.nombre) <@ mkt_nombre_palabras(c.coach) or mkt_nombre_palabras(c.coach) <@ mkt_nombre_palabras(e.nombre)) having count(*) = 1;
    end if;
    if cl is null then
      insert into mkt_cl_clientes (empresa_id, nombre, email, telefono, estado, alta, coach_id, extra)
      values (c.empresa_id, coalesce(nullif(trim(p.nombre), ''), p.email, 'Clienta nueva'), nullif(trim(p.email), ''), p.telefono, 'activo', coalesce(c.inicio, c.fecha), co, jsonb_build_object('venta', c.id))
      returning id into cl;
    else
      update mkt_cl_clientes set coach_id = coalesce(coach_id, co),
        -- La que creó esta misma venta sigue su fecha de inicio; las demás conservan la suya.
        alta = case when extra->>'venta' = c.id::text and tg_op = 'UPDATE' and alta is not distinct from coalesce(old.inicio, old.fecha) then coalesce(c.inicio, c.fecha) else alta end,
        -- Renovación, o venta que se deshizo y se vuelve a cerrar.
        estado = case when estado = 'archivado' and (tg_op = 'INSERT' or old.estado <> 'activa') then 'activo' else estado end
      where id = cl;
    end if;
    if p.cliente_id is distinct from cl then update mkt_personas set cliente_id = cl where id = p.id; end if;
  elsif (tg_op = 'DELETE' or (c.estado = 'anulada' and old.estado <> 'anulada')) and p.cliente_id is not null then
    -- La venta se marcó por error: la ficha que creó se archiva (no se borra), si nadie ha trabajado en ella.
    update mkt_cl_clientes k set estado = 'archivado' where k.id = p.cliente_id and k.extra->>'venta' = c.id::text and k.estado = 'activo'
      and not exists (select 1 from mkt_compras o where o.persona_id = p.id and o.id <> c.id and o.estado in ('activa', 'devolucion'))
      and not exists (select 1 from mkt_cl_tareas t where t.cliente_id = k.id);
  end if;
  return null;
end $$;
revoke all on function public.mkt_venta_cliente() from public, anon, authenticated;
drop trigger if exists zz_mkt_venta_cliente on public.mkt_compras;
create trigger zz_mkt_venta_cliente after insert or delete or update of estado, persona_id, inicio, fecha, coach on public.mkt_compras
  for each row execute function public.mkt_venta_cliente();

-- Programas de las fichas de Clientes, sin importes: es lo que ve el coach.
create or replace function public.mkt_cliente_programas(p_empresa uuid)
returns table (id uuid, cliente_id uuid, persona_id uuid, programa text, meses numeric, tiempo_extra text, fecha date, inicio date, coach text, estado text, notas_coach text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_miembro(p_empresa) then raise exception 'sin permiso'; end if;
  return query select c.id, p.cliente_id, p.id, c.programa, c.meses, c.tiempo_extra, c.fecha, c.inicio, c.coach, c.estado, ci.notas_coach
    from mkt_compras c join mkt_personas p on p.id = c.persona_id left join mkt_citas ci on ci.id = c.cita_id
    where c.empresa_id = p_empresa and p.cliente_id is not null and c.estado in ('activa', 'devolucion') order by coalesce(c.inicio, c.fecha) desc, c.created_at desc;
end $$;
revoke all on function public.mkt_cliente_programas(uuid) from public, anon;
grant execute on function public.mkt_cliente_programas(uuid) to authenticated;
