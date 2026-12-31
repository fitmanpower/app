import assert from "node:assert/strict";
import { test } from "node:test";

const { elegida, hechasSemana, marcarOpcion, opcionesDe } = await import(new URL("./opciones.ts", import.meta.url).href);

test("una opción por comida y día: elegir otra la cambia, repetirla otro día cuenta aparte", () => {
  let x = marcarOpcion({}, 1, "2026-12-30", "cena", 2);
  assert.equal(elegida(x, 1, "2026-12-30", "cena"), 2);
  x = marcarOpcion(x, 1, "2026-12-30", "cena", 0);
  assert.equal(elegida(x, 1, "2026-12-30", "cena"), 0);
  x = marcarOpcion(x, 1, "2026-12-31", "cena", 0);
  assert.equal(hechasSemana(x, 1, "2026-12-31"), 2);
  x = marcarOpcion(x, 1, "2026-12-31", "cena", 0);
  assert.equal(elegida(x, 1, "2026-12-31", "cena"), null); assert.equal(hechasSemana(x, 1, "2026-12-31"), 1);
});
test("solo cuenta la semana en curso, de lunes a domingo, y el menú que se mira", () => {
  const x = { "1|2026-12-27|cena": 1, "1|2026-12-28|cena": 1, "1|2027-01-03|cena": 1, "1|2027-01-04|cena": 1, "2|2026-12-30|cena": 1, "1|0|cena": 1 };
  assert.equal(hechasSemana(x, 1, "2026-12-31"), 2); assert.equal(hechasSemana(x, 1, "2027-01-03"), 2); assert.equal(hechasSemana(undefined, 1, "2026-12-31"), 0);
});
test("las opciones sin plato no salen", () => {
  assert.deepEqual(opcionesDe([{ cena: {} }, {}, { cena: {} }], "cena"), [0, 2]); assert.deepEqual(opcionesDe(undefined, "cena"), []);
});
