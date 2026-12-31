import assert from "node:assert/strict";
import { test } from "node:test";
import { desplegar, plegar } from "./codigo.ts";

const foto = "iVBOR" + "Ab9+/".repeat(900) + "==", pdf = "Zz8k".repeat(800);
const pagina = `<img src="data:image/png;base64,${foto}"><img src="data:image/png;base64,${foto}"><script>const L="${pdf}";const m="$& $1";</script>`;
test("las fotos se pliegan y vuelven exactamente igual", () => {
  const { codigo, archivos } = plegar(pagina);
  assert.equal(archivos.length, 2);
  assert.equal(codigo, `<img src="data:image/png;base64,[[archivo-1]]"><img src="data:image/png;base64,[[archivo-1]]"><script>const L="[[archivo-2]]";const m="$& $1";</script>`);
  assert.deepEqual(desplegar(codigo, archivos), { html: pagina, falta: "" });
});
test("cambiar el texto o pegar otro código entero no toca las fotos", () => {
  const { codigo, archivos } = plegar(pagina);
  assert.ok(desplegar(codigo.replace("const m", "const nuevo"), archivos).html.includes(foto));
  assert.equal(desplegar("<body>Otra</body>", archivos).html, "<body>Otra</body>");
});
test("una marca de otra página se avisa", () => { assert.equal(desplegar("<p>[[archivo-9]]</p>", plegar(pagina).archivos).falta, "[[archivo-9]]"); });
test("si la página ya usa esas marcas, no se pliega nada", () => { const p = pagina + "[[archivo-1]]"; assert.deepEqual(plegar(p), { codigo: p, archivos: [] }); assert.equal(desplegar(p, []).falta, ""); });
