-- Apartado Finanzas: espejo de solo lectura de la pestaña Ingresos del Sheet de Finanzas (un pago por fila), con cada pago
-- unido a su cliente. El programa y el LTV se calculan en src/finanzas/logica.ts. Lo rellena cada hora la función mkt-metricas.
-- Solo crea tablas y funciones nuevas: no borra ni cambia nada de lo que ya hay.

create table if not exists public.mkt_fin_clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  no_cliente boolean not null default false,   -- ingresos que no son de una clienta (afiliación, entre empresas, SeQura sin identificar)
  distintos uuid[] not null default '{}',      -- parecidos que alguien ya ha dicho que son otra persona
  created_at timestamptz not null default now()
);
create index if not exists mkt_fin_clientes_empresa on public.mkt_fin_clientes (empresa_id);

-- Formas de escribir el nombre en el Sheet → cliente (al unir dos clientes, sus alias pasan al que queda).
create table if not exists public.mkt_fin_alias (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  alias text not null,
  cliente_id uuid not null references public.mkt_fin_clientes(id) on delete cascade,
  primary key (empresa_id, alias)
);
create index if not exists mkt_fin_alias_cliente on public.mkt_fin_alias (cliente_id);

create table if not exists public.mkt_fin_pagos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  clave text not null,          -- identifica el pago aunque se muevan las filas del Sheet
  fila int not null,
  id_hoja text,
  cliente_id uuid references public.mkt_fin_clientes(id) on delete set null,
  alias text not null,
  -- Columnas del Sheet, con su valor tal cual
  cliente text not null, notion text, nombre text, fecha date, recibido boolean not null default false, notas text, primer_pago text, duracion numeric,
  recaudado numeric, contratado numeric, metodo text, tipo text, examen_iva text, sin_iva text, factura text, setter text, closer text, coach text, empresa text,
  programa_manual text,         -- puesto a mano en la app; la lectura del Sheet no lo toca
  actualizado timestamptz not null default now(),
  unique (empresa_id, clave)
);
create index if not exists mkt_fin_pagos_cliente on public.mkt_fin_pagos (cliente_id);

alter table public.mkt_fin_clientes enable row level security;
alter table public.mkt_fin_alias enable row level security;
alter table public.mkt_fin_pagos enable row level security;

create policy leer on public.mkt_fin_clientes for select to authenticated using (public.mkt_ve_apartado(empresa_id, 'finanzas'));
create policy editar on public.mkt_fin_clientes for update to authenticated
  using (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, 'finanzas'))
  with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, 'finanzas'));
create policy leer on public.mkt_fin_alias for select to authenticated using (public.mkt_ve_apartado(empresa_id, 'finanzas'));
create policy leer on public.mkt_fin_pagos for select to authenticated using (public.mkt_ve_apartado(empresa_id, 'finanzas'));
create policy editar on public.mkt_fin_pagos for update to authenticated
  using (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, 'finanzas'))
  with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, 'finanzas'));

-- Es un espejo: desde la app solo se corrige a qué programa va un pago y los datos del cliente, nunca lo que viene del Sheet.
revoke all on public.mkt_fin_clientes, public.mkt_fin_alias, public.mkt_fin_pagos from anon, authenticated;
grant select on public.mkt_fin_clientes, public.mkt_fin_alias, public.mkt_fin_pagos to authenticated;
grant update (nombre, no_cliente, distintos) on public.mkt_fin_clientes to authenticated;
grant update (programa_manual) on public.mkt_fin_pagos to authenticated;
grant all on public.mkt_fin_clientes, public.mkt_fin_alias, public.mkt_fin_pagos to service_role;

