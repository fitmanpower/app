-- Productos: formas de pago con pagos de importes distintos, comprobantes de pago y nombres nuevos de los programas.
-- · «plan»: lista de pagos, cada uno con su importe y cuándo toca. El calendario del cliente sale tal cual.
-- · Comprobantes: archivo privado, unido a la llamada en la que se vendió o a un pago del cliente.
-- No borra nada guardado. Cambia el nombre de cuatro productos (y de sus ofertas), su orden, y quita «Productos» del menú de Closer y Coach:
-- ahora ven los precios y enlaces en Llamadas de venta y en Servicio.

-- ───── Pagos de importes distintos ─────
alter table public.mkt_oferta_formas add column if not exists pagos jsonb not null default '[]'::jsonb;   -- [{importe, meses?, dias?}] desde la compra
alter table public.mkt_oferta_formas drop constraint if exists mkt_oferta_formas_tipo_check;
alter table public.mkt_oferta_formas add constraint mkt_oferta_formas_tipo_check check (tipo in ('unico', 'financiera', 'cuotas', 'plan'));

-- ───── Comprobantes de pago ─────
create table if not exists public.mkt_comprobantes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cita_id uuid references public.mkt_citas(id) on delete set null,       -- subido al cerrar la llamada
  compra_id uuid references public.mkt_compras(id) on delete set null,   -- subido desde la ficha del cliente
  cobro_id uuid references public.mkt_cobros(id) on delete set null,     -- el pago al que corresponde
  ruta text not null unique,
  nombre text not null,
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists mkt_comprobantes_cita on public.mkt_comprobantes (cita_id);
create index if not exists mkt_comprobantes_compra on public.mkt_comprobantes (compra_id);
create index if not exists mkt_comprobantes_cobro on public.mkt_comprobantes (cobro_id);

