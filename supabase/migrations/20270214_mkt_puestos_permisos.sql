-- Puestos configurables: en cada apartado, un puesto no entra, solo ve o también edita. Además, en qué trabaja (setter, closer o coach).
-- · mkt_puestos.apartados = los que ve; edita = de esos, los que puede cambiar. El nivel sale solo: editor si edita algo.
-- · mkt_edita(empresa, apartados): ¿puede cambiar algo de alguno de esos apartados? Sustituye a mkt_es_miembro(empresa, true) en las reglas de
--   cada tabla y en las funciones de cada apartado. En tablas y funciones NUEVAS, usar mkt_edita: mkt_es_miembro(…, true) deja pasar a quien edita cualquier cosa.
-- No borra nada guardado. Cambia datos solo en mkt_puestos: rellena las columnas nuevas, Closer, Coach y Head coach pasan a poder
-- contestar en sus chats (y los coaches, a editar sus clientas) y se añade el puesto Head closer, sin personas.

alter table public.mkt_puestos add column if not exists edita text[] not null default '{}';
alter table public.mkt_puestos add column if not exists funcion text;
alter table public.mkt_puestos add column if not exists revisa boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mkt_puestos_funcion') then
    alter table public.mkt_puestos add constraint mkt_puestos_funcion check (funcion in ('setter', 'closer', 'coach'));
  end if;
end $$;
comment on column public.mkt_puestos.funcion is 'En qué trabaja: decide listas de setters, closers y coaches y para qué es su WhatsApp';
comment on column public.mkt_puestos.revisa is 'Le llegan las revisiones de llamadas de los closers';

-- ═════ 1. ¿Puede cambiar algo de estos apartados? (igual que editablesDe en src/configuracion/permisos.ts) ═════
create or replace function public.mkt_edita(eid uuid, aps text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from mkt_miembros m left join mkt_puestos p on p.empresa_id = m.empresa_id and p.clave = m.puesto
    where m.empresa_id = eid and m.user_id = auth.uid()
      and (m.rol = 'admin' or (m.rol = 'editor' and case
        when coalesce(cardinality(m.apartados), 0) > 0 then m.apartados && aps
        when p.id is null then true
        else p.edita && aps end)));
$$;
revoke all on function public.mkt_edita(uuid, text[]) from public, anon;
grant execute on function public.mkt_edita(uuid, text[]) to authenticated, service_role;

-- ═════ 2. El puesto y las personas que lo tienen ═════
create or replace function public.mkt_puestos_sync() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.clave = 'admin' then raise exception 'El puesto Administrador no se puede borrar'; end if;
    if exists (select 1 from public.mkt_miembros where empresa_id = old.empresa_id and puesto = old.clave)
       or exists (select 1 from public.mkt_invitaciones where empresa_id = old.empresa_id and puesto = old.clave) then
      raise exception 'Hay personas con el puesto «%»: cámbiales el puesto antes de borrarlo', old.nombre;
    end if;
    update public.mkt_wa_numero_cfg set puestos = array_remove(puestos, old.clave) where empresa_id = old.empresa_id and old.clave = any(puestos);
    return old;
  end if;
  if tg_op = 'UPDATE' and new.clave <> old.clave then raise exception 'La clave del puesto no se puede cambiar'; end if;
  if new.clave = 'admin' then new.nivel := 'admin'; end if;
  if new.nivel <> 'admin' then
    new.edita := coalesce(array(select distinct x from unnest(new.edita) x where x = any(new.apartados)), '{}');
    new.nivel := case when cardinality(new.edita) > 0 then 'editor' else 'lector' end;
    if tg_op = 'UPDATE' and old.nivel = 'admin' and exists (select 1 from public.mkt_miembros where empresa_id = old.empresa_id and puesto = old.clave and user_id = auth.uid()) then
      raise exception 'Es tu puesto: no puedes quitarte a ti mismo el permiso de administrador';
    end if;
  end if;
  return new;
