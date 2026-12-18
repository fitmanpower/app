-- Calendarios › Configuración avanzada › Enviar a píxeles (Meta por la API de conversiones o cualquier otro por webhook).
-- mkt_agendas.pixeles: lista de envíos (ver Pixel en src/ventas/logica.ts).
-- mkt_citas.pixel_ctx: datos del navegador al reservar (ip, ua, fbp, fbc, url) para que Meta empareje mejor.
-- mkt_citas.pixeles_log: qué se mandó y si salió bien («<id del envío>:<momento>»).
alter table public.mkt_agendas add column if not exists pixeles jsonb not null default '[]'::jsonb;
alter table public.mkt_citas add column if not exists pixel_ctx jsonb;
alter table public.mkt_citas add column if not exists pixeles_log jsonb not null default '{}'::jsonb;

-- Cuando una llamada cambia de estado y su calendario tiene un envío activo para ese estado, se avisa a mkt-agenda.
create or replace function public.mkt_citas_pixel() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado is distinct from old.estado and new.agenda_id is not null and exists (
    select 1 from public.mkt_agendas a, jsonb_array_elements(a.pixeles) p
    where a.id = new.agenda_id and coalesce((p->>'activo')::boolean, true) and p->>'cuando' = 'estado' and coalesce(p->'estados', '[]'::jsonb) ? new.estado
  ) then
    perform net.http_post(
      url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-agenda?accion=pixel',
      headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
      body := jsonb_build_object('cita', new.id, 'estado', new.estado), timeout_milliseconds := 30000);
  end if;
  return new;
end $$;

drop trigger if exists mkt_citas_pixel on public.mkt_citas;
create trigger mkt_citas_pixel after update of estado on public.mkt_citas
  for each row execute function public.mkt_citas_pixel();
