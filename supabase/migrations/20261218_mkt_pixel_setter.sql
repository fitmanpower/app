-- Píxeles «solo si cualifica… o si el setter lo pasa al closer» (Pixel.y_setter): además de los envíos configurados para
-- un estado, se avisa a mkt-agenda cuando una llamada que no cualificó pasa a manos del closer y su calendario tiene un
-- envío «al reservar» que esperaba al setter. mkt-agenda decide y no repite (pixeles_log).
create or replace function public.mkt_citas_pixel() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado is distinct from old.estado and new.agenda_id is not null and exists (
    select 1 from public.mkt_agendas a, jsonb_array_elements(a.pixeles) p
    where a.id = new.agenda_id and coalesce((p->>'activo')::boolean, true) and (
      (p->>'cuando' = 'estado' and coalesce(p->'estados', '[]'::jsonb) ? new.estado)
      or (p->>'cuando' = 'reserva' and coalesce((p->>'solo_cualifica')::boolean, false) and coalesce((p->>'y_setter')::boolean, false)
          and new.estado in ('confirmada','contactada','realizada','realizada_no_cualifica','cerrada','no_cerrada','no_asiste'))
    )
  ) then
    perform net.http_post(
      url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-agenda?accion=pixel',
      headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
      body := jsonb_build_object('cita', new.id, 'estado', new.estado), timeout_milliseconds := 30000);
  end if;
  return new;
end $$;