end $$;

-- Después de guardarlo: su nivel, en sus personas; para qué es su WhatsApp (mkt_wa_uso_miembro) y en qué trabajan, en su ficha del equipo.
create or replace function public.mkt_puestos_personas() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.nivel, new.funcion, new.apartados) is distinct from (old.nivel, old.funcion, old.apartados) then
    update public.mkt_miembros set rol = new.nivel, puesto = puesto, apartados = case when new.nivel <> old.nivel then null else apartados end
     where empresa_id = new.empresa_id and puesto = new.clave;
    update public.mkt_invitaciones set rol = new.nivel, apartados = case when new.nivel <> old.nivel then null else apartados end
     where empresa_id = new.empresa_id and puesto = new.clave;
  end if;
  if new.funcion is not null and new.funcion is distinct from old.funcion then
    update public.mkt_equipo e set roles = e.roles || new.funcion
     where e.empresa_id = new.empresa_id and not (new.funcion = any(e.roles))
       and lower(e.email) in (select lower(i.email) from public.mkt_invitaciones i where i.empresa_id = new.empresa_id and i.puesto = new.clave
         union select lower(u.email) from public.mkt_miembros m join auth.users u on u.id = m.user_id where m.empresa_id = new.empresa_id and m.puesto = new.clave);
  end if;
  return null;
end $$;
drop trigger if exists mkt_puestos_personas on public.mkt_puestos;
create trigger mkt_puestos_personas after update on public.mkt_puestos for each row execute function public.mkt_puestos_personas();

-- Los que ya hay: quien editaba, edita todo lo que ve (como hasta ahora).
update public.mkt_puestos set edita = apartados where nivel = 'editor' and edita = '{}';
update public.mkt_puestos set funcion = case when clave in ('coach', 'head_coach') then 'coach' else clave end where clave in ('setter', 'closer', 'coach', 'head_coach') and funcion is null;
-- Con «solo ver» no podían escribir en sus chats ni guardar menús.
update public.mkt_puestos set edita = '{conv_closer,crm_llamadas}' where clave = 'closer' and edita = '{}';
update public.mkt_puestos set edita = '{soporte,clientes,crm_clientes}' where clave in ('coach', 'head_coach') and edita = '{}';
insert into public.mkt_puestos (empresa_id, clave, nombre, nivel, apartados, edita, funcion, revisa, orden)
select id, 'head_closer', 'Head closer', 'editor', '{mi_agenda,conv_closer,crm_llamadas,crm_grabaciones,pantallas,metricas_closing,contratos,calendarios}',
  '{conv_closer,crm_llamadas,crm_grabaciones,calendarios}', 'closer', true, 1 from public.mkt_empresas
on conflict (empresa_id, clave) do update set revisa = true, funcion = coalesce(public.mkt_puestos.funcion, 'closer');

