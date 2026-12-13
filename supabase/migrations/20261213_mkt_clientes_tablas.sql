-- Módulo Clientes en tablas propias (sustituye a mkt_fp_docs, que guardaba todo como documentos JSON).
-- Todas las tablas cuelgan de mkt_empresas. Lo que es una lista interna (ejercicios de un workout,
-- días de un programa, comidas de un plan, preguntas de un formulario, franjas de un horario) va en jsonb.

-- ===== Equipo y ajustes =====
create table if not exists public.mkt_cl_equipo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  email text,
  rol text not null default 'entrenador',
  user_id uuid,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_ajustes (
  empresa_id uuid primary key references public.mkt_empresas(id) on delete cascade,
  bienvenida text,
  video_bienvenida text,
  formulario_inicial_id uuid,
  reservar_dias int default 14,
  ver_dias int default 7,
  cancelar_horas int default 24,
  recuperar boolean default false,
  recuperar_dias int default 30
);

-- ===== Librería =====
create table if not exists public.mkt_cl_ejercicios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  grupo text,
  material text,
  video text,
  descripcion text,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_habitos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  tipo text not null default 'habito', -- habito | cardio
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_workouts (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  descripcion text,
  tipo text not null default 'standard', -- standard | simple
  texto text,
  items jsonb not null default '[]', -- [{kind: ex|block|rest, ex, sets, reps, rest, load, ss, secs, title}]
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_planes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  descripcion text,
  tipo text, -- dias | comidas | texto
  objetivo jsonb, -- {kcal, p, c, f}
  dias jsonb not null default '[]',
  comidas jsonb not null default '[]',
  kcal numeric, p numeric, c numeric, f numeric,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_programas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  descripcion text,
  nivel text,
  semanas int not null default 1,
  dias jsonb not null default '[]',
  plan jsonb not null default '[]', -- semanas -> días -> tareas
  siguiente_id uuid references public.mkt_cl_programas(id) on delete set null,
  archivar_al_terminar boolean not null default false,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_recetas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  minutos int, kcal numeric, p numeric, c numeric, f numeric,
  etiquetas text,
  ingredientes text,
  pasos text,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_alimentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  kcal numeric, p numeric, c numeric, f numeric, -- por 100 g
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_agrupaciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  descripcion text,
  plan_ids uuid[] not null default '{}',
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_formularios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  tipo text,
  preguntas jsonb not null default '[]', -- [{q, type, opts, req}]
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_documentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  tipo text not null default 'documento', -- documento | video
  nombre text not null,
  descripcion text,
  url text,
  categorias text[] not null default '{}',
  visible_para text not null default 'todos', -- todos | etiquetas | clientes
  etiquetas text[] not null default '{}',
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_logros (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  categoria text,
  nombre text not null,
  descripcion text,
  condicion text,
  ejercicio text,
  meta numeric,
  duracion text,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_plantillas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  tipo text,
  texto text,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_etiquetas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  programa_id uuid references public.mkt_cl_programas(id) on delete set null,
  plan_id uuid references public.mkt_cl_planes(id) on delete set null,
  creado timestamptz not null default now(),
  unique (empresa_id, nombre)
);

-- ===== Clientas =====
create table if not exists public.mkt_cl_clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  email text,
  telefono text,
  objetivo text,
  sexo text,
  nacimiento date,
  edad int,
  altura numeric,
  etiquetas text[] not null default '{}',
  alergias text,
  clinica text,
  notas text,
  cuota numeric,
  estado text not null default 'activo', -- activo | pausado | archivado
  coach_id uuid references public.mkt_cl_equipo(id) on delete set null,
  alta date default current_date,
  archivar_el date,
  plan_nutricional_id uuid references public.mkt_cl_planes(id) on delete set null,
  suscripcion_id uuid,
  suscripcion_inicio date,
  user_id uuid, -- acceso de la clienta a su app
  creado timestamptz not null default now()
);
create index if not exists mkt_cl_clientes_emp on public.mkt_cl_clientes(empresa_id, estado);

