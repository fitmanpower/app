import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { etapasVisibles, expresion, filtrar, PANTALLAS, telefono } from "./logica.ts";

const buscar = (q: string) => filtrar(PANTALLAS, q, (p: string[]) => p[1], (p: string[]) => `${p[2]} ${p[4] ?? ""}`, 6).map((p: string[]) => p[0]);

test("todas las pantallas del buscador existen y no se repiten", () => {
  const base = new URL("../app/(panel)", import.meta.url).pathname;
  for (const [href] of PANTALLAS) {
    const ok = [href, href.replace("/marketing/", "/marketing/(instagram)/"), href.replace(/^\/metricas\/\w+$/, "/metricas/[panel]")].some((r) => existsSync(`${decodeURIComponent(base)}${r}/page.tsx`));
    assert.ok(ok, href);
  }
  assert.equal(new Set(PANTALLAS.map((p: string[]) => p[0])).size, PANTALLAS.length);
});
test("encuentra sin tildes, por otras palabras y con lo más parecido primero", () => {
  assert.equal(buscar("metricas ser")[0], "/metricas/servicio");
  assert.equal(buscar("CONTRATOS")[0], "/productos/contratos");
  assert.equal(buscar("recetas")[0], "/clientes/nutricion/recetario");
  assert.deepEqual(buscar("  "), []); assert.deepEqual(buscar("zzz"), []);
});
test("teléfonos con prefijo o espacios", () => {
  assert.equal(telefono("+34 612 34 56 78"), "612345678"); assert.equal(telefono("612 3"), "6123");
  assert.equal(telefono("12"), null); assert.equal(telefono("ana 612"), null);
});
test("la expresión encuentra con y sin tilde y no deja pasar signos", () => {
  assert.match("María Núñez", new RegExp(expresion("nunez"), "i")); assert.match("Maria", new RegExp(expresion("María"), "i"));
  assert.match("a.b+c@x.es", new RegExp(expresion("a.b+c@x.es"))); assert.doesNotMatch(expresion('a",(b)*\\'), /["(),*\\]/);
});
test("cada puesto busca solo entre las personas de su parte", () => {
  assert.equal(etapasVisibles(["crm_setting"]), null); assert.deepEqual(etapasVisibles(["crm_clientes"]), ["cliente"]);
  assert.ok(!etapasVisibles(["crm_llamadas"])!.includes("nuevo"));
});
