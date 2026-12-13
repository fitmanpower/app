-- Canal de avisos al instante de Google Calendar por persona del equipo (lo gestiona mkt-conexiones).
alter table public.mkt_equipo add column if not exists gcal_aviso jsonb;