create table if not exists public.mkt_cl_medidas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cliente_id uuid not null references public.mkt_cl_clientes(id) on delete cascade,
  fecha date not null default current_date,
  peso numeric, grasa numeric, cintura numeric,
  otras jsonb not null default '{}',
  foto text,
  creado timestamptz not null default now()
);
create index if not exists mkt_cl_medidas_cli on public.mkt_cl_medidas(cliente_id, fecha);

create table if not exists public.mkt_cl_checkins (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cliente_id uuid not null references public.mkt_cl_clientes(id) on delete cascade,
  fecha date not null default current_date,
  energia text,
  adherencia text,
  texto text,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_respuestas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cliente_id uuid not null references public.mkt_cl_clientes(id) on delete cascade,
  formulario_id uuid not null references public.mkt_cl_formularios(id) on delete cascade,
  pedido date not null default current_date,
  respuestas jsonb,
  respondido timestamptz
);

create table if not exists public.mkt_cl_tareas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cliente_id uuid not null references public.mkt_cl_clientes(id) on delete cascade,
  tipo text not null, -- workout | habito | cardio | nutri | mensaje | recordatorio | foto | metricas | formulario
  fecha date not null,
  hora text,
  titulo text not null default '',
  workout_id uuid references public.mkt_cl_workouts(id) on delete set null,
  workout_tipo text,
  items jsonb not null default '[]',
  texto text,
  habito_id text,
  plan_id uuid references public.mkt_cl_planes(id) on delete set null,
  mensaje text,
  distancia numeric,
  minutos numeric,
  programa_id uuid references public.mkt_cl_programas(id) on delete set null,
  programa_nombre text,
  hecha boolean not null default false,
  hecha_el timestamptz,
  resultado text, -- completed | partial | missed
  rpe int,
  cargas jsonb not null default '[]',
  res jsonb, -- cardio real {dist, mins}
  nota text,
  creado timestamptz not null default now()
);
create index if not exists mkt_cl_tareas_cli on public.mkt_cl_tareas(cliente_id, fecha);
create index if not exists mkt_cl_tareas_emp on public.mkt_cl_tareas(empresa_id, fecha);

create table if not exists public.mkt_cl_grupos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  descripcion text,
  miembros uuid[] not null default '{}',
  pueden_comentar boolean not null default true,
  programas jsonb not null default '[]', -- [{programa_id, inicio}]
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_grupo_posts (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  grupo_id uuid not null references public.mkt_cl_grupos(id) on delete cascade,
  tipo text not null default 'post', -- post | evento
  fecha date not null default current_date,
  hora text,
  titulo text,
  lugar text,
  texto text,
  autor_cliente_id uuid references public.mkt_cl_clientes(id) on delete set null,
  creado timestamptz not null default now()
);

-- ===== Agenda =====
create table if not exists public.mkt_cl_tipos_sesion (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  color text,
  plazas int not null default 1,
  duracion int not null default 60,
  precio numeric,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_horarios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  titulo text not null,
  modo text default 'Presencial',
  duracion int default 60,
  tipo_id uuid references public.mkt_cl_tipos_sesion(id) on delete set null,
  organizador text,
  descripcion text,
  franjas jsonb not null default '{}', -- {"0": [["09:00","13:00"]], ...} día de la semana -> tramos
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_sesiones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  tipo_id uuid references public.mkt_cl_tipos_sesion(id) on delete set null,
  participantes uuid[] not null default '{}',
  fecha date not null,
  hora text not null,
  duracion int not null default 60,
  modo text default 'Presencial',
  hecha boolean not null default false,
  nota text,
  creado timestamptz not null default now()
);
create index if not exists mkt_cl_sesiones_emp on public.mkt_cl_sesiones(empresa_id, fecha);

