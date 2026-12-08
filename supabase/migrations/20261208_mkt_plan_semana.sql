-- Plantilla semanal: qué se publica cada día (formato, idea y CTA). Lista de huecos {d:0-6 (lunes=0), formato, tema, cta}.
alter table public.mkt_empresas add column if not exists plan_semana jsonb not null default '[]'::jsonb;

create or replace function public.mkt_guardar_plan(eid uuid, plan jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from mkt_miembros where empresa_id = eid and user_id = auth.uid() and rol in ('admin','editor')) then
    raise exception 'Solo un administrador o editor puede cambiar la plantilla';
  end if;
  if jsonb_typeof(plan) <> 'array' or jsonb_array_length(plan) > 100 then
    raise exception 'Plantilla no válida';
  end if;
  update mkt_empresas set plan_semana = plan where id = eid;
end $$;
revoke all on function public.mkt_guardar_plan(uuid, jsonb) from public, anon;
grant execute on function public.mkt_guardar_plan(uuid, jsonb) to authenticated;
