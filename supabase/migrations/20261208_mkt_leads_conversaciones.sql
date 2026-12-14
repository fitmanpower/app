-- Leads que salen de las conversaciones (DM de Instagram y, más adelante, WhatsApp).
-- Una fila por conversación: de dónde vino (zona del perfil), qué pidió y hasta dónde llegó. Sin texto de mensajes.
create table if not exists public.mkt_leads (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  canal text not null,                 -- IG | WA
  conv_id text not null,
  usuario text,                        -- @usuario de Instagram o nombre de WhatsApp
  usuario_id text,
  fuente text not null,                -- zona del perfil: dm, boton, destacadas, stories, reels, enlace, bienvenida, comentarios, whatsapp, otros
  sistema text not null,               -- BIENV, INB, LM, BOTON, WA:landing…
  subtipo text not null default '',    -- palabra clave o lead magnet
  motivo text,
  excluido text,                       -- clienta, equipo, candidato/proveedor, webinar/reto
  escribio_primero boolean,
  story_id text,
  primer_at timestamptz not null,
  respuesta_at timestamptz,            -- responde a nuestra primera pregunta = conversación
  propuesta_at timestamptz,
  enlace_at timestamptz,
  agenda_aviso_at timestamptz,         -- el chat dice que ha reservado (pista; la agenda real viene del CRM)
  agenda_at timestamptz,
  venta_at timestamptz,
  importe numeric,
  ultimo_at timestamptz,
  actualizado timestamptz default now(),
  primary key (empresa_id, canal, conv_id)
);
create index if not exists mkt_leads_primer on public.mkt_leads (empresa_id, primer_at);
alter table public.mkt_leads enable row level security;
create policy mkt_leads_sel on public.mkt_leads for select to authenticated using (public.mkt_es_miembro(empresa_id));

-- Personas que no cuentan como leads (clientas, equipo). Solo la lee el script (service role).
create table if not exists public.mkt_excluidos (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  tipo text not null,                  -- ig, wa_nombre, conv_id, equipo
  valor text not null,
  primary key (empresa_id, tipo, valor)
);
alter table public.mkt_excluidos enable row level security;

-- Estado del script de conversaciones por cuenta.
create table if not exists public.mkt_conv_estado (
  ig_user_id text primary key,
  ultima_sync timestamptz,
  hist_desde timestamptz,              -- carga histórica pendiente hasta esta fecha (null = hecha)
  hist_after text,                     -- cursor de paginación de la carga histórica
  ultimo_error text,
  actualizado timestamptz default now()
);
alter table public.mkt_conv_estado enable row level security;

-- Rehace mkt_embudo_dia a partir de mkt_leads desde una fecha (hora de España).
create or replace function public.mkt_embudo_recalcular(eid uuid, desde date)
returns void language sql security definer set search_path = public as $$
  delete from mkt_embudo_dia where empresa_id = eid and fecha >= desde;
  with ev as (
    select fuente, sistema, subtipo, (primer_at at time zone 'Europe/Madrid')::date f, 1 c, 0 r, 0 p, 0 e, 0 a, 0 v, 0::numeric i from mkt_leads where empresa_id = eid and excluido is null
    union all select fuente, sistema, subtipo, (respuesta_at at time zone 'Europe/Madrid')::date, 0,1,0,0,0,0,0 from mkt_leads where empresa_id = eid and excluido is null and respuesta_at is not null
    union all select fuente, sistema, subtipo, (propuesta_at at time zone 'Europe/Madrid')::date, 0,0,1,0,0,0,0 from mkt_leads where empresa_id = eid and excluido is null and propuesta_at is not null
    union all select fuente, sistema, subtipo, (enlace_at at time zone 'Europe/Madrid')::date, 0,0,0,1,0,0,0 from mkt_leads where empresa_id = eid and excluido is null and enlace_at is not null
    union all select fuente, sistema, subtipo, (coalesce(agenda_at, agenda_aviso_at) at time zone 'Europe/Madrid')::date, 0,0,0,0,1,0,0 from mkt_leads where empresa_id = eid and excluido is null and coalesce(agenda_at, agenda_aviso_at) is not null
    union all select fuente, sistema, subtipo, (venta_at at time zone 'Europe/Madrid')::date, 0,0,0,0,0,1,coalesce(importe,0) from mkt_leads where empresa_id = eid and excluido is null and venta_at is not null
  )
  insert into mkt_embudo_dia (empresa_id, fecha, fuente, sistema, subtipo, contactos, conversaciones, propuestas, enlaces, agendas, ventas, importe)
  select eid, f, fuente, sistema, subtipo, sum(c), sum(r), sum(p), sum(e), sum(a), sum(v), sum(i)
  from ev where f >= desde group by f, fuente, sistema, subtipo;
$$;
revoke all on function public.mkt_embudo_recalcular(uuid, date) from public, anon, authenticated;

create or replace function public.mkt_conv_lanzar(modo text default 'hora') returns bigint
language sql security definer set search_path = public, extensions as $$
  select net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-conv-sync?modo=' || modo,
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
$$;
revoke execute on function public.mkt_conv_lanzar(text) from public, anon, authenticated;
select cron.schedule('mkt-conv-hora', '23 * * * *', $$select public.mkt_conv_lanzar('hora')$$);
select cron.schedule('mkt-conv-historico', '*/4 * * * *', $$select public.mkt_conv_lanzar('historico') where exists (select 1 from public.mkt_conv_estado where hist_desde is not null)$$);
