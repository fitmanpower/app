-- Lead Magnets, nueva versión (Carlos, 29-dic): se quita la herramienta anterior entera y en su lugar se pega el enlace de un artefacto de Claude,
-- que queda en /lm/<slug> guardando los datos de cada persona. También puede encargárselo a Claude desde la app, con casos de éxito ya preparados.
-- BORRA: lo que añadieron 20270201 y 20270202 (preguntas y textos de /lm/dulce, la conversación con el agente, la biblioteca y las respuestas) y la fila
-- DULCES que creó esa herramienta. NO toca las palabras clave del calendario (mkt_lead_magnets: cta, estado, nombre, enlace) ni mkt_enlaces (/l/dulce).

-- ── 1. Fuera lo anterior ──────────────────────────────────────────────────────────────────────────────────────────
drop trigger if exists mkt_lm_casos_ok on public.mkt_lead_magnets;
drop function if exists public.mkt_lm_casos_ok();
drop function if exists public.mkt_lm_publico(text);
drop function if exists public.mkt_lm_responder(uuid, text, jsonb, text, jsonb);
drop function if exists public.mkt_lm_marcar(uuid, text, text, jsonb);
drop function if exists public.mkt_lm_medir(uuid, text, jsonb, jsonb);
drop function if exists public.mkt_lm_metricas(uuid);
drop function if exists public.mkt_lm_por_palabra(uuid, text);
drop table if exists public.mkt_lm_charla;
drop table if exists public.mkt_lead_magnet_respuestas;
drop table if exists public.mkt_recursos_lm;
-- Solo la que creó la herramienta: las del calendario no tienen tipo «medida».
delete from public.mkt_lead_magnets where id = 'DULCES' and tipo = 'medida' and nombre = '' and link = '';
alter table public.mkt_lead_magnets
  drop constraint if exists mkt_lm_slug, drop constraint if exists mkt_lm_enlace, drop constraint if exists mkt_lm_tipo, drop constraint if exists mkt_lm_origen,
  drop constraint if exists mkt_lm_config, drop constraint if exists mkt_lm_proveedor, drop constraint if exists mkt_lm_publicable, drop constraint if exists mkt_lm_html;
alter table public.mkt_lead_magnets
  drop column if exists slug, drop column if exists enlace_slug, drop column if exists tipo, drop column if exists promesa, drop column if exists config,
  drop column if exists pieza_ids, drop column if exists caso_ids, drop column if exists origen, drop column if exists auto_cfg, drop column if exists entrega_cfg,
  drop column if exists publicado, drop column if exists html, drop column if exists created_at;

-- ── 2. Páginas: cada artefacto traído ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.mkt_lm_paginas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null default '' check (length(nombre) <= 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 40),
  enlace text not null default '' check (length(enlace) <= 500),          -- el artefacto en Claude (vacío = hecha desde la app o con el código pegado)
  formato text not null default 'pagina' check (formato in ('pagina', 'pdf', 'presentacion')),
  encargo text not null default '' check (length(encargo) <= 12000),      -- lo que se le pide a Claude al crearla desde la app
  fotos text[] not null default '{}' check (cardinality(fotos) <= 40),
  casos uuid[] not null default '{}' check (cardinality(casos) <= 20),    -- mkt_lm_casos que puede contar
  html text not null default '' check (length(html) <= 3000000),
  estado text not null default 'esperando' check (estado in ('esperando', 'lista', 'error')),   -- esperando = Claude lo está trayendo
  detalle text not null default '',
  pedido_at timestamptz,
  publicada boolean not null default false,
  email_activo boolean not null default false,                            -- mandar un email a quien deje el suyo
  email_asunto text not null default '' check (length(email_asunto) <= 200),
  email_texto text not null default '' check (length(email_texto) <= 10000),
  created_at timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  unique (empresa_id, id),
  check (not publicada or html <> ''),
  check (not email_activo or (btrim(email_asunto) <> '' and btrim(email_texto) <> ''))
);
create index if not exists mkt_lm_paginas_empresa on public.mkt_lm_paginas (empresa_id, created_at desc);
alter table public.mkt_lm_paginas enable row level security;
create policy leer on public.mkt_lm_paginas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_lm_paginas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_lm_paginas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_lm_paginas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
revoke all on public.mkt_lm_paginas from anon;

