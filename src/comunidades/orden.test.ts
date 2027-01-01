import assert from "node:assert/strict";
import { test } from "node:test";
import { coincide, ordenar, recolocar } from "./orden.ts";

const c = (id: string, orden: number | null, dia: number) => ({ id, nombre: id, orden, created_at: `2026-12-${dia}T10:00:00Z` });
const ids = (l: { id: string }[]) => l.map((x) => x.id).join(" ");

test("sin colocar ninguna, salen como hasta ahora: las más recientes primero", () => {
  assert.equal(ids(ordenar([c("a", null, 10), c("b", null, 12), c("c", null, 11)])), "b c a");
});
test("Mi orden respeta lo guardado y pone las nuevas primero", () => {
  assert.equal(ids(ordenar([c("a", 2, 10), c("b", 1, 11), c("nueva", null, 12)])), "nueva b a");
});
test("por nombre cuenta los números y por miembros va de más a menos", () => {
  assert.equal(ids(ordenar([c("Webinar 10", 1, 10), c("webinar 2", 2, 11)], "nombre")), "webinar 2 Webinar 10");
  assert.equal(ids(ordenar([c("a", 1, 10), c("b", 2, 11)], "miembros", (id) => (id === "b" ? 9 : 3))), "b a");
});
test("mover hacia abajo y hacia arriba", () => {
  assert.deepEqual(recolocar(["a", "b", "c"], ["a", "b", "c"], "a", "c"), ["b", "c", "a"]);
  assert.deepEqual(recolocar(["a", "b", "c"], ["a", "b", "c"], "c", "a"), ["c", "a", "b"]);
});
test("dentro de una carpeta, las de fuera no se mueven", () => {
  assert.deepEqual(recolocar(["x", "a", "y", "b"], ["a", "b"], "b", "a"), ["x", "b", "y", "a"]);
  assert.deepEqual(recolocar(["x", "a"], ["a"], "a", "x"), ["x", "a"]);
});
test("buscar no mira acentos, mayúsculas ni el orden de las palabras", () => {
  assert.ok(coincide("07/01 webinar", "WEBINAR ENERO 07/01"));
  assert.ok(coincide("dias", "Reto 5 días") && coincide("DÍAS", "reto 5 dias"));
  assert.ok(coincide("reto vip", "Reto 5 días", null, "Grupo VIP 1"));
  assert.ok(!coincide("webinar febrero", "WEBINAR ENERO 07/01"));
  assert.ok(coincide("  ", "lo que sea"));
});
