import assert from "node:assert/strict";
import { test } from "node:test";
import { contenidoDeIA, type Catalogo } from "./desdeIA.ts";
import { accionesDe, conIA, contenidoNuevo, resumenAccion, revisar, type Accion } from "./onboarding.ts";
import { charla, leerIA, pedido, type Dicho } from "./redactar.ts";

const G = "1203@g.us", TEL = "+34 611 111 111", V = { nombre: "Eva", nombre_completo: "Eva Ruiz", programa: "Programa", coach: "Marta", enlace: "https://x.test/bienvenida/abc", enlace_grupo: "https://chat.whatsapp.com/Z", panel: "https://x.test/p" };
const d = (h: number, x: Partial<Dicho>): Dicho => ({ at: `2027-01-0${h}T10:00:00Z`, nos: false, texto: "hola", contacto: "34611111111", ...x });

test("la conversación va en orden y dice quién habla, también en el grupo", () => {
  const t = charla([d(3, { contacto: G, autor: "Marta", autor_tel: "34622222222", texto: "¡Bienvenida!" }), d(1, { texto: "Estoy de\nviaje" }), d(2, { nos: true, texto: "Sin prisa" }), d(4, { contacto: G, autor: "Eva", autor_tel: "34611111111", texto: null, transcripcion: "Un audio" }), d(5, { contacto: G, autor: "Nadie", texto: "" })], TEL).split("\n");
  assert.deepEqual(t.map((l) => l.replace(/^\[.* · (\w+)\]/, "$1")), ["privado CLIENTE: Estoy de viaje", "privado EQUIPO: Sin prisa", "grupo EQUIPO (Marta): ¡Bienvenida!", "grupo CLIENTE: Un audio", "grupo Nadie: (un archivo)"]);
  const m = charla(Array.from({ length: 90 }, (_, i) => d(1, { at: new Date(1.8e12 + i * 6e4).toISOString(), texto: `n${i} ` + "x".repeat(500) })), TEL); assert.ok(m.length <= 9000 && m.includes("n89 ") && !m.includes("n0 "));
});
test("a la IA no se le dan sus enlaces y en el grupo no cuenta lo privado", () => {
  const a = { texto: "Hola {{nombre}}, sigue aquí: {{enlace}}", ia: { di: "Que hable con {{coach}}", parar: true }, a: "grupo" as const, media: null }, x = { empresa: "Acme", firma: "", vars: V, hechos: [], faltan: ["Fotos"], charla: "", parar: true, ahora: 1.8e12 }, p = pedido(a, x), todo = p.sistema + p.datos;
  assert.ok(!todo.includes("https://") && todo.includes("Hola Eva, sigue aquí: {{enlace}}") && todo.includes("Que hable con Marta") && todo.includes("Acme") && todo.includes("Fotos")); assert.match(p.sistema, /grupo con más gente/); assert.match(p.sistema, /CUÁNDO NO MANDARLO/);
  const q = pedido({ ...a, a: "cliente" }, { ...x, parar: false }); assert.ok(!q.sistema.includes("grupo con más gente") && !q.sistema.includes("CUÁNDO NO"));
});
test("lo que escribe la IA lleva siempre el enlace y nunca uno inventado", () => {
  const B = "Hola {{nombre}}: {{enlace}}", lee = (x: unknown, parar = true, base = B) => leerIA(x, base, V, parar);
  assert.deepEqual(lee({ mandar: true, texto: "«Buen viaje, sigue en {{enlace}}»" }), { mandar: true, texto: `Buen viaje, sigue en ${V.enlace}` });
  assert.deepEqual(lee({ texto: "Buen viaje" }), { mandar: true, texto: `Buen viaje\n${V.enlace}` });
  assert.deepEqual(lee({ mandar: true, texto: "Mira" }, true, "Mira https://a.test/x."), { mandar: true, texto: "Mira\nhttps://a.test/x." });
  for (const t of ["", "Entra en https://malo.test", "Entra en www.malo.test", "Hola {{telefono}} {{enlace}}", "a".repeat(2001)]) assert.throws(() => lee({ mandar: true, texto: t }));
  assert.throws(() => lee({ mandar: true, texto: "Ve a {{enlace}}" }, true, "Hola")); assert.throws(() => lee(null));
  assert.deepEqual(lee({ mandar: false, texto: "", motivo: "quiere dejarlo." }), { mandar: false, motivo: "quiere dejarlo" });
  assert.deepEqual(lee({ mandar: false, texto: "Hola {{enlace}}" }, false), { mandar: true, texto: `Hola ${V.enlace}` });
});
test("solo al cliente o a su grupo, y siempre con un texto de base", () => {
  const m = (x: object) => ({ id: "m", tipo: "mensaje", a: "cliente", desde: "", texto: "Hola {{enlace}}", ia: { di: "", parar: true }, ...x }) as Accion;
  assert.ok(conIA(m({})) && conIA(m({ a: "grupo" })) && !conIA(m({ a: "coach" })) && !conIA(m({ ia: null }))); assert.match(resumenAccion(m({})), /escrito por la IA/);
  const c = { ...contenidoNuevo("privado"), flujo: [{ id: "r", cuando: { t: "empieza" as const }, haz: [m({ texto: "", media: { tipo: "audio", url: "https://x.test/a.ogg" } })] }] }; assert.ok(revisar(c).some((x) => x.includes("texto del WhatsApp de la IA")));
});
test("el asistente puede ponerlo, quitarlo y no lo pierde", () => {
  const cat: Catalogo = { formularios: [], agendas: [], guias: [], programas: [], menus: [], equipo: [], dibujos: [], numeros: [] }, base = { ...contenidoNuevo("privado"), flujo: [] };
  const pide = (x: object, antes = base) => contenidoDeIA({ flujo: [{ id: "r", cuando: { t: "empieza" }, haz: [{ id: "m", tipo: "mensaje", a: "cliente", texto: "Hola", ...x }] }] }, antes, cat, ""), ia = (c: typeof base) => { const a = accionesDe(c)[0]; return a.tipo === "mensaje" ? a.ia ?? null : undefined; };
  const uno = pide({ ia: { di: "Algo" } }); assert.deepEqual(ia(uno as typeof base), { di: "Algo", parar: true }); assert.deepEqual(ia(pide({ texto: "Otro" }, uno as typeof base) as typeof base), { di: "Algo", parar: true });
  assert.equal(ia(pide({ ia: null }, uno as typeof base) as typeof base), null); assert.equal(ia(pide({ a: "coach", ia: { di: "x" } }) as typeof base), null);
});
