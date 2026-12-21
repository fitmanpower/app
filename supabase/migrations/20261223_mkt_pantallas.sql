-- Grabaciones de pantalla (nuestro propio «Loom»), con carpetas y envío a clientas por su chat:
--  · Botón «Grabar» en el lateral de todas las pantallas: graba la pantalla (o una pestaña o ventana), el micrófono, el sonido y la cámara en burbuja.
--  · El vídeo se sube por trozos mientras se graba (si se cierra la pestaña, lo grabado no se pierde) al bucket privado mkt-pantallas.
--  · Al acabar, la función mkt-pantallas transcribe el audio y la IA hace el resumen, los capítulos y las tareas. Todo se puede editar.
--  · Una grabación puede ser un SOP (la IA lo escribe paso a paso, con capturas, y queda en Sistemas)
--    o el feedback de una llamada grabada (le llega a quien hizo la llamada: aviso en el menú y email).

-- Carpetas para organizar las grabaciones (se pueden anidar).
create table if not exists public.mkt_pan_carpetas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  padre_id uuid references public.mkt_pan_carpetas(id) on delete cascade,
  nombre text not null,
  icono text,
  orden int not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.mkt_pan_carpetas enable row level security;
drop policy if exists leer on public.mkt_pan_carpetas;
create policy leer on public.mkt_pan_carpetas for select to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists crear on public.mkt_pan_carpetas;
create policy crear on public.mkt_pan_carpetas for insert to authenticated with check (empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists editar on public.mkt_pan_carpetas;
create policy editar on public.mkt_pan_carpetas for update to authenticated using (empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists borrar on public.mkt_pan_carpetas;
create policy borrar on public.mkt_pan_carpetas for delete to authenticated
  using (created_by = auth.uid() or exists (select 1 from public.mkt_miembros m where m.empresa_id = mkt_pan_carpetas.empresa_id and m.user_id = auth.uid() and m.rol = 'admin'));

create table if not exists public.mkt_pantallas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  autor_nombre text,
  autor_email text,
  titulo text not null default '',
  descripcion text,
  -- normal · sop (se convierte en un SOP de Sistemas) · feedback (sobre una llamada grabada, para quien la hizo)
  tipo text not null default 'normal' check (tipo in ('normal', 'sop', 'feedback')),
  -- grabando → procesando (transcribiendo y resumiendo) → lista · error
  estado text not null default 'grabando' check (estado in ('grabando', 'procesando', 'lista', 'error')),
  motivo text,
  -- Vídeo por trozos: {partes, mime, tam, ancho, alto}. Trozos en mkt-pantallas/<empresa>/<id>/v-00000…
  video jsonb not null default '{}'::jsonb,
  -- Audio aparte (para transcribir): {partes, mime, path?}. Trozos a-00000…, juntos en audio.webm
  audio jsonb not null default '{}'::jsonb,
  poster text,                         -- ruta de la miniatura (poster.jpg)
  duracion_s numeric,
  -- Edición sin tocar el vídeo: trozos que se saltan al verlo [{a: segundo, b: segundo}] (recortar principio y final = un trozo más)
  recortes jsonb not null default '[]'::jsonb,
  -- Transcripción [{s: segundo, t: texto}] y resumen con IA {resumen, puntos[], capitulos[{s, t}], tareas[]}
  transcripcion jsonb not null default '[]'::jsonb,
  resumen jsonb,
  resumen_modelo text,
  -- Quién la ve: 'empresa' (todo el equipo con el apartado) o 'privado' (yo, a quien va dirigida y administradores)
  compartir text not null default 'empresa' check (compartir in ('empresa', 'privado')),
  -- Enlace para verla sin entrar en la app (/v/<token>), solo si publico = true
  token uuid not null default gen_random_uuid() unique,
  publico boolean not null default false,
  -- SOP creado con ella y llamada grabada de la que es feedback
  sistema_id uuid references public.mkt_sistemas(id) on delete set null,
  carpeta_id uuid references public.mkt_sis_carpetas(id) on delete set null,   -- carpeta de Sistemas donde va el SOP
  grabacion_id uuid references public.mkt_grabaciones(id) on delete set null,
  -- A quién va dirigida (feedback): la persona del equipo que hizo la llamada
  para_equipo_id uuid references public.mkt_equipo(id) on delete set null,
  para_email text,
  para_nombre text,
  visto_at timestamptz,                -- cuándo la vio la persona a la que va dirigida
  -- Carpeta de Grabaciones de pantalla donde está
  carpeta_pan_id uuid references public.mkt_pan_carpetas(id) on delete set null,
  -- Enviada a una clienta por su chat: queda en su historial y en el de su coach
  cliente_id uuid references public.mkt_cl_clientes(id) on delete set null,
  persona_id uuid references public.mkt_personas(id) on delete set null,
  coach_id uuid,
  coach_nombre text,
  coach_email text,
  enviada jsonb not null default '[]'::jsonb,   -- [{canal: 'grupo'|'whatsapp', destino, nombre, at, por}]
  avisado_at timestamptz,              -- cuándo se le mandó el email
  vistas integer not null default 0,
  intentos integer not null default 0,
  texto tsvector generated always as (
    to_tsvector('spanish', coalesce(titulo, '') || ' ' || coalesce(descripcion, '') || ' ' || coalesce(resumen::text, '') || ' ' || coalesce(jsonb_path_query_array(transcripcion, '$[*].t')::text, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_pantallas_empresa on public.mkt_pantallas (empresa_id, created_at desc);
create index if not exists mkt_pantallas_grabacion on public.mkt_pantallas (grabacion_id) where grabacion_id is not null;
create index if not exists mkt_pantallas_para on public.mkt_pantallas (lower(para_email)) where para_email is not null;
create index if not exists mkt_pantallas_cliente on public.mkt_pantallas (cliente_id) where cliente_id is not null;
create index if not exists mkt_pantallas_carpeta on public.mkt_pantallas (carpeta_pan_id) where carpeta_pan_id is not null;
create index if not exists mkt_pantallas_texto on public.mkt_pantallas using gin (texto);
create index if not exists mkt_pantallas_pendientes on public.mkt_pantallas (estado, updated_at) where estado in ('grabando', 'procesando');

-- ¿Puede verla quien ha entrado? Del equipo si es de toda la empresa; si es privada (o es un feedback), quien la grabó, a quien va y los administradores.
create or replace function public.mkt_pan_ve(eid uuid, autor uuid, comp text, tip text, para text, coach text default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mkt_miembros m where m.empresa_id = eid and m.user_id = auth.uid())
    and (
      (comp = 'empresa' and tip <> 'feedback')
      or autor = auth.uid()
      or (para is not null and lower(para) = lower(coalesce(auth.jwt() ->> 'email', '')))
      or (coach is not null and lower(coach) = lower(coalesce(auth.jwt() ->> 'email', '')))
      or exists (select 1 from public.mkt_miembros m where m.empresa_id = eid and m.user_id = auth.uid() and m.rol = 'admin')
    );
$$;
revoke all on function public.mkt_pan_ve(uuid, uuid, text, text, text, text) from public, anon;
grant execute on function public.mkt_pan_ve(uuid, uuid, text, text, text, text) to authenticated;

alter table public.mkt_pantallas enable row level security;
drop policy if exists leer on public.mkt_pantallas;
create policy leer on public.mkt_pantallas for select to authenticated using (public.mkt_pan_ve(empresa_id, user_id, compartir, tipo, para_email, coach_email));
drop policy if exists crear on public.mkt_pantallas;
create policy crear on public.mkt_pantallas for insert to authenticated with check (empresa_id in (select public.mkt_mis_empresas()) and user_id = auth.uid());
-- La cambia quien la grabó o un administrador; quien la recibe solo puede marcarla como vista (lo hace la rpc mkt_pan_visto).
drop policy if exists editar on public.mkt_pantallas;
create policy editar on public.mkt_pantallas for update to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.mkt_miembros m where m.empresa_id = mkt_pantallas.empresa_id and m.user_id = auth.uid() and m.rol = 'admin'));
drop policy if exists borrar on public.mkt_pantallas;
create policy borrar on public.mkt_pantallas for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.mkt_miembros m where m.empresa_id = mkt_pantallas.empresa_id and m.user_id = auth.uid() and m.rol = 'admin'));

create or replace function public.mkt_pantallas_tocar() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists mkt_pantallas_tocar on public.mkt_pantallas;
create trigger mkt_pantallas_tocar before update on public.mkt_pantallas for each row execute function public.mkt_pantallas_tocar();

-- Abrirla: suma una vista y, si la abre la persona a la que va dirigida, queda como vista.
create or replace function public.mkt_pan_visto(pid uuid) returns void language plpgsql security definer set search_path = public as $$
declare p public.mkt_pantallas;
begin
  select * into p from public.mkt_pantallas where id = pid;
  if p.id is null or not public.mkt_pan_ve(p.empresa_id, p.user_id, p.compartir, p.tipo, p.para_email, p.coach_email) then return; end if;
  update public.mkt_pantallas set vistas = vistas + case when user_id = auth.uid() then 0 else 1 end,
    visto_at = case when visto_at is null and para_email is not null and lower(para_email) = lower(coalesce(auth.jwt() ->> 'email', '')) then now() else visto_at end
  where id = pid;
end $$;
revoke all on function public.mkt_pan_visto(uuid) from public, anon;
grant execute on function public.mkt_pan_visto(uuid) to authenticated;

-- Feedback sin ver dirigido a mí (aviso en el menú).
create or replace function public.mkt_pan_sin_ver(eid uuid) returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.mkt_pantallas
  where empresa_id = eid and estado = 'lista' and visto_at is null and para_email is not null
    and lower(para_email) = lower(coalesce(auth.jwt() ->> 'email', '')) and user_id <> auth.uid();
$$;
revoke all on function public.mkt_pan_sin_ver(uuid) from public, anon;
grant execute on function public.mkt_pan_sin_ver(uuid) to authenticated;

-- Buscar en el título, el resumen y lo que se dice.
create or replace function public.mkt_buscar_pantallas(eid uuid, q text, lim int default 60)
returns table (id uuid, rango real, trozo text)
language sql stable security invoker set search_path = public as $$
  with c as (select websearch_to_tsquery('spanish', q) as tq)
  select p.id, ts_rank(p.texto, c.tq) as rango,
    ts_headline('spanish', coalesce(jsonb_path_query_array(p.transcripcion, '$[*].t')::text, '') || ' ' || coalesce(p.resumen->>'resumen', ''), c.tq,
      'MaxWords=22, MinWords=10, MaxFragments=1, StartSel=«, StopSel=»') as trozo
  from public.mkt_pantallas p, c
  where p.empresa_id = eid and p.texto @@ c.tq
  order by rango desc, p.created_at desc
  limit greatest(1, least(lim, 200));
$$;
grant execute on function public.mkt_buscar_pantallas(uuid, text, int) to authenticated;

-- Comentarios con el segundo del vídeo (también la respuesta de quien recibe un feedback).
create table if not exists public.mkt_pan_comentarios (
  id uuid primary key default gen_random_uuid(),
  pantalla_id uuid not null references public.mkt_pantallas(id) on delete cascade,
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  nombre text,
  s numeric,
  texto text not null,
  created_at timestamptz not null default now()
);
create index if not exists mkt_pan_comentarios_pantalla on public.mkt_pan_comentarios (pantalla_id, created_at);
alter table public.mkt_pan_comentarios enable row level security;
drop policy if exists leer on public.mkt_pan_comentarios;
create policy leer on public.mkt_pan_comentarios for select to authenticated
  using (exists (select 1 from public.mkt_pantallas p where p.id = pantalla_id));
drop policy if exists crear on public.mkt_pan_comentarios;
create policy crear on public.mkt_pan_comentarios for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.mkt_pantallas p where p.id = pantalla_id and p.empresa_id = mkt_pan_comentarios.empresa_id));
drop policy if exists borrar on public.mkt_pan_comentarios;
create policy borrar on public.mkt_pan_comentarios for delete to authenticated using (user_id = auth.uid());

