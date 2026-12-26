-- Productos: catálogo (producto → ofertas → formas de pago con su enlace) y programas contratados por cada cliente con sus cobros.
-- · El closer solo elige oferta y forma de pago al cerrar: el programa del cliente y su calendario de cobros se crean solos.
-- · Los cobros se apuntan en el cliente y lo recolectado de la llamada sale de su suma.
-- No borra nada guardado. Cambia datos solo en mkt_puestos (los puestos Closer y Coach pasan a ver «Productos»).
-- Los precios y enlaces no van aquí (el repositorio es público): se cargan en la base de datos.

-- ───── Catálogo ─────
create table if not exists public.mkt_productos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  descripcion text,
  meses numeric,
  tipo text not null default 'programa' check (tipo in ('programa', 'reserva', 'otro')),
  activo boolean not null default true,
  orden integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists mkt_productos_empresa on public.mkt_productos (empresa_id);

-- Cada oferta es de un producto. Su nombre se entiende solo (lo usan también las grabaciones para reconocer lo que se vendió).
alter table public.mkt_ofertas
  add column if not exists producto_id uuid references public.mkt_productos(id) on delete restrict,
  add column if not exists publico text not null default 'nueva' check (publico in ('nueva', 'renovacion')),
  add column if not exists notas text,
  add column if not exists hasta date;

create table if not exists public.mkt_oferta_formas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  oferta_id uuid not null references public.mkt_ofertas(id) on delete cascade,
  nombre text not null,
  tipo text not null default 'unico' check (tipo in ('unico', 'financiera', 'cuotas')),
  transferencia boolean not null default false,          -- se intenta primero por transferencia
  enlace text check (enlace is null or enlace ~* '^https://'),
  precio numeric,                                        -- lo que paga el cliente en el enlace (con el recargo de la financiera o sin la reserva)
  reserva numeric not null default 0,                    -- reserva ya pagada con la que se usa esta forma (0 = sin reserva)
  cuotas jsonb not null default '[]'::jsonb,             -- [{n, cuota, primera?, con?, ok?, nota?}]
  max_cuotas integer,
  nota text,
  activa boolean not null default true,
  orden integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists mkt_oferta_formas_oferta on public.mkt_oferta_formas (oferta_id);

alter table public.mkt_empresas add column if not exists cobro_cfg jsonb not null default '{}'::jsonb;

