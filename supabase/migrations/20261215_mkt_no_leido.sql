-- «Marcar como no leído» (como en WhatsApp): la conversación vuelve a salir con el punto de no leída.
create or replace function mkt_crm_no_leido(pid uuid)
returns void language sql security definer set search_path = public as $$
  update mkt_personas set sin_leer = greatest(coalesce(sin_leer, 0), 1) where id = pid and mkt_es_miembro(empresa_id);
$$;
create or replace function mkt_wa_grupo_no_leido(eid uuid, g text)
returns void language sql security definer set search_path = public as $$
  update mkt_wa_grupos set sin_leer = greatest(coalesce(sin_leer, 0), 1) where empresa_id = eid and jid = g and mkt_es_miembro(eid);
$$;
revoke all on function mkt_crm_no_leido(uuid) from public, anon;
revoke all on function mkt_wa_grupo_no_leido(uuid, text) from public, anon;
grant execute on function mkt_crm_no_leido(uuid) to authenticated;
grant execute on function mkt_wa_grupo_no_leido(uuid, text) to authenticated;
