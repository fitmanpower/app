-- Prellamadas › «Pedir revisión»: el closer pide que le revisen una llamada ya hecha, diciendo por qué.
-- Le llega a su head closer (puesto «head_closer»: su responsable si lo es, si no cualquiera con ese puesto)
-- y, mientras no haya ninguno, al primer administrador de la empresa (Carlos).
-- Quien revisa contesta por escrito (en Prellamadas o en la grabación) o grabando un feedback en vídeo de la llamada.

create table if not exists public.mkt_revisiones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  cita_id uuid not null references public.mkt_citas(id) on delete cascade,
  grabacion_id uuid references public.mkt_grabaciones(id) on delete set null,
  -- Quién la pide (persona del equipo de la llamada y usuario)
  equipo_id uuid references public.mkt_equipo(id) on delete set null,
  pedido_por uuid default auth.uid(),
  pedido_nombre text,
  motivo text not null check (length(btrim(motivo)) > 0),
  -- A quién le llega
  para_user_id uuid,
  para_email text,
  para_nombre text,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'respondida')),
  respuesta text,
  respuesta_pantalla_id uuid references public.mkt_pantallas(id) on delete set null,
  respondido_por text,
  respondido_at timestamptz,
  visto_at timestamptz, -- cuando el closer ha visto la respuesta
  created_at timestamptz not null default now()
);
create index if not exists mkt_revisiones_cita on public.mkt_revisiones (cita_id);
create index if not exists mkt_revisiones_para on public.mkt_revisiones (empresa_id, para_user_id) where estado = 'pendiente';
create index if not exists mkt_revisiones_grab on public.mkt_revisiones (grabacion_id) where grabacion_id is not null;

