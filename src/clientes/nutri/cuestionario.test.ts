import assert from "node:assert/strict";
import { test } from "node:test";

const dir = new URL("../../../supabase/functions/mkt-onboarding/clientes/", import.meta.url);
const { cerrar, edadDe, leidas, pega, SECCIONES_EV, toca } = await import(new URL("nutri/cuestionario.ts", dir).href), { menuInicial, conEvaluacion, nutriDe } = await import(new URL("altas.ts", dir).href), { default: M } = await import(new URL("nutri/motor.ts", dir).href);
const HOY = "2027-01-04", qs = SECCIONES_EV.flatMap((s: { preguntas: unknown[] }) => s.preguntas), q = (id: string) => qs.find((x: { id: string }) => x.id === id);

test("solo salen las que tocan", () => {
  assert.equal(toca(q("email"), {}, ["email"]), false); assert.equal(toca(q("email"), {}, []), true);
  assert.equal(toca(q("equipo"), { dondeEntrena: "En casa" }), true); assert.equal(toca(q("equipo"), {}), false);
  assert.equal(toca(q("carta"), { afecta: "Sí" }), false); assert.equal(toca(q("carta"), {}), true);
  for (const id of ["convivencia", "estres", "diaEj", "carta"]) assert.ok(q(id)?.audio, id);
});
test("avisa de lo que falta o está mal", () => {
  assert.ok(pega(q("peso"), {}, HOY)); assert.ok(pega(q("peso"), { peso: "7" }, HOY)); assert.equal(pega(q("peso"), { peso: "70,5" }, HOY), null); assert.equal(pega(q("peso"), { afecta: "Sí" }, HOY), null);
  assert.ok(pega(q("nac"), { nac: "2027-02-01" }, HOY)); assert.ok(pega(q("medicacion"), { medicacion: "" }, HOY)); assert.equal(pega(q("medicacion"), { medicacion: "No" }, HOY), null);
});
test("la edad sale de la fecha y no queda lo que ya no toca", () => {
  assert.equal(edadDe("1990-01-05", HOY), 36); assert.equal(edadDe("1990-01-04", HOY), 37);
  const r = cerrar({ nac: "1990-01-05", dondeEntrena: "Gimnasio", equipo: "Mancuernas", dolorDesc: "No", comidas: "4" }, HOY);
  assert.deepEqual([r.edad, r.equipo, r.dolor, r.noQuiere], ["36", undefined, "No", "Nada"]);
  assert.equal(cerrar({ afecta: "Sí", peso: "70", carta: "x" }, HOY).peso, undefined); assert.equal(cerrar({ peso: "72,5 kg" }, HOY).peso, "72.5");
});
test("con las respuestas nuevas sale un menú sin lo que ha quitado", () => {
  const fuera = q("noQuiere").grupos.flatMap((g: { o: string[] }) => g.o.slice(0, 1)), a = cerrar({ sexo: "Femenino", nac: "1980-05-01", altura: "165", peso: "70", comidas: "4", noQuiere: fuera.join(", "), alergia: "Ninguna" }, HOY);
  const r = menuInicial({ id: "x", nutri: conEvaluacion(nutriDe({ id: "x" }), a) }, null, false, HOY); assert.equal(r.menu.week.length, 7);
  for (const d of r.menu.week) for (const p of Object.values(d) as { items: [string, number][] }[]) for (const [id] of p?.items ?? []) assert.equal(M.excluido(M.byId(id), fuera), false, M.byId(id).n);
});
test("lo contestado en la evaluación larga se sigue leyendo", () => {
  const xs = leidas({ fortalezas: "Constancia", nombre: "Ana", fPdes: ["Huevo", "Yogur"] }); assert.deepEqual(xs.map((x: { v: string }) => x.v), ["Ana", "Constancia", "Huevo, Yogur"]);
});
test("las raciones del menú suman las de la calculadora y ninguna comida queda vacía", () => {
  type R = Record<string, { P: number; C: number; G: number }>;
  const suma = (r: { P: number; C: number; G: number }) => r.P + r.C + r.G;
  for (const comidas of ["3", "4", "5"]) for (let n = 7; n <= 24; n++) {
    const c = { meals: [] as string[], rac: {} as R, eval: { a: { comidas } } }; M.applyEval(c, n);
    assert.equal(c.meals.reduce((t, m) => t + suma(c.rac[m]), 0), n, `${n} raciones, ${comidas} comidas`);
    for (const m of c.meals) { assert.ok(suma(c.rac[m]) > 0, `${m} vacía con ${n} y ${comidas}`); if (n < 18) assert.ok(M.generar(m, c.rac[m]), `sin platos: ${m} con ${n} y ${comidas}`); }
  }
  // Los modelos del equipo siguen igual.
  const c = { meals: [] as string[], rac: {} as R, eval: { a: { comidas: "4" } } }; M.applyEval(c, 10);
  for (const m of ["desayuno", "comida", "cena"]) assert.deepEqual(c.rac[m], M.PRESETS["10"][m]); assert.deepEqual(c.rac.merienda, M.PRESETS["10"].snack);
});