-- ── 2b. Casos de éxito listos para usar. Solo se usan los que Carlos marca con permiso: lo que carga otra IA (mkt-api) entra siempre sin él ────────
create table if not exists public.mkt_lm_casos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null check (btrim(nombre) <> '' and length(nombre) <= 80),   -- como se puede decir en público
  resultado text not null default '' check (length(resultado) <= 300),         -- «14 kilos en 7 meses»
  historia text not null default '' check (length(historia) <= 4000),
  frase text not null default '' check (length(frase) <= 600),                 -- con sus palabras
  temas text not null default '' check (length(temas) <= 300),                 -- dulces, menopausia, sin tiempo…
  fotos text[] not null default '{}' check (cardinality(fotos) <= 10),
  enlace text not null default '' check (length(enlace) <= 500),               -- el reel o el vídeo donde lo cuenta
  permiso text not null default '' check (length(permiso) <= 500),             -- cómo y cuándo lo dio
  autorizado boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists mkt_lm_casos_empresa on public.mkt_lm_casos (empresa_id, created_at desc);
alter table public.mkt_lm_casos enable row level security;
create policy leer on public.mkt_lm_casos for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_lm_casos for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_lm_casos for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_lm_casos for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
revoke all on public.mkt_lm_casos from anon;

-- ── 3. Visitas y leads: una fila por visita; es un lead cuando deja email o teléfono (lead_at) ─────────────────────
create table if not exists public.mkt_lm_visitas (
  id uuid primary key,                                                    -- lo crea el navegador, al azar
  empresa_id uuid not null,
  pagina_id uuid not null,
  respuestas jsonb not null default '{}'::jsonb,
  utm jsonb not null default '{}'::jsonb,
  nombre text, email text, telefono text,
  acepta boolean,                                                         -- quiere que le contacten (vacío = no se le preguntó)
  lead_at timestamptz,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  email_estado text check (email_estado in ('enviando', 'enviado', 'error')),
  email_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (empresa_id, pagina_id) references public.mkt_lm_paginas (empresa_id, id) on delete cascade
);
create index if not exists mkt_lm_visitas_pagina on public.mkt_lm_visitas (pagina_id, created_at desc);
create index if not exists mkt_lm_visitas_leads on public.mkt_lm_visitas (empresa_id, lead_at desc) where lead_at is not null;
create index if not exists mkt_lm_visitas_persona on public.mkt_lm_visitas (persona_id) where persona_id is not null;
alter table public.mkt_lm_visitas enable row level security;
-- El equipo lee y puede borrar (si alguien pide que se eliminen sus datos). Escribir, solo con las funciones de abajo.
create policy leer on public.mkt_lm_visitas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy borrar on public.mkt_lm_visitas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
revoke all on public.mkt_lm_visitas from anon;
revoke insert, update, truncate on public.mkt_lm_visitas from authenticated;

-- mkt_lm_limpio (textos cortos y como mucho n claves) viene de 20270201 y se sigue usando.

