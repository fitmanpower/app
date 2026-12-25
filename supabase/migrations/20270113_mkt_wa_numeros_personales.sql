-- Números de WhatsApp: de empresa o personales (Configuración › Números de WhatsApp).
-- · De empresa: sin equipo_id. Solo los administradores ven sus chats y escriben desde ellos.
-- · Personal: con equipo_id. Lo conecta cada persona; su uso (setting, closer o soporte) sale de su puesto (mkt_wa_uso_auto).
-- Quien no es administrador solo escribe desde su número y solo lee: los chats de su número y los de la gente a su cargo, los grupos en
-- los que está uno de esos números y, si la persona tiene una llamada de venta con él, todo lo que se habló antes con ella.
-- No cambia ningún mensaje ni ningún número guardado.

-- ═════ 1. En qué grupos está cada número ═════
-- Un mensaje de grupo se guarda una sola vez aunque lo reciban varios números: aquí se apuntan todos.
create table if not exists public.mkt_wa_grupo_numeros (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  jid text not null,
  numero text not null,
  primary key (empresa_id, jid, numero)
);
alter table public.mkt_wa_grupo_numeros enable row level security;
revoke all on public.mkt_wa_grupo_numeros from anon, authenticated;
grant all on public.mkt_wa_grupo_numeros to service_role;
create index if not exists mkt_wa_grupo_numeros_numero on public.mkt_wa_grupo_numeros (empresa_id, numero);
insert into public.mkt_wa_grupo_numeros (empresa_id, jid, numero)
  select distinct empresa_id, contacto, numero from public.mkt_mensajes where canal = 'WA' and contacto like '%@g.us' and numero is not null
on conflict do nothing;

/** Antes de insertar (y no después) para que también cuente el segundo número que recibe el mismo mensaje, que no llega a guardarse. */
create or replace function public.mkt_wa_grupo_numero() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from mkt_wa_grupo_numeros g where g.empresa_id = new.empresa_id and g.jid = new.contacto and g.numero = new.numero) then
    insert into mkt_wa_grupo_numeros values (new.empresa_id, new.contacto, new.numero) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.mkt_wa_grupo_numero() from public, anon, authenticated;
drop trigger if exists mkt_wa_grupo_numero on public.mkt_mensajes;
create trigger mkt_wa_grupo_numero before insert on public.mkt_mensajes for each row
  when (new.canal = 'WA' and new.numero is not null and new.contacto like '%@g.us') execute function public.mkt_wa_grupo_numero();

-- ═════ 2. Qué puede ver y usar cada usuario ═════
-- Las que llevan p_uid son internas (el servidor las llama con el usuario ya comprobado); las mkt_mis_* son para las políticas.
/** Sus fichas del equipo y las de la gente a su cargo. */
create or replace function public.mkt_wa_equipo_de(p_uid uuid) returns table (empresa_id uuid, equipo_id uuid)
language sql stable security definer set search_path = public as $$
  with recursive c as (
    select e.empresa_id, e.id from mkt_equipo e join mkt_miembros m on m.empresa_id = e.empresa_id and m.user_id = e.user_id where e.user_id = p_uid
    union
    select e.empresa_id, e.id from mkt_equipo e join c on e.responsable_id = c.id and e.empresa_id = c.empresa_id
  ) select * from c;
$$;
/** Números personales cuyos chats puede leer (también los que ya no están conectados). */
create or replace function public.mkt_wa_numeros_de(p_uid uuid) returns table (empresa_id uuid, numero text)
language sql stable security definer set search_path = public as $$
  select c.empresa_id, c.herramienta from mkt_credenciales_cifradas c join mkt_wa_equipo_de(p_uid) q on q.empresa_id = c.empresa_id and c.datos->>'equipo_id' = q.equipo_id::text
   where c.herramienta like 'wa\_%'
  union
  select h.empresa_id, h.numero from mkt_wa_numeros_hist h join mkt_wa_equipo_de(p_uid) q on q.empresa_id = h.empresa_id and h.equipo_id = q.equipo_id::text
   where not exists (select 1 from mkt_credenciales_cifradas c where c.empresa_id = h.empresa_id and c.herramienta = h.numero);
