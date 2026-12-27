import assert from "node:assert/strict";
import { test } from "node:test";
import { abierto, avance, completo, conBase, contenidoNuevo, cumple, diaInicio, estaDentro, participantes, quienEntra, rellenar, revisar, telWa, video, type Contenido } from "./onboarding.ts";

const con = (x: Partial<Contenido>): Contenido => ({ ...contenidoNuevo(), ...x });
const at = "2027-01-01T10:00:00Z";

test("el onboarding nuevo se puede activar tal cual", () => assert.deepEqual(revisar(contenidoNuevo()), []));
test("revisar dice lo que falta", () => {
  assert.ok(revisar(con({ pasos: [] })).some((x) => x.includes("al menos un paso")));
  const r = revisar(con({ pasos: [{ id: "a", tipo: "formulario", titulo: "" }, { id: "b", tipo: "video", titulo: "V", url: "http://x.es" }] }), { formularios: [], numeros: 0 });
  for (const t of ["Paso 1: ponle un título", "Paso 1: elige el formulario", "Paso 2: pon el enlace", "ningún número conectado", "Evaluación inicial"]) assert.ok(r.some((x) => x.includes(t)), t);
  const g = con({ acciones: [{ id: "m", tipo: "mensaje", a: "grupo", texto: "Hola" }] }); g.grupo = { ...g.grupo, activo: false };
  assert.ok(revisar(g).some((x) => x.includes("no crea grupo")));
});
test("conBase completa lo guardado con una versión anterior", () => { const c = conBase({ pasos: [], grupo: { nombre: "X" } as Contenido["grupo"] }); assert.equal(c.grupo.nombre, "X"); assert.equal(c.grupo.aprovechar, true); assert.deepEqual(c.acciones, []); });
test("los pasos se abren en orden y los opcionales no frenan", () => {
  const c = con({ orden: true, pasos: [{ id: "a", tipo: "texto", titulo: "A" }, { id: "b", tipo: "texto", titulo: "B", opcional: true }, { id: "c", tipo: "texto", titulo: "C" }] });
  assert.equal(abierto(c, {}, "a"), true); assert.equal(abierto(c, {}, "c"), false); assert.equal(abierto(c, { a: { at } }, "c"), true); assert.equal(abierto({ ...c, orden: false }, {}, "c"), true);
  assert.equal(completo(c, { a: { at }, c: { at } }), true); assert.equal(completo(c, { a: { at } }), false); assert.deepEqual(avance(c, { a: { at } }), { hechos: 1, total: 3 });
});
test("condición «Solo si»", () => {
  const si = { paso: "e", pregunta: "donde", valor: "En casa" };
  assert.equal(cumple(null, {}), true); assert.equal(cumple(si, {}), false); assert.equal(cumple(si, { e: { donde: "En casa" } }), true); assert.equal(cumple(si, { e: { donde: ["En casa", "Otro"] } }), true); assert.equal(cumple(si, { e: { donde: "Gimnasio" } }), false);
});
test("día en que empieza el entrenamiento, nunca antes de mañana", () => {
  // 27-12-2026 es domingo.
  assert.equal(diaInicio("manana", "2026-12-27", null), "2026-12-28"); assert.equal(diaInicio("lunes", "2026-12-27", null), "2026-12-28"); assert.equal(diaInicio("lunes", "2026-12-28", null), "2027-01-04");
  assert.equal(diaInicio("inicio", "2026-12-27", "2027-01-11"), "2027-01-11"); assert.equal(diaInicio("inicio", "2026-12-29", "2026-12-01"), "2027-01-04");
});
test("quién entra en el grupo: sin repetidos ni quien lo crea, y avisa de quien no tiene teléfono", () => {
  const g = { ...contenidoNuevo().grupo, miembros: ["cliente", "coach", "closer"] as Contenido["grupo"]["miembros"], fijos: [{ id: "hc", t: "Head coach" }], admins: ["coach", "hc", "closer"] };
  const de: Record<string, { nombre: string; tel: string | null }> = { cliente: { nombre: "Lucía", tel: "644 444 441" }, coach: { nombre: "Pablo", tel: "+34622222222" }, closer: { nombre: "Marta", tel: null }, hc: { nombre: "Head coach", tel: "0034622222222" } };
  const r = quienEntra(g, (k) => de[k] ?? null, "34600000001");
  assert.deepEqual(r.entran.map((e) => e.tel), ["34644444441", "34622222222"]); assert.deepEqual(r.sinTel, ["Marta"]); assert.deepEqual(r.admins, ["34622222222"]);
  assert.deepEqual(quienEntra(g, (k) => de[k] ?? null, "34622222222").admins, []);
  assert.equal(telWa("644444441"), "34644444441"); assert.equal(telWa("+351 912345678"), "351912345678");
});
test("si está dentro o no se puede saber", () => {
  const p = participantes({ participants: [{ id: "1@lid", phoneNumber: "34644444441@s.whatsapp.net" }, { id: "2@lid" }] });
  assert.equal(p.ocultos, 1); assert.equal(estaDentro(p, "644444441"), true); assert.equal(estaDentro(p, "600000009"), null); assert.equal(estaDentro(p, "600000009", 3), null); assert.equal(estaDentro(p, "600000009", 2), true);
  assert.equal(estaDentro(participantes([{ id: "34644444441@s.whatsapp.net" }]), "600000009", 1), false);
});
test("vídeos y variables", () => {
  assert.deepEqual(video("https://youtu.be/dQw4w9WgXcQ"), { tipo: "youtube", id: "dQw4w9WgXcQ" }); assert.equal(video("https://vimeo.com/123/abcdef12")?.tipo, "iframe"); assert.equal(video("https://x.es/a.mp4?t=1")?.tipo, "archivo"); assert.equal(video("javascript:alert(1)"), null); assert.equal(video("https://x.es/pagina"), null);
  assert.equal(rellenar("Hola {{ nombre }} {{nada}}", { nombre: "Ana" }), "Hola Ana {{nada}}");
});
