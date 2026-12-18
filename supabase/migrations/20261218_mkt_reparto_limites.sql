-- Personal: reparto por cualificación y máximo de llamadas al día.
alter table public.mkt_agendas add column if not exists reparto_cfg jsonb;
alter table public.mkt_equipo add column if not exists max_llamadas_dia int check (max_llamadas_dia is null or max_llamadas_dia > 0);
