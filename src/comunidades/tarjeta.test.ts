import assert from "node:assert/strict";
import { test } from "node:test";
import { porcentajes } from "./tarjeta.ts";

test("porcentajes normales: entran sobre clics, salen sobre todos los que han estado", () => {
  assert.deepEqual(porcentajes({ clics: 40, entradas: 20, bajas: 3, iniciales: 10 }), { entran: 0.5, salen: 0.1 });
});
test("sin datos, o con más entradas que clics, no se inventa un porcentaje", () => {
  assert.deepEqual(porcentajes(undefined), { entran: null, salen: null });
  assert.deepEqual(porcentajes({ clics: 0, entradas: 0, bajas: 0, iniciales: 0 }), { entran: null, salen: null });
  assert.equal(porcentajes({ clics: 1, entradas: 43, bajas: 18, iniciales: 236 }).entran, null);
  assert.equal(porcentajes({ clics: 1, entradas: 1, bajas: 3, iniciales: 0 }).salen, null);
});
