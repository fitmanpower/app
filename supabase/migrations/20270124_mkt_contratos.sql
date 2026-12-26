-- Contratos: plantillas con variables, contratos enviados a firmar y su registro (enviado, abierto, recordado, firmado).
-- · El texto, los datos y la firma de la empresa se copian al contrato al enviarlo: cambiar la plantilla después no cambia lo enviado ni lo firmado.
-- · Enviar, recordar y firmar lo hace solo la función mkt-contratos (clave de servicio). Aquí el equipo solo lee, y edita plantillas y ajustes.
-- No borra nada guardado. Cambia datos solo en mkt_puestos (Closer y Coach pasan a ver «Contratos») y añade una línea a mkt_unir_personas_int.

create table if not exists public.mkt_ctr_plantillas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  texto text not null default '',                 -- marcas de src/formularios/rico-texto.ts y variables {{precio}}
  productos uuid[] not null default '{}',         -- productos en los que se elige sola (vacío = en los demás)
  archivada boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_ctr_plantillas_empresa on public.mkt_ctr_plantillas (empresa_id);

create table if not exists public.mkt_ctr_ajustes (
  empresa_id uuid primary key references public.mkt_empresas(id) on delete cascade,
  datos jsonb not null default '{}'::jsonb,       -- Ajustes de src/productos/contratos/contrato.ts
  updated_at timestamptz not null default now()
);

create table if not exists public.mkt_contratos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  numero text not null,                           -- 2026-0001
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  plantilla_id uuid references public.mkt_ctr_plantillas(id) on delete set null,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  compra_id uuid references public.mkt_compras(id) on delete set null,
  titulo text not null,
  programa text not null default '',
  texto text not null,
  valores jsonb not null default '{}'::jsonb,
  empresa_firma jsonb not null default '{}'::jsonb, -- {firmante, cargo, firma}
  cliente_nombre text not null,
  cliente_email text not null,
  cliente_telefono text,
  closer_nombre text, closer_email text,
  coach_nombre text, coach_email text,
  estado text not null default 'enviado' check (estado in ('enviado', 'visto', 'firmado', 'caducado', 'anulado')),
  enviado_at timestamptz not null default now(),
  visto_at timestamptz,
  caduca_at timestamptz not null,
  recordatorios int not null default 0,           -- cuántos de los programados ya han salido
  firmado_at timestamptz,
  firma jsonb,                                    -- {imagen, ip, agente, huella}
  pdf_ruta text,
  avisado_at timestamptz,                         -- PDF hecho y emails de «firmado» enviados
  intento_at timestamptz,                         -- último intento de hacer lo anterior
  creado_por uuid,
  created_at timestamptz not null default now(),
  unique (empresa_id, numero)
);
create index if not exists mkt_contratos_empresa on public.mkt_contratos (empresa_id, enviado_at desc);
create index if not exists mkt_contratos_persona on public.mkt_contratos (persona_id);
create index if not exists mkt_contratos_vivos on public.mkt_contratos (caduca_at) where estado in ('enviado', 'visto') or (estado = 'firmado' and avisado_at is null);
-- Un programa solo tiene un contrato en marcha o firmado.
create unique index if not exists mkt_contratos_compra on public.mkt_contratos (compra_id) where estado in ('enviado', 'visto', 'firmado');

create table if not exists public.mkt_ctr_eventos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  contrato_id uuid not null references public.mkt_contratos(id) on delete cascade,
  tipo text not null,                             -- enviado, visto, recordatorio, firmado, caducado, anulado, email
  datos jsonb not null default '{}'::jsonb,       -- email: {momento, papel, para, ok}
  por uuid,
  at timestamptz not null default now()
);
create index if not exists mkt_ctr_eventos_contrato on public.mkt_ctr_eventos (contrato_id, at);

-- ───── Quién puede ─────
-- Es su venta: la cerró, la apuntó o es de alguien a su cargo.
create or replace function public.mkt_ctr_suya(eid uuid, p_compra uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mkt_compras c where c.id = p_compra and c.empresa_id = eid
    and (c.creado_por = auth.uid() or (c.equipo_id is not null and mkt_closer_ve(eid, c.equipo_id))));
