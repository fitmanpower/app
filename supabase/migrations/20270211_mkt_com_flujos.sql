-- Comunidades: mensajes automáticos al entrar en un grupo, con respuesta y repesca (por la API oficial de WhatsApp).
-- La automatización es una regla más de la campaña (auto.reglas, así se copia al duplicarla):
--   {id, cuando: 'entra', accion: 'flujo', activa, numero, espera_min, tope_dia, horario, sin_nombre,
--    bienvenida: Mensaje, respuesta: [Mensaje + espera_min], repesca: [Mensaje + horas]}
-- Cada persona que entra tiene una fila en mkt_com_flujo_personas:
--   bienvenida → repesca (esperando; manda la repesca que toque) → si contesta, respuesta → terminado.
-- Quién toca y si ha contestado se decide aquí; mkt-comunidades (?accion=flujos) solo envía, por mkt-wa-oficial y con clave fija.
-- Solo añade: no cambia filas, campañas, grupos ni las funciones que ya hay.

create table if not exists public.mkt_com_flujo_personas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  campana_id uuid not null references public.mkt_com_campanas(id) on delete cascade,
  regla_id text not null,
  grupo_id uuid references public.mkt_com_grupos(id) on delete set null,
  persona_id uuid,
  tel text not null,
  numero text not null,                             -- número oficial por el que se le escribe
  prueba boolean not null default false,            -- lanzado con «Probar»: esperas cortas y no cuenta
  fase text not null default 'bienvenida' check (fase in ('bienvenida', 'repesca', 'respuesta')),
  paso integer not null default 0,                  -- mensaje de esa fase que toca
  estado text not null default 'activo' check (estado in ('activo', 'enviando', 'terminado', 'parado', 'fallido')),
  proximo_at timestamptz default now(),             -- vacío = no hay nada más que mandar; solo se espera su respuesta
  tomado_at timestamptz,
  intentos integer not null default 0,
  enviados integer not null default 0,
  primer_envio_at timestamptz,
  ultimo_envio_at timestamptz,
  ultima_clave text,
  respondio_at timestamptz,
  baja boolean not null default false,              -- pidió no recibir mensajes: no entra en más automatizaciones de estas
  motivo text,
  at timestamptz not null default now(),
  unique (campana_id, regla_id, tel, prueba)
);
create index if not exists mkt_com_flujo_personas_toca on public.mkt_com_flujo_personas (proximo_at) where estado in ('activo', 'enviando');
create index if not exists mkt_com_flujo_personas_tel on public.mkt_com_flujo_personas (empresa_id, tel);
alter table public.mkt_com_flujo_personas enable row level security;
create policy mkt_com_flujo_personas_leer on public.mkt_com_flujo_personas for select to authenticated using (mkt_es_miembro(empresa_id));

-- La regla de una campaña (sin filas = ya no existe).
create or replace function public.mkt_com_flujo_regla(cid uuid, rid text) returns jsonb
language sql stable security definer set search_path = public as $$
  select r from mkt_com_campanas c, jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) r
   where c.id = cid and r->>'id' = rid and r->>'accion' = 'flujo' limit 1;
$$;
revoke all on function public.mkt_com_flujo_regla(uuid, text) from public, anon, authenticated;

