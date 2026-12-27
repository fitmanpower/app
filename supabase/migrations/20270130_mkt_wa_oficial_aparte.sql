-- El número de la API oficial de Meta va aparte de los demás.
-- Hasta ahora, si lo último que escribió una persona fue a ese número, su chat quedaba atado a él y, en modo prueba, no se le podía
-- escribir desde ningún otro. Ahora los números por QR se eligen como si el oficial no existiera, y por el oficial solo sale lo que se
-- envía eligiéndolo en el chat. Sus reglas (modo prueba, 24 h, plantillas) no cambian: están en mkt_wa_oficial_autorizar.
-- No cambia ningún mensaje ni ningún número guardado.

/** ¿Es un mensaje de un número por la API oficial? Por el número o, si ya se quitó de la app, por la forma de su id. */
create or replace function public.mkt_wa_es_oficial(eid uuid, p_numero text, p_mid text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_mid like 'wa:wamid.%' or p_mid like 'wa:envio:%' or exists (select 1 from mkt_wa_oficial o where o.empresa_id = eid and o.numero = p_numero);
$$;
revoke all on function public.mkt_wa_es_oficial(uuid, text, text) from public, anon, authenticated;
grant execute on function public.mkt_wa_es_oficial(uuid, text, text) to service_role;

/** Número por QR desde el que se escribe a una persona: aquel al que escribió. Quien no es administrador, solo desde el suyo. */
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
   where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and not m.nos and m.numero is not null and not mkt_wa_es_oficial(eid, m.numero, m.mid)
     and (mios is null or m.numero = any(mios))
     and coalesce((select coalesce(nullif(c.datos->>'uso', ''), 'setting') from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta = m.numero),
                  (select h.uso from mkt_wa_numeros_hist h where h.empresa_id = eid and h.numero = m.numero), 'setting') = u
   order by m.at desc limit 1;
  fijo := v is not null;
  if v is null then
    with cand as (
      select c.herramienta h, c.datos dd from mkt_credenciales_cifradas c
       where c.empresa_id = eid and c.herramienta like 'wa\_%' and coalesce(nullif(c.datos->>'uso', ''), 'setting') = u and (mios is null or c.herramienta = any(mios))
         and c.datos->>'modo' = 'evo' and coalesce(c.datos->>'instancia', '') <> ''
    ), ult as (
      select m.numero from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and m.numero is not null and not mkt_wa_es_oficial(eid, m.numero, m.mid) order by m.at desc limit 1
    )
    select h into v from cand
     order by h = (select numero from ult) desc nulls last, coalesce(dd->>'principal', '') <> '' desc, coalesce(dd->>'equipo_id', '') = '' desc, h limit 1;
    if v is null then
      return jsonb_build_object('error', case when u = 'closer' then 'No hay ningún número de closer conectado (Conexiones › WhatsApp, uso «Closer»)' else 'No hay ningún número de setting conectado (Conexiones › WhatsApp)' end);
    end if;
  end if;
  select c.datos into d from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta = v;
  nom := coalesce(nullif(d->>'nombre', ''), (select h.nombre from mkt_wa_numeros_hist h where h.empresa_id = eid and h.numero = v), 'otro número');
  if d is null or d->>'modo' <> 'evo' or coalesce(d->>'instancia', '') = '' then
    return jsonb_build_object('numero', v, 'nombre', nom, 'telefono', d->>'numero', 'fijo', fijo,
      'error', format('Esta persona escribió al número «%s», que ya no está conectado. No se envía desde otro: vuelve a conectarlo en Conexiones › WhatsApp', nom));
  end if;
  return jsonb_build_object('numero', v, 'nombre', nom, 'telefono', d->>'numero', 'modo', d->>'modo', 'fijo', fijo);
end $$;
revoke all on function public.mkt_wa_desde(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.mkt_wa_desde(uuid, text, text, uuid) to service_role;

/** Números oficiales que este usuario puede elegir en un apartado: un administrador, todos; los demás, solo uno suyo. */
create or replace function public.mkt_wa_oficiales_de(eid uuid, p_uid uuid, p_uso text) returns setof text
language sql stable security definer set search_path = public as $$
  select o.numero from mkt_wa_oficial o join mkt_credenciales_cifradas c on c.empresa_id = o.empresa_id and c.herramienta = o.numero
   where o.empresa_id = eid and coalesce(nullif(c.datos->>'uso', ''), 'setting') = case when p_uso = 'closer' then 'closer' else 'setting' end
     and (mkt_wa_es_admin(eid, p_uid) or o.numero in (select mkt_wa_numeros_propios(eid, p_uid)));
$$;
revoke all on function public.mkt_wa_oficiales_de(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.mkt_wa_oficiales_de(uuid, uuid, text) to service_role;

/** Para la pantalla: el número por QR y, en «oficiales», los de la API por los que ya se ha hablado con esta persona, con lo que hace
 *  falta para saber si se puede escribir (24 h, modo prueba). «ultimo» = lo último que escribió la persona fue a ese número. */
create or replace function public.mkt_wa_salida(eid uuid, pid uuid, p_uso text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c text;
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin acceso'; end if;
  c := mkt_wa_contacto(eid, pid);
  if length(coalesce(c, '')) < 8 then return jsonb_build_object('error', 'Esta persona no tiene teléfono'); end if;
  return mkt_wa_desde(eid, c, p_uso, auth.uid()) || jsonb_build_object('oficiales', coalesce((
    select jsonb_agg(jsonb_build_object('numero', o.numero, 'nombre', k.datos->>'nombre', 'telefono', k.datos->>'numero', 'modo', 'api',
        'prueba', o.prueba, 'activo', o.activo, 'con_cuenta', o.waba_id is not null,
        'autorizado', exists (select 1 from jsonb_array_elements(o.autorizados) a where a->>'tel' = c), 'ultimo_suyo', h.suyo,
        'ultimo', coalesce(o.numero = (select m.numero from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = c and not m.nos order by m.at desc limit 1), false))
      order by h.at desc)
    from mkt_wa_oficial o join mkt_credenciales_cifradas k on k.empresa_id = o.empresa_id and k.herramienta = o.numero
    cross join lateral (select max(m.at) at, max(m.at) filter (where not m.nos) suyo from mkt_mensajes m
      where m.empresa_id = eid and m.canal = 'WA' and m.contacto = c and m.numero = o.numero) h
    where o.empresa_id = eid and h.at is not null and o.numero in (select mkt_wa_oficiales_de(eid, auth.uid(), p_uso))), '[]'::jsonb));
end $$;
