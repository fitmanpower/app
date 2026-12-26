-- Forma de pago «A medida»: pagos acordados en una venta concreta (importe, fecha y método de cada uno), sin tocar el catálogo.
-- · Se guardan en la llamada y pasan al programa del cliente, que saca de ahí su calendario de pagos.
-- · Los pagos marcados como cobrados al cerrar se apuntan uno a uno; los demás quedan pendientes en su fecha.
-- No cambia ni borra nada guardado. Las cuatro funciones que se rehacen son las de antes con «pagos_medida» añadido.

alter table public.mkt_citas add column if not exists pagos_medida jsonb;     -- [{importe, fecha, metodo?, cobrado?}] por fecha, sin la reserva
alter table public.mkt_compras add column if not exists pagos_medida jsonb;

-- Comprueba y ordena los pagos. Lista vacía = no es a medida.
create or replace function public.mkt_pagos_medida(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare r jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then return null; end if;
  if jsonb_array_length(p) > 60 then raise exception 'Son demasiados pagos'; end if;
  if exists (select 1 from jsonb_array_elements(p) x where coalesce((x->>'importe')::numeric, 0) <= 0 or nullif(x->>'fecha', '')::date is null) then
    raise exception 'Cada pago necesita su importe y su fecha';
  end if;
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('importe', round((x->>'importe')::numeric, 2), 'fecha', (x->>'fecha')::date,
      'metodo', nullif(left(trim(x->>'metodo'), 60), ''), 'cobrado', case when (x->>'cobrado')::boolean then true end)) order by (x->>'fecha')::date, i)
    into r from jsonb_array_elements(p) with ordinality y(x, i);
  return r;
end $$;
revoke all on function public.mkt_pagos_medida(jsonb) from public, anon, authenticated;

-- Pone los cobros de un programa con pagos a medida. Igual que mkt_compra_plan: solo mueve los puestos al cerrar.
create or replace function public.mkt_compra_plan_medida(p_compra uuid, p_recolectado numeric, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare c mkt_compras; r record; dif numeric; falta numeric; imp numeric; n int; nuevo uuid; primero uuid;
begin
  select * into c from mkt_compras where id = p_compra;
  n := jsonb_array_length(c.pagos_medida);
  if p_recolectado is not null then
    select round(p_recolectado - coalesce(sum(importe), 0), 2) into dif from mkt_cobros where compra_id = c.id and cobrado_el is not null;
    if dif < 0 then
      for r in select id, importe from mkt_cobros where compra_id = c.id and cobrado_el is not null and origen = 'cierre' and importe > 0
               order by cobrado_el desc, created_at desc, concepto desc loop
        exit when dif >= 0;
        if r.importe <= -dif then delete from mkt_cobros where id = r.id; dif := dif + r.importe;
        else update mkt_cobros set importe = importe + dif where id = r.id; dif := 0; end if;
      end loop;
    end if;
    -- Los marcados como cobrados, cada uno con su fecha y su método.
    if c.estado = 'activa' then
      for r in select x, i, case when n > 1 then 'Pago ' || i || ' de ' || n else 'Pago único' end as concepto
                 from jsonb_array_elements(c.pagos_medida) with ordinality y(x, i) where (x->>'cobrado')::boolean order by i loop
        exit when dif < 0.01;
        continue when exists (select 1 from mkt_cobros where compra_id = c.id and cobrado_el is not null and concepto = r.concepto);
        imp := least((r.x->>'importe')::numeric, dif); dif := round(dif - imp, 2);
        insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, cobrado_el, origen, metodo, creado_por)
        values (c.empresa_id, c.id, r.concepto, imp, (r.x->>'fecha')::date, least((r.x->>'fecha')::date, greatest(p_fecha, (now() at time zone 'Europe/Madrid')::date)), 'cierre', r.x->>'metodo', auth.uid())
        returning id into nuevo;
        primero := coalesce(primero, nuevo);
      end loop;
    end if;
    if dif >= 0.01 then
      insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, cobrado_el, origen, creado_por)
      values (c.empresa_id, c.id, 'Reserva', dif, p_fecha, p_fecha, 'cierre', auth.uid()) returning id into nuevo;
      primero := coalesce(primero, nuevo);
    end if;
    if c.cita_id is not null and primero is not null then update mkt_comprobantes set cobro_id = primero where cita_id = c.cita_id and cobro_id is null; end if;
  end if;
  delete from mkt_cobros where compra_id = c.id and cobrado_el is null and origen = 'cierre';
  if c.estado <> 'activa' then return; end if;
  select coalesce(c.contratado, 0) - coalesce(sum(importe), 0) into falta from mkt_cobros where compra_id = c.id;
  -- Del último pago al primero: lo ya cobrado descuenta de los primeros.
  for r in select x, case when n > 1 then 'Pago ' || i || ' de ' || n else 'Pago único' end as concepto from jsonb_array_elements(c.pagos_medida) with ordinality y(x, i) order by i desc loop
    exit when falta < 0.01;
    select least((r.x->>'importe')::numeric - coalesce(sum(importe), 0), falta) into imp from mkt_cobros where compra_id = c.id and concepto = r.concepto;
    continue when imp < 0.01;
    falta := round(falta - imp, 2);
    insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, origen, metodo, creado_por)
    values (c.empresa_id, c.id, r.concepto, imp, (r.x->>'fecha')::date, 'cierre', r.x->>'metodo', auth.uid());
  end loop;
  if falta >= 0.01 then
    insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, origen, creado_por)
    values (c.empresa_id, c.id, 'Resto', falta, (p_fecha + make_interval(months => 1))::date, 'cierre', auth.uid());
  end if;
