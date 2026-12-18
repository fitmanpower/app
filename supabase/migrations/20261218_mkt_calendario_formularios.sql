-- Calendarios con formularios del apartado Formularios (un solo motor).
--  · mkt_agendas.frm_id: el formulario (mkt_frm_formularios) que rellena el lead al reservar. Si es null, sigue el formulario antiguo (formulario_id).
--  · mkt_agendas.pasos: orden de los pasos de la reserva: calendario, contacto y preguntas (p. ej. {contacto,calendario,preguntas}).
--  · mkt_frm_formularios.agenda_id: formulario creado solo para ese calendario (no se ofrece en los demás).
--  · mkt_frm_respuestas.agenda_id / paso / cita_id: de qué calendario viene, hasta qué paso llegó y la llamada que reservó (embudo y repesca).
--  · mkt_agendas.prellamada: qué se hace según la cualificación (de momento: si no cualifica). Crecerá con el apartado Prellamada.
--  · mkt_agenda_visitas: visitas a la página de reserva y horas elegidas por día (arriba del embudo).
--  · mkt_citas.cualificacion: cualifica, setteo (requiere setteo) o no_cualifica; frm_respuesta_id enlaza con sus respuestas.

alter table public.mkt_agendas
  add column if not exists frm_id uuid references public.mkt_frm_formularios(id) on delete set null,
  add column if not exists pasos text[] not null default '{calendario,contacto,preguntas}',
  add column if not exists prellamada jsonb not null default '{}'::jsonb;  -- qué pasa según la cualificación (no_cualifica: avisar|cancelar|bloquear…)
alter table public.mkt_agendas drop constraint if exists mkt_agendas_pasos_check;
alter table public.mkt_agendas add constraint mkt_agendas_pasos_check
  check (pasos <@ array['calendario', 'contacto', 'preguntas']::text[] and cardinality(pasos) = 3);

alter table public.mkt_frm_formularios
  add column if not exists agenda_id uuid references public.mkt_agendas(id) on delete set null;

alter table public.mkt_frm_respuestas
  add column if not exists agenda_id uuid references public.mkt_agendas(id) on delete set null,
  add column if not exists paso text check (paso in ('calendario', 'contacto', 'preguntas', 'reservada')),
  add column if not exists cita_id uuid references public.mkt_citas(id) on delete set null;
create index if not exists mkt_frm_respuestas_agenda on public.mkt_frm_respuestas (agenda_id, created_at desc) where agenda_id is not null;

alter table public.mkt_citas
  add column if not exists cualificacion text check (cualificacion in ('cualifica', 'setteo', 'no_cualifica')),
  add column if not exists frm_respuesta_id uuid references public.mkt_frm_respuestas(id) on delete set null;

-- Contador por día: visitas a la página de reserva y veces que se elige hora (lo suma la función mkt-agenda).
create table if not exists public.mkt_agenda_visitas (
  agenda_id uuid not null references public.mkt_agendas(id) on delete cascade,
  dia date not null,
  visitas int not null default 0,
  horas int not null default 0,
  primary key (agenda_id, dia)
);
alter table public.mkt_agenda_visitas enable row level security;
drop policy if exists leer on public.mkt_agenda_visitas;
create policy leer on public.mkt_agenda_visitas for select to authenticated
  using (exists (select 1 from public.mkt_agendas a where a.id = agenda_id and public.mkt_es_miembro(a.empresa_id)));

create or replace function public.mkt_agenda_contar(aid uuid, que text) returns void language sql security definer set search_path = public as $$
  insert into mkt_agenda_visitas (agenda_id, dia, visitas, horas)
  values (aid, (now() at time zone 'Europe/Madrid')::date, (que = 'visita')::int, (que = 'hora')::int)
  on conflict (agenda_id, dia) do update set visitas = mkt_agenda_visitas.visitas + excluded.visitas, horas = mkt_agenda_visitas.horas + excluded.horas;
$$;
revoke all on function public.mkt_agenda_contar(uuid, text) from public, anon, authenticated;
