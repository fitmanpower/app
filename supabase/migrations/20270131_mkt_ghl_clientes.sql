-- Traspaso de GoHighLevel: contratos firmados allí y las fichas de sus clientes.
-- · mkt_contratos.ghl_id / mkt_cl_clientes.extra.ghl dicen de qué documento y contacto vienen: se puede repetir sin duplicar.
-- · No crea ventas (mkt_compras) y los contratos entran ya avisados: no sale ningún email, WhatsApp ni onboarding.
-- No borra ni cambia nada guardado: añade una columna y una función que solo puede llamar mkt-ghl-clientes. Lee «clients» (la app anterior) para saber quién sigue activo; no la toca.

alter table public.mkt_contratos add column if not exists ghl_id text;
create unique index if not exists mkt_contratos_ghl on public.mkt_contratos (empresa_id, ghl_id) where ghl_id is not null;
create index if not exists mkt_cl_clientes_ghl on public.mkt_cl_clientes (empresa_id, (extra->>'ghl')) where extra ? 'ghl';

/** Trae un cliente y, si viene, su contrato firmado. p: {empresa_id, contacto: {id, nombre, email, telefono, alta}, propio, contrato?: {ghl_id, para, titulo, programa, valores, enviado_at, firmado_at, firma, pdf_ruta}}.
    propio = false: firmó alguien distinto del contacto, así que su email y su teléfono no son del cliente. */
