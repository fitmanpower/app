-- Comunidades: entradas y salidas sin duplicados (prueba real del 26-dic).
-- 1) Cuando hay dos números nuestros en un grupo (el que crea y el que envía), WhatsApp avisa a los dos:
--    cada salida se apuntaba dos veces y restaba 2 miembros. Ahora se bloquea el grupo mientras se apunta
--    y una salida de alguien que ya no consta dentro no se vuelve a contar.
-- 2) Nuestros propios números (mkt_com_numeros.propio_jid) no cuentan como entradas ni salidas.
-- No borra ni cambia datos guardados; solo redefine la función.
create or replace function public.mkt_com_participantes(eid uuid, p_jid text, accion text, tels text[], cuando timestamptz default now(), aproximado boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  g mkt_com_grupos; c mkt_com_campanas; a mkt_com_ajustes; t text; pid uuid; env uuid; cl bigint; enl uuid; n int := 0;
  reglas jsonb; r jsonb; ev text; tp int; me text;
begin
  select * into g from mkt_com_grupos where empresa_id = eid and jid = p_jid for update;   -- de uno en uno por grupo
  if not found or g.campana_id is null then return 0; end if;   -- grupo no vinculado a ninguna campaña
  select * into c from mkt_com_campanas where id = g.campana_id;
  a := mkt_com_ajustes_de(eid);
  reglas := coalesce(c.auto->'reglas', '[]');
  if jsonb_typeof(reglas) <> 'array' then reglas := '[]'; end if;
  ev := case accion when 'add' then 'entra' when 'remove' then 'sale' end;
  if ev is null then return 0; end if;
  foreach t in array coalesce(tels, '{}') loop
    t := regexp_replace(coalesce(t, ''), '[^0-9a-z:]', '', 'g');
    continue when length(t) < 6;
    continue when exists (select 1 from mkt_com_numeros x where x.empresa_id = eid and x.propio_jid = t);   -- número nuestro
    pid := null; env := null; enl := null; cl := null; me := null;
    if accion = 'add' then
      if exists (select 1 from mkt_com_miembros where grupo_id = g.id and tel = t and baja_at is null) then continue; end if;
      if t ~ '^\d+$' then
        select id into pid from mkt_personas where empresa_id = eid and tel9 = right(t, 9) limit 1;
        if pid is null then pid := mkt_crm_persona(eid, null, null, '+' || t, null, null, cuando); end if;
        if pid is not null then
          update mkt_personas set com_en_grupo = true, com_campana_id = c.id, com_alta_at = cuando, com_baja_at = null,
                 canal = coalesce(canal, 'WhatsApp') where id = pid;
        end if;
      end if;
      insert into mkt_com_miembros (grupo_id, tel, empresa_id, persona_id, alta_at, baja_at) values (g.id, t, eid, pid, cuando, null)
        on conflict (grupo_id, tel) do update set alta_at = excluded.alta_at, baja_at = null, persona_id = coalesce(excluded.persona_id, mkt_com_miembros.persona_id);
      -- Origen estimado: el clic de entrada más reciente de esta campaña (últimos 15 min) aún sin atribuir.
      select id, enlace_id into cl, enl from mkt_com_clics where campana_id = c.id and tipo = 'entrada' and not usado and at between cuando - interval '15 minutes' and cuando + interval '1 minute'
        order by at desc limit 1 for update skip locked;
      if cl is not null then update mkt_com_clics set usado = true where id = cl; end if;
      -- Evento a Meta (⚙ Ajustes › Meta): una vez por persona y campaña, solo de los orígenes elegidos. Lo manda la función.
      me := case when coalesce((c.auto->'meta'->>'activo')::boolean, false) and coalesce(c.auto->'meta'->>'pixel_id', '') ~ '^\d{6,}$'
                  and (jsonb_typeof(c.auto->'meta'->'origenes') is distinct from 'array' or jsonb_array_length(c.auto->'meta'->'origenes') = 0
                       or c.auto->'meta'->'origenes' ? coalesce(enl::text, 'principal'))
                  and not exists (select 1 from mkt_com_eventos x where x.campana_id = c.id and x.tel = t and x.tipo = 'alta' and x.meta_estado in ('pendiente', 'ok'))
                 then 'pendiente' end;
      insert into mkt_com_eventos (empresa_id, campana_id, grupo_id, tel, persona_id, tipo, at, aprox, enlace_id, clic_id, meta_estado)
      values (eid, c.id, g.id, t, pid, 'alta', cuando, aproximado, enl, cl, me);
      update mkt_com_grupos set miembros = miembros + 1 where id = g.id;
    else
      update mkt_com_miembros set baja_at = cuando where grupo_id = g.id and tel = t and baja_at is null returning persona_id into pid;
      if not found then
        -- Ya no constaba dentro: si su salida ya está apuntada (otro número nuestro del grupo avisó), no se repite.
        continue when exists (select 1 from mkt_com_eventos x where x.grupo_id = g.id and x.tel = t and x.tipo = 'baja'
                              and x.at > cuando - interval '1 day');
        if t ~ '^\d+$' then select id into pid from mkt_personas where empresa_id = eid and tel9 = right(t, 9) limit 1; end if;
      end if;
      -- Atribución: último envío a este grupo dentro de la ventana.
      select q.envio_id into env from mkt_com_cola q where q.grupo_id = g.id and q.estado = 'enviado'
        and q.enviado_at between cuando - make_interval(mins => a.ventana_baja_min) and cuando order by q.enviado_at desc limit 1;
      insert into mkt_com_eventos (empresa_id, campana_id, grupo_id, tel, persona_id, tipo, at, aprox, envio_id) values (eid, c.id, g.id, t, pid, 'baja', cuando, aproximado, env);
      update mkt_com_grupos set miembros = greatest(miembros - 1, 0), lleno_at = null where id = g.id;
      if pid is not null then
        update mkt_personas set com_en_grupo = exists (select 1 from mkt_com_miembros m where m.persona_id = pid and m.baja_at is null), com_baja_at = cuando where id = pid;
      end if;
    end if;
    -- Reglas de la campaña para este evento (las del repaso periódico también cuentan: llegan con hora aproximada).
    for r in select x from jsonb_array_elements(reglas) x
              where x->>'cuando' = ev and coalesce((x->>'activa')::boolean, true) loop
      if r->>'accion' = 'etiqueta' and pid is not null and coalesce(trim(r->>'valor'), '') <> '' then
        update mkt_personas set etiquetas = array(select distinct unnest(coalesce(etiquetas, '{}') || array[trim(r->>'valor')])) where id = pid;
      elsif r->>'accion' = 'privado' and ev = 'entra' and t ~ '^\d{8,15}$' and coalesce(trim(r->>'valor'), '') <> '' then
        -- Se espera un poco (por defecto 2–5 min) para que no parezca automático y no coincida con el pico de entradas.
        insert into mkt_com_privados (empresa_id, campana_id, grupo_id, regla_id, persona_id, tel, via, numero, proximo_at)
        values (eid, c.id, g.id, r->>'id', pid, t, case when r->>'via' = 'api' then 'api' else 'cola' end, nullif(r->>'numero', ''),
                greatest(cuando, now()) + make_interval(mins => coalesce(nullif(r->>'espera_min', '')::int, 2)) + random() * interval '3 minutes')
        on conflict (campana_id, regla_id, tel) do nothing;
      elsif r->>'accion' = 'webhook' and coalesce(r->>'valor', '') ~ '^https://' then
        perform net.http_post(
          url := r->>'valor',
          headers := jsonb_build_object('content-type', 'application/json'),
          body := jsonb_build_object('evento', ev, 'at', cuando, 'aproximado', aproximado,
                    'telefono', case when t ~ '^\d+$' then '+' || t end, 'persona_id', pid,
                    'campana', jsonb_build_object('id', c.id, 'nombre', c.nombre),
                    'grupo', jsonb_build_object('id', g.id, 'nombre', g.nombre, 'jid', g.jid)),
          timeout_milliseconds := 10000);
      end if;
    end loop;
    n := n + 1;
  end loop;
  -- Grupo lleno → la rotación pasa al siguiente (lo hace mkt_com_rotar por miembros < tope); se apunta cuándo.
  select * into g from mkt_com_grupos where id = g.id;
  tp := mkt_com_tope(c);
  update mkt_com_grupos set lleno_at = coalesce(lleno_at, now()) where id = g.id and miembros >= tp and lleno_at is null;
  if found and not exists (select 1 from mkt_com_log where empresa_id = eid and tipo = 'rotador' and datos->>'grupo' = g.id::text and at > now() - interval '6 hours') then
    perform mkt_com_log_add(eid, 'aviso', 'rotador', format('«%s» ha llegado al tope (%s). El enlace pasa al siguiente grupo.', coalesce(g.nombre, g.jid), tp), jsonb_build_object('campana', c.id, 'grupo', g.id));
  end if;
  return n;
end $$;
revoke all on function public.mkt_com_participantes(uuid, text, text, text[], timestamptz, boolean) from public, anon, authenticated;
