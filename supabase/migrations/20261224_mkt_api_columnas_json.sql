-- mkt_api_columnas(): devuelve todas las columnas de las tablas mkt_ en UN solo valor json (una fila).
-- Antes devolvía una fila por columna (1.902) y la API de Supabase corta cualquier respuesta en 1.000 filas,
-- así que la API (mkt-api) y el asistente (mkt-asistente) perdían las columnas a partir de la nº 1.000
-- (desde la 7ª de mkt_embudo_ediciones: valores, cfg…). Los dos consumidores recorren la lista igual que antes.
drop function if exists public.mkt_api_columnas();
create function public.mkt_api_columnas() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('tabla', c.table_name, 'columna', c.column_name, 'tipo', c.data_type) order by c.table_name, c.ordinal_position), '[]'::json)
  from information_schema.columns c
  where c.table_schema = 'public' and c.table_name like 'mkt\_%';
$$;
revoke all on function public.mkt_api_columnas() from public, anon, authenticated;
grant execute on function public.mkt_api_columnas() to service_role;
