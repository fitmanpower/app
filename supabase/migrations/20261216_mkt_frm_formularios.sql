-- Constructor de formularios propio (tipo Typeform): contratación (selección de setter), clientes y lead magnets tipo test.
-- Independiente de los formularios de cualificación de las agendas (mkt_formularios), que no se tocan.
--
-- La página pública /f/<slug> NO lee estas tablas directamente: todo pasa por la función mkt-formularios (service role),
-- que solo enseña formularios activos y publicados, sin reglas de puntuación, y calcula la nota en el servidor.

create table if not exists public.mkt_frm_formularios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  tipo text not null default 'otro' check (tipo in ('contratacion', 'clientes', 'lead_magnet', 'otro')),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 80),
  activo boolean not null default false,          -- el enlace público funciona solo si está activo y publicado
  borrador jsonb not null default '{}'::jsonb,     -- lo que se edita en el panel
  publicado jsonb,                                 -- lo que ve la gente (copia del borrador al pulsar «Publicar»)
  publicado_at timestamptz,
  publicado_por uuid,
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_frm_formularios_empresa on public.mkt_frm_formularios (empresa_id, created_at desc);

create table if not exists public.mkt_frm_respuestas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  formulario_id uuid not null references public.mkt_frm_formularios(id) on delete cascade,
  token text not null unique,                      -- secreto de la persona que responde (para seguir donde lo dejó)
  version timestamptz,                             -- publicado_at del formulario cuando empezó
  fase text not null default 'en_curso' check (fase in ('en_curso', 'completa')),
  respuestas jsonb not null default '{}'::jsonb,   -- {id_pregunta: valor}
  ocultos jsonb not null default '{}'::jsonb,      -- campos ocultos del enlace (origen, campaña, palabra clave…)
  params jsonb not null default '{}'::jsonb,       -- todos los parámetros del enlace
  nombre text, email text, telefono text,
  puntos_auto numeric not null default 0,          -- lo que suman/restan las respuestas (lo calcula el servidor)
  puntos_manual jsonb not null default '{}'::jsonb,-- {id_pregunta: puntos} puestos en la revisión (vídeo, test con IA…)
  puntos_total numeric not null default 0,         -- auto + manual (trigger)
  eliminado_auto boolean not null default false,
  desglose jsonb not null default '[]'::jsonb,     -- [{p, titulo, detalle, efecto, puntos, dim}]
  dims jsonb not null default '{}'::jsonb,         -- puntos por perfil (tests tipo lead magnet)
  final_id text,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'preseleccionado', 'eliminado')),
  nota text not null default '',
  user_agent text,
  created_at timestamptz not null default now(),
  completada_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists mkt_frm_respuestas_form on public.mkt_frm_respuestas (formulario_id, fase, puntos_total desc);

create table if not exists public.mkt_frm_archivos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  respuesta_id uuid not null references public.mkt_frm_respuestas(id) on delete cascade,
  pregunta_id text not null,
  tipo text not null check (tipo in ('video', 'audio', 'archivo')),
  ruta text not null unique,                       -- en el bucket privado mkt-formularios: <empresa>/<formulario>/<respuesta>/<archivo>
  nombre text, mime text, bytes bigint, segundos numeric,
  grabado boolean not null default false,          -- true = grabado en el formulario; false = archivo subido
  created_at timestamptz not null default now()
);
create index if not exists mkt_frm_archivos_resp on public.mkt_frm_archivos (respuesta_id);

-- Test con IA (roleplay): cada intento con su conversación completa.
create table if not exists public.mkt_frm_intentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  respuesta_id uuid not null references public.mkt_frm_respuestas(id) on delete cascade,
  pregunta_id text not null,
  n int not null,                                  -- 1, 2…
  mensajes jsonb not null default '[]'::jsonb,     -- [{rol: 'lead'|'setter', t, at}]
  terminado boolean not null default false,
  motivo_fin text,                                 -- 'persona' | 'lead' | 'limite'
  modelo text,
  created_at timestamptz not null default now(),
  terminado_at timestamptz,
  unique (respuesta_id, pregunta_id, n)
);

-- Total = puntos automáticos + puntos de la revisión.
create or replace function public.mkt_frm_total() returns trigger language plpgsql as $$
begin
  new.puntos_total := coalesce(new.puntos_auto, 0) + coalesce((
    select sum((v)::numeric) from jsonb_each_text(coalesce(new.puntos_manual, '{}'::jsonb)) as t(k, v) where v ~ '^-?[0-9]+(\.[0-9]+)?$'
  ), 0);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists mkt_frm_total on public.mkt_frm_respuestas;
create trigger mkt_frm_total before insert or update on public.mkt_frm_respuestas for each row execute function public.mkt_frm_total();

create or replace function public.mkt_frm_tocado() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists mkt_frm_tocado on public.mkt_frm_formularios;
create trigger mkt_frm_tocado before update on public.mkt_frm_formularios for each row execute function public.mkt_frm_tocado();

-- Seguridad: cada empresa ve lo suyo; editan admin y editores. La gente de fuera solo entra por la función.
alter table public.mkt_frm_formularios enable row level security;
alter table public.mkt_frm_respuestas enable row level security;
alter table public.mkt_frm_archivos enable row level security;
alter table public.mkt_frm_intentos enable row level security;

create policy leer on public.mkt_frm_formularios for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy crear on public.mkt_frm_formularios for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
create policy editar on public.mkt_frm_formularios for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_frm_formularios for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

create policy leer on public.mkt_frm_respuestas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy editar on public.mkt_frm_respuestas for update to authenticated using (public.mkt_es_miembro(empresa_id, true)) with check (public.mkt_es_miembro(empresa_id, true));
create policy borrar on public.mkt_frm_respuestas for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

create policy leer on public.mkt_frm_archivos for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
create policy leer on public.mkt_frm_intentos for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));

-- Desde el panel solo se cambian estado, nota y puntos de la revisión (lo demás lo escribe la función).
revoke update on public.mkt_frm_respuestas from authenticated;
grant update (estado, nota, puntos_manual) on public.mkt_frm_respuestas to authenticated;

-- Vídeos, audios y archivos: bucket privado. La persona que responde sube con una URL firmada que da la función;
-- el equipo los ve con URL firmada temporal (lectura solo de las carpetas de su empresa).
insert into storage.buckets (id, name, public, file_size_limit)
values ('mkt-formularios', 'mkt-formularios', false, 52428800) -- 50 MB por archivo (límite global del proyecto)
on conflict (id) do nothing;

drop policy if exists "mkt-formularios leer" on storage.objects;
create policy "mkt-formularios leer" on storage.objects for select to authenticated
  using (bucket_id = 'mkt-formularios' and (storage.foldername(name))[1] in (select public.mkt_mis_empresas()::text));
