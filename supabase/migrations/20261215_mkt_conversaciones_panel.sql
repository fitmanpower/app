-- Conversaciones: panel derecho con notas y etiquetas también para los grupos de WhatsApp
-- (las personas ya tienen mkt_personas.notas y .etiquetas).
alter table public.mkt_wa_grupos add column if not exists notas text;
alter table public.mkt_wa_grupos add column if not exists etiquetas text[] not null default '{}';
create index if not exists mkt_personas_etiquetas on public.mkt_personas using gin (etiquetas);

create or replace function public.mkt_wa_grupo_guardar(eid uuid, g text, notas text, etiquetas text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_miembro(eid, true) then raise exception 'Sin acceso'; end if;
  update mkt_wa_grupos set notas = left(mkt_wa_grupo_guardar.notas, 20000), etiquetas = coalesce(mkt_wa_grupo_guardar.etiquetas, '{}')
  where empresa_id = eid and jid = g;
end $$;
revoke all on function public.mkt_wa_grupo_guardar(uuid, text, text, text[]) from public, anon;
grant execute on function public.mkt_wa_grupo_guardar(uuid, text, text, text[]) to authenticated;

-- Todas las etiquetas usadas en la empresa (para sugerirlas y filtrar).
create or replace function public.mkt_etiquetas_chat(eid uuid) returns table (etiqueta text, n bigint)
language sql stable security definer set search_path = public as $$
  select e, count(*) from (
    select unnest(etiquetas) e from mkt_personas where empresa_id = eid and mkt_es_miembro(eid)
    union all
    select unnest(etiquetas) from mkt_wa_grupos where empresa_id = eid and mkt_es_miembro(eid)
  ) x where coalesce(e, '') <> '' group by e order by 2 desc, 1 limit 300;
$$;
revoke all on function public.mkt_etiquetas_chat(uuid) from public, anon;
grant execute on function public.mkt_etiquetas_chat(uuid) to authenticated;
