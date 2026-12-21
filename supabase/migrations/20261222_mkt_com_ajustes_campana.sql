-- Comunidades: ajustes de grupo por campaña (auto.grupo: nombre, descripción, foto, quién escribe, quién edita,
-- grupos de reserva que se reponen solos, número que crea y números que envían). Variables de texto (campana.variables) ya existían.

-- Campañas que necesitan grupos nuevos:
--  · ajuste «grupos de reserva» (auto.grupo.auto_crear): hay menos grupos con hueco que 1 (el que se llena) + reserva;
--  · regla antigua «lleno → crear grupo»: quedan menos huecos libres que el margen.
create or replace function public.mkt_com_necesitan_grupo() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from mkt_com_campanas c
   where c.estado = 'activa'
     and coalesce(nullif(c.auto->>'auto_grupo_at', '')::timestamptz, '-infinity') < now() - interval '10 minutes'
     and (
       (coalesce((c.auto->'grupo'->>'auto_crear')::boolean, false)
        and (select count(*) from mkt_com_grupos g where g.campana_id = c.id and g.invitacion is not null and not g.fuera and g.miembros < mkt_com_tope(c))
            < 1 + least(greatest(coalesce(nullif(c.auto->'grupo'->>'reserva', '')::int, 2), 0), 10))
       or
       (exists (select 1 from jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) r
                 where r->>'cuando' = 'lleno' and r->>'accion' = 'crear_grupo' and coalesce((r->>'activa')::boolean, true))
        and (select coalesce(sum(greatest(mkt_com_tope(c) - g.miembros, 0)), 0) from mkt_com_grupos g where g.campana_id = c.id and g.invitacion is not null and not g.fuera)
            < coalesce((select max(nullif(r->>'margen', '')::int) from jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) r where r->>'cuando' = 'lleno'), 50))
     );
$$;
revoke all on function public.mkt_com_necesitan_grupo() from public, anon, authenticated;

-- Copia una campaña con las fechas movidas N días (secuencia, automatizaciones, ajustes de grupo, variables, tope, número y serie). Sin grupos.
create or replace function public.mkt_com_duplicar_int(cid uuid, dias integer, nuevo_nombre text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c mkt_com_campanas; nid uuid; base text; sl text; desp interval := make_interval(days => coalesce(dias, 7));
begin
  select * into c from mkt_com_campanas where id = cid;
  if not found then raise exception 'Campaña no encontrada'; end if;
  base := left(regexp_replace(lower(translate(coalesce(nullif(trim(nuevo_nombre), ''), c.nombre), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')), '[^a-z0-9]+', '-', 'g'), 40);
  sl := trim(both '-' from base) || '-' || substr(md5(random()::text), 1, 4);
  insert into mkt_com_campanas (empresa_id, tipo, nombre, slug, estado, tope, numero, hitos, variables, auto, secuencia, serie_id, capta_desde, capta_hasta, origen_id)
  values (c.empresa_id, c.tipo,
          coalesce(nullif(trim(nuevo_nombre), ''), c.nombre || ' (' || to_char((now() + desp) at time zone 'Europe/Madrid', 'DD/MM') || ')'),
          sl, 'activa', c.tope, c.numero,
          coalesce((select jsonb_agg(case when nullif(h->>'at', '') is null then h
                                          else h || jsonb_build_object('at', to_char(((h->>'at')::timestamptz + desp) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) end)
                      from jsonb_array_elements(case when jsonb_typeof(c.hitos) = 'array' then c.hitos else '[]' end) h), '[]'),
          c.variables,
          jsonb_build_object('reglas', coalesce((select jsonb_agg(case when r->>'cuando' = 'fecha' and nullif(r->>'at', '') is not null
                                                     then (r - 'hecho_at') || jsonb_build_object('at', to_char(((r->>'at')::timestamptz + desp) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
                                                     else r - 'hecho_at' end)
                                                  from jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) r), '[]'))
            || case when jsonb_typeof(c.auto->'grupo') = 'object' then jsonb_build_object('grupo', c.auto->'grupo') else '{}'::jsonb end,
          c.secuencia, c.serie_id, c.capta_desde + desp, c.capta_hasta + desp, c.id)
  returning id into nid;
  update mkt_com_campanas set auto = coalesce(auto, '{}') || jsonb_build_object('siguiente_id', nid) where id = cid;
  perform mkt_com_log_add(c.empresa_id, 'info', 'auto', format('Campaña «%s» copiada con las fechas movidas %s días.', c.nombre, coalesce(dias, 7)), jsonb_build_object('campana', cid, 'nueva', nid));
  return nid;
end $$;
revoke all on function public.mkt_com_duplicar_int(uuid, integer, text) from public, anon, authenticated;
