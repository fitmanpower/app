-- Emails: segmentos, secuencias (automatizaciones) y limpieza de quien nunca abre. Amplía 20261226_mkt_emails.sql.
--
-- Cómo funciona una secuencia:
--  · mkt_em_secuencias.pasos es un árbol (los pasos «si» y «ab» llevan ramas). Al guardar se aplana en «mapa»: {id: {t, …, sig, si, no}}.
--  · Cada persona dentro es una fila de mkt_em_inscritos con el paso en el que está y cuándo le toca. mkt_em_tick la mueve cada minuto.
--  · Cada paso de email es una fila de mkt_em_campanas con secuencia_id: mismo editor, misma cola, mismo cupo y mismas métricas.
--  · Si una espera hasta una fecha llega tarde (se apuntó a última hora), se saltan los pasos hasta la siguiente espera: nadie recibe de golpe
--    los recordatorios que ya pasaron.

-- ─────────────────────────────── contactos: etiquetas, cuántos emails seguidos sin abrir y estado «dormido»
alter table public.mkt_em_contactos add column if not exists etiquetas text[] not null default '{}';
alter table public.mkt_em_contactos add column if not exists recibidos integer not null default 0;
alter table public.mkt_em_contactos add column if not exists sin_abrir integer not null default 0;   -- seguidos sin abrir ni hacer clic
alter table public.mkt_em_contactos drop constraint if exists mkt_em_contactos_estado_check;
alter table public.mkt_em_contactos add constraint mkt_em_contactos_estado_check check (estado in ('activo','baja','rebote','queja','dormido'));
create index if not exists mkt_em_contactos_etiquetas on public.mkt_em_contactos using gin (etiquetas);
grant select (etiquetas, recibidos, sin_abrir) on public.mkt_em_contactos to authenticated;
alter table public.mkt_em_ajustes add column if not exists limpieza jsonb not null default '{"auto":false,"n":10,"dias":60}';
create index if not exists mkt_personas_email_lower on public.mkt_personas (empresa_id, lower(email)) where email is not null;
create index if not exists mkt_frm_respuestas_email_lower on public.mkt_frm_respuestas (empresa_id, lower(email)) where email is not null;
create index if not exists mkt_citas_email_lower on public.mkt_citas (empresa_id, lower(email)) where email is not null;

-- ─────────────────────────────── segmentos
-- reglas = {modo: todas|alguna, reglas: [{c, op: si|no, v, n, dias}]}. Se calculan al momento: no hay que actualizarlos.
create table if not exists public.mkt_em_segmentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  reglas jsonb not null default '{"modo":"todas","reglas":[]}',
  created_at timestamptz not null default now()
);
create index if not exists mkt_em_segmentos_emp on public.mkt_em_segmentos (empresa_id);

-- ─────────────────────────────── secuencias
create table if not exists public.mkt_em_secuencias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  estado text not null default 'borrador' check (estado in ('borrador','activa','pausada','archivada')),
  disparadores jsonb not null default '[]',        -- [{t: lista|etiqueta|formulario|cita|clic|abre|whatsapp|segmento, v}]
  reentrada text not null default 'una' check (reentrada in ('una','evento','siempre')),
  salida jsonb not null default '{"modo":"alguna","reglas":[]}',   -- objetivo: quien lo cumple sale
  eventos jsonb not null default '[]',             -- fechas (webinars): [{at, enlace}]
  horario boolean not null default true,           -- los emails solo salen en el horario de los ajustes
  pasos jsonb not null default '[]',
  mapa jsonb not null default '{}',
  inicio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_em_secuencias_emp on public.mkt_em_secuencias (empresa_id, created_at desc);

create table if not exists public.mkt_em_inscritos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  secuencia_id uuid not null references public.mkt_em_secuencias(id) on delete cascade,
  contacto_id uuid not null references public.mkt_em_contactos(id) on delete cascade,
  estado text not null default 'activo' check (estado in ('activo','terminado','cumplido','sacado','baja','error')),
  paso text,
  siguiente text,                                  -- por si borran el paso mientras espera
  espera boolean not null default false,
  proximo_at timestamptz not null default now(),
  hasta_at timestamptz,                            -- tope de las esperas con condición
  evento_at timestamptz,
  evento_enlace text,
  entro_at timestamptz not null default now(),
  fin_at timestamptz,
  error text
);
create unique index if not exists mkt_em_inscritos_uno on public.mkt_em_inscritos (secuencia_id, contacto_id) where estado = 'activo';
create index if not exists mkt_em_inscritos_toca on public.mkt_em_inscritos (proximo_at) where estado = 'activo';
create index if not exists mkt_em_inscritos_sec on public.mkt_em_inscritos (secuencia_id, entro_at desc);
create index if not exists mkt_em_inscritos_cto on public.mkt_em_inscritos (contacto_id);

-- Avisos al equipo y webhooks que pide una secuencia. Los manda mkt-emails.
create table if not exists public.mkt_em_salientes (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  secuencia_id uuid references public.mkt_em_secuencias(id) on delete cascade,
  tipo text not null check (tipo in ('aviso','webhook')),
  destino text not null,
  datos jsonb not null default '{}',
  estado text not null default 'pendiente' check (estado in ('pendiente','enviado','fallido')),
  intentos integer not null default 0,
  proximo_at timestamptz not null default now(),
  error text,
  created_at timestamptz not null default now()
);
create index if not exists mkt_em_salientes_pend on public.mkt_em_salientes (proximo_at) where estado = 'pendiente';

alter table public.mkt_em_campanas add column if not exists segmento_id uuid references public.mkt_em_segmentos(id) on delete restrict;
alter table public.mkt_em_campanas add column if not exists secuencia_id uuid references public.mkt_em_secuencias(id) on delete cascade;
create index if not exists mkt_em_campanas_sec on public.mkt_em_campanas (secuencia_id) where secuencia_id is not null;
alter table public.mkt_em_cola add column if not exists inscrito bigint not null default 0;       -- 0 = newsletter
alter table public.mkt_em_cola add column if not exists caduca_at timestamptz;
alter table public.mkt_em_cola add column if not exists creado_at timestamptz not null default now();
alter table public.mkt_em_cola drop constraint if exists mkt_em_cola_campana_id_contacto_id_key;
create unique index if not exists mkt_em_cola_una on public.mkt_em_cola (campana_id, contacto_id, inscrito);

alter table public.mkt_em_segmentos enable row level security;
alter table public.mkt_em_secuencias enable row level security;
alter table public.mkt_em_inscritos enable row level security;
alter table public.mkt_em_salientes enable row level security;   -- solo service role
create policy leer on public.mkt_em_segmentos for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy crear on public.mkt_em_segmentos for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_em_segmentos for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy leer on public.mkt_em_secuencias for select to authenticated using (public.mkt_es_miembro(empresa_id));
create policy crear on public.mkt_em_secuencias for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true) and estado = 'borrador');
create policy editar on public.mkt_em_secuencias for update to authenticated using (public.mkt_es_miembro(empresa_id, true) and estado <> 'archivada') with check (public.mkt_es_miembro(empresa_id, true));
create policy leer on public.mkt_em_inscritos for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
revoke insert, update on public.mkt_em_secuencias from authenticated, anon;
grant insert (empresa_id, nombre, disparadores, reentrada, salida, horario, pasos) on public.mkt_em_secuencias to authenticated;
grant update (nombre, disparadores, reentrada, salida, horario, pasos, updated_at) on public.mkt_em_secuencias to authenticated;
revoke all on public.mkt_em_salientes from authenticated, anon;
grant insert (segmento_id, secuencia_id) on public.mkt_em_campanas to authenticated;
grant update (segmento_id) on public.mkt_em_campanas to authenticated;
-- El email de una secuencia solo se borra si no ha salido nunca: sus enlaces tienen que seguir funcionando.
drop policy if exists borrar on public.mkt_em_campanas;
create policy borrar on public.mkt_em_campanas for delete to authenticated
  using (public.mkt_es_miembro(empresa_id, true) and estado = 'borrador' and not exists (select 1 from public.mkt_em_cola q where q.campana_id = mkt_em_campanas.id));

