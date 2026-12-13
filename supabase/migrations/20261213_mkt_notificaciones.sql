-- Notificaciones configurables por calendario + enlace del lead para cambiar/cancelar + cola de avisos por cambios.
alter table public.mkt_agendas add column if not exists notificaciones jsonb;
alter table public.mkt_citas add column if not exists token uuid not null default gen_random_uuid();
alter table public.mkt_citas add column if not exists zona text;
alter table public.mkt_citas add column if not exists historial jsonb not null default '[]';
create unique index if not exists mkt_citas_token_key on public.mkt_citas(token);

create table if not exists public.mkt_avisos_cola (
  id bigint generated always as identity primary key,
  empresa_id uuid not null,
  cita_id uuid not null references public.mkt_citas(id) on delete cascade,
  momento text not null,           -- cancelada | reagendada | no_asiste
  datos jsonb not null default '{}', -- antes (hora anterior), motivo, por
  created_at timestamptz not null default now(),
  procesado_at timestamptz
);
create index if not exists mkt_avisos_cola_pend on public.mkt_avisos_cola(created_at) where procesado_at is null;
alter table public.mkt_avisos_cola enable row level security; -- solo service role

-- Cualquier cambio (desde la app, desde Google o por el propio lead) deja su aviso en la cola.
create or replace function public.mkt_citas_avisos() returns trigger language plpgsql security definer set search_path = public as $$
declare
  activas text[] := array['agendada','pendiente_setteo','confirmada'];
  ult jsonb := case when new.historial is distinct from old.historial then new.historial->-1 else null end;
  d jsonb := jsonb_build_object('motivo', ult->>'motivo', 'por', coalesce(ult->>'por', 'equipo'));
begin
  if new.estado = 'cancelada' and old.estado = any(activas) then
    insert into mkt_avisos_cola(empresa_id, cita_id, momento, datos) values (new.empresa_id, new.id, 'cancelada', d);
  elsif new.estado = 'no_asiste' and old.estado is distinct from 'no_asiste' then
    insert into mkt_avisos_cola(empresa_id, cita_id, momento, datos) values (new.empresa_id, new.id, 'no_asiste', d);
  elsif new.inicio is distinct from old.inicio and new.estado = any(activas) then
    insert into mkt_avisos_cola(empresa_id, cita_id, momento, datos) values (new.empresa_id, new.id, 'reagendada', d || jsonb_build_object('antes', old.inicio));
  end if;
  return new;
end $$;
drop trigger if exists mkt_citas_avisos on public.mkt_citas;
create trigger mkt_citas_avisos after update of estado, inicio on public.mkt_citas for each row execute function public.mkt_citas_avisos();

-- Teléfono (WhatsApp) de cada persona del equipo, para avisos «desde el número del closer» o al closer.
alter table public.mkt_equipo add column if not exists telefono text;

-- Los avisos por cambios salen en ~1 minuto (antes, cron cada 5).
select cron.alter_job(jobid, schedule := '* * * * *') from cron.job where jobname = 'mkt-agenda-recordatorios';
