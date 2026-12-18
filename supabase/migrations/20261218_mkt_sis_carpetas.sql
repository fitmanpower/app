-- Sistemas como carpetas y documentos (tipo Notion / Drive):
--  · Carpetas anidadas (mkt_sis_carpetas) y documentos (mkt_sistemas) escritos por bloques de texto (columna bloques).
--  · Acceso: abierto (lo ve todo el que entra en Sistemas) o privado (solo las personas y equipos elegidos).
--    Cada persona/equipo con nivel «ver» o «editar». Una carpeta privada cierra todo lo que tiene dentro.
--    Siempre ven todo los administradores; quien crea algo siempre lo ve y lo edita.
--  · Personas por email (como los equipos de Configuración › Usuarios); equipos = mkt_grupos_equipo.

create table if not exists public.mkt_sis_carpetas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  padre_id uuid references public.mkt_sis_carpetas(id) on delete cascade,
  nombre text not null default 'Carpeta nueva',
  icono text,
  orden int not null default 0,
  privado boolean not null default false,
  acceso jsonb not null default '[]'::jsonb,   -- [{t: persona|equipo, id: email|uuid, nivel: ver|editar}]
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_sis_carpetas_empresa on public.mkt_sis_carpetas (empresa_id, padre_id, orden);

alter table public.mkt_sistemas add column if not exists carpeta_id uuid references public.mkt_sis_carpetas(id) on delete set null;
alter table public.mkt_sistemas add column if not exists privado boolean not null default false;
alter table public.mkt_sistemas add column if not exists acceso jsonb not null default '[]'::jsonb;
alter table public.mkt_sistemas add column if not exists bloques jsonb not null default '[]'::jsonb;
alter table public.mkt_sistemas add column if not exists icono text;
alter table public.mkt_sistemas drop constraint if exists mkt_sistemas_tipo_check;
alter table public.mkt_sistemas add constraint mkt_sistemas_tipo_check check (tipo in ('doc', 'sop', 'playbook', 'scorecard'));
create index if not exists mkt_sistemas_carpeta on public.mkt_sistemas (empresa_id, carpeta_id);

-- ¿Me nombra esta lista de acceso (a mí o a un equipo mío)? Con editar = solo si es con nivel «editar».
create or replace function public.mkt_sis_me_toca(acceso jsonb, editar boolean)
returns boolean language sql stable security definer set search_path = public as $$
  with yo as (select lower(email) em from auth.users where id = auth.uid())
  select exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(acceso) = 'array' then acceso else '[]'::jsonb end) e, yo
     where (not editar or e->>'nivel' = 'editar')
       and ((e->>'t' = 'persona' and lower(e->>'id') = yo.em)
         or (e->>'t' = 'equipo' and exists (select 1 from public.mkt_grupos_equipo g where g.id::text = e->>'id' and yo.em = any(g.emails)))));
$$;

-- ¿Puedo ver (o editar) un elemento? Mira el propio elemento y todas las carpetas de encima.
create or replace function public.mkt_sis_puede(eid uuid, carpeta uuid, privado boolean, acceso jsonb, creador uuid, editar boolean)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  c record; cid uuid := carpeta; concedido boolean := false; n int := 0;
begin
  if not public.mkt_es_miembro(eid) then return false; end if;
  if public.mkt_es_admin(eid) then return true; end if;
  if creador is not null and creador = auth.uid() then concedido := true;
  elsif privado and not public.mkt_sis_me_toca(acceso, false) then return false;
  end if;
  if public.mkt_sis_me_toca(acceso, true) then concedido := true; end if;
  while cid is not null and n < 40 loop
    select x.id, x.padre_id, x.privado, x.acceso, x.created_by into c from public.mkt_sis_carpetas x where x.id = cid;
    exit when not found;
    if c.privado and c.created_by is distinct from auth.uid() and not public.mkt_sis_me_toca(c.acceso, false) then return false; end if;
    if c.created_by = auth.uid() or public.mkt_sis_me_toca(c.acceso, true) then concedido := true; end if;
    cid := c.padre_id; n := n + 1;
  end loop;
  if not editar then return true; end if;
  return concedido or public.mkt_es_miembro(eid, true);
end $$;
revoke all on function public.mkt_sis_me_toca(jsonb, boolean) from public, anon;
grant execute on function public.mkt_sis_me_toca(jsonb, boolean) to authenticated;
revoke all on function public.mkt_sis_puede(uuid, uuid, boolean, jsonb, uuid, boolean) from public, anon;
grant execute on function public.mkt_sis_puede(uuid, uuid, boolean, jsonb, uuid, boolean) to authenticated;

