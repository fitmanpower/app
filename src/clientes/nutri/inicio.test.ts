import assert from "node:assert/strict";
import { test } from "node:test";

const { estadoTxt, meses, mesesInicio, moverInicio, nutriDe } = await import(new URL("../../../supabase/functions/mkt-onboarding/clientes/nutri/estado.ts", import.meta.url).href);
const n = nutriDe({ nutri: { inicio: "2026-12-01", done: { "1|0|comida": 1 }, compra: { 1: { arroz: true } } } });
const menu = { id: "a", n: 1, mes: "2026-12-01", status: "publicado", week: [] };

test("sin menús, el mes del Menú 1 se elige sin más", () => {
  const x = moverInicio(n, {}, "2026-10-01");
  assert.equal(x.nutri.inicio, "2026-10-01"); assert.equal(x.menu, null);
  assert.deepEqual(meses(x.nutri).map((m: { mes: string }) => m.mes.slice(0, 7)), ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]);
});
test("el menú que ya tenía se queda en su mes y cambia de número, con lo que ella había marcado", () => {
  const x = moverInicio(n, { 1: menu }, "2026-10-01");
  assert.equal(x.menu.n, 3); assert.equal(x.menu.mes, "2026-12-01"); assert.equal(x.salto, 2);
  assert.deepEqual(x.nutri.done, { "3|0|comida": 1 }); assert.deepEqual(x.nutri.compra, { 3: { arroz: true } });
  assert.equal(estadoTxt({ 3: x.menu }, meses(x.nutri), 3, "2026-12-30"), "Activo");
});
test("no se puede si quedaría fuera de los seis meses o si ya tiene varios", () => {
  assert.equal(moverInicio(n, { 1: menu }, "2027-01-01"), null);
  assert.equal(moverInicio(n, { 1: menu }, "2026-06-01"), null);
  assert.equal(moverInicio(n, { 1: menu, 2: { ...menu, id: "b", n: 2 } }, "2026-11-01"), null);
});
test("los meses que se ofrecen cruzan bien el año e incluyen el que ya tenía", () => {
  const xs = mesesInicio(n, "2026-12-30");
  assert.equal(xs[0].mes, "2026-07-01"); assert.equal(xs.at(-1).txt, "Febrero 2027");
  assert.equal(mesesInicio({ ...n, inicio: "2026-01-01" }, "2026-12-30")[0].mes, "2026-01-01");
});
