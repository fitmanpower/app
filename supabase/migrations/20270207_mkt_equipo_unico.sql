-- Un solo equipo: el coach de cada clienta sale del equipo general (mkt_equipo) y desaparece el del Planificador.
-- No borra datos: la tabla antigua se queda como mkt_cl_equipo_antiguo. mkt_cl_equipo pasa a ser una vista de solo lectura
-- de mkt_equipo, para que lo que ya la lee (renovaciones, ventas, calendarios, grabaciones) siga igual.

alter table public.mkt_cl_clientes drop constraint if exists mkt_cl_clientes_coach_id_fkey;

-- Las personas reales pasan al equipo general con su mismo id, si no están ya (por email o nombre). Sin email a propósito:
-- ponerlo daría acceso a la app; se le da en Configuración › Usuarios. Las de ejemplo (@ejemplo.com) no pasan.
create temp table _coach on commit drop as
  select c.id viejo, c.empresa_id, c.nombre,
    coalesce((select e.id from public.mkt_equipo e where e.empresa_id = c.empresa_id
      and (lower(trim(e.email)) = lower(trim(c.email)) or lower(trim(e.nombre)) = lower(trim(c.nombre)))
      order by (lower(trim(e.email)) = lower(trim(c.email))) desc nulls last, e.created_at limit 1), c.id) nuevo
  from public.mkt_cl_equipo c where coalesce(c.email, '') not like '%@ejemplo.com';

insert into public.mkt_equipo (id, empresa_id, nombre, roles)
  select nuevo, empresa_id, nombre, '{coach}' from _coach where nuevo = viejo;
update public.mkt_equipo set roles = array_append(roles, 'coach')
  where id in (select nuevo from _coach) and not ('coach' = any(roles));

update public.mkt_cl_clientes k set coach_id = (select nuevo from _coach where viejo = k.coach_id) where coach_id is not null;

alter table public.mkt_cl_clientes add constraint mkt_cl_clientes_coach_id_fkey
  foreign key (coach_id) references public.mkt_equipo(id) on delete set null;

alter table public.mkt_cl_equipo rename to mkt_cl_equipo_antiguo;
revoke all on public.mkt_cl_equipo_antiguo from anon, authenticated;

create view public.mkt_cl_equipo with (security_invoker = true) as
  select id, empresa_id, nombre, email, array_to_string(roles, ', ') rol, user_id, telefono, created_at creado,
    jsonb_build_object('active', activo, 'roles', to_jsonb(roles)) extra
  from public.mkt_equipo;
revoke all on public.mkt_cl_equipo from public, anon, authenticated;
grant select on public.mkt_cl_equipo to authenticated, service_role;
notify pgrst, 'reload schema';
