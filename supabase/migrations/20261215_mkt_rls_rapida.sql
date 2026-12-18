-- Conversaciones más rápidas: las políticas de lectura llamaban a mkt_es_miembro() en CADA fila (≈30 µs por fila:
-- 165 ms para la bandeja, segundos al buscar). Ahora la lista de empresas del usuario se calcula una vez por consulta.
create or replace function mkt_mis_empresas()
returns setof uuid language sql stable security definer set search_path = public as $$
  select empresa_id from public.mkt_miembros where user_id = auth.uid();
$$;
revoke all on function mkt_mis_empresas() from public, anon;
grant execute on function mkt_mis_empresas() to authenticated;

drop policy if exists leer on mkt_mensajes;
create policy leer on mkt_mensajes for select to authenticated using (empresa_id in (select mkt_mis_empresas()));
drop policy if exists leer on mkt_personas;
create policy leer on mkt_personas for select to authenticated using (empresa_id in (select mkt_mis_empresas()));
drop policy if exists leer on mkt_wa_grupos;
create policy leer on mkt_wa_grupos for select to authenticated using (empresa_id in (select mkt_mis_empresas()));

-- Mensajes eliminados «para todos» en WhatsApp (desde la app o desde el móvil): se ven como «Se eliminó este mensaje».
alter table mkt_mensajes add column if not exists borrado_at timestamptz;