-- ─────────────────────────────── alguien entra en un grupo
create or replace function public.mkt_com_flujo_entra() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; hoy int; tope int;
begin
  if new.tel !~ '^\d{8,15}$' then return new; end if;   -- WhatsApp no enseña su teléfono: no se le puede escribir
  for r in select x from mkt_com_campanas c, jsonb_array_elements(case when jsonb_typeof(c.auto->'reglas') = 'array' then c.auto->'reglas' else '[]' end) x
            where c.id = new.campana_id and c.estado <> 'archivada' and x->>'cuando' = 'entra' and x->>'accion' = 'flujo'
              and coalesce((x->>'activa')::boolean, true) and coalesce(x->>'numero', '') <> '' loop
    continue when exists (select 1 from mkt_com_flujo_personas p where p.empresa_id = new.empresa_id and p.tel = new.tel and p.baja);
    tope := greatest(1, coalesce(nullif(r->>'tope_dia', '')::int, 500));
    select count(*) into hoy from mkt_com_flujo_personas p where p.campana_id = new.campana_id and p.regla_id = r->>'id' and not p.prueba
       and p.at > now() - interval '24 hours' and p.motivo is distinct from 'Tope diario';
    insert into mkt_com_flujo_personas (empresa_id, campana_id, regla_id, grupo_id, persona_id, tel, numero, estado, motivo, proximo_at)
    values (new.empresa_id, new.campana_id, r->>'id', new.grupo_id, new.persona_id, new.tel, r->>'numero',
            case when hoy >= tope then 'parado' else 'activo' end, case when hoy >= tope then 'Tope diario' end,
            now() + make_interval(mins => least(1440, greatest(0, coalesce(nullif(r->>'espera_min', '')::int, 1)))))
    on conflict (campana_id, regla_id, tel, prueba) do nothing;
    if found and hoy >= tope and not exists (select 1 from mkt_com_flujo_personas p where p.campana_id = new.campana_id and p.regla_id = r->>'id'
         and p.motivo = 'Tope diario' and p.tel <> new.tel and p.at > now() - interval '24 hours') then
      perform mkt_com_log_add(new.empresa_id, 'aviso', 'flujo', format('Mensajes al entrar: se ha llegado al tope de %s personas en 24 h. A las siguientes no se les escribe solo.', tope),
        jsonb_build_object('campana', new.campana_id, 'regla', r->>'id'));
    end if;
  end loop;
  return new;
exception when others then   -- la entrada en el grupo se apunta siempre, pase lo que pase aquí
  raise warning 'mkt_com_flujo_entra: %', sqlerrm;
  return new;
end $$;
revoke all on function public.mkt_com_flujo_entra() from public, anon, authenticated;
drop trigger if exists mkt_com_flujo_entra on public.mkt_com_eventos;
create trigger mkt_com_flujo_entra after insert on public.mkt_com_eventos for each row when (new.tipo = 'alta') execute function public.mkt_com_flujo_entra();

