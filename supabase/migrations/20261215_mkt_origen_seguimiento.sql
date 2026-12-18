-- Origen marcado a mano por el setter desde Conversaciones (panel derecho).
-- Manda sobre lo que detecta el script de DMs: se guarda en fuente_manual y un disparador
-- mantiene fuente = fuente_manual aunque el script o el resumen del CRM la reescriban.
alter table mkt_leads add column if not exists fuente_manual text;
alter table mkt_personas add column if not exists fuente_manual text;
alter table mkt_personas add column if not exists fuente_manual_por uuid;
alter table mkt_personas add column if not exists fuente_manual_at timestamptz;

create or replace function mkt_fuente_manual_fija() returns trigger
language plpgsql as $$
begin
  if new.fuente_manual is not null then new.fuente := new.fuente_manual; end if;
  return new;
end $$;

drop trigger if exists mkt_leads_fuente_manual on mkt_leads;
create trigger mkt_leads_fuente_manual before insert or update on mkt_leads
  for each row execute function mkt_fuente_manual_fija();
drop trigger if exists mkt_personas_fuente_manual on mkt_personas;
create trigger mkt_personas_fuente_manual before insert or update on mkt_personas
  for each row execute function mkt_fuente_manual_fija();

-- f = null o '' quita la marca: la fuente vuelve a lo que detecte el script en su próxima pasada.
create or replace function mkt_persona_origen(eid uuid, pid uuid, f text)
returns text language plpgsql security definer set search_path = public as $$
declare v text := nullif(trim(coalesce(f, '')), ''); d date;
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin acceso'; end if;
  if not exists (select 1 from mkt_personas where id = pid and empresa_id = eid) then raise exception 'No existe esa persona'; end if;
  update mkt_leads set fuente_manual = v where empresa_id = eid and persona_id = pid;
  update mkt_personas set fuente_manual = v, fuente_manual_por = auth.uid(), fuente_manual_at = now(),
    fuente = coalesce(v, fuente)
  where id = pid and empresa_id = eid;
  perform mkt_crm_resumen(eid, pid);
  select min(primer_at)::date into d from mkt_leads where empresa_id = eid and persona_id = pid;
  if d is not null then perform mkt_embudo_recalcular(eid, d); end if;
  return (select fuente from mkt_personas where id = pid);
end $$;
revoke all on function mkt_persona_origen(uuid, uuid, text) from public, anon;
grant execute on function mkt_persona_origen(uuid, uuid, text) to authenticated;

-- Seguimiento / follow-up: fecha (y nota corta) que marca el setter en el panel derecho.
alter table mkt_personas add column if not exists seguimiento_at timestamptz;
alter table mkt_personas add column if not exists seguimiento_nota text;
alter table mkt_personas add column if not exists seguimiento_por uuid;
alter table mkt_wa_grupos add column if not exists seguimiento_at timestamptz;
alter table mkt_wa_grupos add column if not exists seguimiento_nota text;
alter table mkt_wa_grupos add column if not exists seguimiento_por uuid;
create index if not exists mkt_personas_seguimiento on mkt_personas (empresa_id, seguimiento_at) where seguimiento_at is not null;

-- pid (persona) o g (jid del grupo). at = null lo quita (hecho).
create or replace function mkt_seguimiento(eid uuid, pid uuid, g text, at timestamptz, nota text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin acceso'; end if;
  if pid is not null then
    update mkt_personas set seguimiento_at = mkt_seguimiento.at, seguimiento_nota = case when mkt_seguimiento.at is null then null else left(nullif(trim(mkt_seguimiento.nota), ''), 300) end,
      seguimiento_por = auth.uid() where id = pid and empresa_id = eid;
  else
    update mkt_wa_grupos set seguimiento_at = mkt_seguimiento.at, seguimiento_nota = case when mkt_seguimiento.at is null then null else left(nullif(trim(mkt_seguimiento.nota), ''), 300) end,
      seguimiento_por = auth.uid() where jid = g and empresa_id = eid;
  end if;
end $$;
revoke all on function mkt_seguimiento(uuid, uuid, text, timestamptz, text) from public, anon;
grant execute on function mkt_seguimiento(uuid, uuid, text, timestamptz, text) to authenticated;
