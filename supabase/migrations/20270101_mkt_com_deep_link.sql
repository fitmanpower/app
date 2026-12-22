-- Comunidades: deep linking del rotador /wa/<slug> (abrir la app de WhatsApp desde Instagram, Facebook, TikTok y el móvil).
--  · Interruptor por campaña deep_linking_enabled (por defecto activo).
--  · Cada clic guarda user-agent, plataforma (ios, android, desktop) y si venía del navegador interno de una app.
--  · mkt_com_rotar_info: lo mismo que mkt_com_rotar, devolviendo además el nombre y el interruptor. mkt_com_rotar sigue igual.
-- Solo añade columnas y funciones: no cambia ni borra datos.

alter table public.mkt_com_campanas add column if not exists deep_linking_enabled boolean not null default true;
alter table public.mkt_com_clics
  add column if not exists ua text,
  add column if not exists plataforma text,
  add column if not exists in_app boolean,
  add column if not exists app text;

create or replace function public.mkt_com_rotar_info(s text, contar boolean default true, p_ua text default null, p_plataforma text default null, p_in_app boolean default null, p_app text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c mkt_com_campanas; e mkt_com_enlaces; g mkt_com_grupos; tp int; huecos int; a mkt_com_ajustes; se mkt_com_series; nombre text; deep boolean;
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
  nombre := c.nombre; deep := coalesce(c.deep_linking_enabled, true);
  tp := mkt_com_tope(c);
  -- Primer grupo (por orden) que tiene enlace y no ha llegado al tope.
  select * into g from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera and miembros < tp order by orden, vinculado_at limit 1;
  if g.id is null then  -- todos llenos: el último, y alerta
    select * into g from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera order by orden desc, vinculado_at desc limit 1;
    if not exists (select 1 from mkt_com_log where empresa_id = c.empresa_id and tipo = 'rotador' and datos->>'campana' = c.id::text and datos->>'lleno' = '1' and at > now() - interval '1 hour') then
      perform mkt_com_log_add(c.empresa_id, 'error', 'rotador', format('«%s»: todos los grupos están llenos. Crea o vincula otro grupo.', c.nombre), jsonb_build_object('campana', c.id, 'lleno', '1'));
    end if;
  end if;
  if g.id is null then return jsonb_build_object('url', null, 'nombre', nombre, 'deep_linking', deep); end if;
  if contar then
    insert into mkt_com_clics (empresa_id, campana_id, tipo, enlace_id, grupo_id, ua, plataforma, in_app, app)
    values (c.empresa_id, c.id, 'entrada', e.id, g.id, left(p_ua, 400),
            case when p_plataforma in ('ios', 'android', 'desktop') then p_plataforma end, p_in_app,
            case when p_app in ('instagram', 'facebook', 'tiktok') then p_app end);
    a := mkt_com_ajustes_de(c.empresa_id);
    select coalesce(sum(greatest(tp - miembros, 0)), 0) into huecos from mkt_com_grupos where campana_id = c.id and invitacion is not null and not fuera;
    if huecos < a.aviso_huecos and not exists (select 1 from mkt_com_log where empresa_id = c.empresa_id and tipo = 'rotador' and datos->>'campana' = c.id::text and at > now() - interval '1 hour') then
      perform mkt_com_log_add(c.empresa_id, 'aviso', 'rotador', format('«%s»: quedan %s huecos en sus grupos.', c.nombre, huecos), jsonb_build_object('campana', c.id, 'huecos', huecos));
    end if;
  end if;
  return jsonb_build_object('url', g.invitacion, 'nombre', nombre, 'deep_linking', deep);
end $$;
revoke all on function public.mkt_com_rotar_info(text, boolean, text, text, boolean, text) from public;
grant execute on function public.mkt_com_rotar_info(text, boolean, text, text, boolean, text) to anon, authenticated;