-- ─────────────────────────────── qué ha pasado desde la última vez: contestó, le escribe el equipo, salió del grupo, falló…
create or replace function public.mkt_com_flujos_mirar() returns void
language plpgsql security definer set search_path = public as $$
begin
  -- Un envío cortado a medias vuelve a la fila: su clave es la misma, así que mkt-wa-oficial no lo manda dos veces.
  update mkt_com_flujo_personas set estado = 'activo', proximo_at = now() where estado = 'enviando' and tomado_at < now() - interval '10 minutes';

  -- El equipo ya le ha escrito a mano desde ese número: la automatización se quita de en medio.
  update mkt_com_flujo_personas p set estado = 'parado', motivo = 'Ya le escribe el equipo'
   where p.estado = 'activo' and exists (select 1 from mkt_mensajes m where m.empresa_id = p.empresa_id and m.canal = 'WA' and m.contacto = p.tel
           and m.numero = p.numero and m.nos and m.origen is distinct from 'bot' and m.at > p.at);

  -- WhatsApp ha avisado después de que el último mensaje no llegó.
  update mkt_com_flujo_personas p set estado = 'fallido', motivo = coalesce(e.error, 'WhatsApp no lo ha entregado')
    from mkt_wa_envios e where p.estado = 'activo' and p.ultima_clave is not null and p.respondio_at is null
     and e.empresa_id = p.empresa_id and e.clave = p.ultima_clave and e.estado = 'fallido';

  -- Ha contestado (o ha pedido que no se le escriba).
  with x as (
    select p.id, m.at, m.texto from mkt_com_flujo_personas p
     cross join lateral (select m.at, m.texto from mkt_mensajes m where m.empresa_id = p.empresa_id and m.canal = 'WA' and m.contacto = p.tel
        and m.numero = p.numero and not m.nos and m.at >= date_trunc('second', p.primer_envio_at) order by m.at limit 1) m
     where p.estado = 'activo' and p.respondio_at is null and p.primer_envio_at is not null
  ), z as (select x.*, x.texto ~* '^\s*(baja|darme de baja|stop|stop promotions|detener( las)? promociones|no me escrib(a|as|áis|ais) m[aá]s)[\s.!]*$' as fuera from x)
  update mkt_com_flujo_personas p set respondio_at = z.at, fase = 'respuesta', paso = 0, intentos = 0, baja = z.fuera,
         estado = case when z.fuera then 'parado' when jsonb_array_length(v.res) = 0 then 'terminado' else 'activo' end,
         motivo = case when z.fuera then 'Pidió no recibir mensajes' end,
         proximo_at = now() + case when p.prueba then interval '0' else make_interval(mins => least(1440, greatest(0, coalesce(nullif(v.res->0->>'espera_min', '')::int, 0)))) end
    from z, lateral (select case when jsonb_typeof(r->'respuesta') = 'array' then r->'respuesta' else '[]'::jsonb end as res
                       from (select mkt_com_flujo_regla(q.campana_id, q.regla_id) as r from mkt_com_flujo_personas q where q.id = z.id) y) v
   where p.id = z.id;

  -- Salió del grupo sin contestar: no se le repesca.
  update mkt_com_flujo_personas p set estado = 'parado', motivo = 'Salió del grupo'
   where p.estado = 'activo' and p.respondio_at is null and not p.prueba
     and exists (select 1 from mkt_com_miembros m where m.grupo_id = p.grupo_id and m.tel = p.tel and m.baja_at is not null);

  -- Se acabó esperar: 7 días sin respuesta tras el último mensaje, o un mensaje que lleva más de 24 h sin poder salir (automatización apagada).
  update mkt_com_flujo_personas set estado = 'terminado', motivo = 'Sin respuesta'
   where estado = 'activo' and proximo_at is null and ultimo_envio_at < now() - interval '7 days';
  update mkt_com_flujo_personas set estado = 'parado', motivo = 'Caducado: no pudo salir en 24 h'
   where estado = 'activo' and proximo_at < now() - interval '24 hours';
end $$;
revoke all on function public.mkt_com_flujos_mirar() from public, anon, authenticated;

-- Las que tocan ahora, con la automatización encendida (en las pruebas da igual).
create or replace function public.mkt_com_flujos_tocan() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from mkt_com_flujo_personas p join mkt_com_campanas c on c.id = p.campana_id
    cross join lateral (select mkt_com_flujo_regla(p.campana_id, p.regla_id) as r) x
   where p.estado = 'activo' and p.proximo_at <= now() and c.estado <> 'archivada' and x.r is not null
     and (p.prueba or coalesce((x.r->>'activa')::boolean, true))
   order by (p.fase = 'respuesta') desc, p.proximo_at;
$$;
revoke all on function public.mkt_com_flujos_tocan() from public, anon, authenticated;

-- Da una persona cada vez y la bloquea. Justo antes mira si ha contestado, para no repescar a quien acaba de escribir.
create or replace function public.mkt_com_flujo_tomar() returns jsonb
language plpgsql security definer set search_path = public as $$
declare p mkt_com_flujo_personas;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_com_flujo_tomar'));
  perform mkt_com_flujos_mirar();
  update mkt_com_flujo_personas set estado = 'enviando', tomado_at = now(), intentos = intentos + 1
   where id = (select t from mkt_com_flujos_tocan() t limit 1) returning * into p;
  if p.id is null then return null; end if;
  return jsonb_build_object('p', to_jsonb(p), 'regla', mkt_com_flujo_regla(p.campana_id, p.regla_id),
    'campana', (select jsonb_build_object('id', c.id, 'nombre', c.nombre, 'hitos', c.hitos, 'variables', c.variables) from mkt_com_campanas c where c.id = p.campana_id),
    'nombre', (select nombre from mkt_personas where id = p.persona_id));
