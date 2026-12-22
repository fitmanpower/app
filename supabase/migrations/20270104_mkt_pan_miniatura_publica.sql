-- Arreglo de 20270103: la política de la miniatura miraba mkt_pantallas con el rol anónimo, que por RLS no ve ninguna fila.
-- La comprobación pasa a una función con permisos propios (solo dice sí/no para esa ruta).
create or replace function public.mkt_pan_poster_publico(p_ruta text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from mkt_pantallas p where p.poster = p_ruta and p.publico);
$$;
revoke all on function public.mkt_pan_poster_publico(text) from public;
grant execute on function public.mkt_pan_poster_publico(text) to anon, authenticated;

drop policy if exists "mkt_pan_miniatura_publica" on storage.objects;
create policy "mkt_pan_miniatura_publica" on storage.objects for select to anon, authenticated
  using (bucket_id = 'mkt-pantallas' and name like '%/poster.jpg' and public.mkt_pan_poster_publico(name));
