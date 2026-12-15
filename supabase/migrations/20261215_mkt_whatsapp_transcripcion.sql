-- Transcripción automática (IA) de las notas de voz de WhatsApp.
alter table public.mkt_mensajes add column if not exists transcripcion text;
