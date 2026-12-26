import assert from "node:assert/strict";
import { test } from "node:test";
import { leerIngresos, peticionIngresos } from "../../supabase/functions/mkt-metricas/hojas.ts";
import { comprasDe, fichas, posiblesDuplicados, resumen, type Cliente, type Pago } from "./logica.ts";

let fila = 1;
const p = (fecha: string, tipo: string, recaudado: number, x: Partial<Pago> = {}): Pago => ({
  id: "p" + ++fila, fila, cliente_id: "c", cliente: "Ana Prueba", nombre: null, fecha, recibido: true, notas: null, primer_pago: "No", duracion: null, recaudado, contratado: null,
  metodo: null, tipo, examen_iva: null, sin_iva: null, factura: null, setter: null, closer: null, coach: null, empresa: null, programa_manual: null, ...x,
});
const cli = (id: string, nombre: string, distintos: string[] = []): Cliente => ({ id, nombre, no_cliente: false, distintos });

test("alta a plazos, reserva y renovación: dos programas y la reserva dentro del suyo", () => {
  const cs = comprasDe("c", [
    p("2026-01-10", "ALTA", 400, { primer_pago: "Yes", duracion: 25, contratado: 1000 }), p("2026-02-10", "ALTA", 300), p("2026-03-10", "ALTA", 300),
    p("2026-06-01", "Reserva de plaza", 100, { contratado: 100 }), p("2026-07-01", "RENOVACIÓN PREMIUM", 1100, { primer_pago: "Yes", duracion: 52, contratado: 1200 }),
  ]);
  assert.deepEqual(cs.map((c) => [c.programa, c.contratado, c.cobrado]), [["Alta 6 meses", 1000, 1000], ["Renovación Premium 12 meses", 1200, 1200]]);
});
test("la retención que se cobra al año va a su programa, no al más reciente", () => {
  const cs = comprasDe("c", [
    p("2026-01-10", "RENOVACIÓN PREMIUM", 880, { primer_pago: "Yes", duracion: 24, contratado: 1000 }),
    p("2026-08-10", "RENOVACIÓN PREMIUM", 200, { primer_pago: "Yes", duracion: 24, contratado: 1200 }),
    p("2027-01-10", "RENOVACIÓN PREMIUM", 120, { recibido: false }),
  ]);
  assert.deepEqual(cs.map((c) => c.previsto), [120, 0]);
});
test("LTV: descuenta devoluciones y no cuenta lo previsto", () => {
  const [f] = fichas([cli("c", "Ana")], [p("2026-01-10", "ALTA", 500, { primer_pago: "Yes", contratado: 1000 }), p("2026-02-10", "ALTA", 500, { recibido: false }), p("2026-02-01", "DEVOLUCIÓN", -200)]);
  assert.equal(f.ltv, 300); assert.equal(f.previsto, 500); assert.equal(f.devuelto, 200); assert.equal(f.compras.length, 1);
});
test("reserva devuelta: no es un programa", () => {
  const [f] = fichas([cli("c", "Ana")], [p("2026-01-10", "RESERVA DE PLAZA", 100), p("2026-01-12", "DEVOLUCIÓN", -100)]);
  assert.equal(f.ltv, 0); assert.equal(f.altas + f.renovaciones, 0); assert.equal(f.completo, false);
});
test("cuotas sin su primer pago: programa aparte y cliente sin LTV completo", () => {
  const [f] = fichas([cli("c", "Ana")], [p("2025-01-10", "ALTA", 230, { nombre: "F1 - 6 meses (5/6)" }), p("2025-02-10", "ALTA", 230, { nombre: "F1 - 6 meses (6/6)" })]);
  assert.equal(f.compras.length, 1); assert.equal(f.compras[0].sinInicio, true); assert.equal(f.completo, false);
});
test("programa puesto a mano", () => {
  const cs = comprasDe("c", [p("2026-01-10", "ALTA", 500, { primer_pago: "Yes", duracion: 25, contratado: 500, programa_manual: "Mantenimiento" })]);
  assert.equal(cs[0].programa, "Mantenimiento"); assert.equal(cs[0].familia, "alta");
});
test("% que renueva: solo quien ya ha podido renovar", () => {
  const alta = (c: string, f: string) => p(f, "ALTA", 1000, { cliente_id: c, primer_pago: "Yes", contratado: 1000 });
  const fs = fichas([cli("a", "A"), cli("b", "B"), cli("c", "C")], [alta("a", "2026-01-01"), p("2026-07-01", "RENOVACIÓN BASIC", 500, { cliente_id: "a", primer_pago: "Yes", contratado: 500 }), alta("b", "2026-01-01"), alta("c", "2026-12-01")]);
  assert.equal(resumen(fs, "2026-12-25").pctRenueva, 0.5);
});
test("duplicados: solo si hay un único candidato y nadie ha dicho que son distintas", () => {
  assert.equal(posiblesDuplicados([cli("1", "Lola Gómez"), cli("2", "Lola Gómez Ruiz")]).length, 1);
  assert.equal(posiblesDuplicados([cli("1", "Lola Gómez", ["2"]), cli("2", "Lola Gómez Ruiz")]).length, 0);
  assert.equal(posiblesDuplicados([cli("1", "Lola Gómez"), cli("2", "Lola Gómez Ruiz"), cli("3", "Lola Pérez Gómez")]).length, 0);
});
test("lectura del Sheet: enlaces de Notion fuera del nombre, fechas de serie, textos con € e ids repetidos", () => {
  const cab = ["ID", "Cliente", "Nombre", "Fecha", "Recibido?", "Notas", "Primer pago", "Duración", "Recaudado", "Contratado", "Metodo pago", "Tipo"];
  const r = leerIngresos([cab, ["x", "Ana Pérez (https://www.notion.so/Ana-1?pvs=21)", "F1", 46000, true, "", "Yes", "25", 397, 1547], ["x", "ANA PEREZ", "", "3/01/2026", "FALSE", "", "", "", "46,93€"], ["", ""], ["", "Eva", "", 46001, false, "", "", "", 1]]);
  assert.deepEqual(r.map((x) => [x.clave.split("|")[0], x.fila, x.cliente, x.alias, x.fecha, x.recibido, x.recaudado]), [
    ["x", 2, "Ana Pérez", "ana perez", "2025-12-09", true, 397], ["x#2", 3, "ANA PEREZ", "ana perez", "2026-01-03", false, 46.93], ["sin-id", 5, "Eva", "eva", "2025-12-10", false, 1]]);
  assert.equal(r[0].duracion, 25);
});

