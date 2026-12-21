-- Apartado Anuncios: cada anuncio de Meta con su campaña, conjunto, creatividad y cifras por día, para gestionarlos,
-- asociarlos a un embudo y ver los ganadores (también los ya apagados). Lo rellena la función mkt-anuncios (cron cada hora).
-- Solo crea tablas, funciones y un cron: no borra nada.

create table if not exists public.mkt_anuncios (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  ad_id text not null,
  cuenta text not null,
  nombre text not null default '',
  estado text,                 -- ACTIVE, PAUSED… (el que pones tú)
  estado_real text,            -- effective_status (lo que hace de verdad: CAMPAIGN_PAUSED, ADSET_PAUSED…)
  campana_id text, campana text, campana_estado text, objetivo text,
  conjunto_id text, conjunto text, conjunto_estado text,
  presupuesto_diario numeric,  -- € al día (del conjunto o, si es CBO, de la campaña)
  presupuesto_de text,         -- 'conjunto' | 'campana'
  miniatura text, imagen text, titulo text, texto text, url_destino text, video_id text, permalink text,
  creado_at timestamptz,
  primer_dia date, ultimo_dia date, -- primer y último día con gasto (= cuándo se encendió y se apagó)
  gasto_total numeric not null default 0,
  embudo_id uuid references public.mkt_embudos(id) on delete set null, -- puesto a mano (manda sobre lo automático)
  destino text,                -- 'instagram' puesto a mano
  angulo text,                 -- ángulo puesto a mano (si no, se saca del nombre)
  nota text,
  actualizado timestamptz not null default now(),
  primary key (empresa_id, ad_id)
);
create index if not exists mkt_anuncios_nombre on public.mkt_anuncios (empresa_id, nombre);

create table if not exists public.mkt_anuncios_dia (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  ad_id text not null,
  fecha date not null,
  gasto numeric not null default 0,
  impresiones bigint not null default 0,
  alcance bigint not null default 0,
  clics bigint not null default 0,          -- clics en el enlace
  visitas_landing bigint not null default 0,
  registros bigint not null default 0,      -- registro completado / lead del píxel
  seguidores bigint not null default 0,     -- seguidores de Instagram (si Meta lo da)
  conversaciones bigint not null default 0, -- conversaciones de mensajes iniciadas
  acciones jsonb not null default '{}',     -- el resto de acciones, tal cual
  primary key (empresa_id, ad_id, fecha)
);
create index if not exists mkt_anuncios_dia_fecha on public.mkt_anuncios_dia (empresa_id, fecha);

alter table public.mkt_anuncios enable row level security;
alter table public.mkt_anuncios_dia enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'mkt_anuncios' and policyname = 'leer') then
    create policy leer on public.mkt_anuncios for select to authenticated using (public.mkt_es_miembro(empresa_id));
    -- Solo se cambian a mano el embudo, el destino, el ángulo y la nota (lo demás lo pone la función).
    create policy editar on public.mkt_anuncios for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'mkt_anuncios_dia' and policyname = 'leer') then
    create policy leer on public.mkt_anuncios_dia for select to authenticated using (public.mkt_es_miembro(empresa_id));
  end if;
end $$;
revoke update on public.mkt_anuncios from authenticated;
grant update (embudo_id, destino, angulo, nota) on public.mkt_anuncios to authenticated;

-- Cifras de Meta de cada anuncio en un periodo (para la vista de campañas).
create or replace function public.mkt_anuncios_meta(eid uuid, desde date, hasta date)
returns table (ad_id text, gasto numeric, impresiones bigint, alcance bigint, clics bigint, visitas_landing bigint, registros_meta bigint,
  seguidores bigint, conversaciones bigint, dias int)
language sql stable security definer set search_path = public as $$
  select d.ad_id, sum(d.gasto), sum(d.impresiones)::bigint, sum(d.alcance)::bigint, sum(d.clics)::bigint, sum(d.visitas_landing)::bigint,
    sum(d.registros)::bigint, sum(d.seguidores)::bigint, sum(d.conversaciones)::bigint, (count(*) filter (where d.gasto > 0))::int
  from mkt_anuncios_dia d
  where public.mkt_es_miembro(eid) and d.empresa_id = eid and d.fecha between desde and hasta
  group by d.ad_id;
$$;
revoke all on function public.mkt_anuncios_meta(uuid, date, date) from public, anon;
grant execute on function public.mkt_anuncios_meta(uuid, date, date) to authenticated;

