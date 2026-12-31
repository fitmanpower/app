import assert from "node:assert/strict";
import test from "node:test";
import { cambiosVenta, type CitaVenta } from "../../supabase/functions/mkt-grabaciones/venta.ts";

const cita = (x: Partial<CitaVenta> = {}): CitaVenta => ({ id: "1", estado: "realizada", inicio: "2027-01-07T17:00:00Z", fup_at: null, tipo_lead: null, oferta_id: null, pago_metodo: null, contratado: null, recolectado: null,
  resultado_motivo: null, notas_closer: [], historial: [], coach: null, inicio_programa: null, tiempo_extra: null, notas_coach: null, comision: null,
  ofertas: [{ id: "o1", nombre: "Programa 6 meses", precio: 1200, comision_pct: 10 }], tipos: ["Low ticket"], coaches: ["Ana López", "Ana Ruiz", "Marta Gil"], ...x });
const compra = { estado: "cerrada", programa: "programa 6 meses", forma_pago: "3 plazos", importe: "400", coach: "Marta", inicio: "2027-01-11", tiempo_extra: "+2 semanas", notas_coach: "Trabaja a turnos." };

test("sin resultado: pone el de la grabación y todos los datos de la venta", () => {
  const { cambios } = cambiosVenta(cita(), compra)!;
  assert.ok(cambios.resultado_at); delete cambios.resultado_at;
  assert.deepEqual(cambios, { estado: "cerrada", oferta_id: "o1", pago_metodo: "3 plazos", contratado: 1200, comision: 120, recolectado: 400, coach: "Marta Gil", inicio_programa: "2027-01-11", tiempo_extra: "+2 semanas", notas_coach: "Trabaja a turnos." });
});
test("con resultado del closer: no lo cambia, solo completa lo vacío y no toca el dinero apuntado", () => {
  const { estado, cambios } = cambiosVenta(cita({ estado: "cerrada", contratado: 1000, recolectado: 1000, coach: "Ana Ruiz" }), compra)!;
  assert.equal(estado, "cerrada");
  assert.deepEqual(cambios, { inicio_programa: "2027-01-11", tiempo_extra: "+2 semanas", notas_coach: "Trabaja a turnos." });
  assert.equal(cambiosVenta(cita({ estado: "no_cerrada" }), compra), null, "la IA entendió otro final: no se mezcla");
  assert.equal(cambiosVenta(cita({ estado: "cancelada" }), compra), null);
});
test("follow-up y no cerrada: completa día, motivo y tipo de lead", () => {
  assert.deepEqual(cambiosVenta(cita({ estado: "en_fup" }), { estado: "en_fup", fup: "2027-01-12", tipo_lead: "low ticket" })!.cambios, { fup_at: "2027-01-12T08:00:00Z", tipo_lead: "Low ticket" });
  assert.deepEqual(cambiosVenta(cita({ estado: "no_cerrada", tipo_lead: "Otro" }), { estado: "no_cerrada", motivo: "Es caro", tipo_lead: "Low ticket" })!.cambios, { resultado_motivo: "Es caro" });
});
test("lo dudoso se deja vacío: dos coaches con el mismo nombre, inicio que no es lunes o textos «null»", () => {
  const { cambios } = cambiosVenta(cita(), { estado: "cerrada", coach: "Ana", inicio: "2027-01-13", tiempo_extra: "null", notas_coach: null })!;
  for (const k of ["coach", "inicio_programa", "tiempo_extra", "notas_coach", "contratado"]) assert.ok(!(k in cambios), k);
  assert.equal(cambiosVenta(cita(), { estado: null }), null);
});
