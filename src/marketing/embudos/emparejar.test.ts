import assert from "node:assert/strict";
import { test } from "node:test";
import { emparejar } from "../../../supabase/functions/mkt-lanzamientos/emparejar.ts";

const c = (k: string, at: string, url = "") => ({ ed: "e", k, at, url });
const d = (id: string, at: string) => ({ id, at, titulo: "" });
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const AHORA = Date.parse("2027-01-10T10:00:00Z");

test("cada clase se queda con el directo de su hora", () => {
  const r = emparejar([c("clase_1", "2027-01-12T18:00:00Z"), c("clase_2", "2027-01-13T18:00:00Z")], [d("B", "2027-01-13T17:55:00Z"), d("A", "2027-01-12T18:00:00Z")], AHORA);
  assert.deepEqual(r.map((x) => [x.clase.k, x.url]), [["clase_1", yt("A")], ["clase_2", yt("B")]]);
});
test("un directo no vale para dos clases y gana la más cercana", () => {
  const r = emparejar([c("a", "2027-01-12T16:00:00Z"), c("b", "2027-01-12T18:00:00Z")], [d("A", "2027-01-12T18:10:00Z")], AHORA);
  assert.deepEqual(r.map((x) => [x.clase.k, x.url]), [["b", yt("A")]]);
});
test("un directo de otro día no se usa", () => assert.deepEqual(emparejar([c("a", "2027-01-12T18:00:00Z")], [d("A", "2027-01-11T18:00:00Z")], AHORA), []));
test("si el directo desaparece antes de la clase se quita el enlace; cuando ya ha empezado se conserva", () => {
  assert.equal(emparejar([c("a", "2027-01-12T18:00:00Z", yt("A"))], [], AHORA)[0].url, null);
  assert.deepEqual(emparejar([c("a", "2027-01-10T09:00:00Z", yt("A"))], [], AHORA), []);
});
