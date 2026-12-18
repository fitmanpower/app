-- Enlace personal de reserva por lead, creado desde su chat (Conversaciones › 📅).
-- /r/<calendario>?l=<codigo>: la página rellena y no vuelve a pedir lo que ya sabemos del lead, deja la nota
-- «ha abierto su enlace personal» (con quién se lo mandó y por dónde) y une la reserva a su ficha.
create table if not exists public.mkt_enlaces_lead (
  codigo text primary key check (codigo ~ '^[a-z0-9]{8,24}$'),
  empresa_id uuid not null,
  persona_id uuid not null references public.mkt_personas(id) on delete cascade,
  slug text not null,
  momento text,
  canal text,
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  clics integer not null default 0,
  abierto_at timestamptz,
  cita_id uuid references public.mkt_citas(id) on delete set null
);
create index if not exists mkt_enlaces_lead_persona on public.mkt_enlaces_lead (persona_id, created_at desc);

alter table public.mkt_enlaces_lead enable row level security;
drop policy if exists eq_leer on public.mkt_enlaces_lead;
create policy eq_leer on public.mkt_enlaces_lead for select to authenticated using (empresa_id in (select mkt_mis_empresas()));
-- Cualquiera del equipo que escribe a leads (setters incluidos) puede crear enlaces.
drop policy if exists eq_crear on public.mkt_enlaces_lead;
create policy eq_crear on public.mkt_enlaces_lead for insert to authenticated with check (public.mkt_es_miembro(empresa_id) and creado_por = auth.uid());
