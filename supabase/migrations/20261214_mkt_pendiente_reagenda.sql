-- Estado «pendiente_reagenda»: hay que buscarle otra hora (en métricas cuenta como cancelada mientras no se reagende).
create or replace function public.mkt_mi_cita(p_id uuid, p_estado text) returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_estado not in ('agendada','pendiente_setteo','confirmada','contactada','pendiente_reagenda','realizada','realizada_no_cualifica','cerrada','no_cerrada','no_cualifica_pre','no_asiste','cancelada') then
    raise exception 'Estado no válido';
  end if;
  update public.mkt_citas set estado = p_estado where id = p_id and equipo_id in (select id from public.mkt_equipo where user_id = auth.uid());
  get diagnostics n = row_count;
  return n;
end $$;
