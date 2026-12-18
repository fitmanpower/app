-- Conversaciones: «visto» (doble check azul) y quién del equipo escribió cada mensaje.
--  · mkt_mensajes.estado (solo nuestros mensajes): enviado → entregado → leido. Nunca baja (mkt_msg_estado).
--      WhatsApp: evento messages.update de Evolution (DELIVERY_ACK / READ / PLAYED).
--      Instagram: evento «read» de Meta (messaging_seen): todo lo nuestro hasta esa hora queda leído.
--  · mkt_nombres_equipo(eid): nombre de cada usuario de la app, para poner «Carlos», «Blanca»… en lugar de «Desde la app».

alter table public.mkt_mensajes add column if not exists estado text;

/** Sube el estado de nuestros mensajes (nunca lo baja). Con hasta: también los anteriores del mismo chat (individual). */
create or replace function public.mkt_msg_estado(eid uuid, mids text[], nuevo text, hasta boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer := 0; r integer;
begin
  if nuevo not in ('enviado', 'entregado', 'leido') then raise exception 'Estado no válido'; end if;
  update mkt_mensajes set estado = nuevo
   where empresa_id = eid and mid = any(mids) and nos and canal <> 'NOTA'
     and (case coalesce(estado, '') when 'leido' then 3 when 'entregado' then 2 when 'enviado' then 1 else 0 end)
       < (case nuevo when 'leido' then 3 when 'entregado' then 2 else 1 end);
  get diagnostics n = row_count;
  -- En un chat individual, si ha leído un mensaje ha leído también los nuestros anteriores (como en WhatsApp).
  if hasta and nuevo = 'leido' then
    update mkt_mensajes m set estado = 'leido'
      from (select contacto, max(at) at from mkt_mensajes where empresa_id = eid and mid = any(mids) group by contacto) x
     where m.empresa_id = eid and m.contacto = x.contacto and x.contacto not like '%@g.us' and m.nos and m.canal <> 'NOTA'
       and m.at <= x.at and m.at > x.at - interval '30 days' and m.estado is distinct from 'leido';
    get diagnostics r = row_count;
    n := n + r;
  end if;
  return n;
end $$;
revoke all on function public.mkt_msg_estado(uuid, text[], text, boolean) from public, anon, authenticated;
grant execute on function public.mkt_msg_estado(uuid, text[], text, boolean) to service_role;

/** Nombre de cada usuario de la app de la empresa: el de su ficha de equipo, si no el de su cuenta, si no lo de antes de la @. */
create or replace function public.mkt_nombres_equipo(eid uuid)
returns table (user_id uuid, nombre text) language sql stable security definer set search_path = public as $$
  select mi.user_id,
         coalesce(nullif(trim(e.nombre), ''), nullif(trim(u.raw_user_meta_data->>'full_name'), ''), nullif(trim(u.raw_user_meta_data->>'name'), ''),
                  split_part(u.email, '@', 1))
    from mkt_miembros mi
    left join auth.users u on u.id = mi.user_id
    left join lateral (select nombre from mkt_equipo where empresa_id = eid and user_id = mi.user_id limit 1) e on true
   where mi.empresa_id = eid and mkt_es_miembro(eid);
$$;
revoke all on function public.mkt_nombres_equipo(uuid) from public, anon;
grant execute on function public.mkt_nombres_equipo(uuid) to authenticated;
