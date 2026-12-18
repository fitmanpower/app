-- Calendarios de contratación: formulario de preselección asociado y enlace reserva ↔ respuesta del candidato.
alter table mkt_agendas add column if not exists frm_preseleccion_id uuid references mkt_frm_formularios(id) on delete set null;
alter table mkt_citas add column if not exists candidato_respuesta_id uuid references mkt_frm_respuestas(id) on delete set null;
