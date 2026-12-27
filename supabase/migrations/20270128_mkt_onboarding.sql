-- Onboarding: qué hace un cliente nuevo, paso a paso, desde un único enlace (/bienvenida/<token>), su grupo de WhatsApp y lo que ocurre al acabar.
-- · mkt_onb_plantillas: cada onboarding, con los productos a los que se asocia. mkt_onb_guias: explicaciones gráficas hechas en la app.
-- · mkt_onboardings: el de cada cliente. Guarda una copia del contenido: cambiar la plantilla después no cambia los que ya están en marcha.
-- · Empezar, marcar pasos, crear el grupo y las acciones finales lo hace solo la función mkt-onboarding (clave de servicio).
-- No borra ni cambia nada guardado. Añade una línea a mkt_unir_personas_int (mover el onboarding al unir fichas) y otra a mkt_com_participantes (avisar cuando alguien entra en un grupo).

create table if not exists public.mkt_onb_guias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  pantallas jsonb not null default '[]'::jsonb,   -- [{id, titulo, texto, imagen, marcas: [{x, y, t}]}]
  archivada boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_onb_guias_empresa on public.mkt_onb_guias (empresa_id);

create table if not exists public.mkt_onb_plantillas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  productos uuid[] not null default '{}',
  contenido jsonb not null default '{}'::jsonb,   -- Contenido de src/productos/onboarding/onboarding.ts
  activa boolean not null default false,          -- sale al cerrar la venta de sus productos
  archivada boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_onb_plantillas_empresa on public.mkt_onb_plantillas (empresa_id);

create table if not exists public.mkt_onboardings (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  plantilla_id uuid references public.mkt_onb_plantillas(id) on delete set null,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  compra_id uuid references public.mkt_compras(id) on delete set null,
  titulo text not null,
  programa text not null default '',
  cliente_nombre text not null,
  cliente_email text,
  cliente_telefono text,
  coach text,
  inicio date,
  contenido jsonb not null,
  pasos jsonb not null default '{}'::jsonb,       -- {id del paso: {at, por: 'cliente' | 'equipo'}}
  grupo jsonb not null default '{}'::jsonb,       -- Grupo de onboarding.ts
  acciones jsonb not null default '{}'::jsonb,    -- {id de la acción: {ok, detalle, at}}
  privado jsonb not null default '{}'::jsonb,     -- evaluación inicial (salud): solo la lee la función
  estado text not null default 'en_curso' check (estado in ('en_curso', 'terminado', 'anulado')),
  visto_at timestamptz,
  terminado_at timestamptz,
  acciones_at timestamptz,                        -- todas las acciones finales intentadas
  intento_at timestamptz,
  creado_por uuid,
  created_at timestamptz not null default now()
);
create index if not exists mkt_onboardings_empresa on public.mkt_onboardings (empresa_id, created_at desc);
create index if not exists mkt_onboardings_persona on public.mkt_onboardings (persona_id);
create index if not exists mkt_onboardings_vivos on public.mkt_onboardings (estado) where estado = 'en_curso' or (estado = 'terminado' and acciones_at is null);
create index if not exists mkt_onboardings_grupo on public.mkt_onboardings ((grupo->>'jid')) where grupo->>'estado' = 'esperando';
-- Una venta solo tiene un onboarding a la vez.
create unique index if not exists mkt_onboardings_compra on public.mkt_onboardings (compra_id) where estado <> 'anulado';

create table if not exists public.mkt_onb_archivos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  onboarding_id uuid not null references public.mkt_onboardings(id) on delete cascade,
  paso text not null,
  pieza text not null default '',
  ruta text not null unique,
  nombre text not null default '', mime text, bytes bigint,
  listo boolean not null default false,           -- la subida ha terminado
  created_at timestamptz not null default now()
);
create index if not exists mkt_onb_archivos_de on public.mkt_onb_archivos (onboarding_id);

