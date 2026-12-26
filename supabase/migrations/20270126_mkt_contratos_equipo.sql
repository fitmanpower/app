-- Contratos con la gente del equipo, además de con los clientes. Cada persona ve los suyos en su ficha; los de los demás, solo los administradores.
-- No borra nada ni cambia lo guardado: añade columnas (todo lo que ya hay queda como «cliente») y separa quién ve cada tipo.
alter table public.mkt_ctr_plantillas add column if not exists para text not null default 'cliente' check (para in ('cliente', 'equipo'));
alter table public.mkt_contratos add column if not exists para text not null default 'cliente' check (para in ('cliente', 'equipo'));
-- Si se quita a la persona del equipo, su contrato se conserva y sigue siendo «de equipo»: no pasa a verlo quien ve los de clientes.
alter table public.mkt_contratos add column if not exists equipo_id uuid references public.mkt_equipo(id) on delete set null;
create index if not exists mkt_contratos_equipo on public.mkt_contratos (equipo_id) where equipo_id is not null;
create index if not exists mkt_contratos_email on public.mkt_contratos (empresa_id, cliente_email);

-- Llevan sueldo o comisiones: administradores y la propia persona.
create or replace function public.mkt_ctr_ve_equipo(eid uuid, p_equipo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_es_miembro(eid) and (mkt_es_admin(eid) or exists (select 1 from mkt_equipo e where e.id = p_equipo and e.empresa_id = eid and e.user_id = auth.uid()));
$$;
revoke all on function public.mkt_ctr_ve_equipo(uuid, uuid) from public, anon;
grant execute on function public.mkt_ctr_ve_equipo(uuid, uuid) to authenticated, service_role;
drop policy if exists leer on public.mkt_contratos;
create policy leer on public.mkt_contratos for select to authenticated using (
  case when para = 'equipo' then public.mkt_ctr_ve_equipo(empresa_id, equipo_id) else public.mkt_ctr_ve(empresa_id, compra_id, creado_por) end);

-- La misma de 20270124, que ahora también guarda para quién es.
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
    closer_nombre, closer_email, coach_nombre, coach_email, caduca_at, creado_por, para, equipo_id)
  values (eid, a || '-' || lpad(n::text, 4, '0'), nullif(p->>'plantilla_id', '')::uuid, nullif(p->>'persona_id', '')::uuid, nullif(p->>'compra_id', '')::uuid, p->>'titulo', coalesce(p->>'programa', ''),
    p->>'texto', coalesce(p->'valores', '{}'), coalesce(p->'empresa_firma', '{}'), p->>'cliente_nombre', lower(trim(p->>'cliente_email')), nullif(trim(p->>'cliente_telefono'), ''),
    nullif(trim(p->>'closer_nombre'), ''), nullif(lower(trim(p->>'closer_email')), ''), nullif(trim(p->>'coach_nombre'), ''), nullif(lower(trim(p->>'coach_email')), ''),
    (p->>'caduca_at')::timestamptz, nullif(p->>'creado_por', '')::uuid, coalesce(nullif(p->>'para', ''), 'cliente'), nullif(p->>'equipo_id', '')::uuid)
  returning id into r;
  insert into mkt_ctr_eventos (empresa_id, contrato_id, tipo, por) values (eid, r, 'enviado', nullif(p->>'creado_por', '')::uuid);
  return r;
exception when unique_violation then raise exception 'Este programa ya tiene un contrato enviado o firmado';
end $$;
revoke all on function public.mkt_ctr_crear(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.mkt_ctr_crear(jsonb, uuid) to service_role;

-- ───── Duración ─────
-- Cada producto dice en qué unidad se escribe la suya. Se sigue guardando en meses (8 semanas = 1,846): las cuentas no cambian.
alter table public.mkt_productos add column if not exists unidad text not null default 'meses' check (unidad in ('meses', 'semanas', 'dias'));
-- La misma de 20270124, que ahora también dice la unidad del producto.
create or replace function public.mkt_ctr_ventas(eid uuid, p_compra uuid default null) returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('compra_id', c.id, 'persona_id', c.persona_id, 'producto_id', c.producto_id, 'programa', c.programa, 'forma', c.forma, 'meses', c.meses, 'unidad', r.unidad, 'tiempo_extra', c.tiempo_extra,
      'contratado', c.contratado, 'fecha', c.fecha, 'inicio', c.inicio, 'coach', c.coach, 'nombre', p.nombre, 'email', p.email, 'telefono', p.telefono, 'closer', e.nombre, 'closer_email', e.email,
      'coach_email', (select min(k.email) from mkt_equipo k where k.empresa_id = eid and k.activo and lower(trim(k.nombre)) = lower(trim(c.coach)) having count(*) = 1),
      'pagos', (select coalesce(jsonb_agg(jsonb_build_object('importe', b.importe, 'fecha', b.vence) order by b.vence, b.created_at), '[]') from mkt_cobros b where b.compra_id = c.id and b.importe > 0))
  from mkt_compras c left join mkt_personas p on p.id = c.persona_id left join mkt_productos r on r.id = c.producto_id left join mkt_equipo e on e.id = c.equipo_id
  where c.empresa_id = eid and mkt_ctr_envia(eid, c.id)
    and case when p_compra is not null then c.id = p_compra
      else c.estado = 'activa' and not exists (select 1 from mkt_contratos k where k.compra_id = c.id and k.estado in ('enviado', 'visto', 'firmado')) end
  order by c.fecha desc, c.created_at desc limit 300;
$$;
