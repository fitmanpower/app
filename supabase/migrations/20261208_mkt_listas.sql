-- Listas editables por empresa: ideas ganadoras, estilos de vídeo (POV, a cámara, lista…) y CTA.
alter table public.mkt_empresas add column if not exists listas jsonb not null default '{}'::jsonb;
alter table public.mkt_piezas add column if not exists estilo text;

create or replace function public.mkt_guardar_listas(eid uuid, nuevas jsonb, renombres jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare k text; v text;
begin
  if not exists (select 1 from mkt_miembros where empresa_id = eid and user_id = auth.uid() and rol in ('admin','editor')) then
    raise exception 'Solo un administrador o editor puede cambiar las listas';
  end if;
  if jsonb_typeof(nuevas) <> 'object' or length(nuevas::text) > 50000 then
    raise exception 'Listas no válidas';
  end if;
  for k, v in select * from jsonb_each_text(coalesce(renombres->'ideas','{}')) loop
    update mkt_piezas set tema = v where empresa_id = eid and tema = k;
  end loop;
  for k, v in select * from jsonb_each_text(coalesce(renombres->'estilos','{}')) loop
    update mkt_piezas set estilo = v where empresa_id = eid and estilo = k;
  end loop;
  for k, v in select * from jsonb_each_text(coalesce(renombres->'ctas','{}')) loop
    update mkt_piezas set cta = v where empresa_id = eid and upper(cta) = upper(k);
  end loop;
  update mkt_empresas set listas = nuevas where id = eid;
end $$;
revoke all on function public.mkt_guardar_listas(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.mkt_guardar_listas(uuid, jsonb, jsonb) to authenticated;
