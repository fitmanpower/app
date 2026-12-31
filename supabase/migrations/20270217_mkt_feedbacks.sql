-- Feedback de llamadas punto a punto: sobre la llamada entera, cada corrección con su minuto (y, si se quiere, un vídeo corto de quien corrige).
-- No borra ni cambia nada guardado: tabla y almacén nuevos, y una columna nueva en mkt_revisiones.

create table if not exists public.mkt_feedbacks (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  grabacion_id uuid not null references public.mkt_grabaciones(id) on delete cascade,
  -- Quién lo da
  user_id uuid not null default auth.uid(),
  autor_nombre text,
  -- Para quién (la persona del equipo que hizo la llamada)
  para_equipo_id uuid references public.mkt_equipo(id) on delete set null,
  para_nombre text,
  con text,                               -- con quién fue la llamada (para la lista)
  -- borrador: solo lo ve quien lo escribe · enviado
  estado text not null default 'borrador' check (estado in ('borrador', 'enviado')),
  privado boolean not null default false, -- solo para esa persona (y administradores); si no, lo ve el equipo para aprender
  resumen text,
  -- [{id, s, e, tipo: 'mejorar'|'bien', titulo, dijo, texto, mejor, clip?: {ruta, mime, seg}, ia?}] · s y e = segundos de la llamada
  puntos jsonb not null default '[]'::jsonb check (jsonb_typeof(puntos) = 'array'),
  hechos text[] not null default '{}',    -- puntos que quien lo recibe marca como «Lo tengo»
  enviado_at timestamptz,
  visto_at timestamptz,
  avisado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mkt_feedbacks_empresa on public.mkt_feedbacks (empresa_id, created_at desc);
create index if not exists mkt_feedbacks_grabacion on public.mkt_feedbacks (grabacion_id);
create index if not exists mkt_feedbacks_para on public.mkt_feedbacks (para_equipo_id) where estado = 'enviado';

-- ¿Esta persona del equipo soy yo?
create or replace function public.mkt_equipo_soy(eq uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mkt_equipo e where e.id = eq
    and (e.user_id = auth.uid() or lower(coalesce(e.email, '')) = lower(coalesce(nullif(auth.jwt() ->> 'email', ''), '-'))));
$$;
revoke all on function public.mkt_equipo_soy(uuid) from public, anon;
grant execute on function public.mkt_equipo_soy(uuid) to authenticated;

alter table public.mkt_feedbacks enable row level security;
-- El borrador, solo quien lo escribe. Enviado: a quien va, administradores y, si no es privado, quien pueda ver esa llamada.
drop policy if exists leer on public.mkt_feedbacks;
create policy leer on public.mkt_feedbacks for select to authenticated using (
  empresa_id in (select public.mkt_mis_empresas()) and (
    user_id = auth.uid()
    or (estado = 'enviado' and (public.mkt_equipo_soy(para_equipo_id) or public.mkt_es_admin(empresa_id)
      or (not privado and exists (select 1 from public.mkt_grabaciones g where g.id = grabacion_id))))));
drop policy if exists crear on public.mkt_feedbacks;
create policy crear on public.mkt_feedbacks for insert to authenticated with check (
  user_id = auth.uid() and estado = 'borrador' and empresa_id in (select public.mkt_mis_empresas())
  and exists (select 1 from public.mkt_grabaciones g where g.id = grabacion_id and g.empresa_id = mkt_feedbacks.empresa_id));
drop policy if exists editar on public.mkt_feedbacks;
create policy editar on public.mkt_feedbacks for update to authenticated
  using (user_id = auth.uid() and empresa_id in (select public.mkt_mis_empresas()))
  with check (user_id = auth.uid() and empresa_id in (select public.mkt_mis_empresas()));
drop policy if exists borrar on public.mkt_feedbacks;
create policy borrar on public.mkt_feedbacks for delete to authenticated using (user_id = auth.uid() or public.mkt_es_admin(empresa_id));
revoke all on public.mkt_feedbacks from anon;
-- Desde la app solo se cambia el contenido; enviarlo, verlo y «Lo tengo» van por las funciones.
revoke update on public.mkt_feedbacks from authenticated;
grant update (para_equipo_id, para_nombre, privado, resumen, puntos) on public.mkt_feedbacks to authenticated;

create or replace function public.mkt_feedbacks_tocar() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists mkt_feedbacks_tocar on public.mkt_feedbacks;
create trigger mkt_feedbacks_tocar before update on public.mkt_feedbacks for each row execute function public.mkt_feedbacks_tocar();

-- Enviarlo: solo quien lo escribe. Cuenta como respuesta si el closer había pedido revisión de esa llamada.
alter table public.mkt_revisiones add column if not exists respuesta_feedback_id uuid references public.mkt_feedbacks(id) on delete set null;
create or replace function public.mkt_fb_enviar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f mkt_feedbacks;
begin
  select * into f from mkt_feedbacks where id = p_id and user_id = auth.uid();
  if f.id is null then raise exception 'Este feedback no es tuyo'; end if;
  if jsonb_array_length(f.puntos) = 0 and length(btrim(coalesce(f.resumen, ''))) = 0 then raise exception 'Añade al menos un punto'; end if;
  if f.estado = 'enviado' then return; end if;
  update mkt_feedbacks set estado = 'enviado', enviado_at = now() where id = f.id;
  update mkt_revisiones r set estado = 'respondida', respuesta_feedback_id = f.id, respondido_at = now(), visto_at = null,
    respondido_por = coalesce(f.autor_nombre, r.respondido_por), respuesta = coalesce(r.respuesta, nullif(btrim(f.resumen), ''), 'Te he dejado el feedback punto a punto.')
  where r.empresa_id = f.empresa_id and r.estado = 'pendiente'
    and (r.para_user_id = auth.uid() or mkt_es_admin(f.empresa_id))
    and (r.grabacion_id = f.grabacion_id or r.cita_id = (select cita_id from mkt_grabaciones where id = f.grabacion_id));
end $$;
revoke all on function public.mkt_fb_enviar(uuid) from public, anon;
grant execute on function public.mkt_fb_enviar(uuid) to authenticated;

-- Quien lo recibe: verlo y marcar cada corrección como «Lo tengo».
create or replace function public.mkt_fb_visto(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update mkt_feedbacks set visto_at = now() where id = p_id and estado = 'enviado' and visto_at is null and public.mkt_equipo_soy(para_equipo_id);
$$;
revoke all on function public.mkt_fb_visto(uuid) from public, anon;
grant execute on function public.mkt_fb_visto(uuid) to authenticated;

create or replace function public.mkt_fb_hecho(p_id uuid, p_punto text, p_si boolean) returns void
language sql security definer set search_path = public as $$
  update mkt_feedbacks set hechos = case when p_si then array_append(array_remove(hechos, p_punto), p_punto) else array_remove(hechos, p_punto) end
  where id = p_id and estado = 'enviado' and public.mkt_equipo_soy(para_equipo_id)
    and exists (select 1 from jsonb_array_elements(puntos) x where x ->> 'id' = p_punto);
$$;
revoke all on function public.mkt_fb_hecho(uuid, text, boolean) from public, anon;
grant execute on function public.mkt_fb_hecho(uuid, text, boolean) to authenticated;

-- Aviso del menú: feedbacks para mí sin abrir.
create or replace function public.mkt_fb_sin_ver(eid uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from mkt_feedbacks f where f.empresa_id = eid and f.estado = 'enviado' and f.visto_at is null
    and f.user_id <> auth.uid() and public.mkt_equipo_soy(f.para_equipo_id);
$$;
revoke all on function public.mkt_fb_sin_ver(uuid) from public, anon;
grant execute on function public.mkt_fb_sin_ver(uuid) to authenticated;

-- Vídeos cortos de cada punto: <empresa>/<feedback>/<punto>-<momento>.mp4. Los ve quien puede ver el feedback; los sube quien lo escribe.
insert into storage.buckets (id, name, public, file_size_limit) values ('mkt-feedback', 'mkt-feedback', false, 104857600) on conflict (id) do nothing;
drop policy if exists "mkt-feedback ver" on storage.objects;
create policy "mkt-feedback ver" on storage.objects for select to authenticated using (
  bucket_id = 'mkt-feedback' and exists (select 1 from public.mkt_feedbacks f where f.id::text = (storage.foldername(name))[2] and f.empresa_id::text = (storage.foldername(name))[1]));
drop policy if exists "mkt-feedback subir" on storage.objects;
create policy "mkt-feedback subir" on storage.objects for insert to authenticated with check (
  bucket_id = 'mkt-feedback' and exists (select 1 from public.mkt_feedbacks f where f.id::text = (storage.foldername(name))[2] and f.empresa_id::text = (storage.foldername(name))[1] and f.user_id = auth.uid()));
drop policy if exists "mkt-feedback borrar" on storage.objects;
create policy "mkt-feedback borrar" on storage.objects for delete to authenticated using (
  bucket_id = 'mkt-feedback' and exists (select 1 from public.mkt_feedbacks f where f.id::text = (storage.foldername(name))[2] and f.empresa_id::text = (storage.foldername(name))[1]
    and (f.user_id = auth.uid() or public.mkt_es_admin(f.empresa_id))));
