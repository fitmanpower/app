-- Métricas diarias de la cuenta de Instagram (visitas al perfil, clics en enlaces…).
create table if not exists public.mkt_ig_cuenta_dia (
  ig_user_id text not null, fecha date not null, empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  visitas_perfil integer, clics_enlaces integer, clics_detalle jsonb, alcance integer, visualizaciones integer, actualizado timestamptz default now(),
  primary key (ig_user_id, fecha)
);
alter table public.mkt_ig_cuenta_dia enable row level security;
create policy mkt_ig_cuenta_dia_sel on public.mkt_ig_cuenta_dia for select using (public.mkt_es_miembro(empresa_id));

-- Embudo diario por sistema de captación (setter: contactos…agendas; CRM: agendas, ventas, importe). Solo recuentos, sin datos personales.
create table if not exists public.mkt_embudo_dia (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade, fecha date not null,
  fuente text not null, sistema text not null, subtipo text not null default '',
  contactos integer, conversaciones integer, propuestas integer, enlaces integer, agendas integer, realizadas integer, ventas integer, importe numeric,
  actualizado timestamptz default now(),
  primary key (empresa_id, fecha, fuente, sistema, subtipo)
);
alter table public.mkt_embudo_dia enable row level security;
create policy mkt_embudo_dia_sel on public.mkt_embudo_dia for select using (public.mkt_es_miembro(empresa_id));

-- Configuración de la vista Perfil: qué sistemas de captación van a cada zona y qué reels están anclados.
alter table public.mkt_empresas add column if not exists perfil_cfg jsonb not null default '{}'::jsonb;
create or replace function public.mkt_guardar_perfil_cfg(eid uuid, cfg jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from mkt_miembros where empresa_id = eid and user_id = auth.uid() and rol in ('admin','editor')) then
    raise exception 'Solo un administrador o editor puede cambiar esto';
  end if;
  if jsonb_typeof(cfg) <> 'object' or length(cfg::text) > 20000 then raise exception 'Configuración no válida'; end if;
  update mkt_empresas set perfil_cfg = cfg where id = eid;
end $$;
revoke all on function public.mkt_guardar_perfil_cfg(uuid, jsonb) from public, anon;
grant execute on function public.mkt_guardar_perfil_cfg(uuid, jsonb) to authenticated;
