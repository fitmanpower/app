-- Embudos configurables (webinar, reto, lead magnet…): cada embudo define sus métricas (datos y fórmulas)
-- y cada edición (un webinar concreto, una cohorte) guarda sus valores.
--   metricas: [{k, n, g, origen: manual|auto|formula, fuente?: 'meta.gasto'…, f?: 'inversion / leads',
--               fmt: num|eur|pct|x|tiempo, rel?: [{k, t}], obj?: number, mejor?: alto|bajo, ayuda?}]
--   valores: lo que se mete a mano · valores_auto: lo que rellenan las conexiones (la app usa manual > auto > fórmula).
create table if not exists public.mkt_embudos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  descripcion text not null default '',
  edicion_nombre text not null default 'Edición',      -- cómo se llama cada vuelta del embudo: «Webinar», «Mes», «Reto»…
  fecha_clave_nombre text not null default 'Fecha clave', -- p. ej. «Clase de ventas»
  metricas jsonb not null default '[]'::jsonb,
  cfg jsonb not null default '{}'::jsonb,               -- conexiones del embudo: {meta: {cuenta, filtro}}
  orden int not null default 0,
  archivado boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.mkt_embudo_ediciones (
  id uuid primary key default gen_random_uuid(),
  embudo_id uuid not null references public.mkt_embudos(id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  inicio date, fin date, fecha_clave date,
  valores jsonb not null default '{}'::jsonb,
  valores_auto jsonb not null default '{}'::jsonb,
  auto_at timestamptz, auto_error text,
  cfg jsonb not null default '{}'::jsonb,               -- sobrescribe el cfg del embudo (p. ej. otro filtro de campañas)
  notas text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_embudo_ediciones_embudo on public.mkt_embudo_ediciones (embudo_id, fecha_clave desc);

alter table public.mkt_embudos enable row level security;
alter table public.mkt_embudo_ediciones enable row level security;

create policy "leer embudos" on public.mkt_embudos for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy "crear embudos" on public.mkt_embudos for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy "editar embudos" on public.mkt_embudos for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy "borrar embudos" on public.mkt_embudos for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

create policy "leer ediciones" on public.mkt_embudo_ediciones for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy "crear ediciones" on public.mkt_embudo_ediciones for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy "editar ediciones" on public.mkt_embudo_ediciones for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy "borrar ediciones" on public.mkt_embudo_ediciones for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

-- Estado de cada herramienta conectada (sin claves: las claves van en secretos de Supabase).
create table if not exists public.mkt_conexiones (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  herramienta text not null,
  estado text not null default 'pendiente',              -- ok | error | pendiente
  detalle text not null default '',
  cfg jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, herramienta)
);
alter table public.mkt_conexiones enable row level security;
create policy "leer conexiones" on public.mkt_conexiones for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy "editar conexiones" on public.mkt_conexiones for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy "crear conexiones" on public.mkt_conexiones for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));

-- Lanza la función de conexiones (cada hora y al pulsar «Actualizar» en la app).
create or replace function public.mkt_embudo_lanzar(eid uuid default null, edicion uuid default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  if auth.uid() is not null and (eid is null or not public.mkt_es_miembro(eid, true)) then
    raise exception 'sin permiso';
  end if;
  if edicion is not null and eid is not null
     and not exists (select 1 from public.mkt_embudo_ediciones e where e.id = edicion and e.empresa_id = eid) then
    raise exception 'sin permiso';
  end if;
  select valor into k from public.mkt_config where clave = 'sync_key';
  perform net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-embudo-sync'
      || case when edicion is not null then '?edicion=' || edicion::text else '' end,
    headers := jsonb_build_object('x-sync-key', k, 'content-type', 'application/json'),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
end $$;
revoke all on function public.mkt_embudo_lanzar(uuid, uuid) from public, anon;
grant execute on function public.mkt_embudo_lanzar(uuid, uuid) to authenticated;

select cron.schedule('mkt-embudo-sync', '17 * * * *', $$select public.mkt_embudo_lanzar()$$);
