-- Comunidades: contar solo clics de personas, y cada persona una vez al día por enlace.
-- Meta, al revisar un anuncio, abre la página y pulsa el botón del grupo con aspecto de navegador normal: /wa/<slug> lo
-- reconoce por su IP y manda p_meta.descarte = 'meta'. Quien repite el mismo enlace en 24 h llega como 'repe'.
-- Esos clics se guardan con otro tipo, así ninguna métrica (todas filtran tipo = 'entrada') los suma.
-- No borra nada: los clics de Meta ya guardados cambian de tipo (para deshacerlo: tipo = 'entrada' donde tipo = 'entrada_meta').

alter table public.mkt_com_clics drop constraint if exists mkt_com_clics_tipo_check;
alter table public.mkt_com_clics add constraint mkt_com_clics_tipo_check
  check (tipo in ('entrada', 'mensaje', 'entrada_meta', 'entrada_repe'));

do $m$
declare d text; viejo text; nuevo text;
begin
  -- El rotador guarda el tipo según el descarte.
  d := pg_get_functiondef('public.mkt_com_rotar_info(text, boolean, text, text, boolean, text, jsonb)'::regprocedure);
  viejo := $q$values (c.empresa_id, c.id, 'entrada', e.id, g.id, left(p_ua, 400),$q$;
  nuevo := $q$values (c.empresa_id, c.id, case p_meta->>'descarte' when 'meta' then 'entrada_meta' when 'repe' then 'entrada_repe' else 'entrada' end, e.id, g.id, left(p_ua, 400),$q$;
  if position(nuevo in d) = 0 then
    if position(viejo in d) = 0 then raise exception 'mkt_com_rotar_info no es la esperada'; end if;
    execute replace(d, viejo, nuevo);
  end if;

  -- Al entrar en el grupo, el clic repetido también sirve para saber el origen (quien pulsó ayer y entra hoy). El de Meta, no.
  d := pg_get_functiondef('public.mkt_com_participantes(uuid, text, text, text[], timestamptz, boolean)'::regprocedure);
  viejo := $q$where campana_id = c.id and tipo = 'entrada' and not usado$q$;
  nuevo := $q$where campana_id = c.id and tipo in ('entrada', 'entrada_repe') and not usado$q$;
  if position(nuevo in d) = 0 then
    if position(viejo in d) = 0 then raise exception 'mkt_com_participantes no es la esperada'; end if;
    execute replace(d, viejo, nuevo);
  end if;
end $m$;

-- Los clics de la revisión de anuncios que ya se habían contado (red 57.141.0.0/16, de Meta), fuera del total.
update public.mkt_com_clics set tipo = 'entrada_meta'
 where tipo = 'entrada' and not usado and meta->>'ip' ~ '^57\.141\.\d{1,3}\.\d{1,3}$';
