-- Programas enlazados: el siguiente queda apuntado y sus tareas entran en el calendario el lunes de la semana anterior a su inicio.
-- Solo añade: no borra ni cambia nada guardado.
create table if not exists public.mkt_cl_siguientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cliente_id uuid not null references public.mkt_cl_clientes(id) on delete cascade,
  programa_id uuid not null references public.mkt_cl_programas(id) on delete cascade, -- el que toca después
  tras_id uuid references public.mkt_cl_programas(id) on delete set null,             -- el que está haciendo ahora
  empieza date not null,
  puesto_el timestamptz,   -- cuándo entraron sus tareas en el calendario
  creado timestamptz not null default now(),
  extra jsonb not null default '{}'
);
create index if not exists mkt_cl_siguientes_pend on public.mkt_cl_siguientes(empresa_id, empieza) where puesto_el is null;
create index if not exists mkt_cl_siguientes_cli on public.mkt_cl_siguientes(cliente_id);

alter table public.mkt_cl_siguientes enable row level security;
drop policy if exists eq_leer on public.mkt_cl_siguientes;
drop policy if exists eq_crear on public.mkt_cl_siguientes;
drop policy if exists eq_cambiar on public.mkt_cl_siguientes;
drop policy if exists eq_borrar on public.mkt_cl_siguientes;
create policy eq_leer on public.mkt_cl_siguientes for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy eq_crear on public.mkt_cl_siguientes for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy eq_cambiar on public.mkt_cl_siguientes for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy eq_borrar on public.mkt_cl_siguientes for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

/** Los que ya tocan: desde el lunes de la semana anterior a su inicio. Los de clientas archivadas o con más de una semana de retraso no se ponen solos. */
create or replace function public.mkt_cl_siguientes_tocan(p_hoy date default (now() at time zone 'Europe/Madrid')::date) returns setof public.mkt_cl_siguientes
language sql stable security definer set search_path = public as $$
  select s.* from mkt_cl_siguientes s join mkt_cl_clientes c on c.id = s.cliente_id
  where s.puesto_el is null and c.estado is distinct from 'archivado'
    and p_hoy between date_trunc('week', s.empieza)::date - 7 and s.empieza + 7
  order by s.empieza limit 200;
$$;
revoke all on function public.mkt_cl_siguientes_tocan(date) from public, anon, authenticated;
grant execute on function public.mkt_cl_siguientes_tocan(date) to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mkt-cl-siguientes', '34 * * * *', $c$select public.mkt_onb_llamar('{"siguientes":true}'::jsonb)
      where exists (select 1 from public.mkt_cl_siguientes_tocan())$c$);
  end if;
end $$;
