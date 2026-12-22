-- Vista previa de los enlaces de grabaciones de pantalla (/v/<token>) al compartirlos por WhatsApp, etc.:
-- el servidor de la app lee el título y la miniatura sin sesión, solo de las grabaciones con el enlace público activado.

create or replace function public.mkt_pan_vista_previa(p_token uuid)
returns table (titulo text, autor text, duracion_s numeric, descripcion text, resumen text, poster text)
language sql stable security definer set search_path = public as $$
  select p.titulo, p.autor_nombre, p.duracion_s::numeric, p.descripcion, p.resumen->>'resumen', p.poster
  from mkt_pantallas p where p.token = p_token and p.publico;
$$;
revoke all on function public.mkt_pan_vista_previa(uuid) from public;
grant execute on function public.mkt_pan_vista_previa(uuid) to anon, authenticated;

-- La miniatura de una grabación compartida se puede leer sin sesión (solo esa imagen, nunca el vídeo ni el audio).
drop policy if exists "mkt_pan_miniatura_publica" on storage.objects;
create policy "mkt_pan_miniatura_publica" on storage.objects for select to anon, authenticated
  using (bucket_id = 'mkt-pantallas' and name like '%/poster.jpg'
    and exists (select 1 from public.mkt_pantallas p where p.poster = storage.objects.name and p.publico));
