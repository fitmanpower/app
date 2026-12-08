-- Aplicado vía MCP como: mkt_enable_pg_net_cron, mkt_instagram_sync, mkt_config_sync_key, mkt_ig_sync_cron
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.mkt_ig_cuentas (
  ig_user_id text primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  username text, seguidores integer, publicaciones integer,
  activa boolean not null default true, ultima_sync timestamptz, ultimo_error text
);
create table if not exists public.mkt_ig_media (
  ig_media_id text primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  ig_user_id text not null references public.mkt_ig_cuentas(ig_user_id) on delete cascade,
  tipo text, media_type text, shortcode text, permalink text, caption text, thumbnail_url text, publicado timestamptz,
  alcance integer, visualizaciones integer, me_gusta integer, comentarios integer,
  guardados integer, compartidos integer, interacciones integer,
  seguidores integer, visitas_perfil integer, respuestas integer,
  tiempo_medio_ms integer, tasa_salto numeric, metricas jsonb, pieza_id text, actualizado timestamptz default now()
);
create index if not exists mkt_ig_media_emp_pub on public.mkt_ig_media(empresa_id, publicado desc);
create table if not exists public.mkt_ig_seguidores_dia (
  ig_user_id text not null references public.mkt_ig_cuentas(ig_user_id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  fecha date not null, seguidores integer, primary key (ig_user_id, fecha)
);
alter table public.mkt_ig_cuentas enable row level security;
alter table public.mkt_ig_media enable row level security;
alter table public.mkt_ig_seguidores_dia enable row level security;
create policy mkt_ig_cuentas_sel on public.mkt_ig_cuentas for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy mkt_ig_media_sel on public.mkt_ig_media for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy mkt_ig_seg_sel on public.mkt_ig_seguidores_dia for select to authenticated using (public.mkt_es_miembro(empresa_id));
insert into public.mkt_ig_cuentas (ig_user_id, empresa_id, username)
select '17841401877045426', id, 'fitmanpower' from public.mkt_empresas where nombre='FitManpower' on conflict do nothing;

-- Clave aleatoria para proteger la función (sin políticas: solo service role / postgres la leen)
create table if not exists public.mkt_config (clave text primary key, valor text not null);
alter table public.mkt_config enable row level security;
revoke all on public.mkt_config from anon, authenticated;
insert into public.mkt_config values ('sync_key', encode(extensions.gen_random_bytes(32),'hex')) on conflict do nothing;

create or replace function public.mkt_ig_lanzar_sync(modo text default 'nuevos') returns bigint
language sql security definer set search_path = public, extensions as $$
  select net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-ig-sync?modo=' || modo,
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
$$;
revoke execute on function public.mkt_ig_lanzar_sync(text) from public, anon, authenticated;
select cron.schedule('mkt-ig-nuevos', '*/15 * * * *', $$select public.mkt_ig_lanzar_sync('nuevos')$$);
select cron.schedule('mkt-ig-completo', '7 * * * *', $$select public.mkt_ig_lanzar_sync('completo')$$);
