import { test } from "node:test";
import assert from "node:assert/strict";
import { aCampo, cerca, deCampo, diaLargo, horaDe, minutosCola, pasoAt, porDias } from "./horas.ts";
import type { Paso } from "./datos.ts";

// El ordenador de Carlos puede estar en otra zona: nada de esto puede depender de ella.
process.env.TZ = "Europe/Bucharest";
const AHORA = Date.parse("2027-01-09T12:00:00Z");
const hitos = [{ k: "clase_1", nombre: "Clase 1", at: "2027-01-10T10:00:00.000Z" }]; // domingo 11:00 en España
const paso = (x: Partial<Paso>): Paso => ({ id: "p", ancla: "clase_1", cuanto: 0, unidad: "d", antes: false, acciones: [], ...x });

test("la hora que se ve es la que se puso en el paso, en hora de España", () => {
  const at = pasoAt(hitos, paso({ cuanto: 3, antes: true, hora: "20:00" }))!;
  assert.equal(at.toISOString(), "2027-01-07T19:00:00.000Z");
  assert.equal(horaDe(at), "20:00");
  assert.equal(diaLargo(at, AHORA), "Jueves, 7 de enero");
  assert.equal(horaDe(pasoAt(hitos, paso({ cuanto: 15, unidad: "min", antes: true }))!), "10:45");
  assert.equal(horaDe(pasoAt(hitos, paso({}))!), "11:00");
});

test("si se mueve la fecha clave, se mueve la hora", () => {
  const at = pasoAt([{ ...hitos[0], at: "2027-01-17T15:30:00.000Z" }], paso({ cuanto: 5, unidad: "min" }))!;
  assert.deepEqual([diaLargo(at, AHORA), horaDe(at)], ["Domingo, 17 de enero", "16:35"]);
  assert.equal(pasoAt([{ ...hitos[0], at: null }], paso({})), null);
});

test("los campos de fecha van en hora de España y aguantan el cambio de hora", () => {
  for (const [v, iso] of [["2027-01-10T11:00", "2027-01-10T10:00:00.000Z"], ["2027-07-10T11:00", "2027-07-10T09:00:00.000Z"], ["2027-03-28T10:00", "2027-03-28T08:00:00.000Z"]]) {
    assert.equal(deCampo(v), iso);
    assert.equal(aCampo(iso), v);
  }
  assert.equal(deCampo(""), null);
  assert.equal(deCampo("0202-01-10T11:00"), null); // año a medio escribir
  assert.equal(aCampo(null), "");
});

test("por días de España, con los sin fecha al final", () => {
  const f = (s: string | null) => ({ at: s ? new Date(s) : null });
  const d = porDias([f("2027-01-09T22:30:00Z"), f("2027-01-09T23:30:00Z"), f("2027-01-10T10:00:00Z"), f(null)]);
  assert.deepEqual(d.map((x) => [x.dia, x.filas.length]), [["2027-01-09", 1], ["2027-01-10", 2], ["", 1]]);
  assert.deepEqual([cerca(new Date("2027-01-09T22:30:00Z"), AHORA), cerca(new Date("2027-01-09T23:30:00Z"), AHORA), cerca(new Date("2027-01-11T10:00:00Z"), AHORA)], ["hoy", "mañana", ""]);
});

test("lo que tarda en llegar a todos los grupos respeta el tope por minuto", () => {
  assert.equal(minutosCola(12, { pausa_min: 5, pausa_max: 15, max_por_minuto: 6 }), 2);
  assert.equal(minutosCola(12, { pausa_min: 5, pausa_max: 15, max_por_minuto: 3 }), 4);
});
