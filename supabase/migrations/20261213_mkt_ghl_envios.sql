-- Envíos de formularios de GoHighLevel (sin datos personales: solo ids, fecha y atribución). Los copia mkt-ghl-envios.
create table if not exists public.mkt_ghl_envios (
  id text primary key,
  empresa_id uuid not null,
  form_id text not null,
  contact_id text,
  at timestamptz not null,
  campana text, anuncio text, conjunto text, pagina text,
  prueba boolean not null default false
);
create index if not exists mkt_ghl_envios_q on public.mkt_ghl_envios (form_id, at);
alter table public.mkt_ghl_envios enable row level security;
create policy mkt_ghl_envios_leer on public.mkt_ghl_envios for select using (public.mkt_es_miembro(empresa_id));

create table if not exists public.mkt_ghl_sync (
  form_id text primary key,
  empresa_id uuid not null,
  bf_hasta date,
  bf_min date,
  at timestamptz
);
alter table public.mkt_ghl_sync enable row level security;

create table if not exists public.mkt_embudo_diario (
  edicion_id uuid not null references public.mkt_embudo_ediciones(id) on delete cascade,
  dia date not null,
  gasto numeric, registros_pixel numeric,
  at timestamptz default now(),
  primary key (edicion_id, dia)
);
alter table public.mkt_embudo_diario enable row level security;
create policy mkt_embudo_diario_leer on public.mkt_embudo_diario for select using (exists (select 1 from public.mkt_embudo_ediciones e where e.id = edicion_id and public.mkt_es_miembro(e.empresa_id)));

alter table public.mkt_embudo_ediciones add column if not exists inicio_hora time, add column if not exists fin_hora time;

create or replace function public.mkt_ventana(e public.mkt_embudo_ediciones, out desde timestamptz, out hasta timestamptz)
language sql stable as $$
  select ((coalesce(e.inicio, e.fecha_clave)::timestamp + coalesce(e.inicio_hora, '00:00')) at time zone 'Europe/Madrid'),
         case when e.fin_hora is not null then ((coalesce(e.fin, e.fecha_clave)::timestamp + e.fin_hora) at time zone 'Europe/Madrid')
              else ((coalesce(e.fin, e.fecha_clave, (now() at time zone 'Europe/Madrid')::date)::timestamp + interval '1 day') at time zone 'Europe/Madrid') end
$$;

create or replace function public.mkt_ghl_leads(p_edicion uuid, p_form text)
returns integer language sql stable security definer set search_path = public as $$
  select count(distinct coalesce(g.contact_id, g.id))::int
  from mkt_embudo_ediciones e, lateral mkt_ventana(e) v, mkt_ghl_envios g
  where e.id = p_edicion and g.form_id = p_form and not g.prueba and g.at >= v.desde and g.at < v.hasta
$$;
revoke all on function public.mkt_ghl_leads(uuid, text) from public, anon, authenticated;

create or replace function public.mkt_edicion_diario(p_edicion uuid)
returns table (dia date, nuevos int, acumulado int, registros_pixel numeric, gasto numeric)
language sql stable security definer set search_path = public as $$
  with e as (select ed.*, v.desde, v.hasta, coalesce(ed.cfg->'ghl'->>'form', emb.cfg->'ghl'->>'form') form
             from mkt_embudo_ediciones ed join mkt_embudos emb on emb.id = ed.embudo_id, lateral mkt_ventana(ed) v
             where ed.id = p_edicion and mkt_es_miembro(ed.empresa_id)),
  primeros as (select coalesce(g.contact_id, g.id) c, min(g.at) at from mkt_ghl_envios g, e
               where g.form_id = e.form and not g.prueba and g.at >= e.desde and g.at < e.hasta group by 1),
  dias as (select generate_series((select (desde at time zone 'Europe/Madrid')::date from e),
                                  (select ((least(hasta, now()) - interval '1 second') at time zone 'Europe/Madrid')::date from e), interval '1 day')::date dia),
  n as (select (at at time zone 'Europe/Madrid')::date dia, count(*)::int n from primeros group by 1)
  select d.dia, coalesce(n.n, 0), (sum(coalesce(n.n, 0)) over (order by d.dia))::int, x.registros_pixel, x.gasto
  from dias d left join n on n.dia = d.dia left join mkt_embudo_diario x on x.edicion_id = p_edicion and x.dia = d.dia
  order by d.dia
$$;
grant execute on function public.mkt_edicion_diario(uuid) to authenticated;
-- Cron: 'mkt-ghl-envios' a los minutos 12,27,42,57 (antes de mkt-embudo-sync, minuto 17).
