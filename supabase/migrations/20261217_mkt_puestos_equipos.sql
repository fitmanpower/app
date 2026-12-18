-- Puestos propios y equipos (Configuración › Usuarios).
-- · Puesto: lo crea el admin; todos los del mismo puesto tienen el mismo permiso y ven los mismos apartados.
-- · Equipo: grupo de personas (una persona puede estar en varios). Se usa, por ejemplo, para saber quién ve cada reunión de equipo grabada.

create table if not exists public.mkt_puestos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  clave text not null,
  nombre text not null,
  nivel text not null default 'lector' check (nivel in ('admin', 'editor', 'lector')),
  apartados text[] not null default '{}',
  orden int not null default 0,
  created_at timestamptz not null default now(),
  unique (empresa_id, clave)
);
alter table public.mkt_puestos enable row level security;
drop policy if exists leer on public.mkt_puestos;
create policy leer on public.mkt_puestos for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists crear on public.mkt_puestos;
create policy crear on public.mkt_puestos for insert to authenticated with check (public.mkt_es_admin(empresa_id));
drop policy if exists editar on public.mkt_puestos;
create policy editar on public.mkt_puestos for update to authenticated using (public.mkt_es_admin(empresa_id));
drop policy if exists borrar on public.mkt_puestos;
create policy borrar on public.mkt_puestos for delete to authenticated using (public.mkt_es_admin(empresa_id));

-- Los de siempre (src/configuracion/permisos.ts › PUESTOS).
insert into public.mkt_puestos (empresa_id, clave, nombre, nivel, apartados, orden)
select e.id, p.clave, p.nombre, p.nivel, p.apartados, p.orden from public.mkt_empresas e
cross join (values
  ('admin', 'Administrador', 'admin', '{}'::text[], 0),
  ('closer', 'Closer', 'lector', '{mi_agenda,conv_closer,crm_llamadas,crm_grabaciones}'::text[], 1),
  ('setter', 'Setter', 'editor', '{calendarios,mi_agenda,conversaciones,crm_setting}'::text[], 2),
  ('marketing', 'Marketing', 'editor', '{instagram,embudos,formularios}'::text[], 3),
  ('coach', 'Coach', 'lector', '{mi_agenda,soporte,clientes,crm_clientes,crm_grabaciones}'::text[], 4)
) as p(clave, nombre, nivel, apartados, orden)
on conflict (empresa_id, clave) do nothing;

-- Cambiar el permiso de un puesto lo cambia a todos los que lo tienen. El de Administrador siempre es admin.
create or replace function public.mkt_puestos_sync() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.clave = 'admin' then raise exception 'El puesto Administrador no se puede borrar'; end if;
    if exists (select 1 from public.mkt_miembros where empresa_id = old.empresa_id and puesto = old.clave)
       or exists (select 1 from public.mkt_invitaciones where empresa_id = old.empresa_id and puesto = old.clave) then
      raise exception 'Hay personas con el puesto «%»: cámbiales el puesto antes de borrarlo', old.nombre;
    end if;
    return old;
  end if;
  if new.clave = 'admin' then new.nivel := 'admin'; end if;
  if tg_op = 'UPDATE' and new.clave <> old.clave then raise exception 'La clave del puesto no se puede cambiar'; end if;
  if tg_op = 'UPDATE' and new.nivel <> old.nivel then
    update public.mkt_miembros set rol = new.nivel, apartados = null where empresa_id = new.empresa_id and puesto = new.clave;
    update public.mkt_invitaciones set rol = new.nivel, apartados = null where empresa_id = new.empresa_id and puesto = new.clave;
  end if;
  return new;
end $$;
drop trigger if exists mkt_puestos_sync on public.mkt_puestos;
create trigger mkt_puestos_sync before insert or update or delete on public.mkt_puestos for each row execute function public.mkt_puestos_sync();

-- Equipos: los miembros se guardan por email (cualquier usuario de la app). «miembros» (ids de mkt_equipo) se calcula solo.
alter table public.mkt_grupos_equipo add column if not exists emails text[] not null default '{}';
create or replace function public.mkt_grupos_miembros() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.emails := coalesce(array(select distinct lower(trim(x)) from unnest(new.emails) x where trim(coalesce(x, '')) <> ''), '{}');
  new.miembros := coalesce(array(
    select e.id from public.mkt_equipo e
     where e.empresa_id = new.empresa_id
       and (lower(e.email) = any(new.emails) or e.user_id in (select u.id from auth.users u where lower(u.email) = any(new.emails)))), '{}');
  return new;
end $$;
drop trigger if exists mkt_grupos_miembros on public.mkt_grupos_equipo;
create trigger mkt_grupos_miembros before insert or update on public.mkt_grupos_equipo for each row execute function public.mkt_grupos_miembros();
-- Si cambia el email o el usuario de alguien del equipo de la agenda, se recalculan los equipos.
create or replace function public.mkt_equipo_grupos() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.mkt_grupos_equipo set emails = emails where empresa_id = new.empresa_id;
  return null;
end $$;
drop trigger if exists mkt_equipo_grupos on public.mkt_equipo;
create trigger mkt_equipo_grupos after insert or update of email, user_id on public.mkt_equipo for each row execute function public.mkt_equipo_grupos();

-- Quién está en un equipo decide quién ve sus reuniones: solo lo cambia un administrador.
drop policy if exists crear on public.mkt_grupos_equipo;
create policy crear on public.mkt_grupos_equipo for insert to authenticated with check (public.mkt_es_admin(empresa_id));
drop policy if exists editar on public.mkt_grupos_equipo;
create policy editar on public.mkt_grupos_equipo for update to authenticated using (public.mkt_es_admin(empresa_id));
drop policy if exists borrar on public.mkt_grupos_equipo;
create policy borrar on public.mkt_grupos_equipo for delete to authenticated using (public.mkt_es_admin(empresa_id));

