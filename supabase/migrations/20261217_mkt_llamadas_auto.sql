-- Llamadas: automatizaciones configurables tras cada llamada, registro de lo que se hizo en cada grabación,
-- grabaciones de la extensión de Chrome (proveedor 'extension') y su almacén privado de audio.

create table if not exists public.mkt_llamada_automatizaciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null default 'Automatización',
  activo boolean not null default true,
  tipos text[] not null default '{}',      -- claves de mkt_llamada_tipos; vacío = todas
  cuando jsonb not null default '[]',      -- [{ campo, op, valor }]
  hacer jsonb not null default '[]',       -- [{ tipo, valor?, texto?, campo?, url?, dias?, titulo? }]
  orden int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_llamada_automatizaciones_emp on public.mkt_llamada_automatizaciones (empresa_id, orden);
alter table public.mkt_llamada_automatizaciones enable row level security;
drop policy if exists mkt_llamada_auto_ver on public.mkt_llamada_automatizaciones;
create policy mkt_llamada_auto_ver on public.mkt_llamada_automatizaciones for select using (empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists mkt_llamada_auto_admin on public.mkt_llamada_automatizaciones;
create policy mkt_llamada_auto_admin on public.mkt_llamada_automatizaciones for all using (public.mkt_es_admin(empresa_id)) with check (public.mkt_es_admin(empresa_id));

alter table public.mkt_grabaciones add column if not exists automatizaciones jsonb not null default '[]';

alter table public.mkt_grabaciones drop constraint if exists mkt_grabaciones_proveedor_check;
alter table public.mkt_grabaciones add constraint mkt_grabaciones_proveedor_check check (proveedor in ('meet', 'zoom', 'extension'));

insert into storage.buckets (id, name, public) values ('mkt-grabaciones', 'mkt-grabaciones', false) on conflict (id) do nothing;
