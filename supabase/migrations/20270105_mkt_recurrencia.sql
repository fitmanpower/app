-- Recurrencia: las variables de un embudo se configuran desde cualquier sitio donde se escriben (comunidad, email,
-- calendario, landing), cada una igual en todos los lanzamientos o distinta en cada uno, y las landings las usan también.
-- No borra ni cambia nada guardado: añade una columna vacía a los emails y crea o renueva funciones.

-- Más formas de decir cada fecha: {{num_k}} «14», {{mes_k}} «enero», {{corta_k}} «14/01». Lo demás, igual que antes.
create or replace function public.mkt_lanz_vars(ed uuid) returns jsonb language plpgsql stable set search_path = public as $$
declare e mkt_embudo_ediciones; r jsonb; p jsonb := '{}'; f record; l timestamp; base text;
begin
  select * into e from mkt_embudo_ediciones where id = ed;
  if not found then return '{}'; end if;
  base := coalesce((select nullif(rtrim(base_url, '/'), '') from mkt_com_ajustes where empresa_id = e.empresa_id), 'https://team.fitmanpower.com') || '/d/' || e.codigo || '/';
  r := jsonb_build_object('lanzamiento', e.nombre);
  for f in select x->>'k' k, x->>'tipo' tipo, nullif(x->>'url', '') url, nullif(x->>'at', '')::timestamptz at from jsonb_array_elements(e.fechas) x where nullif(x->>'at', '') is not null loop
    l := f.at at time zone 'Europe/Madrid';
    r := r || jsonb_build_object('fecha_' || f.k, mkt_fecha_dia(l::date) || ' ' || extract(day from l) || ' de ' || mkt_fecha_mes(extract(month from l)::int), 'dia_' || f.k, mkt_fecha_dia(l::date),
      'num_' || f.k, extract(day from l)::int::text, 'mes_' || f.k, mkt_fecha_mes(extract(month from l)::int), 'corta_' || f.k, to_char(l, 'DD/MM'),
      'hora_' || f.k, to_char(l, 'HH24:MI'), 'evento_' || f.k, base || f.k || '/evento');
    if f.tipo in ('directo', 'grabado') or f.url is not null then r := r || jsonb_build_object('enlace_' || f.k, base || f.k); end if;
  end loop;
  select variables into p from mkt_embudos where id = e.embudo_id;
  p := coalesce(p, '{}') || e.variables;
  -- Una variable puede llevar otras dentro («{{fecha_clase_1}} y {{fecha_clase_2}}»).
  return r || coalesce((select jsonb_object_agg(k, mkt_lanz_texto(v, (p - k) || r)) from jsonb_each_text(p) z(k, v)), '{}');
end $$;

-- ¿Le queda alguna fecha por pasar? (los terminados no se tocan al cambiar una variable)
create or replace function public.mkt_lanz_vivo(fs jsonb) returns boolean language sql stable as $$
  select coalesce(max((x->>'at')::timestamptz) > now() - interval '2 hours', false) from jsonb_array_elements(fs) x where nullif(x->>'at', '') is not null;
$$;

-- Pone, cambia o quita una variable estando en el lanzamiento «ed»:
--   todos  → la misma en todos los lanzamientos
--   cada   → en este y en los siguientes ya creados, moviendo las fechas que lleve escritas
--   este   → solo en este
--   borrar → la quita (los lanzamientos terminados se quedan con la que tenían)
create or replace function public.mkt_lanz_var(ed uuid, clave text, valor text, alcance text) returns void language plpgsql security definer set search_path = public as $$
declare e mkt_embudo_ediciones; b mkt_embudos; viejo text; ref date; x record; dias int;
begin
  select * into e from mkt_embudo_ediciones where id = ed;
  if not found or not mkt_es_miembro(e.empresa_id, true) then raise exception 'Sin permiso'; end if;
  if alcance not in ('todos', 'cada', 'este', 'borrar') then raise exception 'Elige dónde vale la variable'; end if;
  if clave !~ '^[a-z0-9_]{1,30}$' then raise exception 'Ese nombre de variable no vale'; end if;
  if length(coalesce(valor, '')) > 4000 then raise exception 'El texto es demasiado largo'; end if;
  if alcance <> 'borrar' and (clave in ('lanzamiento', 'campana', 'n', 'nombre', 'email') or exists (select 1 from jsonb_array_elements(e.fechas) f where clave in
      ('fecha_' || (f->>'k'), 'dia_' || (f->>'k'), 'num_' || (f->>'k'), 'mes_' || (f->>'k'), 'corta_' || (f->>'k'), 'hora_' || (f->>'k'), 'evento_' || (f->>'k')))) then
    raise exception '«%» ya existe sola; ponle otro nombre', clave;
  end if;
  valor := btrim(coalesce(valor, ''));
  select * into b from mkt_embudos where id = e.embudo_id for update;
  if alcance = 'este' then
    update mkt_embudo_ediciones set variables = variables || jsonb_build_object(clave, valor), updated_at = now() where id = ed;
    return;
  end if;
  viejo := b.variables->>clave;
  if viejo is not null and (alcance <> 'todos' or viejo <> valor) then
    update mkt_embudo_ediciones set variables = variables || jsonb_build_object(clave, viejo) where embudo_id = b.id and id <> ed and jsonb_array_length(fechas) > 0 and not mkt_lanz_vivo(fechas) and not variables ? clave;
  end if;
  if alcance = 'cada' then
    ref := coalesce((mkt_lanz_primera(e.fechas) at time zone 'Europe/Madrid')::date, now()::date);
    update mkt_embudo_ediciones set variables = variables || jsonb_build_object(clave, valor), updated_at = now() where id = ed;
    for x in select id, variables, (mkt_lanz_primera(fechas) at time zone 'Europe/Madrid')::date p from mkt_embudo_ediciones where embudo_id = b.id and id <> ed and mkt_lanz_vivo(fechas) loop
      dias := x.p - ref;
      if dias > 0 or not x.variables ? clave then
        update mkt_embudo_ediciones set variables = variables || jsonb_build_object(clave, case when dias = 0 then valor else mkt_fecha_mover(valor, dias, ref) end), updated_at = now() where id = x.id;
      end if;
    end loop;
    if viejo is not null then update mkt_embudos set variables = variables - clave where id = b.id; end if;
  else
    if alcance = 'todos' then update mkt_embudos set variables = variables || jsonb_build_object(clave, valor) where id = b.id;
    elsif viejo is not null then update mkt_embudos set variables = variables - clave where id = b.id; end if;
    update mkt_embudo_ediciones set variables = variables - clave, updated_at = now() where embudo_id = b.id and (id = ed or mkt_lanz_vivo(fechas)) and variables ? clave;
  end if;
