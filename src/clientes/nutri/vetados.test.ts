import assert from "node:assert/strict";
import { test } from "node:test";

const dir = new URL("../../../supabase/functions/mkt-onboarding/clientes/", import.meta.url);
const { default: M } = await import(new URL("nutri/motor.ts", dir).href), { menuInicial } = await import(new URL("altas.ts", dir).href), { cambiarIngrediente, platoPara, vetadosDe } = await import(new URL("nutri/estado.ts", dir).href);
type Plato = { name: string; items: [string, number][]; veg: string[]; steps: string[]; adaptado?: string[] };
const texto = (r: Plato) => M.norm([r.name, ...r.items.map(([id]) => M.byId(id).n), ...r.veg, ...r.steps].join(" · ")).replace(/ sin (gluten|lactosa)/g, "");
const plato = (x: Partial<Plato>): Plato => ({ name: "", items: [], veg: [], steps: [], ...x });
const p = M.presetFor(12), meals: string[] = M.ALLM, rac = { desayuno: p.desayuno, comida: p.comida, cena: p.cena, merienda: p.snack, media: p.snack };

test("cambia el ingrediente, el nombre y la preparación, con las mismas raciones", () => {
  const r = plato({ name: "Pollo a la plancha con arroz", items: [["pollo", 1.5], ["arroz", 1], ["aceite", 1]], veg: ["Cebolla"], steps: ["Cocina la pechuga de pollo a la plancha.", "Cuece el arroz.", "Saltea la cebolla con el aceite de oliva."] });
  for (let i = 0; i < 20; i++) {
    const x = M.sinVetados(r, { P: 1.5, C: 1, G: 1 }, ["pollo"], "comida");
    assert.doesNotMatch(texto(x), /pollo/); assert.ok(x.adaptado.length); assert.ok(M.fits(x.items, { P: 1.5, C: 1, G: 1 }));
    const y = M.sinVetados(r, { P: 1.5, C: 1, G: 1 }, ["cebolla"], "comida");
    assert.doesNotMatch(texto(y), /cebolla/); assert.deepEqual(y.items, r.items);
  }
  assert.match(r.name, /Pollo/, "el plato original no se toca");
});
test("sin nada que quitar, el plato se queda igual", () => {
  const r = plato({ name: "Arroz", items: [["arroz", 1]] });
  assert.equal(M.sinVetados(r, { P: 0, C: 1, G: 0 }, ["huevo"], "comida"), r); assert.equal(M.sinVetados(r, { P: 0, C: 1, G: 0 }, [], "comida"), r);
});
test("los menús con la plantilla, el recetario y el automático salen sin lo que no come", () => {
  for (const excl of [["huevo"], ["pescado", "marisco"], ["gluten"], ["lactosa"], ["frutos secos"], ["cebolla", "tomate"], ["pollo", "pavo"]]) for (const how of ["plantilla", "hoja", "auto"]) {
    const week = M.semana({ meals, rac, excl }, how);
    assert.deepEqual(vetadosDe(week, { meals, rac, excl }), [], `${excl} ${how}`);
  }
});
test("el primer menú desde una plantilla guardada también se adapta", () => {
  const week = M.semana({ meals, rac, excl: [] }, "plantilla"); assert.ok(vetadosDe(week, { meals, rac, excl: ["huevo"] }).length > 0);
  const r = menuInicial({ id: "x", nutri: { meals, rac, excl: ["huevo"], eval: { at: "2027-01-04", secs: [], a: { sexo: "Femenino", edad: "45", altura: "165", peso: "70", comidas: "5" } } } }, { id: "t", name: "T", week }, false, "2027-01-04");
  assert.deepEqual(vetadosDe(r.menu.week, r.nutri), []);
});
test("al cambiar un ingrediente a mano no se ofrece ni se nombra lo que no come", () => {
  assert.ok(M.eqList("pollo", 1, "").some((o: { items: [string, number][] }) => M.excluido(M.byId(o.items[0][0]), ["pavo"])));
  assert.ok(!M.eqList("pollo", 1, "", ["pavo"]).some((o: { items: [string, number][] }) => o.items.some(([id]) => M.excluido(M.byId(id), ["pavo"]))));
  const r = cambiarIngrediente(plato({ name: "Pollo con arroz", items: [["pollo", 1], ["arroz", 1]], steps: ["Cocina el pollo con ajo."] }), 0, [["pavo", 1]], ["ajo"]);
  assert.doesNotMatch(M.norm(r.steps.join(" ")), /\bajo\b/);
  assert.doesNotMatch(texto(platoPara(r, "comida", { meals, rac, excl: ["arroz"] })), /arroz/);
});
test("lee bien las respuestas largas sobre lo que no quiere", () => {
  const x = M.exclFrom({ noQuiere: "No me gusta el brócoli, coliflor y el hígado (de nada)", alergia: "Celíaca" });
  for (const t of ["brocoli", "coliflor", "gluten"]) assert.ok(x.some((y: string) => M.norm(y).includes(t)), t + ": " + x);
  assert.deepEqual(M.exclFrom({ noQuiere: "Nada", alergia: "Ninguna" }), []);
});
