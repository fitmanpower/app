-- Formularios propios: recordatorios a quien deja el formulario a medias.
-- actividad_at = última vez que respondió algo (desde ahí cuentan las horas de cada recordatorio).
alter table public.mkt_frm_respuestas add column if not exists actividad_at timestamptz not null default now();
update public.mkt_frm_respuestas set actividad_at = updated_at where fase = 'en_curso';
create index if not exists mkt_frm_respuestas_medias on public.mkt_frm_respuestas (formulario_id, actividad_at) where fase = 'en_curso';

-- Cada 15 minutos la función mira a quién le toca un recordatorio (los registra en mkt_frm_respuestas.avisos).
select cron.schedule('mkt-frm-recordatorios', '*/15 * * * *', $$select net.http_post(
  url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-formularios?accion=recordatorios',
  headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
  body := '{}'::jsonb, timeout_milliseconds := 120000)$$);