end $$;
revoke all on function public.mkt_compra_plan_medida(uuid, numeric, date) from public, anon, authenticated;

-- ───── Las de antes, con los pagos a medida ─────
create or replace function public.mkt_compra_plan(p_compra uuid, p_recolectado numeric, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare
  c mkt_compras; f mkt_oferta_formas; r record; pagado numeric; dif numeric; n int; hechas int; k int; falta numeric; cuota numeric; i int; plan jsonb := '[]'; nuevo uuid; imp numeric; pal text;
begin
  select * into c from mkt_compras where id = p_compra;
  if c.id is null then return; end if;
  if jsonb_array_length(coalesce(c.pagos_medida, '[]')) > 0 then perform mkt_compra_plan_medida(p_compra, p_recolectado, p_fecha); return; end if;
  n := greatest(coalesce(c.cuotas, 1), 1);
  select * into f from mkt_oferta_formas where id = c.forma_id;
  if f.id is not null then plan := coalesce(mkt_forma_pagos(f, n, c.contratado), '[]'); end if;
  if jsonb_array_length(plan) > 0 then n := jsonb_array_length(plan); end if;
  pal := case when f.tipo = 'plan' then 'Pago ' else 'Cuota ' end;
  select coalesce(sum(importe), 0) into pagado from mkt_cobros where compra_id = c.id and cobrado_el is not null;
  if p_recolectado is not null then
    dif := round(p_recolectado - pagado, 2);
    if dif < 0 then
      for r in select id, importe from mkt_cobros where compra_id = c.id and cobrado_el is not null and origen = 'cierre' and importe > 0
               order by cobrado_el desc, created_at desc loop
        exit when dif >= 0;
        if r.importe <= -dif then delete from mkt_cobros where id = r.id; dif := dif + r.importe;
        else update mkt_cobros set importe = importe + dif where id = r.id; dif := 0; end if;
      end loop;
    elsif dif > 0 then
      select count(*) into hechas from mkt_cobros where compra_id = c.id and cobrado_el is not null and importe > 0 and concepto <> 'Reserva';
      insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, cobrado_el, origen, metodo, creado_por)
      values (c.empresa_id, c.id, case when c.estado = 'reserva' then 'Reserva' when n > 1 then pal || least(hechas + 1, n) || ' de ' || n else 'Pago único' end,
        dif, p_fecha, p_fecha, 'cierre', c.forma, auth.uid()) returning id into nuevo;
      if c.cita_id is not null then update mkt_comprobantes set cobro_id = nuevo where cita_id = c.cita_id and cobro_id is null; end if;
    end if;
  end if;
  delete from mkt_cobros where compra_id = c.id and cobrado_el is null and origen = 'cierre';
  if c.estado <> 'activa' then return; end if;
  select coalesce(c.contratado, 0) - coalesce(sum(importe), 0) into falta from mkt_cobros where compra_id = c.id;
  if falta < 0.01 then return; end if;
  if jsonb_array_length(plan) > 0 then
    -- Del último pago al primero: lo ya cobrado descuenta de los primeros.
    for i in reverse n..1 loop
      exit when falta < 0.01;
      select least((plan->(i - 1)->>'importe')::numeric - coalesce(sum(importe), 0), falta) into imp from mkt_cobros where compra_id = c.id and concepto = pal || i || ' de ' || n;
      continue when imp < 0.01;
      falta := round(falta - imp, 2);
      insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, origen, creado_por)
      values (c.empresa_id, c.id, pal || i || ' de ' || n, imp,
        (p_fecha + make_interval(months => coalesce((plan->(i - 1)->>'meses')::int, 0), days => coalesce((plan->(i - 1)->>'dias')::int, 0)))::date, 'cierre', auth.uid());
    end loop;
    if falta >= 0.01 then
      insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, origen, creado_por)
      values (c.empresa_id, c.id, 'Resto', falta, (p_fecha + make_interval(months => 1))::date, 'cierre', auth.uid());
    end if;
    return;
  end if;
  select count(*) into hechas from mkt_cobros where compra_id = c.id and importe > 0 and concepto <> 'Reserva';
  k := greatest(n - hechas, 1);
  cuota := round(falta / k, 2);
  for i in 1..k loop
    insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, origen, creado_por)
    values (c.empresa_id, c.id, case when n > 1 and hechas < n then 'Cuota ' || (hechas + i) || ' de ' || n when hechas > 0 then 'Resto' else 'Pago único' end,
      case when i = k then falta - cuota * (k - 1) else cuota end,
      (p_fecha + make_interval(months => hechas + i - 1))::date, 'cierre', auth.uid());
  end loop;
