import { test } from "node:test";
import assert from "node:assert/strict";
import { fichaDeUsuario } from "./ficha-usuario.ts";
import { coaches } from "../clientes/coaches.ts";

const eq = [
  { id: "1", nombre: "Marcos Martí", email: null, roles: ["coach"] },
  { id: "2", nombre: "Cristian Diana", email: "cris@x.com", roles: ["closer"] },
];
test("Enlaza por nombre la ficha que aún no tiene email", () => {
  assert.deepEqual(fichaDeUsuario(eq, { email: " Marcos@x.com", nombre: "marcos  marti", puesto: "coach" }), { id: "1", nombre: "marcos marti", email: "marcos@x.com", activo: true });
});
test("Por email: suma el puesto sin quitar lo que ya hacía", () => {
  assert.deepEqual(fichaDeUsuario(eq, { email: "cris@x.com", nombre: "Cristian Diana", puesto: "head_coach" }), { id: "2", nombre: "Cristian Diana", roles: ["closer", "coach"], activo: true });
});
test("Persona nueva; y un nombre igual con otro email no se pisa", () => {
  assert.deepEqual(fichaDeUsuario(eq, { email: "otro@x.com", nombre: "Cristian Diana", puesto: "marketing" }), { nombre: "Cristian Diana", email: "otro@x.com", roles: [], orden: 2 });
  assert.equal(fichaDeUsuario(eq, { email: "a@x.com", nombre: " ", puesto: "setter" }), null);
});
test("Solo se ofrecen coaches activos, y siempre el que ya tiene la clienta", () => {
  const t = [{ id: "a", name: "Zoe", active: true, roles: ["coach"] }, { id: "b", name: "Ana", active: true, roles: ["closer"] }, { id: "c", name: "Eva", active: false, roles: ["coach"] }];
  assert.deepEqual(coaches(t), [["a", "Zoe"]]);
  assert.deepEqual(coaches(t, "c"), [["c", "Eva"], ["a", "Zoe"]]);
});
