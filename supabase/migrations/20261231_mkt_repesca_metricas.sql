-- Métricas de cada repesca (Carlos 22-dic): de los repescables, a cuántos ha escrito el closer, cuántos responden y cuántos se unen al lanzamiento.
-- 1) Nuevas marcas a mano: «respondio» y «se_une» (se une al lanzamiento).
-- 2) mkt_repesca_mensajes: primer mensaje nuestro a cada persona desde que se creó la repesca y su primera respuesta después.
--    Con los permisos de quien llama (RLS de mkt_mensajes). Sin notas internas.
-- Solo añade: no borra ni cambia datos guardados.

alter table public.mkt_repesca_marcas drop constraint if exists mkt_repesca_marcas_estado_check;
alter table public.mkt_repesca_marcas add constraint mkt_repesca_marcas_estado_check
  check (estado in ('escrito', 'respondio', 'interesada', 'no_interesada', 'se_une', 'descartada'));

create or replace function public.mkt_repesca_mensajes(p_repesca uuid, p_personas uuid[])
returns table (persona_id uuid, escrito_at timestamptz, respuesta_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with r as (select created_at, empresa_id from public.mkt_repescas where id = p_repesca),
  e as (
    select m.persona_id, min(m.at) as escrito_at
    from public.mkt_mensajes m, r
    where m.empresa_id = r.empresa_id and m.persona_id = any (p_personas) and m.nos
      and coalesce(m.canal, '') <> 'NOTA' and m.at >= r.created_at
    group by m.persona_id
  )
  select e.persona_id, e.escrito_at,
    (select min(m.at) from public.mkt_mensajes m where m.persona_id = e.persona_id and not m.nos and m.at > e.escrito_at)
  from e;
$$;
revoke all on function public.mkt_repesca_mensajes(uuid, uuid[]) from public, anon;
grant execute on function public.mkt_repesca_mensajes(uuid, uuid[]) to authenticated;
