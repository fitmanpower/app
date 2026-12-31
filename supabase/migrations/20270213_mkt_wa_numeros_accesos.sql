-- Números de WhatsApp: cada uno con sus funciones (una o varias) y con quién tiene acceso (puestos o personas).
-- · De empresa: los administradores siempre, y los puestos y personas que se elijan. Ven sus chats y escriben desde él.
-- · Personal (con equipo_id): solo escribe su dueño. Sus chats los leen también su responsable y los administradores, como hasta ahora.
-- Funciones: setting, contratacion, closer (llamadas de venta), soporte (grupos con clientas) y comunidades.
-- Un número sin configurar se comporta como antes (mkt_wa_funciones_auto). datos.uso se mantiene como resumen de sus funciones.
-- No cambia ningún mensaje. De lo guardado solo se configura el 679, como pidió Carlos.

create table if not exists public.mkt_wa_numero_cfg (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  numero text not null,                     -- herramienta «wa_…»; se conserva al quitar el número, para seguir viendo sus chats
  funciones text[],                         -- null = las de siempre (mkt_wa_funciones_auto)
  puestos text[] not null default '{}',     -- claves de mkt_puestos
  personas uuid[] not null default '{}',    -- fichas de mkt_equipo
  updated_at timestamptz not null default now(),
  primary key (empresa_id, numero),
  check (funciones is null or (cardinality(funciones) > 0 and funciones <@ array['setting', 'contratacion', 'closer', 'soporte', 'comunidades']))
);
alter table public.mkt_wa_numero_cfg enable row level security;
revoke all on public.mkt_wa_numero_cfg from anon, authenticated;
grant all on public.mkt_wa_numero_cfg to service_role;

-- ═════ 1. Funciones de cada número ═════
/** Las de un número sin configurar: las que ya tenía. Uno personal, las del puesto de su dueño. */
create or replace function public.mkt_wa_funciones_auto(p_uso text, p_personal boolean, p_modo text) returns text[]
language sql immutable set search_path = public as $$
  select case when p_uso = 'closer' then array['closer'] when p_uso = 'soporte' then array['soporte']
    when p_personal then array['setting', 'contratacion']
    when p_modo = 'api' then array['setting', 'contratacion', 'comunidades']
    else array['setting', 'contratacion', 'soporte', 'comunidades'] end;
$$;
/** Todos los números, también los ya quitados, con sus funciones. */
create or replace function public.mkt_wa_funciones(eid uuid) returns table (numero text, funciones text[], equipo_id text, conectado boolean)
language sql stable security definer set search_path = public as $$
  select n.numero, coalesce(k.funciones, mkt_wa_funciones_auto(n.uso, n.equipo is not null, n.modo)), n.equipo, n.conectado from (
    select c.herramienta numero, coalesce(nullif(c.datos->>'uso', ''), 'setting') uso, nullif(c.datos->>'equipo_id', '') equipo, c.datos->>'modo' modo, true conectado
      from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta like 'wa\_%'
    union all
    select h.numero, h.uso, nullif(h.equipo_id, ''), null, false from mkt_wa_numeros_hist h
     where h.empresa_id = eid and not exists (select 1 from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta = h.numero)
  ) n left join mkt_wa_numero_cfg k on k.empresa_id = eid and k.numero = n.numero;
$$;
create or replace function public.mkt_wa_con_funcion(eid uuid, p_funcion text) returns setof text
language sql stable security definer set search_path = public as $$
  select f.numero from mkt_wa_funciones(eid) f where p_funcion = any(f.funciones);
$$;

-- ═════ 2. Quién tiene acceso ═════
/** Números de empresa a los que le han dado acceso, por su puesto o a él. */
create or replace function public.mkt_wa_numeros_dados(p_uid uuid) returns table (empresa_id uuid, numero text)
language sql stable security definer set search_path = public as $$
  select k.empresa_id, k.numero from mkt_wa_numero_cfg k join mkt_miembros m on m.empresa_id = k.empresa_id and m.user_id = p_uid
   where (m.puesto = any(k.puestos) or exists (select 1 from mkt_equipo e where e.empresa_id = k.empresa_id and e.user_id = p_uid and e.id = any(k.personas)))
     and not exists (select 1 from mkt_credenciales_cifradas c where c.empresa_id = k.empresa_id and c.herramienta = k.numero and coalesce(c.datos->>'equipo_id', '') <> '');
