import assert from "node:assert/strict";
import { test } from "node:test";

const { repartirHojas } = await import(new URL("./hojas.ts", import.meta.url).href);
const p = (h: number) => (["desayuno", "comida", "cena"] as const).map((m) => [m, h]);

test("un día que cabe va en una hoja a tamaño normal", () => assert.deepEqual(repartirHojas(50, p(300), 1000), [{ escala: 1, platos: ["desayuno", "comida", "cena"] }]));
test("si se pasa por poco, se reduce la letra para que quepa", () => {
  const [h, ...mas] = repartirHojas(50, p(350), 1000);
  assert.equal(mas.length, 0); assert.ok(h.escala < 1 && h.escala >= 0.8 && 1100 * h.escala <= 1000);
});
test("si es muy largo, pasa a otra hoja sin partir ni perder platos", () => assert.deepEqual(repartirHojas(50, p(450), 1000), [{ escala: 1, platos: ["desayuno", "comida"] }, { escala: 1, platos: ["cena"] }]));
test("un día sin platos no rompe", () => assert.deepEqual(repartirHojas(50, [], 1000), [{ escala: 1, platos: [] }]));