-- Almacenamiento privado: <empresa>/<grabación>/v-00000.webm, a-00000.webm, audio.webm, poster.jpg
insert into storage.buckets (id, name, public) values ('mkt-pantallas', 'mkt-pantallas', false) on conflict (id) do nothing;
drop policy if exists "mkt-pantallas subir" on storage.objects;
create policy "mkt-pantallas subir" on storage.objects for insert to authenticated with check (
  bucket_id = 'mkt-pantallas' and exists (select 1 from public.mkt_pantallas p
    where p.id::text = (storage.foldername(name))[2] and p.empresa_id::text = (storage.foldername(name))[1] and p.user_id = auth.uid()));
drop policy if exists "mkt-pantallas cambiar" on storage.objects;
create policy "mkt-pantallas cambiar" on storage.objects for update to authenticated using (
  bucket_id = 'mkt-pantallas' and exists (select 1 from public.mkt_pantallas p
    where p.id::text = (storage.foldername(name))[2] and p.empresa_id::text = (storage.foldername(name))[1] and p.user_id = auth.uid()));
-- Verla = poder ver la grabación (la política de mkt_pantallas decide).
drop policy if exists "mkt-pantallas ver" on storage.objects;
create policy "mkt-pantallas ver" on storage.objects for select to authenticated using (
  bucket_id = 'mkt-pantallas' and exists (select 1 from public.mkt_pantallas p
    where p.id::text = (storage.foldername(name))[2] and p.empresa_id::text = (storage.foldername(name))[1]));
