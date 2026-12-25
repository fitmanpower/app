-- Llamadas de venta (antes Prellamadas): tiempo extra de programa al cerrar (p. ej. «+2 semanas»).
-- Solo añade una columna vacía a mkt_citas y vuelve a crear la función de guardar con ese campo: no cambia ni borra nada guardado.
alter table public.mkt_citas add column if not exists tiempo_extra text;

-- Guardar desde Llamadas de venta: igual que antes + tiempo extra de programa.
create or replace function public.mkt_closer_guardar(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.mkt_citas;
  quien text;
  r jsonb;
begin
  select * into c from public.mkt_citas where id = p_id;
  if c.id is null then raise exception 'Llamada no encontrada'; end if;
  if not (mkt_es_miembro(c.empresa_id, true) or mkt_closer_ve(c.empresa_id, c.equipo_id)) then
    raise exception 'No puedes cambiar esta llamada';
  end if;
  if p ? 'estado' and not ((p->>'estado') = any (mkt_estados_cita())) then
    raise exception 'Estado no válido';
  end if;

  update public.mkt_citas set
    estado           = case when p ? 'estado' then p->>'estado' else estado end,
    resultado_motivo = case when p ? 'resultado_motivo' then nullif(p->>'resultado_motivo','') else resultado_motivo end,
    resultado_at     = case when p ? 'estado' and (p->>'estado') is distinct from estado and mkt_estado_hecha(p->>'estado') then now() else resultado_at end,
    fup_at           = case when p ? 'fup_at' then nullif(p->>'fup_at','')::timestamptz else fup_at end,
    freno            = case when p ? 'freno' then nullif(p->>'freno','') else freno end,
    oferta_id        = case when p ? 'oferta_id' then nullif(p->>'oferta_id','')::uuid else oferta_id end,
    pago_metodo      = case when p ? 'pago_metodo' then nullif(p->>'pago_metodo','') else pago_metodo end,
    contratado       = case when p ? 'contratado' then nullif(p->>'contratado','')::numeric else contratado end,
    recolectado      = case when p ? 'recolectado' then nullif(p->>'recolectado','')::numeric else recolectado end,
    comision         = case when p ? 'comision' then nullif(p->>'comision','')::numeric else comision end,
    inicio_programa  = case when p ? 'inicio_programa' then nullif(p->>'inicio_programa','')::date else inicio_programa end,
    coach            = case when p ? 'coach' then nullif(p->>'coach','') else coach end,
    pago_ok          = case when p ? 'pago_ok' and mkt_es_miembro(c.empresa_id, true) then coalesce((p->>'pago_ok')::boolean, false) else pago_ok end,
    grupo_wa         = case when p ? 'grupo_wa' and mkt_es_miembro(c.empresa_id, true) then coalesce((p->>'grupo_wa')::boolean, false) else grupo_wa end,
    notas_coach      = case when p ? 'notas_coach' then nullif(p->>'notas_coach','') else notas_coach end,
    tipo_lead        = case when p ? 'tipo_lead' then nullif(trim(p->>'tipo_lead'),'') else tipo_lead end,
    tiempo_extra     = case when p ? 'tiempo_extra' then nullif(trim(p->>'tiempo_extra'),'') else tiempo_extra end,
    updated_at       = now()
  where id = p_id;

  if coalesce(trim(p->>'nota_nueva'), '') <> '' then
    select coalesce(e.nombre, u.email) into quien
      from auth.users u left join public.mkt_equipo e on e.user_id = u.id and e.empresa_id = c.empresa_id
      where u.id = auth.uid() limit 1;
    update public.mkt_citas
      set notas_closer = coalesce(notas_closer, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('t', now(), 'quien', quien, 'texto', trim(p->>'nota_nueva')))
      where id = p_id;
  end if;

  select to_jsonb(x) into r from public.mkt_citas x where x.id = p_id;
  return r;
end $$;
grant execute on function public.mkt_closer_guardar(uuid, jsonb) to authenticated;
