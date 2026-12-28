import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { afines, avisosCopy, claveResultado, faltaPara, normalizar, perfilDe, resolver, revisarCopy, textosDe, type Entrega } from "./motor.ts";

const PROMESA = "Cómo perder peso incluyendo tu dulce favorito sin culpa y sin volver a empezar el lunes.";
const sql = readFileSync(new URL("../../../supabase/migrations/20270201_mkt_lead_magnets_modulo.sql", import.meta.url), "utf8");
const crudo = JSON.parse(sql.split("$config$")[1]), entrega = JSON.parse(sql.split("$entrega$")[1]) as Entrega;
const dulce = normalizar(crudo, "hibrido_2_pasos");

test("DULCE: la migración trae una configuración completa y con el copy de FitManpower", () => {
  assert.deepEqual(dulce, crudo);
  assert.ok(sql.includes(PROMESA));
  assert.deepEqual(faltaPara("hibrido_2_pasos", PROMESA, "dulce", dulce), []);
  assert.deepEqual(avisosCopy(dulce, PROMESA, entrega), []);
});
test("DULCE: las 20 combinaciones dan un resultado completo, sin variables a medias", () => {
  const [q1, q2] = dulce.preguntas;
  for (const a of q1.opciones) for (const b of q2.opciones) {
    const r = { dulce: a.id, despues: b.id, ...(a.libre ? { dulce_texto: "palmera de chocolate" } : {}) }, x = resolver(dulce, r);
    assert.equal(x.bloques.length, dulce.resultado.bloques.length, claveResultado(dulce, r));
    assert.ok(!/[{}]|undefined/.test(JSON.stringify(x.bloques.map((y) => [y.titulo, y.texto])) + x.titulo + x.whatsapp));
    assert.ok(x.bloques.every((y) => y.titulo));
  }
});
test("DULCE: el WhatsApp lleva lo que ha elegido o escrito", () => {
  const f = (r: Record<string, string>) => new URL(resolver(dulce, r).enlace);
  const u = f({ dulce: "helado", despues: "culpa" });
  assert.equal(u.origin + u.pathname, "https://wa.me/34679424382");
  assert.equal(u.searchParams.get("text"), "Carlos, hice el plan con helado y quiero perder peso sin vivir a dieta");
  assert.match(f({ dulce: "otro", dulce_texto: "donuts & café", despues: "culpa" }).searchParams.get("text")!, /con donuts & café y quiero/);
  assert.equal(claveResultado(dulce, { dulce: "helado", despues: "culpa" }), "helado:culpa");
});
test("reglas de copy", () => {
  for (const t of ["quemar grasa", "tu barriga", "un atracón", "composición corporal", "la glucosa", "lo vemos juntas", "Una dieta fácil", "Empieza tu dieta"]) assert.equal(revisarCopy(t).length, 1, t);
  for (const t of ["perder peso sin vivir a dieta", "Esto no es una dieta", "lo vemos juntos", "bajar kilos"]) assert.deepEqual(revisarCopy(t), [], t);
});
test("test con perfiles: gana el que más se repite y elige la variante", () => {
  const op = (id: string, perfil: string) => ({ id, t: id, perfil });
  const c = normalizar({ preguntas: ["a", "b", "c"].map((id) => ({ id, titulo: id, opciones: [op("x", "noche"), op("y", "prisa")] })),
    resultado: { titulo: "Eres {{perfil}}", bloques: [{ id: "k", segun: "_perfil", variantes: { noche: { texto: "N" }, prisa: { texto: "P" } } }] } }, "quiz_diagnostico");
  const r = { a: "x", b: "y", c: "y" };
  assert.equal(perfilDe(c, r), "prisa"); assert.equal(claveResultado(c, r), "prisa"); assert.equal(resolver(c, r).bloques[0].texto, "P");
});
test("faltaPara avisa de variables que no existen y de preguntas incompletas", () => {
  const c = normalizar({ preguntas: [{ id: "a", titulo: "A", opciones: [{ id: "x", t: "X" }] }], resultado: { titulo: "{{nada}}", bloques: [] } }, "hibrido_2_pasos");
  assert.match(faltaPara("hibrido_2_pasos", "p", "ok", c).join(" "), /2 preguntas.*al menos 2 opciones.*vacío.*\{\{nada\}\}/);
  assert.ok(textosDe(c).includes("{{nada}}"));
});
test("afines ordena por palabras en común", () => {
  const caso = (titulo: string, tema: string) => ({ titulo, tags: [], contenido: { tema } });
  assert.deepEqual(afines([caso("A", "cenas"), caso("B", "dulce y culpa"), caso("C", "culpa")], "Comer dulce sin culpa").map((c) => c.titulo), ["B", "C"]);
});
