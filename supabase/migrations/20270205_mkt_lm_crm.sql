-- Lead magnets en el CRM (Carlos, 29-dic): origen, palabra clave, etiqueta de quien quiere que la contactemos, y protección contra envíos en masa.
-- No borra ni cambia fichas existentes: el origen del lead magnet solo rellena lo que está vacío.

alter table public.mkt_lm_paginas add column if not exists palabra text not null default '' check (length(palabra) <= 40);   -- palabra clave con la que se pide
alter table public.mkt_lm_visitas add column if not exists consentimiento text check (length(consentimiento) <= 600);         -- el texto que aceptó
alter table public.mkt_lm_visitas add column if not exists huella text;                                                         -- de su conexión, cifrada: solo para frenar envíos en masa
create index if not exists mkt_lm_visitas_huella on public.mkt_lm_visitas (huella, lead_at) where huella is not null;

-- ── 1. Guardar el contacto ────────────────────────────────────────────────────────────────────────────────────────
drop function if exists public.mkt_lm_lead(uuid, text, text, text, text, boolean, jsonb, jsonb);
create function public.mkt_lm_lead(p_id uuid, s text, p_nombre text, p_email text, p_tel text, p_acepta boolean, p_respuestas jsonb, p_utm jsonb,
  p_huella text default null, p_consentimiento text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p mkt_lm_paginas; v mkt_lm_visitas; em text := lower(btrim(p_email)); pid uuid; manda boolean := false;
begin
  -- 30 leads a la hora desde la misma conexión: deja sitio a los móviles que comparten salida a internet.
  if p_huella is not null and (select count(*) from mkt_lm_visitas where huella = p_huella and lead_at > now() - interval '1 hour' and id <> p_id) >= 30 then
    return jsonb_build_object('lead', false, 'limite', true);
  end if;
  if not mkt_lm_visita(p_id, s, p_respuestas, p_utm) then return null; end if;
  select * into p from mkt_lm_paginas where slug = s and publicada;
  if not coalesce(mkt_em_email_ok(em), false) then em := null; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_lm_lead:' || p.empresa_id));
  update mkt_lm_visitas set nombre = coalesce(nullif(btrim(p_nombre), ''), nombre), email = coalesce(em, email), telefono = coalesce(nullif(btrim(p_tel), ''), telefono),
    acepta = coalesce(p_acepta, acepta), huella = coalesce(p_huella, huella), consentimiento = coalesce(nullif(btrim(p_consentimiento), ''), consentimiento),
    lead_at = case when lead_at is null and (em is not null or nullif(btrim(p_tel), '') is not null) then now() else lead_at end
  where id = p_id returning * into v;
  if v.lead_at is null then return jsonb_build_object('lead', false); end if;
  -- Un fallo aquí nunca hace perder el lead.
  begin
    pid := mkt_crm_persona(p.empresa_id, v.nombre, v.email, v.telefono, null, null, v.created_at);
    update mkt_lm_visitas set persona_id = pid where id = p_id;
    if v.acepta then
      update mkt_personas set etiquetas = coalesce(etiquetas, '{}') || array['Quiere que la contactemos'] where id = pid and not coalesce(etiquetas, '{}') @> array['Quiere que la contactemos'];
    end if;
    perform mkt_crm_resumen(p.empresa_id, pid);
  exception when others then raise warning 'mkt_lm_lead: %', sqlerrm; end;
  -- El email solo sale si el equipo lo ha activado en esa página (viene apagado).
  if p.email_activo and v.email is not null and v.email_estado is null
    and not exists (select 1 from mkt_lm_visitas x where x.pagina_id = p.id and x.email = v.email and x.id <> p_id and x.email_at > now() - interval '1 day')
    and (select count(*) from mkt_lm_visitas x where x.empresa_id = p.empresa_id and x.email_at > now() - interval '1 hour') < 200 then
    update mkt_lm_visitas set email_estado = 'enviando', email_at = now() where id = p_id;
    manda := true;
  end if;
  return jsonb_build_object('lead', true, 'manda', manda, 'empresa', p.empresa_id, 'pagina', p.nombre, 'asunto', p.email_asunto, 'texto', p.email_texto,
    'nombre', v.nombre, 'email', v.email, 'respuestas', v.respuestas);
end $$;
revoke all on function public.mkt_lm_lead(uuid, text, text, text, text, boolean, jsonb, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.mkt_lm_lead(uuid, text, text, text, text, boolean, jsonb, jsonb, text, text) to service_role;

-- ── 2. Que el CRM lo tenga en cuenta ──────────────────────────────────────────────────────────────────────────────
-- mkt_crm_resumen recalcula el origen cada hora y dejaría vacío el de quien solo viene de un lead magnet; mkt_unir_personas_int tiene que llevarse sus
-- lead magnets al unir dos fichas. Se cambian sobre la versión que haya en la base de datos; si no encaja, se para todo y no se cambia nada.
do $do$
declare f text; c text[][]; i int;
begin
  f := pg_get_functiondef('public.mkt_crm_resumen(uuid,uuid)'::regprocedure);
  c := array[
    ['  ), todo as (', $x$  ), lm as (
    select x.persona_id, min(x.lead_at) ini, max(x.lead_at) fin, (array_agg(coalesce(nullif(g.palabra, ''), nullif(g.nombre, '')) order by x.lead_at desc))[1] palabra
    from mkt_lm_visitas x join mkt_lm_paginas g on g.id = x.pagina_id
    where x.empresa_id = eid and x.persona_id is not null and x.lead_at is not null and (pid is null or x.persona_id = pid) group by 1
  ), todo as ($x$],
    ['least(li.primer_at, ll.agenda_at, p.primer_at)', 'least(li.primer_at, ll.agenda_at, p.primer_at, lm.ini)'],
    ['v.venta_at, vt.at) ultimo_at', 'v.venta_at, vt.at, lm.fin) ultimo_at'],
    [$x$then 'Instagram' end, nullif(ll.sistema, '')) canal$x$, $x$then 'Instagram' end, nullif(ll.sistema, ''), case when lm.persona_id is not null then 'Lead magnet' end) canal$x$],
    [$x$coalesce(l.fuente, nullif(ll.sistema, '')) fuente$x$, $x$coalesce(l.fuente, nullif(ll.sistema, ''), case when lm.persona_id is not null then 'lead_magnet' end) fuente$x$],
    [$x$nullif(l.subtipo, '') palabra$x$, $x$coalesce(nullif(l.subtipo, ''), case when l.persona_id is null then lm.palabra end) palabra$x$],
    ['left join vuelta vt on vt.persona_id = p.id', E'left join vuelta vt on vt.persona_id = p.id\n    left join lm on lm.persona_id = p.id']];
  if f not like '%mkt_lm_visitas%' then
    for i in 1 .. array_length(c, 1) loop
      if (length(f) - length(replace(f, c[i][1], ''))) <> length(c[i][1]) then raise exception 'mkt_crm_resumen ha cambiado: no encuentro «%»', c[i][1]; end if;
      f := replace(f, c[i][1], c[i][2]);
    end loop;
    execute f;
  end if;
  f := pg_get_functiondef('public.mkt_unir_personas_int(uuid,uuid)'::regprocedure);
  if f not like '%mkt_lm_visitas%' then
    if f not like '%update mkt_leads set persona_id = quedar where persona_id = quitar;%' then raise exception 'mkt_unir_personas_int ha cambiado'; end if;
    execute replace(f, 'update mkt_leads set persona_id = quedar where persona_id = quitar;', E'update mkt_leads set persona_id = quedar where persona_id = quitar;\n  update mkt_lm_visitas set persona_id = quedar where persona_id = quitar;');
  end if;
end $do$;
