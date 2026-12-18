-- Calendarios › Notificaciones y prellamada: automatizaciones por pasos (mensajes, esperas, ramas, estado, notas).
-- mkt_agendas.flujos: los flujos de cada calendario (ver Flujo en src/ventas/logica.ts).
-- mkt_flujo_ejec: cada flujo en marcha para una llamada, con el paso en el que va (ruta) y cuándo le toca (proxima_at).
-- El cron de recordatorios de mkt-agenda (cada 5 min) hace avanzar las que toquen.
alter table public.mkt_agendas add column if not exists flujos jsonb not null default '[]'::jsonb;

create table if not exists public.mkt_flujo_ejec (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  cita_id uuid references public.mkt_citas(id) on delete cascade,
  agenda_id uuid,
  flujo_id text not null,
  flujo_nombre text,
  disparador text not null,
  ruta jsonb not null default '[0]'::jsonb,
  proxima_at timestamptz not null default now(),
  inicio_at timestamptz not null default now(),
  estado text not null default 'activa',
  motivo text,
  log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists mkt_flujo_ejec_toca on public.mkt_flujo_ejec (estado, proxima_at);
create index if not exists mkt_flujo_ejec_cita on public.mkt_flujo_ejec (cita_id);
create index if not exists mkt_flujo_ejec_agenda on public.mkt_flujo_ejec (agenda_id, created_at desc);

alter table public.mkt_flujo_ejec enable row level security;
drop policy if exists eq_leer on public.mkt_flujo_ejec;
create policy eq_leer on public.mkt_flujo_ejec for select to authenticated using (empresa_id in (select mkt_mis_empresas()));
-- Parar a mano un flujo en marcha desde la app.
drop policy if exists eq_parar on public.mkt_flujo_ejec;
create policy eq_parar on public.mkt_flujo_ejec for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
