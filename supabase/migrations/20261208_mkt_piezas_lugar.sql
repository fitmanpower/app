-- Dónde se graba cada pieza (sale en el calendario).
alter table public.mkt_piezas add column if not exists lugar text;