-- Llevan datos bancarios del cliente: solo los ven el closer de esa venta (o su responsable), los coaches, Finanzas y los administradores.
create or replace function public.mkt_comprobante_puede(eid uuid, p_cita uuid, p_compra uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (p_cita is not null or p_compra is not null)
    and (p_cita is null or exists (select 1 from mkt_citas a where a.id = p_cita and a.empresa_id = eid))
    and (p_compra is null or exists (select 1 from mkt_compras c where c.id = p_compra and c.empresa_id = eid))
    and (mkt_ve_apartado(eid, 'crm_clientes') or mkt_ve_apartado(eid, 'finanzas')
      or exists (select 1 from mkt_citas a where a.id = p_cita and mkt_closer_ve(eid, a.equipo_id))
      or exists (select 1 from mkt_compras c where c.id = p_compra and (c.creado_por = auth.uid() or (c.equipo_id is not null and mkt_closer_ve(eid, c.equipo_id)))));
$$;
revoke all on function public.mkt_comprobante_puede(uuid, uuid, uuid) from public, anon;
grant execute on function public.mkt_comprobante_puede(uuid, uuid, uuid) to authenticated;

alter table public.mkt_comprobantes enable row level security;
create policy leer on public.mkt_comprobantes for select to authenticated using (public.mkt_comprobante_puede(empresa_id, cita_id, compra_id));
create policy crear on public.mkt_comprobantes for insert to authenticated
  with check (creado_por = auth.uid() and split_part(ruta, '/', 1) = empresa_id::text and split_part(ruta, '/', 2) = auth.uid()::text and public.mkt_comprobante_puede(empresa_id, cita_id, compra_id));
create policy borrar on public.mkt_comprobantes for delete to authenticated using (public.mkt_comprobante_puede(empresa_id, cita_id, compra_id));
revoke all on public.mkt_comprobantes from anon, authenticated;
grant select, insert, delete on public.mkt_comprobantes to authenticated;
grant all on public.mkt_comprobantes to service_role;

-- Almacenamiento privado: <empresa>/<quien lo sube>/<id>.<ext>. Verlo = poder ver el comprobante.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mkt-comprobantes', 'mkt-comprobantes', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do nothing;
drop policy if exists "mkt-comprobantes subir" on storage.objects;
create policy "mkt-comprobantes subir" on storage.objects for insert to authenticated with check (
  bucket_id = 'mkt-comprobantes' and (storage.foldername(name))[2] = auth.uid()::text
  and exists (select 1 from public.mkt_miembros m where m.empresa_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()));
drop policy if exists "mkt-comprobantes ver" on storage.objects;
create policy "mkt-comprobantes ver" on storage.objects for select to authenticated using (
  bucket_id = 'mkt-comprobantes' and ((storage.foldername(name))[2] = auth.uid()::text or exists (select 1 from public.mkt_comprobantes c where c.ruta = name)));
drop policy if exists "mkt-comprobantes borrar" on storage.objects;
create policy "mkt-comprobantes borrar" on storage.objects for delete to authenticated using (
  bucket_id = 'mkt-comprobantes' and ((storage.foldername(name))[2] = auth.uid()::text or exists (select 1 from public.mkt_comprobantes c where c.ruta = name)));

-- ───── Calendario de cobros ─────
-- Los pagos de una compra según su forma de pago: [{importe, meses, dias}]. Vacío si no se saben los importes o se cambió lo contratado a mano.
create or replace function public.mkt_forma_pagos(f public.mkt_oferta_formas, p_cuotas int, p_contratado numeric) returns jsonb
language plpgsql immutable set search_path = public as $$
declare r jsonb; c jsonb;
begin
  if f.tipo = 'plan' then r := f.pagos;
  elsif f.tipo = 'cuotas' then
    select x into c from jsonb_array_elements(f.cuotas) x where (x->>'n')::int = p_cuotas and x->>'cuota' is not null limit 1;
    if c is null then return '[]'::jsonb; end if;
    select jsonb_agg(jsonb_build_object('importe', case when i = 0 then coalesce((c->>'primera')::numeric, (c->>'cuota')::numeric) else (c->>'cuota')::numeric end, 'meses', i) order by i)
      into r from generate_series(0, p_cuotas - 1) i;
  else return '[]'::jsonb; end if;
  if abs((select coalesce(sum((x->>'importe')::numeric), 0) from jsonb_array_elements(r) x) + coalesce(f.reserva, 0) - coalesce(p_contratado, 0)) > 0.05 then return '[]'::jsonb; end if;
  return r;
end $$;
revoke all on function public.mkt_forma_pagos(public.mkt_oferta_formas, int, numeric) from public, anon, authenticated;

-- Igual que antes, pero si la forma de pago dice los importes, los pagos pendientes salen con esos importes y fechas en vez de a partes iguales.
-- El comprobante subido al cerrar se queda unido al pago que se apunta en ese momento.
create or replace function public.mkt_compra_plan(p_compra uuid, p_recolectado numeric, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare
  c mkt_compras; f mkt_oferta_formas; r record; pagado numeric; dif numeric; n int; hechas int; k int; falta numeric; cuota numeric; i int; plan jsonb := '[]'; nuevo uuid; imp numeric; pal text;
begin
  select * into c from mkt_compras where id = p_compra;
  if c.id is null then return; end if;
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
revoke all on function public.mkt_compra_plan(uuid, numeric, date) from public, anon, authenticated;

-- ───── Nombres de los programas y su orden (de menos a más duración) ─────
do $$
declare r record;
begin
  for r in select * from (values ('Mes de prueba', 'Adelgaza Para Siempre mes de prueba', 0), ('Programa 3 meses', 'Adelgaza Para Siempre 3 meses', 1),
      ('Programa 6 meses', 'Adelgaza Para Siempre 6 meses', 2), ('Programa anual', 'Adelgaza Para Siempre anual', 3)) v(antes, ahora, pos) loop
    update public.mkt_ofertas o set nombre = r.ahora || substr(o.nombre, length(r.antes) + 1)
      from public.mkt_productos p where p.id = o.producto_id and p.nombre = r.antes and (o.nombre = r.antes or left(o.nombre, length(r.antes) + 3) = r.antes || ' · ');
    update public.mkt_productos set nombre = r.ahora, orden = r.pos where nombre = r.antes;
  end loop;
end $$;

-- Closer y Coach ven los precios dentro de sus apartados; «Productos» queda para quien los define.
update public.mkt_puestos set apartados = array_remove(apartados, 'productos') where clave in ('closer', 'coach') and nivel = 'lector';
