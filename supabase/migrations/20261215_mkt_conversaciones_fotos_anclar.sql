-- Conversaciones: foto de perfil de leads y grupos (se piden a WhatsApp / Instagram y se guardan unos días)
-- y mensajes anclados que ve todo el equipo arriba del chat.
alter table public.mkt_personas add column if not exists foto text;
alter table public.mkt_personas add column if not exists foto_at timestamptz;
alter table public.mkt_wa_grupos add column if not exists foto text;
alter table public.mkt_wa_grupos add column if not exists foto_at timestamptz;
alter table public.mkt_mensajes add column if not exists anclado_at timestamptz;
alter table public.mkt_mensajes add column if not exists anclado_por uuid;

create or replace function public.mkt_anclar(eid uuid, m text, si boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin acceso'; end if;
  update mkt_mensajes set anclado_at = case when si then now() end, anclado_por = case when si then auth.uid() end
  where empresa_id = eid and mid = m;
end $$;
revoke all on function public.mkt_anclar(uuid, text, boolean) from public, anon;
grant execute on function public.mkt_anclar(uuid, text, boolean) to authenticated;
