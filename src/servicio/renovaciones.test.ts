import assert from "node:assert/strict";
import { test } from "node:test";
import { calcular, leerDur, programas, textoQuedan, type Fila } from "./renovaciones.ts";

const F = (x: Partial<Fila>): Fila => ({ cliente_id: "c", nombre: "Ana", coach: null, suya: null, traspaso: false, ant_inicio: null, ant_semanas: null, ant_pausa: null, plan: null, semana0: null, semanas: null, nota: null, ajustado: null, compras: [], contratos: [], ...x });
const C = (fecha: string, duracion: string | null) => ({ id: fecha, programa: "P", fecha, duracion });
const hoy = "2026-12-29";

test("duraciones escritas de varias formas", () => {
  assert.deepEqual(leerDur("24 semanas"), { meses: 0, dias: 168 });
  assert.deepEqual(leerDur("6 meses y 2 semanas"), { meses: 6, dias: 14 });
  assert.deepEqual(leerDur("1 año"), { meses: 12, dias: 0 });
  assert.equal(leerDur("Sin comentarios"), null);
});
test("cuenta desde la semana 0, no desde la firma", () => {
  const r = calcular(F({ plan: "2026-09-16", contratos: [C("2026-09-01", "24 semanas")] }), hoy);
  assert.deepEqual([r.l0, r.fin, r.semana, r.total, r.fuente], ["2026-09-14", "2027-02-28", 15, 24, "contrato"]);
});
test("sin planificar no cuenta, aunque haya firmado", () => {
  const r = calcular(F({ contratos: [C("2026-09-01", "24 semanas")] }), hoy);
  assert.deepEqual([r.estado, r.fin], ["sin0", null]);
});
test("un contrato corregido no suma; una renovación sí, seguida a la anterior", () => {
  assert.equal(programas(F({ contratos: [C("2026-06-01", "24 semanas"), C("2026-06-05", "26 semanas")] })).length, 1);
  const r = calcular(F({ plan: "2026-06-01", contratos: [C("2026-05-25", "24 semanas")], compras: [{ programa: "R", fecha: "2026-10-20", meses: 6, extra: null }] }), hoy);
  assert.equal(r.fin, "2027-05-15"); // 24 semanas hasta el 15-nov y 6 meses desde el 16
});
test("mes de prueba y luego 6 meses son dos programas", () => {
  const v = (fecha: string, meses: number) => ({ programa: "V", fecha, meses, extra: null });
  assert.equal(calcular(F({ plan: "2026-10-05", compras: [v("2026-10-05", 1), v("2026-10-20", 6)] }), hoy).fin, "2027-05-04");
});
test("renovación después de haber acabado: desde su fecha", () => {
  const r = calcular(F({ plan: "2026-01-05", contratos: [C("2026-01-02", "12 semanas"), C("2026-10-07", "12 semanas")] }), hoy);
  assert.equal(r.fin, "2026-12-27"); assert.equal(r.estado, "vencida");
});
test("app anterior: vale lo que acabe más tarde, con sus pausas", () => {
  const a = calcular(F({ ant_inicio: "2026-01-05", ant_semanas: 76, contratos: [C("2026-01-02", "24 semanas")] }), hoy);
  assert.deepEqual([a.total, a.fuente], [76, "anterior"]);
  const b = calcular(F({ ant_inicio: "2026-08-03", ant_semanas: 24, ant_pausa: 14, contratos: [C("2026-07-30", "24 semanas")] }), hoy);
  assert.deepEqual([b.total, b.fuente], [26, "contrato"]);
});
test("vino de fuera ya empezada: su primera planificación aquí no es la semana 0", () => {
  assert.equal(calcular(F({ traspaso: true, plan: "2026-11-30", contratos: [C("2026-05-01", "24 semanas")] }), hoy).estado, "sin0");
});
test("lo puesto a mano manda, y una venta posterior se suma", () => {
  const f = { semana0: "2026-07-06", semanas: 26, ajustado: "2026-12-01", ant_inicio: "2026-01-05", ant_semanas: 100, contratos: [C("2026-07-01", "24 semanas")] };
  assert.equal(calcular(F(f), hoy).fin, "2027-01-03");
  assert.equal(calcular(F({ ...f, compras: [{ programa: "R", fecha: "2026-12-20", meses: 1, extra: null }] }), hoy).fin, "2027-02-03");
});
test("textos", () => { assert.deepEqual([textoQuedan(0), textoQuedan(1), textoQuedan(20), textoQuedan(-30)], ["Acaba hoy", "1 día", "2 semanas", "Acabó hace 4 semanas"]); });