-- Deja mkt_fin_pagos igual que el Sheet, todo o nada. Los clientes nuevos se crean solos por su nombre.
create or replace function public.mkt_fin_sincronizar(eid uuid, filas jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int := jsonb_array_length(filas); habia int; r record; cid uuid;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_fin' || eid::text));
  select count(*) into habia from mkt_fin_pagos where empresa_id = eid;
  -- Si el Sheet llega a medias (una pestaña vaciada por error), no se borra nada.
  if n = 0 or n < habia * 0.7 then raise exception 'La pestaña Ingresos trae % pagos y había %: no se cambia nada', n, habia; end if;

  for r in
    select distinct on (x.alias) x.alias, x.cliente from jsonb_to_recordset(filas) as x(alias text, cliente text, fila int)
    where not exists (select 1 from mkt_fin_alias a where a.empresa_id = eid and a.alias = x.alias)
    order by x.alias, x.fila desc
  loop
    insert into mkt_fin_clientes (empresa_id, nombre, no_cliente)
      values (eid, r.cliente, r.alias ~ '\m(llc|limited|sequra)\M|pendiente de identificar') returning id into cid;
    insert into mkt_fin_alias (empresa_id, alias, cliente_id) values (eid, r.alias, cid);
  end loop;

  insert into mkt_fin_pagos as p (empresa_id, clave, fila, id_hoja, cliente_id, alias, cliente, notion, nombre, fecha, recibido, notas, primer_pago, duracion,
    recaudado, contratado, metodo, tipo, examen_iva, sin_iva, factura, setter, closer, coach, empresa)
  select eid, x.clave, x.fila, x.id_hoja, a.cliente_id, x.alias, x.cliente, x.notion, x.nombre, x.fecha, coalesce(x.recibido, false), x.notas, x.primer_pago, x.duracion,
    x.recaudado, x.contratado, x.metodo, x.tipo, x.examen_iva, x.sin_iva, x.factura, x.setter, x.closer, x.coach, x.empresa
  from jsonb_to_recordset(filas) as x(clave text, fila int, id_hoja text, alias text, cliente text, notion text, nombre text, fecha date, recibido boolean, notas text,
    primer_pago text, duracion numeric, recaudado numeric, contratado numeric, metodo text, tipo text, examen_iva text, sin_iva text, factura text,
    setter text, closer text, coach text, empresa text)
  join mkt_fin_alias a on a.empresa_id = eid and a.alias = x.alias
  on conflict (empresa_id, clave) do update set fila = excluded.fila, id_hoja = excluded.id_hoja, cliente_id = excluded.cliente_id, alias = excluded.alias,
    cliente = excluded.cliente, notion = excluded.notion, nombre = excluded.nombre, fecha = excluded.fecha, recibido = excluded.recibido, notas = excluded.notas,
    primer_pago = excluded.primer_pago, duracion = excluded.duracion, recaudado = excluded.recaudado, contratado = excluded.contratado, metodo = excluded.metodo,
    tipo = excluded.tipo, examen_iva = excluded.examen_iva, sin_iva = excluded.sin_iva, factura = excluded.factura, setter = excluded.setter,
    closer = excluded.closer, coach = excluded.coach, empresa = excluded.empresa, actualizado = now();

  delete from mkt_fin_pagos p where p.empresa_id = eid
    and not exists (select 1 from jsonb_to_recordset(filas) as x(clave text) where x.clave = p.clave);
  return n;
end $$;
revoke all on function public.mkt_fin_sincronizar(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.mkt_fin_sincronizar(uuid, jsonb) to service_role;

-- Unir dos clientes que son la misma persona: los pagos y nombres de «origen» pasan a «destino».
create or replace function public.mkt_fin_unir(origen uuid, destino uuid)
returns void language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  select o.empresa_id into eid from mkt_fin_clientes o join mkt_fin_clientes d on d.empresa_id = o.empresa_id where o.id = origen and d.id = destino and o.id <> d.id;
  if eid is null or not mkt_es_miembro(eid, true) or not mkt_ve_apartado(eid, 'finanzas') then raise exception 'sin permiso'; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_fin' || eid::text));
  update mkt_fin_alias set cliente_id = destino where cliente_id = origen;
  update mkt_fin_pagos set cliente_id = destino where cliente_id = origen;
  delete from mkt_fin_clientes where id = origen;
end $$;
revoke all on function public.mkt_fin_unir(uuid, uuid) from public, anon;
grant execute on function public.mkt_fin_unir(uuid, uuid) to authenticated;

-- Deshacer una unión: los pagos escritos con ese nombre vuelven a ser de un cliente aparte.
create or replace function public.mkt_fin_separar(eid uuid, un_alias text)
returns uuid language plpgsql security definer set search_path = public as $$
declare antes uuid; cid uuid; nom text;
begin
  if not mkt_es_miembro(eid, true) or not mkt_ve_apartado(eid, 'finanzas') then raise exception 'sin permiso'; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_fin' || eid::text));
  select cliente_id into antes from mkt_fin_alias where empresa_id = eid and alias = un_alias;
  if antes is null or (select count(*) from mkt_fin_alias where cliente_id = antes) < 2 then raise exception 'Ese nombre ya va aparte'; end if;
  select cliente into nom from mkt_fin_pagos where empresa_id = eid and alias = un_alias order by fila desc limit 1;
  insert into mkt_fin_clientes (empresa_id, nombre, distintos) values (eid, coalesce(nom, un_alias), array[antes]) returning id into cid;
  update mkt_fin_alias set cliente_id = cid where empresa_id = eid and alias = un_alias;
  update mkt_fin_pagos set cliente_id = cid where empresa_id = eid and alias = un_alias;
  return cid;
end $$;
revoke all on function public.mkt_fin_separar(uuid, text) from public, anon;
grant execute on function public.mkt_fin_separar(uuid, text) to authenticated;
