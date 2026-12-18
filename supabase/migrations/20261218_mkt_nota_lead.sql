-- Nota de lead que aprende de los compradores.
-- Para cada reserva se mira, en las llamadas ya hechas de ese calendario (último año), cuántos de los que dieron cada
-- respuesta acabaron comprando (cerrada) frente a la media. La nota (0–10, 5 = como la media) suma lo que pesa cada
-- respuesta del lead, y la frase explica por qué. Con menos de 10 llamadas hechas aún no hay nota («aprendiendo»).
-- Sirve también para el reparto «Por cualificación» (Personal › criterio «nota»).
alter table public.mkt_citas add column if not exists nota_lead numeric;
alter table public.mkt_citas add column if not exists nota_frase text;

create or replace function public.mkt_nota_lead_calc(aid uuid, resp jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  n int; c int; p numeric; tot numeric := 0; f record; pos text[] := '{}'; neg text[] := '{}'; nota numeric;
begin
  select count(*), count(*) filter (where estado = 'cerrada') into n, c
  from mkt_citas where agenda_id = aid and estado in ('cerrada', 'no_cerrada', 'realizada', 'realizada_no_cualifica') and created_at > now() - interval '365 days';
  if n < 10 then
    return jsonb_build_object('nota', null, 'n', n, 'compras', c, 'frase', 'Aprendiendo: hacen falta 10 llamadas hechas en este calendario para poner nota (hay ' || n || ').');
  end if;
  p := (c + 1.0) / (n + 2);
  for f in
    with h as (
      select estado = 'cerrada' compra, respuestas from mkt_citas
      where agenda_id = aid and estado in ('cerrada', 'no_cerrada', 'realizada', 'realizada_no_cualifica') and created_at > now() - interval '365 days' and jsonb_typeof(respuestas) = 'array'
    ), v as (
      select h.compra, r->>'titulo' t, lower(trim(x)) val
      from h, jsonb_array_elements(h.respuestas) r,
        lateral jsonb_array_elements_text(case when jsonb_typeof(r->'valor') = 'array' then r->'valor' else jsonb_build_array(r->'valor') end) x
      where length(x) between 1 and 80
    ), st as (
      select t, val, count(*) nv, count(*) filter (where compra) cv from v group by 1, 2 having count(*) >= 3
    ), l as (
      select distinct r->>'titulo' t, lower(trim(x)) val, trim(x) orig
      from jsonb_array_elements(case when jsonb_typeof(resp) = 'array' then resp else '[]'::jsonb end) r,
        lateral jsonb_array_elements_text(case when jsonb_typeof(r->'valor') = 'array' then r->'valor' else jsonb_build_array(r->'valor') end) x
      where length(x) between 1 and 80
    )
    select l.t, l.orig, st.nv, st.cv, ln(((st.cv + 2 * p) / (st.nv + 2)) / p) lift
    from l join st on st.t = l.t and st.val = l.val
    order by abs(ln(((st.cv + 2 * p) / (st.nv + 2)) / p)) desc
  loop
    tot := tot + f.lift;
    if f.lift >= ln(1.25) and array_length(pos, 1) is distinct from 2 then
      pos := pos || format('«%s: %s» (compran %s %% de %s)', f.t, f.orig, round(100.0 * f.cv / f.nv), f.nv);
    elsif f.lift <= -ln(1.25) and array_length(neg, 1) is distinct from 2 then
      neg := neg || format('«%s: %s» (compran %s %% de %s)', f.t, f.orig, round(100.0 * f.cv / f.nv), f.nv);
    end if;
  end loop;
  nota := greatest(0, least(10, round(5 + 2.5 * tot / ln(2.0), 1)));
  return jsonb_build_object('nota', nota, 'n', n, 'compras', c, 'frase',
    case when array_length(pos, 1) is null and array_length(neg, 1) is null
      then format('Sus respuestas no se distinguen de la media (compra el %s %% de %s llamadas).', round(100.0 * c / n), n)
      else concat_ws(' ',
        case when array_length(pos, 1) > 0 then '👍 Se parece a los que compran: ' || array_to_string(pos, ', ') || '.' end,
        case when array_length(neg, 1) > 0 then '👎 Resta: ' || array_to_string(neg, ', ') || '.' end,
        format('Media: compra el %s %%.', round(100.0 * c / n)))
    end);
end $$;
revoke all on function public.mkt_nota_lead_calc(uuid, jsonb) from public, anon;
grant execute on function public.mkt_nota_lead_calc(uuid, jsonb) to authenticated;