$$;
/** Números cuyos chats puede leer: los suyos, los de la gente a su cargo y los de empresa a los que tiene acceso. */
create or replace function public.mkt_wa_numeros_de(p_uid uuid) returns table (empresa_id uuid, numero text)
language sql stable security definer set search_path = public as $$
  select c.empresa_id, c.herramienta from mkt_credenciales_cifradas c join mkt_wa_equipo_de(p_uid) q on q.empresa_id = c.empresa_id and c.datos->>'equipo_id' = q.equipo_id::text
   where c.herramienta like 'wa\_%'
  union
  select h.empresa_id, h.numero from mkt_wa_numeros_hist h join mkt_wa_equipo_de(p_uid) q on q.empresa_id = h.empresa_id and h.equipo_id = q.equipo_id::text
   where not exists (select 1 from mkt_credenciales_cifradas c where c.empresa_id = h.empresa_id and c.herramienta = h.numero)
  union
  select d.empresa_id, d.numero from mkt_wa_numeros_dados(p_uid) d;
$$;
/** Números conectados desde los que puede escribir: el suyo y los de empresa a los que tiene acceso (un administrador, todos los de empresa). */
create or replace function public.mkt_wa_numeros_propios(eid uuid, p_uid uuid) returns setof text
language sql stable security definer set search_path = public as $$
  select c.herramienta from mkt_credenciales_cifradas c
   where c.empresa_id = eid and c.herramienta like 'wa\_%'
     and case when coalesce(c.datos->>'equipo_id', '') <> ''
       then exists (select 1 from mkt_equipo e where e.empresa_id = eid and e.user_id = p_uid and e.id::text = c.datos->>'equipo_id')
       else mkt_wa_es_admin(eid, p_uid) or c.herramienta in (select d.numero from mkt_wa_numeros_dados(p_uid) d where d.empresa_id = eid) end;
$$;
/** ¿Es el número personal de este usuario? */
create or replace function public.mkt_wa_es_suyo(eid uuid, p_uid uuid, p_numero text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mkt_credenciales_cifradas c join mkt_equipo e on e.empresa_id = c.empresa_id and e.id::text = c.datos->>'equipo_id'
    where c.empresa_id = eid and c.herramienta = p_numero and e.user_id = p_uid);
$$;

/** Desde qué número se escribe en un grupo, entre los que están dentro y puede usar. Un administrador, por uno de la empresa antes que por
 *  el suyo; los demás, antes por el suyo. */
create or replace function public.mkt_wa_grupo_desde(eid uuid, p_uid uuid, p_jid text) returns text
language sql stable security definer set search_path = public as $$
  select g.numero from mkt_wa_grupo_numeros g
   where g.empresa_id = eid and g.jid = p_jid and g.numero in (select mkt_wa_numeros_propios(eid, p_uid))
   order by mkt_wa_es_suyo(eid, p_uid, g.numero) <> mkt_wa_es_admin(eid, p_uid) desc,
     (select max(m.at) from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_jid and m.numero = g.numero) desc nulls last, g.numero
   limit 1;
$$;

