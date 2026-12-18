-- Grabaciones de las llamadas (nuestro propio «Fivo», sin bot):
--  · Cada persona del equipo elige su videollamada (Google Meet o Zoom) en Mis conexiones → mkt_equipo.video.
--  · Al reservar, la app crea la sala con la grabación y la transcripción automáticas ya activadas.
--  · Al acabar, la función mkt-grabaciones recoge la grabación y la transcripción, la IA la resume y queda en la ficha del CRM.
--  · El vídeo sigue guardado donde lo deja Meet (Drive del closer) o Zoom (su nube); la app lo reproduce sin salir de ella.

-- Videollamada de cada persona: { proveedor: 'meet' | 'zoom' | 'ninguna', zoom: { conectado, email, error } }.
-- Vacío = como hasta ahora (Meet salvo que lo apagara en Google).
alter table public.mkt_equipo add column if not exists video jsonb not null default '{}'::jsonb;

-- Tipos de llamada (configurables): venta, follow up, onboarding, seguimiento, reunión de equipo…
-- Cada tipo lleva su análisis con IA: instrucciones, puntuación por criterios, puntos a comprobar y métricas que se rellenan solas.
create table if not exists public.mkt_llamada_tipos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  clave text not null,                 -- venta, follow_up, onboarding… (la usa la app para elegirlo solo)
  nombre text not null,
  color text not null default '#6a4ce2',
  descripcion text,                    -- cómo reconocerla (la IA la usa para clasificar las llamadas que no vienen de un calendario)
  analisis text,                       -- instrucciones para la IA al analizarla
  criterios jsonb not null default '[]'::jsonb,  -- puntuación: [{id, nombre, max, que}]
  comprobar jsonb not null default '[]'::jsonb,  -- puntos a comprobar: [{id, texto}]
  metricas jsonb not null default '[]'::jsonb,   -- métricas que se rellenan solas: [{id, nombre, tipo: numero|si_no|texto|opcion, opciones?, que}]
  orden int not null default 0,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, clave)
);
alter table public.mkt_llamada_tipos enable row level security;
drop policy if exists leer on public.mkt_llamada_tipos;
create policy leer on public.mkt_llamada_tipos for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists crear on public.mkt_llamada_tipos;
create policy crear on public.mkt_llamada_tipos for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
drop policy if exists editar on public.mkt_llamada_tipos;
create policy editar on public.mkt_llamada_tipos for update to authenticated using (public.mkt_es_miembro(empresa_id, true));
drop policy if exists borrar on public.mkt_llamada_tipos;
create policy borrar on public.mkt_llamada_tipos for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));

