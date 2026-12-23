-- Salas de clases: se puede entrar y chatear aunque la clase aún no tenga fecha.
-- Una clase sin fechas tiene una sesión «previa» (empieza = null). Al poner la primera fecha, esa misma sesión la recibe:
-- quien está dentro ve aparecer la cuenta atrás y el chat se conserva.
-- No borra ni cambia datos guardados: solo crea la sesión previa de las clases que no tienen ninguna fecha.

alter table public.mkt_sala_sesiones alter column empieza drop not null;
create unique index if not exists mkt_sala_sesiones_previa on public.mkt_sala_sesiones (sala_id) where empieza is null;

create or replace function public.mkt_sala_previa() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'mkt_salas' then
    insert into public.mkt_sala_sesiones (sala_id, empresa_id) values (new.id, new.empresa_id) on conflict do nothing;
  else
    -- Se ha borrado su última fecha (si lo que se borra es la clase entera, ya no existe y no se crea nada).
    insert into public.mkt_sala_sesiones (sala_id, empresa_id)
    select a.id, a.empresa_id from public.mkt_salas a
    where a.id = old.sala_id and not exists (select 1 from public.mkt_sala_sesiones x where x.sala_id = a.id) on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function public.mkt_sala_previa() from public, anon, authenticated;
create or replace trigger mkt_sala_previa after insert on public.mkt_salas for each row execute function public.mkt_sala_previa();
create or replace trigger mkt_sala_previa after delete on public.mkt_sala_sesiones for each row execute function public.mkt_sala_previa();

insert into public.mkt_sala_sesiones (sala_id, empresa_id)
select a.id, a.empresa_id from public.mkt_salas a
where not exists (select 1 from public.mkt_sala_sesiones x where x.sala_id = a.id) on conflict do nothing;

-- Arreglo: al limpiar espacios se cambiaban las «s» del nombre por espacios («Rosa» → «Ro a») y se rechazaban los emails con «s».
create or replace function public.mkt_sala_entrar(p_sesion uuid, p_nombre text default null, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.mkt_sala_sesiones;
  aj jsonb;
  pide_email boolean;
  pide_nombre text;
  v uuid;
  nom text := left(btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g')), 40);
  ema text := nullif(lower(btrim(left(coalesce(p_email, ''), 200))), '');
begin
  select * into s from public.mkt_sala_sesiones where id = p_sesion;
  if s.id is null then raise exception 'Esta clase no existe'; end if;
  select ajustes into aj from public.mkt_salas where id = s.sala_id;
  pide_email := coalesce((aj->>'pedir_email')::boolean, false);
  pide_nombre := case when pide_email then 'entrada' else coalesce(nullif(aj->>'pedir_nombre', ''), 'chat') end;
  if pide_nombre = 'entrada' and length(nom) < 2 then raise exception 'Escribe tu nombre'; end if;
  if nom <> '' and length(nom) < 2 then raise exception 'Escribe tu nombre'; end if;
  if ema is not null and ema !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Revisa tu email'; end if;
  if pide_email and ema is null then raise exception 'Escribe tu email'; end if;
  if (select count(*) from public.mkt_sala_visitas where sesion_id = s.id) >= 10000 then raise exception 'La sala está llena'; end if;
  insert into public.mkt_sala_visitas (sesion_id, empresa_id, nombre, email) values (s.id, s.empresa_id, nom, ema) returning id into v;
  return v;
end $$;

create or replace function public.mkt_sala_identificar(p_visita uuid, p_nombre text) returns text
language plpgsql security definer set search_path = public as $$
declare
  nom text := left(btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g')), 40);
begin
  if length(nom) < 2 then raise exception 'Escribe tu nombre'; end if;
  update public.mkt_sala_visitas set nombre = nom where id = p_visita;
  if not found then raise exception 'Vuelve a entrar en la clase'; end if;
  return nom;
end $$;
