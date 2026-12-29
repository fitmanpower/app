import assert from "node:assert/strict";
import { test } from "node:test";
import { aplicarCambios, avisosMedida, esReact, leerSalida, midePreguntas, sinImagenes } from "./medida.ts";
import { revisarCopy } from "./motor.ts";

test("los cambios del agente se aplican enteros o no se aplican", () => {
  const h = "<h1>Hola</h1><p>uno</p><p>dos</p>";
  assert.equal(aplicarCambios(h, [{ buscar: "<h1>Hola</h1>", cambiar: "<h1>$& Adiós</h1>" }, { buscar: "dos", cambiar: "" }]).html, "<h1>$& Adiós</h1><p>uno</p><p></p>");
  const r = aplicarCambios(h, [{ buscar: "uno", cambiar: "x" }, { buscar: "<p>", cambiar: "x" }, { buscar: "tres", cambiar: "x" }]);
  assert.equal(r.html, h); assert.equal(r.mal.length, 2);
});
test("las imágenes incrustadas no van a la IA y vuelven a su sitio", () => {
  const foto = "data:image/png;base64," + "A".repeat(500), h = `<img src="${foto}"><img src="${foto}">`, { html, poner } = sinImagenes(h);
  assert.ok(html.length < 100); assert.equal(poner(html), h);
});
test("avisa de lo que no puede salir en una página", () => {
  assert.deepEqual(avisosMedida('<style>.grasa{}</style><button data-lm="whatsapp">Escribe</button>', revisarCopy), []);
  assert.equal(avisosMedida('<p>Quema grasa</p><input type="email"><script>window.claude.complete("x")</script>', revisarCopy).length, 4);
});
test("reconoce un artefacto de React y si la página mide las respuestas", () => {
  assert.ok(esReact('import { useState } from "react";\nexport default function App(){return <div className="p-4"/>}'));
  assert.ok(!esReact("<!DOCTYPE html><html><body><p>import x from \"y\"</p></body></html>"));
  assert.ok(midePreguntas('<button data-lm-pregunta="a">')); assert.ok(!midePreguntas("<button>a</button>"));
});
test("lee la respuesta del agente: página entera, retoques y cortes", () => {
  const p = leerSalida('<lm-respuesta>Hecho.</lm-respuesta>\n<lm-ficha>{"nombre":"Test"}</lm-ficha>\n<lm-pagina>\n```html\n<!DOCTYPE html>\n<p>a "b" \\n</p>\n```\n</lm-pagina>');
  assert.deepEqual(p, { respuesta: "Hecho.", ficha: { nombre: "Test" }, html: '<!DOCTYPE html>\n<p>a "b" \\n</p>', cambios: [], cortada: false });
  const c = leerSalida("<lm-respuesta>Ok</lm-respuesta><lm-buscar>\n  <h1>A</h1>\n</lm-buscar>\n<lm-poner>\n  <h1>B</h1>\n</lm-poner><lm-buscar>x</lm-buscar><lm-poner></lm-poner>");
  assert.deepEqual(c.cambios, [{ buscar: "  <h1>A</h1>", cambiar: "  <h1>B</h1>" }, { buscar: "x", cambiar: "" }]); assert.ok(!c.cortada);
  assert.ok(leerSalida("<lm-respuesta>Ok</lm-respuesta><lm-pagina><html>").cortada);
  assert.ok(leerSalida("<lm-respuesta>Ok</lm-respuesta><lm-buscar>x</lm-buscar><lm-poner>y").cortada);
  assert.deepEqual(leerSalida("<lm-respuesta>Yo lo dejaría así.</lm-respuesta>").cambios, []);
});
