-- Formularios propios: intentos de la evaluación con IA automática, para repescar las que se quedaron sin nota sin repetirlas sin fin.
alter table public.mkt_frm_respuestas add column if not exists ia_intentos smallint not null default 0;
comment on column public.mkt_frm_respuestas.ia_intentos is 'Intentos fallidos de la repesca de la evaluación con IA (máximo 3). No cuenta cuando la IA está sin cupo.';
