-- Formularios propios: evaluación con IA según la scorecard del formulario (criterios, notas, resumen y recomendación).
alter table public.mkt_frm_respuestas add column if not exists ia jsonb;
comment on column public.mkt_frm_respuestas.ia is 'Evaluación con IA (scorecard): {at, modelo, total, max, criterios[{id,nombre,puntos,max,porque}], resumen, fuertes[], flojos[], recomendacion avanzar|dudas|descartar}';
