-- IA por tarea sin cortes (supabase/functions/_compartido/ia.ts).

-- IAs apartadas un rato: sin cupo, sin saldo, caídas o con la clave mal. clave = «proveedor» o «proveedor/modelo».
create table if not exists public.mkt_ia_pausas (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  clave text not null,
  hasta timestamptz not null,
  motivo text,
  primary key (empresa_id, clave)
);
alter table public.mkt_ia_pausas enable row level security;
create policy "ver pausas de ia" on public.mkt_ia_pausas for select to authenticated using (public.mkt_es_miembro(empresa_id));

-- Cada intento con una IA. proveedor «ninguna» = no pudo ninguna. No guarda nada de lo que se pregunta ni se responde.
create table if not exists public.mkt_ia_uso (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  at timestamptz not null default now(),
  tarea text not null,
  proveedor text not null,
  modelo text not null default '',
  ok boolean not null,
  error text,
  ms integer,
  entrada integer,
  salida integer,
  segundos integer
);
create index if not exists mkt_ia_uso_empresa_at on public.mkt_ia_uso (empresa_id, at desc);
alter table public.mkt_ia_uso enable row level security;

-- Notas de voz que fallan por ellas mismas: cuándo volver a probar.
create table if not exists public.mkt_ia_cola (
  mid text primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  intentos integer not null default 0,
  proximo timestamptz not null default now(),
  error text,
  updated_at timestamptz not null default now()
);
alter table public.mkt_ia_cola enable row level security;

-- Resumen de las últimas 24 h para Configuración › Conexiones.
create or replace function public.mkt_ia_resumen(eid uuid)
returns table (tarea text, proveedor text, bien bigint, mal bigint)
language sql stable security definer set search_path = public as $$
  select u.tarea, u.proveedor, count(*) filter (where u.ok), count(*) filter (where not u.ok)
  from public.mkt_ia_uso u
  where u.empresa_id = eid and u.at > now() - interval '24 hours' and public.mkt_es_miembro(eid)
  group by 1, 2;
$$;
revoke all on function public.mkt_ia_resumen(uuid) from public, anon;
grant execute on function public.mkt_ia_resumen(uuid) to authenticated;

-- Cada 5 minutos: notas de voz de WhatsApp que se quedaron sin texto (últimos 7 días).
select cron.schedule('mkt-ia-pendientes', '1-59/5 * * * *', $$select net.http_post(
  url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-wa-webhook?accion=ia_pendientes',
  headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
  body := '{}'::jsonb, timeout_milliseconds := 150000)$$);
-- El registro se guarda 60 días.
select cron.schedule('mkt-ia-limpiar', '20 4 * * *', $$delete from public.mkt_ia_uso where at < now() - interval '60 days'$$);
