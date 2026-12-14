-- WhatsApp (2): archivos, notas internas y resumen con IA.
--  · Bucket privado mkt-wa: <empresa_id>/wa/… (lo que llega, copiado al abrirlo) y <empresa_id>/salida/… (lo que se envía desde la app).
--  · Notas internas: filas de mkt_mensajes con canal 'NOTA' (persona_id o contacto = grupo). No cuentan como último mensaje ni como sin leer.
--  · Resumen con IA: en la persona y en el grupo, con cuántos mensajes había al hacerlo (para rehacerlo cuando haya bastantes nuevos).

insert into storage.buckets (id, name, public) values ('mkt-wa', 'mkt-wa', false) on conflict (id) do nothing;
drop policy if exists "mkt wa leer" on storage.objects;
create policy "mkt wa leer" on storage.objects for select to authenticated
  using (bucket_id = 'mkt-wa' and public.mkt_es_miembro(((storage.foldername(name))[1])::uuid));
drop policy if exists "mkt wa subir" on storage.objects;
create policy "mkt wa subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'mkt-wa' and (storage.foldername(name))[2] = 'salida' and public.mkt_es_miembro(((storage.foldername(name))[1])::uuid, true));

alter table public.mkt_personas add column if not exists resumen_ia text;
alter table public.mkt_personas add column if not exists resumen_at timestamptz;
alter table public.mkt_personas add column if not exists resumen_n integer;
alter table public.mkt_wa_grupos add column if not exists resumen_ia text;
alter table public.mkt_wa_grupos add column if not exists resumen_at timestamptz;
alter table public.mkt_wa_grupos add column if not exists resumen_n integer;

-- Las notas no tocan el resumen del chat (último mensaje, sin leer…).
create or replace function public.mkt_mensajes_resumen() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.canal = 'NOTA' then return null; end if;
  update mkt_personas p set
    msg_at = greatest(p.msg_at, new.at),
    msg_texto = case when p.msg_at is null or new.at >= p.msg_at then coalesce(nullif(new.texto, ''), case when new.adjunto is not null then '📎 Adjunto' when new.story is not null then '↩︎ Story' else '' end) else p.msg_texto end,
    msg_nos = case when p.msg_at is null or new.at >= p.msg_at then new.nos else p.msg_nos end,
    msg_lead_at = case when new.nos then p.msg_lead_at else greatest(p.msg_lead_at, new.at) end,
    sin_leer = case when not new.nos and new.origen = 'webhook' then p.sin_leer + 1 when new.nos and new.at >= coalesce(p.msg_at, new.at) then 0 else p.sin_leer end,
    ultimo_at = greatest(p.ultimo_at, new.at)
  where p.id = new.persona_id;
  return null;
end $$;

-- Persona: las notas ya llevan su persona (o un grupo); no se crea nadie.
create or replace function public.mkt_mensajes_persona() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.persona_id is null and new.canal <> 'NOTA' then
    if new.canal = 'WA' then
      if new.contacto like '%@g.us' then return new; end if;
      select id into new.persona_id from mkt_personas where empresa_id = new.empresa_id and tel9 = right(new.contacto, 9) limit 1;
      if new.persona_id is null then
        new.persona_id := mkt_crm_persona(new.empresa_id, case when new.nos then null else new.autor end, null, '+' || new.contacto, null, null, new.at);
        update mkt_personas set canal = coalesce(canal, 'WhatsApp') where id = new.persona_id;
      end if;
    else
      select id into new.persona_id from mkt_personas where empresa_id = new.empresa_id and ig_id = new.contacto limit 1;
      if new.persona_id is null then
        new.persona_id := mkt_crm_persona(new.empresa_id, null, null, null, null, new.contacto, new.at);
      end if;
    end if;
  end if;
  return new;
end $$;

-- Nota interna en la conversación de una persona o de un grupo.
create or replace function public.mkt_nota(eid uuid, pid uuid, grupo text, texto text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare fila mkt_mensajes;
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin acceso'; end if;
  if coalesce(trim(texto), '') = '' then raise exception 'Escribe la nota'; end if;
  if pid is null and coalesce(grupo, '') !~ '@g\.us$' then raise exception 'Falta la conversación'; end if;
  if pid is not null and not exists (select 1 from mkt_personas where id = pid and empresa_id = eid) then raise exception 'Persona no encontrada'; end if;
  insert into mkt_mensajes (mid, empresa_id, canal, contacto, persona_id, at, nos, texto, origen, enviado_por)
  values ('nota:' || gen_random_uuid(), eid, 'NOTA', coalesce(nullif(grupo, ''), pid::text), pid, now(), true, left(trim(texto), 4000), 'app', auth.uid())
  returning * into fila;
  return to_jsonb(fila);
end $$;
revoke all on function public.mkt_nota(uuid, uuid, text, text) from public, anon;
grant execute on function public.mkt_nota(uuid, uuid, text, text) to authenticated;
