import assert from "node:assert/strict";
import { test } from "node:test";
import { filtroCloser, filtroSetting, funcionesDe, plural, quienAccede, type Funcion } from "./numeros-wa.ts";

const n = (numero: string, funciones: Funcion[], equipo_id: string | null = null) => ({ numero, funciones, equipo_id });

test("Setting quita los números que no tienen esa función, aunque tengan otras", () => {
  assert.deepEqual(filtroSetting([n("a", ["setting", "comunidades"]), n("b", ["closer"]), n("c", ["comunidades"])]), { sin: ["b", "c"] });
});
test("Llamadas de venta: el número del closer y los de empresa, no el personal de otro closer", () => {
  const l = [n("a", ["closer"], "ana"), n("b", ["closer"], "luis"), n("e", ["setting", "closer"]), n("s", ["setting"])];
  assert.deepEqual(filtroCloser(l, "ana"), { solo: ["a", "e"] });
  assert.deepEqual(filtroCloser(l), { solo: ["a", "b", "e"] });
  assert.deepEqual(filtroCloser([l[1]], "ana"), { solo: ["b"] });
});
test("La API oficial no ofrece Soporte", () => assert.equal(funcionesDe("api").some((f) => f.k === "soporte"), false));
test("Quién accede, en una frase", () => {
  const puestos = [{ k: "admin", t: "Administrador" }, { k: "setter", t: "Setter" }, { k: "marketing", t: "Marketing" }], equipo = [{ id: "1", nombre: "Ana" }];
  assert.equal(quienAccede({ puestos: [], personas: [] }, puestos, equipo), "Administradores");
  assert.equal(quienAccede({ puestos: ["setter"], personas: [] }, puestos, equipo), "Administradores y Setters");
  assert.equal(quienAccede({ puestos: ["setter", "marketing"], personas: ["1"] }, puestos, equipo), "Administradores, Setters, Marketing y Ana");
  assert.deepEqual(["Closer", "Coach", "Head coach"].map(plural), ["Closers", "Coaches", "Head coach"]);
});