alter table public.mkt_productos enable row level security;
alter table public.mkt_oferta_formas enable row level security;
do $$
declare t text;
begin
  foreach t in array array['mkt_productos', 'mkt_oferta_formas'] loop
    execute format('create policy leer on public.%I for select to authenticated using (public.mkt_es_miembro(empresa_id))', t);
    execute format('create policy crear on public.%I for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos''))', t);
    execute format('create policy editar on public.%I for update to authenticated using (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos'')) with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos''))', t);
    execute format('create policy borrar on public.%I for delete to authenticated using (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos''))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Datos para cobrar por transferencia y el orden en que se ofrecen las formas de pago.
create or replace function public.mkt_cobro_cfg_guardar(eid uuid, cfg jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (mkt_es_miembro(eid, true) and mkt_ve_apartado(eid, 'productos')) then raise exception 'No puedes cambiar los datos de cobro'; end if;
  update mkt_empresas set cobro_cfg = coalesce(cfg, '{}'::jsonb) where id = eid;
end $$;
revoke all on function public.mkt_cobro_cfg_guardar(uuid, jsonb) from public, anon;
grant execute on function public.mkt_cobro_cfg_guardar(uuid, jsonb) to authenticated;

-- Closer y Coach ven los precios y enlaces.
update public.mkt_puestos set apartados = array_append(apartados, 'productos')
 where clave in ('closer', 'coach') and not ('productos' = any(apartados));

-- ───── Programas contratados y cobros ─────
alter table public.mkt_citas
  add column if not exists forma_id uuid,
  add column if not exists cuotas integer;

create table if not exists public.mkt_compras (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  cita_id uuid unique references public.mkt_citas(id) on delete set null,   -- la llamada en la que se vendió
  producto_id uuid references public.mkt_productos(id) on delete set null,
  oferta_id uuid references public.mkt_ofertas(id) on delete set null,
  forma_id uuid references public.mkt_oferta_formas(id) on delete set null,
  programa text not null,      -- nombre y forma de pago tal como eran al comprar
  forma text,
  cuotas integer,
  contratado numeric,
  meses numeric,
  tiempo_extra text,
  fecha date not null default current_date,
  inicio date,
  coach text,
  equipo_id uuid references public.mkt_equipo(id) on delete set null,
  estado text not null default 'activa' check (estado in ('reserva', 'activa', 'devolucion', 'anulada')),
  creado_por uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_compras_persona on public.mkt_compras (persona_id);
create index if not exists mkt_compras_empresa on public.mkt_compras (empresa_id);

create table if not exists public.mkt_cobros (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  compra_id uuid not null references public.mkt_compras(id) on delete cascade,
  concepto text not null,
  importe numeric not null,    -- negativo = devolución
  vence date not null,
  cobrado_el date,             -- vacío = pendiente
  metodo text,
  origen text not null default 'manual' check (origen in ('cierre', 'manual', 'hotmart', 'stripe')),
  ref text,                    -- identificador del pago en Hotmart o Stripe
  nota text,
  creado_por uuid,
  created_at timestamptz not null default now()
);
create index if not exists mkt_cobros_compra on public.mkt_cobros (compra_id);
create unique index if not exists mkt_cobros_ref on public.mkt_cobros (empresa_id, origen, ref) where ref is not null;

alter table public.mkt_compras enable row level security;
alter table public.mkt_cobros enable row level security;
create policy leer on public.mkt_compras for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy leer on public.mkt_cobros for select to authenticated using (public.mkt_es_miembro(empresa_id));
-- Se escriben solo con las funciones de abajo.
revoke all on public.mkt_compras, public.mkt_cobros from anon, authenticated;
grant select on public.mkt_compras, public.mkt_cobros to authenticated;
grant all on public.mkt_productos, public.mkt_oferta_formas, public.mkt_compras, public.mkt_cobros to service_role;

-- Pone los cobros de una compra de acuerdo con lo que se cobra al cerrar: apunta lo recolectado y reparte lo que falta en las cuotas que
-- quedan, una al mes. Solo mueve los cobros puestos al cerrar; los apuntados a mano o llegados de Hotmart/Stripe no se tocan.
create or replace function public.mkt_compra_plan(p_compra uuid, p_recolectado numeric, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare
  c mkt_compras; r record; pagado numeric; dif numeric; n int; hechas int; k int; falta numeric; cuota numeric; i int;
begin
  select * into c from mkt_compras where id = p_compra;
  if c.id is null then return; end if;
  n := greatest(coalesce(c.cuotas, 1), 1);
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
      values (c.empresa_id, c.id, case when c.estado = 'reserva' then 'Reserva' when n > 1 then 'Cuota ' || least(hechas + 1, n) || ' de ' || n else 'Pago único' end,
        dif, p_fecha, p_fecha, 'cierre', c.forma, auth.uid());
    end if;
  end if;
  delete from mkt_cobros where compra_id = c.id and cobrado_el is null and origen = 'cierre';
  if c.estado <> 'activa' then return; end if;
  select coalesce(c.contratado, 0) - coalesce(sum(importe), 0) into falta from mkt_cobros where compra_id = c.id;
  if falta < 0.01 then return; end if;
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

-- Cierre o reserva de una llamada → programa del cliente. También si lo rellena la grabación.
create or replace function public.mkt_citas_compra() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c mkt_compras; o record; f mkt_oferta_formas; dia date; economico boolean; n int;
begin
  if current_setting('mkt.cobros', true) = '1' then return null; end if;   -- el cambio viene de un cobro
  select * into c from mkt_compras where cita_id = new.id;
  if new.estado in ('cerrada', 'reserva') and new.persona_id is not null then
    economico := c.id is null or tg_op = 'INSERT' or (new.estado, new.oferta_id, new.forma_id, new.cuotas, new.pago_metodo, new.contratado, new.recolectado)
      is distinct from (old.estado, old.oferta_id, old.forma_id, old.cuotas, old.pago_metodo, old.contratado, old.recolectado);
    dia := (coalesce(new.resultado_at, now()) at time zone 'Europe/Madrid')::date;
    select ofe.nombre, ofe.producto_id, p.meses into o from mkt_ofertas ofe left join mkt_productos p on p.id = ofe.producto_id
      where ofe.id = new.oferta_id and ofe.empresa_id = new.empresa_id;
    select * into f from mkt_oferta_formas where id = new.forma_id and empresa_id = new.empresa_id;
    n := coalesce(new.cuotas, substring(new.pago_metodo from '(\d+) (?:plazos|cuotas)')::int, 1);
    insert into mkt_compras (empresa_id, persona_id, cita_id, producto_id, oferta_id, forma_id, programa, forma, cuotas, contratado, meses, tiempo_extra, fecha, inicio, coach, equipo_id, estado, creado_por)
    values (new.empresa_id, new.persona_id, new.id, o.producto_id, case when o.nombre is null then null else new.oferta_id end, f.id, coalesce(o.nombre, 'Programa sin elegir'), new.pago_metodo, n,
      new.contratado, o.meses, new.tiempo_extra, dia, new.inicio_programa, new.coach, new.equipo_id, case new.estado when 'reserva' then 'reserva' else 'activa' end, auth.uid())
    on conflict (cita_id) do update set persona_id = excluded.persona_id, producto_id = excluded.producto_id, oferta_id = excluded.oferta_id, forma_id = excluded.forma_id,
      programa = excluded.programa, forma = excluded.forma, cuotas = excluded.cuotas, contratado = excluded.contratado, meses = excluded.meses,
      tiempo_extra = excluded.tiempo_extra, fecha = excluded.fecha, inicio = excluded.inicio, coach = excluded.coach, equipo_id = excluded.equipo_id,
      estado = excluded.estado, updated_at = now()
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
create trigger zz_mkt_citas_compra after insert or update of estado, oferta_id, forma_id, cuotas, pago_metodo, contratado, recolectado, inicio_programa, coach, tiempo_extra, persona_id, equipo_id
  on public.mkt_citas for each row execute function public.mkt_citas_compra();

-- Un cobro apuntado en el cliente pone al día lo recolectado de su llamada (y el Pago OK cuando ya está todo).
create or replace function public.mkt_cobros_cita() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid := coalesce(new.compra_id, old.compra_id); s numeric;
begin
  if current_setting('mkt.cobros', true) = '1' then return null; end if;
  select coalesce(sum(importe), 0) into s from mkt_cobros where compra_id = cid and cobrado_el is not null;
  perform set_config('mkt.cobros', '1', true);
  update mkt_citas a set recolectado = s,
    pago_ok = case when a.contratado > 0 and s >= a.contratado then true when a.contratado > 0 and coalesce(a.recolectado, 0) >= a.contratado then false else a.pago_ok end,
    updated_at = now()
  from mkt_compras c where c.id = cid and a.id = c.cita_id and a.recolectado is distinct from s;
  perform set_config('mkt.cobros', '', true);
  return null;
end $$;
drop trigger if exists mkt_cobros_cita on public.mkt_cobros;
create trigger mkt_cobros_cita after insert or update or delete on public.mkt_cobros for each row execute function public.mkt_cobros_cita();

-- ───── Lo que se hace desde la ficha del cliente ─────
-- Quién puede apuntar cobros: quien edita, el closer de la venta (o su responsable) y los coaches.
create or replace function public.mkt_compra_puede(c public.mkt_compras) returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_es_miembro(c.empresa_id, true) or mkt_ve_apartado(c.empresa_id, 'crm_clientes')
    or (mkt_es_miembro(c.empresa_id) and (c.creado_por = auth.uid() or (c.equipo_id is not null and mkt_closer_ve(c.empresa_id, c.equipo_id))));
$$;
revoke all on function public.mkt_compra_puede(public.mkt_compras) from public, anon;
grant execute on function public.mkt_compra_puede(public.mkt_compras) to authenticated;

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
  insert into mkt_compras (empresa_id, persona_id, producto_id, oferta_id, forma_id, programa, forma, cuotas, contratado, meses, fecha, inicio, coach, creado_por)
  values (eid, p_persona, o.producto_id, o.id, f.id, o.nombre, nullif(p->>'forma', ''), greatest(coalesce(nullif(p->>'cuotas', '')::int, 1), 1), nullif(p->>'contratado', '')::numeric, o.meses, dia,
    nullif(p->>'inicio', '')::date, nullif(trim(p->>'coach'), ''), auth.uid())
  returning id into id_nuevo;
  perform mkt_compra_plan(id_nuevo, coalesce(nullif(p->>'recolectado', '')::numeric, 0), dia);
  return id_nuevo;
end $$;

-- Programas añadidos a mano: devolución, volver a activo o borrar. Los de una llamada se cambian en la llamada.
create or replace function public.mkt_compra_estado(p_id uuid, p_estado text) returns void
language plpgsql security definer set search_path = public as $$
declare c mkt_compras;
begin
  select * into c from mkt_compras where id = p_id;
  if c.id is null or not mkt_compra_puede(c) then raise exception 'No puedes cambiar este programa'; end if;
  if c.cita_id is not null then raise exception 'Este programa sale de su llamada de venta: cámbialo allí'; end if;
  if p_estado = 'borrar' then delete from mkt_compras where id = p_id; return; end if;
  if p_estado not in ('activa', 'devolucion') then raise exception 'Estado no válido'; end if;
  update mkt_compras set estado = p_estado, updated_at = now() where id = p_id;
  perform mkt_compra_plan(p_id, null, c.fecha);
end $$;

create or replace function public.mkt_cobro_guardar(p_compra uuid, p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare c mkt_compras; r uuid;
begin
  select * into c from mkt_compras where id = p_compra;
  if c.id is null or not mkt_compra_puede(c) then raise exception 'No puedes apuntar cobros de este cliente'; end if;
  if p_id is null then
    insert into mkt_cobros (empresa_id, compra_id, concepto, importe, vence, cobrado_el, metodo, nota, creado_por)
    values (c.empresa_id, c.id, coalesce(nullif(trim(p->>'concepto'), ''), 'Pago'), (p->>'importe')::numeric,
      coalesce(nullif(p->>'vence', '')::date, nullif(p->>'cobrado_el', '')::date, current_date), nullif(p->>'cobrado_el', '')::date, nullif(trim(p->>'metodo'), ''), nullif(trim(p->>'nota'), ''), auth.uid())
    returning id into r;
  else
    update mkt_cobros set
      concepto   = case when p ? 'concepto' then coalesce(nullif(trim(p->>'concepto'), ''), concepto) else concepto end,
      importe    = case when p ? 'importe' then (p->>'importe')::numeric else importe end,
      vence      = case when p ? 'vence' then coalesce(nullif(p->>'vence', '')::date, vence) else vence end,
      cobrado_el = case when p ? 'cobrado_el' then nullif(p->>'cobrado_el', '')::date else cobrado_el end,
      metodo     = case when p ? 'metodo' then nullif(trim(p->>'metodo'), '') else metodo end,
      nota       = case when p ? 'nota' then nullif(trim(p->>'nota'), '') else nota end,
      origen     = case when origen = 'cierre' then 'manual' else origen end   -- tocado a mano: el cierre ya no lo cambia
    where id = p_id and compra_id = c.id returning id into r;
    if r is null then raise exception 'Ese cobro ya no existe'; end if;
  end if;
  return r;
end $$;

create or replace function public.mkt_cobro_borrar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c mkt_compras;
begin
  select x.* into c from mkt_compras x join mkt_cobros b on b.compra_id = x.id where b.id = p_id;
  if c.id is null or not mkt_compra_puede(c) then raise exception 'No puedes borrar este cobro'; end if;
  delete from mkt_cobros where id = p_id;
end $$;
do $$
declare f text;
begin
  foreach f in array array['mkt_compra_crear(uuid, jsonb)', 'mkt_compra_estado(uuid, text)', 'mkt_cobro_guardar(uuid, uuid, jsonb)', 'mkt_cobro_borrar(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- ───── Guardar desde Llamadas de venta: igual que antes + forma de pago elegida y número de cuotas ─────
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

-- Al unir dos fichas de la misma persona, sus programas pasan a la que queda (se añade una línea a la función que ya existe).
do $$
declare d text := pg_get_functiondef('public.mkt_unir_personas_int(uuid, uuid)'::regprocedure);
begin
  if d !~ 'mkt_compras' then
    if position('  update mkt_crm_llamadas set persona_id = quedar' in d) = 0 then raise exception 'mkt_unir_personas_int ha cambiado: revisa cómo se mueven los programas'; end if;
    execute replace(d, '  update mkt_crm_llamadas set persona_id = quedar', E'  update mkt_compras set persona_id = quedar where persona_id = quitar;\n  update mkt_crm_llamadas set persona_id = quedar');
  end if;
end $$;
