-- Comunidades: secuencia de pasos en cada campaña, anclada a sus fechas clave, y series de campañas encadenadas.
-- · mkt_com_campanas.hitos = fechas clave [{k, nombre, at}] (ya existía; al llegar cada una se guarda la foto de métricas).
-- · mkt_com_campanas.secuencia = pasos [{id, nombre, ancla (k de la fecha), cuanto, unidad min|h|d, antes, hora "HH:MM",
--     repetir {cada, unidad h|d|sem, veces}, activo, acciones: [{tipo: mensaje|descripcion|foto|nombre|cerrar|abrir|mover|crear_grupo|siguiente, …}]}]
-- · mkt_com_pasos = cada paso hecho (uno por paso y repetición: nunca se repite).
-- · mkt_com_series = un enlace fijo /wa/<slug> que lleva siempre a la campaña de la serie que está captando (capta_desde–capta_hasta).
-- Sin sentencias de borrado: se puede aplicar sin aviso de confirmación.

alter table public.mkt_com_campanas
  add column if not exists secuencia jsonb not null default '[]',
  add column if not exists serie_id uuid,
  add column if not exists capta_desde timestamptz,
  add column if not exists capta_hasta timestamptz,
  add column if not exists origen_id uuid;               -- campaña de la que se copió (para «la siguiente»)

