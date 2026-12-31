import assert from "node:assert/strict";
import { test } from "node:test";
import { calcular, empieza, enMarcha, leerDur, programas, textoQuedan, type Fila } from "./renovaciones.ts";

const F = (x: Partial<Fila>): Fila => ({ cliente_id: "c", nombre: "Ana", coach: null, suya: null, traspaso: false, ant_inicio: null, ant_semanas: null, ant_pausa: null, plan: null, semana0: null, semanas: null, nota: null, ajustado: null, compras: [], contratos: [], ...x });
const C = (fecha: string, duracion: string | null) => ({ id: fecha, programa: "P", fecha, duracion });
const hoy = "2026-12-29";

test("duraciones escritas de varias formas", () => {
  assert.deepEqual(leerDur("24 semanas"), { semanas: 24, dias: 0 });
  assert.deepEqual(leerDur("6 meses y 2 semanas"), { semanas: 24, dias: 14 });
  assert.deepEqual(leerDur("1 año"), { semanas: 52, dias: 0 });
  assert.equal(leerDur("Sin comentarios"), null);
});
test("semanas en total, con la semana 0: mes de prueba 5, 3 meses 13, 6 meses 25 y anual 52", () => {
  const total = (d: string) => calcular(F({ plan: "2026-09-14", contratos: [C("2026-09-10", d)] }), hoy).total;
  assert.deepEqual(["1 mes", "3 meses", "6 meses", "12 meses"].map(total), [5, 13, 25, 52]);
  assert.deepEqual(["4 semanas", "12 semanas", "24 semanas", "25 semanas", "17 semanas", "52 semanas"].map(total), [5, 13, 25, 25, 17, 52]);
  assert.equal(calcular(F({ plan: "2026-09-14", compras: [{ programa: "V", fecha: "2026-09-10", meses: 6, extra: "+2 semanas" }] }), hoy).total, 27);
});
test("cuenta desde la semana 0, no desde la firma", () => {
  const r = calcular(F({ plan: "2026-09-16", contratos: [C("2026-09-01", "24 semanas")] }), hoy);
  assert.deepEqual([r.l0, r.fin, r.semana, r.total, r.fuente], ["2026-09-14", "2027-03-07", 15, 25, "contrato"]);
});
test("sin planificar no cuenta, aunque haya firmado", () => {
  const r = calcular(F({ contratos: [C("2026-09-01", "24 semanas")] }), hoy);
  assert.deepEqual([r.estado, r.fin], ["sin0", null]);
});
test("un contrato corregido no suma; una renovación sí, seguida a la anterior", () => {
  assert.equal(programas(F({ contratos: [C("2026-06-01", "24 semanas"), C("2026-06-05", "26 semanas")] })).length, 1);
  const r = calcular(F({ plan: "2026-06-01", contratos: [C("2026-05-25", "24 semanas")], compras: [{ programa: "R", fecha: "2026-10-20", meses: 6, extra: null }] }), hoy);
  assert.equal(r.fin, "2027-05-09"); // 25 semanas hasta el 22-nov y otras 24, ya sin semana 0
});
test("mes de prueba y luego 6 meses son dos programas", () => {
  const v = (fecha: string, meses: number) => ({ programa: "V", fecha, meses, extra: null });
  assert.equal(calcular(F({ plan: "2026-10-05", compras: [v("2026-10-05", 1), v("2026-10-20", 6)] }), hoy).total, 5 + 24);
});
test("renovación después de haber acabado: desde su fecha", () => {
  const r = calcular(F({ plan: "2026-01-05", contratos: [C("2026-01-02", "12 semanas"), C("2026-10-07", "12 semanas")] }), hoy);
  assert.equal(r.fin, "2026-12-27"); assert.equal(r.estado, "vencida");
});
test("app anterior: vale lo que acabe más tarde, con sus pausas", () => {
  const a = calcular(F({ ant_inicio: "2026-01-05", ant_semanas: 76, contratos: [C("2026-01-02", "24 semanas")] }), hoy);
  assert.deepEqual([a.l0, a.total, a.fuente], ["2025-12-29", 77, "anterior"]); // guarda la semana 1: la 0 es la de antes
  const b = calcular(F({ ant_inicio: "2026-08-03", ant_semanas: 24, ant_pausa: 14, contratos: [C("2026-07-30", "24 semanas")] }), hoy);
  assert.deepEqual([b.total, b.fuente], [27, "contrato"]);
});
test("vino de fuera ya empezada: su primera planificación aquí no es la semana 0", () => {
  assert.equal(calcular(F({ traspaso: true, plan: "2026-11-30", contratos: [C("2026-05-01", "24 semanas")] }), hoy).estado, "sin0");
});
test("lo puesto a mano manda, y una venta posterior se suma", () => {
  const f = { semana0: "2026-07-06", semanas: 26, ajustado: "2026-12-01", ant_inicio: "2026-01-05", ant_semanas: 100, contratos: [C("2026-07-01", "24 semanas")] };
  assert.equal(calcular(F(f), hoy).fin, "2027-01-03");
  assert.equal(calcular(F({ ...f, compras: [{ programa: "R", fecha: "2026-12-20", meses: 1, extra: null }] }), hoy).fin, "2027-01-31");
});
test("lo renovado aquí se suma siempre detrás, sin otra semana 0", () => {
  const R = { programa: "R", fecha: "2027-01-04", meses: 6, extra: null, renovacion: true };
  assert.equal(calcular(F({ semana0: "2026-07-06", semanas: 26, ajustado: "2027-02-01", compras: [R] }), hoy).total, 26 + 24); // aunque se corrija después
  const a = calcular(F({ ant_inicio: "2026-07-13", ant_semanas: 25, compras: [R] }), hoy);
  assert.deepEqual([a.total, a.fuente], [26 + 24, "venta"]);
  assert.equal(calcular(F({ semana0: "2026-01-05", semanas: 25, compras: [{ ...R, fecha: "2026-12-28" }] }), hoy).fin, "2027-06-13"); // ya había acabado: desde que renueva
});
test("renovación en marcha y cuándo empieza", () => {
  const x = { id: "v", persona_id: "p", estado: "activa" as const, programa: "R", oferta_id: null, fecha: "2026-12-01", inicio: "2026-12-14", contratado: 1, cobrado: 1, contrato: { id: "k", estado: "firmado" as const, caduca: "2027-01-01" } };
  assert.equal(enMarcha({ renueva: x }, hoy), null);
  assert.ok(enMarcha({ renueva: { ...x, contrato: null } }, hoy));
  assert.ok(enMarcha({ renueva: { ...x, inicio: "2027-01-04" } }, hoy));
  assert.ok(enMarcha({ renueva: { ...x, estado: "reserva" } }, "2027-12-01"));
  assert.deepEqual([empieza("2027-01-03", hoy), empieza("2026-12-01", hoy), empieza(null, hoy)], ["2027-01-04", hoy, hoy]);
});
test("textos", () => { assert.deepEqual([textoQuedan(0), textoQuedan(1), textoQuedan(20), textoQuedan(-30)], ["Acaba hoy", "1 día", "2 semanas", "Acabó hace 4 semanas"]); });
