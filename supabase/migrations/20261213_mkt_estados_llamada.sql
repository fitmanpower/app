-- Estados nuevos de las llamadas: contactada (por el closer), cerrada, no_cerrada, realizada_no_cualifica, no_cualifica_pre.
-- «contactada» sigue en pie (avisos al cambiar de hora, recordatorios).
create or replace function public.mkt_citas_avisos() returns trigger language plpgsql security definer set search_path = public as $$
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
  end if;
  return new;
end $$;

create or replace function public.mkt_mi_cita(p_id uuid, p_estado text) returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_estado not in ('agendada','pendiente_setteo','confirmada','contactada','realizada','realizada_no_cualifica','cerrada','no_cerrada','no_cualifica_pre','no_asiste','cancelada') then
    raise exception 'Estado no válido';
  end if;
  update public.mkt_citas set estado = p_estado where id = p_id and equipo_id in (select id from public.mkt_equipo where user_id = auth.uid());
  get diagnostics n = row_count;
  return n;
end $$;
