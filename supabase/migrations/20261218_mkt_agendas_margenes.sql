-- Reglas de reserva: tiempo libre antes y después de cada llamada (minutos).
alter table public.mkt_agendas
  add column if not exists margen_antes_min int not null default 0 check (margen_antes_min >= 0),
  add column if not exists margen_despues_min int not null default 0 check (margen_despues_min >= 0);
