import test from "node:test";
import assert from "node:assert/strict";
import { contrastar, quitarFondo, recorte } from "./logo.ts";

type C = [number, number, number, number];
const N: C = [0, 0, 0, 255], Y: C = [253, 215, 0, 255], B: C = [255, 255, 255, 255], T: C = [0, 0, 0, 0];
const lienzo = (l: number, f: (x: number, y: number) => C) => new Uint8ClampedArray(Array.from({ length: l * l }, (_, i) => f(i % l, (i / l) | 0)).flat());
const px = (p: Uint8ClampedArray, l: number, x: number, y: number) => [...p.slice((y * l + x) * 4, (y * l + x) * 4 + 4)];
// Amarillo con borde negro de 2 y un punto negro dentro, y margen transparente.
const muneco = () => lienzo(100, (x, y) => { const d = Math.max(Math.abs(x - 50), Math.abs(y - 50)); return d > 30 ? T : d > 28 ? N : d < 3 ? N : Y; });

test("sobre oscuro, el contorno pasa a blanco y lo de dentro se queda", () => {
  const p = muneco(); assert.ok(contrastar(p, 100, 100, "#111827") > 0);
  assert.deepEqual(px(p, 100, 50, 20), [255, 255, 255, 255]); assert.deepEqual(px(p, 100, 50, 50), N); assert.deepEqual(px(p, 100, 50, 35), Y);
});
test("si ya se ve bien, no cambia nada", () => {
  for (const f of ["#ffffff", "#f9b900", "#3b82f6"]) { const p = muneco(), a = p.slice(); contrastar(p, 100, 100, f); assert.deepEqual(p, a, f); }
});
test("un logo de un solo color cambia entero", () => {
  const p = lienzo(60, (x, y) => (Math.hypot(x - 30, y - 30) < 20 ? N : T)); contrastar(p, 60, 60, "#111827"); assert.deepEqual(px(p, 60, 30, 30), [255, 255, 255, 255]);
  const q = lienzo(60, (x, y) => (Math.hypot(x - 30, y - 30) < 20 ? B : T)); contrastar(q, 60, 60, "#ffffff"); assert.deepEqual(px(q, 60, 30, 30), [17, 17, 17, 255]);
});
test("quita el fondo liso, pero no el blanco de dentro, y recorta el margen", () => {
  const p = lienzo(100, (x, y) => { const d = Math.max(Math.abs(x - 50), Math.abs(y - 50)); return d > 30 ? B : d > 26 ? N : B; });
  assert.equal(quitarFondo(p, 100, 100), true); assert.equal(px(p, 100, 2, 2)[3], 0); assert.deepEqual(px(p, 100, 50, 50), B); assert.deepEqual(recorte(p, 100, 100), { x: 20, y: 20, w: 61, h: 61 });
  assert.equal(quitarFondo(muneco(), 100, 100), false);
});
