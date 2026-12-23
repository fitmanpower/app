-- Formularios: un formulario que solo tiene el test con IA puede sumar sus intentos a la solicitud que la persona ya envió en otro.
alter table public.mkt_frm_intentos add column if not exists origen_id uuid references public.mkt_frm_respuestas(id) on delete set null;
create index if not exists mkt_frm_intentos_origen on public.mkt_frm_intentos (origen_id) where origen_id is not null;
comment on column public.mkt_frm_intentos.origen_id is 'Respuesta de otro formulario en la que se hizo este intento (copiado aquí por email o teléfono); null = hecho en este.';