end $$;

create or replace function public.mkt_citas_compra() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c mkt_compras; o record; f mkt_oferta_formas; dia date; economico boolean; n int;
begin
  if current_setting('mkt.cobros', true) = '1' then return null; end if;   -- el cambio viene de un cobro
  select * into c from mkt_compras where cita_id = new.id;
  if new.estado in ('cerrada', 'reserva') and new.persona_id is not null then
    economico := c.id is null or tg_op = 'INSERT' or (new.estado, new.oferta_id, new.forma_id, new.cuotas, new.pago_metodo, new.contratado, new.recolectado, new.pagos_medida)
      is distinct from (old.estado, old.oferta_id, old.forma_id, old.cuotas, old.pago_metodo, old.contratado, old.recolectado, old.pagos_medida);
    dia := (coalesce(new.resultado_at, now()) at time zone 'Europe/Madrid')::date;
    select ofe.nombre, ofe.producto_id, p.meses into o from mkt_ofertas ofe left join mkt_productos p on p.id = ofe.producto_id
      where ofe.id = new.oferta_id and ofe.empresa_id = new.empresa_id;
    select * into f from mkt_oferta_formas where id = new.forma_id and empresa_id = new.empresa_id;
    n := coalesce(new.cuotas, substring(new.pago_metodo from '(\d+) (?:plazos|cuotas)')::int, 1);
    insert into mkt_compras (empresa_id, persona_id, cita_id, producto_id, oferta_id, forma_id, programa, forma, cuotas, contratado, meses, tiempo_extra, fecha, inicio, coach, equipo_id, estado, creado_por, pagos_medida)
    values (new.empresa_id, new.persona_id, new.id, o.producto_id, case when o.nombre is null then null else new.oferta_id end, f.id, coalesce(o.nombre, 'Programa sin elegir'), new.pago_metodo, n,
      new.contratado, o.meses, new.tiempo_extra, dia, new.inicio_programa, new.coach, new.equipo_id, case new.estado when 'reserva' then 'reserva' else 'activa' end, auth.uid(), new.pagos_medida)
    on conflict (cita_id) do update set persona_id = excluded.persona_id, producto_id = excluded.producto_id, oferta_id = excluded.oferta_id, forma_id = excluded.forma_id,
      programa = excluded.programa, forma = excluded.forma, cuotas = excluded.cuotas, contratado = excluded.contratado, meses = excluded.meses,
      tiempo_extra = excluded.tiempo_extra, fecha = excluded.fecha, inicio = excluded.inicio, coach = excluded.coach, equipo_id = excluded.equipo_id,
      estado = excluded.estado, pagos_medida = excluded.pagos_medida, updated_at = now()
    returning * into c;
    if economico then
      perform set_config('mkt.cobros', '1', true);
      perform mkt_compra_plan(c.id, new.recolectado, dia);
      if new.contratado > 0 and new.recolectado >= new.contratado and not coalesce(new.pago_ok, false) then
        update mkt_citas set pago_ok = true where id = new.id;
      elsif tg_op = 'UPDATE' and new.pago_ok and old.contratado > 0 and old.recolectado >= old.contratado and coalesce(new.recolectado, 0) < new.contratado then
        update mkt_citas set pago_ok = false where id = new.id;
      end if;
      perform set_config('mkt.cobros', '', true);
    end if;
  elsif c.id is not null and new.estado is distinct from old.estado then
    -- Ya no es una venta: se quitan los cobros pendientes. Si se marcó por error y no hay ningún cobro de verdad, se borra.
    perform set_config('mkt.cobros', '1', true);
    delete from mkt_cobros where compra_id = c.id and cobrado_el is null;
    if new.estado = 'devolucion' then update mkt_compras set estado = 'devolucion', updated_at = now() where id = c.id;
    elsif exists (select 1 from mkt_cobros where compra_id = c.id and origen <> 'cierre') then update mkt_compras set estado = 'anulada', updated_at = now() where id = c.id;
    else delete from mkt_compras where id = c.id; end if;
    perform set_config('mkt.cobros', '', true);
  end if;
  return null;
