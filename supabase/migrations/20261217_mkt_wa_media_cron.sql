-- Copia de archivos de WhatsApp a Storage (mkt-wa-webhook?accion=guardar_media) sin atascarse.
-- Cada llamada tiene 2 s de CPU; si se pasa, la cortan entera (HTTP 546) justo en el archivo que estaba copiando,
-- que es el primero pendiente de la siguiente tanda. Ese archivo se aparta (media_falla = 1970-01-01) y la copia sigue.
-- Cuando no queda nada más, los apartados vuelven a la cola una vez; si vuelven a cortar, quedan en 1970-01-02.
create or replace function public.mkt_wa_media_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare
  ult bigint := nullif((select valor from mkt_config where clave = 'wa_media_req'), '')::bigint;
  st int;
  vuelta2 boolean := coalesce((select valor from mkt_config where clave = 'wa_media_modo'), '') = '2';
  primero text;
  req bigint;
begin
  if ult is not null then
    select status_code into st from net._http_response where id = ult;
    if st is null and exists (select 1 from net.http_request_queue where id = ult) then return; end if; -- aún en marcha
    if st = 546 then
      select mid into primero from mkt_mensajes
       where adjunto like 'evo:%' and borrado_at is null and media_falla is null order by at desc limit 1;
      update mkt_mensajes set media_falla = case when vuelta2 then '1970-01-02T00:00:00Z'::timestamptz else '1970-01-01T00:00:00Z'::timestamptz end
       where mid = primero;
    end if;
  end if;
  if not exists (select 1 from mkt_mensajes where adjunto like 'evo:%' and borrado_at is null and media_falla is null) then
    -- Segunda vuelta de los apartados (de uno en uno, que cada uno tenga la llamada para él solo).
    update mkt_mensajes set media_falla = null
     where mid = (select mid from mkt_mensajes where adjunto like 'evo:%' and borrado_at is null
                   and media_falla = '1970-01-01T00:00:00Z' order by at desc limit 1);
    if not found then return; end if;
    vuelta2 := true;
  else
    vuelta2 := false;
  end if;
  insert into mkt_config (clave, valor) values ('wa_media_modo', case when vuelta2 then '2' else '1' end)
    on conflict (clave) do update set valor = excluded.valor;
  req := net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-wa-webhook?accion=guardar_media',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
  insert into mkt_config (clave, valor) values ('wa_media_req', req::text)
    on conflict (clave) do update set valor = excluded.valor;
end $$;
revoke all on function public.mkt_wa_media_tick() from public, anon, authenticated;

select cron.unschedule('mkt-wa-media') where exists (select 1 from cron.job where jobname = 'mkt-wa-media');
select cron.schedule('mkt-wa-media', '* * * * *', 'select public.mkt_wa_media_tick()');