/** Número por QR desde el que se escribe a una persona: de los que puede usar en ese apartado, el último al que escribió. */
create or replace function public.mkt_wa_desde(eid uuid, p_contacto text, p_uso text, p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u text := case when p_uso in ('closer', 'contratacion') then p_uso else 'setting' end; mios text[]; todos text[]; v text; d jsonb; fijo boolean := false; nom text;
  jefe boolean := mkt_wa_es_admin(eid, p_uid); ajeno text;
  ap text := case u when 'closer' then 'Llamadas de venta' when 'contratacion' then 'Contratación' else 'Setting' end;
begin
  select coalesce(array_agg(p.n), '{}') into mios from mkt_wa_numeros_propios(eid, p_uid) p(n) where p.n in (select mkt_wa_con_funcion(eid, u));
  if not jefe and cardinality(mios) = 0 then
    return jsonb_build_object('error', format('No tienes ningún número de WhatsApp para %s. Conecta el tuyo en «Mi agenda» o pide a un administrador acceso a uno de la empresa', ap));
  end if;
  -- Un administrador también cuenta los de empresa ya quitados: si escribió a uno, se avisa y no se usa otro.
  todos := mios;
  if jefe then
    select mios || coalesce(array_agg(f.numero), '{}') into todos from mkt_wa_funciones(eid) f where not f.conectado and f.equipo_id is null and u = any(f.funciones);
  end if;
  select m.numero into v from mkt_mensajes m
   where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and not m.nos and m.numero = any(todos) and not mkt_wa_es_oficial(eid, m.numero, m.mid)
   order by m.at desc limit 1;
  fijo := v is not null;
  -- Solo ha escrito al número personal de otro: desde ese solo escribe su dueño.
  if v is null and jefe and not exists (select 1 from unnest(mios) x where mkt_wa_es_suyo(eid, p_uid, x)) then
    select coalesce(e.nombre, 'otra persona') into ajeno from mkt_mensajes m join mkt_credenciales_cifradas c on c.empresa_id = eid and c.herramienta = m.numero
      left join mkt_equipo e on e.empresa_id = eid and e.id::text = c.datos->>'equipo_id'
     where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and not m.nos and coalesce(c.datos->>'equipo_id', '') <> ''
       and m.numero in (select mkt_wa_con_funcion(eid, u))
     order by m.at desc limit 1;
    if ajeno is not null then
      return jsonb_build_object('error', format('Esta persona habla con el número personal de %s: solo puede contestar %s', ajeno, ajeno));
    end if;
  end if;
  if v is null then
    with cand as (
      select c.herramienta h, c.datos dd from mkt_credenciales_cifradas c
       where c.empresa_id = eid and c.herramienta = any(mios) and c.datos->>'modo' = 'evo' and coalesce(c.datos->>'instancia', '') <> ''
    ), ult as (
      select m.numero from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and m.numero is not null and not mkt_wa_es_oficial(eid, m.numero, m.mid) order by m.at desc limit 1
    )
    select h into v from cand
     order by h = (select numero from ult) desc nulls last, (mkt_wa_es_suyo(eid, p_uid, h) and (u = 'closer' or not jefe)) desc,
       coalesce(dd->>'principal', '') <> '' desc, coalesce(dd->>'equipo_id', '') = '' desc, h limit 1;
    if v is null then
      return jsonb_build_object('error', format('No hay ningún número por QR que puedas usar para %s. Se elige en Configuración › Números de WhatsApp', ap));
    end if;
  end if;
  select c.datos into d from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta = v;
  nom := coalesce(nullif(d->>'nombre', ''), (select h.nombre from mkt_wa_numeros_hist h where h.empresa_id = eid and h.numero = v), 'otro número');
  if d is null or d->>'modo' is distinct from 'evo' or coalesce(d->>'instancia', '') = '' then
    return jsonb_build_object('numero', v, 'nombre', nom, 'telefono', d->>'numero', 'fijo', fijo,
      'error', format('Esta persona escribió al número «%s», que ya no está conectado. No se envía desde otro: vuelve a conectarlo en Conexiones › WhatsApp', nom));
  end if;
  return jsonb_build_object('numero', v, 'nombre', nom, 'telefono', d->>'numero', 'modo', d->>'modo', 'fijo', fijo);
end $$;

/** Números oficiales que este usuario puede elegir en un apartado. */
create or replace function public.mkt_wa_oficiales_de(eid uuid, p_uid uuid, p_uso text) returns setof text
language sql stable security definer set search_path = public as $$
  select o.numero from mkt_wa_oficial o where o.empresa_id = eid
     and o.numero in (select mkt_wa_con_funcion(eid, case when p_uso in ('closer', 'contratacion') then p_uso else 'setting' end))
     and o.numero in (select mkt_wa_numeros_propios(eid, p_uid));
$$;

do $$ declare f text; begin
  foreach f in array array['mkt_wa_funciones_auto(text,boolean,text)', 'mkt_wa_funciones(uuid)', 'mkt_wa_con_funcion(uuid,text)', 'mkt_wa_numeros_dados(uuid)', 'mkt_wa_es_suyo(uuid,uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ═════ 3. Lo que lee la app ═════
/** Números con sus funciones, también los ya quitados. «puede» = quien pregunta puede escribir desde él. */
drop function if exists public.mkt_wa_numeros_uso(uuid);
create function public.mkt_wa_numeros_uso(eid uuid)
returns table (numero text, uso text, equipo_id text, principal boolean, funciones text[], puede boolean, nombre text, telefono text)
language sql stable security definer set search_path = public as $$
  select f.numero, coalesce(nullif(c.datos->>'uso', ''), h.uso, 'setting'), f.equipo_id, coalesce(c.datos->>'principal', '') <> '', f.funciones, p.si,
    case when p.si then c.datos->>'nombre' end, case when p.si then c.datos->>'numero' end
  from mkt_wa_funciones(eid) f
  left join mkt_credenciales_cifradas c on c.empresa_id = eid and c.herramienta = f.numero
  left join mkt_wa_numeros_hist h on h.empresa_id = eid and h.numero = f.numero
  cross join lateral (select f.numero in (select mkt_wa_numeros_propios(eid, auth.uid())) si) p
  where mkt_es_miembro(eid);
$$;
revoke all on function public.mkt_wa_numeros_uso(uuid) from public, anon;
grant execute on function public.mkt_wa_numeros_uso(uuid) to authenticated;

drop function if exists public.mkt_wa_oficiales(uuid);
create function public.mkt_wa_oficiales(eid uuid)
returns table (numero text, nombre text, telefono text, uso text, prueba boolean, activo boolean, funciones text[])
language sql stable security definer set search_path = public as $$
  select o.numero, c.datos->>'nombre', c.datos->>'numero', coalesce(nullif(c.datos->>'uso', ''), 'setting'), o.prueba, o.activo and o.waba_id is not null, f.funciones
  from mkt_wa_oficial o join mkt_credenciales_cifradas c on c.empresa_id = o.empresa_id and c.herramienta = o.numero
  join mkt_wa_funciones(eid) f on f.numero = o.numero
  where o.empresa_id = eid and mkt_es_miembro(eid) and o.numero in (select mkt_wa_numeros_propios(eid, auth.uid()));
$$;
revoke all on function public.mkt_wa_oficiales(uuid) from public, anon;
grant execute on function public.mkt_wa_oficiales(uuid) to authenticated;

/** Grupos en los que solo hay números sin esa función. */
create or replace function public.mkt_wa_grupos_fuera(eid uuid, p_funcion text) returns setof text
language sql stable security definer set search_path = public as $$
  select g.jid from mkt_wa_grupo_numeros g where g.empresa_id = eid and mkt_es_miembro(eid)
   group by g.jid having not bool_or(g.numero in (select mkt_wa_con_funcion(eid, p_funcion)));
$$;
revoke all on function public.mkt_wa_grupos_fuera(uuid, text) from public, anon;
grant execute on function public.mkt_wa_grupos_fuera(uuid, text) to authenticated, service_role;
/** Grupos de un apartado (Soporte). Sin security definer: manda la política de mkt_wa_grupos. */
create or replace function public.mkt_wa_grupos_de(eid uuid, p_funcion text) returns setof public.mkt_wa_grupos
language sql stable set search_path = public as $$
  select g.* from mkt_wa_grupos g where g.empresa_id = eid and g.jid not in (select mkt_wa_grupos_fuera(eid, p_funcion));
$$;
revoke all on function public.mkt_wa_grupos_de(uuid, text) from public, anon;
grant execute on function public.mkt_wa_grupos_de(uuid, text) to authenticated;

/** Bandeja de Setting de quien no es administrador: Instagram y los números de setting que puede ver. */
create or replace function public.mkt_bandeja_mia(eid uuid, q text default '', filtro text default 'todas', etiqueta text default '', pagina int default 0)
returns setof public.mkt_personas language sql stable security definer set search_path = public as $$
  with u as (
    select distinct on (m.persona_id) m.persona_id, m.at, m.nos, m.canal, coalesce(nullif(m.texto, ''), case when m.adjunto is not null then '📎 Adjunto' end) as texto
    from mkt_mensajes m
    where m.empresa_id = eid and mkt_es_miembro(eid) and m.persona_id is not null
      and (m.canal = 'IG' or (m.canal = 'WA' and m.numero in (select n.numero from mkt_wa_numeros_de(auth.uid()) n where n.empresa_id = eid)
        and m.numero in (select mkt_wa_con_funcion(eid, 'setting'))))
    order by m.persona_id, m.at desc
  ), v as (
    select p, u.at, u.nos, u.canal, u.texto, case when u.at >= p.msg_at then p.sin_leer else 0 end as sin_leer
    from u join mkt_personas p on p.id = u.persona_id and p.empresa_id = eid
  )
  select (jsonb_populate_record(v.p, jsonb_build_object('msg_at', v.at, 'msg_nos', v.nos, 'msg_texto', v.texto, 'sin_leer', v.sin_leer))).*
  from v
  where (coalesce(q, '') = '' or (v.p).nombre ilike '%' || q || '%' or (v.p).instagram ilike '%' || q || '%' or (v.p).telefono ilike '%' || q || '%')
    and (coalesce(etiqueta, '') = '' or etiqueta = any ((v.p).etiquetas))
    and case filtro when 'instagram' then (v.p).ig_id is not null when 'whatsapp' then (v.p).telefono is not null when 'sin_leer' then v.sin_leer > 0
      when 'sin_responder' then not v.nos when 'seguimiento' then (v.p).seguimiento_at is not null else true end
  order by case when filtro = 'seguimiento' then (v.p).seguimiento_at end, v.at desc
  limit 50 offset greatest(pagina, 0) * 50;
$$;

-- ═════ 4. Configuración › Números de WhatsApp (solo administradores) ═════
create or replace function public.mkt_wa_numeros_panel(eid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede ver los números de la empresa'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'numero', c.herramienta, 'nombre', c.datos->>'nombre', 'telefono', c.datos->>'numero', 'modo', c.datos->>'modo',
      'uso', coalesce(nullif(c.datos->>'uso', ''), 'setting'), 'principal', coalesce(c.datos->>'principal', '') <> '', 'equipo_id', nullif(c.datos->>'equipo_id', ''),
      'funciones', f.funciones, 'configurado', k.funciones is not null, 'puestos', coalesce(k.puestos, '{}'), 'personas', coalesce(k.personas, '{}'),
      'prueba', (select o.prueba from mkt_wa_oficial o where o.empresa_id = eid and o.numero = c.herramienta),
      'conectado', coalesce((select x.estado = 'ok' from mkt_conexiones x where x.empresa_id = eid and x.herramienta = c.herramienta), false),
      'nota', (select n.nota from mkt_wa_numero_notas n where n.empresa_id = eid and n.numero = c.herramienta),
      'calendarios', (select coalesce(jsonb_agg(a.nombre order by a.nombre), '[]') from mkt_agendas a where a.empresa_id = eid and strpos(to_jsonb(a)::text, '"' || c.herramienta || '"') > 0),
      'formularios', (select coalesce(jsonb_agg(x.nombre order by x.nombre), '[]') from mkt_frm_formularios x where x.empresa_id = eid and strpos(to_jsonb(x)::text, '"' || c.herramienta || '"') > 0),
      'comunidades', (select coalesce(jsonb_agg(x.nombre order by x.nombre), '[]') from mkt_com_campanas x where x.empresa_id = eid and strpos(to_jsonb(x)::text, '"' || c.herramienta || '"') > 0)
    ) order by coalesce(c.datos->>'principal', '') <> '' desc, c.datos->>'nombre')
    from mkt_credenciales_cifradas c join mkt_wa_funciones(eid) f on f.numero = c.herramienta
    left join mkt_wa_numero_cfg k on k.empresa_id = eid and k.numero = c.herramienta
    where c.empresa_id = eid and c.herramienta like 'wa\_%'), '[]'::jsonb);