-- Resultados de cada creatividad (anuncios con el mismo nombre, aunque estén en varios conjuntos) en un periodo, juntando
-- Meta con lo que pasa después en la app: registros (formulario de GoHighLevel, por el nombre del anuncio que llega en la UTM),
-- agendas, llamadas hechas y ventas (personas del CRM cuyo anuncio es este) e importe vendido.
create or replace function public.mkt_anuncios_resultados(eid uuid, desde date, hasta date)
returns table (clave text, leads bigint, agendas bigint, realizadas bigint, ventas bigint, importe numeric)
language sql stable security definer set search_path = public as $$
  with l as (
    select lower(trim(g.anuncio)) n, count(distinct g.contact_id)::bigint leads
    from mkt_ghl_envios g where public.mkt_es_miembro(eid) and g.empresa_id = eid and not g.prueba and g.anuncio is not null
      and (g.at at time zone 'Europe/Madrid')::date between desde and hasta group by 1
  ),
  p as (
    select lower(trim(pe.anuncio)) n,
      (count(*) filter (where pe.llamada_at is not null or pe.etapa = 'agendada'))::bigint agendas,
      (count(*) filter (where pe.venta_at is not null or lower(coalesce(pe.llamada_estado, '')) in ('realizada', 'cerrada', 'no cualifica', 'realizada y no cualifica')))::bigint realizadas,
      (count(*) filter (where pe.venta_at is not null))::bigint ventas,
      coalesce(sum(pe.importe) filter (where pe.venta_at is not null), 0) importe
    from mkt_personas pe where public.mkt_es_miembro(eid) and pe.empresa_id = eid and nullif(trim(pe.anuncio), '') is not null
      and (coalesce(pe.venta_at, pe.llamada_at, pe.primer_at) at time zone 'Europe/Madrid')::date between desde and hasta group by 1
  )
  select coalesce(l.n, p.n), coalesce(l.leads, 0), coalesce(p.agendas, 0), coalesce(p.realizadas, 0), coalesce(p.ventas, 0), coalesce(p.importe, 0)
  from l full join p on p.n = l.n;
$$;
revoke all on function public.mkt_anuncios_resultados(uuid, date, date) from public, anon;
grant execute on function public.mkt_anuncios_resultados(uuid, date, date) to authenticated;

-- Personas (clientes y leads) que vienen de un anuncio, para verlas al pulsarlo.
create or replace function public.mkt_anuncio_personas(eid uuid, nombre text)
returns table (id uuid, nombre text, etapa text, primer_at timestamptz, llamada_at timestamptz, venta_at timestamptz, importe numeric)
language sql stable security definer set search_path = public as $$
  select pe.id, pe.nombre, pe.etapa, pe.primer_at, pe.llamada_at, pe.venta_at, pe.importe
  from mkt_personas pe
  where public.mkt_es_miembro(eid) and pe.empresa_id = eid and lower(trim(pe.anuncio)) = lower(trim(mkt_anuncio_personas.nombre))
  order by pe.venta_at desc nulls last, pe.llamada_at desc nulls last, pe.primer_at desc
  limit 500;
$$;
revoke all on function public.mkt_anuncio_personas(uuid, text) from public, anon;
grant execute on function public.mkt_anuncio_personas(uuid, text) to authenticated;

-- Primer y último día con gasto y gasto total de cada anuncio (lo llama la función tras leer Meta).
create or replace function public.mkt_anuncios_fechas(eid uuid)
returns void language sql security definer set search_path = public as $$
  update mkt_anuncios a set primer_dia = d.p, ultimo_dia = d.u, gasto_total = d.g
  from (select ad_id, min(fecha) filter (where gasto > 0) p, max(fecha) filter (where gasto > 0) u, coalesce(sum(gasto), 0) g
        from mkt_anuncios_dia where empresa_id = eid group by ad_id) d
  where a.empresa_id = eid and a.ad_id = d.ad_id
    and (a.primer_dia, a.ultimo_dia, a.gasto_total) is distinct from (d.p, d.u, d.g);
$$;
revoke all on function public.mkt_anuncios_fechas(uuid) from public, anon, authenticated;

-- Lanzar la lectura desde la app (botón «Actualizar») o desde el cron.
create or replace function public.mkt_anuncios_lanzar(eid uuid default null, dias int default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  if auth.uid() is not null and (eid is null or not public.mkt_es_miembro(eid)) then raise exception 'sin permiso'; end if;
  select valor into k from public.mkt_config where clave = 'sync_key';
  perform net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-anuncios?accion=sync'
      || case when eid is not null then '&empresa=' || eid::text else '' end
      || case when dias is not null then '&dias=' || dias::text else '' end,
    headers := jsonb_build_object('x-sync-key', k, 'content-type', 'application/json'),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
end $$;
revoke all on function public.mkt_anuncios_lanzar(uuid, int) from public, anon;
grant execute on function public.mkt_anuncios_lanzar(uuid, int) to authenticated;

do $$ begin
  if not exists (select 1 from cron.job where jobname = 'mkt-anuncios') then
    perform cron.schedule('mkt-anuncios', '23 * * * *', $c$select public.mkt_anuncios_lanzar()$c$);
  end if;
end $$;