test("escribir en Ingresos: cada valor en su columna, sin rellenar las que no conoce, y nada si falta una esencial", () => {
  const cab = ["ID", "Cliente", "Nombre", "Fecha", "Recibido?", "Metodo pago", "Recaudado", "AÑO", "Aux. Recolectado / Contratado"];
  const pet = peticionIngresos(cab, [{ id: "app-1", cliente: "=Ana", nombre: null, fecha: "2026-12-26", recibido: true, metodo_pago: "Hotmart", recaudado: 12.5, ano: 2026 }], 7);
  const { rows, sheetId } = pet.requests[0].appendCells;
  assert.equal(sheetId, 7);
  assert.deepEqual(rows[0].values.map((v) => (v as { userEnteredValue?: object }).userEnteredValue ?? null), [
    { stringValue: "app-1" }, { stringValue: "=Ana" }, null, { numberValue: 46382 }, { boolValue: true }, { stringValue: "Hotmart" }, { numberValue: 12.5 }, { numberValue: 2026 }, null]);
  // Lo escrito se vuelve a leer igual.
  const [leido] = leerIngresos([cab, ["app-1", "Ana", "", 46382, true, "Hotmart", 12.5, 2026, ""]]);
  assert.deepEqual([leido.clave, leido.fecha, leido.recibido, leido.recaudado, leido.metodo], ["app-1", "2026-12-26", true, 12.5, "Hotmart"]);
  assert.throws(() => peticionIngresos(cab.slice(1), [], 7), /«id»/);
});