alter table public.mkt_revisiones enable row level security;
-- La ven: quien la pidió, quien ve esa llamada en Prellamadas (closer, su responsable, admins) y a quien le llega.
drop policy if exists leer on public.mkt_revisiones;
create policy leer on public.mkt_revisiones for select to authenticated using (
  empresa_id in (select public.mkt_mis_empresas()) and (
    pedido_por = auth.uid() or para_user_id = auth.uid()
    or lower(coalesce(para_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or public.mkt_closer_ve(empresa_id, equipo_id)
  )
);
-- Se escribe solo con las rpc de abajo.

-- ¿A quién le llega la revisión de las llamadas de este closer? Head closer → primer administrador.
create or replace function public.mkt_revisor_de(eid uuid, equipo uuid) returns table (user_id uuid, email text, nombre text)
language sql stable security definer set search_path = public as $$
  with heads as (
    select m.user_id, u.email::text as email, coalesce(e.nombre, u.email::text) as nombre, m.created_at,
      (e.id is not null and e.id = (select responsable_id from mkt_equipo where id = equipo)) as es_suyo
    from mkt_miembros m join auth.users u on u.id = m.user_id
    left join mkt_equipo e on e.empresa_id = eid and e.user_id = m.user_id
    where m.empresa_id = eid and m.puesto = 'head_closer' and m.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
  ), admins as (
    select m.user_id, u.email::text as email, coalesce(e.nombre, u.email::text) as nombre, m.created_at
    from mkt_miembros m join auth.users u on u.id = m.user_id
    left join mkt_equipo e on e.empresa_id = eid and e.user_id = m.user_id
    where m.empresa_id = eid and m.rol = 'admin'
  )
  select user_id, email, nombre from (
    (select user_id, email, nombre, 0 as pri, es_suyo, created_at from heads)
    union all
    (select user_id, email, nombre, 1, false, created_at from admins)
  ) x order by pri, es_suyo desc, created_at limit 1;
$$;
grant execute on function public.mkt_revisor_de(uuid, uuid) to authenticated;

-- Pedir revisión: solo de una llamada hecha y que ves en Prellamadas; con motivo. Si ya hay una pendiente, se le añade el motivo.
create or replace function public.mkt_pedir_revision(p_cita uuid, p_motivo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c mkt_citas;
  r mkt_revisiones;
  rev record;
  yo text;
begin
  if length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribe por qué quieres que la revisen'; end if;
  select * into c from mkt_citas where id = p_cita;
  if c.id is null or not mkt_closer_ve(c.empresa_id, c.equipo_id) then raise exception 'No puedes pedir revisión de esta llamada'; end if;
  if c.estado not in ('realizada', 'cerrada', 'no_cerrada', 'realizada_no_cualifica') then
    raise exception 'Solo se puede pedir revisión de una llamada realizada';
  end if;
  select coalesce((select nombre from mkt_equipo where empresa_id = c.empresa_id and user_id = auth.uid() limit 1), auth.jwt() ->> 'email') into yo;

  select * into r from mkt_revisiones where cita_id = c.id and estado = 'pendiente' order by created_at desc limit 1;
  if r.id is not null then
    update mkt_revisiones set motivo = r.motivo || E'\n\n' || btrim(p_motivo) where id = r.id returning * into r;
    return to_jsonb(r);
  end if;

  select * into rev from mkt_revisor_de(c.empresa_id, c.equipo_id);
  insert into mkt_revisiones (empresa_id, cita_id, grabacion_id, equipo_id, pedido_por, pedido_nombre, motivo, para_user_id, para_email, para_nombre)
  values (c.empresa_id, c.id,
    (select g.id from mkt_grabaciones g where g.cita_id = c.id order by g.created_at desc limit 1),
    c.equipo_id, auth.uid(), yo, btrim(p_motivo), rev.user_id, rev.email, rev.nombre)
  returning * into r;
  return to_jsonb(r);
end;
$$;
grant execute on function public.mkt_pedir_revision(uuid, text) to authenticated;

-- Contestar: quien la recibe o un admin.
create or replace function public.mkt_responder_revision(p_id uuid, p_respuesta text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r mkt_revisiones;
begin
  select * into r from mkt_revisiones where id = p_id;
  if r.id is null or not (r.para_user_id = auth.uid() or lower(coalesce(r.para_email, '')) = lower(coalesce(auth.jwt() ->> 'email', '')) or mkt_es_admin(r.empresa_id)) then
    raise exception 'Esta revisión no es para ti';
  end if;
  if length(btrim(coalesce(p_respuesta, ''))) = 0 then raise exception 'Escribe la respuesta'; end if;
  update mkt_revisiones set respuesta = btrim(p_respuesta), estado = 'respondida', respondido_at = now(), visto_at = null,
    respondido_por = coalesce((select nombre from mkt_equipo where empresa_id = r.empresa_id and user_id = auth.uid() limit 1), auth.jwt() ->> 'email')
  where id = p_id returning * into r;
  return to_jsonb(r);
end;
$$;
grant execute on function public.mkt_responder_revision(uuid, text) to authenticated;

-- El closer ha visto la respuesta.
create or replace function public.mkt_revision_vista(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update mkt_revisiones set visto_at = now() where id = p_id and estado = 'respondida' and visto_at is null and pedido_por = auth.uid();
$$;
grant execute on function public.mkt_revision_vista(uuid) to authenticated;

-- Aviso del menú: revisiones que tengo que hacer + respuestas a las mías sin ver.
create or replace function public.mkt_revisiones_aviso(eid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'por_revisar', (select count(*) from mkt_revisiones where empresa_id = eid and estado = 'pendiente'
      and (para_user_id = auth.uid() or lower(coalesce(para_email, '')) = lower(coalesce(auth.jwt() ->> 'email', '')))),
    'respuestas', (select count(*) from mkt_revisiones where empresa_id = eid and estado = 'respondida' and visto_at is null and pedido_por = auth.uid())
  );
$$;
grant execute on function public.mkt_revisiones_aviso(uuid) to authenticated;

-- Un feedback en vídeo de la llamada grabada cuenta como respuesta de la revisión pendiente.
create or replace function public.mkt_revision_por_feedback() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo = 'feedback' and new.grabacion_id is not null then
    update mkt_revisiones r set estado = 'respondida', respuesta_pantalla_id = new.id, respondido_at = now(), visto_at = null,
      respondido_por = coalesce(r.respondido_por, (select nombre from mkt_equipo where empresa_id = new.empresa_id and user_id = new.user_id limit 1)),
      respuesta = coalesce(r.respuesta, 'Te he grabado un feedback en vídeo.')
    where r.estado = 'pendiente' and (r.grabacion_id = new.grabacion_id
      or r.cita_id = (select cita_id from mkt_grabaciones where id = new.grabacion_id));
  end if;
  return new;
end;
$$;
drop trigger if exists mkt_revision_por_feedback on public.mkt_pantallas;
create trigger mkt_revision_por_feedback after insert on public.mkt_pantallas for each row execute function public.mkt_revision_por_feedback();
