-- Contador propio de las páginas de los embudos (edge fn mkt-contador).
create table if not exists public.mkt_pagina_eventos (
  id bigserial primary key,
  empresa_id uuid not null,
  embudo_id uuid not null references public.mkt_embudos(id) on delete cascade,
  tipo text not null check (tipo in ('visita','registro')),
  visitante text not null,
  dia date not null default (now() at time zone 'Europe/Madrid')::date,
  at timestamptz not null default now(),
  pagina text,
  utm text,
  unique (embudo_id, tipo, visitante, dia)
);
create index if not exists mkt_pagina_eventos_q on public.mkt_pagina_eventos (embudo_id, tipo, dia);
alter table public.mkt_pagina_eventos enable row level security;
create policy mkt_pagina_eventos_leer on public.mkt_pagina_eventos for select using (public.mkt_es_miembro(empresa_id));
