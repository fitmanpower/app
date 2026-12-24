-- WhatsApp por la API oficial de Meta (números «wa_…» con datos.modo = 'api') y tokens cifrados. Función mkt-wa-oficial.
--  1. Los tokens de TODAS las conexiones pasan a estar cifrados (Vault). La tabla se renombra a mkt_credenciales_cifradas y
--     mkt_credenciales queda como vista que los descifra solo para el servidor: las funciones ya publicadas siguen leyendo igual.
--     Si un solo token no se recupera idéntico, la migración entera se deshace.
--  2. mkt_wa_oficial: por número oficial, la cuenta que paga (waba_id), si está comprobado (activo), el modo prueba y los teléfonos autorizados.
--  3. mkt_wa_envios: cada intento de envío. Solo mkt_wa_oficial_autorizar entrega el token de un número oficial, después de comprobar
--     cuenta, modo prueba y ventana de 24 h. Lo que no se sabe si salió queda «revisar» y nunca se reenvía solo.
--  4. mkt_wa_desde: por qué número se contesta en Conversaciones (el número al que escribió la persona).
--  mkt_mensajes.estado, además de enviado/entregado/leido: 'enviando', 'fallido' (motivo en error) y 'revisar'.
-- Los números por QR no cambian.

-- ═════ 1. Tokens cifrados ═════
alter table public.mkt_credenciales rename to mkt_credenciales_cifradas;
alter table public.mkt_credenciales_cifradas add column secreto_id uuid, add column secreto_at timestamptz not null default now();
alter table public.mkt_credenciales_cifradas disable trigger user;
update public.mkt_credenciales_cifradas set secreto_id = vault.create_secret(secreto, 'mkt_cred:' || gen_random_uuid(), 'Token de una conexión de la app');
do $$
declare mal int;
begin
  select count(*) into mal from public.mkt_credenciales_cifradas c left join vault.decrypted_secrets s on s.id = c.secreto_id
   where s.decrypted_secret is distinct from c.secreto;
  if mal > 0 then raise exception 'Cifrado de tokens: % no se recuperan igual. No se cambia nada', mal; end if;
end $$;
alter table public.mkt_credenciales_cifradas alter column secreto_id set not null, drop column secreto;
-- Quitar la columna no borra el texto de las filas ya escritas: esto las reescribe sin él.
alter table public.mkt_credenciales_cifradas alter column updated_at type timestamptz using updated_at + interval '0';
alter table public.mkt_credenciales_cifradas enable trigger user;
revoke all on public.mkt_credenciales_cifradas from anon, authenticated, service_role;

create or replace function public.mkt_secreto(sid uuid) returns text language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where id = sid;
$$;
revoke all on function public.mkt_secreto(uuid) from public, anon, authenticated;
grant execute on function public.mkt_secreto(uuid) to service_role;

-- El token de un número oficial no sale por aquí ('protegido'): lo da mkt_wa_oficial_autorizar al enviar, o mkt_wa_oficial_token para consultas.
create view public.mkt_credenciales as
  select c.empresa_id, c.herramienta,
    case when c.herramienta like 'wa\_%' and c.datos->>'modo' = 'api' then 'protegido' else public.mkt_secreto(c.secreto_id) end as secreto,
    c.datos, c.updated_at
  from public.mkt_credenciales_cifradas c;
revoke all on public.mkt_credenciales from anon, authenticated;
grant select, insert, update, delete on public.mkt_credenciales to service_role;