-- ═════ 3. WhatsApp ═════
/** Para qué es el número de una persona: lo de su puesto (funcion) y, si no tiene, el primer apartado de conversaciones que vea. */
create or replace function public.mkt_wa_uso_de(eid uuid, equipo uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p.funcion = 'closer' then 'closer'
    when p.funcion = 'coach' then 'soporte'
    when p.funcion = 'setter' or mi.rol = 'admin' or 'conversaciones' = any(a.ap) then 'setting'
    when 'conv_closer' = any(a.ap) then 'closer'
    when 'soporte' = any(a.ap) then 'soporte'
  end
  from mkt_equipo e join mkt_miembros mi on mi.user_id = e.user_id and mi.empresa_id = e.empresa_id
  left join mkt_puestos p on p.empresa_id = eid and p.clave = mi.puesto
  cross join lateral (select case when coalesce(cardinality(mi.apartados), 0) > 0 then mi.apartados
    when p.id is not null then p.apartados
    when mi.rol <> 'lector' then array['conversaciones', 'conv_closer', 'soporte'] else '{}'::text[] end ap) a
  where e.id = equipo and e.empresa_id = eid;
$$;

/** Los números de empresa a los que da acceso un puesto: estos sí, los demás no. No toca funciones ni personas. */
create or replace function public.mkt_puesto_numeros(eid uuid, p_puesto text, p_numeros text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not mkt_es_admin(eid) then raise exception 'Solo un administrador puede cambiar los números'; end if;
  if not exists (select 1 from mkt_puestos where empresa_id = eid and clave = p_puesto) then raise exception 'Ese puesto ya no existe'; end if;
  update mkt_wa_numero_cfg set puestos = array_remove(puestos, p_puesto), updated_at = now()
   where empresa_id = eid and p_puesto = any(puestos) and not (numero = any(coalesce(p_numeros, '{}')));
  insert into mkt_wa_numero_cfg (empresa_id, numero, puestos)
  select eid, c.herramienta, array[p_puesto] from mkt_credenciales_cifradas c
   where c.empresa_id = eid and c.herramienta like 'wa\_%' and c.herramienta = any(p_numeros) and coalesce(c.datos->>'equipo_id', '') = ''
  on conflict (empresa_id, numero) do update set puestos = mkt_wa_numero_cfg.puestos || p_puesto, updated_at = now()
   where not (p_puesto = any(mkt_wa_numero_cfg.puestos));
end $$;
revoke all on function public.mkt_puesto_numeros(uuid, text, text[]) from public, anon;
grant execute on function public.mkt_puesto_numeros(uuid, text, text[]) to authenticated;

-- ═════ 4. Reglas de cada tabla: cambia algo quien edita su apartado ═════
do $$
declare
  chats constant text := 'crm_todos,crm_setting,crm_llamadas,crm_clientes,conversaciones,conv_closer,soporte,formularios';
  mapa constant jsonb := jsonb_build_array(  -- la primera que encaja
    jsonb_build_array('^mkt_agendas$', 'calendarios,embudos'),
    jsonb_build_array('^mkt_(citas|atribucion_reglas|formularios|flujo_ejec|equipo|repescas)$', 'calendarios'),
    jsonb_build_array('^mkt_anuncios$', 'anuncios,embudos'),
    jsonb_build_array('^mkt_(cl|nutri)_', 'clientes'),
    jsonb_build_array('^mkt_com_campanas$', 'comunidades,embudos'),
    jsonb_build_array('^mkt_com_', 'comunidades'),
    jsonb_build_array('^mkt_conexiones$', 'conexiones'),
    jsonb_build_array('^mkt_(ctr_.*|onb_.*|ofertas|oferta_formas|productos)$', 'productos'),
    jsonb_build_array('^mkt_em_secuencias$', 'emails,embudos'),
    jsonb_build_array('^mkt_em_', 'emails'),
    jsonb_build_array('^mkt_embudo_ediciones$', 'embudos,calendarios,conv_closer'),
    jsonb_build_array('^mkt_embudo', 'embudos'),
    jsonb_build_array('^mkt_(enlaces|fp_docs)$', 'instagram,embudos'),
    jsonb_build_array('^mkt_(piezas|lead_magnets|lm_.*)$', 'instagram'),
    jsonb_build_array('^mkt_fin_', 'finanzas'),
    jsonb_build_array('^mkt_frm_formularios$', 'formularios,calendarios'),
    jsonb_build_array('^mkt_frm_', 'formularios'),
    jsonb_build_array('^mkt_(grabaciones|llamada_tipos)$', 'crm_grabaciones,calendarios,formularios,crm_llamadas,crm_clientes'),
    jsonb_build_array('^mkt_lan_', 'landings'),
    jsonb_build_array('^mkt_personas$', chats),
    jsonb_build_array('^mkt_sala', 'salas'),
    jsonb_build_array('^mkt_sis_evaluaciones$', 'sistemas,crm_grabaciones,formularios'));
  r record; aps text; de constant text := 'mkt_es_miembro(empresa_id, true)'; a text;
begin
  for r in select tablename, policyname, qual, with_check from pg_policies
    where schemaname = 'public' and tablename like 'mkt\_%' and cmd <> 'SELECT' and strpos(coalesce(qual, '') || coalesce(with_check, ''), de) > 0
  loop
    if r.tablename = 'mkt_metricas_cfg' then
      a := 'mkt_edita(empresa_id, array[''metricas_'' || panel])';
    else
      select m->>1 into aps from jsonb_array_elements(mapa) with ordinality x(m, n) where r.tablename ~ (m->>0) order by n limit 1;
      if not found then raise notice 'Sin apartado: %', r.tablename; continue; end if;
      a := format('mkt_edita(empresa_id, %L::text[])', '{' || aps || '}');
    end if;
    execute format('alter policy %I on public.%I', r.policyname, r.tablename)
      || case when r.qual is not null then ' using (' || replace(r.qual, de, a) || ')' else '' end
      || case when r.with_check is not null then ' with check (' || replace(r.with_check, de, a) || ')' else '' end;
  end loop;
end $$;

-- ═════ 5. Funciones de cada apartado: lo mismo ═════
do $$
declare
  chats constant text := 'crm_todos,crm_setting,crm_llamadas,crm_clientes,conversaciones,conv_closer,soporte,formularios';
  mapa constant jsonb := jsonb_build_array(
    jsonb_build_array('^mkt_(anclar|nota|persona_origen|seguimiento|unir_personas|wa_grupo_guardar)$', chats),
    jsonb_build_array('^mkt_cli_org_editor$', 'clientes'),
    jsonb_build_array('^mkt_(closer_guardar|repesca_marcar|repesca_cfg_guardar)$', 'calendarios'),
    jsonb_build_array('^mkt_cobro_cfg_guardar$', 'productos'),
    jsonb_build_array('^mkt_(compra_crear|compra_puede|pagos_ve)$', 'crm_todos,crm_setting,crm_llamadas,crm_clientes,conv_closer,calendarios,productos,finanzas'),
    jsonb_build_array('^mkt_com_(duplicar|generar_secuencia)$', 'comunidades'),
    jsonb_build_array('^mkt_em_', 'emails'),
    jsonb_build_array('^mkt_(embudo_lanzar|lanz_crear|lanz_mover|lanz_var)$', 'embudos'),
    jsonb_build_array('^mkt_fin_', 'finanzas'),
    jsonb_build_array('^mkt_guardar_(listas|plan|perfil_cfg|seguidores_reel)$', 'instagram'),
    jsonb_build_array('^mkt_sis_puede$', 'sistemas'),
    jsonb_build_array('^mkt_revisor_de$', ''));
  r record; aps text; d text; n text;
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.prokind = 'f' and p.proname like 'mkt\_%' loop
    select m->>1 into aps from jsonb_array_elements(mapa) with ordinality x(m, i) where r.proname ~ (m->>0) order by i limit 1;
    if not found then continue; end if;
    d := pg_get_functiondef(r.oid);
    if r.proname = 'mkt_revisor_de' then
      n := replace(d, 'm.puesto = ''head_closer''', 'exists (select 1 from mkt_puestos p where p.empresa_id = eid and p.clave = m.puesto and p.revisa)');
    else
      n := regexp_replace(d, 'mkt_es_miembro\(([a-z_.]+), true\)', format('mkt_edita(\1, %L::text[])', '{' || aps || '}'), 'g');
      n := replace(n, 'not exists (select 1 from mkt_miembros where empresa_id = eid and user_id = auth.uid() and rol in (''admin'',''editor''))', format('not mkt_edita(eid, %L::text[])', '{' || aps || '}'));
    end if;
    if n <> d then execute n; end if;
  end loop;
end $$;