end $$;

/** Guarda un número: de quién es, sus funciones y quién tiene acceso. p_funciones null = las de su puesto (solo si es personal). */
create or replace function public.mkt_wa_numero_guardar(eid uuid, p_numero text, p_equipo uuid, p_funciones text[], p_puestos text[], p_personas uuid[], p_nota text) returns void
language plpgsql security definer set search_path = public as $$
declare d jsonb; fs text[] := case when cardinality(p_funciones) > 0 then p_funciones end; u text;
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede cambiar los números'; end if;
  select datos into d from mkt_credenciales_cifradas where empresa_id = eid and herramienta = p_numero and herramienta like 'wa\_%' for update;
  if not found then raise exception 'Ese número ya no existe'; end if;
  if fs is null and p_equipo is null then raise exception 'Elige al menos una función'; end if;
  if not coalesce(fs, '{}') <@ array['setting', 'contratacion', 'closer', 'soporte', 'comunidades'] then raise exception 'Función no válida'; end if;
  if d->>'modo' = 'api' and 'soporte' = any(fs) then raise exception 'La API oficial no tiene grupos: no sirve para Soporte'; end if;
  if p_equipo is not null then
    if not exists (select 1 from mkt_equipo where id = p_equipo and empresa_id = eid) then raise exception 'Esa persona no está en el equipo'; end if;
    if coalesce(d->>'principal', '') <> '' then raise exception 'El número principal es de la empresa: elige antes otro como principal'; end if;
    if d->>'modo' = 'api' then raise exception 'Un número por la API oficial es siempre de la empresa'; end if;
    if exists (select 1 from mkt_credenciales_cifradas where empresa_id = eid and herramienta like 'wa\_%' and herramienta <> p_numero and datos->>'equipo_id' = p_equipo::text) then
      raise exception 'Esa persona ya tiene un número conectado'; end if;
  end if;
  -- datos.uso: resumen para lo que aún lo mira. En uno personal lo pone su puesto (mkt_wa_uso_auto).
  u := case when fs && array['setting', 'contratacion', 'comunidades'] then 'setting' when 'closer' = any(fs) then 'closer' when 'soporte' = any(fs) then 'soporte' else coalesce(nullif(d->>'uso', ''), 'setting') end;
  update mkt_credenciales set datos = d || jsonb_build_object('uso', u, 'equipo_id', coalesce(p_equipo::text, '')), updated_at = now() where empresa_id = eid and herramienta = p_numero;
  update mkt_conexiones set cfg = coalesce(cfg, '{}') || jsonb_build_object('equipo_id', p_equipo) where empresa_id = eid and herramienta = p_numero;
  insert into mkt_wa_numero_cfg (empresa_id, numero, funciones, puestos, personas) values (eid, p_numero, fs,
    case when p_equipo is null then coalesce(p_puestos, '{}') else '{}' end,
    case when p_equipo is null then coalesce((select array_agg(e.id) from mkt_equipo e where e.empresa_id = eid and e.id = any(p_personas)), '{}') else '{}' end)
  on conflict (empresa_id, numero) do update set funciones = excluded.funciones, puestos = excluded.puestos, personas = excluded.personas, updated_at = now();
  if coalesce(trim(p_nota), '') = '' then delete from mkt_wa_numero_notas where empresa_id = eid and numero = p_numero;
  else insert into mkt_wa_numero_notas values (eid, p_numero, left(trim(p_nota), 200)) on conflict (empresa_id, numero) do update set nota = excluded.nota; end if;
end $$;
revoke all on function public.mkt_wa_numero_guardar(uuid, text, uuid, text[], text[], uuid[], text) from public, anon;
grant execute on function public.mkt_wa_numero_guardar(uuid, text, uuid, text[], text[], uuid[], text) to authenticated;
drop function if exists public.mkt_wa_numero_uso(uuid, text, text, uuid, text);

-- ═════ 5. El 679 (31-dic, Carlos): setting, contratación, comunidades y grupos del servicio; administradores y todos los setters ═════
insert into public.mkt_wa_numero_cfg (empresa_id, numero, funciones, puestos)
select empresa_id, herramienta, array['setting', 'contratacion', 'soporte', 'comunidades'], array['setter']
  from public.mkt_credenciales_cifradas where herramienta like 'wa\_%' and regexp_replace(coalesce(datos->>'numero', ''), '\D', '', 'g') = '34679424382' and coalesce(datos->>'equipo_id', '') = ''
on conflict do nothing;
