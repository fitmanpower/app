-- Repesca (Carlos 22-dic): «Se unen» = entran en el lanzamiento (p. ej. en la comunidad de WhatsApp de esa edición del embudo)
-- y «Compran» pasa a ser un paso aparte, detrás.
-- 1) Marca a mano «compra» (compras que no constan en la app).
-- 2) mkt_repesca_unidos: para una repesca asociada a una edición, quién está en los grupos de las comunidades de esa edición
--    (mkt_com_campanas.edicion_id), casando por persona o por los 9 últimos dígitos del teléfono.
--    entra_at = cuándo entró; ya_estaba = estaba dentro antes de crear la repesca (o desde que se vinculó el grupo).
-- Solo añade.

alter table public.mkt_repesca_marcas drop constraint if exists mkt_repesca_marcas_estado_check;
alter table public.mkt_repesca_marcas add constraint mkt_repesca_marcas_estado_check
  check (estado in ('escrito', 'respondio', 'interesada', 'no_interesada', 'se_une', 'compra', 'descartada'));

create or replace function public.mkt_repesca_unidos(p_repesca uuid, p_personas uuid[], p_tels text[])
returns table (persona_id uuid, tel9 text, entra_at timestamptz, ya_estaba boolean, sigue boolean)
language plpgsql stable security definer set search_path = public as $$
declare r public.mkt_repescas;
begin
  select * into r from public.mkt_repescas where id = p_repesca;
  if r.id is null or not public.mkt_es_miembro(r.empresa_id) then raise exception 'Sin permiso'; end if;
  if r.edicion_id is null then return; end if;
  return query
  with m as (
    select mi.persona_id, nullif(right(regexp_replace(mi.tel, '\D', '', 'g'), 9), '') as t9, mi.alta_at, mi.baja_at
    from public.mkt_com_miembros mi
    join public.mkt_com_grupos g on g.id = mi.grupo_id
    join public.mkt_com_campanas c on c.id = g.campana_id
    where c.edicion_id = r.edicion_id and c.empresa_id = r.empresa_id and mi.empresa_id = r.empresa_id
  ), x as (
    select m.persona_id, m.t9, m.alta_at, m.baja_at from m
    where (m.persona_id is not null and m.persona_id = any (p_personas)) or (m.t9 is not null and m.t9 = any (p_tels))
  )
  select x.persona_id, x.t9, min(x.alta_at), bool_or(x.alta_at is null or x.alta_at < r.created_at), bool_or(x.baja_at is null)
  from x group by x.persona_id, x.t9;
end $$;
revoke all on function public.mkt_repesca_unidos(uuid, uuid[], text[]) from public, anon;
grant execute on function public.mkt_repesca_unidos(uuid, uuid[], text[]) to authenticated;
