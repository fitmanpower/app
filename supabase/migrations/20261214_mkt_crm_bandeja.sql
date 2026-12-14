-- Bandeja del CRM (tipo FunnelChat): los mensajes de Instagram se guardan para verlos al momento y responder desde la app.
--  · mkt_mensajes: cada mensaje (llega por el webhook de Meta, por el script horario o se envía desde la app).
--  · En mkt_personas, resumen del chat para la lista de la bandeja: último mensaje, último del lead (ventana de 24 h) y sin leer.
--  · Al reservar en los calendarios de la app, la cita se enlaza al momento con su persona.

create table if not exists public.mkt_mensajes (
  mid text primary key,                -- id del mensaje en Meta (o «app:<uuid>» mientras se envía)
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  canal text not null default 'IG',
  contacto text not null,              -- id de Instagram del lead (IGSID = mkt_leads.usuario_id = mkt_personas.ig_id)
  conv_id text,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  at timestamptz not null,
  nos boolean not null,                -- true = lo escribimos nosotros (app, Instagram o Zerochats)
  texto text not null default '',
  adjunto text,
  story text,
  origen text not null default 'webhook', -- webhook, sync, app
  enviado_por uuid,                    -- usuario de la app que lo envió
  error text,
  created_at timestamptz not null default now()
);
create index if not exists mkt_mensajes_contacto on public.mkt_mensajes (empresa_id, contacto, at);
create index if not exists mkt_mensajes_persona on public.mkt_mensajes (persona_id, at);
alter table public.mkt_mensajes enable row level security;
drop policy if exists leer on public.mkt_mensajes;
create policy leer on public.mkt_mensajes for select to authenticated using (public.mkt_es_miembro(empresa_id));
alter publication supabase_realtime add table public.mkt_mensajes;

alter table public.mkt_personas add column if not exists msg_at timestamptz;          -- último mensaje (de cualquiera)
alter table public.mkt_personas add column if not exists msg_texto text;
alter table public.mkt_personas add column if not exists msg_nos boolean;
alter table public.mkt_personas add column if not exists msg_lead_at timestamptz;     -- último mensaje del lead (para la ventana de 24 h)
alter table public.mkt_personas add column if not exists sin_leer integer not null default 0;
create index if not exists mkt_personas_msg on public.mkt_personas (empresa_id, msg_at desc nulls last);
alter publication supabase_realtime add table public.mkt_personas;

-- Antes de guardar un mensaje: su persona (la crea si es alguien nuevo).
create or replace function public.mkt_mensajes_persona() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.persona_id is null then
    select id into new.persona_id from mkt_personas where empresa_id = new.empresa_id and ig_id = new.contacto limit 1;
    if new.persona_id is null then
      new.persona_id := mkt_crm_persona(new.empresa_id, null, null, null, null, new.contacto, new.at);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists mkt_mensajes_persona on public.mkt_mensajes;
create trigger mkt_mensajes_persona before insert on public.mkt_mensajes for each row execute function public.mkt_mensajes_persona();

-- Después: resumen del chat en la persona (solo si es más reciente).
create or replace function public.mkt_mensajes_resumen() returns trigger language plpgsql security definer set search_path = public as $$
begin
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
drop trigger if exists mkt_mensajes_resumen on public.mkt_mensajes;
create trigger mkt_mensajes_resumen after insert on public.mkt_mensajes for each row execute function public.mkt_mensajes_resumen();

-- Marcar como leído desde la app.
create or replace function public.mkt_crm_leido(pid uuid) returns void language sql security definer set search_path = public as $$
  update mkt_personas set sin_leer = 0 where id = pid and mkt_es_miembro(empresa_id);
$$;
revoke all on function public.mkt_crm_leido(uuid) from public, anon;
grant execute on function public.mkt_crm_leido(uuid) to authenticated;

-- Reserva en los calendarios de la app → su persona al momento (por Instagram, email o teléfono) y pasa a «agendada».
create or replace function public.mkt_citas_persona() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.persona_id is null then
    if new.reagendada_de is not null then select persona_id into new.persona_id from mkt_citas where id = new.reagendada_de; end if;
    if new.persona_id is null then
      new.persona_id := mkt_crm_persona(new.empresa_id, new.nombre, new.email, new.telefono, new.instagram, null, now());
    end if;
  end if;
  return new;
end $$;
drop trigger if exists mkt_citas_persona on public.mkt_citas;
create trigger mkt_citas_persona before insert on public.mkt_citas for each row execute function public.mkt_citas_persona();

create or replace function public.mkt_citas_persona_etapa() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.persona_id is not null and new.estado in ('agendada', 'pendiente_setteo', 'confirmada', 'contactada') then
    update mkt_personas set etapa = case when etapa = 'cliente' then etapa else 'agendada' end,
      llamada_at = new.inicio, llamada_estado = 'Pendiente', ultimo_at = greatest(ultimo_at, now()), updated_at = now()
    where id = new.persona_id;
  end if;
  return null;
end $$;
drop trigger if exists mkt_citas_persona_etapa on public.mkt_citas;
create trigger mkt_citas_persona_etapa after insert on public.mkt_citas for each row execute function public.mkt_citas_persona_etapa();
