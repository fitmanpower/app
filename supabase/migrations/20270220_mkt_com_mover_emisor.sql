-- Comunidades: al pasar grupos a otra campaña desde un paso, cambiar opcionalmente el número que envía.
-- El movimiento y el cambio de número van en la misma transacción. No cambia datos al aplicarse.
create or replace function public.mkt_com_mover_emisor_int(eid uuid, origen uuid, grupos uuid[], destino uuid, emisor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare resultado jsonb;
begin
  if not exists (
    select 1 from public.mkt_credenciales
    where empresa_id = eid and herramienta = emisor and starts_with(herramienta, 'wa_')
      and datos->>'modo' = 'evo' and coalesce(datos->>'instancia', '') <> ''
  ) then
    raise exception 'El número elegido para enviar después de mover los grupos no existe';
  end if;
  perform 1 from public.mkt_com_grupos where empresa_id = eid and id = any(grupos) for update;
  if exists (
    select 1 from unnest(grupos) x(id)
    where not exists (select 1 from public.mkt_com_grupos g where g.id = x.id and g.empresa_id = eid and g.campana_id = origen)
  ) then
    raise exception 'Algún grupo ya no está en la campaña de origen';
  end if;
  resultado := public.mkt_com_mover_int(eid, grupos, destino, true, jsonb_build_object('numero', emisor), null);
  update public.mkt_com_grupos set numero = emisor
   where empresa_id = eid and id = any(grupos) and campana_id = destino;
  return resultado;
end $$;

revoke all on function public.mkt_com_mover_emisor_int(uuid, uuid, uuid[], uuid, text) from public, anon, authenticated;
grant execute on function public.mkt_com_mover_emisor_int(uuid, uuid, uuid[], uuid, text) to service_role;
