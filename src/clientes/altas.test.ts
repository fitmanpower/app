import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// El motor se prueba con la copia de la función, que es la que crea menús sin nadie delante (y la única con imports que entiende node).
const dir = new URL("../../supabase/functions/mkt-onboarding/clientes/", import.meta.url);
const { default: M } = await import(new URL("nutri/motor.ts", dir).href), { menuInicial, conEvaluacion, nutriDe } = await import(new URL("altas.ts", dir).href);

test("la copia del motor de la función está al día", () => assert.equal(readFileSync(new URL("nutri/motor.ts", dir), "utf8").includes("Sin tildes: quien escribe"), true));
test("lo que no come se quita también si lo escribe con tilde o en mayúsculas", () => {
  for (const t of ["atún", "ATUN", "Atún"]) assert.equal(M.excluido(M.byId("atunl"), [t]), true, t);
  assert.equal(M.excluido(M.byId("pollo"), ["atún"]), false); assert.equal(M.excluido(M.byId("pollo"), [" "]), false);
});
test("el primer menú nunca lleva lo que no come", () => {
  const c = { id: "x", nutri: conEvaluacion(nutriDe({ id: "x" }), { sexo: "Femenino", peso: "70", altura: "165", edad: "40", comidas: "4", noQuiere: "cerdo, atún", alergia: "Cacahuete" }) };
  for (let i = 0; i < 6; i++) {
    const r = menuInicial(c, null, false, "2027-01-04"); assert.equal(r.menu.week.length, 7); assert.equal(r.menu.status, "borrador");
    for (const d of r.menu.week) for (const p of Object.values(d) as { items: [string, number][] }[]) for (const [id] of p?.items ?? []) assert.ok(!["cerdo", "atun", "cacahuete"].some((x) => M.norm(M.byId(id).n).includes(x)), M.byId(id).n);
  }
  assert.equal(menuInicial({ id: "x" }, null, false, "2027-01-04"), null);
});