-- Tipos de partida (se pueden cambiar todos desde la app).
insert into public.mkt_llamada_tipos (empresa_id, clave, nombre, color, descripcion, analisis, criterios, comprobar, metricas, orden)
select e.id, t.clave, t.nombre, t.color, t.descripcion, t.analisis, t.criterios::jsonb, t.comprobar::jsonb, t.metricas::jsonb, t.orden
from public.mkt_empresas e cross join (values
  ('venta', 'Venta', '#f47230', 'Primera llamada con un lead que ha reservado: se presenta el programa y se intenta cerrar.',
   'Analiza la llamada de venta del closer: cómo conecta, si descubre el dolor y el objetivo, cómo presenta el programa, cómo trata las objeciones y si pide el cierre.',
   '[{"id":"conexion","nombre":"Conexión y confianza","max":10,"que":"Rompe el hielo, escucha, la persona se abre"},{"id":"descubrimiento","nombre":"Descubrimiento del dolor","max":20,"que":"Pregunta por la situación, el objetivo, qué ha probado y por qué ahora"},{"id":"presentacion","nombre":"Presentación del programa","max":20,"que":"Conecta el programa con lo que la persona ha contado"},{"id":"objeciones","nombre":"Manejo de objeciones","max":25,"que":"Detecta la objeción real y la resuelve sin presionar"},{"id":"cierre","nombre":"Cierre","max":25,"que":"Pide la decisión, explica precio y forma de pago, deja siguiente paso claro"}]',
   '[{"id":"objetivo","texto":"Pregunta el objetivo concreto (kilos, fecha, motivo)"},{"id":"intentos","texto":"Pregunta qué ha probado antes y por qué no funcionó"},{"id":"precio","texto":"Dice el precio con claridad"},{"id":"pide_cierre","texto":"Pide la decisión al final"},{"id":"siguiente","texto":"Deja fecha para el siguiente paso si no cierra"}]',
   '[{"id":"cerro","nombre":"¿Cerró?","tipo":"si_no","que":"La persona dice que sí y paga o deja señal"},{"id":"importe","nombre":"Importe ofrecido (€)","tipo":"numero","que":"Precio final que se ofreció"},{"id":"objecion","nombre":"Objeción principal","tipo":"opcion","opciones":["Dinero","Tiempo","Pareja / familia","Pensarlo","Desconfianza","Ninguna"],"que":"La objeción que más pesó"},{"id":"interes","nombre":"Interés (1-10)","tipo":"numero","que":"Cuánto interés mostró la persona"}]', 1),
  ('follow_up', 'Follow up', '#257de0', 'Segunda llamada o seguimiento con alguien que no cerró en la primera.',
   'Analiza el follow up: si retoma lo que quedó pendiente, resuelve la objeción que quedó abierta y pide de nuevo la decisión.',
   '[{"id":"retoma","nombre":"Retoma lo pendiente","max":30,"que":"Recuerda lo hablado y la objeción que quedó"},{"id":"objecion","nombre":"Resuelve la objeción","max":40,"que":"La trata a fondo"},{"id":"cierre","nombre":"Pide la decisión","max":30,"que":"Cierra o deja un siguiente paso con fecha"}]',
   '[{"id":"recuerda","texto":"Recuerda el objetivo que dijo en la primera llamada"},{"id":"pide_cierre","texto":"Pide la decisión"}]',
   '[{"id":"cerro","nombre":"¿Cerró?","tipo":"si_no","que":"La persona dice que sí y paga"},{"id":"objecion","nombre":"Objeción que sigue","tipo":"texto","que":"Lo que aún le frena"}]', 2),
  ('onboarding', 'Onboarding', '#1d8a4b', 'Primera llamada con una clienta nueva: bienvenida, explicar la app, objetivos y primeros pasos.',
   'Analiza el onboarding del coach: si da la bienvenida, explica cómo funciona el programa y la app, fija objetivos y deja claros los primeros pasos.',
   '[{"id":"bienvenida","nombre":"Bienvenida","max":20,"que":"La clienta se siente acompañada"},{"id":"explica","nombre":"Explica el programa y la app","max":30,"que":"Cómo funciona, a quién escribir, cuándo hay revisiones"},{"id":"objetivos","nombre":"Objetivos","max":25,"que":"Fija objetivos concretos y realistas"},{"id":"pasos","nombre":"Primeros pasos","max":25,"que":"Deja claro qué hacer esta semana"}]',
   '[{"id":"app","texto":"Explica cómo usar la app"},{"id":"medidas","texto":"Pide peso, medidas y fotos iniciales"},{"id":"revision","texto":"Dice cuándo es la siguiente revisión"}]',
   '[{"id":"peso","nombre":"Peso inicial (kg)","tipo":"numero","que":"Si lo dice en la llamada"},{"id":"objetivo","nombre":"Objetivo","tipo":"texto","que":"Objetivo que acuerdan"},{"id":"animo","nombre":"Ánimo (1-10)","tipo":"numero","que":"Cómo se la ve de motivada"}]', 3),
  ('seguimiento', 'Seguimiento de cliente', '#0e9fb5', 'Llamada de revisión con una clienta que ya está en el programa.',
   'Analiza la revisión del coach: cómo va la clienta, adherencia, dificultades y ajustes acordados.',
   '[{"id":"escucha","nombre":"Escucha cómo va","max":30,"que":"Pregunta por peso, energía, adherencia y emociones"},{"id":"ajustes","nombre":"Ajustes concretos","max":40,"que":"Propone cambios claros al plan"},{"id":"motivacion","nombre":"Motivación","max":30,"que":"La clienta sale con energía y un objetivo para la semana"}]',
   '[{"id":"adherencia","texto":"Pregunta cómo ha cumplido el plan"},{"id":"objetivo_semana","texto":"Deja un objetivo para la semana"}]',
   '[{"id":"peso","nombre":"Peso (kg)","tipo":"numero","que":"Si lo dice"},{"id":"adherencia","nombre":"Adherencia (1-10)","tipo":"numero","que":"Cuánto ha cumplido el plan"},{"id":"riesgo","nombre":"Riesgo de abandono","tipo":"opcion","opciones":["Bajo","Medio","Alto"],"que":"Señales de que quiere dejarlo"}]', 4),
  ('equipo', 'Reunión de equipo', '#8a8a8a', 'Reunión interna solo con gente del equipo (sin leads ni clientes).',
   'Resume la reunión del equipo: decisiones, tareas con responsable y fecha, y temas abiertos.',
   '[]', '[]', '[]', 5)
) as t(clave, nombre, color, descripcion, analisis, criterios, comprobar, metricas, orden)
on conflict (empresa_id, clave) do nothing;

