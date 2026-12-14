-- WhatsApp en la bandeja (servidor propio Evolution API): los mensajes de WhatsApp van a mkt_mensajes con canal 'WA'.
--  · Chat de una persona: contacto = su teléfono (solo dígitos, con prefijo) → su persona por teléfono (la crea si es nueva).
--  · Grupo: contacto = id del grupo («…@g.us»), sin persona; el resumen de la lista va en mkt_wa_grupos.
--  · numero = nuestro número (credencial «wa_…») por el que entró o salió; autor/autor_tel = quién escribió en un grupo.

alter table public.mkt_mensajes add column if not exists numero text;
alter table public.mkt_mensajes add column if not exists autor text;
alter table public.mkt_mensajes add column if not exists autor_tel text;
create index if not exists mkt_mensajes_wa on public.mkt_mensajes (empresa_id, canal, contacto, at) where canal = 'WA';

create table if not exists public.mkt_wa_grupos (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  jid text not null,                  -- id del grupo en WhatsApp (…@g.us)
  numero text,                        -- nuestro número que está en el grupo (credencial «wa_…»)
  nombre text,
  msg_at timestamptz,
  msg_texto text,
  msg_nos boolean,
  sin_leer integer not null default 0,
  oculto boolean not null default false,
  primary key (empresa_id, jid)
);
create index if not exists mkt_wa_grupos_msg on public.mkt_wa_grupos (empresa_id, msg_at desc nulls last);
alter table public.mkt_wa_grupos enable row level security;
drop policy if exists leer on public.mkt_wa_grupos;
create policy leer on public.mkt_wa_grupos for select to authenticated using (public.mkt_es_miembro(empresa_id));
do $$ begin alter publication supabase_realtime add table public.mkt_wa_grupos; exception when duplicate_object then null; end $$;

-- Persona de cada mensaje: Instagram por su id; WhatsApp por teléfono; los grupos no tienen persona.
create or replace function public.mkt_mensajes_persona() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.persona_id is null then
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

-- Resumen de los grupos para la lista de la bandeja.
create or replace function public.mkt_mensajes_grupo() returns trigger language plpgsql security definer set search_path = public as $$
declare t text := coalesce(nullif(new.texto, ''), case when new.adjunto is not null then '📎 Adjunto' else '' end);
begin
  if new.canal <> 'WA' or new.contacto not like '%@g.us' then return null; end if;
  insert into mkt_wa_grupos as g (empresa_id, jid, numero, msg_at, msg_texto, msg_nos, sin_leer)
  values (new.empresa_id, new.contacto, new.numero, new.at, case when new.nos then t else coalesce(new.autor || ': ', '') || t end, new.nos, case when new.nos then 0 else 1 end)
  on conflict (empresa_id, jid) do update set
    numero = coalesce(g.numero, excluded.numero),
    msg_texto = case when g.msg_at is null or excluded.msg_at >= g.msg_at then excluded.msg_texto else g.msg_texto end,
    msg_nos = case when g.msg_at is null or excluded.msg_at >= g.msg_at then excluded.msg_nos else g.msg_nos end,
    msg_at = greatest(g.msg_at, excluded.msg_at),
    sin_leer = case when new.nos then 0 when new.origen = 'webhook' then g.sin_leer + 1 else g.sin_leer end;
  return null;
end $$;
drop trigger if exists mkt_mensajes_grupo on public.mkt_mensajes;
create trigger mkt_mensajes_grupo after insert on public.mkt_mensajes for each row execute function public.mkt_mensajes_grupo();

create or replace function public.mkt_wa_grupo_leido(eid uuid, g text) returns void language sql security definer set search_path = public as $$
  update mkt_wa_grupos set sin_leer = 0 where empresa_id = eid and jid = g and mkt_es_miembro(eid);
$$;
revoke all on function public.mkt_wa_grupo_leido(uuid, text) from public, anon;
grant execute on function public.mkt_wa_grupo_leido(uuid, text) to authenticated;
