import { test } from "node:test";
import assert from "node:assert/strict";
import { faltan, trozos } from "./mensaje.ts";

const vars = { EnlaceClase1: "https://youtu.be/watch?v=_a_b_", hora_clase_1: "11:00", vacia: " " };

test("se lee como se enviará: variables puestas, formato y enlaces", () => {
  assert.deepEqual(trozos("A las *{{hora_clase_1}}* en {{ EnlaceClase1 }}.\n_Hoy_", vars), [
    { t: "A las " }, { t: "11:00", estilo: "b" }, { t: " en " }, { t: "https://youtu.be/watch?v=_a_b_", enlace: true }, { t: ".\n" }, { t: "Hoy", estilo: "i" },
  ]);
});

test("las variables vacías o que no existen se marcan, también dentro de una negrita", () => {
  assert.deepEqual(trozos("Entra: *{{vacia}}* {{otra}}", vars), [
    { t: "Entra: " }, { t: "vacia", falta: true, estilo: "b" }, { t: " " }, { t: "otra", falta: true },
  ]);
  assert.deepEqual(faltan(["{{vacia}} {{HORA_CLASE_1}}", null, "{{otra}} {{otra}} {{EnlaceClase1}}"], vars), ["vacia", "otra"]);
});

test("dos asteriscos no se esconden: solo cuenta uno a cada lado", () => {
  assert.deepEqual(trozos("la **clase**", vars), [{ t: "la *" }, { t: "clase", estilo: "b" }, { t: "*" }]);
  // Lo que hay entre dos negritas no se vuelve negrita.
  assert.deepEqual(trozos("**a** y **b**", vars).filter((x) => x.estilo).map((x) => x.t), ["a", "b"]);
  assert.deepEqual(trozos("2 * 3 * 4", vars), [{ t: "2 * 3 * 4" }]);
});
