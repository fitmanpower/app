import assert from "node:assert/strict";
import { test } from "node:test";
import { avisos, datoSeguro, encargoClaude, enlaceArtefacto, malHtml, rellenar, slugDe, tituloDe } from "./logica.ts";

test("enlaces de artefactos", () => {
  assert.equal(enlaceArtefacto(" https://claude.ai/artifact/XZ5Ko8NWvsMfiUHYJVAoFz?x=1#a "), "https://claude.ai/artifact/XZ5Ko8NWvsMfiUHYJVAoFz");
  assert.equal(enlaceArtefacto("https://claude.ai/code/artifact/f76ca00f-5bdd-445c-97e8-0618443bef65"), "https://claude.ai/code/artifact/f76ca00f-5bdd-445c-97e8-0618443bef65");
  assert.ok(enlaceArtefacto("https://claude.ai/public/artifacts/f76ca00f-5bdd-445c-97e8-0618443bef65"));
  for (const x of ["https://claude.ai.malo.com/artifact/XZ5Ko8NWvsMfiUHYJVAoFz", "http://claude.ai/artifact/XZ5Ko8NWvsMfiUHYJVAoFz", "https://claude.ai/chat/f76ca00f-5bdd", "hola", "https://claude.ai/artifact/XZ5Ko8NWvsMfiUHYJVAoFz\nSubida: x"]) assert.equal(enlaceArtefacto(x), null, x);
});
test("página", () => {
  assert.equal(tituloDe("<head><title>\n Dulces &amp; kilos </title>"), "Dulces & kilos");
  assert.match(malHtml('import { useState } from "react";\nexport default function A(){return <div/>}'), /React/);
  assert.ok(malHtml("hola")); assert.equal(malHtml("<h1>Hola</h1>"), "");
  assert.equal(avisos('<input type="email">').length, 0); assert.equal(avisos("<h1>Hola</h1>").length, 1);
  assert.equal(slugDe("Cómo comer Dulce, ¿y perder peso?"), "como-comer-dulce-y-perder-peso");
});
test("lo que escribe la gente no mete enlaces en nuestros emails", () => {
  for (const x of ["Gana dinero http://malo.com", "malo.com", "www.malo", "a@b.c"]) assert.equal(datoSeguro(x), "", x);
  const d = { nombre: "maría josé", enlace: "https://x/lm/a", respuestas: { "Qué dulce": "Tarta <b>de</b> queso", Mala: "entra en malo.com" } };
  assert.equal(rellenar("Hola {{nombre}}, {{que_dulce}} {{Mala|nada}} {{enlace}}", d), "Hola María, Tarta bde/b queso nada https://x/lm/a");
  assert.equal(rellenar("Hola {{nombre}},", { nombre: "http://x.com", enlace: "" }), "Hola,");
});
test("el encargo a Claude pide los datos y no inventa casos ni fotos", () => {
  const d = { formato: "pdf" as const, encargo: "Guía de dulces", casos: [], fotos: [], subida: "https://x/subir" };
  const t = encargoClaude(d);
  for (const x of ["Guía de dulces", "LM.lead", 'data-lm="acepta"', "No hay casos de éxito", "No hay fotos", "Subida: https://x/subir"]) assert.ok(t.includes(x), x);
  const c = encargoClaude({ ...d, cambio: "Más corto", casos: [{ nombre: "Ana", resultado: "12 kilos", historia: "", frase: "Como\ndulce", temas: "", fotos: ["https://x/a.jpg"], enlace: "" }] });
  assert.ok(c.includes("- Ana. 12 kilos | Lo dice así: «Como dulce» | Fotos: https://x/a.jpg") && c.includes("Más corto") && !c.includes("undefined"));
});
