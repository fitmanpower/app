-- «Automatizar prellamada»: cuando el setter confirma una llamada pendiente de setteo (pendiente_setteo → confirmada)
-- se apunta en la cola para que arranque la receta «Cuando el setter la confirma» (la prellamada del closer).
create or replace function public.mkt_citas_avisos()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  activas text[] := array['agendada','pendiente_setteo','confirmada','contactada'];
  ult jsonb := case when new.historial is distinct from old.historial then new.historial->-1 else null end;
  d jsonb := jsonb_build_object('motivo', ult->>'motivo', 'por', coalesce(ult->>'por', 'equipo'));
begin
  if new.estado = 'cancelada' and old.estado = any(activas) then
    insert into mkt_avisos_cola(empresa_id, cita_id, momento, datos) values (new.empresa_id, new.id, 'cancelada', d);
  elsif new.estado = 'no_asiste' and old.estado is distinct from 'no_asiste' then
    insert into mkt_avisos_cola(empresa_id, cita_id, momento, datos) values (new.empresa_id, new.id, 'no_asiste', d);
  elsif new.inicio is distinct from old.inicio and new.estado = any(activas) then
    insert into mkt_avisos_cola(empresa_id, cita_id, momento, datos) values (new.empresa_id, new.id, 'reagendada', d || jsonb_build_object('antes', old.inicio));
  elsif new.estado = 'confirmada' and old.estado = 'pendiente_setteo' then
    insert into mkt_avisos_cola(empresa_id, cita_id, momento, datos) values (new.empresa_id, new.id, 'confirmada', d);
  end if;
  return new;
end $function$;
