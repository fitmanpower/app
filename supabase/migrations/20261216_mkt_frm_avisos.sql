-- Formularios propios: registro de las tareas automáticas (emails y WhatsApp) que se mandaron con cada respuesta.
alter table public.mkt_frm_respuestas add column if not exists avisos jsonb not null default '[]'::jsonb;
