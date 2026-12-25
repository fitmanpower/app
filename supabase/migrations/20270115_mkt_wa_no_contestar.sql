-- Mensajes de WhatsApp sin contestar (Llamadas de venta y Respuestas de formularios): «No hace falta contestar».
-- Solo añade una columna vacía a mkt_personas y una función: no cambia ni borra nada guardado.
-- El aviso de «por contestar» sale cuando lo último lo escribió el lead; se quita al contestarle o con este botón,
-- y vuelve si escribe otra vez (msg_at pasa a ser posterior).
alter table public.mkt_personas add column if not exists no_contestar_at timestamptz;

create or replace function public.mkt_wa_no_contestar(pid uuid) returns timestamptz
language sql security definer set search_path = public as $$
  update public.mkt_personas set no_contestar_at = coalesce(msg_at, now()), sin_leer = 0
    where id = pid and public.mkt_es_miembro(empresa_id)
    returning no_contestar_at;
$$;
revoke all on function public.mkt_wa_no_contestar(uuid) from public, anon;
grant execute on function public.mkt_wa_no_contestar(uuid) to authenticated;
