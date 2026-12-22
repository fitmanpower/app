-- Comentarios de quien ve la grabación por el enlace público (sin cuenta): los guarda la función mkt-pantallas.
alter table public.mkt_pan_comentarios alter column user_id drop not null;
alter table public.mkt_pan_comentarios add column if not exists externo boolean not null default false;
