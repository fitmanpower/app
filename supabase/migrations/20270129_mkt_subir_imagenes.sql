-- Permiso para subir al almacén público mkt-portadas desde Onboarding, Sistemas y las automatizaciones de Calendarios: <apartado>/<empresa_id>/…
-- Estaba solo para «agendas» y «landings». Sube quien puede editar la empresa, igual que en esos dos.
drop policy if exists "mkt portadas subir" on storage.objects;
create policy "mkt portadas subir" on storage.objects for insert to authenticated
  with check (case when bucket_id = 'mkt-portadas' and (storage.foldername(name))[1] in ('onboarding', 'sistemas', 'flujos')
      and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then public.mkt_es_miembro(((storage.foldername(name))[2])::uuid, true) else false end);
