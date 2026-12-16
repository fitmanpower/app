-- Formularios propios: carpetas para ordenarlos y clasificación de respuestas propia de cada formulario.
-- (No toca los formularios de las agendas, mkt_formularios.)

-- Carpetas (las crea cada empresa: Contratación, Clientes, Equipo…). Borrar una carpeta no borra sus formularios.
create table if not exists public.mkt_frm_carpetas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  orden integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists mkt_frm_carpetas_empresa on public.mkt_frm_carpetas (empresa_id, orden);
alter table public.mkt_frm_carpetas enable row level security;
create policy leer on public.mkt_frm_carpetas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_frm_carpetas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_frm_carpetas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_frm_carpetas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

-- Cada formulario: su carpeta y su clasificación de respuestas.
-- estados = [{k, t, color, rol}] · rol «inicial» = donde entra cada respuesta; rol «descarte» = donde van las que eliminan las reglas.
alter table public.mkt_frm_formularios
  add column if not exists carpeta_id uuid references public.mkt_frm_carpetas(id) on delete set null,
  add column if not exists estados jsonb not null default '[]'::jsonb;
alter table public.mkt_frm_formularios drop constraint if exists mkt_frm_formularios_tipo_check;
alter table public.mkt_frm_formularios add constraint mkt_frm_formularios_tipo_check
  check (tipo in ('contratacion', 'cualificacion', 'lead_magnet', 'satisfaccion', 'clientes', 'interno', 'eventos', 'otro'));

-- El estado de una respuesta ya no es una lista fija: es una de las claves de la clasificación de su formulario.
alter table public.mkt_frm_respuestas drop constraint if exists mkt_frm_respuestas_estado_check;
alter table public.mkt_frm_respuestas add constraint mkt_frm_respuestas_estado_check check (length(estado) between 1 and 40);

-- Carpetas de partida y clasificación de los formularios que ya existen (según su tipo).
insert into public.mkt_frm_carpetas (empresa_id, nombre, orden)
select e.id, c.nombre, c.orden
from public.mkt_empresas e
cross join (values ('Contratación', 1), ('Leads', 2), ('Clientes', 3), ('Equipo', 4), ('Eventos', 5)) as c(nombre, orden)
where not exists (select 1 from public.mkt_frm_carpetas x where x.empresa_id = e.id);

update public.mkt_frm_formularios f set carpeta_id = c.id
from public.mkt_frm_carpetas c
where f.carpeta_id is null and c.empresa_id = f.empresa_id
  and c.nombre = case f.tipo when 'contratacion' then 'Contratación' when 'cualificacion' then 'Leads' when 'lead_magnet' then 'Leads'
    when 'satisfaccion' then 'Clientes' when 'clientes' then 'Clientes' when 'interno' then 'Equipo' when 'eventos' then 'Eventos' end;

update public.mkt_frm_formularios set estados = case tipo
  when 'contratacion' then '[{"k":"pendiente","t":"Pendiente","color":"gris","rol":"inicial"},{"k":"preseleccionado","t":"Preseleccionado","color":"verde"},{"k":"entrevista","t":"Entrevista","color":"azul"},{"k":"contratado","t":"Contratado","color":"amarillo"},{"k":"eliminado","t":"Descartado","color":"rojo","rol":"descarte"}]'::jsonb
  else '[{"k":"pendiente","t":"Pendiente","color":"gris","rol":"inicial"},{"k":"preseleccionado","t":"Revisado","color":"verde"},{"k":"eliminado","t":"Descartado","color":"rojo","rol":"descarte"}]'::jsonb
end
where estados = '[]'::jsonb;
