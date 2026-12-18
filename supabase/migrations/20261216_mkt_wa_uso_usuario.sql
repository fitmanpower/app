-- El uso de cada número de WhatsApp (setting, closer o soporte) sale de la persona que lo conecta: de su puesto
-- y de los permisos (apartados) que tenga. Si cambian sus permisos, cambia el uso de su número.
-- Los números de la empresa (sin persona) mantienen el uso que les pone un administrador.

-- Uso que toca a una persona del equipo. null = no tiene ningún apartado de conversaciones.
-- Los apartados por defecto de cada puesto son los de PUESTOS en src/configuracion/permisos.ts.
create or replace function public.mkt_wa_uso_de(eid uuid, equipo uuid)
returns text language sql stable security definer set search_path = public as $$
  with m as (
    select mi.rol, mi.puesto,
      case when coalesce(array_length(mi.apartados, 1), 0) > 0 then mi.apartados
        when mi.puesto = 'closer' then array['conv_closer']
        when mi.puesto = 'coach' then array['soporte']
        when mi.puesto in ('setter', 'admin') then array['conversaciones']
        when mi.puesto is null and mi.rol <> 'lector' then array['conversaciones', 'conv_closer', 'soporte']
        else array[]::text[] end as ap
    from mkt_equipo e join mkt_miembros mi on mi.user_id = e.user_id and mi.empresa_id = e.empresa_id
    where e.id = equipo and e.empresa_id = eid
  )
  select case
    when puesto = 'closer' then 'closer'
    when puesto = 'coach' then 'soporte'
    when rol = 'admin' or 'conversaciones' = any(ap) then 'setting'
    when 'conv_closer' = any(ap) then 'closer'
    when 'soporte' = any(ap) then 'soporte'
  end from m;
$$;
revoke all on function public.mkt_wa_uso_de(uuid, uuid) from public, anon, authenticated;

-- Al guardar un número de una persona, su uso se calcula solo.
create or replace function public.mkt_wa_uso_auto() returns trigger language plpgsql security definer set search_path = public as $$
declare u text;
begin
  if new.herramienta like 'wa\_%' and coalesce(new.datos->>'equipo_id', '') ~ '^[0-9a-f-]{36}$' then
    u := coalesce(public.mkt_wa_uso_de(new.empresa_id, (new.datos->>'equipo_id')::uuid), 'setting');
    new.datos := coalesce(new.datos, '{}'::jsonb) || jsonb_build_object('uso', u);
  end if;
  return new;
end $$;
drop trigger if exists mkt_wa_uso_auto on public.mkt_credenciales;
create trigger mkt_wa_uso_auto before insert or update on public.mkt_credenciales for each row execute function public.mkt_wa_uso_auto();

-- Si a alguien le cambian el puesto o los permisos, se recalcula el uso de sus números.
create or replace function public.mkt_wa_uso_miembro() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.mkt_credenciales c set updated_at = now()
  where c.empresa_id = new.empresa_id and c.herramienta like 'wa\_%'
    and c.datos->>'equipo_id' in (select e.id::text from public.mkt_equipo e where e.empresa_id = new.empresa_id and e.user_id = new.user_id);
  return new;
end $$;
drop trigger if exists mkt_wa_uso_miembro on public.mkt_miembros;
create trigger mkt_wa_uso_miembro after update of rol, puesto, apartados on public.mkt_miembros for each row execute function public.mkt_wa_uso_miembro();

-- Mi número: el de la persona del equipo enlazada a mi usuario (para conectarlo yo mismo desde la app).
create or replace function public.mkt_wa_mi_numero(eid uuid)
returns table(numero text, instancia text, nombre text, telefono text, uso text, permitido text, equipo_id uuid)
language sql stable security definer set search_path = public as $$
  select c.herramienta, c.datos->>'instancia', c.datos->>'nombre', c.datos->>'numero', c.datos->>'uso',
    public.mkt_wa_uso_de(eid, e.id), e.id
  from mkt_equipo e
  left join mkt_credenciales c on c.empresa_id = e.empresa_id and c.herramienta like 'wa\_%' and c.datos->>'equipo_id' = e.id::text
  where e.empresa_id = eid and e.user_id = auth.uid()
  order by c.updated_at desc nulls last limit 1;
$$;
grant execute on function public.mkt_wa_mi_numero(uuid) to authenticated;

-- Números que ya existían con persona: recalcular.
update public.mkt_credenciales set updated_at = now() where herramienta like 'wa\_%' and coalesce(datos->>'equipo_id', '') <> '';
