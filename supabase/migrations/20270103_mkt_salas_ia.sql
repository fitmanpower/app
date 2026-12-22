-- Salas de clases: nombre configurable (al escribir en el chat o al entrar), respuestas IA como Carlos y Q&A inteligente.
-- Solo añade columnas y funciones nuevas; no borra ni modifica datos existentes.

alter table public.mkt_sala_sesiones
  add column if not exists qa_resueltos jsonb not null default '{}'::jsonb,
  add column if not exists ia_pausada boolean not null default false;

alter table public.mkt_sala_mensajes
  add column if not exists responde_a bigint references public.mkt_sala_mensajes(id) on delete set null;

create index if not exists mkt_sala_mensajes_responde on public.mkt_sala_mensajes (responde_a) where responde_a is not null;

create or replace function public.mkt_sala_ses(s public.mkt_sala_sesiones) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', s.id,
    'empieza', s.empieza,
    'directo_desde', s.directo_desde,
    'terminada_at', s.terminada_at,
    'en_pantalla', s.en_pantalla,
    'lanzados', s.lanzados,
    'qa_resueltos', coalesce(s.qa_resueltos, '{}'::jsonb),
    'ia_pausada', coalesce(s.ia_pausada, false)
  );
$$;

-- Permite entrar sin nombre cuando la sala está configurada con pedir_nombre = 'chat' (y sin pedir_email).
create or replace function public.mkt_sala_entrar(p_sesion uuid, p_nombre text default null, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.mkt_sala_sesiones;
  aj jsonb;
  pide_email boolean;
  pide_nombre text;
  v uuid;
  nom text := left(btrim(regexp_replace(coalesce(p_nombre, ''), 's+', ' ', 'g')), 40);
  ema text := nullif(lower(btrim(left(coalesce(p_email, ''), 200))), '');
begin
  select * into s from public.mkt_sala_sesiones where id = p_sesion;
  if s.id is null then raise exception 'Esta clase no existe'; end if;
  select ajustes into aj from public.mkt_salas where id = s.sala_id;
  pide_email := coalesce((aj->>'pedir_email')::boolean, false);
  pide_nombre := case when pide_email then 'entrada' else coalesce(nullif(aj->>'pedir_nombre', ''), 'chat') end;
  if pide_nombre = 'entrada' and length(nom) < 2 then raise exception 'Escribe tu nombre'; end if;
  if nom <> '' and length(nom) < 2 then raise exception 'Escribe tu nombre'; end if;
  if ema is not null and ema !~ '^[^@s]+@[^@s]+.[^@s]+$' then raise exception 'Revisa tu email'; end if;
  if pide_email and ema is null then raise exception 'Escribe tu email'; end if;
  if (select count(*) from public.mkt_sala_visitas where sesion_id = s.id) >= 10000 then raise exception 'La sala está llena'; end if;
  insert into public.mkt_sala_visitas (sesion_id, empresa_id, nombre, email) values (s.id, s.empresa_id, nom, ema) returning id into v;
  return v;
end $$;

-- Guarda o actualiza el nombre de una asistente cuando escribe por primera vez en el chat.
create or replace function public.mkt_sala_identificar(p_visita uuid, p_nombre text) returns text
language plpgsql security definer set search_path = public as $$
declare
  nom text := left(btrim(regexp_replace(coalesce(p_nombre, ''), 's+', ' ', 'g')), 40);
begin
  if length(nom) < 2 then raise exception 'Escribe tu nombre'; end if;
  update public.mkt_sala_visitas set nombre = nom where id = p_visita;
  if not found then raise exception 'Vuelve a entrar en la clase'; end if;
  return nom;
end $$;

create or replace function public.mkt_sala_escribir(p_visita uuid, p_texto text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.mkt_sala_visitas; s public.mkt_sala_sesiones; a public.mkt_salas; m public.mkt_sala_mensajes; t text := left(btrim(coalesce(p_texto, '')), 500);
begin
  select * into v from public.mkt_sala_visitas where id = p_visita for update;
  if v.id is null then raise exception 'Vuelve a entrar en la clase'; end if;
  if v.bloqueada then raise exception 'El equipo ha desactivado tus comentarios'; end if;
  if length(btrim(coalesce(v.nombre, ''))) < 2 then raise exception 'Escribe tu nombre para chatear'; end if;
  select * into s from public.mkt_sala_sesiones where id = v.sesion_id;
  select * into a from public.mkt_salas where id = s.sala_id;
  if now() >= public.mkt_sala_fin(s, a.modo, a.duracion_s) then raise exception 'La clase ha terminado'; end if;
  if t = '' then raise exception 'Escribe un mensaje'; end if;
  if exists (select 1 from public.mkt_sala_mensajes where visita_id = v.id and created_at > clock_timestamp() - interval '2 seconds') then raise exception 'Espera un par de segundos'; end if;
  insert into public.mkt_sala_mensajes (sesion_id, empresa_id, visita_id, nombre, texto, created_at) values (s.id, s.empresa_id, v.id, v.nombre, t, clock_timestamp()) returning * into m;
  return public.mkt_sala_msj(m);
end $$;

revoke all on function public.mkt_sala_identificar(uuid, text) from public, anon;
grant execute on function public.mkt_sala_identificar(uuid, text) to anon, authenticated;
