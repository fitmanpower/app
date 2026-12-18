-- WhatsApp: que nada se pierda al desvincular o quitar un número.
--  · Los archivos (fotos, audios, vídeos, documentos) se copian a Storage al llegar; los antiguos los copia un cron por tandas.
--    mkt_mensajes.media_falla = el servidor ya no tenía el archivo (no se reintenta).
--  · mkt_wa_numeros_hist recuerda el uso (setting, closer, soporte) de cada número aunque se quite de Conexiones,
--    para que sus mensajes sigan en el apartado correcto (los de un closer no pasan a Setting).

alter table public.mkt_mensajes add column if not exists media_falla timestamptz;
create index if not exists mkt_mensajes_media_pendiente on public.mkt_mensajes (at desc) where adjunto like 'evo:%' and media_falla is null;

create table if not exists public.mkt_wa_numeros_hist (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  numero text not null,                 -- herramienta «wa_…» (= mkt_mensajes.numero)
  uso text not null default 'setting',
  equipo_id text,
  nombre text,
  baja_at timestamptz,                  -- cuándo se quitó de Conexiones (null = sigue conectado)
  primary key (empresa_id, numero)
);
alter table public.mkt_wa_numeros_hist enable row level security; -- solo se lee por las funciones

create or replace function public.mkt_wa_numeros_hist_guardar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.herramienta like 'wa\_%' then
      update mkt_wa_numeros_hist set baja_at = now() where empresa_id = old.empresa_id and numero = old.herramienta;
    end if;
    return old;
  end if;
  if new.herramienta like 'wa\_%' then
    insert into mkt_wa_numeros_hist (empresa_id, numero, uso, equipo_id, nombre, baja_at)
    values (new.empresa_id, new.herramienta, coalesce(nullif(new.datos->>'uso', ''), 'setting'), nullif(new.datos->>'equipo_id', ''), nullif(new.datos->>'nombre', ''), null)
    on conflict (empresa_id, numero) do update set uso = excluded.uso, equipo_id = excluded.equipo_id, nombre = coalesce(excluded.nombre, mkt_wa_numeros_hist.nombre), baja_at = null;
  end if;
  return new;
end $$;
drop trigger if exists zz_mkt_wa_numeros_hist on public.mkt_credenciales;
create trigger zz_mkt_wa_numeros_hist after insert or update or delete on public.mkt_credenciales
  for each row execute function public.mkt_wa_numeros_hist_guardar();

-- Números que ya existen.
insert into public.mkt_wa_numeros_hist (empresa_id, numero, uso, equipo_id, nombre)
select empresa_id, herramienta, coalesce(nullif(datos->>'uso', ''), 'setting'), nullif(datos->>'equipo_id', ''), nullif(datos->>'nombre', '')
  from public.mkt_credenciales where herramienta like 'wa\_%'
on conflict (empresa_id, numero) do nothing;

-- Números de cada apartado, también los ya quitados (para filtrar sus mensajes igual que cuando estaban).
create or replace function public.mkt_wa_numeros_uso(eid uuid)
returns table (numero text, uso text, equipo_id text, principal boolean)
language sql stable security definer set search_path = public as $$
  select herramienta, coalesce(nullif(datos->>'uso', ''), 'setting'), nullif(datos->>'equipo_id', ''), coalesce(datos->>'principal', '') <> ''
  from mkt_credenciales
  where empresa_id = eid and herramienta like 'wa\_%' and mkt_es_miembro(eid)
  union all
  select h.numero, h.uso, h.equipo_id, false
  from mkt_wa_numeros_hist h
  where h.empresa_id = eid and h.baja_at is not null and mkt_es_miembro(eid)
    and not exists (select 1 from mkt_credenciales c where c.empresa_id = eid and c.herramienta = h.numero);
$$;
revoke all on function public.mkt_wa_numeros_uso(uuid) from public, anon;
grant execute on function public.mkt_wa_numeros_uso(uuid) to authenticated;

-- Cron: copia los archivos antiguos que solo están en el servidor (cada 3 min; cuando no queda nada no hace nada).
select cron.unschedule('mkt-wa-media') where exists (select 1 from cron.job where jobname = 'mkt-wa-media');
select cron.schedule('mkt-wa-media', '*/3 * * * *', $c$
  select net.http_post(url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-wa-webhook?accion=guardar_media',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000)
  where exists (select 1 from public.mkt_mensajes where adjunto like 'evo:%' and media_falla is null and borrado_at is null limit 1)
$c$);
