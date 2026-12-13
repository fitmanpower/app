-- Nombre del evento en Google Calendar por calendario ({lead}, {calendario}, {closer}). Vacío = «Llamada FitManPower · {lead}».
alter table public.mkt_agendas add column if not exists titulo_evento text;