create or replace function public.mkt_credenciales_escribir() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from mkt_credenciales_cifradas where empresa_id = old.empresa_id and herramienta = old.herramienta;
    return old;
  end if;
  new.datos := coalesce(new.datos, '{}'::jsonb);
  new.updated_at := coalesce(new.updated_at, now());
  if tg_op = 'INSERT' then
    if coalesce(new.secreto, '') = '' then raise exception 'Falta el token'; end if;
    insert into mkt_credenciales_cifradas (empresa_id, herramienta, secreto_id, datos, updated_at)
    values (new.empresa_id, new.herramienta, vault.create_secret(new.secreto, 'mkt_cred:' || gen_random_uuid(), 'Token de una conexión de la app'), new.datos, new.updated_at);
  else
    if new.secreto is distinct from old.secreto then
      if coalesce(new.secreto, '') = '' then raise exception 'Falta el token'; end if;
      perform vault.update_secret((select secreto_id from mkt_credenciales_cifradas where empresa_id = old.empresa_id and herramienta = old.herramienta), new.secreto);
    end if;
    update mkt_credenciales_cifradas set datos = new.datos, updated_at = new.updated_at,
      secreto_at = case when new.secreto is distinct from old.secreto then clock_timestamp() else secreto_at end
    where empresa_id = old.empresa_id and herramienta = old.herramienta;
  end if;
  return new;
end $$;
revoke all on function public.mkt_credenciales_escribir() from public, anon, authenticated;
create trigger mkt_credenciales_escribir instead of insert or update or delete on public.mkt_credenciales
  for each row execute function public.mkt_credenciales_escribir();

create or replace function public.mkt_credenciales_limpiar() returns trigger language plpgsql security definer set search_path = public as $$
begin delete from vault.secrets where id = old.secreto_id; return null; end $$;
revoke all on function public.mkt_credenciales_limpiar() from public, anon, authenticated;
create trigger mkt_credenciales_limpiar after delete on public.mkt_credenciales_cifradas for each row execute function public.mkt_credenciales_limpiar();

/** Guarda (o sustituye) una credencial. Sobre la vista no vale «on conflict». */
create or replace function public.mkt_credencial_poner(eid uuid, herr text, p_secreto text, p_datos jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(eid::text || herr, 0));
  update mkt_credenciales set secreto = p_secreto, datos = coalesce(p_datos, '{}'::jsonb), updated_at = now() where empresa_id = eid and herramienta = herr;
  if not found then
    insert into mkt_credenciales (empresa_id, herramienta, secreto, datos, updated_at) values (eid, herr, p_secreto, coalesce(p_datos, '{}'::jsonb), now());
  end if;