$$;
/** Números conectados desde los que puede escribir: solo los suyos. */
create or replace function public.mkt_wa_numeros_propios(eid uuid, p_uid uuid) returns setof text
language sql stable security definer set search_path = public as $$
  select c.herramienta from mkt_credenciales_cifradas c join mkt_equipo e on e.empresa_id = c.empresa_id and e.id::text = c.datos->>'equipo_id'
   where c.empresa_id = eid and c.herramienta like 'wa\_%' and e.user_id = p_uid;
$$;
/** Personas con las que él (o su gente) tiene una llamada de venta: el closer ve lo que se habló antes. */
create or replace function public.mkt_wa_personas_de(p_uid uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.persona_id from mkt_citas c join mkt_wa_equipo_de(p_uid) q on q.empresa_id = c.empresa_id and q.equipo_id = c.equipo_id left join mkt_agendas a on a.id = c.agenda_id
   where c.persona_id is not null and coalesce(a.tipo, 'leads') = 'leads';
$$;
create or replace function public.mkt_wa_es_admin(eid uuid, p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mkt_miembros where empresa_id = eid and user_id = p_uid and rol = 'admin');
$$;
/** Personas con algún WhatsApp que él no puede ver: tampoco ve sus resúmenes de IA, que salen de toda la conversación. */
create or replace function public.mkt_wa_personas_ajenas(p_uid uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct m.persona_id from mkt_mensajes m
   where m.empresa_id in (select x.empresa_id from mkt_miembros x where x.user_id = p_uid and x.rol <> 'admin') and m.canal = 'WA' and m.persona_id is not null
     and (m.empresa_id, m.numero) not in (select n.empresa_id, n.numero from mkt_wa_numeros_de(p_uid) n)
     and m.persona_id not in (select mkt_wa_personas_de(p_uid));
$$;
create or replace function public.mkt_wa_ve_grupo(eid uuid, p_uid uuid, p_jid text) returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_wa_es_admin(eid, p_uid) or exists (
    select 1 from mkt_wa_grupo_numeros g join mkt_wa_numeros_de(p_uid) n on n.empresa_id = g.empresa_id and n.numero = g.numero where g.empresa_id = eid and g.jid = p_jid);
$$;
/** ¿Puede ver este mensaje? La misma regla que la política de mkt_mensajes, para las funciones del servidor. */
create or replace function public.mkt_wa_ve_mensaje(eid uuid, p_uid uuid, p_mid text) returns boolean
language sql stable security definer set search_path = public as $$
  select mkt_wa_es_admin(eid, p_uid) or exists (
    select 1 from mkt_mensajes m where m.empresa_id = eid and m.mid = p_mid
      and exists (select 1 from mkt_miembros x where x.empresa_id = eid and x.user_id = p_uid)
      and ((m.canal <> 'WA' and m.contacto not like '%@g.us' and (m.origen <> 'ia' or m.persona_id not in (select mkt_wa_personas_ajenas(p_uid))))
        or (m.canal = 'WA' and (m.empresa_id, m.numero) in (select n.empresa_id, n.numero from mkt_wa_numeros_de(p_uid) n))
        or (m.contacto like '%@g.us' and mkt_wa_ve_grupo(eid, p_uid, m.contacto))
        or m.persona_id in (select mkt_wa_personas_de(p_uid))));
$$;
/** Desde qué número se escribe en un grupo, entre los que están dentro. Un administrador, por uno de la empresa si lo hay (el último
 *  usado); los demás, solo por el suyo. */
create or replace function public.mkt_wa_grupo_desde(eid uuid, p_uid uuid, p_jid text) returns text
language sql stable security definer set search_path = public as $$
  select g.numero from mkt_wa_grupo_numeros g join mkt_credenciales_cifradas c on c.empresa_id = g.empresa_id and c.herramienta = g.numero
   where g.empresa_id = eid and g.jid = p_jid and (mkt_wa_es_admin(eid, p_uid) or g.numero in (select mkt_wa_numeros_propios(eid, p_uid)))
   order by coalesce(c.datos->>'equipo_id', '') = '' desc,
     (select max(m.at) from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_jid and m.numero = g.numero) desc nulls last, g.numero
   limit 1;
$$;
do $$ declare f text; begin
  foreach f in array array['mkt_wa_equipo_de(uuid)', 'mkt_wa_numeros_de(uuid)', 'mkt_wa_numeros_propios(uuid,uuid)', 'mkt_wa_personas_de(uuid)', 'mkt_wa_personas_ajenas(uuid)', 'mkt_wa_es_admin(uuid,uuid)',
    'mkt_wa_ve_mensaje(uuid,uuid,text)', 'mkt_wa_ve_grupo(uuid,uuid,text)', 'mkt_wa_grupo_desde(uuid,uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

create or replace function public.mkt_mis_empresas_admin() returns setof uuid language sql stable security definer set search_path = public as $$
  select empresa_id from mkt_miembros where user_id = auth.uid() and rol = 'admin';
$$;
create or replace function public.mkt_mis_numeros_wa() returns table (empresa_id uuid, numero text) language sql stable security definer set search_path = public as $$
  select * from mkt_wa_numeros_de(auth.uid());
$$;
create or replace function public.mkt_mis_grupos_wa() returns table (empresa_id uuid, jid text) language sql stable security definer set search_path = public as $$
  select distinct g.empresa_id, g.jid from mkt_wa_grupo_numeros g join mkt_wa_numeros_de(auth.uid()) n on n.empresa_id = g.empresa_id and n.numero = g.numero;
$$;
create or replace function public.mkt_mis_personas_wa() returns setof uuid language sql stable security definer set search_path = public as $$
  select mkt_wa_personas_de(auth.uid());
$$;
create or replace function public.mkt_mis_personas_ajenas_wa() returns setof uuid language sql stable security definer set search_path = public as $$
  select mkt_wa_personas_ajenas(auth.uid());
$$;
revoke all on function public.mkt_mis_empresas_admin(), public.mkt_mis_numeros_wa(), public.mkt_mis_grupos_wa(), public.mkt_mis_personas_wa(), public.mkt_mis_personas_ajenas_wa() from public, anon;
grant execute on function public.mkt_mis_empresas_admin(), public.mkt_mis_numeros_wa(), public.mkt_mis_grupos_wa(), public.mkt_mis_personas_wa(), public.mkt_mis_personas_ajenas_wa() to authenticated, service_role;

/** Con qué usuario está enlazada una ficha del equipo y a cargo de quién está decide qué chats se ven: solo lo cambia un administrador
 *  (o una función del servidor, como la que enlaza a cada persona al entrar). */
create or replace function public.mkt_equipo_proteger() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and not mkt_es_admin(new.empresa_id)
     and (new.user_id is distinct from (case when tg_op = 'UPDATE' then old.user_id end) or new.responsable_id is distinct from (case when tg_op = 'UPDATE' then old.responsable_id end)) then
    raise exception 'Solo un administrador puede cambiar el usuario o el responsable de una persona del equipo';
  end if;
  return new;
end $$;
drop trigger if exists mkt_equipo_proteger on public.mkt_equipo;
create trigger mkt_equipo_proteger before insert or update on public.mkt_equipo for each row execute function public.mkt_equipo_proteger();

-- ═════ 3. Lectura de mensajes y grupos ═════
-- Subconsultas sin depender de la fila: Postgres las calcula una vez por consulta (como en 20261215_mkt_rls_rapida).
drop policy if exists leer on public.mkt_mensajes;
create policy leer on public.mkt_mensajes for select to authenticated using (
  empresa_id in (select public.mkt_mis_empresas()) and (
    empresa_id in (select public.mkt_mis_empresas_admin())
    or (canal <> 'WA' and contacto not like '%@g.us' and (origen <> 'ia' or persona_id not in (select public.mkt_mis_personas_ajenas_wa())))
    or (canal = 'WA' and (empresa_id, numero) in (select n.empresa_id, n.numero from public.mkt_mis_numeros_wa() n))
    or (contacto like '%@g.us' and (empresa_id, contacto) in (select g.empresa_id, g.jid from public.mkt_mis_grupos_wa() g))
    or persona_id in (select public.mkt_mis_personas_wa())
  ));
drop policy if exists leer on public.mkt_wa_grupos;
create policy leer on public.mkt_wa_grupos for select to authenticated using (
  empresa_id in (select public.mkt_mis_empresas_admin())
  or (empresa_id in (select public.mkt_mis_empresas()) and (empresa_id, jid) in (select g.empresa_id, g.jid from public.mkt_mis_grupos_wa() g)));

/** Bandeja de Setting de quien no es administrador: Instagram y su número. El último mensaje que sale es el último que puede ver
 *  (el de mkt_personas puede ser de un número de empresa). */
create or replace function public.mkt_bandeja_mia(eid uuid, q text default '', filtro text default 'todas', etiqueta text default '', pagina int default 0)
returns setof public.mkt_personas language sql stable security definer set search_path = public as $$
  with u as (
    select distinct on (m.persona_id) m.persona_id, m.at, m.nos, m.canal, coalesce(nullif(m.texto, ''), case when m.adjunto is not null then '📎 Adjunto' end) as texto
    from mkt_mensajes m
    where m.empresa_id = eid and mkt_es_miembro(eid) and m.persona_id is not null
      and (m.canal = 'IG' or (m.canal = 'WA' and m.numero in (select n.numero from mkt_wa_numeros_de(auth.uid()) n where n.empresa_id = eid)))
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
revoke all on function public.mkt_bandeja_mia(uuid, text, text, text, int) from public, anon;
grant execute on function public.mkt_bandeja_mia(uuid, text, text, text, int) to authenticated;

-- ═════ 4. Desde qué número se escribe ═════
/** Como hasta ahora (20270111), pero quien no es administrador solo puede escribir desde su propio número. */
create or replace function public.mkt_wa_desde(eid uuid, p_contacto text, p_uso text, p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u text := case when p_uso = 'closer' then 'closer' else 'setting' end; mios text[]; v text; d jsonb; fijo boolean := false; nom text; jefe boolean := mkt_wa_es_admin(eid, p_uid);
begin
  if u = 'closer' or not jefe then
    select array_agg(c.herramienta) into mios from mkt_credenciales_cifradas c
     where c.empresa_id = eid and coalesce(nullif(c.datos->>'uso', ''), 'setting') = u and c.herramienta in (select mkt_wa_numeros_propios(eid, p_uid));
    if mios is null and not jefe then
      return jsonb_build_object('error', 'Para escribir por WhatsApp conecta tu número en «Mi agenda». Los números de la empresa solo los usan los administradores');
    end if;
  end if;
  select m.numero into v from mkt_mensajes m
   where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and not m.nos and m.numero is not null
     and (mios is null or m.numero = any(mios))
     and coalesce((select coalesce(nullif(c.datos->>'uso', ''), 'setting') from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta = m.numero),
                  (select h.uso from mkt_wa_numeros_hist h where h.empresa_id = eid and h.numero = m.numero), 'setting') = u
   order by m.at desc limit 1;
  fijo := v is not null;
  if v is null then
    with cand as (
      select c.herramienta h, c.datos dd from mkt_credenciales_cifradas c
       where c.empresa_id = eid and c.herramienta like 'wa\_%' and coalesce(nullif(c.datos->>'uso', ''), 'setting') = u and (mios is null or c.herramienta = any(mios))
         and (c.datos->>'modo' = 'api' or (c.datos->>'modo' = 'evo' and coalesce(c.datos->>'instancia', '') <> ''))
    ), ult as (
      select m.numero from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and m.numero is not null order by m.at desc limit 1
    )
    select h into v from cand where dd->>'modo' = 'evo' or h = (select numero from ult)
     order by h = (select numero from ult) desc nulls last, coalesce(dd->>'principal', '') <> '' desc, coalesce(dd->>'equipo_id', '') = '' desc, h limit 1;
    if v is null then
      return jsonb_build_object('error', case when u = 'closer' then 'No hay ningún número de closer conectado (Conexiones › WhatsApp, uso «Closer»)' else 'No hay ningún número de setting conectado (Conexiones › WhatsApp)' end);
    end if;
  end if;
  select c.datos into d from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta = v;
  nom := coalesce(nullif(d->>'nombre', ''), (select h.nombre from mkt_wa_numeros_hist h where h.empresa_id = eid and h.numero = v), 'otro número');
  if d is null or not (d->>'modo' = 'api' or (d->>'modo' = 'evo' and coalesce(d->>'instancia', '') <> '')) then
    return jsonb_build_object('numero', v, 'nombre', nom, 'telefono', d->>'numero', 'fijo', fijo,
      'error', format('Esta persona escribió al número «%s», que ya no está conectado. No se envía desde otro: vuelve a conectarlo en Conexiones › WhatsApp', nom));
  end if;
  return jsonb_build_object('numero', v, 'nombre', nom, 'telefono', d->>'numero', 'modo', d->>'modo', 'fijo', fijo);
end $$;
revoke all on function public.mkt_wa_desde(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.mkt_wa_desde(uuid, text, text, uuid) to service_role;

/** Números oficiales que puede usar quien pregunta: los administradores, todos; los demás, solo uno suyo. */
create or replace function public.mkt_wa_oficiales(eid uuid)
returns table (numero text, nombre text, telefono text, uso text, prueba boolean, activo boolean)
language sql stable security definer set search_path = public as $$
  select o.numero, c.datos->>'nombre', c.datos->>'numero', coalesce(nullif(c.datos->>'uso', ''), 'setting'), o.prueba, o.activo and o.waba_id is not null
  from mkt_wa_oficial o join mkt_credenciales_cifradas c on c.empresa_id = o.empresa_id and c.herramienta = o.numero
  where o.empresa_id = eid and mkt_es_miembro(eid) and (mkt_es_admin(eid) or o.numero in (select mkt_wa_numeros_propios(eid, auth.uid())));
$$;

-- ═════ 5. Configuración › Números de WhatsApp (solo administradores) ═════
/** Nota libre de cada número: para qué se usa («Webinars con Funnelchat»). */
create table if not exists public.mkt_wa_numero_notas (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  numero text not null,
  nota text not null,
  primary key (empresa_id, numero)
);
alter table public.mkt_wa_numero_notas enable row level security;
revoke all on public.mkt_wa_numero_notas from anon, authenticated;
grant all on public.mkt_wa_numero_notas to service_role;

/** Cada número con su uso y dónde está elegido a mano (calendarios, formularios y comunidades). */
create or replace function public.mkt_wa_numeros_panel(eid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede ver los números de la empresa'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'numero', c.herramienta, 'nombre', c.datos->>'nombre', 'telefono', c.datos->>'numero', 'modo', c.datos->>'modo',
      'uso', coalesce(nullif(c.datos->>'uso', ''), 'setting'), 'principal', coalesce(c.datos->>'principal', '') <> '', 'equipo_id', nullif(c.datos->>'equipo_id', ''),
      'prueba', (select o.prueba from mkt_wa_oficial o where o.empresa_id = eid and o.numero = c.herramienta),
      'conectado', coalesce((select x.estado = 'ok' from mkt_conexiones x where x.empresa_id = eid and x.herramienta = c.herramienta), false),
      'nota', (select n.nota from mkt_wa_numero_notas n where n.empresa_id = eid and n.numero = c.herramienta),
      'calendarios', (select coalesce(jsonb_agg(a.nombre order by a.nombre), '[]') from mkt_agendas a where a.empresa_id = eid and strpos(to_jsonb(a)::text, '"' || c.herramienta || '"') > 0),
      'formularios', (select coalesce(jsonb_agg(f.nombre order by f.nombre), '[]') from mkt_frm_formularios f where f.empresa_id = eid and strpos(to_jsonb(f)::text, '"' || c.herramienta || '"') > 0),
      'comunidades', (select coalesce(jsonb_agg(k.nombre order by k.nombre), '[]') from mkt_com_campanas k where k.empresa_id = eid and strpos(to_jsonb(k)::text, '"' || c.herramienta || '"') > 0)
    ) order by coalesce(c.datos->>'principal', '') <> '' desc, c.datos->>'nombre')
    from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta like 'wa\_%'), '[]'::jsonb);
end $$;
/** Cambia de quién es un número, para qué se usa y su nota. El de una persona toma el uso de su puesto (mkt_wa_uso_auto). */
create or replace function public.mkt_wa_numero_uso(eid uuid, p_numero text, p_uso text, p_equipo uuid, p_nota text) returns void
language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede cambiar los números'; end if;
  if p_uso not in ('setting', 'closer', 'soporte') then raise exception 'Uso no válido'; end if;
  select datos into d from mkt_credenciales_cifradas where empresa_id = eid and herramienta = p_numero and herramienta like 'wa\_%' for update;
  if not found then raise exception 'Ese número ya no existe'; end if;
  if p_equipo is not null then
    if not exists (select 1 from mkt_equipo where id = p_equipo and empresa_id = eid) then raise exception 'Esa persona no está en el equipo'; end if;
    if coalesce(d->>'principal', '') <> '' then raise exception 'El número principal es de la empresa: elige antes otro como principal'; end if;
    if d->>'modo' = 'api' then raise exception 'Un número por la API oficial es siempre de la empresa'; end if;
    if exists (select 1 from mkt_credenciales_cifradas where empresa_id = eid and herramienta like 'wa\_%' and herramienta <> p_numero and datos->>'equipo_id' = p_equipo::text) then
      raise exception 'Esa persona ya tiene un número conectado'; end if;
  elsif p_uso = 'soporte' and d->>'modo' = 'api' then raise exception 'La API oficial no tiene grupos: no sirve para Soporte';
  end if;
  update mkt_credenciales set datos = d || jsonb_build_object('uso', p_uso, 'equipo_id', coalesce(p_equipo::text, '')), updated_at = now() where empresa_id = eid and herramienta = p_numero;
  update mkt_conexiones set cfg = coalesce(cfg, '{}') || jsonb_build_object('equipo_id', p_equipo) where empresa_id = eid and herramienta = p_numero;
  if coalesce(trim(p_nota), '') = '' then delete from mkt_wa_numero_notas where empresa_id = eid and numero = p_numero;
  else insert into mkt_wa_numero_notas values (eid, p_numero, left(trim(p_nota), 200)) on conflict (empresa_id, numero) do update set nota = excluded.nota; end if;
end $$;
revoke all on function public.mkt_wa_numeros_panel(uuid), public.mkt_wa_numero_uso(uuid, text, text, uuid, text) from public, anon;
grant execute on function public.mkt_wa_numeros_panel(uuid), public.mkt_wa_numero_uso(uuid, text, text, uuid, text) to authenticated;
