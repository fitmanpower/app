import assert from "node:assert/strict";
import { test } from "node:test";

const { escalaQueCabe, repartirHojas, MINIMO } = await import(new URL("./hojas.ts", import.meta.url).href);

test("la letra baja solo lo justo para que quepa en una hoja", () => {
  assert.equal(escalaQueCabe((e: number) => 900 * e, 1000), 1);
  assert.equal(escalaQueCabe((e: number) => 1200 * e, 1000), 0.82);
  assert.equal(escalaQueCabe((e: number) => (1000 / MINIMO) * 1.05 * e, 1000), null);
});
test("si no cabe, pasa a otra hoja sin partir ni perder opciones", () => {
  assert.deepEqual(repartirHojas(50, [[0, 450], [1, 450], [2, 450]], 1000), [[0, 1], [2]]);
  assert.deepEqual(repartirHojas(50, [[0, 1200], [1, 100]], 1000), [[0], [1]]);
});
