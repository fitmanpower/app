-- Repesca por lanzamiento (Carlos 22-dic): cada tipo de lead lleva el lanzamiento en el que se le repesca,
-- y el motivo se pide en cualquier resultado que no sea cierre (no solo «No cerrada»).
-- 1) mkt_repesca_cfg_guardar guarda también «lanzamientos» ({tipo: lanzamiento}).
-- 2) La etiqueta «No cierre: <motivo>» se pone en follow-up, no cerrada, no asiste, no cualifica tras la llamada y devolución.
-- 3) Deja puestas las listas de FitManpower si aún están vacías (no pisa nada que ya se haya escrito).
-- No borra ni cambia datos guardados salvo rellenar esa configuración vacía.

create or replace function public.mkt_repesca_cfg_guardar(eid uuid, cfg jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Solo quien edita puede cambiar las listas'; end if;
  update public.mkt_empresas set repesca_cfg = jsonb_build_object(
    'motivos', coalesce(cfg->'motivos', '[]'::jsonb), 'tipos', coalesce(cfg->'tipos', '[]'::jsonb),
    'lanzamientos', coalesce(cfg->'lanzamientos', '{}'::jsonb)) where id = eid;
end $$;
revoke all on function public.mkt_repesca_cfg_guardar(uuid, jsonb) from public, anon;
grant execute on function public.mkt_repesca_cfg_guardar(uuid, jsonb) to authenticated;

create or replace function public.mkt_cita_etiquetas_repesca() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  no_cierre text := case when new.estado in ('en_fup', 'no_cerrada', 'no_asiste', 'realizada_no_cualifica', 'devolucion') and coalesce(trim(new.resultado_motivo), '') <> '' then 'No cierre: ' || trim(new.resultado_motivo) end;
  tipo text := case when coalesce(trim(new.tipo_lead), '') <> '' then 'Tipo: ' || trim(new.tipo_lead) end;
  compra boolean := new.estado in ('cerrada', 'reserva');
begin
  if new.persona_id is null or (no_cierre is null and tipo is null and not compra) then return new; end if;
  update public.mkt_personas p set etiquetas = (
    select coalesce(array_agg(distinct e order by e), '{}') from unnest(
      array(select x from unnest(coalesce(p.etiquetas, '{}')) x
            where not ((no_cierre is not null or compra) and x like 'No cierre: %') and not (tipo is not null and x like 'Tipo: %'))
      || array_remove(array[no_cierre, tipo], null)) e)
  where p.id = new.persona_id;
  return new;
end $$;

update public.mkt_empresas set repesca_cfg = jsonb_build_object(
  'motivos', jsonb_build_array('Precio / dinero', 'Pareja / familia', 'Tiempo', 'Desconfianza', 'No es el momento', 'No vino a la llamada', 'Otro'),
  'tipos', jsonb_build_array('No se ve para comprometerse', 'Cree que no necesita tanta ayuda', 'Quiere, pero no puede pagarlo ahora', 'Quiere, pero no es el momento', 'No repescar'),
  'lanzamientos', jsonb_build_object(
    'No se ve para comprometerse', 'Lanzamiento de programa más corto',
    'Cree que no necesita tanta ayuda', 'Lanzamiento low ticket',
    'Quiere, pero no puede pagarlo ahora', 'Oferta o pago a plazos',
    'Quiere, pero no es el momento', 'Próximo lanzamiento del programa',
    'No repescar', 'No se le repesca'))
where id = '05db256a-9901-4d37-b18a-bb3a19a547be' and coalesce(repesca_cfg, '{}'::jsonb) in ('{}'::jsonb, '{"motivos": [], "tipos": []}'::jsonb);