end $$;
drop trigger if exists zz_mkt_citas_compra on public.mkt_citas;
create trigger zz_mkt_citas_compra after insert or update of estado, oferta_id, forma_id, cuotas, pago_metodo, contratado, recolectado, inicio_programa, coach, tiempo_extra, persona_id, equipo_id, pagos_medida
  on public.mkt_citas for each row execute function public.mkt_citas_compra();

create or replace function public.mkt_compra_crear(p_persona uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid; o record; f mkt_oferta_formas; id_nuevo uuid; dia date := coalesce(nullif(p->>'fecha', '')::date, (now() at time zone 'Europe/Madrid')::date);
begin
  select empresa_id into eid from mkt_personas where id = p_persona;
  if eid is null then raise exception 'No existe esa persona'; end if;
  if not (mkt_es_miembro(eid, true) or mkt_ve_apartado(eid, 'crm_clientes') or mkt_ve_apartado(eid, 'conv_closer')) then raise exception 'No puedes añadir programas'; end if;
  select ofe.id, ofe.nombre, ofe.producto_id, pr.meses into o from mkt_ofertas ofe left join mkt_productos pr on pr.id = ofe.producto_id
    where ofe.id = nullif(p->>'oferta_id', '')::uuid and ofe.empresa_id = eid;
  if o.id is null then raise exception 'Elige la oferta'; end if;
  select * into f from mkt_oferta_formas where id = nullif(p->>'forma_id', '')::uuid and oferta_id = o.id;
  insert into mkt_compras (empresa_id, persona_id, producto_id, oferta_id, forma_id, programa, forma, cuotas, contratado, meses, fecha, inicio, coach, creado_por, pagos_medida)
  values (eid, p_persona, o.producto_id, o.id, f.id, o.nombre, nullif(p->>'forma', ''), greatest(coalesce(nullif(p->>'cuotas', '')::int, 1), 1), nullif(p->>'contratado', '')::numeric, o.meses, dia,
    nullif(p->>'inicio', '')::date, nullif(trim(p->>'coach'), ''), auth.uid(), mkt_pagos_medida(p->'pagos_medida'))
  returning id into id_nuevo;
  perform mkt_compra_plan(id_nuevo, coalesce(nullif(p->>'recolectado', '')::numeric, 0), dia);
  return id_nuevo;
end $$;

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
    tiempo_extra     = case when p ? 'tiempo_extra' then nullif(trim(p->>'tiempo_extra'),'') else tiempo_extra end,
    forma_id         = case when p ? 'forma_id' then nullif(p->>'forma_id','')::uuid else forma_id end,
    cuotas           = case when p ? 'cuotas' then nullif(p->>'cuotas','')::int else cuotas end,
    pagos_medida     = case when p ? 'pagos_medida' then mkt_pagos_medida(p->'pagos_medida') else pagos_medida end,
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
