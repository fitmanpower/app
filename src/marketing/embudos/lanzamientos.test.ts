// Las variables del lanzamiento en los textos de calendarios y emails.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rellenar } from "../../../supabase/functions/mkt-agenda/logica.ts";
import { conEvento, revisar, variables } from "../../emails/email.ts";

const vars = { fecha_clase_1: "jueves 14 de enero", enlace_clase_1: "https://team.ejemplo.com/d/abc1234/clase_1", precio: "997 €" };
test("calendarios: valen una llave y dos, y lo que no existe se queda igual", () => {
  assert.equal(rellenar("Hola {nombre}, {{fecha_clase_1}} por {precio}. {otra} {{otra}}", { ...vars, nombre: "Ana" }), "Hola Ana, jueves 14 de enero por 997 €. {otra} {{otra}}");
});
test("calendarios: un nombre con llaves no se vuelve a sustituir", () => assert.equal(rellenar("{nombre}", { nombre: "{precio}", precio: "997" }), "{precio}"));
test("emails: textos y botones con las variables de su lanzamiento", () => {
  const ev = { at: "2027-01-14T18:00:00Z", vars };
  assert.equal(variables("El {{fecha_clase_1}}", { nombre: "Ana", evento: ev }), "El jueves 14 de enero");
  const c = conEvento({ bloques: [{ id: "a", t: "boton" as const, texto: "Entrar", url: "{{enlace_clase_1}}" }] }, ev);
  assert.equal((c.bloques[0] as { url: string }).url, vars.enlace_clase_1);
});
test("emails: avisa solo de las variables que no existen", () => {
  const c = { nombre: "x", asunto: "{{precio}} {{nada}}", previo: "hola", bloques: [{ id: "a", t: "texto" as const, texto: "Hola" }] };
  const t = revisar(c as never, true, vars).map((x) => x.t).join(" ");
  assert.match(t, /nada/); assert.doesNotMatch(t, /precio/);
});