-- ───── Quién puede ─────
alter table public.mkt_onb_guias enable row level security;
alter table public.mkt_onb_plantillas enable row level security;
alter table public.mkt_onboardings enable row level security;
alter table public.mkt_onb_archivos enable row level security;
do $$
declare t text;
begin
  foreach t in array array['mkt_onb_guias', 'mkt_onb_plantillas'] loop
    execute format('drop policy if exists leer on public.%I', t);
    execute format('drop policy if exists crear on public.%I', t);
    execute format('drop policy if exists editar on public.%I', t);
    execute format('create policy leer on public.%I for select to authenticated using (public.mkt_es_miembro(empresa_id))', t);
    execute format('create policy crear on public.%I for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos''))', t);
    execute format('create policy editar on public.%I for update to authenticated using (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos'')) with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, ''productos''))', t);
  end loop;
end $$;
-- Los mismos que ven los contratos: el closer de la venta (o su responsable), quien lo empezó, los coaches y quien define los productos.
drop policy if exists leer on public.mkt_onboardings;
create policy leer on public.mkt_onboardings for select to authenticated using (public.mkt_ctr_ve(empresa_id, compra_id, creado_por));
-- Lo que sube el cliente puede ser su cuerpo o un informe médico: solo los coaches y quien define los productos.
drop policy if exists leer on public.mkt_onb_archivos;
create policy leer on public.mkt_onb_archivos for select to authenticated using (listo and public.mkt_es_miembro(empresa_id)
  and (public.mkt_ve_apartado(empresa_id, 'crm_clientes') or public.mkt_ve_apartado(empresa_id, 'clientes') or public.mkt_ve_apartado(empresa_id, 'productos')));

revoke all on public.mkt_onb_guias, public.mkt_onb_plantillas, public.mkt_onboardings, public.mkt_onb_archivos from anon, authenticated;
grant select, insert, update on public.mkt_onb_guias, public.mkt_onb_plantillas to authenticated;
-- Sin «privado».
grant select (id, empresa_id, token, plantilla_id, persona_id, compra_id, titulo, programa, cliente_nombre, cliente_email, cliente_telefono, coach, inicio, contenido, pasos, grupo, acciones,
  estado, visto_at, terminado_at, acciones_at, creado_por, created_at) on public.mkt_onboardings to authenticated;
grant select on public.mkt_onb_archivos to authenticated;
grant all on public.mkt_onb_guias, public.mkt_onb_plantillas, public.mkt_onboardings, public.mkt_onb_archivos to service_role;

insert into storage.buckets (id, name, public, file_size_limit) values ('mkt-onboarding', 'mkt-onboarding', false, 52428800) on conflict (id) do nothing;
drop policy if exists "mkt-onboarding ver" on storage.objects;
create policy "mkt-onboarding ver" on storage.objects for select to authenticated using (
  bucket_id = 'mkt-onboarding' and exists (select 1 from public.mkt_onb_archivos a where a.ruta = name));

