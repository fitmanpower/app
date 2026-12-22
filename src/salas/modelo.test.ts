import { test } from "node:test";
import assert from "node:assert/strict";
import { aSegundos, botonActivo, curva, enPantalla, etiqueta, falta, faseDe, fuenteDe, hms, lineasChat, nuevaCue, type Cue, type Visita } from "./modelo.ts";

const T = Date.parse("2027-01-05T19:00:00Z"), iso = (s: number) => new Date(T + s * 1000).toISOString();
const base = { empieza: iso(0), fin: iso(14400), directo_desde: null, terminada_at: null, duracion_s: 3600, directo: "https://youtu.be/abcdefghijk" };
const cue = (c: Partial<Cue>): Cue => ({ ...nuevaCue("equipo", 0), texto: "x", ...c });

test("tiempos", () => {
  assert.equal(aSegundos("12"), 720); assert.equal(aSegundos("1:02:05"), 3725); assert.equal(aSegundos("3:75"), null); assert.equal(aSegundos("a"), null);
  assert.equal(hms(3725), "1:02:05"); assert.equal(hms(-30), "-0:30");
});
test("fases de cada modo", () => {
  assert.equal(faseDe({ ...base, modo: "directo" }, T - 1), "antes");
  assert.equal(faseDe({ ...base, modo: "directo" }, T), "directo");
  assert.equal(faseDe({ ...base, modo: "directo", directo: null }, T), "esperando");
  assert.equal(faseDe({ ...base, modo: "video", fin: iso(3600) }, T + 3600e3), "fin");
  assert.equal(faseDe({ ...base, modo: "mixto" }, T + 10e3), "video");
  assert.equal(faseDe({ ...base, modo: "mixto" }, T + 3601e3), "directo");
  assert.equal(faseDe({ ...base, modo: "mixto", directo_desde: iso(5) }, T + 10e3), "directo");
  assert.equal(faseDe({ ...base, modo: "directo", terminada_at: iso(60) }, T + 61e3), "fin");
});
test("en pantalla: lo programado sale y se va; lo de a mano manda", () => {
  const s = { guion: [cue({ id: "a", s: 60, dur: 20 }), cue({ id: "b", s: 500, dur: 20 })], lanzados: { b: 65 } as Record<string, number>, en_pantalla: null };
  assert.equal(enPantalla(s, 59), null); assert.equal(enPantalla(s, 61)?.id, "a"); assert.equal(enPantalla(s, 66)?.id, "b"); assert.equal(enPantalla(s, 90), null);
  assert.equal(enPantalla({ ...s, en_pantalla: { id: "m1", tipo: "chat", texto: "hola" } }, 61)?.id, "m1");
});
test("el botón se queda hasta el final y no sale sin enlace", () => {
  const b = cue({ tipo: "boton", s: 100, dur: 0, url: "https://a.b" });
  assert.equal(botonActivo({ guion: [b], lanzados: {}, en_pantalla: null }, 9999)?.id, b.id);
  assert.equal(botonActivo({ guion: [{ ...b, url: "" }], lanzados: {}, en_pantalla: null }, 9999), null);
});
test("lo programado siempre lleva su etiqueta", () => {
  assert.match(etiqueta({ tipo: "anterior", origen: "noviembre" })!, /edición anterior · noviembre/);
  assert.match(etiqueta({ tipo: "anterior" })!, /edición anterior/);
  assert.equal(falta(cue({ tipo: "anterior" })), "Falta de qué edición es");
  const l = lineasChat({ guion: [cue({ tipo: "ia", nombre: "Marta", s: 10 }), cue({ tipo: "anterior", nombre: "Ana", origen: "nov", s: 5 })], lanzados: {}, en_pantalla: null, empieza: iso(0), ajustes: {} },
    [{ id: 1, n: "Luz", t: "hola", e: false, a: iso(7) }], 20);
  assert.deepEqual(l.map((x) => [x.nombre, x.eti]), [["Ana", "Pregunta de una edición anterior · nov"], ["Luz", null], ["Asistente de IA", "Asistente de IA"]]);
});
test("una pregunta guardada no se repite en la fecha en que se hizo", () => {
  const g = { guion: [cue({ tipo: "anterior", origen: "nov", s: 5, no_en: "h", pantalla: true })], lanzados: {}, en_pantalla: null, empieza: iso(0), ajustes: {} };
  assert.equal(lineasChat({ ...g, id: "h" }, [], 9).length, 0); assert.equal(enPantalla({ ...g, id: "h" }, 9), null);
  assert.equal(lineasChat({ ...g, id: "otra" }, [], 9).length, 1);
});
test("vídeo y curva", () => {
  assert.deepEqual(fuenteDe("https://www.youtube.com/live/u8p40m9WGdM?si=1"), { tipo: "youtube", id: "u8p40m9WGdM" });
  assert.equal(fuenteDe("https://loom.com/x"), null);
  const v = (a: number, b: number) => ({ s_entra: a, s_ult: b }) as Visita;
  assert.deepEqual(curva([v(0, 130), v(70, 100)]), [1, 2, 1]);
});
