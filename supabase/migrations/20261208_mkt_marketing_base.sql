-- Aplicada en el proyecto CRM coach el 2026-12-08 (migración "mkt_marketing_base").
create table public.mkt_empresas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  created_at timestamptz not null default now()
);

create table public.mkt_miembros (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rol text not null default 'editor' check (rol in ('admin','editor','lector')),
  created_at timestamptz not null default now(),
  primary key (empresa_id, user_id)
);

create table public.mkt_invitaciones (
  email text primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  rol text not null default 'editor' check (rol in ('admin','editor','lector')),
  created_at timestamptz not null default now()
);

create table public.mkt_piezas (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  id text not null,
  fecha date, titulo text, tema text, formato text,
  quien text[] not null default '{}',
  cta text, guion text,
  estado text not null default 'Idea',
  link_materiales text, link_testimonio text, link_video text, notion text, portada text, video text,
  visitas numeric, visualizaciones numeric, inicios numeric, retenidas numeric, respuestas_cta numeric,
  seguidores numeric, conversaciones numeric, llamadas numeric, ventas numeric,
  fuente text,
  actualizado timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (empresa_id, id)
);
create index mkt_piezas_fecha_idx on public.mkt_piezas (empresa_id, fecha);

create table public.mkt_lead_magnets (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  id text not null,
  cta text not null,
  estado text not null default '' check (estado in ('','Listo','Por preparar','No hace falta')),
  nombre text not null default '',
  link text not null default '',
  actualizado timestamptz not null default now(),
  primary key (empresa_id, id)
);

create or replace function public.mkt_es_miembro(eid uuid, puede_editar boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.mkt_miembros m
    where m.empresa_id = eid and m.user_id = auth.uid()
      and (not puede_editar or m.rol in ('admin','editor'))
  );
$$;

create or replace function public.mkt_unirme()
returns setof uuid language plpgsql security definer set search_path = public as $$
declare e text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then return; end if;
  insert into public.mkt_miembros (empresa_id, user_id, rol)
    select i.empresa_id, auth.uid(), i.rol from public.mkt_invitaciones i where lower(i.email) = e
    on conflict do nothing;
  return query select empresa_id from public.mkt_miembros where user_id = auth.uid();
end;
$$;
revoke all on function public.mkt_unirme() from public, anon;
grant execute on function public.mkt_unirme() to authenticated;
revoke all on function public.mkt_es_miembro(uuid, boolean) from public, anon;
grant execute on function public.mkt_es_miembro(uuid, boolean) to authenticated;

alter table public.mkt_empresas enable row level security;
alter table public.mkt_miembros enable row level security;
alter table public.mkt_invitaciones enable row level security;
alter table public.mkt_piezas enable row level security;
alter table public.mkt_lead_magnets enable row level security;

create policy "ver mi empresa" on public.mkt_empresas for select to authenticated using (public.mkt_es_miembro(id));
create policy "ver miembros de mi empresa" on public.mkt_miembros for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy "leer piezas" on public.mkt_piezas for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy "crear piezas" on public.mkt_piezas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy "editar piezas" on public.mkt_piezas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy "borrar piezas" on public.mkt_piezas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
create policy "leer lead magnets" on public.mkt_lead_magnets for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy "crear lead magnets" on public.mkt_lead_magnets for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy "editar lead magnets" on public.mkt_lead_magnets for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy "borrar lead magnets" on public.mkt_lead_magnets for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

alter publication supabase_realtime add table public.mkt_piezas, public.mkt_lead_magnets;

with e as (insert into public.mkt_empresas (nombre) values ('FitManpower') returning id)
insert into public.mkt_invitaciones (email, empresa_id, rol)
select x, e.id, 'admin' from e, unnest(array['carlos@fitmanpower.com','coaching@fitmanpower.com']) x;
