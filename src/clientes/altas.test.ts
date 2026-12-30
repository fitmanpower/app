import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// El motor se prueba con la copia de la función, que es la que crea menús sin nadie delante (y la única con imports que entiende node).
const dir = new URL("../../supabase/functions/mkt-onboarding/clientes/", import.meta.url);
const { default: M } = await import(new URL("nutri/motor.ts", dir).href), { menuInicial, conEvaluacion, nutriDe, tareasDePrograma, apareceEl } = await import(new URL("altas.ts", dir).href);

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

const prog = (id: string, semanas: number, mas = {}) => ({ id, name: id, plan: Array.from({ length: semanas }, () => ({ days: [[{ type: "habito", title: "x" }], [], [], [], [], [], []] })), ...mas });
test("al asignar un programa solo entra ese y el enlazado queda apuntado", () => {
  const programs = { a: prog("a", 12, { nextProgram: "b", archiveEnd: true }), b: prog("b", 12, { nextProgram: "c" }), c: prog("c", 12) }, S = { programs, plans: {} };
  const r = tareasDePrograma(S, programs.a, "cli", "2027-01-04", "2027-01-04");
  assert.equal(r.tareas.length, 12); assert.deepEqual(r.siguiente, { programId: "b", afterId: "a", date: "2027-03-29", archiveEnd: true }); assert.equal(r.ficha.archiveOn, undefined);
  assert.equal(apareceEl("2027-03-29"), "2027-03-22"); assert.equal(apareceEl("2027-04-01"), "2027-03-22");
  const b = tareasDePrograma(S, { ...programs.b, archiveEnd: true }, "cli", r.siguiente.date, "2027-03-22");
  assert.equal(b.tareas.length, 12); assert.equal(b.tareas[0].date, "2027-03-29"); assert.equal(b.siguiente.programId, "c"); assert.equal(b.siguiente.archiveEnd, true);
  const c = tareasDePrograma(S, { ...programs.c, archiveEnd: true }, "cli", b.siguiente.date, "2027-06-14");
  assert.equal(c.siguiente, null); assert.equal(c.ficha.archiveOn, "2027-09-13");
});
test("si el enlazado ya tendría que verse, entra a la vez; un programa enlazado consigo mismo no se repite sin fin", () => {
  const programs = { a: prog("a", 1, { nextProgram: "b" }), b: prog("b", 12), z: prog("z", 1, { nextProgram: "z" }) }, S = { programs, plans: {} };
  const r = tareasDePrograma(S, programs.a, "cli", "2027-01-04", "2027-01-04"); assert.equal(r.tareas.length, 13); assert.equal(r.siguiente, null);
  assert.equal(tareasDePrograma(S, programs.z, "cli", "2020-01-06", "2027-01-04").tareas.length, 21);
});
