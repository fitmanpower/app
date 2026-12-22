-- Estado de llamada ÚNICO (Carlos 22-dic): «resultado» deja de ser un campo aparte y pasa al estado de la cita.
-- Lista: Sin contactar, Pendiente de setteo, Confirmada por setter, Contactada por closer, Pendiente de reagenda, No cualifica,
-- Cancelada | No asiste, Realizada (falta resultado), En follow-up, Reserva, Cerrada, No cerrada, Devolución, Realizada no cualifica.
-- Nuevos: en_fup, reserva, devolucion. «No entra» = No cerrada (con motivo en resultado_motivo). «Sin cerrar» = Realizada.
-- La columna resultado queda sin uso (no se borra por si algo antiguo la lee).

create or replace function public.mkt_estados_cita() returns text[] language sql immutable as $$
  select array['agendada','pendiente_setteo','confirmada','contactada','pendiente_reagenda','no_cualifica_pre','cancelada',
    'no_asiste','realizada','en_fup','reserva','cerrada','no_cerrada','devolucion','realizada_no_cualifica']::text[];
$$;
-- Llamada ya hecha (con o sin resultado).
create or replace function public.mkt_estado_hecha(e text) returns boolean language sql immutable as $$
  select e in ('realizada','en_fup','reserva','cerrada','no_cerrada','devolucion','realizada_no_cualifica');
$$;

-- 1) Datos guardados: el resultado pasa al estado.
update public.mkt_citas set estado = case resultado
    when 'en_fup' then 'en_fup' when 'reserva' then 'reserva' when 'cerrada' then 'cerrada' when 'no_entra' then 'no_cerrada'
    else case when estado in ('agendada','pendiente_setteo','confirmada','contactada') then 'realizada' else estado end end,
  updated_at = now()
where resultado is not null and estado not in ('cancelada', 'no_asiste', 'pendiente_reagenda', 'no_cualifica_pre', 'realizada_no_cualifica');

-- 2) Guardar desde Prellamadas: valida con la lista nueva; «resultado» ya no se escribe.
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

-- 3) Mi agenda: misma lista.
create or replace function public.mkt_mi_cita(p_id uuid, p_estado text) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if not (p_estado = any (mkt_estados_cita())) then
    raise exception 'Estado no válido';
  end if;
  update public.mkt_citas set estado = p_estado where id = p_id and equipo_id in (select id from public.mkt_equipo where user_id = auth.uid());
  get diagnostics n = row_count;
  return n;
end $$;

-- 4) Pedir revisión: cualquier llamada hecha.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.mkt_pedir_revision(uuid,text)'::regprocedure);
  if position($x$c.estado not in ('realizada', 'cerrada', 'no_cerrada', 'realizada_no_cualifica')$x$ in d) = 0 then raise exception 'mkt_pedir_revision: no encuentro la lista'; end if;
  execute replace(d, $x$c.estado not in ('realizada', 'cerrada', 'no_cerrada', 'realizada_no_cualifica')$x$, $x$not mkt_estado_hecha(c.estado)$x$);

  -- 5) Píxel «al pasar al closer»: también los estados nuevos.
  d := pg_get_functiondef('public.mkt_citas_pixel()'::regprocedure);
  if position($x$new.estado in ('confirmada','contactada','realizada','realizada_no_cualifica','cerrada','no_cerrada','no_asiste')$x$ in d) = 0 then raise exception 'mkt_citas_pixel: no encuentro la lista'; end if;
  execute replace(d, $x$new.estado in ('confirmada','contactada','realizada','realizada_no_cualifica','cerrada','no_cerrada','no_asiste')$x$,
    $x$(new.estado in ('confirmada','contactada','no_asiste') or mkt_estado_hecha(new.estado))$x$);

  -- 6) Resumen del CRM: los nuevos cuentan como Realizada; reserva también es venta.
  d := pg_get_functiondef('public.mkt_crm_resumen(uuid,uuid)'::regprocedure);
  if position($x$when 'no_cerrada' then 'Realizada'$x$ in d) = 0 or position($x$a.nombre, c.estado = 'cerrada', null$x$ in d) = 0 then raise exception 'mkt_crm_resumen: no encuentro el texto'; end if;
  d := replace(d, $x$when 'no_cerrada' then 'Realizada'$x$, $x$when 'no_cerrada' then 'Realizada' when 'en_fup' then 'Realizada' when 'reserva' then 'Realizada' when 'devolucion' then 'Realizada'$x$);
  execute replace(d, $x$a.nombre, c.estado = 'cerrada', null$x$, $x$a.nombre, c.estado in ('cerrada', 'reserva'), null$x$);

  -- 7) Nota del lead: llamadas hechas con la lista nueva; compra = cerrada o reserva.
  d := pg_get_functiondef('public.mkt_nota_lead_calc(uuid,jsonb)'::regprocedure);
  if position($x$estado in ('cerrada', 'no_cerrada', 'realizada', 'realizada_no_cualifica')$x$ in d) = 0 then raise exception 'mkt_nota_lead_calc: no encuentro la lista'; end if;
  d := replace(d, $x$estado in ('cerrada', 'no_cerrada', 'realizada', 'realizada_no_cualifica')$x$, $x$mkt_estado_hecha(estado)$x$);
  d := replace(d, $x$count(*) filter (where estado = 'cerrada')$x$, $x$count(*) filter (where estado in ('cerrada', 'reserva'))$x$);
  execute replace(d, $x$select estado = 'cerrada' compra$x$, $x$select estado in ('cerrada', 'reserva') compra$x$);
end $$;

-- 8) Cuando el closer le escribe al lead, «Confirmada por setter» pasa sola a «Contactada por closer».
-- Cuenta el mensaje que el closer manda desde la app (enviado_por = su usuario). Lo que sale solo (recordatorios y flujos,
-- aunque sea desde su número) no cuenta, y lo escrito directamente en el móvil tampoco: no se puede distinguir de lo automático.
-- Nunca pisa un estado más avanzado: solo cambia las que están en «confirmada» y aún no han pasado (o pasaron hace < 2 h).
create or replace function public.mkt_contactada_por_closer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.enviado_por is not distinct from old.enviado_por then return new; end if;
  if new.nos and new.persona_id is not null and coalesce(new.origen, '') not in ('lead', 'ia', 'auto', 'flujo', 'recordatorio', 'sistema') and new.canal <> 'NOTA' then
    update mkt_citas c set estado = 'contactada', updated_at = now(),
      historial = coalesce(c.historial, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        't', now(), 'tipo', 'estado', 'por', 'closer', 'de', 'confirmada', 'a', 'contactada', 'detalle', 'El closer le ha escrito'))
    where c.empresa_id = new.empresa_id and c.persona_id = new.persona_id and c.estado = 'confirmada'
      and c.inicio > now() - interval '2 hours'
      and c.equipo_id is not null
      and new.enviado_por is not null and exists (select 1 from mkt_equipo e where e.id = c.equipo_id and e.user_id = new.enviado_por);
  end if;
  return new;
end $$;
drop trigger if exists mkt_contactada_por_closer on public.mkt_mensajes;
-- También al rellenar enviado_por después (si el webhook guardó antes el mensaje que salió de la app).
create trigger mkt_contactada_por_closer after insert or update of enviado_por on public.mkt_mensajes for each row execute function public.mkt_contactada_por_closer();
