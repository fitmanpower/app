-- Conversaciones por puesto: Setting (chats individuales), Closer (solo personas que han agendado) y Servicio › Soporte (grupos).
-- Cada número de WhatsApp tiene un uso (datos.uso en su credencial «wa_…»): setting (por defecto), closer o soporte.

-- Uso de cada número, para que la app sepa qué mensajes van en cada apartado (sin leer las credenciales).
create or replace function mkt_wa_numeros_uso(eid uuid)
returns table (numero text, uso text, equipo_id text, principal boolean)
language sql stable security definer set search_path = public as $$
  select herramienta, coalesce(nullif(datos->>'uso', ''), 'setting'), nullif(datos->>'equipo_id', ''), coalesce(datos->>'principal', '') <> ''
  from mkt_credenciales
  where empresa_id = eid and herramienta like 'wa\_%' and mkt_es_miembro(eid);
$$;
revoke all on function mkt_wa_numeros_uso(uuid) from public, anon;
grant execute on function mkt_wa_numeros_uso(uuid) to authenticated;

-- Lista del closer: solo personas con una llamada agendada. El closer ve las suyas; los administradores, las de todos.
create or replace function mkt_conv_closer(eid uuid, q text default '', solo_sin_leer boolean default false, pagina int default 0)
returns setof mkt_personas
language sql stable security definer set search_path = public as $$
  with yo as (
    select exists (select 1 from mkt_miembros m where m.empresa_id = eid and m.user_id = auth.uid() and m.rol = 'admin') as admin,
           array(select e.id from mkt_equipo e where e.empresa_id = eid and e.user_id = auth.uid()) as equipo
  ), mias as (
    select c.persona_id, max(c.inicio) as ult
    from mkt_citas c, yo
    where c.empresa_id = eid and c.persona_id is not null and (yo.admin or c.equipo_id = any (yo.equipo))
    group by c.persona_id
  )
  select p.* from mkt_personas p join mias on mias.persona_id = p.id
  where p.empresa_id = eid and mkt_es_miembro(eid)
    and (coalesce(q, '') = '' or p.nombre ilike '%' || q || '%' or p.telefono ilike '%' || q || '%' or p.instagram ilike '%' || q || '%')
    and (not solo_sin_leer or p.sin_leer > 0)
  order by mias.ult desc nulls last
  limit 50 offset greatest(pagina, 0) * 50;
$$;
revoke all on function mkt_conv_closer(uuid, text, boolean, int) from public, anon;
grant execute on function mkt_conv_closer(uuid, text, boolean, int) to authenticated;
