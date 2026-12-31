import assert from "node:assert/strict";
import { test } from "node:test";
import { activasDe, plantillaReserva } from "./elegir.ts";

const ps = [{ id: "a", productos: ["x"], activa: false }, { id: "b", productos: ["x", "y"], activa: true }];
test("al cerrar solo empiezan los activos; el grupo de una reserva, que lo pide el closer, vale también con uno sin activar", () => {
  assert.deepEqual(activasDe(ps, "x").map((p) => p.id), ["b"]); assert.deepEqual(activasDe(ps, null), []);
  assert.equal(plantillaReserva(ps, "x")?.id, "b"); assert.equal(plantillaReserva([ps[0]], "x")?.id, "a"); assert.equal(plantillaReserva(ps, "z"), null); assert.equal(plantillaReserva(ps, null), null);
});