-- ─────────────────────────────── reglas (segmentos, condiciones y objetivos)
-- Una regla → SQL sobre «c» (mkt_em_contactos). Los valores van siempre con %L o convertidos a número.
-- desde: dentro de una secuencia, solo cuentan los emails de esta vuelta.
create or replace function public.mkt_em_regla(r jsonb, desde timestamptz default null) returns text
language plpgsql stable set search_path = public as $$
declare k text := r->>'c'; v text := nullif(trim(r->>'v'), ''); d int := coalesce((r->>'dias')::int, 0); n int := coalesce((r->>'n')::int, 1); s text; reciente text; vuelta text := '';
begin
  if d < 0 or d > 3650 or n < 0 or n > 100000 then raise exception 'Número fuera de rango en una condición'; end if;
  if desde is not null then vuelta := format(' and q.creado_at >= %L::timestamptz', desde); end if;
  reciente := case when d > 0 then format(' > now() - interval ''%s days''', d) else ' is not null' end;
  if k in ('lista','etiqueta','campana_recibio','campana_abrio','campana_clic','formulario','crm_etiqueta','en_secuencia','hizo_secuencia','email','nombre') and v is null then
    raise exception 'Hay una condición sin rellenar'; end if;
  s := case k
    when 'lista' then format('%L::uuid = any(c.listas)', v)
    when 'etiqueta' then format('%L = any(c.etiquetas)', v)
    when 'abrio' then 'greatest(c.abierto_at, c.clic_at)' || reciente
    when 'clic' then 'c.clic_at' || reciente
    when 'sin_abrir' then format('c.sin_abrir >= %s', n)
    when 'recibidos' then format('c.recibidos >= %s', n)
    when 'alta' then format('c.created_at > now() - interval ''%s days''', greatest(d, 1))
    when 'campana_recibio' then format('exists (select 1 from mkt_em_cola q where q.contacto_id = c.id and q.campana_id = %L::uuid and q.enviado_at is not null%s)', v, vuelta)
    when 'campana_abrio' then format('exists (select 1 from mkt_em_cola q where q.contacto_id = c.id and q.campana_id = %L::uuid and q.abierto_at is not null%s)', v, vuelta)
    when 'campana_clic' then format('exists (select 1 from mkt_em_cola q where q.contacto_id = c.id and q.campana_id = %L::uuid and q.clic_at is not null%s)', v, vuelta)
    when 'whatsapp' then format('exists (select 1 from mkt_em_cola q where q.contacto_id = c.id and q.wa_at is not null%s)', vuelta)
    when 'formulario' then format('exists (select 1 from mkt_frm_respuestas f where f.empresa_id = c.empresa_id and lower(f.email) = c.email and f.formulario_id = %L::uuid and f.completada_at%s)', v, reciente)
    when 'cita' then format('exists (select 1 from mkt_citas t where t.empresa_id = c.empresa_id and lower(t.email) = c.email%s and t.created_at%s)', case when v is null then '' else format(' and t.estado = %L', v) end, reciente)
    when 'clienta' then '(exists (select 1 from mkt_cl_clientes t where t.empresa_id = c.empresa_id and lower(t.email) = c.email and t.estado = ''activo'') or exists (select 1 from mkt_personas t where t.empresa_id = c.empresa_id and lower(t.email) = c.email and t.venta_at is not null))'
    when 'crm_etiqueta' then format('exists (select 1 from mkt_personas t where t.empresa_id = c.empresa_id and lower(t.email) = c.email and %L = any(t.etiquetas))', v)
    when 'en_secuencia' then format('exists (select 1 from mkt_em_inscritos t where t.contacto_id = c.id and t.secuencia_id = %L::uuid and t.estado = ''activo'')', v)
    when 'hizo_secuencia' then format('exists (select 1 from mkt_em_inscritos t where t.contacto_id = c.id and t.secuencia_id = %L::uuid)', v)
    when 'email' then format('position(lower(%L) in c.email) > 0', v)
    when 'nombre' then format('position(lower(%L) in lower(c.nombre)) > 0', v)
  end;
  if s is null then raise exception 'Condición desconocida: %', k; end if;
  return case when r->>'op' = 'no' then 'not ' else '' end || 'coalesce((' || s || '), false)';
end $$;
create or replace function public.mkt_em_donde(rs jsonb, desde timestamptz default null) returns text
language sql stable set search_path = public as $$
  select coalesce('(' || string_agg(mkt_em_regla(x, desde), case when rs->>'modo' = 'alguna' then ' or ' else ' and ' end) || ')', 'true') from jsonb_array_elements(coalesce(rs->'reglas', '[]')) x;
$$;
create or replace function public.mkt_em_cumple(cto uuid, rs jsonb, desde timestamptz default null) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare ok boolean;
begin
  execute 'select exists (select 1 from mkt_em_contactos c where c.id = $1 and ' || mkt_em_donde(rs, desde) || ')' into ok using cto;
  return ok;
end $$;

-- A quién llega algo: listas (alguna) y segmento a la vez. Sin listas ni segmento, a nadie.
create or replace function public.mkt_em_destinatarios(eid uuid, ls uuid[], seg text, sg uuid) returns setof public.mkt_em_contactos
language plpgsql stable security definer set search_path = public as $$
declare rs jsonb;
begin
  if coalesce(cardinality(ls), 0) = 0 and sg is null then return; end if;
  if sg is not null then select reglas into rs from mkt_em_segmentos where id = sg and empresa_id = eid; if not found then return; end if; end if;
  return query execute 'select * from mkt_em_contactos c where c.empresa_id = $1 and c.estado = ''activo'' and (cardinality($2) = 0 or c.listas && $2)
    and ($3 <> ''activos'' or greatest(c.abierto_at, c.clic_at) > now() - interval ''90 days'' or c.created_at > now() - interval ''30 days'') and ' || mkt_em_donde(rs)
    using eid, coalesce(ls, '{}'), seg;
end $$;
create or replace function public.mkt_em_contar(eid uuid, ls uuid[], seg text) returns integer
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin permiso'; end if;
  return (select count(*) from mkt_em_destinatarios(eid, ls, seg, null));