end $$;

-- ─────────────────────────────── landings
-- El lanzamiento que usa una landing o una newsletter: «capta» = el próximo (registro); «clases» = el que ya ha empezado (venta).
create or replace function public.mkt_lanz_toca(emb uuid, modo text) returns uuid language sql stable set search_path = public as $$
  select case when modo = 'clases' then mkt_lanz_de(emb, now()) else
    (select id from (select id, mkt_lanz_primera(fechas) p from mkt_embudo_ediciones where embudo_id = emb and jsonb_array_length(fechas) > 0) x where p is not null
      order by (p > now()) desc, abs(extract(epoch from p - now())) limit 1) end;
$$;
-- Lo que necesita una landing publicada para pintarse: solo las variables y fechas que su texto usa, nada más.
create or replace function public.mkt_lan_vars(s text, v text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p mkt_lan_paginas; c jsonb; t text; emb uuid; ed uuid; fs jsonb;
begin
  select * into p from mkt_lan_paginas where slug = s and activo and publicado is not null;
  if not found then return null; end if;
  c := p.publicado;
  if v is not null and v <> 'a' then select coalesce(y->'publicado', c) into c from jsonb_array_elements(p.ab->'variantes') y where y->>'id' = v; c := coalesce(c, p.publicado); end if;
  if coalesce(c->'ajustes'->>'embudo', '') !~ '^[0-9a-f-]{36}$' then return null; end if;
  select id into emb from mkt_embudos where id = (c->'ajustes'->>'embudo')::uuid and empresa_id = p.empresa_id;
  ed := mkt_lanz_toca(emb, c->'ajustes'->>'lanz');
  if ed is null then return null; end if;
  t := lower(c::text);
  select fechas into fs from mkt_embudo_ediciones where id = ed;
  return jsonb_build_object(
    'vars', (select coalesce(jsonb_object_agg(k, x), '{}') from jsonb_each_text(mkt_lanz_vars(ed)) z(k, x) where t ~ ('\{\{\s*' || k || '\s*(\|[^}]*)?\}\}')),
    'fechas', (select coalesce(jsonb_object_agg(f->>'k', f->>'at'), '{}') from jsonb_array_elements(fs) f where t like '%"lanz_k": "' || replace(f->>'k', '_', '\_') || '"%'),
    'primera', mkt_lanz_iso(mkt_lanz_primera(fs)));
end $$;

-- ─────────────────────────────── newsletters
alter table public.mkt_em_campanas add column if not exists embudo_id uuid references public.mkt_embudos(id) on delete set null;
grant insert (embudo_id), update (embudo_id) on public.mkt_em_campanas to authenticated;
create or replace function public.mkt_em_tomar(eid uuid, n integer)
returns table (id bigint, campana_id uuid, token uuid, email text, nombre text, baja uuid, intentos integer, evento_at timestamptz, evento_enlace text, edicion_id uuid, vars jsonb)
language plpgsql security definer set search_path = public as $$
declare hoy date := (now() at time zone 'Europe/Madrid')::date; libres int; cup int; cogidos int; abierto boolean := mkt_em_abre(eid) is null;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_em' || eid::text));
  cup := mkt_em_cupo(eid);
  libres := least(n, mkt_em_libres(eid));
  if libres <= 0 then return; end if;
  update mkt_em_cola q set estado = 'omitido', error = 'Ya no recibe emails (' || c.estado || ')'
    from mkt_em_contactos c, mkt_em_campanas k
    where q.empresa_id = eid and q.estado = 'pendiente' and c.id = q.contacto_id and k.id = q.campana_id and (k.estado = 'enviando' or k.secuencia_id is not null) and c.estado <> 'activo';
  update mkt_em_cola q set estado = 'omitido', error = 'Salió de la secuencia'
    from mkt_em_inscritos i where q.empresa_id = eid and q.estado = 'pendiente' and q.inscrito = i.id and i.estado in ('cumplido', 'sacado', 'baja');
  return query
  with sel as (
    select q.id from mkt_em_cola q join mkt_em_campanas k on k.id = q.campana_id left join mkt_em_secuencias s on s.id = k.secuencia_id
    where q.empresa_id = eid and q.estado = 'pendiente' and q.proximo_at <= now() and (s.estado = 'activa' or (k.estado = 'enviando' and abierto))
    order by (k.secuencia_id is null), k.programada_at, q.prioridad desc, q.id limit libres for update of q skip locked
  ), up as (
    update mkt_em_cola q set estado = 'enviando', tomado_at = now(), intentos = q.intentos + 1 from sel where q.id = sel.id returning q.*
  ), ins as (
    select i.id, i.evento_at, i.evento_enlace, i.edicion_id from mkt_em_inscritos i where i.id in (select up.inscrito from up)
  ), nl as (   -- newsletters con embudo: el lanzamiento que toque ahora
    select k.id, mkt_lanz_toca(b.id, 'capta') ed from mkt_em_campanas k join mkt_embudos b on b.id = k.embudo_id and b.empresa_id = eid where k.secuencia_id is null and k.id in (select up.campana_id from up)
  ), vs as (   -- una vez por lanzamiento, no por persona
    select x.ed, mkt_lanz_vars(x.ed) v, (select mkt_lanz_primera(e.fechas) from mkt_embudo_ediciones e where e.id = x.ed) at
      from (select ins.edicion_id ed from ins union select nl.ed from nl) x where x.ed is not null
  )
  select up.id, up.campana_id, up.token, c.email, c.nombre, c.token, up.intentos, case when nl.id is null then ins.evento_at else vs.at end, ins.evento_enlace, coalesce(ins.edicion_id, nl.ed), vs.v
    from up join mkt_em_contactos c on c.id = up.contacto_id left join ins on ins.id = up.inscrito left join nl on nl.id = up.campana_id left join vs on vs.ed = coalesce(ins.edicion_id, nl.ed);
  get diagnostics cogidos = row_count;
  if cogidos > 0 then
    insert into mkt_em_dias as d (empresa_id, dia, cupo, enviados) values (eid, hoy, cup, cogidos)
    on conflict (empresa_id, dia) do update set enviados = d.enviados + cogidos;
  end if;
end $$;

-- Lo mismo para el email de prueba.
create or replace function public.mkt_em_lanz(cid uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('edicion', e.id, 'at', mkt_lanz_primera(e.fechas), 'vars', mkt_lanz_vars(e.id)) from mkt_em_campanas k join mkt_embudos b on b.id = k.embudo_id and b.empresa_id = k.empresa_id
    join mkt_embudo_ediciones e on e.id = mkt_lanz_toca(b.id, 'capta') where k.id = cid and k.secuencia_id is null;
$$;

revoke all on function public.mkt_em_lanz(uuid), public.mkt_em_tomar(uuid, integer), public.mkt_lanz_vivo(jsonb), public.mkt_lanz_var(uuid, text, text, text), public.mkt_lanz_toca(uuid, text), public.mkt_lan_vars(text, text), public.mkt_lanz_vars(uuid) from public, anon, authenticated;
grant execute on function public.mkt_em_lanz(uuid), public.mkt_em_tomar(uuid, integer), public.mkt_lanz_vivo(jsonb), public.mkt_lanz_var(uuid, text, text, text), public.mkt_lanz_toca(uuid, text), public.mkt_lan_vars(text, text), public.mkt_lanz_vars(uuid) to service_role;
grant execute on function public.mkt_lanz_var(uuid, text, text, text), public.mkt_lanz_vars(uuid), public.mkt_lan_vars(text, text) to authenticated;
grant execute on function public.mkt_lan_vars(text, text) to anon;

-- Las comunidades guardan una copia de las variables: que las de los lanzamientos en marcha reciban ya las formas nuevas.
do $$ declare x record; begin
  for x in select id from mkt_embudo_ediciones where jsonb_array_length(fechas) > 0 and mkt_lanz_vivo(fechas) loop perform mkt_lanz_aplicar(x.id); end loop;
end $$;