-- Reunión de equipo: la ven los administradores, quienes estuvieron y los miembros de ese equipo (por su usuario).
create or replace function public.mkt_ve_reunion(eid uuid, grupo uuid, eq_ids uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mkt_miembros m where m.empresa_id = eid and m.user_id = auth.uid() and m.rol = 'admin')
      or exists (select 1 from public.mkt_equipo e where e.empresa_id = eid and e.user_id = auth.uid()
                 and (e.id = any(eq_ids) or e.id = any(coalesce((select g.miembros from public.mkt_grupos_equipo g where g.id = grupo), '{}'))))
      or exists (select 1 from public.mkt_grupos_equipo g join auth.users u on u.id = auth.uid()
                  where g.id = grupo and g.empresa_id = eid and lower(u.email) = any(g.emails));
$$;

-- Usuarios con sus equipos.
drop function if exists public.mkt_usuarios(uuid);
create function public.mkt_usuarios(p_empresa uuid)
returns table(email text, user_id uuid, rol text, puesto text, apartados text[], estado text, ultimo_acceso timestamptz, equipos uuid[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mkt_es_admin(p_empresa) then raise exception 'Solo un administrador puede ver los usuarios'; end if;
  return query
    with t as (
      select lower(u.email)::text em, m.user_id uid, m.rol r, m.puesto p, m.apartados a, 'activo'::text est, u.last_sign_in_at ua
        from public.mkt_miembros m join auth.users u on u.id = m.user_id where m.empresa_id = p_empresa
      union all
      select lower(i.email), null::uuid, i.rol, i.puesto, i.apartados, 'pendiente'::text, null::timestamptz
        from public.mkt_invitaciones i where i.empresa_id = p_empresa
         and not exists (select 1 from public.mkt_miembros m join auth.users u on u.id = m.user_id where m.empresa_id = p_empresa and lower(u.email) = lower(i.email))
    )
    select t.em, t.uid, t.r, t.p, t.a, t.est, t.ua,
           coalesce(array(select g.id from public.mkt_grupos_equipo g where g.empresa_id = p_empresa and t.em = any(g.emails) order by g.orden), '{}')
      from t;
end $$;
revoke all on function public.mkt_usuarios(uuid) from public, anon;
grant execute on function public.mkt_usuarios(uuid) to authenticated;

-- Guardar usuario: el permiso sale de su puesto (si existe) y se apunta a los equipos elegidos.
drop function if exists public.mkt_guardar_usuario(uuid, text, text, text, text[]);
create function public.mkt_guardar_usuario(p_empresa uuid, p_email text, p_rol text, p_puesto text, p_apartados text[], p_equipos uuid[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email)); uid uuid; r text := p_rol; pu public.mkt_puestos;
begin
  if not public.mkt_es_admin(p_empresa) then raise exception 'Solo un administrador puede cambiar usuarios'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Email no válido'; end if;
  select * into pu from public.mkt_puestos where empresa_id = p_empresa and clave = p_puesto;
  if found then r := pu.nivel; end if;
  if r not in ('admin', 'editor', 'lector') then raise exception 'Nivel no válido'; end if;
  select id into uid from auth.users where lower(email) = e;
  if uid = auth.uid() and r <> 'admin' then raise exception 'No puedes quitarte a ti mismo el permiso de administrador'; end if;
  insert into public.mkt_invitaciones (email, empresa_id, rol, puesto, apartados) values (e, p_empresa, r, p_puesto, p_apartados)
    on conflict (email) do update set empresa_id = excluded.empresa_id, rol = excluded.rol, puesto = excluded.puesto, apartados = excluded.apartados;
  if uid is not null then
    insert into public.mkt_miembros (empresa_id, user_id, rol, puesto, apartados) values (p_empresa, uid, r, p_puesto, p_apartados)
      on conflict (empresa_id, user_id) do update set rol = excluded.rol, puesto = excluded.puesto, apartados = excluded.apartados;
  end if;
  if p_equipos is not null then
    update public.mkt_grupos_equipo set emails = array_remove(emails, e) where empresa_id = p_empresa and e = any(emails) and not (id = any(p_equipos));
    update public.mkt_grupos_equipo set emails = emails || e where empresa_id = p_empresa and id = any(p_equipos) and not (e = any(emails));
  end if;
end $$;
revoke all on function public.mkt_guardar_usuario(uuid, text, text, text, text[], uuid[]) from public, anon;
grant execute on function public.mkt_guardar_usuario(uuid, text, text, text, text[], uuid[]) to authenticated;

-- Al quitar a alguien, también sale de sus equipos.
create or replace function public.mkt_quitar_usuario(p_empresa uuid, p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email)); uid uuid;
begin
  if not public.mkt_es_admin(p_empresa) then raise exception 'Solo un administrador puede quitar usuarios'; end if;
  select id into uid from auth.users where lower(email) = e;
  if uid = auth.uid() then raise exception 'No puedes quitarte el acceso a ti mismo'; end if;
  delete from public.mkt_invitaciones where lower(email) = e and empresa_id = p_empresa;
  if uid is not null then
    delete from public.mkt_miembros where empresa_id = p_empresa and user_id = uid;
  end if;
  update public.mkt_grupos_equipo set emails = array_remove(emails, e) where empresa_id = p_empresa and e = any(emails);
end $$;