drop policy if exists "mkt-pantallas borrar" on storage.objects;
create policy "mkt-pantallas borrar" on storage.objects for delete to authenticated using (
  bucket_id = 'mkt-pantallas' and exists (select 1 from public.mkt_pantallas p
    where p.id::text = (storage.foldername(name))[2] and p.empresa_id::text = (storage.foldername(name))[1]
      and (p.user_id = auth.uid() or exists (select 1 from public.mkt_miembros m where m.empresa_id = p.empresa_id and m.user_id = auth.uid() and m.rol = 'admin'))));

-- Todos los puestos pueden grabar su pantalla y ver las grabaciones (apartado «pantallas»).
update public.mkt_puestos set apartados = array_append(apartados, 'pantallas')
where not ('pantallas' = any(apartados)) and clave <> 'admin';

-- Cada 5 minutos se terminan las que se quedaron a medias (pestaña cerrada mientras grababa, IA sin cupo…).
select cron.schedule('mkt-pantallas-repasar', '*/5 * * * *', $$select net.http_post(
  url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-pantallas?accion=repasar',
  headers := jsonb_build_object('content-type','application/json','x-sync-key',(select valor from public.mkt_config where clave='sync_key')),
  body := '{}'::jsonb, timeout_milliseconds := 300000)$$);
