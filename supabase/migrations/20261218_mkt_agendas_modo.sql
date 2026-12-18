-- Tipo de agendamiento del calendario: individual, rotativo (round robin), colectivo (todos a la vez) o grupal (varios leads por hora).
alter table public.mkt_agendas
  add column if not exists modo text check (modo in ('individual', 'rotativo', 'colectivo', 'grupal'));
