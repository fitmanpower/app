-- Pagos cobrados en la app (mkt_cobros) y su fila en el Sheet de Finanzas (mkt_fin_pagos, espejo de la pestaña Ingresos).
-- La función mkt-metricas escribe la fila del pago que falta (una vez, con ID «app-…»); nunca cambia ni borra filas que ya estén.
-- Solo crea tablas y funciones nuevas: no toca nada guardado.

-- Palabras de un nombre, sin tildes, mayúsculas ni partículas.
create or replace function public.mkt_nombre_palabras(t text) returns text[] language sql immutable set search_path = public as $$
  select coalesce(array_agg(distinct w), '{}') from regexp_split_to_table(translate(lower(coalesce(t, '')), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc'), '[^a-z0-9]+') w
  where length(w) > 1 and w not in ('de', 'del', 'la', 'las', 'los', 'el', 'da', 'do', 'dos')
$$;

-- Lo que la app ha escrito en el Sheet. Una vez «escrito» no se repite, aunque alguien cambie o borre la fila.
create table if not exists public.mkt_fin_apuntes (
  id uuid primary key default gen_random_uuid(),   -- en el Sheet, columna ID: app-<id>
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cobro_id uuid not null unique,                   -- sin clave ajena: el cobro puede rehacerse al corregir el cierre
  persona_id uuid, importe numeric, fecha date,
  estado text not null default 'enviando' check (estado in ('forzar', 'enviando', 'escrito')),
  tomado_at timestamptz not null default now(),
  escrito_at timestamptz
);
create index if not exists mkt_fin_apuntes_persona on public.mkt_fin_apuntes (empresa_id, persona_id);
alter table public.mkt_fin_apuntes enable row level security;
revoke all on public.mkt_fin_apuntes from anon, authenticated;
grant all on public.mkt_fin_apuntes to service_role;

-- Cada cobro de los últimos 120 días con lo que se sabe de él en el Sheet. Cada fila del Sheet vale para un solo cobro.
-- Casa por persona (email o teléfono en las notas, o el nombre), importe (o el 88 % si va por SeQura: el resto llega al año) y fecha cercana.
--   ok       tiene su fila                          · doble    tiene su fila y hay otra igual, y una de las dos la escribió la app
--   previsto está en el Sheet, pero sin recibir     · duda     hay una fila parecida y no es seguro que sea la suya
--   apuntado la app la escribió y ya no se reconoce · falta    no está
create or replace function public.mkt_fin_casar(p_empresa uuid)
returns table (cobro_id uuid, estado text, fila int, fecha_hoja date)
language plpgsql stable security definer set search_path = public as $$
declare r record; cobs uuid[] := '{}'; filas uuid[] := '{}'; ests text[] := '{}'; n int;
begin
  for r in
    with k as (
      select k.id, k.importe, k.cobrado_el, nullif(lower(trim(p.email)), '') em, coalesce(p.tel9, mkt_tel9(p.telefono)) tel, mkt_nombre_palabras(p.nombre) ws, 'app-' || a.id clave
      from mkt_cobros k join mkt_compras c on c.id = k.compra_id join mkt_personas p on p.id = c.persona_id left join mkt_fin_apuntes a on a.cobro_id = k.id
      where k.empresa_id = p_empresa and k.cobrado_el >= current_date - 120
    ), h as (
      select f.id, f.recaudado, f.fecha, f.fila, f.recibido, f.id_hoja, coalesce(f.metodo, '') ~* 'sequra' financiado, lower(coalesce(f.notas, '')) notas,
        regexp_replace(coalesce(f.notas, ''), '[ .+-]', '', 'g') pegadas, mkt_nombre_palabras(f.cliente) ws
      from mkt_fin_pagos f where f.empresa_id = p_empresa and f.fecha between current_date - 155 and current_date + 45
    ), pares as (
      select k.id cob, h.id hoja, h.recibido, abs(h.fecha - k.cobrado_el) dias, h.fila, h.id_hoja,
        case when h.id_hoja = k.clave then 0
          when not (abs(h.recaudado - k.importe) < 0.02 or (h.financiado and abs(h.recaudado - k.importe * 0.88) < 0.02)) then null
          when k.em is not null and strpos(h.notas, k.em) > 0 then 1 when length(k.tel) = 9 and strpos(h.pegadas, k.tel) > 0 then 1
          when k.ws = h.ws and cardinality(k.ws) > 1 then 2
          when least(cardinality(k.ws), cardinality(h.ws)) > 1 and (k.ws <@ h.ws or h.ws <@ k.ws) then 3
          when k.ws && h.ws or cardinality(k.ws) = 0 then 4 end quien
      from k join h on h.id_hoja = k.clave or abs(h.fecha - k.cobrado_el) <= case when h.recibido then 10 else 31 end
    )
    select *, case when quien = 4 then 'duda' when recibido then 'ok' else 'previsto' end est from pares
    where quien < 4 or (quien = 4 and dias <= 5)
    order by quien = 4, not recibido, quien, dias, pares.fila, cob
  loop
    n := array_position(cobs, r.cob);
    if n is null then
      if not r.hoja = any(filas) then cobs := cobs || r.cob; filas := filas || r.hoja; ests := ests || r.est; end if;
    elsif r.est = 'ok' and ests[n] = 'ok' and not r.hoja = any(filas)
      and (r.id_hoja like 'app-%' or exists (select 1 from mkt_fin_pagos f where f.id = filas[n] and f.id_hoja like 'app-%')) then
      ests[n] := 'doble';
    end if;
  end loop;

  return query
    select k.id, coalesce(ests[array_position(cobs, k.id)],
        case when exists (select 1 from mkt_fin_apuntes a where a.empresa_id = p_empresa and a.estado = 'escrito'
          and (a.cobro_id = k.id or (a.persona_id = c.persona_id and a.importe = k.importe and a.fecha = k.cobrado_el and not exists (select 1 from mkt_cobros o where o.id = a.cobro_id))))
        then 'apuntado' else 'falta' end), f.fila, f.fecha
    from mkt_cobros k join mkt_compras c on c.id = k.compra_id left join mkt_fin_pagos f on f.id = filas[array_position(cobs, k.id)]
    where k.empresa_id = p_empresa and k.cobrado_el >= current_date - 120;
end $$;

-- Para las pantallas: la ficha de una persona (cualquiera del equipo) o todos (quien ve Finanzas).
create or replace function public.mkt_cobros_en_finanzas(p_empresa uuid, p_persona uuid default null)
returns table (cobro_id uuid, persona_id uuid, persona text, concepto text, importe numeric, cobrado_el date, estado text, fila int, fecha_hoja date)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_persona is null then
    if not mkt_ve_apartado(p_empresa, 'finanzas') then raise exception 'sin permiso'; end if;
  elsif not mkt_es_miembro(p_empresa) then raise exception 'sin permiso'; end if;
  -- Sin el Sheet leído no se puede decir que falte nada.
  if not exists (select 1 from mkt_fin_pagos f where f.empresa_id = p_empresa) then return; end if;
  return query
    select k.id, c.persona_id, p.nombre, k.concepto, k.importe, k.cobrado_el, m.estado, m.fila, m.fecha_hoja
    from mkt_fin_casar(p_empresa) m join mkt_cobros k on k.id = m.cobro_id join mkt_compras c on c.id = k.compra_id join mkt_personas p on p.id = c.persona_id
    where p_persona is null or c.persona_id = p_persona order by k.cobrado_el desc, k.id;
end $$;

-- «No es esa fila»: la app escribe la suya en la próxima pasada.
create or replace function public.mkt_fin_apuntar_igual(p_cobro uuid) returns void
language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  select empresa_id into eid from mkt_cobros where id = p_cobro and cobrado_el is not null;
  if eid is null or not mkt_es_miembro(eid, true) or not mkt_ve_apartado(eid, 'finanzas') then raise exception 'sin permiso'; end if;
  insert into mkt_fin_apuntes (empresa_id, cobro_id, estado) values (eid, p_cobro, 'forzar') on conflict (cobro_id) do nothing;
end $$;

-- Cobros que toca escribir ahora. Se esperan 10 minutos por si el closer corrige el cierre.
create or replace function public.mkt_fin_por_apuntar(p_empresa uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select k.id from mkt_fin_casar(p_empresa) m join mkt_cobros k on k.id = m.cobro_id left join mkt_fin_apuntes a on a.cobro_id = k.id
  where (m.estado = 'falta' or (m.estado = 'duda' and a.id is not null)) and k.created_at < now() - interval '10 minutes'
    and (a.id is null or a.estado = 'forzar' or (a.estado = 'enviando' and a.tomado_at < now() - interval '5 minutes'))
$$;

-- Reserva los que toca escribir y devuelve su fila, con los nombres de columna de la pestaña Ingresos. Se llama justo después de leer el Sheet.
create or replace function public.mkt_fin_apuntar_tomar(p_empresa uuid) returns table (id uuid, fila jsonb)
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('mkt_fin' || p_empresa::text));
  -- Lo que se envió sin saber si llegó y ya se ve en el Sheet, llegó.
  update mkt_fin_apuntes a set estado = 'escrito', escrito_at = now() where a.empresa_id = p_empresa and a.estado = 'enviando'
    and exists (select 1 from mkt_fin_pagos f where f.empresa_id = p_empresa and f.id_hoja = 'app-' || a.id);
  return query
  with t as (
    insert into mkt_fin_apuntes as a (empresa_id, cobro_id, persona_id, importe, fecha)
    select p_empresa, k.id, c.persona_id, k.importe, k.cobrado_el from mkt_fin_por_apuntar(p_empresa) x(cid) join mkt_cobros k on k.id = x.cid join mkt_compras c on c.id = k.compra_id
    on conflict (cobro_id) do update set estado = 'enviando', tomado_at = now(), persona_id = excluded.persona_id, importe = excluded.importe, fecha = excluded.fecha
    returning a.id, a.cobro_id
  ), d as (
    select t.id apunte, k.*, c.persona_id, c.programa, c.meses, c.contratado, c.tiempo_extra, c.coach, c.cita_id, p.nombre persona, p.email, p.telefono,
      coalesce(ci.setter, p.setter) setter, coalesce(e.nombre, p.closer) closer, k.importe < 0 devuelto,
      k.concepto = 'Reserva' or c.estado = 'reserva' reserva, coalesce(f.tipo = 'financiera' and k.concepto <> 'Reserva', false) financiada, coalesce(f.enlace, '') ~* 'hotmart' hotmart,
      c.programa ~* 'renov' or (c.cita_id is null and exists (select 1 from mkt_compras o where o.persona_id = c.persona_id and o.id <> c.id and o.fecha < c.fecha)) renueva,
      -- Primer pago del programa (sin contar la reserva): ahí van la duración y lo contratado.
      k.id = (select o.id from mkt_cobros o where o.compra_id = c.id and o.cobrado_el is not null and o.importe > 0 and o.concepto <> 'Reserva' order by o.cobrado_el, o.vence, o.concepto, o.id limit 1) primero
    from t join mkt_cobros k on k.id = t.cobro_id join mkt_compras c on c.id = k.compra_id join mkt_personas p on p.id = c.persona_id
    left join mkt_citas ci on ci.id = c.cita_id left join mkt_equipo e on e.id = c.equipo_id left join mkt_oferta_formas f on f.id = c.forma_id
  ), m as (
    select d.*, case
      when d.origen = 'hotmart' or coalesce(d.metodo, '') ~* 'hotmart' then 'Hotmart' when d.metodo ~* 'paypal' then 'Paypal' when d.metodo ~* 'stripe' then 'HK STRIPE'
      when d.metodo ~* 'transfer|wise|sepa' then 'Transferencia HK' when d.metodo ~* 'sequra|klarna|financ' or d.financiada or (d.metodo ~* 'pago único|cuota|plazo' and d.hotmart) then case when d.hotmart then 'Hotmart' else '' end
      else '' end met from d
  )
  select m.apunte, jsonb_build_object(
    'id', 'app-' || m.apunte, 'cliente', coalesce(m.persona, m.email, 'Sin nombre'),
    'nombre', case when m.devuelto then 'DEVOLUCIÓN' when m.reserva then 'Reserva Plaza — ' || m.programa else m.programa || ' (' || m.concepto || ')' end,
    'fecha', m.cobrado_el, 'recibido', true,
    'notas', concat_ws(' ', 'Apuntado por la app el ' || to_char(now() at time zone 'Europe/Madrid', 'DD/MM/YYYY') || '; falta comprobarlo en el banco.',
      case when m.financiada then 'Financiado: si es SeQura, repartir 88 % ahora y 12 % al año.' end,
      case when m.met = '' then 'Método en la app: ' || coalesce(m.metodo, 'sin indicar') || '.' end, 'Tiempo extra: ' || nullif(m.tiempo_extra, '') || '.', 'Ref. ' || m.ref || '.', m.nota,
      'Email: ' || nullif(m.email, '') || '.', 'Tel.: ' || nullif(m.telefono, '') || '.', 'Ficha: https://team.fitmanpower.com/crm/persona/' || m.persona_id),
    'primer_pago', case when m.primero and not m.devuelto and not m.reserva then 'Yes' else 'No' end,
    'duracion', case when m.primero and not m.devuelto and not m.reserva then case m.meses when 1 then 5 when 3 then 13 when 6 then case when m.renueva then 24 else 25 end when 12 then 52 else round(m.meses * 52 / 12) end end,
    'recaudado', m.importe,
    'contratado', case when m.reserva and not m.devuelto then 0 when m.primero and not m.devuelto then m.contratado end,
    'metodo_pago', nullif(m.met, ''),
    'tipo', case when m.devuelto then 'DEVOLUCIÓN' when m.reserva then 'RESERVA DE PLAZA' when m.renueva then case when m.programa ~* 'basic' then 'RENOVACIÓN BASIC' else 'RENOVACIÓN PREMIUM' end else 'ALTA' end,
    'setter', m.setter, 'closer', m.closer, 'coach', m.coach,
    'mes', extract(month from m.cobrado_el)::int, 'ano', extract(year from m.cobrado_el)::int,
    'empresa', case when m.met in ('Hotmart', 'HK STRIPE', 'Transferencia HK') then 'HONG KONG' end)
  from m order by m.cobrado_el, m.created_at;
end $$;
create or replace function public.mkt_fin_apuntar_hecho(p_ids uuid[]) returns void language sql security definer set search_path = public as $$
  update mkt_fin_apuntes set estado = 'escrito', escrito_at = now() where id = any(p_ids)
$$;

-- Cada 5 minutos: solo si Google Sheets está conectado con permiso para escribir y hay algún cobro por apuntar.
create or replace function public.mkt_fin_apuntar_lanzar() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text; r record;
begin
  for r in select c.empresa_id from mkt_conexiones c where c.herramienta = 'sheets' and c.estado = 'ok' and c.cfg->>'escribir' = 'true'
      and exists (select 1 from mkt_cobros b where b.empresa_id = c.empresa_id and b.cobrado_el >= current_date - 120) loop
    continue when not exists (select 1 from mkt_fin_por_apuntar(r.empresa_id));
    if k is null then select valor into k from mkt_config where clave = 'sync_key'; end if;
    perform net.http_post(url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-metricas?accion=apuntar&empresa=' || r.empresa_id,
      headers := jsonb_build_object('x-sync-key', k, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 60000);
  end loop;
end $$;

revoke all on function public.mkt_nombre_palabras(text), public.mkt_fin_casar(uuid), public.mkt_cobros_en_finanzas(uuid, uuid), public.mkt_fin_apuntar_igual(uuid), public.mkt_fin_por_apuntar(uuid),
  public.mkt_fin_apuntar_tomar(uuid), public.mkt_fin_apuntar_hecho(uuid[]), public.mkt_fin_apuntar_lanzar() from public, anon, authenticated;
grant execute on function public.mkt_cobros_en_finanzas(uuid, uuid), public.mkt_fin_apuntar_igual(uuid) to authenticated;
grant execute on function public.mkt_fin_apuntar_tomar(uuid), public.mkt_fin_apuntar_hecho(uuid[]) to service_role;

do $$ begin
  if not exists (select 1 from cron.job where jobname = 'mkt-fin-apuntar') then
    perform cron.schedule('mkt-fin-apuntar', '2-59/5 * * * *', $c$select public.mkt_fin_apuntar_lanzar()$c$);
  end if;
end $$;