create table if not exists public.mkt_com_series (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.mkt_com_pasos (
  id bigserial primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid not null references public.mkt_com_campanas(id) on delete cascade,
  paso_id text not null,
  n integer not null default 0,                      -- repetición (0 = la primera)
  at timestamptz not null,                           -- cuándo tocaba
  estado text not null default 'hecho' check (estado in ('enmarcha','hecho','error','omitido')),
  hecho_at timestamptz not null default now(),
  error text,
  unique (campana_id, paso_id, n)
);
alter table public.mkt_com_series enable row level security;
alter table public.mkt_com_pasos enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mkt_com_series' and policyname = 'leer') then
    create policy leer on public.mkt_com_series for select to authenticated using (public.mkt_es_miembro(empresa_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mkt_com_series' and policyname = 'editar') then
    create policy editar on public.mkt_com_series for all to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mkt_com_pasos' and policyname = 'leer') then
    create policy leer on public.mkt_com_pasos for select to authenticated using (public.mkt_es_miembro(empresa_id));
  end if;
end $$;

-- Hora de un paso (y de su repetición n). «5 días antes de Clase 1 a las 10:00» (hora de Madrid); sin hora = la de la fecha clave.
create or replace function public.mkt_com_paso_at(hitos jsonb, p jsonb, n integer default 0) returns timestamptz
language plpgsql stable set search_path = public as $$
declare base timestamptz; q int := coalesce(nullif(p->>'cuanto', '')::int, 0); u text := coalesce(p->>'unidad', 'd'); t timestamptz; c int; ru text;
begin
  if jsonb_typeof(hitos) <> 'array' then return null; end if;
  select nullif(x->>'at', '')::timestamptz into base from jsonb_array_elements(hitos) x where x->>'k' = p->>'ancla' limit 1;
  if base is null then return null; end if;
  t := base + (case when coalesce((p->>'antes')::boolean, true) then -1 else 1 end)
             * (case u when 'min' then make_interval(mins => q) when 'h' then make_interval(hours => q) else make_interval(days => q) end);
  if u = 'd' and coalesce(p->>'hora', '') ~ '^\d{1,2}:\d{2}$' then
    t := ((t at time zone 'Europe/Madrid')::date + (p->>'hora')::time) at time zone 'Europe/Madrid';
  end if;
  if n > 0 then
    c := greatest(coalesce(nullif(p->'repetir'->>'cada', '')::int, 1), 1);
    ru := coalesce(p->'repetir'->>'unidad', 'd');
    t := t + n * (case ru when 'h' then make_interval(hours => c) when 'sem' then make_interval(weeks => c) else make_interval(days => c) end);
  end if;
  return t;
end $$;
grant execute on function public.mkt_com_paso_at(jsonb, jsonb, integer) to authenticated;

-- Pasos que ya tocan y no se han hecho (los de hace más de 12 h se saltan: p. ej. si se ponen fechas en el pasado).
create or replace function public.mkt_com_pasos_tocan() returns table (campana_id uuid, empresa_id uuid, paso jsonb, n integer, at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from (
    select c.id, c.empresa_id, p, g.n, mkt_com_paso_at(c.hitos, p, g.n) as at
      from mkt_com_campanas c
      cross join lateral jsonb_array_elements(case when jsonb_typeof(c.secuencia) = 'array' then c.secuencia else '[]' end) p
      cross join lateral generate_series(0, case when jsonb_typeof(p->'repetir') = 'object'
                                                 then least(greatest(coalesce(nullif(p->'repetir'->>'veces', '')::int, 1), 1), 60) - 1 else 0 end) g(n)
     where c.estado in ('activa', 'pausada') and coalesce((p->>'activo')::boolean, true) and coalesce(p->>'id', '') <> ''
  ) x
  where x.at <= now() and x.at > now() - interval '12 hours'
    and not exists (select 1 from mkt_com_pasos k where k.campana_id = x.id and k.paso_id = x.p->>'id' and k.n = x.n)
  order by x.at;
$$;
revoke all on function public.mkt_com_pasos_tocan() from public, anon, authenticated;

-- Copia una campaña con las fechas movidas N días (secuencia, automatizaciones, tope, número y serie). Sin grupos.
create or replace function public.mkt_com_duplicar_int(cid uuid, dias integer, nuevo_nombre text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c mkt_com_campanas; nid uuid; base text; sl text; desp interval := make_interval(days => coalesce(dias, 7));
begin
  select * into c from mkt_com_campanas where id = cid;
  if not found then raise exception 'Campaña no encontrada'; end if;
  base := left(regexp_replace(lower(translate(coalesce(nullif(trim(nuevo_nombre), ''), c.nombre), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')), '[^a-z0-9]+', '-', 'g'), 40);
  sl := trim(both '-' from base) || '-' || substr(md5(random()::text), 1, 4);
  insert into mkt_com_campanas (empresa_id, tipo, nombre, slug, estado, tope, numero, hitos, variables, auto, secuencia, serie_id, capta_desde, capta_hasta, origen_id)
  values (c.empresa_id, c.tipo,
          coalesce(nullif(trim(nuevo_nombre), ''), c.nombre || ' (' || to_char((now() + desp) at time zone 'Europe/Madrid', 'DD/MM') || ')'),
          sl, 'activa', c.tope, c.numero,
          coalesce((select jsonb_agg(case when nullif(h->>'at', '') is null then h
                                          else h || jsonb_build_object('at', to_char(((h->>'at')::timestamptz + desp) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) end)
                      from jsonb_array_elements(case when jsonb_typeof(c.hitos) = 'array' then c.hitos else '[]' end) h), '[]'),
          c.variables,
          jsonb_build_object('reglas', coalesce((select jsonb_agg(case when r->>'cuando' = 'fecha' and nullif(r->>'at', '') is not null
                                                     then (r - 'hecho_at') || jsonb_build_object('at', to_char(((r->>'at')::timestamptz + desp) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
                                                     else r - 'hecho_at' end)
                                                  from jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) r), '[]')),
          c.secuencia, c.serie_id, c.capta_desde + desp, c.capta_hasta + desp, c.id)
  returning id into nid;
  update mkt_com_campanas set auto = coalesce(auto, '{}') || jsonb_build_object('siguiente_id', nid) where id = cid;
  perform mkt_com_log_add(c.empresa_id, 'info', 'auto', format('Campaña «%s» copiada con las fechas movidas %s días.', c.nombre, coalesce(dias, 7)), jsonb_build_object('campana', cid, 'nueva', nid));
  return nid;
end $$;
revoke all on function public.mkt_com_duplicar_int(uuid, integer, text) from public, anon, authenticated;

create or replace function public.mkt_com_duplicar(eid uuid, cid uuid, dias integer, nuevo_nombre text default null) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin acceso'; end if;
  if not exists (select 1 from mkt_com_campanas where id = cid and empresa_id = eid) then raise exception 'Campaña no encontrada'; end if;
  return mkt_com_duplicar_int(cid, dias, nuevo_nombre);
end $$;
revoke all on function public.mkt_com_duplicar(uuid, uuid, integer, text) from public, anon;
grant execute on function public.mkt_com_duplicar(uuid, uuid, integer, text) to authenticated;

-- ─────────────────────────────── rotador: también /wa/<slug de una serie> → la campaña que está captando ahora
create or replace function public.mkt_com_rotar(s text, contar boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare
  c mkt_com_campanas; e mkt_com_enlaces; g mkt_com_grupos; tp int; huecos int; a mkt_com_ajustes; se mkt_com_series;
begin
  select * into se from mkt_com_series where slug = s;
  if found then
    -- La que capta ahora; si no hay, la última que empezó a captar; si tampoco, la próxima.
    select * into c from mkt_com_campanas where serie_id = se.id and estado = 'activa'
      order by (capta_desde <= now() and (capta_hasta is null or capta_hasta > now())) desc nulls last,
               case when capta_desde <= now() then capta_desde end desc nulls last, capta_desde asc nulls last, created_at desc
      limit 1;
  else
    select * into e from mkt_com_enlaces where slug = s;
    if found then select * into c from mkt_com_campanas where id = e.campana_id;
    else select * into c from mkt_com_campanas where slug = s; end if;
  end if;
  if c.id is null or c.estado = 'archivada' then return null; end if;
  tp := mkt_com_tope(c);
  -- Primer grupo (por orden) que tiene enlace y no ha llegado al tope.
  select * into g from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera and miembros < tp order by orden, vinculado_at limit 1;
  if g.id is null then  -- todos llenos: el último, y alerta
    select * into g from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera order by orden desc, vinculado_at desc limit 1;
    if not exists (select 1 from mkt_com_log where empresa_id = c.empresa_id and tipo = 'rotador' and datos->>'campana' = c.id::text and datos->>'lleno' = '1' and at > now() - interval '1 hour') then
      perform mkt_com_log_add(c.empresa_id, 'error', 'rotador', format('«%s»: todos los grupos están llenos. Crea o vincula otro grupo.', c.nombre), jsonb_build_object('campana', c.id, 'lleno', '1'));
    end if;
  end if;
  if g.id is null then return null; end if;
  if contar then
    insert into mkt_com_clics (empresa_id, campana_id, tipo, enlace_id, grupo_id) values (c.empresa_id, c.id, 'entrada', e.id, g.id);
    a := mkt_com_ajustes_de(c.empresa_id);
    select coalesce(sum(greatest(tp - miembros, 0)), 0) into huecos from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera;
    if huecos < a.aviso_huecos and not exists (select 1 from mkt_com_log where empresa_id = c.empresa_id and tipo = 'rotador' and datos->>'campana' = c.id::text and at > now() - interval '1 hour') then
      perform mkt_com_log_add(c.empresa_id, 'aviso', 'rotador', format('«%s»: quedan %s huecos en sus grupos.', c.nombre, huecos), jsonb_build_object('campana', c.id, 'huecos', huecos));
    end if;
  end if;
  return g.invitacion;
end $$;
revoke all on function public.mkt_com_rotar(text, boolean) from public;
grant execute on function public.mkt_com_rotar(text, boolean) to anon, authenticated;

-- ─────────────────────────────── cron: también despierta a la función si hay pasos de secuencia que tocan
create or replace function public.mkt_com_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare
  ult bigint := nullif((select valor from mkt_config where clave = 'com_tick_req'), '')::bigint;
  ult_at timestamptz := nullif((select valor from mkt_config where clave = 'com_tick_at'), '')::timestamptz;
  req bigint;
begin
  perform mkt_com_snapshots_tick();
  if ult is not null and ult_at > now() - interval '160 seconds' and not exists (select 1 from net._http_response where id = ult) then return; end if;
  if not exists (select 1 from mkt_com_envios where estado = 'programado' and programado_at <= now())
     and not exists (select 1 from mkt_com_cola where estado = 'pendiente' and proximo_at <= now() + interval '1 minute')
     and not exists (select 1 from mkt_com_ajustes where salud_at is null or salud_at < now() - interval '5 minutes')
     and not exists (select 1 from mkt_com_grupos where info_at is null and not fuera)
     and not exists (select 1 from mkt_com_privados where estado = 'pendiente' and proximo_at <= now())
     and not exists (select 1 from mkt_com_numeros where estado = 'conectado' and (grupos_at is null or grupos_at < now() - interval '60 minutes'))
     and not exists (select 1 from mkt_com_reglas_fecha())
     and not exists (select 1 from mkt_com_necesitan_grupo())
     and not exists (select 1 from mkt_com_pasos_tocan())
  then return; end if;
  req := net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-comunidades?accion=tick',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
  insert into mkt_config (clave, valor) values ('com_tick_req', req::text), ('com_tick_at', now()::text) on conflict (clave) do update set valor = excluded.valor;
end $$;
revoke all on function public.mkt_com_tick() from public, anon, authenticated;
