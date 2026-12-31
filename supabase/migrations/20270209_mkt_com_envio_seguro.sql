-- Comunidades: un envío a un grupo no se duplica nunca (la lógica está en supabase/functions/mkt-comunidades/envio.ts).
-- Solo añade columnas a la cola y una función nueva. No cambia filas, campañas ni grupos. La función anterior (mkt_com_tomar)
-- se queda para que la versión publicada de mkt-comunidades siga funcionando hasta que se despliegue la nueva.

alter table public.mkt_com_cola add column if not exists comprobar boolean not null default false;      -- no se sabe si salió: mirar en WhatsApp antes de reenviar
alter table public.mkt_com_cola add column if not exists comprobaciones integer not null default 0;     -- veces que se ha mirado
alter table public.mkt_com_cola add column if not exists primer_intento_at timestamptz;                 -- desde cuándo buscar el mensaje en WhatsApp
alter table public.mkt_com_cola add column if not exists fallo_at timestamptz;                          -- cuándo se perdió la respuesta
alter table public.mkt_com_cola add column if not exists bloqueado_hasta timestamptz;                   -- mientras dure, nadie más toca este destino
alter table public.mkt_com_cola add column if not exists mid_texto text;                                -- nota de voz con texto: id del texto (mid = la voz)
alter table public.mkt_com_cola add column if not exists manual_por uuid;                               -- quién lo marcó como enviado a mano
alter table public.mkt_com_cola add column if not exists manual_at timestamptz;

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
