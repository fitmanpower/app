import assert from "node:assert/strict";
import { test } from "node:test";
import { faltaProgramar, sinCompletar } from "../clientes/avisos.ts";
import { laborables, progreso, SEMANA, tareasDe } from "./semana.ts";

test("cada fecha trae las tareas de su día y el fin de semana ninguna", () => {
  assert.deepEqual(tareasDe("2026-12-21").map((t) => t.k), ["seguimientos", "soporte_1", "soporte_2"]);
  assert.deepEqual(tareasDe("2026-12-24").map((t) => t.k), ["menus", "numeros", "reunion", "soporte_1", "soporte_2", "llamadas"]);
  assert.deepEqual(tareasDe("2026-12-26"), []);
});
test("ninguna tarea se repite en el mismo día", () => {
  for (const ts of Object.values(SEMANA)) assert.equal(new Set(ts.map((t) => t.k)).size, ts.length);
});
test("la semana va de lunes a viernes, también vista en domingo y con cambio de año", () => {
  assert.deepEqual(laborables("2027-01-03"), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
});
test("el progreso solo cuenta las marcas de ese día", () => {
  assert.deepEqual(progreso("2026-12-22", new Set(["2026-12-22|menus", "2026-12-23|soporte_1"])), { total: 4, hechas: 1 });
});
test("avisos: sin completar desde hace 2 días y lo que falta programar", () => {
  const ts = [
    { type: "workout", title: "Pierna", date: "2026-12-20" }, { type: "workout", title: "Ayer", date: "2026-12-21" },
    { type: "habito", title: "8.000 pasos", date: "2026-12-18", done: true }, { type: "recordatorio", title: "Aviso", date: "2026-12-18" },
    { type: "workout", title: "Torso", date: "2026-12-29" },
  ];
  assert.deepEqual(sinCompletar(ts, "2026-12-22").map((t) => t.title), ["Pierna"]);
  assert.deepEqual(faltaProgramar(ts, "2026-12-22"), { f: ["pasos"], nada: false });
});
