-- Agenda de Ventas: equipo (closers/setters), formularios con reglas de cualificación, agendas por fuente y citas.
-- (Aplicada en Supabase como migraciones mkt_agenda y mkt_agenda_google.)
create table public.mkt_equipo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  email text,
  user_id uuid,
  roles text[] not null default '{closer}',
  zona text not null default 'Europe/Madrid',
  horario jsonb not null default '{"1":[["09:00","20:00"]],"2":[["09:00","20:00"]],"3":[["09:00","20:00"]],"4":[["09:00","20:00"]],"5":[["09:00","20:00"]]}',
  excepciones jsonb not null default '[]',
  google jsonb not null default '{}',
  activo boolean not null default true,
  orden int not null default 0,
  token_google uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now()
);
create table public.mkt_formularios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  preguntas jsonb not null default '[]',
  ajustes jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table public.mkt_agendas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  slug text not null unique,
  fuente text not null default 'organico',
  descripcion text not null default '',
  activo boolean not null default true,
  duracion_min int not null default 60,
  intervalo_min int not null default 90,
  antelacion_h numeric not null default 18,
  ventana_dias int not null default 3,
  solo_dias_disponibles boolean not null default true,
  por_hueco int not null default 1,
  reparto text not null default 'disponibilidad',
  miembros jsonb not null default '[]',
  formulario_id uuid references public.mkt_formularios(id) on delete set null,
  setter text,
  recordatorios jsonb not null default '[]',
  gracias jsonb not null default '{}',
  pago jsonb not null default '{}',
  color text,
  orden int not null default 0,
  created_at timestamptz not null default now()
);
create table public.mkt_citas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  agenda_id uuid references public.mkt_agendas(id) on delete set null,
  equipo_id uuid references public.mkt_equipo(id) on delete set null,
  inicio timestamptz not null,
  fin timestamptz not null,
  estado text not null default 'agendada',
  cualifica boolean,
  motivos text[] not null default '{}',
  nombre text, email text, telefono text, instagram text,
  respuestas jsonb not null default '[]',
  atribucion jsonb not null default '{}',
  setter text,
  google_event_id text, meet_url text,
  token uuid not null default gen_random_uuid(),
  reagendada_de uuid references public.mkt_citas(id) on delete set null,
  avisos jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.mkt_citas (empresa_id, inicio);
create index on public.mkt_citas (equipo_id, inicio);

alter table public.mkt_equipo enable row level security;
alter table public.mkt_formularios enable row level security;
alter table public.mkt_agendas enable row level security;
alter table public.mkt_citas enable row level security;
do $$ declare t text; begin
  foreach t in array array['mkt_equipo','mkt_formularios','mkt_agendas','mkt_citas'] loop
    execute format('create policy "leer %1$s" on public.%1$s for select using (public.mkt_es_miembro(empresa_id))', t);
    execute format('create policy "crear %1$s" on public.%1$s for insert with check (public.mkt_es_miembro(empresa_id, true))', t);
    execute format('create policy "editar %1$s" on public.%1$s for update using (public.mkt_es_miembro(empresa_id, true))', t);
    execute format('create policy "borrar %1$s" on public.%1$s for delete using (public.mkt_es_miembro(empresa_id, true))', t);
  end loop;
end $$;

-- Conectar el Google Calendar de un closer con un enlace (sin cuenta en la app).
alter table public.mkt_oauth_estados alter column user_id drop not null;

-- 2026-12-10: fecha de actualización de cada calendario (columna de la lista, como en GHL).
alter table public.mkt_agendas add column if not exists updated_at timestamptz not null default now();

-- 2026-12-10: varios enlaces por calendario (cada uno cambia closers, días vista, setter…).
alter table public.mkt_agendas add column if not exists enlaces jsonb not null default '[]'::jsonb;
alter table public.mkt_citas add column if not exists enlace text;
create index if not exists mkt_agendas_enlaces_idx on public.mkt_agendas using gin (enlaces jsonb_path_ops);

-- Acceso del equipo con su usuario y «Mi agenda» (aplicada como migración mkt_equipo_acceso).
-- Ver trigger mkt_equipo_invitar, mkt_unirme (enlaza mkt_equipo.user_id), rpc mkt_mi_disponibilidad y mkt_mi_cita.
