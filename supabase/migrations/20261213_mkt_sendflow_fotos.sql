-- Foto horaria de Sendflow por edición (para cortar salidas a la hora de cada clase)
create table if not exists public.mkt_sendflow_fotos (
  edicion_id uuid not null references public.mkt_embudo_ediciones(id) on delete cascade,
  at timestamptz not null,
  entradas int,
  salidas int,
  clics int,
  primary key (edicion_id, at)
);
alter table public.mkt_sendflow_fotos enable row level security;