-- ── 4. Lo que usa la página pública ───────────────────────────────────────────────────────────────────────────────
create function public.mkt_lm_publico(s text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nombre', nombre, 'slug', slug, 'html', html) from mkt_lm_paginas where slug = s and publicada;
$$;

-- Apunta la visita (al abrir) y lo que va contestando. Solo toca la fila de esa visita y nunca los datos de contacto.
create function public.mkt_lm_visita(p_id uuid, s text, p_respuestas jsonb default '{}'::jsonb, p_utm jsonb default '{}'::jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select id, empresa_id into p from mkt_lm_paginas where slug = s and publicada;
  if not found or p_id is null then return false; end if;
  insert into mkt_lm_visitas as v (id, empresa_id, pagina_id, respuestas, utm)
  values (p_id, p.empresa_id, p.id, mkt_lm_limpio(p_respuestas, 60, 300, '^.{1,80}$'), mkt_lm_limpio(p_utm, 12, 200, '^(utm_[a-z_]{1,20}|fbclid|gclid|ref|pieza)$'))
  on conflict (id) do update set respuestas = mkt_lm_limpio(v.respuestas || excluded.respuestas, 60, 300, '.'),
    utm = case when v.utm = '{}'::jsonb then excluded.utm else v.utm end
  where v.pagina_id = excluded.pagina_id;
  return found;
end $$;

-- Lo que contestó quien vuelve con el enlace de su email (?v=<visita>). Sin sus datos de contacto.
create function public.mkt_lm_mio(p_id uuid, s text) returns jsonb language sql stable security definer set search_path = public as $$
  select v.respuestas from mkt_lm_visitas v join mkt_lm_paginas p on p.id = v.pagina_id where v.id = p_id and p.slug = s and p.publicada;
$$;

-- Solo la función mkt-lead-magnets: guarda el contacto, lo une a su ficha del CRM y dice si hay que mandarle el email.
-- El email sale una vez por visita, una al día por dirección y página, y como mucho 200 a la hora por empresa: nadie puede usar la página para llenar buzones.
create function public.mkt_lm_lead(p_id uuid, s text, p_nombre text, p_email text, p_tel text, p_acepta boolean, p_respuestas jsonb, p_utm jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p mkt_lm_paginas; v mkt_lm_visitas; em text := lower(btrim(p_email)); pid uuid; manda boolean := false;
begin
  if not mkt_lm_visita(p_id, s, p_respuestas, p_utm) then return null; end if;
  select * into p from mkt_lm_paginas where slug = s and publicada;
  if not coalesce(mkt_em_email_ok(em), false) then em := null; end if;
  perform pg_advisory_xact_lock(hashtext('mkt_lm_lead:' || p.empresa_id));
  update mkt_lm_visitas set nombre = coalesce(nullif(btrim(p_nombre), ''), nombre), email = coalesce(em, email), telefono = coalesce(nullif(btrim(p_tel), ''), telefono),
    acepta = coalesce(p_acepta, acepta), lead_at = case when lead_at is null and (em is not null or nullif(btrim(p_tel), '') is not null) then now() else lead_at end
  where id = p_id returning * into v;
  if v.lead_at is null then return jsonb_build_object('lead', false); end if;
  -- Un fallo aquí nunca hace perder el lead.
  begin
    pid := mkt_crm_persona(p.empresa_id, v.nombre, v.email, v.telefono, null, null, v.created_at);
    update mkt_lm_visitas set persona_id = pid where id = p_id;
    if v.acepta and v.email is not null then
      insert into mkt_em_contactos as c (empresa_id, email, nombre, origen) values (p.empresa_id, v.email, v.nombre, 'Lead magnet: ' || p.nombre)
      on conflict (empresa_id, email) do update set nombre = coalesce(c.nombre, excluded.nombre);
    end if;
  exception when others then raise warning 'mkt_lm_lead: %', sqlerrm; end;
  if p.email_activo and v.email is not null and v.email_estado is null
    and not exists (select 1 from mkt_lm_visitas x where x.pagina_id = p.id and x.email = v.email and x.id <> p_id and x.email_at > now() - interval '1 day')
    and (select count(*) from mkt_lm_visitas x where x.empresa_id = p.empresa_id and x.email_at > now() - interval '1 hour') < 200 then
    update mkt_lm_visitas set email_estado = 'enviando', email_at = now() where id = p_id;
    manda := true;
  end if;
  return jsonb_build_object('lead', true, 'manda', manda, 'empresa', p.empresa_id, 'pagina', p.nombre, 'asunto', p.email_asunto, 'texto', p.email_texto,
    'nombre', v.nombre, 'email', v.email, 'respuestas', v.respuestas);
end $$;

-- ── 5. Números del panel ──────────────────────────────────────────────────────────────────────────────────────────
create function public.mkt_lm_metricas(eid uuid) returns table (pagina_id uuid, visitas bigint, leads bigint, semana bigint)
language sql stable security invoker set search_path = public as $$
  select v.pagina_id, count(*), count(v.lead_at), count(v.lead_at) filter (where v.lead_at > now() - interval '7 days')
  from mkt_lm_visitas v where v.empresa_id = eid group by v.pagina_id;
$$;

revoke all on function public.mkt_lm_publico(text), public.mkt_lm_visita(uuid, text, jsonb, jsonb), public.mkt_lm_mio(uuid, text) from public;
grant execute on function public.mkt_lm_publico(text), public.mkt_lm_visita(uuid, text, jsonb, jsonb), public.mkt_lm_mio(uuid, text) to anon, authenticated;
revoke all on function public.mkt_lm_lead(uuid, text, text, text, text, boolean, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.mkt_lm_lead(uuid, text, text, text, text, boolean, jsonb, jsonb) to service_role;
revoke all on function public.mkt_lm_metricas(uuid) from public, anon;
grant execute on function public.mkt_lm_metricas(uuid) to authenticated;
alter publication supabase_realtime add table public.mkt_lm_paginas, public.mkt_lm_visitas, public.mkt_lm_casos;
