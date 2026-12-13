-- Foto diaria del grupo de WhatsApp de cada edición de un embudo.
-- La rellena mkt-embudo-sync desde Sendflow (fuente 'sendflow'); también se puede escribir por la API (fuente 'api' u otra),
-- y esas filas no las pisa la sincronización.
create table if not exists public.mkt_wa_dia (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  edicion_id uuid not null references public.mkt_embudo_ediciones(id) on delete cascade,
  fecha date not null,
  entradas int,          -- personas que entran ese día
  salidas int,           -- personas que salen ese día
  miembros int,          -- miembros al final del día (acumulado entradas − salidas)
  fuente text not null default 'api',
  updated_at timestamptz not null default now(),
  primary key (edicion_id, fecha)
);
alter table public.mkt_wa_dia enable row level security;
create policy mkt_wa_dia_leer on public.mkt_wa_dia for select to authenticated using (public.mkt_es_miembro(empresa_id));
