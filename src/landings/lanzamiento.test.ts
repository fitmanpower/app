// Las variables y la cuenta atrás del lanzamiento en una landing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { conLanzamiento, normalizar, revisar } from "./modelo.ts";

const l = normalizar({ ajustes: { titulo: "Reto {{fecha_clase_1}}", embudo: "x" }, secciones: [{ columnas: [{ bloques: [
  { id: "a", tipo: "texto", variante: "titular", texto: "El {{ Fecha_clase_1 }} {{nada}}" }, { id: "b", tipo: "boton", texto: "Entrar", accion: "url", destino: "{{enlace_clase_1}}" },
  { id: "c", tipo: "cuenta", modo: "lanzamiento", lanz_k: "clase_2" }, { id: "d", tipo: "cuenta", modo: "lanzamiento" }, { id: "e", tipo: "cuenta", modo: "minutos", minutos: 5 }, { id: "f", tipo: "html", codigo: "{{nada}}" }] }] }] });
const d = { vars: { fecha_clase_1: "jueves 14 de enero", enlace_clase_1: "https://x.es/d/a/clase_1" }, fechas: { clase_2: "2027-01-15T18:00:00Z" }, primera: "2027-01-14T18:00:00Z" };
const bloques = (x: ReturnType<typeof normalizar>) => x.secciones[0].columnas[0].bloques as unknown as Record<string, unknown>[];

test("textos, botones y título con las variables; lo que no existe se limpia solo al publicar", () => {
  const p = conLanzamiento(l, d, true), b = bloques(p);
  assert.equal(p.ajustes.titulo, "Reto jueves 14 de enero"); assert.equal(b[0].texto, "El jueves 14 de enero "); assert.equal(b[1].destino, "https://x.es/d/a/clase_1"); assert.equal(b[5].codigo, "{{nada}}");
  assert.equal(bloques(conLanzamiento(l, d))[0].texto, "El jueves 14 de enero {{nada}}");
});
test("la cuenta atrás va a la fecha elegida o a la primera clase, y sin lanzamiento sale terminada", () => {
  const b = bloques(conLanzamiento(l, d, true));
  assert.deepEqual([b[2].modo, b[2].fecha, b[3].fecha, b[4].modo], ["fecha", "2027-01-15T18:00:00Z", "2027-01-14T18:00:00Z", "minutos"]);
  assert.equal(bloques(conLanzamiento(l, null, true))[2].fecha, undefined);
});
test("avisa de variables que no existen o sin embudo", () => {
  assert.match(revisar(l, d.vars).join(" "), /nada/);
  assert.match(revisar({ ...l, ajustes: { ...l.ajustes, embudo: undefined } }).join(" "), /ningún embudo/);
});
