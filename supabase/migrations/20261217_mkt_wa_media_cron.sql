-- Copia de archivos de WhatsApp: cada minuto, también los «apartados» (media_falla = 1970) que cortaron una tanda.
select cron.unschedule('mkt-wa-media') where exists (select 1 from cron.job where jobname = 'mkt-wa-media');
select cron.schedule('mkt-wa-media', '* * * * *', $c$
  select net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-wa-webhook?accion=guardar_media',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000)
  where exists (select 1 from public.mkt_mensajes where adjunto like 'evo:%' and borrado_at is null
                and (media_falla is null or media_falla = '1970-01-01T00:00:00Z') limit 1)
$c$);
