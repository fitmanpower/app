import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { errorArchivo, erroresPlantilla, huecos, motivoRechazo, nombreMeta, pedirAMeta, rellenar, type NuevaPlantilla } from "./plantillas-wa.ts";

const base: NuevaPlantilla = { nombre: "bienvenida", idioma: "es", categoria: "MARKETING", titulo: "", media: null, cuerpo: "Hola {{nombre}}, bienvenida", ejemplos: { nombre: "Laura" }, pie: "", botones: [] };
const con = (x: Partial<NuevaPlantilla>) => erroresPlantilla({ ...base, ...x });

test("la copia de la función es igual", () => {
  const leer = (r: string) => readFileSync(new URL(r, import.meta.url), "utf8");
  assert.equal(leer("../../supabase/functions/mkt-wa-oficial/plantillas-wa.ts"), leer("./plantillas-wa.ts"));
});
test("nombre para Meta", () => {
  assert.equal(nombreMeta("Bienvenida al grupo ¡Año 2!"), "bienvenida_al_grupo_ano_2_");
  assert.equal(nombreMeta("  ñandú"), "nandu");
});
test("una plantilla correcta no da errores", () => assert.deepEqual(con({}), []));
test("huecos: ni al principio ni al final, con ejemplo y sin mezclar", () => {
  assert.equal(con({ cuerpo: "{{nombre}}, hola" }).length, 1);
  assert.equal(con({ cuerpo: "Hola {{nombre}}!" }).length, 1);
  assert.equal(con({ ejemplos: {} }).length, 1);
  assert.equal(con({ cuerpo: "Hola {{Nombre}} qué tal", ejemplos: { Nombre: "x" } }).length, 1);
  assert.equal(con({ cuerpo: "Hola {{1}} y {{nombre}} qué tal", ejemplos: { 1: "a", nombre: "b" } }).length, 1);
  assert.equal(con({ cuerpo: "Hola {{2}} qué tal", ejemplos: { 2: "a" } }).length, 1);
  assert.equal(con({ cuerpo: "Hola {{nombre} qué tal", ejemplos: {} }).length, 1);
});
test("límites de texto y botones", () => {
  assert.equal(con({ cuerpo: "a".repeat(1025) }).length, 1);
  assert.equal(con({ titulo: "a".repeat(61) }).length, 1);
  assert.equal(con({ pie: "a".repeat(61) }).length, 1);
  assert.equal(con({ botones: [{ tipo: "respuesta", texto: "a".repeat(26) }] }).length, 1);
  assert.equal(con({ botones: [{ tipo: "respuesta", texto: "Sí" }, { tipo: "respuesta", texto: "sí" }] }).length, 1);
  assert.equal(con({ botones: [{ tipo: "enlace", texto: "Ver", url: "fitmanpower" }] }).length, 1);
  assert.deepEqual(con({ botones: [{ tipo: "enlace", texto: "Ver", url: "https://fitmanpower.com/x" }] }), []);
});
test("archivos: tipo y tamaño", () => {
  assert.equal(errorArchivo("video", "video/mp4", 16 * 1024 * 1024), null);
  assert.match(errorArchivo("video", "video/mp4", 17 * 1024 * 1024)!, /17,0 MB/);
  assert.match(errorArchivo("video", "video/quicktime", 10)!, /MP4/);
  assert.match(errorArchivo("image", "image/webp", 10)!, /JPG/);
});
test("petición a Meta con vídeo, huecos con nombre y botones", () => {
  const p = pedirAMeta({ ...base, media: "video", pie: "Fitmanpower", botones: [{ tipo: "enlace", texto: "Web", url: "https://a.com" }, { tipo: "respuesta", texto: "Quiero" }] }, "4::h");
  assert.deepEqual(p, { name: "bienvenida", language: "es", category: "MARKETING", parameter_format: "NAMED", components: [
    { type: "HEADER", format: "VIDEO", example: { header_handle: ["4::h"] } },
    { type: "BODY", text: "Hola {{nombre}}, bienvenida", example: { body_text_named_params: [{ param_name: "nombre", example: "Laura" }] } },
    { type: "FOOTER", text: "Fitmanpower" },
    { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Quiero" }, { type: "URL", text: "Web", url: "https://a.com" }] },
  ] });
});
test("huecos con número: los ejemplos van por su orden", () => {
  const p = pedirAMeta({ ...base, cuerpo: "Para {{2}} de {{1}} hoy", ejemplos: { 1: "uno", 2: "dos" } });
  assert.deepEqual(p.components[0], { type: "BODY", text: "Para {{2}} de {{1}} hoy", example: { body_text: [["uno", "dos"]] } });
  assert.equal(p.parameter_format, "POSITIONAL");
});
test("vista y motivos", () => {
  assert.deepEqual(huecos("{{a}} {{ b }} {{a}}"), ["a", "b"]);
  assert.equal(rellenar("Hola {{a}} {{b}}", { a: "X" }), "Hola X {{b}}");
  assert.match(motivoRechazo("NONE"), /email/);
  assert.match(motivoRechazo("SCAM"), /engaño/);
});
