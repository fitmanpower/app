-- Comunidades: varios mensajes seguidos en uno («tanda»). Cada mensaje sigue siendo un envío (con su cola, sus clics y su detalle);
-- los de una tanda comparten `tanda` y van en orden `tanda_orden`. En cada grupo, el siguiente no sale hasta que el anterior ha terminado.
-- Solo añade dos columnas (vacías en todo lo ya guardado) y redefine mkt_com_tomar_envio con esa espera. No cambia datos.

alter table public.mkt_com_envios add column if not exists tanda uuid;
alter table public.mkt_com_envios add column if not exists tanda_orden smallint not null default 0;
create index if not exists mkt_com_envios_tanda on public.mkt_com_envios (tanda) where tanda is not null;

-- Programa una tanda entera de una vez. `sustituye` = los envíos que se están editando: se cambian por estos solo si ninguno ha empezado a salir.
-- Con los permisos de quien la llama (las reglas de mkt_com_envios deciden si puede).
create or replace function public.mkt_com_guardar_tanda(eid uuid, mensajes jsonb, sustituye uuid[] default '{}') returns uuid
language plpgsql security invoker set search_path = public as $$
declare t uuid := gen_random_uuid(); n int; quitar int := coalesce(cardinality(sustituye), 0);
begin
  if jsonb_typeof(mensajes) is distinct from 'array' or jsonb_array_length(mensajes) not between 1 and 10 then
    raise exception 'Una tanda lleva de 1 a 10 mensajes';
  end if;
  if quitar > 0 then
    delete from mkt_com_envios where empresa_id = eid and id = any(sustituye) and estado = 'programado';
    get diagnostics n = row_count;
    if n <> quitar then raise exception 'Este mensaje ya ha empezado a enviarse: actualiza la pantalla'; end if;
  end if;
  insert into mkt_com_envios (empresa_id, campanas, grupos, tipo, texto, media_ruta, mime, programado_at, motivo, estado, creado_por, tanda, tanda_orden)
  select eid, x.campanas, x.grupos, x.tipo, x.texto, x.media_ruta, x.mime, x.programado_at, 'manual', 'programado', auth.uid(),
         case when jsonb_array_length(mensajes) > 1 then t end, m.n - 1
    from jsonb_array_elements(mensajes) with ordinality m(j, n)
   cross join lateral jsonb_to_record(m.j) x(campanas uuid[], grupos uuid[], tipo text, texto text, media_ruta text, mime text, programado_at timestamptz);
  return t;
end $$;
revoke all on function public.mkt_com_guardar_tanda(uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.mkt_com_guardar_tanda(uuid, jsonb, uuid[]) to authenticated;

-- Igual que en 20270209, con la espera al mensaje anterior de la tanda.
-- Toma el siguiente destino de la cola: uno a la vez por destino y por número, aunque haya dos procesos a la vez.
create or replace function public.mkt_com_tomar_envio() returns public.mkt_com_cola
language plpgsql security definer set search_path = public as $$
declare q mkt_com_cola; a mkt_com_ajustes; recientes int; tp text;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_com_tomar_envio'));
  -- El proceso que lo mandaba se cortó: no se reenvía; primero se comprueba en WhatsApp si llegó.
  update mkt_com_cola set estado = 'pendiente', comprobar = true, comprobaciones = 0, fallo_at = coalesce(bloqueado_hasta, now()), proximo_at = now(),
         primer_intento_at = coalesce(primer_intento_at, tomado_at), error = 'Se cortó a mitad de envío · comprobando si llegó'
   where estado = 'enviando' and coalesce(bloqueado_hasta, tomado_at + interval '7 minutes') < now();
  for q in select * from mkt_com_cola where estado = 'pendiente' and proximo_at <= now() order by proximo_at, id for update skip locked loop
    if not q.comprobar then
      -- Ese número está mandando otro mensaje: se espera a que acabe.
      continue when exists (select 1 from mkt_com_cola x where x.empresa_id = q.empresa_id and x.numero is not distinct from q.numero
                             and x.estado = 'enviando' and not x.comprobar);
      -- Tanda: en este grupo aún no ha terminado un mensaje anterior (si acabó en fallo o por revisar, se sigue con los demás).
      continue when exists (select 1 from mkt_com_envios e join mkt_com_envios ant on ant.tanda = e.tanda and ant.tanda_orden < e.tanda_orden
                              join mkt_com_cola x on x.envio_id = ant.id and x.jid = q.jid and x.estado in ('pendiente', 'enviando')
                             where e.id = q.envio_id and e.tanda is not null);
      a := mkt_com_ajustes_de(q.empresa_id);
      select count(*) into recientes from mkt_com_cola where empresa_id = q.empresa_id and numero is not distinct from q.numero
         and estado = 'enviado' and enviado_at > now() - interval '1 minute';
      continue when recientes >= greatest(a.max_por_minuto, 1);
    end if;
    select tipo into tp from mkt_com_envios where id = q.envio_id;
    -- El bloqueo dura más de lo que puede vivir el envío: texto 60 s e imagen 90 s; audio y vídeo, lo que vive la función (400 s).
    update mkt_com_cola set estado = 'enviando', tomado_at = now(), intentos = intentos + case when comprobar then 0 else 1 end,
           primer_intento_at = coalesce(primer_intento_at, now()),
           bloqueado_hasta = now() + case when tp in ('audio', 'video') then interval '7 minutes' else interval '4 minutes' end
     where id = q.id returning * into q;
    return q;
  end loop;
  return null;
end $$;
revoke all on function public.mkt_com_tomar_envio() from public, anon, authenticated;
grant execute on function public.mkt_com_tomar_envio() to service_role;