end $$;
create or replace function public.mkt_em_contar_seg(eid uuid, ls uuid[], seg text, sg uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin permiso'; end if;
  return (select count(*) from mkt_em_destinatarios(eid, ls, seg, sg));
end $$;
drop function if exists public.mkt_em_destinatarios(uuid, uuid[], text);
-- Vista previa de un segmento sin guardarlo: cuántos y unos ejemplos.
create or replace function public.mkt_em_segmento_ver(eid uuid, rs jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin permiso'; end if;
  execute 'with x as (select c.email, c.nombre, c.estado, c.created_at from mkt_em_contactos c where c.empresa_id = $1 and ' || mkt_em_donde(rs) || ')
    select jsonb_build_object(''total'', count(*), ''activos'', count(*) filter (where estado = ''activo''),
      ''ejemplos'', (select coalesce(jsonb_agg(to_jsonb(y)), ''[]'') from (select email, nombre, estado from x order by created_at desc limit 20) y)) from x' into r using eid;
  return r;
end $$;
create or replace function public.mkt_em_segmento_borrar(sg uuid) returns void
language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  select empresa_id into eid from mkt_em_segmentos where id = sg;
  if eid is null or not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  if exists (select 1 from mkt_em_campanas where segmento_id = sg and estado in ('programada')) then raise exception 'Hay una newsletter programada con este segmento'; end if;
  if exists (select 1 from mkt_em_secuencias where empresa_id = eid and estado in ('activa','pausada') and disparadores @> jsonb_build_array(jsonb_build_object('t', 'segmento', 'v', sg))) then
    raise exception 'Una secuencia usa este segmento para empezar'; end if;
  update mkt_em_campanas set segmento_id = null where segmento_id = sg;
  delete from mkt_em_segmentos where id = sg;
end $$;

-- ─────────────────────────────── secuencias: guardar
create or replace function public.mkt_em_aplanar(ps jsonb, fin text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare r jsonb := '{}'; p jsonb; s text; i int;
begin
  for i in 0 .. coalesce(jsonb_array_length(ps), 0) - 1 loop
    p := ps->i; s := coalesce(ps->(i + 1)->>'id', fin);
    r := r || jsonb_build_object(p->>'id', (p - 'si' - 'no') || jsonb_build_object('sig', s)
      || case when p->>'t' in ('si', 'ab') then jsonb_build_object('si', coalesce(p->'si'->0->>'id', s), 'no', coalesce(p->'no'->0->>'id', s)) else '{}'::jsonb end);
    if p->>'t' in ('si', 'ab') then r := r || mkt_em_aplanar(coalesce(p->'si', '[]'), s) || mkt_em_aplanar(coalesce(p->'no', '[]'), s); end if;
  end loop;
  return r;
end $$;
create or replace function public.mkt_em_sec_guardar() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(new.pasos) <> 'array' or jsonb_typeof(new.disparadores) <> 'array' or length(new.pasos::text) > 200000 then raise exception 'Secuencia no válida'; end if;
  new.mapa := mkt_em_aplanar(new.pasos, null);
  new.inicio := new.pasos->0->>'id';
  return new;
end $$;
drop trigger if exists mkt_em_sec_guardar on public.mkt_em_secuencias;
create trigger mkt_em_sec_guardar before insert or update of pasos, disparadores on public.mkt_em_secuencias for each row execute function public.mkt_em_sec_guardar();

create or replace function public.mkt_em_sec_estado(sid uuid, nuevo text) returns void
language plpgsql security definer set search_path = public as $$
declare s mkt_em_secuencias; malo text;
begin
  select * into s from mkt_em_secuencias where id = sid for update;
  if not found or not mkt_es_miembro(s.empresa_id, true) then raise exception 'Sin permiso'; end if;
  if nuevo = 'activa' and s.estado in ('borrador', 'pausada') then
    if (select listo from mkt_em_ajustes where empresa_id = s.empresa_id) is not true then raise exception 'Falta terminar la conexión con Amazon SES (pestaña Ajustes)'; end if;
    if s.inicio is null then raise exception 'La secuencia no tiene pasos'; end if;
    if exists (select 1 from jsonb_each(s.mapa) m where m.value->>'t' = 'email' and not exists (select 1 from mkt_em_campanas k where k.id::text = m.value->>'c' and k.secuencia_id = sid)) then raise exception 'Hay un paso de email sin email'; end if;
    select k.nombre into malo from mkt_em_campanas k where k.secuencia_id = sid and (trim(k.asunto) = '' or jsonb_array_length(k.bloques) = 0) and exists (select 1 from jsonb_each(s.mapa) m where m.value->>'c' = k.id::text) limit 1;
    if malo is not null then raise exception 'Al email «%» le falta el asunto o el contenido', malo; end if;
    -- Que ninguna condición esté a medias: si no se puede leer, avisa ahora y no cuando le toque a alguien.
    perform mkt_em_donde(m.value->'reglas', now()) from jsonb_each(s.mapa) m where m.value ? 'reglas';
    perform mkt_em_donde(s.salida, now());
  elsif nuevo = 'pausada' and s.estado = 'activa' then null;
  elsif nuevo = 'archivada' then
    update mkt_em_inscritos set estado = 'sacado', fin_at = now() where secuencia_id = sid and estado = 'activo';
  else raise exception 'No se puede hacer eso ahora'; end if;
  update mkt_em_secuencias set estado = nuevo, updated_at = now() where id = sid;
end $$;
-- Cambia las fechas. cambios = [{de, a}]: quien ya estaba apuntado a una fecha que se mueve, se mueve con ella y sus esperas se recalculan.
create or replace function public.mkt_em_sec_eventos(sid uuid, lista jsonb, cambios jsonb default '[]') returns void
language plpgsql security definer set search_path = public as $$
declare s mkt_em_secuencias;
begin
  select * into s from mkt_em_secuencias where id = sid for update;
  if not found or not mkt_es_miembro(s.empresa_id, true) then raise exception 'Sin permiso'; end if;
  if jsonb_typeof(lista) <> 'array' or jsonb_array_length(lista) > 200 or exists (select 1 from jsonb_array_elements(lista) x where (x->>'at')::timestamptz is null) then raise exception 'Fechas no válidas'; end if;
  update mkt_em_secuencias set eventos = lista, updated_at = now() where id = sid;
  -- Un solo update con las fechas viejas: si dos se intercambian, nadie se mueve dos veces.
  update mkt_em_inscritos i set evento_at = (x->>'a')::timestamptz from jsonb_array_elements(cambios) x
    where i.secuencia_id = sid and i.estado = 'activo' and i.evento_at = (x->>'de')::timestamptz;
  update mkt_em_inscritos i set evento_enlace = nullif(x->>'enlace', '') from jsonb_array_elements(lista) x
    where i.secuencia_id = sid and i.estado = 'activo' and i.evento_at = (x->>'at')::timestamptz;
  if jsonb_array_length(cambios) > 0 then
    update mkt_em_inscritos i set espera = false, proximo_at = now() where i.secuencia_id = sid and i.estado = 'activo' and i.espera
      and s.mapa->i.paso->>'modo' = 'evento' and i.evento_at in (select (x->>'a')::timestamptz from jsonb_array_elements(cambios) x);
  end if;
end $$;

-- ─────────────────────────────── secuencias: entrar
create or replace function public.mkt_em_evento_sig(evs jsonb) returns jsonb language sql stable as $$
  select x from jsonb_array_elements(evs) x where (x->>'at')::timestamptz > now() order by (x->>'at')::timestamptz limit 1;
$$;
create or replace function public.mkt_em_inscribir(sid uuid, cto uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare s mkt_em_secuencias; ev jsonb; n int;
begin
  select * into s from mkt_em_secuencias where id = sid and estado = 'activa';
  if not found or not exists (select 1 from mkt_em_contactos where id = cto and empresa_id = s.empresa_id and estado = 'activo') then return false; end if;
  ev := mkt_em_evento_sig(s.eventos);
  if s.reentrada = 'una' and exists (select 1 from mkt_em_inscritos where secuencia_id = sid and contacto_id = cto) then return false; end if;
  if s.reentrada = 'evento' then
    if exists (select 1 from mkt_em_inscritos where secuencia_id = sid and contacto_id = cto and evento_at is not distinct from (ev->>'at')::timestamptz) then return false; end if;
    -- Se apunta a la siguiente fecha: deja lo que le quedara de la anterior.
    update mkt_em_inscritos set estado = 'terminado', fin_at = now() where secuencia_id = sid and contacto_id = cto and estado = 'activo';
  end if;
  insert into mkt_em_inscritos (empresa_id, secuencia_id, contacto_id, paso, evento_at, evento_enlace)
  values (s.empresa_id, sid, cto, s.inicio, (ev->>'at')::timestamptz, nullif(ev->>'enlace', '')) on conflict (secuencia_id, contacto_id) where estado = 'activo' do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;
-- Mete de golpe a una lista o segmento (botón «Meter contactos» y secuencias que empiezan por segmento).
create or replace function public.mkt_em_meter_todos(sid uuid, ls uuid[], sg uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare s mkt_em_secuencias; ev jsonb; n int;
begin
  select * into s from mkt_em_secuencias where id = sid and estado = 'activa';
  if not found then return 0; end if;
  ev := mkt_em_evento_sig(s.eventos);
  insert into mkt_em_inscritos (empresa_id, secuencia_id, contacto_id, paso, evento_at, evento_enlace)
  select s.empresa_id, sid, d.id, s.inicio, (ev->>'at')::timestamptz, nullif(ev->>'enlace', '') from mkt_em_destinatarios(s.empresa_id, ls, 'todos', sg) d
  where s.reentrada = 'siempre' or not exists (select 1 from mkt_em_inscritos i where i.secuencia_id = sid and i.contacto_id = d.id
    and (s.reentrada = 'una' or i.evento_at is not distinct from (ev->>'at')::timestamptz))
  on conflict (secuencia_id, contacto_id) where estado = 'activo' do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
create or replace function public.mkt_em_meter(sid uuid, ls uuid[], sg uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare s mkt_em_secuencias;
begin
  select * into s from mkt_em_secuencias where id = sid;
  if not found or not mkt_es_miembro(s.empresa_id, true) then raise exception 'Sin permiso'; end if;
  if s.estado <> 'activa' then raise exception 'Activa la secuencia antes de meter contactos'; end if;
  return mkt_em_meter_todos(sid, ls, sg);
end $$;
create or replace function public.mkt_em_sacar(sid uuid, ids bigint[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from mkt_em_secuencias where id = sid and mkt_es_miembro(empresa_id, true)) then raise exception 'Sin permiso'; end if;
  update mkt_em_inscritos set estado = 'sacado', fin_at = now() where secuencia_id = sid and id = any(ids) and estado = 'activo';
  get diagnostics n = row_count;
  return n;
end $$;
create or replace function public.mkt_em_hay_disparo(eid uuid, tipo text, v text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from mkt_em_secuencias s, jsonb_array_elements(s.disparadores) d where s.empresa_id = eid and s.estado = 'activa' and d->>'t' = tipo and (coalesce(d->>'v', '') = '' or d->>'v' = v));
$$;
create or replace function public.mkt_em_disparar(eid uuid, cto uuid, tipo text, v text) returns void
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  for sid in select distinct s.id from mkt_em_secuencias s, jsonb_array_elements(s.disparadores) d
    where s.empresa_id = eid and s.estado = 'activa' and d->>'t' = tipo and (coalesce(d->>'v', '') = '' or d->>'v' = v) loop
    perform mkt_em_inscribir(sid, cto);
  end loop;
end $$;
-- Entra en una lista o recibe una etiqueta. Las importaciones no disparan nada (mkt.em_sin_disparos): se meten a propósito.
-- Quien deja de recibir emails sale de todas sus secuencias.
create or replace function public.mkt_em_contacto_cambia() returns trigger
language plpgsql security definer set search_path = public as $$
declare x text;
begin
  if tg_op = 'UPDATE' and new.estado <> 'activo' and old.estado = 'activo' then
    update mkt_em_inscritos set estado = 'baja', fin_at = now() where contacto_id = new.id and estado = 'activo';
  end if;
  if new.estado <> 'activo' or current_setting('mkt.em_sin_disparos', true) = '1' then return null; end if;
  for x in select unnest(new.listas)::text except select unnest(case when tg_op = 'UPDATE' then old.listas else '{}' end)::text loop perform mkt_em_disparar(new.empresa_id, new.id, 'lista', x); end loop;
  for x in select unnest(new.etiquetas) except select unnest(case when tg_op = 'UPDATE' then old.etiquetas else '{}' end) loop perform mkt_em_disparar(new.empresa_id, new.id, 'etiqueta', x); end loop;
  return null;
exception when others then raise warning 'mkt_em_contacto_cambia: %', sqlerrm; return null;
end $$;
drop trigger if exists mkt_em_contacto_cambia on public.mkt_em_contactos;
create trigger mkt_em_contacto_cambia after insert or update of listas, etiquetas, estado on public.mkt_em_contactos for each row execute function public.mkt_em_contacto_cambia();

-- Formularios: entra en las listas enlazadas y en las secuencias que empiezan con él. Un fallo aquí nunca rompe el formulario.
create or replace function public.mkt_em_de_formulario() returns trigger
language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(new.email)); ls uuid[]; cto uuid; sec boolean;
begin
  if new.completada_at is null or not coalesce(mkt_em_email_ok(e), false) then return new; end if;
  if tg_op = 'UPDATE' and old.completada_at is not null and old.email is not distinct from new.email then return new; end if;
  select array_agg(id) into ls from mkt_em_listas where empresa_id = new.empresa_id and new.formulario_id = any(formularios);
  sec := mkt_em_hay_disparo(new.empresa_id, 'formulario', new.formulario_id::text);
  if ls is null and not sec then return new; end if;
  insert into mkt_em_contactos as c (empresa_id, email, nombre, listas, origen)
  values (new.empresa_id, e, nullif(trim(new.nombre), ''), coalesce(ls, '{}'), 'Formulario: ' || coalesce((select nombre from mkt_frm_formularios where id = new.formulario_id), ''))
  on conflict (empresa_id, email) do update set nombre = coalesce(c.nombre, excluded.nombre),
    listas = (select coalesce(array_agg(distinct x), '{}') from unnest(c.listas || excluded.listas) x),
    -- Vuelve a apuntarse: si estaba dormido, despierta.
    estado = case when c.estado = 'dormido' then 'activo' else c.estado end, sin_abrir = case when c.estado = 'dormido' then 0 else c.sin_abrir end
  returning id into cto;
  if sec then perform mkt_em_disparar(new.empresa_id, cto, 'formulario', new.formulario_id::text); end if;
  return new;
exception when others then raise warning 'mkt_em_de_formulario: %', sqlerrm; return new;
end $$;
-- Llamadas: al reservar o cambiar de estado (no asiste, cancelada…).
create or replace function public.mkt_em_de_cita() returns trigger
language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(new.email)); cto uuid;
begin
  if tg_op = 'UPDATE' and new.estado is not distinct from old.estado then return null; end if;
  if not coalesce(mkt_em_email_ok(e), false) or not mkt_em_hay_disparo(new.empresa_id, 'cita', new.estado) then return null; end if;
  insert into mkt_em_contactos as c (empresa_id, email, nombre, origen) values (new.empresa_id, e, nullif(trim(new.nombre), ''), 'Reservó una llamada')
  on conflict (empresa_id, email) do update set nombre = coalesce(c.nombre, excluded.nombre), estado = case when c.estado = 'dormido' then 'activo' else c.estado end returning id into cto;
  perform mkt_em_disparar(new.empresa_id, cto, 'cita', new.estado);
  return null;
exception when others then raise warning 'mkt_em_de_cita: %', sqlerrm; return null;
end $$;
drop trigger if exists zz_mkt_em_de_cita on public.mkt_citas;
create trigger zz_mkt_em_de_cita after insert or update of estado on public.mkt_citas for each row execute function public.mkt_em_de_cita();

-- ─────────────────────────────── secuencias: el motor
-- null = ahora se puede enviar; si no, cuándo abre el horario.
create or replace function public.mkt_em_abre(eid uuid) returns timestamptz language plpgsql stable security definer set search_path = public as $$
declare a mkt_em_ajustes; l timestamp := now() at time zone 'Europe/Madrid'; h int := extract(hour from l);
begin
  select * into a from mkt_em_ajustes where empresa_id = eid;
  if not found or (h >= a.hora_desde and h < a.hora_hasta) then return null; end if;
  return (date_trunc('day', l) + make_interval(days => case when h < a.hora_desde then 0 else 1 end, hours => a.hora_desde)) at time zone 'Europe/Madrid';
end $$;
-- Hasta cuándo espera un paso «espera». modo: tiempo {n,u} · hora {dias[1-7],hora} · fecha {at} · evento {min} o {d,hora} · condicion {reglas,n,u}
create or replace function public.mkt_em_hasta(p jsonb, ev timestamptz) returns timestamptz
language plpgsql stable set search_path = public as $$
declare l timestamp := now() at time zone 'Europe/Madrid'; h time := coalesce(nullif(p->>'hora', ''), '10:00')::time; d date; i int;
begin
  case p->>'modo'
    when 'tiempo', 'condicion' then return now() + make_interval(mins => (coalesce((p->>'n')::numeric, 1) * case p->>'u' when 'm' then 1 when 'h' then 60 else 1440 end)::int);
    when 'fecha' then return (p->>'at')::timestamptz;
    when 'hora' then
      for i in 0 .. 7 loop d := l::date + i;
        if d + h > l and (coalesce(jsonb_array_length(p->'dias'), 0) = 0 or p->'dias' @> to_jsonb(extract(isodow from d)::int)) then return (d + h) at time zone 'Europe/Madrid'; end if;
      end loop;
      return null;
    when 'evento' then
      if p ? 'd' then return ((ev at time zone 'Europe/Madrid')::date + (p->>'d')::int + h) at time zone 'Europe/Madrid'; end if;
      return ev + make_interval(mins => coalesce((p->>'min')::int, 0));
    else return now();
  end case;
end $$;
-- La espera ya pasó: salta hasta la siguiente (sin mandar lo que iba detrás).
create or replace function public.mkt_em_saltar(m jsonb, pid text) returns text language plpgsql immutable as $$
declare n int := 0;
begin
  while pid is not null and coalesce(m->pid->>'t', 'fin') not in ('espera', 'fin') and n < 500 loop pid := m->pid->>'sig'; n := n + 1; end loop;
  return pid;
end $$;
-- Mueve a una persona hasta que le toque esperar o termine.
create or replace function public.mkt_em_mover(iid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare i mkt_em_inscritos; s mkt_em_secuencias; c mkt_em_contactos; p jsonb; h timestamptz; n int := 0; fin text; v text;
begin
  select * into i from mkt_em_inscritos where id = iid and estado = 'activo' for update;
  if not found then return; end if;
  select * into s from mkt_em_secuencias where id = i.secuencia_id;
  loop
    n := n + 1;
    if n > 60 then raise exception 'La secuencia da vueltas sin ninguna espera'; end if;
    select * into c from mkt_em_contactos where id = i.contacto_id;
    if c.estado <> 'activo' then fin := 'baja'; exit; end if;
    if jsonb_array_length(coalesce(s.salida->'reglas', '[]')) > 0 and mkt_em_cumple(c.id, s.salida, i.entro_at) then fin := 'cumplido'; exit; end if;
    if i.paso is not null and not s.mapa ? i.paso then i.paso := case when s.mapa ? i.siguiente then i.siguiente end; i.espera := false; end if;
    if i.paso is null then fin := 'terminado'; exit; end if;
    p := s.mapa->i.paso; v := nullif(p->>'v', '');
    case p->>'t'
      when 'email' then
        if s.horario and coalesce((p->>'siempre')::boolean, false) is not true then
          h := mkt_em_abre(s.empresa_id);
          if h is not null then i.proximo_at := h; i.siguiente := p->>'sig'; exit; end if;
        end if;
        insert into mkt_em_cola (empresa_id, campana_id, contacto_id, inscrito, prioridad, caduca_at)
        values (s.empresa_id, (p->>'c')::uuid, c.id, i.id, 5, now() + make_interval(hours => greatest(1, coalesce((p->>'caduca')::int, 24)))) on conflict (campana_id, contacto_id, inscrito) do nothing;
        i.paso := p->>'sig';
      when 'espera' then
        if not i.espera then
          h := mkt_em_hasta(p, i.evento_at);
          if h is null or (p->>'modo' in ('fecha', 'evento') and h < now() - interval '10 minutes') then i.paso := mkt_em_saltar(s.mapa, p->>'sig'); continue; end if;
          if p->>'modo' = 'condicion' then
            if mkt_em_cumple(c.id, p->'reglas', i.entro_at) then i.paso := p->>'sig'; continue; end if;
            i.hasta_at := h; h := least(h, now() + interval '5 minutes');
          end if;
          if h <= now() then i.paso := p->>'sig'; continue; end if;
          i.espera := true; i.proximo_at := h; i.siguiente := p->>'sig'; exit;
        end if;
        if p->>'modo' = 'condicion' and i.hasta_at > now() and not mkt_em_cumple(c.id, p->'reglas', i.entro_at) then i.proximo_at := least(i.hasta_at, now() + interval '5 minutes'); exit; end if;
        i.espera := false; i.paso := p->>'sig';
      when 'si' then i.paso := case when mkt_em_cumple(c.id, p->'reglas', i.entro_at) then p->>'si' else p->>'no' end;
      when 'ab' then i.paso := case when random() * 100 < coalesce((p->>'pct')::numeric, 50) then p->>'si' else p->>'no' end;
      when 'etiqueta' then
        if v is not null then
          if p->>'donde' = 'crm' then
            update mkt_personas set etiquetas = case when p->>'op' = 'quitar' then array_remove(etiquetas, v) when v = any(coalesce(etiquetas, '{}')) then etiquetas else coalesce(etiquetas, '{}') || v end
              where empresa_id = s.empresa_id and lower(email) = c.email;
          else
            update mkt_em_contactos set etiquetas = case when p->>'op' = 'quitar' then array_remove(etiquetas, v) when v = any(etiquetas) then etiquetas else etiquetas || v end where id = c.id;
          end if;
        end if;
        i.paso := p->>'sig';
      when 'lista' then
        if exists (select 1 from mkt_em_listas where id::text = v and empresa_id = s.empresa_id) then
          update mkt_em_contactos set listas = case when p->>'op' = 'quitar' then array_remove(listas, v::uuid) when v::uuid = any(listas) then listas else listas || v::uuid end where id = c.id;
        end if;
        i.paso := p->>'sig';
      when 'secuencia' then
        if p->>'op' = 'salir' then update mkt_em_inscritos set estado = 'sacado', fin_at = now() where contacto_id = c.id and secuencia_id::text = v and secuencia_id <> s.id and estado = 'activo';
        elsif v is not null and v <> s.id::text and exists (select 1 from mkt_em_secuencias where id::text = v and empresa_id = s.empresa_id) then perform mkt_em_inscribir(v::uuid, c.id); end if;
        i.paso := p->>'sig';
      when 'aviso', 'webhook' then
        if v is not null then insert into mkt_em_salientes (empresa_id, secuencia_id, tipo, destino, datos) values (s.empresa_id, s.id, p->>'t', v,
          jsonb_build_object('secuencia', s.nombre, 'email', c.email, 'nombre', c.nombre, 'etiquetas', c.etiquetas, 'texto', p->>'texto', 'evento_at', i.evento_at)); end if;
        i.paso := p->>'sig';
      when 'ir' then i.paso := case when s.mapa ? v then v end;
      when 'fin' then fin := 'terminado'; exit;
      else i.paso := p->>'sig';
    end case;
  end loop;
  update mkt_em_inscritos set paso = i.paso, siguiente = i.siguiente, espera = i.espera, proximo_at = i.proximo_at, hasta_at = i.hasta_at,
    estado = coalesce(fin, 'activo'), fin_at = case when fin is not null then now() end where id = iid and estado = 'activo';
end $$;
create or replace function public.mkt_em_avanzar(tope integer default 1500) returns integer
language plpgsql security definer set search_path = public as $$
declare iid bigint; n int := 0;
begin
  for iid in select i.id from mkt_em_inscritos i join mkt_em_secuencias s on s.id = i.secuencia_id where i.estado = 'activo' and i.proximo_at <= now() and s.estado = 'activa' order by i.proximo_at limit tope loop
    begin perform mkt_em_mover(iid);
    exception when others then update mkt_em_inscritos set estado = 'error', error = left(sqlerrm, 300), fin_at = now() where id = iid; end;
    n := n + 1;
  end loop;
  return n;
end $$;
-- Cuántos hay en cada paso y cómo han acabado.
create or replace function public.mkt_em_sec_cuentas(sid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from mkt_em_secuencias where id = sid and mkt_es_miembro(empresa_id)) then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'estados', (select coalesce(jsonb_object_agg(estado, n), '{}') from (select estado, count(*) n from mkt_em_inscritos where secuencia_id = sid group by 1) t),
    'pasos', (select coalesce(jsonb_object_agg(paso, n), '{}') from (select paso, count(*) n from mkt_em_inscritos where secuencia_id = sid and estado = 'activo' and paso is not null group by 1) t));
end $$;
create or replace function public.mkt_em_secs_resumen(eid uuid) returns table (id uuid, dentro bigint, total bigint, cumplidos bigint)
language sql stable security definer set search_path = public as $$
  select secuencia_id, count(*) filter (where estado = 'activo'), count(*), count(*) filter (where estado = 'cumplido') from mkt_em_inscritos where empresa_id = eid and mkt_es_miembro(eid) group by 1;
$$;

-- ─────────────────────────────── cola: ahora también lleva los emails de las secuencias
-- Las secuencias no miran el horario aquí (ya lo miran al avanzar): un «empezamos en 15 minutos» tiene que salir a su hora.
create or replace function public.mkt_em_libres(eid uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
declare a mkt_em_ajustes;
begin
  select * into a from mkt_em_ajustes where empresa_id = eid;
  if not found or not a.listo or a.pausado_motivo is not null then return 0; end if;
  return greatest(0, mkt_em_cupo(eid) - coalesce((select enviados from mkt_em_dias where empresa_id = eid and dia = (now() at time zone 'Europe/Madrid')::date), 0));
end $$;
create or replace function public.mkt_em_hueco(eid uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when mkt_em_abre(eid) is null then mkt_em_libres(eid) else 0 end;
$$;
create or replace function public.mkt_em_preparar(cid uuid, urls text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare c mkt_em_campanas; n int;
begin
  select * into c from mkt_em_campanas where id = cid and estado = 'programada' for update;
  if not found then return 0; end if;
  insert into mkt_em_cola (empresa_id, campana_id, contacto_id, prioridad)
  select c.empresa_id, c.id, d.id, case when d.clic_at > now() - interval '60 days' then 3 when d.abierto_at > now() - interval '60 days' then 2 when d.enviado_at is null then 1 else 0 end
  from mkt_em_destinatarios(c.empresa_id, c.listas, c.segmento, c.segmento_id) d on conflict (campana_id, contacto_id, inscrito) do nothing;
  get diagnostics n = row_count;
  update mkt_em_campanas set estado = 'enviando', enlaces = coalesce(urls, '{}'), total = n where id = cid;
  return n;
end $$;
-- Empresas con algo que se puede enviar ahora.
create or replace function public.mkt_em_con_cola() returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.empresa_id from mkt_em_ajustes a where mkt_em_libres(a.empresa_id) > 0 and exists (
    select 1 from mkt_em_cola q join mkt_em_campanas k on k.id = q.campana_id left join mkt_em_secuencias s on s.id = k.secuencia_id
    where q.empresa_id = a.empresa_id and q.estado = 'pendiente' and q.proximo_at <= now() and (s.estado = 'activa' or (k.estado = 'enviando' and mkt_em_abre(a.empresa_id) is null)));
$$;
drop function if exists public.mkt_em_tomar(uuid, integer);
create function public.mkt_em_tomar(eid uuid, n integer)
returns table (id bigint, campana_id uuid, token uuid, email text, nombre text, baja uuid, intentos integer, evento_at timestamptz, evento_enlace text)
language plpgsql security definer set search_path = public as $$
declare hoy date := (now() at time zone 'Europe/Madrid')::date; libres int; cup int; cogidos int; abierto boolean := mkt_em_abre(eid) is null;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_em' || eid::text));
  cup := mkt_em_cupo(eid);
  libres := least(n, mkt_em_libres(eid));
  if libres <= 0 then return; end if;
  update mkt_em_cola q set estado = 'omitido', error = 'Ya no recibe emails (' || c.estado || ')'
    from mkt_em_contactos c, mkt_em_campanas k
    where q.empresa_id = eid and q.estado = 'pendiente' and c.id = q.contacto_id and k.id = q.campana_id and (k.estado = 'enviando' or k.secuencia_id is not null) and c.estado <> 'activo';
  update mkt_em_cola q set estado = 'omitido', error = 'Salió de la secuencia'
    from mkt_em_inscritos i where q.empresa_id = eid and q.estado = 'pendiente' and q.inscrito = i.id and i.estado in ('cumplido', 'sacado', 'baja');
  return query
  with sel as (
    select q.id from mkt_em_cola q join mkt_em_campanas k on k.id = q.campana_id left join mkt_em_secuencias s on s.id = k.secuencia_id
    where q.empresa_id = eid and q.estado = 'pendiente' and q.proximo_at <= now() and (s.estado = 'activa' or (k.estado = 'enviando' and abierto))
    order by (k.secuencia_id is null), k.programada_at, q.prioridad desc, q.id limit libres for update of q skip locked
  ), up as (
    update mkt_em_cola q set estado = 'enviando', tomado_at = now(), intentos = q.intentos + 1 from sel where q.id = sel.id returning q.*
  )
  select up.id, up.campana_id, up.token, c.email, c.nombre, c.token, up.intentos, i.evento_at, i.evento_enlace
    from up join mkt_em_contactos c on c.id = up.contacto_id left join mkt_em_inscritos i on i.id = up.inscrito;
  get diagnostics cogidos = row_count;
  if cogidos > 0 then
    insert into mkt_em_dias as d (empresa_id, dia, cupo, enviados) values (eid, hoy, cup, cogidos)
    on conflict (empresa_id, dia) do update set enviados = d.enviados + cogidos;
  end if;
end $$;
-- Los emails de una secuencia se pueden editar en marcha: sus enlaces se añaden al final y nunca cambian de número.
create or replace function public.mkt_em_enlaces(cid uuid, urls text[]) returns integer[]
language plpgsql security definer set search_path = public as $$
declare e text[]; u text; r int[] := '{}';
begin
  select coalesce(enlaces, '{}') into e from mkt_em_campanas where id = cid for update;
  if not found then return null; end if;
  foreach u in array coalesce(urls, '{}') loop
    if array_position(e, u) is null then e := e || u; end if;
    r := r || (array_position(e, u) - 1);
  end loop;
  update mkt_em_campanas set enlaces = e where id = cid and enlaces is distinct from e;
  return r;
end $$;
create or replace function public.mkt_em_resultado(eid uuid, filas jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare vueltos int;
begin
  update mkt_em_cola q set estado = x.e, mid = coalesce(x.mid, q.mid), error = left(x.error, 300),
    enviado_at = case when x.e = 'enviado' then now() else q.enviado_at end,
    proximo_at = case when x.e = 'pendiente' then now() + make_interval(mins => 2 * q.intentos) else q.proximo_at end
  from jsonb_to_recordset(filas) as x(id bigint, e text, mid text, error text) where q.id = x.id and q.empresa_id = eid;
  update mkt_em_contactos c set enviado_at = now(), recibidos = c.recibidos + t.n, sin_abrir = c.sin_abrir + t.n
    from (select q.contacto_id, count(*)::int n from mkt_em_cola q join jsonb_to_recordset(filas) as x(id bigint, e text) on q.id = x.id where x.e = 'enviado' and q.empresa_id = eid group by 1) t where c.id = t.contacto_id;
  select count(*) into vueltos from jsonb_to_recordset(filas) as x(id bigint, e text) where x.e in ('pendiente', 'fallido');
  update mkt_em_dias set enviados = greatest(0, enviados - vueltos) where empresa_id = eid and dia = (now() at time zone 'Europe/Madrid')::date;
end $$;

create or replace function public.mkt_em_programar(cid uuid, cuando timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
declare c mkt_em_campanas; a mkt_em_ajustes;
begin
  select * into c from mkt_em_campanas where id = cid for update;
  if not found or not mkt_es_miembro(c.empresa_id, true) then raise exception 'Sin permiso'; end if;
  if c.secuencia_id is not null then raise exception 'Este email es de una secuencia: lo envía ella'; end if;
  if c.estado <> 'borrador' then raise exception 'La newsletter ya está en marcha'; end if;
  select * into a from mkt_em_ajustes where empresa_id = c.empresa_id;
  if a.listo is not true then raise exception 'Falta terminar la conexión con Amazon SES (pestaña Ajustes)'; end if;
  if trim(a.direccion) = '' or trim(a.remitente) = '' then raise exception 'Faltan el nombre del remitente o la dirección postal del pie (pestaña Ajustes)'; end if;
  if trim(c.asunto) = '' then raise exception 'Falta el asunto'; end if;
  if jsonb_array_length(c.bloques) = 0 then raise exception 'El email está vacío'; end if;
  if not exists (select 1 from mkt_em_destinatarios(c.empresa_id, c.listas, c.segmento, c.segmento_id)) then raise exception 'No hay nadie a quien enviarlo: elige una lista o un segmento con contactos'; end if;
  update mkt_em_campanas set estado = 'programada', programada_at = greatest(cuando, now()) where id = cid;
end $$;

-- Abrir o hacer clic pone a cero los «seguidos sin abrir», despierta a quien estaba dormido y puede empezar una secuencia.
create or replace function public.mkt_em_actividad(cto uuid, cid uuid, clic boolean) returns void
language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  update mkt_em_contactos set abierto_at = now(), clic_at = case when clic then now() else clic_at end, sin_abrir = 0,
    estado = case when estado = 'dormido' then 'activo' else estado end, motivo = case when estado = 'dormido' then 'Volvió a abrir' else motivo end, estado_at = case when estado = 'dormido' then now() else estado_at end
    where id = cto returning empresa_id into eid;
  perform mkt_em_disparar(eid, cto, case when clic then 'clic' else 'abre' end, cid::text);
exception when others then raise warning 'mkt_em_actividad: %', sqlerrm;
end $$;
create or replace function public.mkt_em_clic(c uuid, n integer, t uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare u text; q mkt_em_cola; cod text; w text;
begin
  select enlaces[n + 1] into u from mkt_em_campanas where id = c;
  if u is null then return null; end if;
  if t is null then return u; end if;
  select * into q from mkt_em_cola where token = t and campana_id = c for update;
  if not found then return u; end if;
  if mkt_em_enlace_wa(u, 'x') is not null then
    cod := coalesce(q.codigo, mkt_em_codigo());
    w := mkt_em_enlace_wa(u, cod);
  end if;
  update mkt_em_cola set clic_at = coalesce(clic_at, now()), abierto_at = coalesce(abierto_at, now()),
    clicados = case when n = any(clicados) then clicados else clicados || n end,
    codigo = coalesce(codigo, cod), wa_clic_at = case when w is not null then coalesce(wa_clic_at, now()) else wa_clic_at end where id = q.id;
  perform mkt_em_actividad(q.contacto_id, c, true);
  insert into mkt_em_clics as k (campana_id, n, clics) values (c, n, 1) on conflict on constraint mkt_em_clics_pkey do update set clics = k.clics + 1;
  return coalesce(w, u);
end $$;
create or replace function public.mkt_em_abrir(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cto uuid; cid uuid;
begin
  update mkt_em_cola set abierto_at = now() where token = t and abierto_at is null returning contacto_id, campana_id into cto, cid;
  if cto is not null then perform mkt_em_actividad(cto, cid, false); end if;
end $$;
create or replace function public.mkt_em_wa_dispara() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.wa_at is null and new.wa_at is not null then perform mkt_em_disparar(new.empresa_id, new.contacto_id, 'whatsapp', new.campana_id::text); end if;
  return null;
exception when others then raise warning 'mkt_em_wa_dispara: %', sqlerrm; return null;
end $$;
drop trigger if exists mkt_em_wa_dispara on public.mkt_em_cola;
create trigger mkt_em_wa_dispara after update of wa_at on public.mkt_em_cola for each row execute function public.mkt_em_wa_dispara();

-- ─────────────────────────────── contactos: importar, etiquetar y acciones
create or replace function public.mkt_em_importar(eid uuid, lista uuid, filas jsonb, p_origen text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tot int; buenos int; nuevos int; excl int;
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  if not exists (select 1 from mkt_em_listas where id = lista and empresa_id = eid) then raise exception 'Lista no encontrada'; end if;
  if jsonb_typeof(filas) <> 'array' or jsonb_array_length(filas) > 5000 then raise exception 'Máximo 5.000 filas por tanda'; end if;
  if coalesce(trim(p_origen), '') = '' then raise exception 'Falta de dónde salen los contactos'; end if;
  perform set_config('mkt.em_sin_disparos', '1', true);   -- importar no mete a nadie en secuencias
  tot := jsonb_array_length(filas);
  with f as (
    select distinct on (e) e, nullif(left(trim(x->>'nombre'), 120), '') n
    from (select x, lower(trim(x->>'email')) e from jsonb_array_elements(filas) x) y where mkt_em_email_ok(e) order by e
  ), ins as (
    insert into mkt_em_contactos as c (empresa_id, email, nombre, listas, origen)
    select eid, e, n, array[lista], left(trim(p_origen), 200) from f
    on conflict (empresa_id, email) do update set
      nombre = coalesce(c.nombre, excluded.nombre),
      listas = case when lista = any(c.listas) then c.listas else c.listas || lista end
    returning (xmax = 0) nuevo, estado
  )
  select count(*), count(*) filter (where nuevo), count(*) filter (where estado <> 'activo') into buenos, nuevos, excl from ins;
  return jsonb_build_object('recibidos', tot, 'validos', buenos, 'nuevos', nuevos, 'excluidos', excl);
end $$;
create or replace function public.mkt_em_contacto_accion(eid uuid, ids uuid[], accion text, lista uuid default null) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  if accion = 'quitar_lista' then
    update mkt_em_contactos set listas = array_remove(listas, lista) where empresa_id = eid and id = any(ids);
  elsif accion = 'baja' then
    update mkt_em_contactos set estado = 'baja', estado_at = now(), motivo = 'A mano' where empresa_id = eid and id = any(ids) and estado in ('activo', 'dormido');
  elsif accion = 'reactivar' then
    update mkt_em_contactos set estado = 'activo', estado_at = now(), motivo = 'Reactivado a mano', sin_abrir = 0 where empresa_id = eid and id = any(ids) and estado in ('baja', 'dormido');
  else raise exception 'Acción no válida'; end if;
  get diagnostics n = row_count;
  return n;
end $$;
create or replace function public.mkt_em_etiquetar(eid uuid, ids uuid[], etiqueta text, poner boolean) returns void
language plpgsql security definer set search_path = public as $$
declare e text := left(trim(etiqueta), 60);
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  if coalesce(e, '') = '' then raise exception 'Escribe la etiqueta'; end if;
  update mkt_em_contactos set etiquetas = case when not poner then array_remove(etiquetas, e) when e = any(etiquetas) then etiquetas else etiquetas || e end where empresa_id = eid and id = any(ids);
end $$;
create or replace function public.mkt_em_etiquetas(eid uuid) returns table (etiqueta text, n bigint)
language sql stable security definer set search_path = public as $$
  select e, count(*) from mkt_em_contactos c, unnest(c.etiquetas) e where c.empresa_id = eid and mkt_es_miembro(eid) group by 1 order by 1 limit 500;
$$;

-- ─────────────────────────────── limpieza: dejar de escribir a quien nunca abre
-- «Dormido» = guardado pero sin emails. Si algún día abre un email antiguo o rellena un formulario, vuelve solo.
create or replace function public.mkt_em_dormibles(eid uuid, n integer, dias integer) returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from mkt_em_contactos where empresa_id = eid and estado = 'activo' and sin_abrir >= greatest(n, 3)
    and coalesce(greatest(abierto_at, clic_at), created_at) < now() - make_interval(days => greatest(dias, 7));
$$;
create or replace function public.mkt_em_limpieza(eid uuid, n integer, dias integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin permiso'; end if;
  return jsonb_build_object('dormibles', (select count(*) from mkt_em_dormibles(eid, n, dias)),
    'estados', (select coalesce(jsonb_object_agg(estado, x), '{}') from (select estado, count(*) x from mkt_em_contactos where empresa_id = eid group by 1) t));
end $$;
create or replace function public.mkt_em_dormir(eid uuid, n integer, dias integer) returns integer
language plpgsql security definer set search_path = public as $$
declare t int;
begin
  update mkt_em_contactos set estado = 'dormido', estado_at = now(), motivo = format('%s emails seguidos sin abrir', sin_abrir) where id in (select mkt_em_dormibles(eid, n, dias));
  get diagnostics t = row_count;
  return t;
end $$;
create or replace function public.mkt_em_limpiar(eid uuid, n integer, dias integer) returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  return mkt_em_dormir(eid, n, dias);
end $$;
create or replace function public.mkt_em_despertar(eid uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare t int;
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  update mkt_em_contactos set estado = 'activo', estado_at = now(), motivo = 'Despertado a mano', sin_abrir = 0 where empresa_id = eid and estado = 'dormido';
  get diagnostics t = row_count;
  return t;
end $$;
create or replace function public.mkt_em_limpieza_auto(eid uuid, activa boolean, n integer, dias integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin permiso'; end if;
  insert into mkt_em_ajustes (empresa_id, limpieza) values (eid, jsonb_build_object('auto', activa, 'n', greatest(n, 3), 'dias', greatest(dias, 7)))
  on conflict (empresa_id) do update set limpieza = excluded.limpieza;
end $$;

-- ─────────────────────────────── cada minuto
create or replace function public.mkt_em_recontar(cid uuid) returns void
language sql security definer set search_path = public as $$
  update mkt_em_campanas k set enviados = s.env, entregados = s.ent, abiertos = s.abi, clics = s.cli, rebotes = s.reb, quejas = s.que, bajas = s.baj, fallidos = s.fal, whatsapps = s.wa,
    total = case when k.secuencia_id is not null then s.tot else k.total end,
    estado = case when k.estado = 'enviando' and s.quedan = 0 then 'enviada' else k.estado end,
    terminada_at = case when k.estado = 'enviando' and s.quedan = 0 then now() else k.terminada_at end
  from (select count(*) tot, count(*) filter (where enviado_at is not null) env, count(*) filter (where entregado_at is not null) ent, count(*) filter (where abierto_at is not null) abi,
      count(*) filter (where clic_at is not null) cli, count(*) filter (where rebote_at is not null) reb, count(*) filter (where queja_at is not null) que,
      count(*) filter (where baja_at is not null) baj, count(*) filter (where wa_at is not null) wa, count(*) filter (where estado in ('fallido', 'revisar')) fal, count(*) filter (where estado in ('pendiente', 'enviando')) quedan
    from mkt_em_cola where campana_id = cid) s
  where k.id = cid;
$$;
create or replace function public.mkt_em_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare
  ult bigint := nullif((select valor from mkt_config where clave = 'em_tick_req'), '')::bigint;
  ult_at timestamptz := nullif((select valor from mkt_config where clave = 'em_tick_at'), '')::timestamptz;
  l timestamp := now() at time zone 'Europe/Madrid'; m int := extract(minute from now()); req bigint; k uuid; r record;
begin
  if not pg_try_advisory_xact_lock(hashtext('mkt_em_tick')) then return; end if;   -- el minuto anterior aún no ha acabado
  -- Cortados a mitad (más de 10 min «enviando»): no se repiten, porque pueden haber salido.
  update mkt_em_cola set estado = 'revisar', error = 'Se cortó a mitad de envío; no se repite para no mandarlo dos veces' where estado = 'enviando' and tomado_at < now() - interval '10 minutes';
  update mkt_em_cola set estado = 'omitido', error = 'No salió a tiempo (máximo de emails del día o envíos parados)' where estado = 'pendiente' and caduca_at < now();
  if m = 7 then
    for r in select s.id, (d->>'v')::uuid v from mkt_em_secuencias s, jsonb_array_elements(s.disparadores) d where s.estado = 'activa' and d->>'t' = 'segmento' and coalesce(d->>'v', '') <> '' loop
      begin perform mkt_em_meter_todos(r.id, '{}', r.v); exception when others then raise warning 'mkt_em segmento %: %', r.id, sqlerrm; end;
    end loop;
  end if;
  if m = 20 and extract(hour from l) = 4 then
    perform mkt_em_dormir(empresa_id, (limpieza->>'n')::int, (limpieza->>'dias')::int) from mkt_em_ajustes where (limpieza->>'auto')::boolean;
  end if;
  perform mkt_em_avanzar();
  for k in select id from mkt_em_campanas where estado = 'enviando'
    or (m % 10 = 0 and estado in ('pausada', 'enviada', 'cancelada') and programada_at > now() - interval '15 days')
    or (m % 5 = 0 and secuencia_id in (select id from mkt_em_secuencias where estado in ('activa', 'pausada'))) loop
    perform mkt_em_recontar(k);
  end loop;
  if ult is not null and ult_at > now() - interval '160 seconds' and not exists (select 1 from net._http_response where id = ult) then return; end if;
  if not exists (select 1 from mkt_em_campanas where estado = 'programada' and programada_at <= now())
     and not exists (select 1 from mkt_em_salientes where estado = 'pendiente' and proximo_at <= now())
     and not exists (select 1 from mkt_em_con_cola())
  then return; end if;
  req := net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-emails?accion=tick',
    headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from mkt_config where clave='sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
  insert into mkt_config (clave, valor) values ('em_tick_req', req::text), ('em_tick_at', now()::text) on conflict (clave) do update set valor = excluded.valor;
end $$;

-- ─────────────────────────────── quién puede llamar a cada función
do $$ declare f record; begin
  for f in select oid::regprocedure s, proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'mkt\_em\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    execute format('grant execute on function %s to service_role', f.s);
    if f.proname in ('mkt_em_importar','mkt_em_contacto_accion','mkt_em_borrar_lista','mkt_em_contar','mkt_em_listas_cuenta','mkt_em_programar','mkt_em_accion','mkt_em_reanudar','mkt_em_resumen',
      'mkt_em_contar_seg','mkt_em_segmento_ver','mkt_em_segmento_borrar','mkt_em_sec_estado','mkt_em_sec_eventos','mkt_em_meter','mkt_em_sacar','mkt_em_sec_cuentas','mkt_em_secs_resumen',
      'mkt_em_etiquetar','mkt_em_etiquetas','mkt_em_limpieza','mkt_em_limpiar','mkt_em_despertar','mkt_em_limpieza_auto') then
      execute format('grant execute on function %s to authenticated', f.s);
    elsif f.proname in ('mkt_em_baja_ver','mkt_em_baja','mkt_em_volver','mkt_em_clic','mkt_em_abrir') then
      execute format('grant execute on function %s to anon, authenticated', f.s);
    end if;
  end loop;
end $$;