-- ===== Negocio (oculto de momento) =====
create table if not exists public.mkt_cl_productos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  descripcion text,
  tipo text not null default 'unico', -- unico | suscripcion
  precio numeric not null default 0,
  iva numeric default 21,
  cada int default 1,
  periodo text default 'month',
  prueba_dias int,
  alta numeric,
  sesiones int default 0,
  tipo_sesion_id uuid references public.mkt_cl_tipos_sesion(id) on delete set null,
  programa_id uuid references public.mkt_cl_programas(id) on delete set null,
  etiqueta text,
  visible boolean not null default true,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_cupones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  codigo text not null,
  tipo text not null default 'percent', -- percent | fixed
  descuento numeric not null default 0,
  duracion text default 'once', -- once | repeating | forever
  meses int,
  usos int not null default 0,
  max_usos int,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_pagos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cliente_id uuid references public.mkt_cl_clientes(id) on delete set null,
  producto_id uuid references public.mkt_cl_productos(id) on delete set null,
  concepto text not null,
  importe numeric not null default 0,
  descuento numeric,
  cupon text,
  fecha date not null default current_date,
  pagado boolean not null default false,
  metodo text,
  creado timestamptz not null default now()
);

create table if not exists public.mkt_cl_bonos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cliente_id uuid not null references public.mkt_cl_clientes(id) on delete cascade,
  producto_id uuid references public.mkt_cl_productos(id) on delete set null,
  nombre text not null,
  total int not null default 0,
  usadas int not null default 0,
  fecha date not null default current_date,
  historial jsonb not null default '[]',
  creado timestamptz not null default now()
);

-- ===== Marketing =====
create table if not exists public.mkt_cl_leads (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  email text,
  telefono text,
  origen text,
  estado text not null default 'nuevo',
  producto_id uuid references public.mkt_cl_productos(id) on delete set null,
  notas text,
  fecha date not null default current_date,
  creado timestamptz not null default now()
);

-- ===== Seguridad: el equipo de la empresa ve; quien puede editar, cambia =====
do $$
declare t text;
begin
  foreach t in array array[
    'mkt_cl_equipo','mkt_cl_ajustes','mkt_cl_ejercicios','mkt_cl_habitos','mkt_cl_workouts','mkt_cl_planes',
    'mkt_cl_programas','mkt_cl_recetas','mkt_cl_alimentos','mkt_cl_agrupaciones','mkt_cl_formularios',
    'mkt_cl_documentos','mkt_cl_logros','mkt_cl_plantillas','mkt_cl_etiquetas','mkt_cl_clientes','mkt_cl_medidas',
    'mkt_cl_checkins','mkt_cl_respuestas','mkt_cl_tareas','mkt_cl_grupos','mkt_cl_grupo_posts',
    'mkt_cl_tipos_sesion','mkt_cl_horarios','mkt_cl_sesiones','mkt_cl_productos','mkt_cl_cupones',
    'mkt_cl_pagos','mkt_cl_bonos','mkt_cl_leads']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy eq_leer on public.%I for select to authenticated using (public.mkt_es_miembro(empresa_id))', t);
    execute format('create policy eq_crear on public.%I for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true))', t);
    execute format('create policy eq_cambiar on public.%I for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true))', t);
    execute format('create policy eq_borrar on public.%I for delete to authenticated using (public.mkt_es_miembro(empresa_id, true))', t);
  end loop;
end $$;

-- Campos del módulo que no tienen columna propia (opciones poco usadas) van en extra.
do $$
declare t text;
begin
  foreach t in array array['mkt_cl_equipo','mkt_cl_ajustes','mkt_cl_ejercicios','mkt_cl_habitos','mkt_cl_workouts','mkt_cl_planes','mkt_cl_programas','mkt_cl_recetas','mkt_cl_alimentos','mkt_cl_agrupaciones','mkt_cl_formularios','mkt_cl_documentos','mkt_cl_logros','mkt_cl_plantillas','mkt_cl_etiquetas','mkt_cl_clientes','mkt_cl_medidas','mkt_cl_checkins','mkt_cl_respuestas','mkt_cl_tareas','mkt_cl_grupos','mkt_cl_grupo_posts','mkt_cl_tipos_sesion','mkt_cl_horarios','mkt_cl_sesiones','mkt_cl_productos','mkt_cl_cupones','mkt_cl_pagos','mkt_cl_bonos','mkt_cl_leads']
  loop
    execute format('alter table public.%I add column if not exists extra jsonb not null default ''{}''', t);
  end loop;
end $$;
