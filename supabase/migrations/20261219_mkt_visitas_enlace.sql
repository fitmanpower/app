-- Métricas por enlace de reserva: las visitas y las horas elegidas se cuentan por calendario, día y enlace ('' = el principal).
alter table public.mkt_agenda_visitas add column if not exists enlace text not null default '';
alter table public.mkt_agenda_visitas drop constraint if exists mkt_agenda_visitas_pkey;
alter table public.mkt_agenda_visitas add primary key (agenda_id, dia, enlace);

drop function if exists public.mkt_agenda_contar(uuid, text);
create or replace function public.mkt_agenda_contar(aid uuid, que text, enl text default '') returns void language sql security definer set search_path = public as $$
  insert into mkt_agenda_visitas (agenda_id, dia, enlace, visitas, horas)
  values (aid, (now() at time zone 'Europe/Madrid')::date, coalesce(enl, ''), (que = 'visita')::int, (que = 'hora')::int)
  on conflict (agenda_id, dia, enlace) do update set visitas = mkt_agenda_visitas.visitas + excluded.visitas, horas = mkt_agenda_visitas.horas + excluded.horas;
$$;
revoke all on function public.mkt_agenda_contar(uuid, text, text) from public, anon, authenticated;
