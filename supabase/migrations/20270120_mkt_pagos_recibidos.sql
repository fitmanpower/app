-- Pagos que avisan solos (Hotmart; el mismo sitio valdrá para Stripe). Los recibe la función mkt-cobros.
-- · Cada pago se une a su cliente por el email o el teléfono con el que compró, y marca como cobrado el pago que le toca de su programa.
-- · Si no se sabe con seguridad de quién es o a qué corresponde, no se adivina: se queda recibido y se une a mano con un clic.
-- · Una devolución o un contracargo apunta el importe en negativo.
-- No cambia ni borra nada guardado.

create table if not exists public.mkt_pagos_recibidos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  origen text not null check (origen in ('hotmart', 'stripe')),
  ref text not null,                 -- código de la transacción
  estado text not null default 'pagado' check (estado in ('pagado', 'devuelto', 'devuelto_parte')),
  importe numeric not null,
  moneda text not null default 'EUR',
  fecha date not null,
  producto text,
  codigo text,                       -- código de la oferta en Hotmart (el «off=» del enlace)
  nombre text,
  email text,
  telefono text,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  cobro_id uuid references public.mkt_cobros(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, origen, ref)
);
create index if not exists mkt_pagos_recibidos_persona on public.mkt_pagos_recibidos (persona_id);
create index if not exists mkt_pagos_recibidos_cobro on public.mkt_pagos_recibidos (cobro_id);
create index if not exists mkt_pagos_recibidos_fecha on public.mkt_pagos_recibidos (empresa_id, fecha desc);

-- Quién los ve y los une: administradores y editores, closers, coaches y Finanzas.
create or replace function public.mkt_pagos_ve(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_es_miembro(eid) and (mkt_es_miembro(eid, true) or mkt_ve_apartado(eid, 'conv_closer') or mkt_ve_apartado(eid, 'crm_clientes') or mkt_ve_apartado(eid, 'finanzas'));
$$;
revoke all on function public.mkt_pagos_ve(uuid) from public, anon;
grant execute on function public.mkt_pagos_ve(uuid) to authenticated;
alter table public.mkt_pagos_recibidos enable row level security;
create policy leer on public.mkt_pagos_recibidos for select to authenticated using (public.mkt_pagos_ve(empresa_id));
revoke all on public.mkt_pagos_recibidos from anon, authenticated;
grant select on public.mkt_pagos_recibidos to authenticated;
grant all on public.mkt_pagos_recibidos to service_role;

create or replace function public.mkt_tel9(t text) returns text language sql immutable set search_path = public as $$
  select case when length(regexp_replace(coalesce(t, ''), '\D', '', 'g')) >= 9 then right(regexp_replace(t, '\D', '', 'g'), 9) end;
$$;

-- De quién es: por el email y, si no lo tiene nadie, por el teléfono. Vacío si no aparece o si hay más de una ficha posible.
create or replace function public.mkt_pago_persona(eid uuid, p_email text, p_tel text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare ids uuid[]; em text := nullif(lower(trim(p_email)), ''); t text := mkt_tel9(p_tel);
begin
  if em is not null then
    select array_agg(distinct x.id) into ids from (
      select id from mkt_personas where empresa_id = eid and lower(email) = em
      union select persona_id from mkt_citas where empresa_id = eid and lower(email) = em and persona_id is not null) x;
  end if;
  if ids is null and t is not null then
    select array_agg(distinct x.id) into ids from (
      select id from mkt_personas where empresa_id = eid and tel9 = t
      union select persona_id from mkt_citas where empresa_id = eid and mkt_tel9(telefono) = t and persona_id is not null) x;
  end if;
  return case when cardinality(ids) = 1 then ids[1] end;
end $$;

-- Une un pago con el cobro que le toca. Solo si el importe cuadra: el del cobro o, con financiera, el precio de su enlace (lleva el recargo).
-- Si al cerrar se apuntó junta la reserva y lo cobrado, se separan: cada una llega en su propio pago.
create or replace function public.mkt_pago_casar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p mkt_pagos_recibidos; b record; separar boolean;
begin
  select * into p from mkt_pagos_recibidos where id = p_id for update;
  if p.id is null then return; end if;
  if p.cobro_id is null and p.estado = 'pagado' and p.moneda = 'EUR' and p.persona_id is not null then
    -- Dos pagos de la misma persona a la vez no se quedan con el mismo cobro.
    perform pg_advisory_xact_lock(hashtextextended('mkt_pago:' || p.persona_id, 0));
    select k.id, k.empresa_id, k.compra_id, k.importe, k.concepto, k.cobrado_el, k.metodo, f.reserva, coalesce(e.suyo, false) as suyo into b
      from mkt_cobros k join mkt_compras c on c.id = k.compra_id left join mkt_oferta_formas f on f.id = c.forma_id
      cross join lateral (select substring(f.enlace from '[?&]off=([^&#]+)') = p.codigo as suyo) e   -- pagó con el enlace de su forma de pago
     where c.persona_id = p.persona_id and c.empresa_id = p.empresa_id and c.estado in ('activa', 'reserva')
       and k.ref is null and k.importe > 0 and k.origen in ('cierre', 'manual')
       and (abs(k.importe - p.importe) <= 0.05
         or (e.suyo and k.concepto <> 'Reserva' and f.tipo = 'financiera' and abs(f.precio - p.importe) <= 0.05)
         or (e.suyo and k.concepto <> 'Reserva' and f.reserva > 0 and k.cobrado_el is not null and abs(k.importe - f.reserva - p.importe) <= 0.05))
       -- Ya apuntado por el closer como cobrado esos días, o pendiente.
       and (k.cobrado_el is null or abs(k.cobrado_el - p.fecha) <= 10)
     order by (k.cobrado_el is null), coalesce(e.suyo, false) desc, k.vence, k.created_at limit 1;
    if b.id is not null then
      separar := b.suyo and b.reserva > 0 and b.cobrado_el is not null and b.concepto <> 'Reserva' and b.importe > b.reserva and abs(b.importe - p.importe) > 0.05
        and not exists (select 1 from mkt_cobros where compra_id = b.compra_id and concepto = 'Reserva');
      update mkt_cobros set importe = importe - case when separar then b.reserva else 0 end, cobrado_el = coalesce(cobrado_el, p.fecha), origen = p.origen, ref = p.ref,
        metodo = coalesce(nullif(metodo, ''), initcap(p.origen)) where id = b.id;
      if separar then
        insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, cobrado_el, metodo, origen)
        values (b.empresa_id, b.compra_id, 'Reserva', b.reserva, b.cobrado_el, b.cobrado_el, b.metodo, 'cierre');
      end if;
      update mkt_pagos_recibidos set cobro_id = b.id, updated_at = now() where id = p.id;
    end if;
  elsif p.cobro_id is not null and p.estado = 'devuelto' then
    insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, cobrado_el, metodo, origen, ref)
    select empresa_id, compra_id, 'Devolución', -importe, current_date, current_date, initcap(p.origen), p.origen, p.ref || ':devolucion' from mkt_cobros where id = p.cobro_id
    on conflict do nothing;
  end if;
