import assert from "node:assert/strict";
import { test } from "node:test";

import type { Receta } from "./recetario/recetas.ts";
const { adaptarReceta, aporte, esPizca, servir, textoAporte, racionesDe } = await import("./recetario/recetas.ts"), { clasificar, racionCalculada } = await import("./recetario/clasificar.ts");
const { default: M } = await import(new URL("../../../supabase/functions/mkt-onboarding/clientes/nutri/motor.ts", import.meta.url).href);
// [nombre, cantidad, unidad, tipo, kcal por g o ml, medida casera]: los datos de la base de alimentos, con las verduras ya libres.
type I = [string, number, "g" | "ml", "P" | "C" | "G" | "PC" | "CG" | "PG" | "V", number, string?];
const receta = (nombre: string, extra: Partial<Receta>, is: I[]): Receta => ({ id: nombre, nombre, comida: "comida", categoria: "", cuchara: false, personas: 1, etiquetas: [], peso_racion: null, ...extra,
  ingredientes: is.map(([n, cantidad, unidad, tipo, k, casera]) => ({ cantidad, alimento: { id: n, nombre: n, unidad, tipo, casera: casera || "", racion: tipo === "V" ? null : (100 * tipo.length) / k } })) });
const lentejas = receta("Lentejas estofadas", { cuchara: true, personas: 4, peso_racion: 478 }, [["LENTEJAS (SECAS)", 70, "g", "PC", 3.015], ["PATATA", 75, "g", "C", 0.769], ["ZANAHORIA", 30, "g", "V", 0.334], ["PIMIENTO VERDE", 20, "g", "V", 0.174], ["CEBOLLA", 30, "g", "V", 0.337], ["AJO", 2, "g", "V", 1.341], ["TOMATE TRITURADO (BOTE)", 30, "g", "V", 0.259], ["ESPECIAS VARIADAS", 1, "g", "CG", 2.14], ["ACEITE DE OLIVA VIRGEN EXTRA", 7.5, "ml", "G", 9]]);
const merluza = receta("Merluza al horno con patatas", {}, [["MERLUZA", 180, "g", "P", 0.842], ["PATATA", 220, "g", "C", 0.769], ["CEBOLLA", 60, "g", "V", 0.337], ["PIMIENTO VERDE", 50, "g", "V", 0.174], ["ACEITE DE OLIVA VIRGEN EXTRA", 10, "ml", "G", 9], ["AJO", 4, "g", "V", 1.341], ["VINO BLANCO", 30, "ml", "C", 0.108]]);

test("cebolla, zanahoria y ajo cuentan 0 raciones", () => {
  for (const n of ["CEBOLLA", "ZANAHORIA", "AJO"]) assert.equal(racionesDe(lentejas.ingredientes.find((i) => i.alimento.nombre === n)!.alimento, 500), 0);
  assert.equal(M.totals([["db481", 3], ["db161", 2], ["db859", 2]]).C, 0);
  for (const id of ["db101", "db149", "db161", "db190", "db392", "db481", "db679", "db755", "db828", "db859"]) assert.equal(M.byId(id).libre, true, id);
});
test("Lentejas estofadas: 1,1 P · 1,6 C · 0,7 G por ración, y unos 900 g para 3 C", () => {
  assert.equal(textoAporte(lentejas), "1,1 P + 1,6 C + 0,7 G");
  assert.ok(Math.abs(servir(lentejas, { P: 9, C: 3, G: 9 }).gramos! - 900) <= 25);
});
test("Merluza a 1,5 · 1 · 1: merluza 180 g, patata 130-135 g, aceite unos 11 ml y la verdura igual", () => {
  const a = adaptarReceta(merluza, { P: 1.5, C: 1, G: 1 }), de = (n: string) => a.lineas.find((l) => l.alimento.nombre.startsWith(n))!.cantidad;
  assert.equal(de("MERLUZA"), 180); assert.ok(de("PATATA") >= 130 && de("PATATA") <= 135, String(de("PATATA"))); assert.equal(de("ACEITE"), 11);
  assert.deepEqual([de("CEBOLLA"), de("PIMIENTO"), de("VINO")], [60, 50, 30]); assert.ok(a.cuadra); assert.ok(esPizca(merluza.ingredientes[6]));
  assert.equal(aporte(a.lineas).C < 1.05, true);
});
test("alimento nuevo: la verdura es libre aunque tenga 40 kcal y el muslo de pavo sale P", () => {
  assert.deepEqual(clasificar({ esVerdura: true, proteinas: 1, hidratos: 8, grasas: 0.4 }, "g")?.tipo, "V");
  assert.equal(clasificar({ nombre: "Muslo de pavo", proteinas: 20, hidratos: 0, grasas: 3.6 }, "g")?.tipo, "P");
  assert.equal(clasificar({ nombre: "Lentejas", proteinas: 22, hidratos: 56, grasas: 2 }, "g")?.tipo, "PC");
  assert.equal(clasificar({ nombre: "Cerveza", proteinas: 0, hidratos: 4, grasas: 0 }, "ml")?.tipo, "C");
  assert.equal(clasificar({ nombre: "Caldo", proteinas: 1, hidratos: 1, grasas: 0.3 }, "ml")?.tipo, "V");
  assert.equal(clasificar({ nombre: "Galleta", proteinas: 0, hidratos: 3, grasas: 0.4 }, "ud")?.tipo, "C");
  assert.deepEqual([racionCalculada("G", "g", 100, 900), racionCalculada("C", "g", 100, 77), racionCalculada("C", "ud", 1, 40)], [11, 130, 2.5]);
});
test("un plato con una verdura que ya es libre se completa hasta sus raciones", () => {
  const rac = { P: 1.5, C: 1, G: 1 }, x = M.aRaciones({ name: "Sopa campera", items: [["db161", 1], ["db20", 0.5], ["aceite", 1]], veg: [], steps: ["Sofríe las verduras."] }, rac, []);
  assert.ok(M.fits(x.items, rac), JSON.stringify(x.items)); assert.ok(x.items.some(([id]: [string]) => id === "db161"));
});
