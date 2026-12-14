-- Orígenes de Instagram configurables (Configuración → Orígenes de Instagram).
-- Se guardan en mkt_empresas.perfil_cfg.origenes: nombre de cada origen, si cuenta en las métricas,
-- si suma en «conversaciones del perfil» y las reglas que usa el script de conversaciones (mkt-conv-sync).

-- Guardar solo la parte de orígenes, sin tocar el resto de perfil_cfg (anclados…).
create or replace function public.mkt_guardar_origenes(eid uuid, cfg jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from mkt_miembros where empresa_id = eid and user_id = auth.uid() and rol = 'admin') then
    raise exception 'Solo un administrador puede cambiar los orígenes';
  end if;
  if jsonb_typeof(cfg) <> 'object' or length(cfg::text) > 30000 then raise exception 'Configuración no válida'; end if;
  update mkt_empresas set perfil_cfg = coalesce(perfil_cfg, '{}'::jsonb) || jsonb_build_object('origenes', cfg) where id = eid;
end $$;
revoke all on function public.mkt_guardar_origenes(uuid, jsonb) from public, anon;
grant execute on function public.mkt_guardar_origenes(uuid, jsonb) to authenticated;

-- Guardar los anclados del Perfil sin borrar los orígenes aunque la pantalla tenga una copia antigua.
create or replace function public.mkt_guardar_perfil_cfg(eid uuid, cfg jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from mkt_miembros where empresa_id = eid and user_id = auth.uid() and rol in ('admin','editor')) then
    raise exception 'Solo un administrador o editor puede cambiar esto';
  end if;
  if jsonb_typeof(cfg) <> 'object' or length(cfg::text) > 40000 then raise exception 'Configuración no válida'; end if;
  update mkt_empresas set perfil_cfg = (cfg - 'origenes') || jsonb_strip_nulls(jsonb_build_object('origenes', perfil_cfg -> 'origenes')) where id = eid;
end $$;

-- Cifras por origen de un periodo (lo que ve la pantalla de orígenes).
create or replace function public.mkt_origenes_resumen(eid uuid, desde timestamptz)
returns table (fuente text, contactos bigint, conversaciones bigint, propuestas bigint, agendas bigint, ventas bigint)
language sql stable security invoker set search_path to 'public' as $$
  select l.fuente, count(*), count(l.respuesta_at), count(l.propuesta_at), count(coalesce(l.agenda_at, l.agenda_aviso_at)), count(l.venta_at)
  from mkt_leads l
  where l.empresa_id = eid and l.excluido is null and l.primer_at >= desde
  group by l.fuente;
$$;
grant execute on function public.mkt_origenes_resumen(uuid, timestamptz) to authenticated;

-- Volver a clasificar las conversaciones de los últimos N días con las reglas actuales.
-- Si ya hay una recarga en marcha no la pisa: devuelve desde cuándo está recargando.
create or replace function public.mkt_reclasificar_origenes(eid uuid, dias int)
returns timestamptz language plpgsql security definer set search_path to 'public' as $$
declare r timestamptz;
begin
  if not exists (select 1 from mkt_miembros where empresa_id = eid and user_id = auth.uid() and rol = 'admin') then
    raise exception 'Solo un administrador puede reclasificar';
  end if;
  select min(e.hist_desde) into r from mkt_conv_estado e join mkt_ig_cuentas c on c.ig_user_id = e.ig_user_id
   where c.empresa_id = eid and e.hist_desde is not null;
  if r is not null then return r; end if;
  insert into mkt_conv_estado (ig_user_id, hist_desde, hist_after)
  select c.ig_user_id, now() - make_interval(days => least(greatest(dias, 1), 400)), null from mkt_ig_cuentas c where c.empresa_id = eid and c.activa
  on conflict (ig_user_id) do update set hist_desde = excluded.hist_desde, hist_after = null;
  return null;
end $$;
revoke all on function public.mkt_reclasificar_origenes(uuid, int) from public, anon;
grant execute on function public.mkt_reclasificar_origenes(uuid, int) to authenticated;

-- Estado de la recarga (para la pantalla).
create or replace function public.mkt_reclasificar_estado(eid uuid)
returns table (hist_desde timestamptz, ultima_sync timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select e.hist_desde, e.ultima_sync from mkt_conv_estado e join mkt_ig_cuentas c on c.ig_user_id = e.ig_user_id
  where c.empresa_id = eid and public.mkt_es_miembro(eid) limit 1;
$$;
revoke all on function public.mkt_reclasificar_estado(uuid) from public, anon;
grant execute on function public.mkt_reclasificar_estado(uuid) to authenticated;
