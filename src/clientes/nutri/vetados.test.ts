import assert from "node:assert/strict";
import { test } from "node:test";

const dir = new URL("../../../supabase/functions/mkt-onboarding/clientes/", import.meta.url);
const { default: M } = await import(new URL("nutri/motor.ts", dir).href), { menuInicial } = await import(new URL("altas.ts", dir).href), { cambiarIngrediente, cuadraPlato, platoPara, vetadosDe, vetaDe } = await import(new URL("nutri/estado.ts", dir).href);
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
test("vegetarianas y veganas: ningún menú lleva lo que su dieta deja fuera, y todos los platos cuadran", () => {
  const animal = { vegetariana: /\b(pollo|pavo|ternera|cerdo|jamon|atun|salmon|merluza|bacalao|gambas?|langostinos?|calamares|sepia|sardinas?)\b/, vegana: /\b(pollo|pavo|ternera|cerdo|jamon|atun|salmon|merluza|bacalao|gambas?|langostinos?|calamares|sepia|sardinas?|huevos?|claras|skyr|whey|mozzarella|miel)\b/ };
  for (const dieta of ["vegetariana", "vegana"] as const) {
    const n = { meals, rac, excl: [], dieta }, veta = vetaDe(n);
    const sueltos = meals.flatMap((m) => Array.from({ length: 10 }, () => ({ [m]: M.generar(m, rac[m as keyof typeof rac], { excl: veta }) })));
    const guardada = M.semana({ meals, rac, excl: [] }, "plantilla"); assert.ok(vetadosDe(guardada, n).length > 0);
    const inicial = menuInicial({ id: "x", nutri: { ...n, eval: { at: "2027-01-04", secs: [], a: { sexo: "Femenino", edad: "45", altura: "165", peso: "70", comidas: "5" } } } }, { id: "t", name: "T", week: guardada }, false, "2027-01-04");
    for (const [como, week, r] of [["auto", M.semana({ meals, rac, excl: veta }, "auto"), rac], ["plantilla", M.semana({ meals, rac, excl: veta }, "plantilla"), rac], ["sueltos", sueltos, rac], ["primer menú", inicial.menu.week, inicial.nutri.rac]] as const) {
      assert.deepEqual(vetadosDe(week as never, n), [], `${dieta} ${como}`);
      for (const day of week as Record<string, Plato>[]) for (const m of como === "sueltos" ? Object.keys(day) : meals) {
        assert.ok(day[m], `${dieta} ${como} ${m}: sin plato`);
        assert.doesNotMatch(M.norm([day[m].name, ...day[m].items.map(([id]) => M.byId(id).n)].join(" · ")), animal[dieta], `${dieta} ${como}`);
        assert.ok(cuadraPlato(day[m], r[m as keyof typeof rac]), `${dieta} ${como} ${m}: ${day[m].name}`);
      }
    }
  }
});
test("al cambiar un ingrediente tampoco se ofrece lo que su dieta deja fuera", () => {
  const veta = vetaDe({ excl: [], dieta: "vegana" }), op = M.eqList("tofu", 1, "", veta) as { items: [string, number][] }[];
  assert.ok(op.length); assert.ok(!op.some((o) => o.items.some(([id]) => /pollo|pavo|ternera|atun|merluza|huevo|claras|queso batido|skyr/.test(M.norm(M.byId(id).n)))));
});
test("la dieta no se confunde con palabras parecidas y reconoce el marisco por su nombre", () => {
  const veta = vetaDe({ excl: [], dieta: "vegana" }), dice = (s: string, v = veta) => M.vetos(plato({ name: s }), v).hay;
  for (const s of ["Ensalada de repollo", "Curry con leche de coco", "Tofu a la plancha"]) assert.ok(!dice(s), s);
  for (const s of ["Pollo asado", "Merluza al horno", "Tortilla de huevo"]) assert.ok(dice(s), s);
  assert.ok(M.excluido(M.byId("G0118"), ["marisco"])); assert.ok(!M.excluido(M.byId("G0340"), ["carne"]));
  assert.deepEqual(vetaDe({ excl: ["huevo"], dieta: "todo" }), ["huevo"]);
});
