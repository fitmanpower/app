import assert from "node:assert/strict";
import { test } from "node:test";
import { contenidoDeIA, pantallasDeIA, porDibujar, ponerDibujo, type Catalogo } from "./desdeIA.ts";
import { accionesDe, avance, completo, contenidoNuevo, grupoDe, mandaEnlace, resumenAccion, revisar, sinOcultos, tipoMedia, tocan, type Contenido } from "./onboarding.ts";
import { bienvenidaCompleta, GUIAS_BIENVENIDA } from "./plantillaBienvenida.ts";

const cat: Catalogo = { formularios: [{ id: "f1", nombre: "Evaluación de hábitos" }], agendas: [{ id: "a1", nombre: "Llamada coach" }], guias: [{ id: "g1", nombre: "Fotos" }], programas: [], menus: [], equipo: [{ id: "e1", nombre: "Marta" }], dibujos: ["frente"], numeros: ["wa_1"] };
const vacio: Contenido = { ...contenidoNuevo("app"), pasos: [], flujo: [] }, V = "https://x.es/v.mp4";
const completa = () => bienvenidaCompleta({ fotos: "g1", grabarse: "g2", app: "g3" });

test("la bienvenida completa solo pide lo que tiene que poner la empresa", () => {
  const c = completa(), r = revisar(c), g = grupoDe(c)!;
  assert.equal(r.length, 6, r.join("\n")); for (const t of ["Ejercicio 1", "Ejercicio 3", "elige el calendario", "Head coach", "sube el vídeo"]) assert.ok(r.some((x) => x.includes(t)), t);
  assert.deepEqual([g.desde, g.nombre, g.miembros.length + g.fijos.length], ["closer", "Seg. {{nombre_completo}}", 4]); assert.ok(mandaEnlace(c));
  // Los mensajes, cuando ya ha entrado: el enlace, esperar 10 minutos y el vídeo desde el número de la empresa.
  const e = c.flujo.find((x) => x.cuando.t === "grupo")!.haz; assert.deepEqual(e.map((a) => a.tipo), ["mensaje", "esperar", "mensaje"]); assert.equal(resumenAccion(e[1]), "Esperar 10 minutos");
  assert.ok(e[2].tipo === "mensaje" && e[2].desde === "empresa" && e[2].media?.tipo === "video"); assert.equal(c.flujo[0].haz.length, 1);
  assert.deepEqual(sinOcultos(c).pasos.map((p) => p.tipo), ["contrato", "evaluacion", "archivos", "ejercicios", "cita", "app"]); assert.deepEqual(sinOcultos(c).pasos.map((p) => p.guia).filter(Boolean), ["g1", "g2"]); assert.equal(avance(sinOcultos(c), {}).total, 6); assert.ok(GUIAS_BIENVENIDA.every((x) => x.hacer().length >= 3));
});
test("lo intermedio no cuenta para acabar y nada salta hasta que entra", () => {
  const b = sinOcultos(completa()), c = { ...b, pasos: [...b.pasos.slice(0, 2), { id: "i", tipo: "intermedio" as const, titulo: "Ahora" }, ...b.pasos.slice(2)] }, h = Object.fromEntries(c.pasos.filter((p) => p.tipo !== "intermedio").map((p) => [p.id, { at: "2027-01-01T10:00:00Z" }])); assert.ok(completo(c, h));
  const m = (entro: string | null) => tocan(c, { estado: "en_curso", hechos: {}, entro, creado: "2027-01-01T10:00:00Z", marcha: {} }, Date.parse("2027-01-01T11:00:00Z")).map((x) => x.r.cuando.t);
  assert.ok(!m(null).includes("grupo")); assert.ok(m("2027-01-01T10:30:00Z").includes("grupo")); assert.deepEqual(["video/mp4", "audio/ogg", "image/png", "application/pdf"].map(tipoMedia), ["video", "audio", "imagen", "documento"]);
});
test("la IA crea un onboarding con nombres en vez de ids y sin inventar", () => {
  const c = contenidoDeIA({ pasos: [{ id: "form", tipo: "formulario", titulo: "Rellena", formulario: "evaluacion de habitos" }, { id: "form", tipo: "cita", agenda: "No existe" }, { tipo: "ejercicios", piezas: [{ t: "Plancha", url: "javascript:alert(1)" }] }],
    flujo: [{ cuando: { t: "empieza" }, haz: [{ tipo: "grupo", nombre: "G", desde: "wa_9", miembros: ["cliente", "hacker"], fijos: [{ id: "h", t: "Head coach", equipo: "marta" }], admins: ["h", "nadie"], foto: { modo: "una", una: { emoji: "💪", fondo: "rojo" } } }] }, { cuando: { t: "grupo" }, haz: [{ tipo: "mensaje", a: "grupo", desde: "wa_1", texto: "Hola {{enlace}}", respuestas: true, media: { tipo: "video" } }, { tipo: "webhook", url: "https://malo.es/x" }] }] }, vacio, cat, "logo");
  assert.equal(c.pasos[0].formulario, "f1"); assert.equal(c.pasos[1].agenda, null); assert.equal(new Set(c.pasos.map((p) => p.id)).size, 3); assert.deepEqual([c.pasos[2].piezas![0].url, c.pasos[2].piezas![0].video], [undefined, true]);
  const g = grupoDe(c)!, [, m, w] = accionesDe(c); assert.deepEqual([g.desde, g.miembros, g.fijos[0].equipo, g.admins, g.foto?.una], ["empresa", ["cliente"], "e1", ["h"], { emoji: "💪", fondo: "#f9b900" }]);
  assert.ok(m.tipo === "mensaje" && m.desde === "wa_1" && !m.respuestas && m.media?.url === ""); assert.ok(w.tipo === "webhook" && w.url === "");
  assert.throws(() => contenidoDeIA({ pasos: [{ tipo: "magia" }] }, vacio, cat), /No existe el paso «magia»/);
});
test("cambiar un texto no pierde vídeos, fotos ni lo que no se manda", () => {
  const a = completa(), ej = a.pasos.find((p) => p.tipo === "ejercicios")!, ult = a.flujo[1].haz[2]; ej.piezas![0].url = V; if (ult.tipo === "mensaje") ult.media!.url = V;
  const b = contenidoDeIA({ pasos: a.pasos.map((p) => ({ id: p.id, tipo: p.tipo, titulo: p.titulo + "!", ...(p.piezas ? { piezas: p.piezas.map((k) => ({ id: k.id, t: k.t })) } : {}) })), flujo: a.flujo.map((r) => ({ id: r.id, cuando: r.cuando, haz: r.haz.map((x) => ({ id: x.id, tipo: x.tipo, ...(x.id === ult.id ? { texto: "Hola", media: { tipo: "video" } } : {}) })) })) }, a, cat);
  assert.deepEqual(b.pasos.map((p) => ({ ...p, titulo: p.titulo.slice(0, -1) })), a.pasos); const n = b.flujo[1].haz[2]; assert.ok(n.tipo === "mensaje" && n.texto === "Hola" && n.media?.url === V);
  assert.deepEqual([grupoDe(b)!.fijos, grupoDe(b)!.nombre, grupoDe(b)!.admins], [grupoDe(a)!.fijos, grupoDe(a)!.nombre, grupoDe(a)!.admins]); assert.equal(contenidoDeIA({ orden: false }, a, cat).pasos, a.pasos);
});
test("explicaciones de la IA: dibujos de la app, los que hay que hacer y los que ya están", () => {
  const x = [{ titulo: "Pesa en crudo", bloques: [{ tipo: "comparar", items: [{ vale: "bien", t: "Así", dibujo: "frente" }, { vale: "mal", t: "Así no", pide: "arroz cocido en una báscula" }] }, { tipo: "imagen", dibujo: "no-existe", pide: "una báscula" }, { tipo: "lista", items: ["Uno", 2, null] }] }];
  const p = pantallasDeIA(x, [], ["frente"]), f = porDibujar(p); assert.deepEqual(f.map((i) => i.pide), ["arroz cocido en una báscula", "una báscula"]);
  const q = f.reduce((s, i) => ponerDibujo(s, i.id, V), p); assert.equal(porDibujar(q).length, 0);
  // Volver a mandarla entera no repite los dibujos; pedir otra cosa, sí.
  assert.equal(porDibujar(pantallasDeIA(q.map((s) => ({ ...s, bloques: s.bloques.map((b) => (b.tipo === "imagen" ? { id: b.id, tipo: b.tipo, pide: "una báscula" } : b)) })), q, ["frente"])).length, 0);
  assert.equal(porDibujar(pantallasDeIA(q.map((s) => ({ ...s, bloques: s.bloques.map((b) => (b.tipo === "imagen" ? { id: b.id, tipo: b.tipo, pide: "un plato" } : b)) })), q, ["frente"])).length, 1);
  assert.throws(() => pantallasDeIA([], [], []), /al menos una pantalla/); assert.throws(() => pantallasDeIA([{ bloques: [{ tipo: "html" }] }], [], []), /No existe el bloque/);
});
test("explicaciones de la IA: un vídeo solo con su enlace", () => {
  const u = "https://youtu.be/dQw4w9WgXcQ", [p] = pantallasDeIA([{ titulo: "A", bloques: [{ tipo: "video", url: u }, { tipo: "video", url: "javascript:1" }] }], [], []);
  assert.deepEqual(p.bloques.map((b) => (b.tipo === "video" ? b.url : null)), [u, ""]);
});