end $$;
revoke all on function public.mkt_com_flujo_tomar() from public, anon, authenticated;
grant execute on function public.mkt_com_flujo_tomar() to service_role;

-- ─────────────────────────────── pantalla: resultados y prueba
create or replace function public.mkt_com_flujos_resumen(cid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(regla_id, j), '{}') from (
    select p.regla_id, jsonb_build_object('entraron', count(*), 'escritos', count(*) filter (where p.enviados > 0), 'respondieron', count(p.respondio_at),
      'esperando', count(*) filter (where p.estado in ('activo', 'enviando')), 'fallidos', count(*) filter (where p.estado = 'fallido'),
      'fallo', (array_agg(p.motivo order by p.at desc) filter (where p.estado = 'fallido'))[1]) as j
      from mkt_com_flujo_personas p join mkt_com_campanas c on c.id = p.campana_id
     where p.campana_id = cid and not p.prueba and mkt_es_miembro(c.empresa_id) group by p.regla_id) x;
$$;
revoke all on function public.mkt_com_flujos_resumen(uuid) from public, anon;
grant execute on function public.mkt_com_flujos_resumen(uuid) to authenticated;

/** Lanza la automatización a un teléfono, aunque esté apagada, con esperas de 2 minutos. La llama mkt-comunidades tras comprobar el permiso. */
create or replace function public.mkt_com_flujo_probar(eid uuid, cid uuid, rid text, p_tel text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r jsonb := mkt_com_flujo_regla(cid, rid); nid uuid;
begin
  if r is null or not exists (select 1 from mkt_com_campanas where id = cid and empresa_id = eid) then raise exception 'Guarda primero la automatización'; end if;
  if p_tel !~ '^\d{8,15}$' then raise exception 'Escribe el teléfono con su prefijo (por ejemplo, 34 600 000 000)'; end if;
  if exists (select 1 from mkt_com_flujo_personas where campana_id = cid and regla_id = rid and tel = p_tel and prueba and estado = 'enviando') then
    raise exception 'La prueba anterior aún está saliendo: espera un minuto';
  end if;
  delete from mkt_com_flujo_personas where campana_id = cid and regla_id = rid and tel = p_tel and prueba;
  insert into mkt_com_flujo_personas (empresa_id, campana_id, regla_id, persona_id, tel, numero, prueba)
  values (eid, cid, rid, (select id from mkt_personas where empresa_id = eid and tel9 = right(p_tel, 9) limit 1), p_tel, r->>'numero', true) returning id into nid;
  return nid;
end $$;
revoke all on function public.mkt_com_flujo_probar(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.mkt_com_flujo_probar(uuid, uuid, text, text) to service_role;

-- ─────────────────────────────── cada minuto: va aparte de los envíos a grupos, para no esperarlos ni frenarlos
create or replace function public.mkt_com_flujos_tick() returns void
language plpgsql security definer set search_path = public, net as $$
begin
  if not exists (select 1 from mkt_com_flujo_personas where estado in ('activo', 'enviando')) then return; end if;
  perform mkt_com_flujos_mirar();
  if not exists (select 1 from mkt_com_flujos_tocan()) then return; end if;
  perform net.http_post(
    url := 'https://zhbgdyavnmvwxlptvmgv.supabase.co/functions/v1/mkt-comunidades?accion=flujos',
    headers := jsonb_build_object('content-type', 'application/json', 'x-sync-key', (select valor from mkt_config where clave = 'sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
exception when others then
  raise warning 'mkt_com_flujos_tick: %', sqlerrm;
end $$;
revoke all on function public.mkt_com_flujos_tick() from public, anon, authenticated;
-- En la misma tarea que ya corre cada minuto: una conexión menos (hay pocas libres).
select cron.schedule('mkt-com-tick', '* * * * *', 'select public.mkt_com_tick(); select public.mkt_com_flujos_tick()');