-- ───── Para la función ─────
-- Cambia una sola clave de «pasos», «acciones» o «privado», sin pisar lo que otra llamada esté guardando a la vez.
create or replace function public.mkt_onb_poner(p_id uuid, p_col text, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_col not in ('pasos', 'acciones', 'privado') then raise exception 'columna no válida'; end if;
  execute format('update mkt_onboardings set %1$I = case when $3 is null or $3 = ''null''::jsonb then %1$I - $2 else %1$I || jsonb_build_object($2, $3) end where id = $1', p_col) using p_id, p_clave, p_valor;
end $$;
-- Datos de la clienta que viven en «extra» de su ficha: se suman a lo que haya. Las fotos se añaden (como mucho 90, las más nuevas); p_quitar = las que cambia por otra.
create or replace function public.mkt_onb_ficha(p_cliente uuid, p_extra jsonb default '{}', p_fotos jsonb default '[]', p_quitar text[] default '{}') returns void
language sql security definer set search_path = public as $$
  update mkt_cl_clientes set extra = coalesce(extra, '{}') || coalesce(p_extra, '{}')
    || case when jsonb_array_length(coalesce(p_fotos, '[]')) = 0 and cardinality(p_quitar) = 0 then '{}'::jsonb else jsonb_build_object('photos', coalesce((
         select jsonb_agg(f order by n) from (select f, n from jsonb_array_elements(coalesce(extra->'photos', '[]') || coalesce(p_fotos, '[]')) with ordinality x(f, n)
           where not (coalesce(f->>'onb', '') = any(p_quitar)) order by n desc limit 90) y), '[]')) end
  where id = p_cliente;
$$;
revoke all on function public.mkt_onb_poner(uuid, text, text, jsonb), public.mkt_onb_ficha(uuid, jsonb, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.mkt_onb_poner(uuid, text, text, jsonb), public.mkt_onb_ficha(uuid, jsonb, jsonb, text[]) to service_role;

-- Ventas activas que puede llevar esta persona y que aún no tienen onboarding (o la que se pida, tenga o no).
create or replace function public.mkt_onb_ventas(eid uuid, p_compra uuid default null) returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('compra_id', c.id, 'persona_id', c.persona_id, 'producto_id', c.producto_id, 'programa', c.programa, 'fecha', c.fecha, 'inicio', c.inicio, 'coach', c.coach,
      'nombre', p.nombre, 'email', p.email, 'telefono', p.telefono)
  from mkt_compras c join mkt_personas p on p.id = c.persona_id
  where c.empresa_id = eid and mkt_ctr_envia(eid, c.id)
    and case when p_compra is not null then c.id = p_compra
      else c.estado = 'activa' and not exists (select 1 from mkt_onboardings o where o.compra_id = c.id and o.estado <> 'anulado') end
  order by c.fecha desc, c.created_at desc limit 300;
$$;
revoke all on function public.mkt_onb_ventas(uuid, uuid) from public, anon;
grant execute on function public.mkt_onb_ventas(uuid, uuid) to authenticated;

-- ───── Cuando alguien entra en un grupo que espera a su cliente, se mira al momento ─────
create or replace function public.mkt_onb_llamar(p_cuerpo jsonb) returns void
language sql security definer set search_path = public as $$
  select net.http_post(url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-onboarding?accion=tick',
    headers := jsonb_build_object('content-type', 'application/json', 'x-sync-key', (select valor from mkt_config where clave = 'sync_key')),
    body := p_cuerpo, timeout_milliseconds := 120000);
$$;
create or replace function public.mkt_onb_entrada(eid uuid, p_jid text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from mkt_onboardings where empresa_id = eid and grupo->>'jid' = p_jid and grupo->>'estado' = 'esperando' and estado <> 'anulado') then
    perform mkt_onb_llamar(jsonb_build_object('jid', p_jid));
  end if;
exception when others then raise warning 'mkt_onb_entrada: %', sqlerrm;   -- nunca frena lo de Comunidades
end $$;
revoke all on function public.mkt_onb_llamar(jsonb), public.mkt_onb_entrada(uuid, text) from public, anon, authenticated;

do $$
declare d text := pg_get_functiondef('public.mkt_com_participantes(uuid, text, text, text[], timestamptz, boolean)'::regprocedure);
  ancla text := '  select * into g from mkt_com_grupos where empresa_id = eid and jid = p_jid for update;';
begin
  if d !~ 'mkt_onb_entrada' then
    if position(ancla in d) = 0 then raise exception 'mkt_com_participantes ha cambiado: revisa dónde se avisa al onboarding'; end if;
    execute replace(d, ancla, E'  if accion = ''add'' then perform mkt_onb_entrada(eid, p_jid); end if;\n' || ancla);
  end if;
  d := pg_get_functiondef('public.mkt_unir_personas_int(uuid, uuid)'::regprocedure);
  ancla := '  update mkt_compras set persona_id = quedar where persona_id = quitar;';
  if d !~ 'mkt_onboardings' then
    if position(ancla in d) = 0 then raise exception 'mkt_unir_personas_int ha cambiado: revisa cómo se mueven los onboardings'; end if;
    execute replace(d, ancla, ancla || E'\n  update mkt_onboardings set persona_id = quedar where persona_id = quitar;');
  end if;
end $$;

-- ───── Cada 5 minutos: clientes que ya han entrado en su grupo, formularios y contratos recién hechos y acciones a medias. Solo llama si hay algo en marcha. ─────
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mkt-onboarding', '3-58/5 * * * *', $c$select public.mkt_onb_llamar('{}'::jsonb)
      where exists (select 1 from public.mkt_onboardings where estado = 'en_curso' or (estado = 'terminado' and (acciones_at is null or grupo->>'estado' = 'esperando')))$c$);
  end if;
end $$;