end $$;

-- Llega un aviso. Se puede repetir (Hotmart reintenta) y puede llegar desordenado: una devolución no vuelve a «pagado».
create or replace function public.mkt_pago_entra(eid uuid, p_origen text, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare x mkt_pagos_recibidos;
begin
  insert into mkt_conexiones (empresa_id, herramienta, estado, detalle, updated_at)
  values (eid, p_origen, 'ok', 'Último aviso recibido el ' || to_char(now() at time zone 'Europe/Madrid', 'DD/MM/YYYY "a las" HH24:MI'), now())
  on conflict (empresa_id, herramienta) do update set estado = 'ok', detalle = excluded.detalle, updated_at = now();
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;   -- aviso de prueba
  insert into mkt_pagos_recibidos as r (empresa_id, origen, ref, estado, importe, moneda, fecha, producto, codigo, nombre, email, telefono)
  values (eid, p_origen, p->>'ref', p->>'estado', (p->>'importe')::numeric, p->>'moneda', (p->>'fecha')::date, p->>'producto', p->>'codigo', p->>'nombre', p->>'email', p->>'telefono')
  on conflict (empresa_id, origen, ref) do update set estado = case when r.estado = 'pagado' or excluded.estado = 'devuelto' then excluded.estado else r.estado end, updated_at = now()
  returning * into x;
  if x.persona_id is null then
    update mkt_pagos_recibidos set persona_id = mkt_pago_persona(eid, x.email, x.telefono) where id = x.id;
  end if;
  perform mkt_pago_casar(x.id);
  return x.id;
end $$;

-- El pago suele llegar antes de que el closer guarde el cierre: al crearse los cobros de un programa se miran los pagos ya recibidos.
-- Al final de la operación, cuando el calendario de cobros está completo.
create or replace function public.mkt_cobros_buscar_pago() returns trigger
language plpgsql security definer set search_path = public as $$
declare c mkt_compras; r record;
begin
  select * into c from mkt_compras where id = new.compra_id;
  if c.persona_id is null then return null; end if;
  update mkt_pagos_recibidos p set persona_id = c.persona_id
   where p.empresa_id = c.empresa_id and p.persona_id is null and p.estado = 'pagado' and mkt_pago_persona(p.empresa_id, p.email, p.telefono) = c.persona_id;
  for r in select id from mkt_pagos_recibidos where persona_id = c.persona_id and cobro_id is null and estado = 'pagado' order by fecha, created_at loop
    perform mkt_pago_casar(r.id);
  end loop;
  return null;
end $$;
drop trigger if exists mkt_cobros_buscar_pago on public.mkt_cobros;
create constraint trigger mkt_cobros_buscar_pago after insert on public.mkt_cobros deferrable initially deferred
  for each row when (new.origen in ('cierre', 'manual') and new.importe > 0) execute function public.mkt_cobros_buscar_pago();

-- Unir a mano: decir de quién es un pago (persona vacía = no es suyo) y, si el importe no cuadra con ninguno, apuntarlo en un programa.
create or replace function public.mkt_pago_asignar(p_pago uuid, p_persona uuid, p_compra uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare p mkt_pagos_recibidos; c mkt_compras; k uuid;
begin
  select * into p from mkt_pagos_recibidos where id = p_pago for update;
  if p.id is null or not mkt_pagos_ve(p.empresa_id) then raise exception 'No puedes cambiar este pago'; end if;
  if p.cobro_id is not null then raise exception 'Este pago ya está apuntado en un programa'; end if;
  if p_persona is not null and not exists (select 1 from mkt_personas where id = p_persona and empresa_id = p.empresa_id) then raise exception 'No existe esa persona'; end if;
  update mkt_pagos_recibidos set persona_id = p_persona, updated_at = now() where id = p.id;
  if p_persona is null then return; end if;
  perform mkt_pago_casar(p.id);
  if p_compra is null or exists (select 1 from mkt_pagos_recibidos where id = p.id and cobro_id is not null) then return; end if;
  select * into c from mkt_compras where id = p_compra and persona_id = p_persona and empresa_id = p.empresa_id;
  if c.id is null or not mkt_compra_puede(c) then raise exception 'No puedes apuntar pagos en este programa'; end if;
  if p.estado <> 'pagado' then raise exception 'Este pago está devuelto'; end if;
  if p.moneda <> 'EUR' then raise exception 'Este pago no es en euros: apúntalo a mano con su importe en euros'; end if;
  insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, cobrado_el, metodo, origen, ref, creado_por)
  values (c.empresa_id, c.id, 'Pago', p.importe, p.fecha, p.fecha, initcap(p.origen), p.origen, p.ref, auth.uid()) returning id into k;
  update mkt_pagos_recibidos set cobro_id = k where id = p.id;
  perform mkt_compra_plan(c.id, null, c.fecha);   -- lo que queda pendiente se ajusta
end $$;

-- Conexión: Hotmart no deja comprobar la clave desde aquí; se confirma con el primer aviso.
create or replace function public.mkt_hotmart_comprobar(eid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record; clave_at timestamptz; det text;
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede conectar herramientas'; end if;
  select secreto_at into clave_at from mkt_credenciales_cifradas where empresa_id = eid and herramienta = 'hotmart';
  if clave_at is null then return jsonb_build_object('ok', false, 'detalle', 'Falta la clave (Hottok)'); end if;
  select * into c from mkt_conexiones where empresa_id = eid and herramienta = 'hotmart';
  if c.estado = 'ok' and c.updated_at >= clave_at and c.detalle like 'Último aviso%' then return jsonb_build_object('ok', true, 'detalle', c.detalle); end if;
  det := 'Clave guardada. Falta el primer aviso de Hotmart: envía una prueba desde su pantalla o espera a la próxima venta';
  update mkt_conexiones set estado = 'ok', detalle = det, updated_at = now() where empresa_id = eid and herramienta = 'hotmart';
  return jsonb_build_object('ok', true, 'detalle', det);
end $$;

revoke all on function public.mkt_tel9(text), public.mkt_pago_persona(uuid, text, text), public.mkt_pago_casar(uuid), public.mkt_pago_entra(uuid, text, jsonb), public.mkt_cobros_buscar_pago(),
  public.mkt_pago_asignar(uuid, uuid, uuid), public.mkt_hotmart_comprobar(uuid) from public, anon, authenticated;
grant execute on function public.mkt_pago_entra(uuid, text, jsonb) to service_role;
grant execute on function public.mkt_pago_asignar(uuid, uuid, uuid), public.mkt_hotmart_comprobar(uuid) to authenticated;

-- Al unir dos fichas de la misma persona, sus pagos recibidos pasan a la que queda (una línea más en la función que ya existe).
do $$
declare d text := pg_get_functiondef('public.mkt_unir_personas_int(uuid, uuid)'::regprocedure);
begin
  if d !~ 'mkt_pagos_recibidos' then
    if position('  update mkt_compras set persona_id = quedar' in d) = 0 then raise exception 'mkt_unir_personas_int ha cambiado: revisa cómo se mueven los pagos'; end if;
    execute replace(d, '  update mkt_compras set persona_id = quedar', E'  update mkt_pagos_recibidos set persona_id = quedar where persona_id = quitar;\n  update mkt_compras set persona_id = quedar');
  end if;
end $$;
