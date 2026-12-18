-- Sistemas del negocio: SOPs, playbooks y scorecards (de candidatos, de llamadas y de trabajadores).
--  · Una scorecard se crea una vez aquí y se asocia a formularios (contratación…) y a tipos de llamada.
--  · La evaluación es la misma en todas partes: la IA puntúa y razona cada criterio, y al lado una persona pone su nota y sus notas.
--  · Hueco para el futuro mapa/pizarra de sistemas (cajas enlazadas): de momento no se guarda nada para eso.

create table if not exists public.mkt_sistemas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  tipo text not null check (tipo in ('sop', 'playbook', 'scorecard')),
  titulo text not null default 'Sin título',
  area text,                                  -- Ventas, Setting, Coaches, Marketing, Contratación…
  descripcion text,
  contenido text,                             -- SOPs y playbooks: texto con formato sencillo (mismas marcas que los formularios)
  -- Scorecards: {instrucciones, criterios:[{id,nombre,max,que}]}
  scorecard jsonb not null default '{}'::jsonb,
  usos text[] not null default '{}',          -- scorecards: contratacion | llamadas | trabajadores
  puestos text[] not null default '{}',       -- para qué puestos es (vacío = para todos)
  archivado boolean not null default false,
  orden int not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_sistemas_empresa on public.mkt_sistemas (empresa_id, tipo);
alter table public.mkt_sistemas enable row level security;
drop policy if exists leer on public.mkt_sistemas;
create policy leer on public.mkt_sistemas for select to authenticated using (public.mkt_es_miembro(empresa_id));
drop policy if exists crear on public.mkt_sistemas;
create policy crear on public.mkt_sistemas for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
drop policy if exists editar on public.mkt_sistemas;
create policy editar on public.mkt_sistemas for update to authenticated using (public.mkt_es_miembro(empresa_id, true));
drop policy if exists borrar on public.mkt_sistemas;
create policy borrar on public.mkt_sistemas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

-- Evaluación humana con una scorecard, al lado de la de la IA.
--  origen formulario → ref_id = mkt_frm_respuestas.id · llamada → mkt_grabaciones.id · trabajador → mkt_equipo.id (una por periodo).
create table if not exists public.mkt_sis_evaluaciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  scorecard_id uuid references public.mkt_sistemas(id) on delete set null,
  origen text not null check (origen in ('formulario', 'llamada', 'trabajador')),
  ref_id uuid not null,
  periodo text not null default '',           -- trabajadores: 2026-12, «Q1 2027»…
  criterios jsonb not null default '{}'::jsonb, -- {id_criterio: {puntos, nota}}
  nota text,
  total numeric,
  max numeric,
  evaluador_id uuid default auth.uid(),
  evaluador text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (origen, ref_id, periodo)
);
create index if not exists mkt_sis_evaluaciones_ref on public.mkt_sis_evaluaciones (empresa_id, origen, ref_id);
alter table public.mkt_sis_evaluaciones enable row level security;
-- Las de trabajadores solo las ven quienes pueden editar (admin y editores); las de candidatos y llamadas, todo el equipo.
drop policy if exists leer on public.mkt_sis_evaluaciones;
create policy leer on public.mkt_sis_evaluaciones for select to authenticated
  using (public.mkt_es_miembro(empresa_id, origen = 'trabajador'));
drop policy if exists crear on public.mkt_sis_evaluaciones;
create policy crear on public.mkt_sis_evaluaciones for insert to authenticated
  with check (public.mkt_es_miembro(empresa_id, origen = 'trabajador'));
drop policy if exists editar on public.mkt_sis_evaluaciones;
create policy editar on public.mkt_sis_evaluaciones for update to authenticated
  using (public.mkt_es_miembro(empresa_id, origen = 'trabajador'));
drop policy if exists borrar on public.mkt_sis_evaluaciones;
create policy borrar on public.mkt_sis_evaluaciones for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

-- Tipos de llamada: pueden usar una scorecard de Sistemas en vez de sus criterios propios.
alter table public.mkt_llamada_tipos add column if not exists scorecard_id uuid references public.mkt_sistemas(id) on delete set null;

-- Formularios: señales de escritura de cada pregunta (texto pegado, teclas, tiempo) para el detector de IA.
alter table public.mkt_frm_respuestas add column if not exists senales jsonb;
comment on column public.mkt_frm_respuestas.senales is 'Por pregunta: {pegado: caracteres pegados, pegados: veces, teclas, ms: tiempo en pantalla}. Lo usa el detector de IA de la evaluación.';

-- Scorecards de partida: una por cada tipo de llamada que ya tiene criterios (y el tipo pasa a usarla),
-- y la de selección de setters para los formularios de contratación.
do $$
declare t record; sid uuid;
begin
  for t in select * from public.mkt_llamada_tipos where scorecard_id is null and jsonb_array_length(criterios) > 0 loop
    insert into public.mkt_sistemas (empresa_id, tipo, titulo, area, descripcion, scorecard, usos, orden)
    values (t.empresa_id, 'scorecard', 'Llamada: ' || t.nombre, 'Ventas', 'Puntuación de las llamadas de tipo «' || t.nombre || '».',
            jsonb_build_object('instrucciones', coalesce(t.analisis, ''), 'criterios', t.criterios), '{llamadas,trabajadores}', t.orden)
    returning id into sid;
    update public.mkt_llamada_tipos set scorecard_id = sid where id = t.id;
  end loop;
end $$;

insert into public.mkt_sistemas (empresa_id, tipo, titulo, area, descripcion, scorecard, usos, orden)
select e.id, 'scorecard', 'Selección de setter', 'Contratación', 'Para evaluar candidaturas de setter (formulario de selección con roleplay).',
  '{"instrucciones":"Buscamos setters para atender por mensaje privado (Instagram y WhatsApp) a personas interesadas en mejorar su salud, muchas con diabetes tipo 2. Tienen que conectar con el lead, entender su situación, llevar la conversación con preguntas y conseguir que agende una llamada, sin presionar. Trabajo en remoto en horario de España y como autónomo.","criterios":[{"id":"k_escritura","nombre":"Comunicación escrita","max":15,"que":"Ortografía, claridad, tono cercano y natural por chat."},{"id":"k_empatia","nombre":"Empatía y escucha","max":20,"que":"Entiende lo que le pasa al lead, pregunta y valida antes de proponer."},{"id":"k_venta","nombre":"Habilidad comercial en el roleplay","max":25,"que":"Lleva la conversación, cualifica, maneja objeciones y consigue la llamada sin presionar."},{"id":"k_experiencia","nombre":"Experiencia relevante","max":15,"que":"Setting, ventas, atención al cliente o salud/nutrición."},{"id":"k_compromiso","nombre":"Disponibilidad y compromiso","max":15,"que":"Horas, horario, estabilidad y motivación real por el puesto."},{"id":"k_herramientas","nombre":"Manejo de herramientas e IA","max":10,"que":"Soltura con apps, CRM, WhatsApp e IA."}]}'::jsonb,
  '{contratacion}', 0
from public.mkt_empresas e
where not exists (select 1 from public.mkt_sistemas s where s.empresa_id = e.id and s.titulo = 'Selección de setter');
