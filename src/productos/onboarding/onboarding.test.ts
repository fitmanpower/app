import assert from "node:assert/strict";
import { test } from "node:test";
import { abierto, accionesDe, avance, CANALES, completo, conBase, contenidoNuevo, cumple, diaInicio, espera, estaDentro, grupoDe, GRUPO_BASE, mandaEnlace, pantallaAlDia, participantes, pendiente, quienEntra, rellenar, rellenarPantallas, resumenAccion, revisar, sinVenta, telWa, tocan, video, webFuera, type Accion, type Contenido, type Momento, type Regla } from "./onboarding.ts";

const con = (x: Partial<Contenido>): Contenido => ({ ...contenidoNuevo(), ...x });
const at = "2027-01-01T10:00:00Z";

test("el onboarding nuevo se puede activar tal cual, sea cual sea el canal", () => {
  for (const { k } of CANALES) { const c = contenidoNuevo(k); assert.deepEqual(revisar(c), [], k); assert.ok(mandaEnlace(c), k); assert.equal(!!grupoDe(c), k === "grupo"); }
  assert.ok(!accionesDe(contenidoNuevo("app")).some((a) => a.tipo === "mensaje"));
});
test("revisar dice lo que falta", () => {
  assert.ok(revisar(con({ pasos: [] })).some((x) => x.includes("al menos un paso")));
  const r = revisar(con({ pasos: [{ id: "a", tipo: "formulario", titulo: "" }, { id: "b", tipo: "video", titulo: "V", url: "http://x.es" }] }), { formularios: [], numeros: 0 });
  for (const t of ["Paso 1: ponle un título", "Paso 1: elige el formulario", "Paso 2: pon el enlace", "ningún número conectado", "Evaluación inicial"]) assert.ok(r.some((x) => x.includes(t)), t);
  const falta = (cuando: Regla["cuando"], ...haz: Accion[]) => revisar(con({ flujo: [{ id: "r", cuando, haz }] })).join(" ");
  assert.match(falta({ t: "acaba" }, { id: "m", tipo: "mensaje", a: "grupo", desde: "", texto: "Hola" }), /no crea ninguno/);
  assert.match(falta({ t: "paso", paso: "x" }, { id: "m", tipo: "etiqueta", valor: "" }), /elige el paso.*escribe la etiqueta/); assert.match(falta({ t: "acaba" }), /añade qué se hace/);
  assert.match(falta({ t: "acaba" }, { id: "m", tipo: "webhook", url: "https://127.0.0.1/x" }), /webhook/); assert.match(falta({ t: "empieza" }, { id: "g", tipo: "grupo", ...GRUPO_BASE, foto: { modo: "una" } }), /elige su foto/);
});
test("solo se avisa a direcciones públicas", () => {
  assert.ok(webFuera("https://hooks.ejemplo.com/a?b=1")); for (const u of ["http://ejemplo.com", "https://127.0.0.1/", "https://[::1]/", "https://localhost/", "https://algo.internal/", "https://a:b@ejemplo.com/", "https://ejemplo.com:8080/", "https://0x7f.1/"]) assert.ok(!webFuera(u), u);
});
test("lo guardado con la primera versión se convierte sin perder nada", () => {
  const viejo = { pasos: [], email: true, grupo: { activo: true, nombre: "X", mensaje: "Hola {{enlace}}", admins: ["coach"] }, acciones: [{ id: "a", tipo: "menu", publicar: false }, { id: "b", tipo: "aviso", para: "coach", texto: "Listo" }, { id: "c", tipo: "mensaje", a: "grupo", texto: "Bien" }] };
  const c = conBase(viejo as never); assert.deepEqual(c.flujo.map((r) => r.cuando.t), ["empieza", "acaba"]); assert.deepEqual(accionesDe(c).map((a) => a.tipo), ["grupo", "mensaje", "email", "menu", "email", "mensaje"]);
  assert.equal(grupoDe(c)?.nombre, "X"); assert.equal(grupoDe(c)?.aprovechar, true); assert.ok(!("mensaje" in grupoDe(c)!)); assert.ok(mandaEnlace(c)); assert.deepEqual(conBase(c), c); assert.deepEqual(conBase(viejo as never), c);
  assert.deepEqual(conBase({ pasos: [], email: false, grupo: { activo: false }, acciones: [] } as never).flujo, []);
  assert.deepEqual(pantallaAlDia({ id: "p", titulo: "T", texto: "x", imagen: "https://x.es/a.png", marcas: [{ x: 1, y: 2, t: "a" }] } as never).bloques.map((b) => b.tipo), ["imagen", "texto"]);
});
test("la automatización: cuándo toca cada cosa", () => {
  const e = (id: string): Accion => ({ id, tipo: "etiqueta", valor: "x" }), dia = 86400_000, t0 = Date.parse("2027-01-04T10:00:00Z"), iso = (n: number) => new Date(n).toISOString();
  const c = con({ flujo: [{ id: "i", cuando: { t: "empieza" }, haz: [e("1"), { id: "w", tipo: "esperar", n: 1, u: "dias" }, e("2")] }, { id: "g", cuando: { t: "grupo" }, haz: [e("3")] }, { id: "p", cuando: { t: "paso", paso: "a" }, haz: [e("4")] }, { id: "f", cuando: { t: "acaba" }, haz: [e("5")] }, { id: "r", cuando: { t: "parado", dias: 2, veces: 2 }, haz: [e("6")] }] });
  const m = (x: Partial<Momento> = {}): Momento => ({ estado: "en_curso", hechos: {}, creado: iso(t0), marcha: {}, ...x }), ids = (x: Partial<Momento>, t = t0) => tocan(c, m(x), t).map((y) => y.r.id), fin = { at: iso(t0), i: 9, n: 1, fin: true };
  assert.deepEqual(ids({}), ["i"]); assert.deepEqual(ids({ marcha: { i: fin } }), []); assert.deepEqual(ids({ marcha: { i: fin }, entro: iso(t0), hechos: { a: { at: iso(t0) } } }), ["g", "p"]); assert.deepEqual(ids({ marcha: { i: fin }, estado: "terminado" }), ["f"]);
  // Espera: ni antes de tiempo, ni de madrugada si es de días.
  const w = (h: number) => ({ marcha: { i: { at: iso(t0), i: 1, n: 1, hasta: iso(h) } } }); assert.deepEqual(ids(w(t0 + dia), t0 + dia - 1), []); assert.deepEqual(ids(w(t0 + dia), t0 + dia), ["i"]); assert.deepEqual(ids(w(t0 + dia), t0 + dia + 14 * 3600_000), []); assert.ok(pendiente(c, m(w(t0 + dia)), t0));
  assert.equal(espera({ n: 2, u: "horas" }, t0), iso(t0 + 7200_000));
  // Parado: a los 2 días sin avanzar, como mucho 2 veces, y se vuelve a contar desde el último paso.
  const p = (n: number, at: number) => ({ i: fin, r: { at: iso(at), i: 9, n, fin: true } }); assert.deepEqual(ids({ marcha: { i: fin } }, t0 + 2 * dia), ["r"]); assert.deepEqual(ids({ marcha: p(1, t0 + 2 * dia) }, t0 + 3 * dia), []); assert.deepEqual(ids({ marcha: p(1, t0 + 2 * dia) }, t0 + 4 * dia), ["r"]); assert.deepEqual(ids({ marcha: p(2, t0 + 4 * dia) }, t0 + 9 * dia), []);
  assert.deepEqual(ids({ marcha: { i: fin }, hechos: { b: { at: iso(t0 + dia) } } }, t0 + 2 * dia), []); assert.deepEqual(ids({ marcha: { ...p(1, t0), f: fin }, estado: "terminado" }, t0 + 9 * dia), []);
  assert.equal(resumenAccion({ id: "x", tipo: "esperar", n: 1, u: "dias" }), "Esperar 1 día"); assert.equal(resumenAccion({ id: "x", tipo: "mensaje", a: "equipo", equipo: "e", desde: "", texto: "" }, () => "Marta"), "WhatsApp a Marta");
});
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
  const g = { ...GRUPO_BASE, fijos: [{ id: "hc", t: "Head coach" }], admins: ["coach", "hc", "closer"] };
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
test("vídeos de Loom y grabaciones de la app, dentro de la página", () => {
  const id = "0123456789abcdef0123456789abcdef", loom = { tipo: "iframe", url: `https://www.loom.com/embed/${id}` };
  assert.deepEqual(video(`https://www.loom.com/share/${id}?sid=x`), loom); assert.deepEqual(video(`https://www.loom.com/share/${id}`), loom); assert.deepEqual(video(loom.url), loom);
  assert.equal(video("https://www.loom.com/looms/videos"), null); assert.equal(video("https://x.es/v/abc_DEF-123456789")?.url.startsWith("https://x.es/e/"), true);
});
test("las explicaciones llevan variables en todos sus textos", () => {
  const h = "Hola, {{nombre}}", ps = [{ id: "a", titulo: h, bloques: [{ id: "1", tipo: "texto", t: h }, { id: "2", tipo: "aviso", emoji: "💡", t: h, color: "amarillo" }, { id: "3", tipo: "lista", estilo: "puntos", items: [h] }, { id: "4", tipo: "imagen", url: null, marcas: [{ x: 1, y: 1, t: h }] }, { id: "5", tipo: "comparar", items: [{ t: h, vale: "bien" }] }, { id: "6", tipo: "video", url: "https://youtu.be/dQw4w9WgXcQ" }] }] as unknown as Parameters<typeof rellenarPantallas>[0];
  const t = JSON.stringify(rellenarPantallas(ps, { nombre: "Ana" })); assert.equal(t.split("Hola, Ana").length, 7); assert.ok(!t.includes("{{")); assert.ok(t.includes("dQw4w9WgXcQ"));
});
test("un enlace sin venta: sin contrato, sin nada automático salvo que se pida y sin lo que necesita ficha", () => {
  const c = contenidoNuevo(), solo = sinVenta(c, false), todo = sinVenta(c, true);
  assert.ok(c.pasos.some((p) => p.tipo === "contrato")); assert.ok(!solo.pasos.some((p) => p.tipo === "contrato" || p.tipo === "grupo")); assert.deepEqual(solo.flujo, []);
  assert.ok(accionesDe(todo).some((a) => a.tipo === "grupo")); assert.ok(!accionesDe(todo).some((a) => ["menu", "programa", "seguimiento", "etiqueta"].includes(a.tipo)));
  const x = con({ flujo: [{ id: "r", cuando: { t: "paso", paso: "no" }, haz: [{ id: "a", tipo: "mensaje", a: "cliente", desde: "", texto: "x" }] }] }); assert.deepEqual(sinVenta(x, true).flujo, []);
  const f = con({ pasos: [{ id: "c", tipo: "contrato", titulo: "Firma" }, { id: "p", tipo: "app", titulo: "App" }] }); assert.deepEqual(sinVenta(f, false, "ct1").pasos.map((p) => [p.id, p.contrato]), [["c", "ct1"], ["p", undefined]]); assert.deepEqual(sinVenta(f, false).pasos.map((p) => p.id), ["p"]);
});
