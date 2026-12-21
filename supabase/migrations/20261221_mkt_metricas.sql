-- Apartado Métricas: paneles CEO, Finanzas, Marketing, Setting, Closing y Servicio con la vista anual mes a mes.
-- Mientras todo no esté en la app, los números se leen de los Google Sheets (solo lectura, cada hora) con la función mkt-metricas.
-- Solo crea tablas, funciones y un cron, y añade los apartados nuevos a los puestos de partida: no borra nada.

-- Un valor por métrica, mes y desglose (dim: '' = total, 'closer:Ana', 'setter:Blanca', 'sistema:WEBINAR'…).
-- mes 0 = el año entero (solo para objetivos y totales que da el propio Sheet).
create table if not exists public.mkt_metricas_mes (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  panel text not null,     -- ceo | finanzas | marketing | setting | closing | servicio
  fuente text not null,    -- de dónde sale: hoja_ceo, hoja_finanzas, hoja_setter, hoja_llamadas…
  metrica text not null,
  anio int not null,
  mes int not null check (mes between 0 and 12),
  dim text not null default '',
  valor numeric,
  actualizado timestamptz not null default now(),
  primary key (empresa_id, metrica, anio, mes, dim)
);
create index if not exists mkt_metricas_mes_panel on public.mkt_metricas_mes (empresa_id, panel, anio);

-- Cómo se ve cada panel (tarjetas y filas elegidas, su orden y objetivos cambiados a mano). Lo comparte todo el equipo.
create table if not exists public.mkt_metricas_cfg (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  panel text not null,
  cfg jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (empresa_id, panel)
);

-- ¿Puede ver este apartado? Igual que src/configuracion/permisos.ts › apartadosDe: admin todo; si no, los suyos o los de su puesto.
create or replace function public.mkt_ve_apartado(eid uuid, ap text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from mkt_miembros m
    left join mkt_puestos p on p.empresa_id = m.empresa_id and p.clave = m.puesto
    where m.empresa_id = eid and m.user_id = auth.uid()
      and (m.rol = 'admin'
        or ap = any(case when coalesce(array_length(m.apartados, 1), 0) > 0 then m.apartados else coalesce(p.apartados, '{}') end))
  );
$$;
revoke all on function public.mkt_ve_apartado(uuid, text) from public, anon;
grant execute on function public.mkt_ve_apartado(uuid, text) to authenticated;

alter table public.mkt_metricas_mes enable row level security;
alter table public.mkt_metricas_cfg enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'mkt_metricas_mes' and policyname = 'leer') then
    -- Cada panel lo ve quien tenga su apartado. El panel CEO también enseña el resumen de los demás.
    create policy leer on public.mkt_metricas_mes for select to authenticated
      using (public.mkt_ve_apartado(empresa_id, 'metricas_' || panel) or public.mkt_ve_apartado(empresa_id, 'metricas_ceo'));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'mkt_metricas_cfg' and policyname = 'leer') then
    create policy leer on public.mkt_metricas_cfg for select to authenticated using (public.mkt_es_miembro(empresa_id));
    create policy crear on public.mkt_metricas_cfg for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, 'metricas_' || panel));
    create policy editar on public.mkt_metricas_cfg for update to authenticated using (public.mkt_es_miembro(empresa_id, true) and public.mkt_ve_apartado(empresa_id, 'metricas_' || panel));
  end if;
end $$;

-- Lanzar la lectura de los Sheets desde la app (botón «Actualizar») o desde el cron.
create or replace function public.mkt_metricas_lanzar(eid uuid default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  if auth.uid() is not null and (eid is null or not public.mkt_es_miembro(eid)) then raise exception 'sin permiso'; end if;
  select valor into k from public.mkt_config where clave = 'sync_key';
  perform net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-metricas?accion=sync'
      || case when eid is not null then '&empresa=' || eid::text else '' end,
    headers := jsonb_build_object('x-sync-key', k, 'content-type', 'application/json'),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
end $$;
revoke all on function public.mkt_metricas_lanzar(uuid) from public, anon;
grant execute on function public.mkt_metricas_lanzar(uuid) to authenticated;

do $$ begin
  if not exists (select 1 from cron.job where jobname = 'mkt-metricas') then
    perform cron.schedule('mkt-metricas', '47 * * * *', $c$select public.mkt_metricas_lanzar()$c$);
  end if;
end $$;

-- Apartados nuevos en los puestos de partida (los propios que haya creado el admin no se tocan).
-- CEO y Finanzas: solo administradores. Setting → setter, Closing → closer, Marketing → marketing, Servicio → coach.
update public.mkt_puestos set apartados = array(select distinct unnest(apartados || '{metricas_setting}'::text[])) where clave = 'setter';
update public.mkt_puestos set apartados = array(select distinct unnest(apartados || '{metricas_closing}'::text[])) where clave = 'closer';
update public.mkt_puestos set apartados = array(select distinct unnest(apartados || '{metricas_marketing}'::text[])) where clave = 'marketing';
update public.mkt_puestos set apartados = array(select distinct unnest(apartados || '{metricas_servicio}'::text[])) where clave = 'coach';