end $$;
revoke all on function public.mkt_credencial_poner(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.mkt_credencial_poner(uuid, text, text, jsonb) to service_role;

create or replace function public.mkt_guardar_credencial(eid uuid, herr text, secreto text, datos jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.mkt_es_admin(eid) then raise exception 'Solo un administrador puede conectar herramientas'; end if;
  if herr !~ '^[a-z0-9_]{2,40}$' then raise exception 'Herramienta no válida'; end if;
  if coalesce(trim(secreto), '') = '' then
    delete from public.mkt_credenciales where empresa_id = eid and herramienta = herr;
    insert into public.mkt_conexiones (empresa_id, herramienta, estado, detalle, updated_at)
      values (eid, herr, 'pendiente', 'Desconectada', now())
      on conflict (empresa_id, herramienta) do update set estado = 'pendiente', detalle = 'Desconectada', cfg = '{}'::jsonb, updated_at = now();
    return;
  end if;
  perform public.mkt_credencial_poner(eid, herr, trim(secreto), datos);
  insert into public.mkt_conexiones (empresa_id, herramienta, estado, detalle, updated_at)
    values (eid, herr, 'comprobando', 'Comprobando…', now())
    on conflict (empresa_id, herramienta) do update set estado = 'comprobando', detalle = 'Comprobando…', updated_at = now();
end $$;

-- ═════ 2. Números oficiales ═════
create table public.mkt_wa_oficial (
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  numero text not null,                             -- credencial «wa_…»
  phone_number_id text,
  waba_id text,                                     -- cuenta de WhatsApp que paga (messaging_account_id en cada envío)
  token_at timestamptz,
  activo boolean not null default false,            -- mkt-wa-oficial ha comprobado que el token llega a esa cuenta y solo a la que debe
  prueba boolean not null default true,
  autorizados jsonb not null default '[]'::jsonb,   -- [{tel, nombre}] a los que se puede escribir en modo prueba
  prueba_por uuid,
  prueba_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (empresa_id, numero)
);
create unique index mkt_wa_oficial_phone on public.mkt_wa_oficial (phone_number_id) where phone_number_id is not null;
alter table public.mkt_wa_oficial enable row level security;   -- sin políticas: solo servidor y las rpc de abajo
revoke all on public.mkt_wa_oficial from anon, authenticated;

create table public.mkt_wa_envios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.mkt_empresas(id) on delete cascade,
  numero text not null,
  tel text not null,
  clave text not null,                              -- la pone quien pide el envío: si se repite la petición, no se envía dos veces
  origen text not null,                             -- manual (una persona desde la app) | calendarios | formularios | comunidades
  tipo text not null,                               -- texto | plantilla | media
  estado text not null default 'enviando',          -- enviando | enviado | entregado | leido | fallido | revisar
  mid text,                                         -- id del mensaje en mkt_mensajes (wa:<wamid>)
  uid uuid,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index mkt_wa_envios_clave on public.mkt_wa_envios (empresa_id, clave);
create index mkt_wa_envios_mid on public.mkt_wa_envios (mid);
create index mkt_wa_envios_abiertos on public.mkt_wa_envios (created_at) where estado = 'enviando';
alter table public.mkt_wa_envios enable row level security;
revoke all on public.mkt_wa_envios from anon, authenticated;

-- Token de verificación del webhook (Meta lo pide al darlo de alta). Lo ve un administrador en Conexiones › WhatsApp.
insert into public.mkt_config (clave, valor)
values ('wa_oficial_verify', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (clave) do nothing;

/** Al guardar un número oficial. Token, número o cuenta nuevos: hay que volver a comprobarlo. Número o cuenta nuevos: vuelve al modo prueba. */
create or replace function public.mkt_wa_oficial_guardar() returns trigger language plpgsql security definer set search_path = public as $$
declare
  o mkt_wa_oficial;
  pid text := nullif(regexp_replace(coalesce(new.datos->>'phone_number_id', ''), '\s', '', 'g'), '');
  wid text := nullif(regexp_replace(coalesce(new.datos->>'waba_id', ''), '\s', '', 'g'), '');
begin
  if new.herramienta not like 'wa\_%' then return new; end if;
  if tg_op = 'UPDATE' and new.secreto_at = old.secreto_at and (coalesce(old.datos->>'modo', '') = 'api') <> (coalesce(new.datos->>'modo', '') = 'api') then
    raise exception 'Al cambiar de tipo de conexión hay que pegar el token nuevo';
  end if;
  if coalesce(new.datos->>'modo', '') <> 'api' then
    delete from mkt_wa_oficial where empresa_id = new.empresa_id and numero = new.herramienta;
    return new;
  end if;
  if pid is not null and pid !~ '^\d{5,25}$' then raise exception 'El Phone number ID son solo números'; end if;
  if wid is not null and wid !~ '^\d{5,25}$' then raise exception 'El ID de la cuenta de WhatsApp son solo números'; end if;
  if pid is not null and exists (select 1 from mkt_wa_oficial x where x.phone_number_id = pid and (x.empresa_id, x.numero) <> (new.empresa_id, new.herramienta)) then
    raise exception 'Ese Phone number ID ya está puesto en otro número de la app';
  end if;
  insert into mkt_wa_oficial as t (empresa_id, numero, phone_number_id, waba_id, token_at)
  values (new.empresa_id, new.herramienta, pid, wid, new.secreto_at)
  on conflict (empresa_id, numero) do update set
    prueba = t.prueba or t.phone_number_id is distinct from excluded.phone_number_id or t.waba_id is distinct from excluded.waba_id,
    activo = t.activo and t.phone_number_id is not distinct from excluded.phone_number_id and t.waba_id is not distinct from excluded.waba_id
      and t.token_at is not distinct from excluded.token_at,
    phone_number_id = excluded.phone_number_id, waba_id = excluded.waba_id, token_at = excluded.token_at
  returning * into o;
  -- En modo prueba (o sin comprobar) nunca es el número principal: por el principal salen los avisos automáticos.
  if o.prueba or not o.activo then new.datos := new.datos || '{"principal": ""}'::jsonb; end if;
  return new;
end $$;
revoke all on function public.mkt_wa_oficial_guardar() from public, anon, authenticated;
create trigger mkt_wa_oficial_guardar before insert or update on public.mkt_credenciales_cifradas for each row execute function public.mkt_wa_oficial_guardar();

create or replace function public.mkt_wa_oficial_quitar() returns trigger language plpgsql security definer set search_path = public as $$
begin delete from mkt_wa_oficial where empresa_id = old.empresa_id and numero = old.herramienta; return null; end $$;
revoke all on function public.mkt_wa_oficial_quitar() from public, anon, authenticated;
create trigger mkt_wa_oficial_quitar after delete on public.mkt_credenciales_cifradas for each row execute function public.mkt_wa_oficial_quitar();

-- Los que ya hubiera por la API oficial empiezan en modo prueba y sin comprobar.
update public.mkt_credenciales_cifradas set updated_at = updated_at where herramienta like 'wa\_%' and datos->>'modo' = 'api';

-- ═════ 3. Envíos por la API oficial (solo servidor) ═════
create or replace function public.mkt_wa_oficial_token(eid uuid, p_numero text) returns text
language sql stable security definer set search_path = public as $$
  select mkt_secreto(c.secreto_id) from mkt_wa_oficial o join mkt_credenciales_cifradas c on c.empresa_id = o.empresa_id and c.herramienta = o.numero
  where o.empresa_id = eid and o.numero = p_numero;
$$;

/** Única puerta de salida: comprueba las reglas, apunta el intento (y el mensaje, en «enviando») y entrega el token.
 *  p_ia: el texto lo ha escrito la IA (en modo prueba no sale). */
create or replace function public.mkt_wa_oficial_autorizar(eid uuid, p_numero text, p_tel text, p_tipo text, p_origen text, p_uid uuid, p_clave text, p_ia boolean, p_msg jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o mkt_wa_oficial; e mkt_wa_envios; tk text;
begin
  -- Intentos que se quedaron a medias (la función se cortó): no se sabe si salieron.
  with x as (
    update mkt_wa_envios set estado = 'revisar', error = 'No se sabe si salió: el envío se cortó a medias', updated_at = now()
     where estado = 'enviando' and created_at < now() - interval '2 minutes' returning id, error
  ) update mkt_mensajes m set estado = 'revisar', error = x.error from x where m.mid = 'wa:envio:' || x.id;

  if coalesce(p_clave, '') = '' or p_origen not in ('manual', 'calendarios', 'formularios', 'comunidades') or p_tipo not in ('texto', 'plantilla', 'media')
     or (p_origen = 'manual' and p_uid is null) then
    return jsonb_build_object('ok', false, 'codigo', 'config', 'error', 'Envío no válido');
  end if;
  select * into e from mkt_wa_envios where empresa_id = eid and clave = p_clave for update;
  if found then return jsonb_build_object('ok', false, 'repetido', true, 'envio', e.id); end if;

  select * into o from mkt_wa_oficial where empresa_id = eid and numero = p_numero for share;
  if not found then return jsonb_build_object('ok', false, 'codigo', 'numero', 'error', 'Ese número no está conectado por la API oficial'); end if;
  if p_tel !~ '^\d{8,15}$' then return jsonb_build_object('ok', false, 'codigo', 'telefono', 'error', 'Este contacto no enseña su teléfono: no se le puede escribir desde aquí'); end if;
  if o.phone_number_id is null then return jsonb_build_object('ok', false, 'codigo', 'config', 'error', 'No se ha enviado: falta el Phone number ID de este número (Conexiones › WhatsApp)'); end if;
  if o.waba_id is null then
    return jsonb_build_object('ok', false, 'codigo', 'waba', 'error', 'No se ha enviado: falta el «ID de la cuenta de WhatsApp» que paga los mensajes. Ponlo en Conexiones › WhatsApp');
  end if;
  if not o.activo then
    return jsonb_build_object('ok', false, 'codigo', 'activo', 'error', 'No se ha enviado: este número aún no está activado. Ábrelo en Conexiones › WhatsApp y pulsa Guardar para comprobar su token');
  end if;
  if o.prueba and (p_origen = 'comunidades' or coalesce(p_ia, false)) then
    return jsonb_build_object('ok', false, 'codigo', 'prueba', 'error', 'Número en modo prueba: no envía mensajes de IA ni envíos masivos');
  end if;
  if o.prueba and not exists (select 1 from jsonb_array_elements(o.autorizados) a where a->>'tel' = p_tel) then
    return jsonb_build_object('ok', false, 'codigo', 'prueba', 'error', 'Número en modo prueba: solo puede escribir a los teléfonos autorizados (Conexiones › WhatsApp)');
  end if;
  if p_tipo <> 'plantilla' and not exists (
    select 1 from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_tel and m.numero = p_numero and not m.nos and m.at > now() - interval '24 hours'
  ) then
    return jsonb_build_object('ok', false, 'codigo', 'ventana', 'error', 'Han pasado más de 24 h desde su último mensaje a este número (o nunca ha escrito): WhatsApp solo deja enviarle una plantilla aprobada');
  end if;
  tk := mkt_wa_oficial_token(eid, p_numero);
  if coalesce(tk, '') = '' then return jsonb_build_object('ok', false, 'codigo', 'config', 'error', 'Este número no tiene token: pégalo en Conexiones › WhatsApp'); end if;

  insert into mkt_wa_envios (empresa_id, numero, tel, clave, origen, tipo, uid) values (eid, p_numero, p_tel, p_clave, p_origen, p_tipo, p_uid)
    on conflict (empresa_id, clave) do nothing returning * into e;
  if e.id is null then   -- dos peticiones iguales a la vez
    return jsonb_build_object('ok', false, 'repetido', true, 'envio', (select id from mkt_wa_envios where empresa_id = eid and clave = p_clave));
  end if;
  insert into mkt_mensajes (mid, empresa_id, canal, contacto, numero, persona_id, at, nos, texto, adjunto, cita, origen, enviado_por, estado)
  values ('wa:envio:' || e.id, eid, 'WA', p_tel, p_numero, nullif(p_msg->>'persona', '')::uuid, now(), true, coalesce(p_msg->>'texto', ''),
    p_msg->>'adjunto', case when jsonb_typeof(p_msg->'cita') = 'object' then p_msg->'cita' end, case when p_origen = 'manual' then 'app' else 'bot' end, p_uid, 'enviando');
  return jsonb_build_object('ok', true, 'envio', e.id, 'token', tk, 'phone_number_id', o.phone_number_id, 'waba_id', o.waba_id);
end $$;

/** Resultado de un envío: lo que contestó Meta al enviar o un aviso de estado del webhook. Los avisos pueden llegar repetidos o desordenados.
 *  p_phone (webhook): el Phone number ID del aviso tiene que ser el del número que envió. Devuelve false si el mensaje no es nuestro. */
create or replace function public.mkt_wa_oficial_resultado(p_envio text, p_mid text, p_estado text, p_error text default null, p_phone text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare e mkt_wa_envios; v_mid text := 'wa:' || nullif(p_mid, ''); viejo text; pasa boolean;
begin
  if p_estado not in ('enviado', 'entregado', 'leido', 'fallido', 'revisar') then return false; end if;
  if coalesce(p_envio, '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into e from mkt_wa_envios where id = p_envio::uuid for update;
  end if;
  if e.id is null and v_mid is not null then select * into e from mkt_wa_envios where mid = v_mid for update; end if;
  if e.id is null then return false; end if;
  if p_phone is not null and not exists (select 1 from mkt_wa_oficial o where o.empresa_id = e.empresa_id and o.numero = e.numero and o.phone_number_id = p_phone) then return false; end if;
  viejo := coalesce(e.mid, 'wa:envio:' || e.id);
  if e.mid is null and v_mid is not null then
    update mkt_mensajes set mid = v_mid where mid = viejo and empresa_id = e.empresa_id;
    e.mid := v_mid; viejo := v_mid;
  end if;
  pasa := case p_estado
    when 'fallido' then e.estado in ('enviando', 'revisar', 'enviado')
    when 'revisar' then e.estado = 'enviando'
    when 'enviado' then e.estado in ('enviando', 'revisar')
    when 'entregado' then e.estado <> 'leido' and e.estado <> 'entregado'
    else e.estado <> 'leido' end;
  update mkt_wa_envios set mid = e.mid, estado = case when pasa then p_estado else estado end,
    error = case when pasa then left(p_error, 500) else error end, updated_at = now() where id = e.id;
  if pasa then update mkt_mensajes set estado = p_estado, error = left(p_error, 500) where mid = viejo and empresa_id = e.empresa_id; end if;
  return true;
end $$;

/** Resultado de comprobar el número en Meta (mkt-wa-oficial): solo activo puede enviar. */
create or replace function public.mkt_wa_oficial_activar(eid uuid, p_numero text, p_token_at timestamptz, p_activo boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  -- Si entre medias se ha guardado otro token, lo comprobado ya no vale.
  update mkt_wa_oficial set activo = p_activo where empresa_id = eid and numero = p_numero and token_at is not distinct from p_token_at;
  return found;
end $$;
revoke all on function public.mkt_wa_oficial_token(uuid, text) from public, anon, authenticated;
revoke all on function public.mkt_wa_oficial_autorizar(uuid, text, text, text, text, uuid, text, boolean, jsonb) from public, anon, authenticated;
revoke all on function public.mkt_wa_oficial_resultado(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.mkt_wa_oficial_activar(uuid, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.mkt_wa_oficial_token(uuid, text) to service_role;
grant execute on function public.mkt_wa_oficial_autorizar(uuid, text, text, text, text, uuid, text, boolean, jsonb) to service_role;
grant execute on function public.mkt_wa_oficial_resultado(text, text, text, text, text) to service_role;
grant execute on function public.mkt_wa_oficial_activar(uuid, text, timestamptz, boolean) to service_role;

-- ═════ 4. Por qué número se contesta (chats de una persona; los grupos van por el número que está en el grupo) ═════
/** Siempre por el número al que escribió la persona por última vez. Si ese número ya no puede enviar, devuelve {error}: nunca otro.
 *  Si nunca ha escrito: el último por el que le escribimos y, si no hay, el principal (en Closer, el de ese closer). Un número oficial
 *  no se elige solo: tiene que ser ya el de la conversación o elegirse a mano. */
create or replace function public.mkt_wa_desde(eid uuid, p_contacto text, p_uso text, p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u text := case when p_uso = 'closer' then 'closer' else 'setting' end; mios text[]; v text; d jsonb; fijo boolean := false; nom text;
begin
  if u = 'closer' then
    select array_agg(c.herramienta) into mios from mkt_credenciales_cifradas c
     where c.empresa_id = eid and c.herramienta like 'wa\_%' and c.datos->>'uso' = 'closer'
       and c.datos->>'equipo_id' in (select e.id::text from mkt_equipo e where e.empresa_id = eid and e.user_id = p_uid);
  end if;
  select m.numero into v from mkt_mensajes m
   where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and not m.nos and m.numero is not null
     and (mios is null or m.numero = any(mios))
     and coalesce((select coalesce(nullif(c.datos->>'uso', ''), 'setting') from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta = m.numero),
                  (select h.uso from mkt_wa_numeros_hist h where h.empresa_id = eid and h.numero = m.numero), 'setting') = u
   order by m.at desc limit 1;
  fijo := v is not null;
  if v is null then
    with cand as (
      select c.herramienta h, c.datos dd from mkt_credenciales_cifradas c
       where c.empresa_id = eid and c.herramienta like 'wa\_%' and coalesce(nullif(c.datos->>'uso', ''), 'setting') = u and (mios is null or c.herramienta = any(mios))
         and (c.datos->>'modo' = 'api' or (c.datos->>'modo' = 'evo' and coalesce(c.datos->>'instancia', '') <> ''))
    ), ult as (
      select m.numero from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = p_contacto and m.numero is not null order by m.at desc limit 1
    )
    select h into v from cand where dd->>'modo' = 'evo' or h = (select numero from ult)
     order by h = (select numero from ult) desc nulls last, coalesce(dd->>'principal', '') <> '' desc, h limit 1;
    if v is null then
      return jsonb_build_object('error', case when u = 'closer' then 'No hay ningún número de closer conectado (Conexiones › WhatsApp, uso «Closer»)' else 'No hay ningún número de setting conectado (Conexiones › WhatsApp)' end);
    end if;
  end if;
  select c.datos into d from mkt_credenciales_cifradas c where c.empresa_id = eid and c.herramienta = v;
  nom := coalesce(nullif(d->>'nombre', ''), (select h.nombre from mkt_wa_numeros_hist h where h.empresa_id = eid and h.numero = v), 'otro número');
  if d is null or not (d->>'modo' = 'api' or (d->>'modo' = 'evo' and coalesce(d->>'instancia', '') <> '')) then
    return jsonb_build_object('numero', v, 'nombre', nom, 'telefono', d->>'numero', 'fijo', fijo,
      'error', format('Esta persona escribió al número «%s», que ya no está conectado. No se envía desde otro: vuelve a conectarlo en Conexiones › WhatsApp', nom));
  end if;
  return jsonb_build_object('numero', v, 'nombre', nom, 'telefono', d->>'numero', 'modo', d->>'modo', 'fijo', fijo);
end $$;
revoke all on function public.mkt_wa_desde(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.mkt_wa_desde(uuid, text, text, uuid) to service_role;

/** Teléfono de WhatsApp de una persona: el de su última conversación o el de su ficha. */
create or replace function public.mkt_wa_contacto(eid uuid, pid uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select m.contacto from mkt_mensajes m where m.persona_id = pid and m.empresa_id = eid and m.canal = 'WA' and m.contacto not like '%@g.us' order by m.at desc limit 1),
    (select regexp_replace(coalesce(p.telefono, ''), '\D', '', 'g') from mkt_personas p where p.id = pid and p.empresa_id = eid));
$$;
revoke all on function public.mkt_wa_contacto(uuid, uuid) from public, anon, authenticated;
grant execute on function public.mkt_wa_contacto(uuid, uuid) to service_role;

/** Lo mismo para la pantalla, con lo que hay que saber si el número es oficial (24 h, modo prueba). */
create or replace function public.mkt_wa_salida(eid uuid, pid uuid, p_uso text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c text; r jsonb; o mkt_wa_oficial;
begin
  if not mkt_es_miembro(eid) then raise exception 'Sin acceso'; end if;
  c := mkt_wa_contacto(eid, pid);
  if length(coalesce(c, '')) < 8 then return jsonb_build_object('error', 'Esta persona no tiene teléfono'); end if;
  r := mkt_wa_desde(eid, c, p_uso, auth.uid());
  if r->>'modo' = 'api' then
    select * into o from mkt_wa_oficial where empresa_id = eid and numero = r->>'numero';
    r := r || jsonb_build_object('prueba', o.prueba, 'activo', o.activo, 'con_cuenta', o.waba_id is not null,
      'autorizado', exists (select 1 from jsonb_array_elements(o.autorizados) a where a->>'tel' = c),
      'ultimo_suyo', (select max(m.at) from mkt_mensajes m where m.empresa_id = eid and m.canal = 'WA' and m.contacto = c and m.numero = o.numero and not m.nos));
  end if;
  return r;
end $$;

-- ═════ 5. Pantallas ═════
/** Números oficiales que puede usar el equipo en Conversaciones. */
create or replace function public.mkt_wa_oficiales(eid uuid)
returns table (numero text, nombre text, telefono text, uso text, prueba boolean, activo boolean)
language sql stable security definer set search_path = public as $$
  select o.numero, c.datos->>'nombre', c.datos->>'numero', coalesce(nullif(c.datos->>'uso', ''), 'setting'), o.prueba, o.activo and o.waba_id is not null
  from mkt_wa_oficial o join mkt_credenciales_cifradas c on c.empresa_id = o.empresa_id and c.herramienta = o.numero
  where o.empresa_id = eid and mkt_es_miembro(eid);
$$;
/** Ajustes de un número oficial (solo administradores). verify es el token de verificación del webhook. */
create or replace function public.mkt_wa_oficial_info(eid uuid, p_numero text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede ver estos ajustes'; end if;
  return coalesce((select jsonb_build_object('guardado', true, 'activo', o.activo, 'waba_id', o.waba_id, 'prueba', o.prueba, 'prueba_at', o.prueba_at, 'autorizados', o.autorizados)
      from mkt_wa_oficial o where o.empresa_id = eid and o.numero = p_numero), '{"guardado": false, "activo": false, "prueba": true, "autorizados": []}'::jsonb)
    || jsonb_build_object('verify', (select valor from mkt_config where clave = 'wa_oficial_verify'));
end $$;
/** Teléfonos a los que se puede escribir en modo prueba: [{tel, nombre}]. Con 9 cifras se entiende España. */
create or replace function public.mkt_wa_oficial_autorizados(eid uuid, p_numero text, lista jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x jsonb; t text; r jsonb := '[]'::jsonb;
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede cambiar los teléfonos autorizados'; end if;
  if jsonb_typeof(lista) is distinct from 'array' or jsonb_array_length(lista) > 50 then raise exception 'Como mucho 50 teléfonos'; end if;
  for x in select * from jsonb_array_elements(lista) loop
    t := regexp_replace(regexp_replace(coalesce(x->>'tel', ''), '\D', '', 'g'), '^00', '');
    if t = '' then continue; end if;
    if length(t) = 9 then t := '34' || t; end if;
    if length(t) not between 10 and 15 then raise exception 'Teléfono no válido: %', x->>'tel'; end if;
    if not exists (select 1 from jsonb_array_elements(r) y where y->>'tel' = t) then
      r := r || jsonb_build_array(jsonb_build_object('tel', t, 'nombre', left(trim(coalesce(x->>'nombre', '')), 60)));
    end if;
  end loop;
  update mkt_wa_oficial set autorizados = r where empresa_id = eid and numero = p_numero;
  if not found then raise exception 'Guarda primero el número'; end if;
  return r;
end $$;
/** Activa o desactiva el modo prueba. Para desactivarlo hay que escribir DESACTIVAR. */
create or replace function public.mkt_wa_oficial_prueba(eid uuid, p_numero text, activar boolean, confirmacion text default '') returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede cambiar el modo prueba'; end if;
  if activar is null or (not activar and confirmacion is distinct from 'DESACTIVAR') then raise exception 'Escribe DESACTIVAR para confirmarlo'; end if;
  update mkt_wa_oficial set prueba = activar, prueba_por = auth.uid(), prueba_at = now() where empresa_id = eid and numero = p_numero;
  if not found then raise exception 'Guarda primero el número'; end if;
  if activar then update mkt_credenciales_cifradas set updated_at = now() where empresa_id = eid and herramienta = p_numero; end if;  -- deja de ser principal
  return activar;
end $$;
do $$
declare f text;
begin
  foreach f in array array['mkt_wa_salida(uuid, uuid, text)', 'mkt_wa_oficiales(uuid)', 'mkt_wa_oficial_info(uuid, text)', 'mkt_wa_oficial_autorizados(uuid, text, jsonb)', 'mkt_wa_oficial_prueba(uuid, text, boolean, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
