-- Peticiones precalculadas en mkt_peticiones_t (cron 'mkt-peticiones' cada 10 min, mkt_peticiones_refrescar()).
-- La vista mkt_peticiones tarda varios segundos con todo el histórico y superaba el límite de tiempo de la app.
-- mkt_peticiones_json(eid) lee de la tabla. Aplicada en Supabase el 2026-12-11.
create table if not exists public.mkt_peticiones_t as select * from public.mkt_peticiones with no data;
create index if not exists mkt_peticiones_t_emp on public.mkt_peticiones_t (empresa_id, at);
alter table public.mkt_peticiones_t enable row level security;
create policy leer on public.mkt_peticiones_t for select to authenticated using (mkt_es_miembro(empresa_id));
create table if not exists public.mkt_peticiones_estado (id int primary key default 1, refrescado timestamptz, ms int, filas int);
alter table public.mkt_peticiones_estado enable row level security;
-- mkt_peticiones_refrescar(): delete + insert desde la vista (statement_timeout 120 s), apunta tiempo y filas en mkt_peticiones_estado.
-- select cron.schedule('mkt-peticiones', '*/10 * * * *', 'select public.mkt_peticiones_refrescar()');
