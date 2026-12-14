-- Apariencia de la página de reserva de cada calendario: logo, color principal y aviso arriba.
alter table public.mkt_agendas add column if not exists apariencia jsonb not null default '{}'::jsonb;

-- Logos de calendarios: los sube quien puede editar la empresa, en mkt-portadas/agendas/<empresa_id>/…
create policy "mkt agendas subir logo" on storage.objects for insert to authenticated
  with check (bucket_id = 'mkt-portadas' and (storage.foldername(name))[1] = 'agendas'
    and public.mkt_es_miembro(((storage.foldername(name))[2])::uuid, true));
create policy "mkt agendas cambiar logo" on storage.objects for update to authenticated
  using (bucket_id = 'mkt-portadas' and (storage.foldername(name))[1] = 'agendas'
    and public.mkt_es_miembro(((storage.foldername(name))[2])::uuid, true));