-- Equipos internos (Ventas, Coaches, Dirección…): cada reunión de equipo dice de qué equipo es,
-- y solo la ven ese equipo, quienes estuvieron en ella y los administradores.
create table if not exists public.mkt_grupos_equipo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  nombre text not null,
  color text not null default '#8a8a8a',
  miembros uuid[] not null default '{}',   -- ids de mkt_equipo
  orden int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.mkt_grupos_equipo enable row level security;
drop policy if exists leer on public.mkt_grupos_equipo;
create policy leer on public.mkt_grupos_equipo for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists crear on public.mkt_grupos_equipo;
create policy crear on public.mkt_grupos_equipo for insert to authenticated with check (public.mkt_es_miembro(empresa_id, true));
drop policy if exists editar on public.mkt_grupos_equipo;
create policy editar on public.mkt_grupos_equipo for update to authenticated using (public.mkt_es_miembro(empresa_id, true));
drop policy if exists borrar on public.mkt_grupos_equipo;
create policy borrar on public.mkt_grupos_equipo for delete to authenticated using (public.mkt_es_miembro(empresa_id, true));
insert into public.mkt_grupos_equipo (empresa_id, nombre, color, orden)
select e.id, g.nombre, g.color, g.orden from public.mkt_empresas e
cross join (values ('Ventas', '#f47230', 1), ('Coaches', '#1d8a4b', 2), ('Dirección', '#6a4ce2', 3)) as g(nombre, color, orden)
where not exists (select 1 from public.mkt_grupos_equipo x where x.empresa_id = e.id);

-- Qué tipo tienen las llamadas de cada calendario (vacío = Venta).
alter table public.mkt_agendas add column if not exists tipo_llamada text;

create table if not exists public.mkt_grabaciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cita_id uuid references public.mkt_citas(id) on delete set null,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  equipo_id uuid references public.mkt_equipo(id) on delete set null,
  proveedor text not null check (proveedor in ('meet', 'zoom')),
  -- Meet: space (spaces/xxx) y código (abc-defg-hij). Zoom: id numérico de la reunión.
  reunion text,
  codigo text,
  url text,
  -- programada → esperando (ya acabó, Google/Zoom aún la preparan) → lista · sin_grabacion · error
  estado text not null default 'programada' check (estado in ('programada', 'esperando', 'lista', 'sin_grabacion', 'error')),
  -- ¿Se pudo dejar activada la grabación automática al crear la sala? {ok, motivo}
  activacion jsonb not null default '{}'::jsonb,
  motivo text,
  titulo text,
  -- Etiquetas: tipo de llamada, closer/coach (y el resto del equipo que estuvo), lead o cliente, semana del programa, reunión interna.
  tipo_id uuid references public.mkt_llamada_tipos(id) on delete set null,
  equipo_ids uuid[] not null default '{}',
  cliente_id uuid references public.mkt_cl_clientes(id) on delete set null,
  semana int,
  es_equipo boolean not null default false,
  grupo_id uuid references public.mkt_grupos_equipo(id) on delete set null,   -- de qué equipo es la reunión interna
  -- Invitados del calendario (para reconocer al lead o a la clienta): [{email, nombre}]
  invitados jsonb not null default '[]'::jsonb,
  inicio timestamptz,
  fin timestamptz,
  duracion_s integer,
  -- Vídeo: {tipo: 'drive', id, mime} o {tipo: 'zoom', descarga, mime, tam}
  video jsonb,
  -- Participantes: [{nombre, email?}]
  participantes jsonb not null default '[]'::jsonb,
  -- Transcripción por quién habla: [{s: segundo desde el inicio del vídeo, q: quién, t: texto}]
  transcripcion jsonb not null default '[]'::jsonb,
  -- Resumen con IA: {resumen, puntos[], objeciones[], siguientes[], resultado, nota, temperatura}
  resumen jsonb,
  resumen_modelo text,
  -- Análisis según su tipo: {tipo_id, total, max, criterios[{id,nombre,puntos,max,porque}], comprobar[{id,texto,ok,s,evidencia}], metricas{id: valor}}
  analisis jsonb,
  texto tsvector generated always as (
    to_tsvector('spanish', coalesce(titulo, '') || ' ' || coalesce(resumen::text, '') || ' ' || coalesce(jsonb_path_query_array(transcripcion, '$[*].t')::text, ''))
  ) stored,
  intentos integer not null default 0,
  revisada_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists mkt_grabaciones_cita on public.mkt_grabaciones (cita_id) where cita_id is not null;
