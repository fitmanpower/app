-- Unir fichas duplicadas del CRM (p. ej. la del email del webinar y la del teléfono de WhatsApp).
--  · mkt_unir_personas_int(quedar, quitar): pasa todo (mensajes, leads, llamadas, citas, grabaciones, enlaces) a la que se queda,
--    rellena los huecos con los datos de la otra, junta etiquetas y notas, y borra la otra. Interna (sin permisos de la app).
--  · mkt_unir_personas(eid, quedar, quitar): la misma, para el equipo (admin/editor) desde la app.
--  · mkt_crm_persona: si llega un contacto con email y teléfono (o Instagram) que están en DOS fichas distintas y no se
--    contradicen (la del email no tiene otro teléfono y la del teléfono no tiene otro email), las une sola.
--  · mkt_duplicados(eid): posibles duplicados para revisarlos a mano (mismo teléfono/email/Instagram, o mismo nombre completo
--    con una ficha solo de email y otra solo de teléfono).

create or replace function public.mkt_unir_personas_int(quedar uuid, quitar uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare q mkt_personas; x mkt_personas;
begin
  if quedar = quitar then return quedar; end if;
  select * into q from mkt_personas where id = quedar for update;
  select * into x from mkt_personas where id = quitar for update;
  if q.id is null or x.id is null or q.empresa_id <> x.empresa_id then raise exception 'Fichas no válidas'; end if;
  update mkt_mensajes set persona_id = quedar, contacto = case when canal = 'NOTA' and contacto = quitar::text then quedar::text else contacto end where persona_id = quitar;
  update mkt_leads set persona_id = quedar where persona_id = quitar;
  update mkt_citas set persona_id = quedar where persona_id = quitar;
  update mkt_crm_llamadas set persona_id = quedar where persona_id = quitar;
  update mkt_grabaciones set persona_id = quedar where persona_id = quitar;
  if to_regclass('public.mkt_enlaces_lead') is not null then
    execute 'update public.mkt_enlaces_lead set persona_id = $1 where persona_id = $2' using quedar, quitar;
  end if;
  delete from mkt_personas where id = quitar;
  update mkt_personas set
    nombre = case when q.nombre is null or q.nombre = q.instagram then coalesce(x.nombre, q.nombre) else q.nombre end,
    email = coalesce(q.email, x.email), telefono = coalesce(q.telefono, x.telefono), tel9 = coalesce(q.tel9, x.tel9),
    instagram = coalesce(q.instagram, x.instagram), ig_id = coalesce(q.ig_id, x.ig_id),
    primer_at = least(q.primer_at, x.primer_at), ultimo_at = greatest(q.ultimo_at, x.ultimo_at),
    canal = coalesce(q.canal, x.canal), fuente = coalesce(q.fuente, x.fuente), palabra = coalesce(q.palabra, x.palabra),
    reel_id = coalesce(q.reel_id, x.reel_id), anuncio = coalesce(q.anuncio, x.anuncio), angulo = coalesce(q.angulo, x.angulo),
    campana = coalesce(q.campana, x.campana), setter = coalesce(q.setter, x.setter), closer = coalesce(q.closer, x.closer),
    coach = coalesce(q.coach, x.coach), cliente_id = coalesce(q.cliente_id, x.cliente_id),
    captacion = coalesce(q.captacion, x.captacion), subsistema = coalesce(q.subsistema, x.subsistema),
    fuente_manual = coalesce(q.fuente_manual, x.fuente_manual), foto = coalesce(q.foto, x.foto),
    seguimiento_at = coalesce(q.seguimiento_at, x.seguimiento_at), seguimiento_nota = coalesce(q.seguimiento_nota, x.seguimiento_nota),
    notas = nullif(concat_ws(E'\n\n', q.notas, x.notas), ''),
    etiquetas = (select coalesce(array_agg(distinct e), '{}') from unnest(coalesce(q.etiquetas, '{}') || coalesce(x.etiquetas, '{}')) e),
    sin_leer = coalesce(q.sin_leer, 0) + coalesce(x.sin_leer, 0),
    resumen_ia = null, resumen_at = null, resumen_n = null, updated_at = now()
  where id = quedar;
  -- Último mensaje, etapa, llamada… se recalculan con todo junto.
  begin perform mkt_crm_resumen(q.empresa_id, quedar); exception when others then null; end;
  insert into mkt_mensajes (mid, empresa_id, persona_id, contacto, canal, origen, nos, at, texto)
  values ('nota:unir:' || quitar, q.empresa_id, quedar, quedar::text, 'NOTA', 'lead', true, now(),
    '🔗 Fichas unidas: ' || concat_ws(' · ', x.nombre, x.email, x.telefono, x.instagram) || ' era la misma persona.')
  on conflict do nothing;
  return quedar;
end $$;
revoke all on function public.mkt_unir_personas_int(uuid, uuid) from public, anon, authenticated;

create or replace function public.mkt_unir_personas(eid uuid, quedar uuid, quitar uuid)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  if (select count(*) from mkt_personas where id in (quedar, quitar) and empresa_id = eid) <> 2 then raise exception 'Fichas no válidas'; end if;
  return mkt_unir_personas_int(quedar, quitar);
end $$;
revoke all on function public.mkt_unir_personas(uuid, uuid, uuid) from public, anon;
grant execute on function public.mkt_unir_personas(uuid, uuid, uuid) to authenticated;

-- Busca/crea la persona y, si el email y el teléfono (o Instagram) de este contacto están en dos fichas compatibles, las une.
create or replace function public.mkt_crm_persona(eid uuid, p_nombre text, p_email text, p_tel text, p_ig text, p_ig_id text, p_at timestamp with time zone)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  pid uuid; otro uuid; a mkt_personas; b mkt_personas;
  ig text := mkt_ig_norm(p_ig);
  em text := nullif(lower(trim(coalesce(p_email, ''))), '');
  t9 text := nullif(right(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g'), 9), '');
  cands uuid[] := '{}';
begin
  if length(coalesce(t9, '')) < 9 then t9 := null; end if;
  if em is not null and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then em := null; end if;
  if p_ig_id is not null then select id into pid from mkt_personas where empresa_id = eid and ig_id = p_ig_id limit 1; if pid is not null then cands := cands || pid; end if; end if;
  if em is not null then select id into otro from mkt_personas where empresa_id = eid and lower(email) = em order by created_at limit 1; if otro is not null then cands := cands || otro; end if; end if;
  if t9 is not null then otro := null; select id into otro from mkt_personas where empresa_id = eid and tel9 = t9 order by created_at limit 1; if otro is not null then cands := cands || otro; end if; end if;
  if ig is not null then otro := null; select id into otro from mkt_personas where empresa_id = eid and instagram = ig order by created_at limit 1; if otro is not null then cands := cands || otro; end if; end if;
  pid := cands[1];
  -- Unir fichas compatibles que este contacto demuestra que son la misma persona.
  foreach otro in array coalesce(cands[2:], '{}') loop
    continue when otro = pid;
    select * into a from mkt_personas where id = pid;
    select * into b from mkt_personas where id = otro;
    continue when b.id is null;
    if (a.email is null or b.email is null or lower(a.email) = lower(b.email))
       and (a.tel9 is null or b.tel9 is null or a.tel9 = b.tel9)
       and (a.ig_id is null or b.ig_id is null or a.ig_id = b.ig_id)
       and (a.instagram is null or b.instagram is null or a.instagram = b.instagram) then
      perform mkt_unir_personas_int(pid, otro);
    end if;
  end loop;
  if pid is null then
    insert into mkt_personas (empresa_id, nombre, email, telefono, instagram, ig_id, primer_at)
    values (eid, nullif(trim(p_nombre), ''), em, nullif(trim(p_tel), ''), ig, p_ig_id, p_at) returning id into pid;
  else
    update mkt_personas set
      nombre = coalesce(case when nombre is null or nombre = instagram then nullif(trim(p_nombre), '') end, nombre),
      email = coalesce(email, em), telefono = coalesce(telefono, nullif(trim(p_tel), '')),
      instagram = coalesce(instagram, ig), ig_id = coalesce(ig_id, p_ig_id)
    where id = pid;
  end if;
  return pid;
end $$;

-- Posibles duplicados para revisar a mano.
create or replace function public.mkt_duplicados(eid uuid)
returns table (a uuid, b uuid, motivo text, a_nombre text, a_datos text, b_nombre text, b_datos text)
language sql stable security definer set search_path = public as $$
  with p as (
    select id, nombre, email, tel9, telefono, instagram, created_at,
      lower(regexp_replace(translate(coalesce(nombre, ''), 'áéíóúàèìòùäëïöüñÁÉÍÓÚÑ', 'aeiouaeiouaeiounAEIOUN'), '\s+', ' ', 'g')) nn
    from mkt_personas where empresa_id = eid and mkt_es_miembro(eid)
  ), pares as (
    select x.id a, y.id b, 'Mismo teléfono' motivo from p x join p y on x.tel9 = y.tel9 and x.created_at < y.created_at
    union select x.id, y.id, 'Mismo email' from p x join p y on lower(x.email) = lower(y.email) and x.created_at < y.created_at
    union select x.id, y.id, 'Mismo Instagram' from p x join p y on x.instagram = y.instagram and x.created_at < y.created_at
    union select x.id, y.id, 'Mismo nombre (una con email, otra con teléfono)' from p x join p y
      on x.nn = y.nn and x.id <> y.id and x.nn like '% %' and length(x.nn) >= 7
      and x.email is not null and x.tel9 is null and y.tel9 is not null and y.email is null
  )
  select distinct on (pares.a, pares.b) pares.a, pares.b, pares.motivo,
    x.nombre, concat_ws(' · ', x.email, x.telefono, x.instagram), y.nombre, concat_ws(' · ', y.email, y.telefono, y.instagram)
  from pares join p x on x.id = pares.a join p y on y.id = pares.b
  limit 200
$$;
revoke all on function public.mkt_duplicados(uuid) from public, anon;
grant execute on function public.mkt_duplicados(uuid) to authenticated;
