-- Reacciones (como en WhatsApp, debajo del mensaje) y respuestas citando un mensaje.
alter table mkt_mensajes add column if not exists reacciones jsonb;   -- { quien: { e: emoji, n: nombre } }
alter table mkt_mensajes add column if not exists cita jsonb;         -- { mid, texto, autor, nos }

-- Lo llama la función del webhook (service role). emoji '' = quitar la reacción.
create or replace function mkt_wa_reaccion(m text, quien text, emoji text, nombre text)
returns boolean language sql security definer set search_path = public as $$
  update mkt_mensajes set reacciones = nullif(
    case when coalesce(emoji, '') = '' then coalesce(reacciones, '{}'::jsonb) - quien
         else coalesce(reacciones, '{}'::jsonb) || jsonb_build_object(quien, jsonb_build_object('e', emoji, 'n', nombre)) end, '{}'::jsonb)
  where mid = m
  returning true;
$$;
revoke all on function mkt_wa_reaccion(text, text, text, text) from public, anon, authenticated;

-- Resumen IA de cada conversación con mensajes nuevos, cada noche (00:00-04:00 UTC, de 5 en 5 minutos, unas pocas por llamada).
select cron.unschedule('mkt-resumen-noche') where exists (select 1 from cron.job where jobname = 'mkt-resumen-noche');
select cron.schedule('mkt-resumen-noche', '*/5 0-3 * * *', $$select net.http_post(url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-wa-webhook?accion=resumen_noche', headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')), body := '{}'::jsonb, timeout_milliseconds := 60000)$$);
