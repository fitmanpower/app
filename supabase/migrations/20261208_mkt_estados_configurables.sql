-- Pasos del proceso configurables por empresa (el último siempre es Publicado).
alter table public.mkt_empresas add column if not exists estados jsonb not null default '[{"n": "Idea", "todo": "escribir el guion", "ayuda": "Falta el guion"}, {"n": "Guión", "todo": "grabar", "ayuda": "Falta grabar"}, {"n": "Grabado", "todo": "subir a Drive", "ayuda": "Falta subir a Drive"}, {"n": "Subido a Drive", "todo": "editar", "ayuda": "Falta editar"}, {"n": "Editado", "todo": "revisar", "ayuda": "Falta revisar (y reutilizados)"}, {"n": "Revisado", "todo": "programar", "ayuda": "Falta programar"}, {"n": "Programado", "todo": "publicar", "ayuda": "Listos para salir"}, {"n": "Publicado", "todo": "", "ayuda": "Últimos 14 días"}]'::jsonb;

CREATE OR REPLACE FUNCTION public.mkt_guardar_estados(eid uuid, nuevos jsonb, renombres jsonb DEFAULT '{}'::jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare k text; v text;
begin
  if not exists (select 1 from mkt_miembros where empresa_id = eid and user_id = auth.uid() and rol = 'admin') then
    raise exception 'Solo un administrador puede cambiar los estados';
  end if;
  if jsonb_typeof(nuevos) <> 'array' or jsonb_array_length(nuevos) < 2
     or nuevos->(jsonb_array_length(nuevos)-1)->>'n' <> 'Publicado' then
    raise exception 'La lista debe tener al menos 2 estados y terminar en Publicado';
  end if;
  for k, v in select * from jsonb_each_text(renombres) loop
    update mkt_piezas set estado = v where empresa_id = eid and estado = k;
  end loop;
  update mkt_empresas set estados = nuevos where id = eid;
end $function$;
revoke all on function public.mkt_guardar_estados(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.mkt_guardar_estados(uuid, jsonb, jsonb) to authenticated;
