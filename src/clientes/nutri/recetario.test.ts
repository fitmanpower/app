import assert from "node:assert/strict";
import { test } from "node:test";

const f = (x: string) => new URL("../../../supabase/functions/mkt-onboarding/clientes/nutri/" + x, import.meta.url).href;
const { default: M } = await import(f("motor.ts"));
const { REC } = await import(f("datos-recetario.ts"));
const { cuadraPlato, hacerPlato, leerRecetas, recetasPara, semanaRecetario } = await import(f("recetario/platos.ts"));
type Plato = { name: string; items: [string, number][]; steps: string[]; revisar?: string[]; cuchara?: { personas: number; n: number } };
// Recetas inventadas para la prueba, con alimentos del recetario.
const id = (n: string) => { const x = REC.find((r: string[]) => M.norm(r[1]).startsWith(n)); assert.ok(x, n); return x[0] as string; };
const base = { co: "Comida", ca: "", cu: 0, r: 1, ti: 20, et: [] as string[], pr: null };
const recetas = leerRecetas([
  { ...base, id: "T1", n: "Merluza con patata y cebolla", in: [[id("merluza"), 180], [id("patata"), 220], [id("cebolla"), 60], [id("aceite de oliva virgen"), 10]], st: ["Hornea la merluza con la patata y la cebolla."] },
  { ...base, id: "T2", n: "Guiso de lentejas", cu: 1, r: 4, pr: 480, et: ["Vegetariana", "Vegana"], in: [[id("lentejas (secas)"), 70], [id("zanahoria"), 30], [id("aceite de oliva virgen"), 7.5]], st: ["Cuece las lentejas con la zanahoria."] },
]);
const rac = { P: 1.5, C: 1, G: 1 }, de = (x: string) => recetas.find((r: { id: string }) => r.id === x);

test("una receta se ajusta a las raciones y la verdura no se toca ni suma", () => {
  const p: Plato = hacerPlato(de("T1"), "comida", rac);
  assert.ok(cuadraPlato(p, rac), JSON.stringify(p.items));
  const cebolla = p.items.find(([x]) => x === id("cebolla"))!;
  assert.equal(cebolla[1], 60); assert.equal(M.byId(cebolla[0]).libre, true);
});
test("un plato de cuchara guarda la olla y completa aparte lo que falta", () => {
  const p: Plato = hacerPlato(de("T2"), "comida", rac);
  assert.equal(p.cuchara?.personas, 4); assert.ok(p.items.length > p.cuchara!.n);
  assert.ok(cuadraPlato(p, rac) || p.revisar?.length);
});
test("lo que no come se cambia en el ingrediente, el nombre y los pasos", () => {
  const p: Plato = M.sinVetados(hacerPlato(de("T1"), "comida", rac), rac, ["pescado"], "comida");
  assert.ok(cuadraPlato(p, rac)); assert.ok(recetasPara(recetas, "comida", rac, { excl: ["pescado"] }).every((c: { receta: { id: string } }) => c.receta.id !== "T1"));
  assert.ok(!/merluza/i.test([p.name, ...p.steps, ...p.items.map(([x]) => M.byId(x).n)].join(" ")), JSON.stringify(p));
});
test("la dieta vegana no deja pasar carne ni pescado", () => {
  for (const { receta } of recetasPara(recetas, "comida", rac, { dieta: "vegana" })) {
    const p: Plato = hacerPlato(receta, "comida", rac, { dieta: "vegana" });
    assert.ok(!/merluza|pollo|pavo|atun|huevo/.test(M.norm(p.items.map(([x]) => M.byId(x).n).join(" "))), JSON.stringify(p.items));
  }
});
test("en una receta de su dieta no quedan aclaraciones de la versión con pescado", () => {
  const [t] = leerRecetas([{ ...base, id: "T3", n: "Brochetas de tofu", et: ["Vegana"], in: [[id("tofu"), 150], [id("aceite de oliva virgen"), 10]], st: ["Dora las brochetas 10 minutos (las de pescado y gambas, 5 minutos) y sirve (con limón)."] }]);
  assert.deepEqual(hacerPlato(t, "comida", rac, { dieta: "vegana" }).steps[0], "Dora las brochetas 10 minutos y sirve (con limón).");
  assert.match(hacerPlato(t, "comida", rac, {}).steps[0], /gambas/);
});
test("la semana rellena todas las comidas y lo guardado lleva sus alimentos", () => {
  const w = semanaRecetario(recetas, { meals: ["comida"], rac: { comida: rac } });
  assert.equal(w.length, 7);
  for (const d of M.semanaConAl(w)) assert.ok(d.comida.items.length);
});

test("los huevos que se miden por unidades también salen enteros", () => {
  const huevos = id("huevos cocidos"), [r] = leerRecetas([{ ...base, id: "T9", n: "Huevos con pan", in: [[huevos, 2], [id("pan integral"), 45]], st: ["Cuece los huevos."] }]);
  for (const P of [0.5, 0.75, 1, 1.25, 1.5]) {
    const [x, n] = hacerPlato(r, "cena", { P, C: 1, G: P }).items[0];
    const uds = n * M.byId(x).u;
    assert.ok(Math.abs(uds - Math.round(uds)) < 1e-9 && uds >= 1 && uds <= 3, `${P}: ${uds}`);
  }
});
