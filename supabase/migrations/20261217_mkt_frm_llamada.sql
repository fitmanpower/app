-- Formularios propios: datos de la llamada / entrevista de cada respuesta (sobre todo en contratación).
-- {estado: sin_agendar|agendada|hecha|no_vino|cancelada, fecha, nota, puntos}. Vacío = se deduce de su cita en Calendarios.
alter table public.mkt_frm_respuestas add column if not exists llamada jsonb not null default '{}'::jsonb;