alter table public.mkt_sis_carpetas enable row level security;
drop policy if exists leer on public.mkt_sis_carpetas;
create policy leer on public.mkt_sis_carpetas for select to authenticated
  using (public.mkt_sis_puede(empresa_id, padre_id, privado, acceso, created_by, false));
drop policy if exists crear on public.mkt_sis_carpetas;
create policy crear on public.mkt_sis_carpetas for insert to authenticated
  with check (public.mkt_sis_puede(empresa_id, padre_id, false, '[]'::jsonb, null, true));
drop policy if exists editar on public.mkt_sis_carpetas;
create policy editar on public.mkt_sis_carpetas for update to authenticated
  using (public.mkt_sis_puede(empresa_id, padre_id, privado, acceso, created_by, true))
  with check (public.mkt_sis_puede(empresa_id, padre_id, false, acceso, null, true));
drop policy if exists borrar on public.mkt_sis_carpetas;
create policy borrar on public.mkt_sis_carpetas for delete to authenticated
  using (public.mkt_sis_puede(empresa_id, padre_id, privado, acceso, created_by, true));

drop policy if exists leer on public.mkt_sistemas;
create policy leer on public.mkt_sistemas for select to authenticated
  using (public.mkt_sis_puede(empresa_id, carpeta_id, privado, acceso, created_by, false));
drop policy if exists crear on public.mkt_sistemas;
create policy crear on public.mkt_sistemas for insert to authenticated
  with check (public.mkt_sis_puede(empresa_id, carpeta_id, false, '[]'::jsonb, null, true));
drop policy if exists editar on public.mkt_sistemas;
create policy editar on public.mkt_sistemas for update to authenticated
  using (public.mkt_sis_puede(empresa_id, carpeta_id, privado, acceso, created_by, true))
  with check (public.mkt_sis_puede(empresa_id, carpeta_id, false, acceso, null, true));
drop policy if exists borrar on public.mkt_sistemas;
create policy borrar on public.mkt_sistemas for delete to authenticated
  using (public.mkt_sis_puede(empresa_id, carpeta_id, privado, acceso, created_by, true));

-- Personas de la empresa a las que se puede dar acceso (email y nombre si está en el equipo de la agenda).
create or replace function public.mkt_sis_personas(eid uuid)
returns table(email text, nombre text) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mkt_es_miembro(eid) then raise exception 'Sin permiso'; end if;
  return query
    with t as (
      select lower(u.email)::text em from public.mkt_miembros m join auth.users u on u.id = m.user_id where m.empresa_id = eid
      union
      select lower(i.email)::text from public.mkt_invitaciones i where i.empresa_id = eid
    )
    select t.em, (select e.nombre from public.mkt_equipo e where e.empresa_id = eid and lower(e.email) = t.em limit 1)::text
      from t where t.em is not null order by 2 nulls last, 1;
end $$;
revoke all on function public.mkt_sis_personas(uuid) from public, anon;
grant execute on function public.mkt_sis_personas(uuid) to authenticated;

-- Lo que ya había: una carpeta por área y cada documento dentro de la suya.
insert into public.mkt_sis_carpetas (empresa_id, nombre, orden, created_by)
select distinct s.empresa_id, trim(s.area), 0, null::uuid from public.mkt_sistemas s
 where coalesce(trim(s.area), '') <> ''
   and not exists (select 1 from public.mkt_sis_carpetas c where c.empresa_id = s.empresa_id and c.padre_id is null and c.nombre = trim(s.area));
update public.mkt_sistemas s set carpeta_id = c.id
  from public.mkt_sis_carpetas c
 where s.carpeta_id is null and c.empresa_id = s.empresa_id and c.padre_id is null and c.nombre = trim(s.area);

-- ¿Puedo editar esta carpeta / este documento (o crear en la raíz)? Para enseñar u ocultar los botones en la app.
create or replace function public.mkt_sis_puedo(p_eid uuid, p_carpeta uuid default null, p_doc uuid default null)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  if p_doc is not null then
    select * into r from public.mkt_sistemas where id = p_doc and empresa_id = p_eid;
    if not found then return false; end if;
    return public.mkt_sis_puede(r.empresa_id, r.carpeta_id, r.privado, r.acceso, r.created_by, true);
  end if;
  if p_carpeta is not null then
    select * into r from public.mkt_sis_carpetas where id = p_carpeta and empresa_id = p_eid;
    if not found then return false; end if;
    return public.mkt_sis_puede(r.empresa_id, r.padre_id, r.privado, r.acceso, r.created_by, true);
  end if;
  return public.mkt_sis_puede(p_eid, null, false, '[]'::jsonb, null, true);
end $$;
revoke all on function public.mkt_sis_puedo(uuid, uuid, uuid) from public, anon;
grant execute on function public.mkt_sis_puedo(uuid, uuid, uuid) to authenticated;