create or replace function public.mkt_ghl_traer(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  eid uuid := (p->>'empresa_id')::uuid; k jsonb := p->'contrato'; propio boolean := coalesce((p->>'propio')::boolean, true);
  nom text := trim(p#>>'{contacto,nombre}'); ws text[] := mkt_nombre_palabras(p#>>'{contacto,nombre}');
  gid text := case when propio then nullif(p#>>'{contacto,id}', '') end;
  em text := case when propio then nullif(lower(trim(p#>>'{contacto,email}')), '') end;
  tel text := case when propio then nullif(trim(p#>>'{contacto,telefono}'), '') end;
  t9 text := mkt_tel9(tel); dia timestamptz := coalesce((k->>'firmado_at')::timestamptz, (p#>>'{contacto,alta}')::timestamptz, now());
  equipo boolean := coalesce(k->>'para', '') = 'equipo';
  org uuid; per mkt_personas; cl uuid; nuevo boolean := false; est text; anterior text; eq uuid; cid uuid; n int;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_ghl' || eid::text));
  if k is not null then
    select id into cid from mkt_contratos where empresa_id = eid and ghl_id = k->>'ghl_id';
    if cid is not null then return jsonb_build_object('contrato', cid, 'ya', true); end if;
  end if;
  if coalesce(nom, '') = '' then raise exception 'Sin nombre'; end if;

  if equipo then
    select (array_agg(e.id))[1] into eq from mkt_equipo e where e.empresa_id = eid and (lower(e.email) = em or (cardinality(ws) > 1 and cardinality(mkt_nombre_palabras(e.nombre)) > 0 and mkt_nombre_palabras(e.nombre) <@ ws)) having count(*) = 1;
  else
    -- Su persona del CRM: por email o, si también coincide algún nombre (en una familia se comparte), por teléfono.
    if em is not null then select * into per from mkt_personas where empresa_id = eid and lower(email) = em order by cliente_id nulls last, created_at limit 1; end if;
    if per.id is null and t9 is not null then select * into per from mkt_personas where empresa_id = eid and tel9 = t9 and mkt_nombre_palabras(nombre) && ws order by cliente_id nulls last, created_at limit 1; end if;

    -- Su ficha de cliente.
    if gid is not null then select id into cl from mkt_cl_clientes where empresa_id = eid and extra->>'ghl' = gid limit 1; end if;
    if cl is null then select id into cl from mkt_cl_clientes where empresa_id = eid and id = per.cliente_id; end if;
    if cl is null and em is not null then select id into cl from mkt_cl_clientes where empresa_id = eid and lower(trim(email)) = em and coalesce(extra->>'demo', '') <> 'true' order by creado limit 1; end if;
    if cl is null and t9 is not null then select id into cl from mkt_cl_clientes where empresa_id = eid and mkt_tel9(telefono) = t9 and mkt_nombre_palabras(nombre) && ws and coalesce(extra->>'demo', '') <> 'true' order by creado limit 1; end if;
    -- Por el nombre completo solo si a una de las dos le falta el email: con dos distintos pueden ser dos personas.
    if cl is null and cardinality(ws) >= 3 then
      select (array_agg(id))[1] into cl from mkt_cl_clientes where empresa_id = eid and mkt_nombre_palabras(nombre) = ws and (em is null or nullif(trim(email), '') is null) and coalesce(extra->>'demo', '') <> 'true' having count(*) = 1;
    end if;

    if cl is null then
      -- Activo o archivado, según la app anterior. Si allí no está: activo si firmó hace menos de 6 meses.
      select org_clientes into org from mkt_empresas where id = eid;
      if org is not null then
        select case when bool_or(c.status = 'activo') then 'activo' else 'archivado' end into anterior
        from clients c, lateral (select mkt_nombre_palabras(concat_ws(' ', c.name, c.surname)) w) x
        where c.organization_id = org and ((t9 is not null and mkt_tel9(c.phone) = t9 and x.w && ws) or (cardinality(x.w) > 1 and cardinality(ws) > 1 and (x.w <@ ws or ws <@ x.w))) having count(*) > 0;
      end if;
      est := coalesce(anterior, case when dia > now() - interval '6 months' then 'activo' else 'archivado' end);
      insert into mkt_cl_clientes (empresa_id, nombre, email, telefono, estado, alta, extra)
      values (eid, nom, em, tel, est, (dia at time zone 'Europe/Madrid')::date, jsonb_strip_nulls(jsonb_build_object('ghl', gid, 'traspaso', 'ghl'))) returning id into cl;
      nuevo := true;
    else
      update mkt_cl_clientes set email = coalesce(nullif(trim(email), ''), em), telefono = coalesce(nullif(trim(telefono), ''), tel),
        extra = case when gid is not null and not extra ? 'ghl' then extra || jsonb_build_object('ghl', gid) else extra end
      where id = cl;
    end if;

    -- Sin persona a su nombre: la que ya tenga la ficha o una nueva. Sus contratos se buscan por ella.
    if per.id is null then select * into per from mkt_personas where empresa_id = eid and cliente_id = cl order by created_at limit 1; end if;
    if per.id is null then insert into mkt_personas (empresa_id, nombre, email, telefono, primer_at, cliente_id) values (eid, nom, em, tel, dia, cl) returning * into per;
    else update mkt_personas set cliente_id = coalesce(cliente_id, cl), email = coalesce(email, em), telefono = coalesce(telefono, tel) where id = per.id; end if;
    perform mkt_crm_resumen(eid, per.id);
  end if;

  if k is not null then
    select coalesce(max(substr(numero, 5)::int), 0) + 1 into n from mkt_contratos where empresa_id = eid and numero ~ '^GHL-\d+$';
    insert into mkt_contratos (empresa_id, numero, ghl_id, persona_id, titulo, programa, texto, valores, cliente_nombre, cliente_email, cliente_telefono, estado, enviado_at, caduca_at, firmado_at, firma, pdf_ruta, avisado_at, para, equipo_id)
    values (eid, 'GHL-' || lpad(n::text, 4, '0'), k->>'ghl_id', per.id, k->>'titulo', coalesce(k->>'programa', ''), '', coalesce(k->'valores', '{}'), nom, coalesce(em, ''), tel, 'firmado',
      coalesce((k->>'enviado_at')::timestamptz, dia), dia, dia, k->'firma', k->>'pdf_ruta', now(), case when equipo then 'equipo' else 'cliente' end, eq) returning id into cid;
    insert into mkt_ctr_eventos (empresa_id, contrato_id, tipo, datos, at) values
      (eid, cid, 'enviado', '{}', coalesce((k->>'enviado_at')::timestamptz, dia)), (eid, cid, 'firmado', '{}', dia), (eid, cid, 'importado', '{"de": "GoHighLevel"}', now());
  end if;
  return jsonb_build_object('contrato', cid, 'cliente', cl, 'nuevo', nuevo, 'estado', est, 'en_la_app_anterior', anterior is not null);
end $$;
revoke all on function public.mkt_ghl_traer(jsonb) from public, anon, authenticated;
grant execute on function public.mkt_ghl_traer(jsonb) to service_role;
