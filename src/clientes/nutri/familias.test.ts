import assert from "node:assert/strict";
import { test } from "node:test";

const { deDespensa, familia, libresDePasos, redondearCompra } = await import(new URL("./familias.ts", import.meta.url).href);
const n = (x: string) => familia(x).nombre;

test("el mismo alimento con varios nombres va junto", () => {
  assert.equal(n("Pechuga de pollo (cruda)"), n("Pechuga de pollo"));
  assert.equal(n("Pavo en lonchas (aldi)"), n("Pechuga de pavo en lonchas (fiambre)"));
  assert.equal(n("Huevo entero"), n("Huevos cocidos (hacendado)"));
  assert.equal(n("Clara de huevo"), n("Claras líquidas pasteurizadas"));
  assert.deepEqual(familia("Arroz basmati (crudo)"), { nombre: "Arroz", tipo: "basmati" });
  assert.deepEqual(familia("Pan de centeno"), { nombre: "Pan", tipo: "centeno" });
});
test("lo que es distinto no se junta", () => {
  const xs = ["Pechuga de pavo (cruda)", "Pechuga de pavo en lonchas (fiambre)", "Pechuga de pollo", "Tomate", "Tomate triturado (bote)", "Pan rallado", "Pan proteico", "Pan integral", "Arroz blanco (crudo)", "Arroz inflado", "Leche desnatada", "Leche sin lactosa desnatada", "Leche de coco light", "Yema de huevo", "Huevo entero", "Pasta blanca (seca)", "Pasta de lentejas rojas"];
  assert.equal(new Set(xs.map(n)).size, xs.length);
});
test("despensa y redondeo", () => {
  assert.ok(deDespensa("Aceite de oliva virgen extra") && deDespensa("Especias variadas") && !deDespensa("Cebolla") && !deDespensa("Pan integral"));
  assert.deepEqual([3, 33, 142, 562].map(redondearCompra), [3, 35, 150, 570]);
});
test("las verduras que solo salen en los pasos también se compran", () => {
  assert.deepEqual(libresDePasos(["Libre, no cuenta raciones: pimientos, cebolla y tomate.", "Hornea 25 min."]), ["Pimientos", "Cebolla", "Tomate"]);
  assert.equal(n("Pimientos"), n("Pimiento rojo"));
});
