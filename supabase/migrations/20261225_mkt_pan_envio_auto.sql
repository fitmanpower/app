-- Grabaciones de pantalla:
-- 1) Reacciones con emoji (en mkt_pan_comentarios, sin texto).
-- 2) Al mandar el enlace de una grabación por cualquier chat (desde la app o desde el móvil: el webhook guarda también lo que se escribe en WhatsApp),
--    la grabación se asigna sola a esa conversación: grupo o persona, clienta del Planificador (si se encuentra) y su coach, y se apunta el envío.
alter table public.mkt_pan_comentarios add column if not exists emoji text;
alter table public.mkt_pantallas add column if not exists grupo_jid text;
create index if not exists mkt_pantallas_grupo on public.mkt_pantallas (empresa_id, grupo_jid) where grupo_jid is not null;
create index if not exists mkt_pantallas_persona on public.mkt_pantallas (empresa_id, persona_id) where persona_id is not null;
create index if not exists mkt_pantallas_token on public.mkt_pantallas (token);

create or replace function public.mkt_pan_enlace_enviado() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tk uuid; p public.mkt_pantallas; grupo boolean; nom text; tel9 text; cl_id uuid; cl_nombre text; cl_coach uuid; co_nombre text; co_email text; por text; envio jsonb;
begin
  if not coalesce(new.nos, false) or new.texto is null or new.canal = 'NOTA' or position('/v/' in new.texto) = 0 and position('/e/' in new.texto) = 0 then return new; end if;
  grupo := new.contacto like '%@g.us';
  for tk in select distinct (m)[1]::uuid from regexp_matches(new.texto, '/[ve]/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'gi') m loop
    select * into p from public.mkt_pantallas where token = tk and empresa_id = new.empresa_id;
    if not found then continue; end if;
    if coalesce(p.enviada, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('mid', new.mid)) then continue; end if;

    nom := null; tel9 := null;
    if grupo then select g.nombre into nom from public.mkt_wa_grupos g where g.empresa_id = new.empresa_id and g.jid = new.contacto;
    else select coalesce(pe.nombre, pe.instagram, pe.telefono), pe.tel9 into nom, tel9 from public.mkt_personas pe where pe.id = new.persona_id; end if;

    -- La clienta del Planificador: la enlazada a la persona, la de su teléfono o, en un grupo, la que lleva su nombre y apellido.
    cl_id := null; cl_nombre := null; cl_coach := null; co_nombre := null; co_email := null; por := null;
    select c.id, c.nombre, c.coach_id into cl_id, cl_nombre, cl_coach from public.mkt_cl_clientes c
    where c.empresa_id = new.empresa_id and (
      (not grupo and new.persona_id is not null and (c.id = (select pe.cliente_id from public.mkt_personas pe where pe.id = new.persona_id)
        or (tel9 is not null and right(regexp_replace(coalesce(c.telefono, ''), '\D', '', 'g'), 9) = tel9)))
      or (grupo and nom is not null and length(trim(c.nombre)) > 3 and nom ilike '%' || array_to_string((regexp_split_to_array(trim(c.nombre), '\s+'))[1:2], ' ') || '%'))
    order by c.creado desc nulls last limit 1;
    if cl_coach is not null then select e.nombre, lower(e.email) into co_nombre, co_email from public.mkt_cl_equipo e where e.id = cl_coach; end if;
    select e.nombre into por from public.mkt_equipo e where e.user_id = new.enviado_por and e.empresa_id = new.empresa_id limit 1;

    envio := jsonb_build_object('canal', case when grupo then 'grupo' when new.canal = 'IG' then 'instagram' else 'whatsapp' end, 'destino', new.contacto,
      'nombre', coalesce(nom, cl_nombre, new.contacto), 'at', coalesce(new.at, now()), 'por', coalesce(por, 'WhatsApp'), 'mid', new.mid, 'auto', true);
    update public.mkt_pantallas set
      grupo_jid = coalesce(grupo_jid, case when grupo then new.contacto end),
      persona_id = coalesce(persona_id, case when not grupo then new.persona_id end),
      cliente_id = coalesce(cliente_id, cl_id),
      coach_id = coalesce(coach_id, cl_coach),
      coach_nombre = coalesce(coach_nombre, co_nombre),
      coach_email = coalesce(coach_email, co_email),
      enviada = coalesce(enviada, '[]'::jsonb) || jsonb_build_array(envio)
    where id = p.id;
  end loop;
  return new;
exception when others then
  raise warning 'mkt_pan_enlace_enviado: %', sqlerrm; -- nunca impedir que se guarde el mensaje
  return new;
end $$;

drop trigger if exists mkt_pan_enlace_enviado on public.mkt_mensajes;
create trigger mkt_pan_enlace_enviado after insert on public.mkt_mensajes for each row execute function public.mkt_pan_enlace_enviado();
