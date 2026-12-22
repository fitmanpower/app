-- Salas de clases: nuestra propia sala para las clases del webinar (/clase/<slug>), con chat, comentarios en pantalla y guion programado.
--  · mkt_salas: la clase (se reutiliza cada semana): modo directo, vídeo o vídeo y después directo, y el guion por segundos.
--  · mkt_sala_sesiones: cada fecha en que se da. El chat, la asistencia y lo que se lanza a mano son de cada fecha.
--  · Quien entra no tiene cuenta: usa las rpc mkt_sala_* con el id secreto de su visita. El equipo usa las tablas con RLS.
--  · Tiempo real: la base de datos avisa por un canal privado (nadie de fuera puede escribir en él). Si no conecta, la página pregunta cada pocos segundos.
-- Solo crea cosas nuevas: no cambia ni borra datos guardados (añade el apartado «salas» al puesto Marketing).

create table if not exists public.mkt_salas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 80),
  -- directo · video (grabada: la sala avisa de que lo está) · mixto (vídeo y, al acabar, directo)
  modo text not null default 'directo' check (modo in ('directo', 'video', 'mixto')),
  video text,                          -- YouTube o .mp4
  duracion_s integer check (duracion_s is null or duracion_s between 1 and 43200),
  directo text,                        -- enlace del directo si es siempre el mismo (lo normal es ponerlo en cada fecha)
  -- [{id, s, dur, tipo: anterior|frecuente|equipo|aviso|boton|encuesta, nombre, texto, url, opciones[], pantalla}]
  guion jsonb not null default '[]'::jsonb check (jsonb_typeof(guion) = 'array'),
  ajustes jsonb not null default '{}'::jsonb,   -- {titulo, bienvenida, equipo, pedir_email, fin_texto, fin_boton, fin_url}
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_salas_empresa on public.mkt_salas (empresa_id, created_at desc);

create table if not exists public.mkt_sala_sesiones (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.mkt_salas(id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  empieza timestamptz not null,
  directo text,                        -- enlace del directo de esta fecha
  directo_desde timestamptz,           -- modo mixto: pasar al directo antes (o después) de que acabe el vídeo
  terminada_at timestamptz,
  en_pantalla jsonb,                   -- lo destacado a mano: {id, tipo, nombre, texto, desde}
  lanzados jsonb not null default '{}'::jsonb,  -- cosas del guion lanzadas a mano en esta fecha: {id: segundo}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sala_id, empieza)
);

