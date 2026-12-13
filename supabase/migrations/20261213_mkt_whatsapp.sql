-- WhatsApp: cambiar los datos de un número (nombre, de quién, plantilla…) sin volver a pegar el token. Solo admin.
create or replace function public.mkt_guardar_datos_credencial(eid uuid, herr text, nuevos jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.mkt_es_admin(eid) then raise exception 'Solo un administrador puede cambiar conexiones'; end if;
  if herr !~ '^wa_[a-z0-9]{4,20}$' then raise exception 'Solo para números de WhatsApp'; end if;
  update public.mkt_credenciales set datos = coalesce(nuevos, '{}'::jsonb), updated_at = now() where empresa_id = eid and herramienta = herr;
  if not found then raise exception 'Ese número no tiene token: pégalo para conectarlo'; end if;
end $$;
revoke all on function public.mkt_guardar_datos_credencial(uuid, text, jsonb) from public, anon;
grant execute on function public.mkt_guardar_datos_credencial(uuid, text, jsonb) to authenticated;