$$;
-- Llevan DNI y domicilio: los ven el closer de la venta (o su responsable), quien lo envió, los coaches, Finanzas y quien define los productos.
create or replace function public.mkt_ctr_ve(eid uuid, p_compra uuid, p_creador uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_es_miembro(eid) and (mkt_ve_apartado(eid, 'productos') or mkt_ve_apartado(eid, 'crm_clientes') or mkt_ve_apartado(eid, 'finanzas')
    or p_creador = auth.uid() or mkt_ctr_suya(eid, p_compra));
$$;
-- Enviar uno: de una venta que ve o, sin venta, quien tiene el apartado.
create or replace function public.mkt_ctr_envia(eid uuid, p_compra uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_es_miembro(eid) and (mkt_ve_apartado(eid, 'productos') or mkt_ve_apartado(eid, 'crm_clientes')
    or case when p_compra is null then mkt_ve_apartado(eid, 'contratos') else mkt_ctr_suya(eid, p_compra) end);
$$;
do $$
declare f text;
begin
  foreach f in array array['mkt_ctr_suya(uuid, uuid)', 'mkt_ctr_ve(uuid, uuid, uuid)', 'mkt_ctr_envia(uuid, uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
end $$;

alter table public.mkt_ctr_plantillas enable row level security;
alter table public.mkt_ctr_ajustes enable row level security;
alter table public.mkt_contratos enable row level security;
alter table public.mkt_ctr_eventos enable row level security;
do $$
declare t text;
begin
  foreach t in array array['mkt_ctr_plantillas', 'mkt_ctr_ajustes'] loop
    execute format('create policy leer on public.%I for select to authenticated using (public.mkt_es_miembro(empresa_id))', t);
    execute format('create policy crear on public.%I for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos''))', t);
    execute format('create policy editar on public.%I for update to authenticated using (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos'')) with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos''))', t);
  end loop;
end $$;
create policy leer on public.mkt_contratos for select to authenticated using (public.mkt_ctr_ve(empresa_id, compra_id, creado_por));
create policy leer on public.mkt_ctr_eventos for select to authenticated using (exists (select 1 from public.mkt_contratos c where c.id = contrato_id));
revoke all on public.mkt_ctr_plantillas, public.mkt_ctr_ajustes, public.mkt_contratos, public.mkt_ctr_eventos from anon, authenticated;
grant select, insert, update on public.mkt_ctr_plantillas, public.mkt_ctr_ajustes to authenticated;
grant select on public.mkt_contratos, public.mkt_ctr_eventos to authenticated;
grant all on public.mkt_ctr_plantillas, public.mkt_ctr_ajustes, public.mkt_contratos, public.mkt_ctr_eventos to service_role;

-- PDF firmados: privados. Los sube la función; los abre quien puede ver el contrato.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mkt-contratos', 'mkt-contratos', false, 15728640, array['application/pdf']) on conflict (id) do nothing;
drop policy if exists "mkt-contratos ver" on storage.objects;
create policy "mkt-contratos ver" on storage.objects for select to authenticated using (
  bucket_id = 'mkt-contratos' and exists (select 1 from public.mkt_contratos c where c.pdf_ruta = name));

-- ───── Crear ─────
-- Pone el número (seguido, por año) y, si sustituye a otro, anula el anterior a la vez.
create or replace function public.mkt_ctr_crear(p jsonb, p_sustituye uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid := (p->>'empresa_id')::uuid; a text := to_char(now() at time zone 'Europe/Madrid', 'YYYY'); n int; r uuid;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_ctr' || eid::text));
  if p_sustituye is not null then
    update mkt_contratos set estado = 'anulado' where id = p_sustituye and empresa_id = eid and estado in ('enviado', 'visto', 'caducado');
    if not found then raise exception 'Ese contrato ya está firmado o anulado: no se puede cambiar'; end if;
    insert into mkt_ctr_eventos (empresa_id, contrato_id, tipo, datos, por) values (eid, p_sustituye, 'anulado', '{"motivo": "Se ha enviado otro corregido"}', nullif(p->>'creado_por', '')::uuid);
  end if;
  select coalesce(max(substr(numero, 6)::int), 0) + 1 into n from mkt_contratos where empresa_id = eid and numero like a || '-%';
  insert into mkt_contratos (empresa_id, numero, plantilla_id, persona_id, compra_id, titulo, programa, texto, valores, empresa_firma, cliente_nombre, cliente_email, cliente_telefono,
    closer_nombre, closer_email, coach_nombre, coach_email, caduca_at, creado_por)
  values (eid, a || '-' || lpad(n::text, 4, '0'), nullif(p->>'plantilla_id', '')::uuid, nullif(p->>'persona_id', '')::uuid, nullif(p->>'compra_id', '')::uuid, p->>'titulo', coalesce(p->>'programa', ''),
    p->>'texto', coalesce(p->'valores', '{}'), coalesce(p->'empresa_firma', '{}'), p->>'cliente_nombre', lower(trim(p->>'cliente_email')), nullif(trim(p->>'cliente_telefono'), ''),
    nullif(trim(p->>'closer_nombre'), ''), nullif(lower(trim(p->>'closer_email')), ''), nullif(trim(p->>'coach_nombre'), ''), nullif(lower(trim(p->>'coach_email')), ''),
    (p->>'caduca_at')::timestamptz, nullif(p->>'creado_por', '')::uuid)
  returning id into r;
  insert into mkt_ctr_eventos (empresa_id, contrato_id, tipo, por) values (eid, r, 'enviado', nullif(p->>'creado_por', '')::uuid);
  return r;
exception when unique_violation then raise exception 'Este programa ya tiene un contrato enviado o firmado';
end $$;
revoke all on function public.mkt_ctr_crear(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.mkt_ctr_crear(jsonb, uuid) to service_role;

-- Ventas a las que puede enviar contrato, con lo que hace falta para rellenarlo. Sin p_compra, solo las activas que aún no tienen uno en marcha o firmado.
create or replace function public.mkt_ctr_ventas(eid uuid, p_compra uuid default null) returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('compra_id', c.id, 'persona_id', c.persona_id, 'producto_id', c.producto_id, 'programa', c.programa, 'forma', c.forma, 'meses', c.meses, 'tiempo_extra', c.tiempo_extra,
      'contratado', c.contratado, 'fecha', c.fecha, 'inicio', c.inicio, 'coach', c.coach, 'nombre', p.nombre, 'email', p.email, 'telefono', p.telefono, 'closer', e.nombre, 'closer_email', e.email,
      'coach_email', (select min(k.email) from mkt_equipo k where k.empresa_id = eid and k.activo and lower(trim(k.nombre)) = lower(trim(c.coach)) having count(*) = 1),
      'pagos', (select coalesce(jsonb_agg(jsonb_build_object('importe', b.importe, 'fecha', b.vence) order by b.vence, b.created_at), '[]') from mkt_cobros b where b.compra_id = c.id and b.importe > 0))
  from mkt_compras c left join mkt_personas p on p.id = c.persona_id left join mkt_equipo e on e.id = c.equipo_id
  where c.empresa_id = eid and mkt_ctr_envia(eid, c.id)
    and case when p_compra is not null then c.id = p_compra
      else c.estado = 'activa' and not exists (select 1 from mkt_contratos k where k.compra_id = c.id and k.estado in ('enviado', 'visto', 'firmado')) end
  order by c.fecha desc, c.created_at desc limit 300;
$$;
revoke all on function public.mkt_ctr_ventas(uuid, uuid) from public, anon;
grant execute on function public.mkt_ctr_ventas(uuid, uuid) to authenticated;

-- ───── Cada 20 minutos: recordatorios, caducados y firmados a medio avisar. Solo llama a la función si hay contratos en marcha. ─────
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mkt-contratos', '4,24,44 * * * *', $c$select net.http_post(
      url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-contratos?accion=tick',
      headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
      body := '{}'::jsonb, timeout_milliseconds := 120000)
      where exists (select 1 from public.mkt_contratos where estado in ('enviado','visto') or (estado = 'firmado' and avisado_at is null))$c$);
  end if;
end $$;

-- ───── Apartado «Contratos» para Closer y Coach, y fichas unidas ─────
update public.mkt_puestos set apartados = array_append(apartados, 'contratos')
 where clave in ('closer', 'coach') and not ('contratos' = any(apartados));

do $$
declare d text := pg_get_functiondef('public.mkt_unir_personas_int(uuid, uuid)'::regprocedure);
begin
  if d !~ 'mkt_contratos' then
    if position('  update mkt_compras set persona_id = quedar where persona_id = quitar;' in d) = 0 then raise exception 'mkt_unir_personas_int ha cambiado: revisa cómo se mueven los contratos'; end if;
    execute replace(d, '  update mkt_compras set persona_id = quedar where persona_id = quitar;', E'  update mkt_compras set persona_id = quedar where persona_id = quitar;\n  update mkt_contratos set persona_id = quedar where persona_id = quitar;');
  end if;
end $$;