create index if not exists mkt_grabaciones_empresa on public.mkt_grabaciones (empresa_id, inicio desc);
create index if not exists mkt_grabaciones_persona on public.mkt_grabaciones (persona_id);
create index if not exists mkt_grabaciones_cliente on public.mkt_grabaciones (cliente_id);
-- Sin «where»: así sirve para upsert (on conflict); las filas sin código no chocan entre sí (null ≠ null).
create unique index if not exists mkt_grabaciones_reunion on public.mkt_grabaciones (empresa_id, proveedor, codigo);
create index if not exists mkt_grabaciones_pendientes on public.mkt_grabaciones (estado, fin) where estado in ('programada', 'esperando');
create index if not exists mkt_grabaciones_texto on public.mkt_grabaciones using gin (texto);

alter table public.mkt_grabaciones enable row level security;
-- ¿Puede ver esta reunión interna quien ha entrado? Admin, quien estuvo en ella o quien es de su equipo.
create or replace function public.mkt_ve_reunion(eid uuid, grupo uuid, eq_ids uuid[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mkt_miembros m where m.empresa_id = eid and m.user_id = auth.uid() and m.rol = 'admin')
      or exists (select 1 from public.mkt_equipo e where e.empresa_id = eid and e.user_id = auth.uid()
                 and (e.id = any(eq_ids) or e.id = any(coalesce((select g.miembros from public.mkt_grupos_equipo g where g.id = grupo), '{}'))));
$$;
revoke all on function public.mkt_ve_reunion(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.mkt_ve_reunion(uuid, uuid, uuid[]) to authenticated;

drop policy if exists leer on public.mkt_grabaciones;
create policy leer on public.mkt_grabaciones for select to authenticated
  using (empresa_id in (select public.mkt_mis_empresas()) and (not es_equipo or public.mkt_ve_reunion(empresa_id, grupo_id, equipo_ids)));
drop policy if exists editar on public.mkt_grabaciones;
create policy editar on public.mkt_grabaciones for update to authenticated using (public.mkt_es_miembro(empresa_id, true));

-- La persona del CRM se copia de la llamada (también si se enlaza después).
create or replace function public.mkt_grabaciones_persona() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cita_id is not null and new.persona_id is null then
    select persona_id into new.persona_id from public.mkt_citas where id = new.cita_id;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists mkt_grabaciones_persona on public.mkt_grabaciones;
create trigger mkt_grabaciones_persona before insert or update on public.mkt_grabaciones for each row execute function public.mkt_grabaciones_persona();

create or replace function public.mkt_citas_grabacion_persona() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.mkt_grabaciones set persona_id = new.persona_id where cita_id = new.id and persona_id is distinct from new.persona_id;
  return new;
end $$;
drop trigger if exists zz_mkt_citas_grabacion_persona on public.mkt_citas;
create trigger zz_mkt_citas_grabacion_persona after update of persona_id on public.mkt_citas for each row execute function public.mkt_citas_grabacion_persona();

-- Buscar en todas las llamadas (resumen y lo que se dijo), con el trozo donde aparece.
create or replace function public.mkt_buscar_grabaciones(eid uuid, q text, lim int default 50)
returns table (id uuid, rango real, trozo text)
language sql stable security invoker set search_path = public as $$
  with c as (select websearch_to_tsquery('spanish', q) as tq)
  select g.id, ts_rank(g.texto, c.tq) as rango,
    ts_headline('spanish', coalesce(jsonb_path_query_array(g.transcripcion, '$[*].t')::text, '') || ' ' || coalesce(g.resumen->>'resumen', ''), c.tq,
      'MaxWords=22, MinWords=10, MaxFragments=1, StartSel=«, StopSel=»') as trozo
  from public.mkt_grabaciones g, c
  where g.empresa_id = eid and g.texto @@ c.tq
  order by rango desc, g.inicio desc
  limit greatest(1, least(lim, 200));
$$;
grant execute on function public.mkt_buscar_grabaciones(uuid, text, int) to authenticated;

-- Cada 10 minutos se recogen las grabaciones de las llamadas que ya han acabado.
select cron.schedule('mkt-grabaciones-recoger', '*/10 * * * *', $$select net.http_post(
  url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-grabaciones?accion=recoger',
  headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
  body := '{}'::jsonb, timeout_milliseconds := 300000)$$);