create table if not exists public.mkt_sala_visitas (
  id uuid primary key default gen_random_uuid(),   -- secreto: es la llave de quien entra
  sesion_id uuid not null references public.mkt_sala_sesiones(id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  email text,
  s_entra integer,                     -- segundo de la clase en que entró y último en que estuvo
  s_ult integer,
  visto_s integer not null default 0,  -- segundos que ha estado con la clase puesta
  clic_at timestamptz,
  clic_id text,
  bloqueada boolean not null default false,
  created_at timestamptz not null default now(),
  ult_at timestamptz not null default now()
);
create index if not exists mkt_sala_visitas_sesion on public.mkt_sala_visitas (sesion_id, ult_at desc);

create table if not exists public.mkt_sala_mensajes (
  id bigint generated always as identity primary key,
  sesion_id uuid not null references public.mkt_sala_sesiones(id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  visita_id uuid references public.mkt_sala_visitas(id) on delete set null,
  nombre text not null,
  texto text not null check (length(texto) between 1 and 500),
  equipo boolean not null default false,
  oculto boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists mkt_sala_mensajes_sesion on public.mkt_sala_mensajes (sesion_id, id);
create index if not exists mkt_sala_mensajes_visita on public.mkt_sala_mensajes (visita_id, created_at desc);

create table if not exists public.mkt_sala_votos (
  sesion_id uuid not null references public.mkt_sala_sesiones(id) on delete cascade,
  encuesta text not null,
  visita_id uuid not null references public.mkt_sala_visitas(id) on delete cascade,
  opcion integer not null,
  primary key (sesion_id, encuesta, visita_id)
);

create or replace function public.mkt_sala_tocar() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
create or replace trigger mkt_sala_tocar before update on public.mkt_salas for each row execute function public.mkt_sala_tocar();
create or replace trigger mkt_sala_tocar before update on public.mkt_sala_sesiones for each row execute function public.mkt_sala_tocar();

-- ── Equipo ───────────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.mkt_salas enable row level security;
alter table public.mkt_sala_sesiones enable row level security;
alter table public.mkt_sala_visitas enable row level security;
alter table public.mkt_sala_mensajes enable row level security;
alter table public.mkt_sala_votos enable row level security;
create policy leer on public.mkt_salas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_salas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_salas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_salas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
-- Las fechas tienen que ser de una sala de la misma empresa.
create policy leer on public.mkt_sala_sesiones for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_sala_sesiones for insert to authenticated
  with check (public.mkt_es_miembro(empresa_id, true) and exists (select 1 from public.mkt_salas s where s.id = sala_id and s.empresa_id = mkt_sala_sesiones.empresa_id));
create policy editar on public.mkt_sala_sesiones for update to authenticated using (public.mkt_es_miembro(empresa_id, true))
  with check (public.mkt_es_miembro(empresa_id, true) and exists (select 1 from public.mkt_salas s where s.id = sala_id and s.empresa_id = mkt_sala_sesiones.empresa_id));
create policy borrar on public.mkt_sala_sesiones for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
create policy leer on public.mkt_sala_visitas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy editar on public.mkt_sala_visitas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy leer on public.mkt_sala_mensajes for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
-- El equipo solo escribe como equipo: un mensaje de una asistente solo puede venir de su visita (mkt_sala_escribir).
create policy crear on public.mkt_sala_mensajes for insert to authenticated
  with check (equipo and visita_id is null and public.mkt_es_miembro(empresa_id, true)
    and exists (select 1 from public.mkt_sala_sesiones s where s.id = sesion_id and s.empresa_id = mkt_sala_mensajes.empresa_id));
create policy editar on public.mkt_sala_mensajes for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy leer on public.mkt_sala_votos for select to authenticated
  using (sesion_id in (select id from public.mkt_sala_sesiones where empresa_id in (select public.mkt_mis_empresas())));
revoke update on public.mkt_sala_mensajes, public.mkt_sala_visitas from authenticated;
grant update (oculto) on public.mkt_sala_mensajes to authenticated;
grant update (bloqueada) on public.mkt_sala_visitas to authenticated;

-- ── Tiempo real ──────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.mkt_sala_msj(m public.mkt_sala_mensajes) returns jsonb language sql immutable as $$
  select jsonb_build_object('id', m.id, 'n', m.nombre, 't', m.texto, 'e', m.equipo, 'o', m.oculto, 'a', m.created_at);
$$;
create or replace function public.mkt_sala_ses(s public.mkt_sala_sesiones) returns jsonb language sql immutable as $$
  select jsonb_build_object('id', s.id, 'empieza', s.empieza, 'directo_desde', s.directo_desde, 'terminada_at', s.terminada_at,
    'en_pantalla', s.en_pantalla, 'lanzados', s.lanzados);
$$;
create or replace function public.mkt_sala_avisar() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_table_name = 'mkt_sala_mensajes' then
      perform realtime.send(public.mkt_sala_msj(new), 'msj', 'sala:' || new.sesion_id, true);
    else
      perform realtime.send(public.mkt_sala_ses(new), 'sesion', 'sala:' || new.id, true);
    end if;
  exception when others then null; -- sin tiempo real, la página lo recoge en su siguiente consulta
  end;
  return null;
end $$;
revoke all on function public.mkt_sala_avisar() from public, anon, authenticated;
create or replace trigger mkt_sala_avisar after insert or update on public.mkt_sala_mensajes for each row execute function public.mkt_sala_avisar();
create or replace trigger mkt_sala_avisar after update on public.mkt_sala_sesiones for each row execute function public.mkt_sala_avisar();
-- Escuchar sí; escribir en el canal no lo puede hacer nadie (no hay política de insert).
do $$ begin
  create policy "mkt salas escuchar" on realtime.messages for select to anon, authenticated
    using (extension = 'broadcast' and (select realtime.topic()) like 'sala:%');
exception when others then raise notice 'Salas sin tiempo real: %', sqlerrm; end $$;

-- ── Quien entra (sin cuenta) ─────────────────────────────────────────────────────────────────────────────────────
-- Cuándo acaba una fecha si nadie la termina a mano: el vídeo, cuando acaba; un directo, a las 4 horas.
create or replace function public.mkt_sala_fin(s public.mkt_sala_sesiones, modo text, dur integer) returns timestamptz language sql immutable as $$
  select coalesce(s.terminada_at, s.empieza + make_interval(secs => case when modo = 'video' and dur is not null then dur else 14400 end));
$$;
-- Fecha que toca: la que está en marcha; si no, la que empieza en menos de media hora; la recién acabada (2 h); la siguiente; la última.
create or replace function public.mkt_sala_toca(sid uuid) returns uuid language sql stable security definer set search_path = public as $$
  select id from (
    select x.id, x.empieza, case
      when now() >= x.empieza and now() < x.fin then 1
      when x.empieza > now() and x.empieza < now() + interval '30 minutes' and x.terminada_at is null then 2
      when now() >= x.fin and now() < x.fin + interval '2 hours' then 3
      when x.empieza > now() and x.terminada_at is null then 4 else 5 end as r
    from (select ss.*, public.mkt_sala_fin(ss, sa.modo, sa.duracion_s) as fin
          from public.mkt_sala_sesiones ss join public.mkt_salas sa on sa.id = ss.sala_id where ss.sala_id = sid) x
  ) y order by r, case when r in (2, 4) then extract(epoch from empieza) else -extract(epoch from empieza) end limit 1;
$$;
revoke all on function public.mkt_sala_toca(uuid) from public, anon, authenticated;

-- Todo lo que necesita la página. Los enlaces del vídeo y del directo no salen hasta 2 minutos antes de empezar.
create or replace function public.mkt_sala_datos(ses public.mkt_sala_sesiones) returns jsonb language sql stable security definer set search_path = public as $$
  select public.mkt_sala_ses(ses) || jsonb_build_object(
    'nombre', a.nombre, 'modo', a.modo, 'duracion_s', a.duracion_s, 'ajustes', a.ajustes, 'guion', a.guion,
    'fin', public.mkt_sala_fin(ses, a.modo, a.duracion_s),
    'video', case when a.modo <> 'directo' and now() > ses.empieza - interval '2 minutes' then a.video end,
    'directo', case when a.modo <> 'video' and now() > ses.empieza - interval '2 minutes' then coalesce(nullif(ses.directo, ''), a.directo) end)
  from public.mkt_salas a where a.id = ses.sala_id;
$$;
revoke all on function public.mkt_sala_datos(public.mkt_sala_sesiones) from public, anon, authenticated;

create or replace function public.mkt_sala_ver(p_slug text, p_sesion uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a public.mkt_salas; s public.mkt_sala_sesiones;
begin
  select * into a from public.mkt_salas where slug = p_slug;
  if a.id is null then return null; end if;
  select * into s from public.mkt_sala_sesiones where sala_id = a.id and id = coalesce(p_sesion, public.mkt_sala_toca(a.id));
  return jsonb_build_object('ahora', clock_timestamp(), 'nombre', a.nombre, 'ajustes', a.ajustes, 'sesion', case when s.id is not null then public.mkt_sala_datos(s) end);
end $$;

create or replace function public.mkt_sala_entrar(p_sesion uuid, p_nombre text, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare s public.mkt_sala_sesiones; pide boolean; v uuid; nom text := left(btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g')), 40); ema text := nullif(lower(btrim(left(coalesce(p_email, ''), 200))), '');
begin
  select * into s from public.mkt_sala_sesiones where id = p_sesion;
  if s.id is null then raise exception 'Esta clase no existe'; end if;
  if length(nom) < 2 then raise exception 'Escribe tu nombre'; end if;
  select coalesce((ajustes->>'pedir_email')::boolean, false) into pide from public.mkt_salas where id = s.sala_id;
  if ema is not null and ema !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Revisa tu email'; end if;
  if pide and ema is null then raise exception 'Escribe tu email'; end if;
  if (select count(*) from public.mkt_sala_visitas where sesion_id = s.id) >= 10000 then raise exception 'La sala está llena'; end if;
  insert into public.mkt_sala_visitas (sesion_id, empresa_id, nombre, email) values (s.id, s.empresa_id, nom, ema) returning id into v;
  return v;
end $$;

-- Latido: apunta que sigue en la clase y devuelve lo nuevo (mensajes desde p_desde, ocultos, votos y la clase si ha cambiado).
create or replace function public.mkt_sala_latido(p_visita uuid, p_desde bigint default 0, p_viendo boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.mkt_sala_visitas; s public.mkt_sala_sesiones; a public.mkt_salas; seg integer; dentro boolean;
begin
  select * into v from public.mkt_sala_visitas where id = p_visita;
  if v.id is null then return null; end if;
  select * into s from public.mkt_sala_sesiones where id = v.sesion_id;
  select * into a from public.mkt_salas where id = s.sala_id;
  seg := extract(epoch from now() - s.empieza);
  dentro := p_viendo and seg >= 0 and now() < public.mkt_sala_fin(s, a.modo, a.duracion_s);
  update public.mkt_sala_visitas set ult_at = now(),
    s_entra = case when dentro then coalesce(s_entra, seg) else s_entra end,
    s_ult = case when dentro then seg else s_ult end,
    visto_s = visto_s + case when dentro then least(greatest(extract(epoch from now() - ult_at)::int, 0), 40, seg) else 0 end
  where id = v.id;
  return jsonb_build_object('ahora', clock_timestamp(), 'bloqueada', v.bloqueada, 'sesion', public.mkt_sala_datos(s),
    'mensajes', coalesce((select jsonb_agg(public.mkt_sala_msj(m) order by m.id) from (
      select * from public.mkt_sala_mensajes where sesion_id = s.id and id > p_desde and not oculto order by id desc limit 150) m), '[]'::jsonb),
    'ocultos', coalesce((select jsonb_agg(id) from (select id from public.mkt_sala_mensajes where sesion_id = s.id and oculto order by id desc limit 200) o), '[]'::jsonb),
    'votos', coalesce((select jsonb_object_agg(encuesta, r) from (
      select encuesta, jsonb_object_agg(opcion, n) r from (select encuesta, opcion, count(*) n from public.mkt_sala_votos where sesion_id = s.id group by 1, 2) c group by 1) e), '{}'::jsonb),
    'mis_votos', coalesce((select jsonb_object_agg(encuesta, opcion) from public.mkt_sala_votos where sesion_id = s.id and visita_id = v.id), '{}'::jsonb));
end $$;

create or replace function public.mkt_sala_escribir(p_visita uuid, p_texto text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.mkt_sala_visitas; s public.mkt_sala_sesiones; a public.mkt_salas; m public.mkt_sala_mensajes; t text := left(btrim(coalesce(p_texto, '')), 500);
begin
  select * into v from public.mkt_sala_visitas where id = p_visita for update; -- de uno en uno: el freno de 2 s no se salta con envíos a la vez
  if v.id is null then raise exception 'Vuelve a entrar en la clase'; end if;
  if v.bloqueada then raise exception 'El equipo ha desactivado tus comentarios'; end if;
  select * into s from public.mkt_sala_sesiones where id = v.sesion_id;
  select * into a from public.mkt_salas where id = s.sala_id;
  if now() >= public.mkt_sala_fin(s, a.modo, a.duracion_s) then raise exception 'La clase ha terminado'; end if;
  if t = '' then raise exception 'Escribe un mensaje'; end if;
  if exists (select 1 from public.mkt_sala_mensajes where visita_id = v.id and created_at > clock_timestamp() - interval '2 seconds') then raise exception 'Espera un par de segundos'; end if;
  insert into public.mkt_sala_mensajes (sesion_id, empresa_id, visita_id, nombre, texto, created_at) values (s.id, s.empresa_id, v.id, v.nombre, t, clock_timestamp()) returning * into m;
  return public.mkt_sala_msj(m);
end $$;

create or replace function public.mkt_sala_votar(p_visita uuid, p_encuesta text, p_opcion integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.mkt_sala_visitas; e jsonb;
begin
  select * into v from public.mkt_sala_visitas where id = p_visita;
  if v.id is null then return null; end if;
  select x into e from public.mkt_salas a join public.mkt_sala_sesiones s on s.sala_id = a.id, jsonb_array_elements(a.guion) x
   where s.id = v.sesion_id and x->>'id' = p_encuesta and x->>'tipo' = 'encuesta';
  if e is null or p_opcion < 0 or p_opcion >= jsonb_array_length(coalesce(e->'opciones', '[]'::jsonb)) then return null; end if;
  insert into public.mkt_sala_votos values (v.sesion_id, p_encuesta, v.id, p_opcion) on conflict do nothing;
  return (select jsonb_object_agg(opcion, n) from (select opcion, count(*) n from public.mkt_sala_votos where sesion_id = v.sesion_id and encuesta = p_encuesta group by 1) c);
end $$;

create or replace function public.mkt_sala_clic(p_visita uuid, p_id text) returns void language sql security definer set search_path = public as $$
  update public.mkt_sala_visitas set clic_at = coalesce(clic_at, now()), clic_id = coalesce(clic_id, left(p_id, 40)) where id = p_visita;
$$;

-- Personas dentro ahora mismo y votos (para dirigir la clase).
create or replace function public.mkt_sala_dentro(p_sesion uuid) returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object('ahora', clock_timestamp(),
    'dentro', (select count(*) from public.mkt_sala_visitas where sesion_id = p_sesion and ult_at > now() - interval '50 seconds'),
    'han_entrado', (select count(*) from public.mkt_sala_visitas where sesion_id = p_sesion),
    'clics', (select count(*) from public.mkt_sala_visitas where sesion_id = p_sesion and clic_at is not null),
    'votos', coalesce((select jsonb_object_agg(encuesta, r) from (
      select encuesta, jsonb_object_agg(opcion, n) r from (select encuesta, opcion, count(*) n from public.mkt_sala_votos where sesion_id = p_sesion group by 1, 2) c group by 1) e), '{}'::jsonb));
$$;

revoke all on function public.mkt_sala_ver(text, uuid), public.mkt_sala_entrar(uuid, text, text), public.mkt_sala_latido(uuid, bigint, boolean),
  public.mkt_sala_escribir(uuid, text), public.mkt_sala_votar(uuid, text, integer), public.mkt_sala_clic(uuid, text), public.mkt_sala_dentro(uuid) from public, anon;
grant execute on function public.mkt_sala_ver(text, uuid), public.mkt_sala_entrar(uuid, text, text), public.mkt_sala_latido(uuid, bigint, boolean),
  public.mkt_sala_escribir(uuid, text), public.mkt_sala_votar(uuid, text, integer), public.mkt_sala_clic(uuid, text) to anon, authenticated;
grant execute on function public.mkt_sala_dentro(uuid) to authenticated;

-- El puesto Marketing ve el apartado (los administradores lo ven todo). A los demás se les da en Configuración › Usuarios.
update public.mkt_puestos set apartados = array_append(apartados, 'salas') where clave = 'marketing' and not ('salas' = any(apartados));
