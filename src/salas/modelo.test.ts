import test from "node:test";
import assert from "node:assert/strict";
import {
  aSegundos, botonActivo, buscarPreguntaParecida, cuandoPedirNombre, curva, enPantalla, etiqueta,
  etiquetaPanel, faseDe, fuenteDe, hms, lineasChat, miniaturaPendiente, nombreParticipanteIA, qaPendientes,
  debeDispararMomentoAhora, elegirParticipanteParaMensaje, elegirParticipanteParaQa, elencoParticipantes, esElegibleRespuestaParticipante, finMomento, intervaloParticipantes, momentoActivoEn, momentosPendientes, parsearNombres, reglaReactiva, replayDisponible, resolverQa, similitudPregunta, type AjustesParticipantesIA, type Cue, type Mensaje, type Visita,
} from "./modelo.ts";

const T0 = Date.parse("2026-12-20T18:00:00Z");
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();
const cue = (x: Partial<Cue>): Cue => ({ id: "c1", s: 60, dur: 20, tipo: "ia", texto: "hola", ...x });
const msj = (id: number, n: string, t: string, s: number, e = false): Mensaje => ({ id, n, t, e, a: iso(s) });

test("tiempos: hms y aSegundos", () => {
  assert.equal(hms(0), "0:00");
  assert.equal(hms(3725), "1:02:05");
  assert.equal(hms(-30), "-0:30");
  assert.equal(aSegundos("12"), 720);
  assert.equal(aSegundos("12:30"), 750);
  assert.equal(aSegundos("1:02:05"), 3725);
  assert.equal(aSegundos("1:65"), null);
  assert.equal(aSegundos("hola"), null);
});

test("fases: antes, vídeo sincronizado, paso a directo y fin", () => {
  const base = { modo: "mixto" as const, empieza: iso(0), fin: iso(3600), directo_desde: null, terminada_at: null, duracion_s: 600, directo: "https://youtu.be/dQw4w9WgXcQ" };
  assert.equal(faseDe(base, T0 - 1000), "antes");
  assert.equal(faseDe(base, T0 + 100_000), "video");
  assert.equal(faseDe(base, T0 + 600_000), "directo");
  assert.equal(faseDe({ ...base, directo: null }, T0 + 600_000), "esperando");
  assert.equal(faseDe({ ...base, directo_desde: iso(300) }, T0 + 350_000), "directo");
  assert.equal(faseDe({ ...base, terminada_at: iso(200) }, T0 + 250_000), "fin");
  assert.equal(faseDe(base, T0 + 3600_000), "fin");
});

test("sin fecha: la sala está abierta antes de la clase, con chat y sin nada programado", () => {
  assert.equal(faseDe({ modo: "video", empieza: null, fin: null, directo_desde: null, terminada_at: null, duracion_s: 600, directo: null }, T0), "antes");
  const s = { guion: [cue({ s: 0, pantalla: true })], lanzados: {}, en_pantalla: null, empieza: null, ajustes: {} };
  assert.deepEqual(lineasChat(s, [msj(1, "Rosa", "hola", 0)], NaN).map((l) => l.texto), ["hola"]);
  assert.equal(enPantalla(s, NaN), null);
});

test("pedir nombre configurable: chat por defecto, entrada si se elige o si pide email", () => {
  assert.equal(cuandoPedirNombre({}), "chat");
  assert.equal(cuandoPedirNombre({ pedir_nombre: "chat" }), "chat");
  assert.equal(cuandoPedirNombre({ pedir_nombre: "entrada" }), "entrada");
  assert.equal(cuandoPedirNombre({ pedir_nombre: "chat", pedir_email: true }), "entrada");
});

test("lo destacado en pantalla: manda lo manual sobre el guion", () => {
  const s = { guion: [cue({ s: 60, dur: 20, pantalla: true })], lanzados: {}, en_pantalla: null };
  assert.equal(enPantalla(s, 59), null);
  assert.equal(enPantalla(s, 60)?.id, "c1");
  assert.equal(enPantalla(s, 80), null);
  assert.equal(enPantalla({ ...s, lanzados: { c1: 100 } }, 105)?.id, "c1");
  assert.equal(enPantalla({ ...s, en_pantalla: { id: "m1", tipo: "chat", texto: "hola" } }, 61)?.id, "m1");
});

test("el botón se queda hasta el final y no sale sin enlace", () => {
  const b = cue({ tipo: "boton", s: 100, dur: 0, url: "https://a.b" });
  assert.equal(botonActivo({ guion: [b], lanzados: {}, en_pantalla: null }, 9999)?.id, b.id);
  assert.equal(botonActivo({ guion: [{ ...b, url: "" }], lanzados: {}, en_pantalla: null }, 9999), null);
});

test("sala pública sin delatores: solo el equipo lleva etiqueta, los comentarios IA llevan nombre realista", () => {
  assert.equal(etiqueta({ tipo: "ia" }), null);
  assert.equal(etiqueta({ tipo: "qa" }), null);
  assert.equal(etiqueta({ tipo: "anterior", origen: "noviembre" }), null);
  assert.equal(etiqueta({ tipo: "equipo" }), "Equipo");
  assert.match(etiquetaPanel({ tipo: "qa" }), /Q&A/);
  assert.match(etiquetaPanel({ tipo: "ia" }), /IA/);

  const l = lineasChat(
    {
      guion: [
        cue({ id: "ia1", tipo: "ia", nombre: "Marta", s: 10, texto: "Qué claro lo explicas" }),
        cue({ id: "ia2", tipo: "ia", s: 12, texto: "Totalmente cierto" }),
        cue({ id: "eq1", tipo: "equipo", nombre: "Carlos", s: 15, texto: "Bienvenidas" }),
      ],
      lanzados: {}, en_pantalla: null, empieza: iso(0), ajustes: {},
    },
    [msj(1, "Luz", "hola", 7)],
    20,
  );
  assert.deepEqual(
    l.map((x) => [x.nombre, x.eti]),
    [
      ["Luz", null],
      ["Marta", null],
      [nombreParticipanteIA({ id: "ia2" }), null],
      ["Carlos", "Equipo"],
    ],
  );
});

test("Q&A inteligente: si una asistente hizo una pregunta parecida, pincha su mensaje real", () => {
  const q = cue({
    id: "qa1", tipo: "qa", s: 600, dur: 25, pantalla: true,
    nombre: "Carmen",
    tema: "menopausia metabolismo lento dietas",
    texto: "¿Y si con la menopausia ya ninguna dieta me funciona porque tengo el metabolismo lento?",
  });
  const mensajes = [
    msj(1, "Ana", "Hola desde Valencia!", 10),
    msj(2, "Sonia", "Carlos, yo estoy en menopausia y siento que tengo el metabolismo lento, ¿esto sirve para mí?", 480),
    msj(3, "Carlos", "Ahora respondo a todo", 500, true),
  ];

  assert.ok(similitudPregunta(q.tema!, mensajes[1].t) >= 0.35);
  assert.equal(buscarPreguntaParecida(q, mensajes, undefined, T0)?.id, 2);

  const s = { guion: [q], lanzados: {}, en_pantalla: null, empieza: iso(0), ajustes: {} };
  const pin = enPantalla(s, 605, mensajes);
  assert.equal(pin?.nombre, "Sonia");
  assert.equal(pin?.texto, mensajes[1].t);

  const chat = lineasChat(s, mensajes, 605);
  assert.equal(chat.filter((x) => x.nombre === "Carmen").length, 0);
  assert.equal(chat.filter((x) => x.nombre === "Sonia").length, 1);
});

test("Q&A inteligente: si nadie preguntó algo parecido, publica desde usuaria IA y la pincha", () => {
  const q = cue({
    id: "qa2", tipo: "qa", s: 600, dur: 25, pantalla: true,
    nombre: "Elena",
    tema: "ansiedad dulce noches",
    texto: "¿Cómo se controla la ansiedad por el dulce por las noches?",
  });
  const mensajes = [
    msj(1, "Ana", "Hola desde Sevilla!", 20),
    msj(2, "Pilar", "Qué buena clase", 300),
  ];

  assert.equal(buscarPreguntaParecida(q, mensajes, undefined, T0), null);

  const s = { guion: [q], lanzados: {}, en_pantalla: null, empieza: iso(0), ajustes: {} };
  const pin = enPantalla(s, 610, mensajes);
  assert.equal(pin?.nombre, "Elena");
  assert.equal(pin?.texto, q.texto);

  const chat = lineasChat(s, mensajes, 610);
  assert.equal(chat.filter((x) => x.nombre === "Elena" && x.texto === q.texto).length, 1);
});

test("Q&A resuelto en servidor prevalece y no duplica mensaje insertado en chat", () => {
  const q = cue({ id: "qa3", tipo: "qa", s: 300, dur: 30, nombre: "Laura", texto: "¿Cuánto tiempo al día requiere?" });
  const mensajes = [msj(55, "Laura", "¿Cuánto tiempo al día requiere?", 300)];
  const s = {
    guion: [q], lanzados: {}, en_pantalla: null, empieza: iso(0), ajustes: {},
    qa_resueltos: { qa3: { modo: "ia" as const, mensaje_id: 55, nombre: "Laura", texto: q.texto } },
  };
  assert.equal(qaPendientes(s, 300).length, 0);
  assert.equal(resolverQa(s, q, mensajes).mensaje_id, 55);
  assert.equal(enPantalla(s, 305, mensajes)?.nombre, "Laura");
  assert.equal(lineasChat(s, mensajes, 305).filter((x) => x.texto === q.texto).length, 1);
});

test("qaPendientes detecta el momento exacto antes de resolver", () => {
  const q = cue({ id: "qa4", tipo: "qa", s: 120, dur: 25, texto: "¿Hay que contar calorías?" });
  const s = { guion: [q], lanzados: {}, en_pantalla: null, qa_resueltos: {} };
  assert.equal(qaPendientes(s, 110).length, 0);
  assert.equal(qaPendientes(s, 118).length, 1);
  assert.equal(qaPendientes(s, 145).length, 0);
});

test("una pregunta guardada no se repite en la fecha en que se hizo", () => {
  const g = { guion: [cue({ tipo: "anterior", origen: "nov", s: 5, no_en: "h", pantalla: true })], lanzados: {}, en_pantalla: null, empieza: iso(0), ajustes: {} };
  assert.equal(lineasChat({ ...g, id: "h" }, [], 9).length, 0);
  assert.equal(enPantalla({ ...g, id: "h" }, 9), null);
  assert.equal(lineasChat({ ...g, id: "otra" }, [], 9).length, 1);
});

test("vídeo y curva", () => {
  assert.deepEqual(fuenteDe("https://www.youtube.com/live/u8p40m9WGdM?si=1"), { tipo: "youtube", id: "u8p40m9WGdM" });
  assert.equal(fuenteDe("https://loom.com/x"), null);
  const v = (a: number, b: number) => ({ s_entra: a, s_ult: b }) as Visita;
  assert.deepEqual(curva([v(0, 130), v(70, 100)]), [1, 2, 1]);
});

test("participantes IA: reglas reactivas, elenco editable y rotación sin repetir seguidas", () => {
  assert.deepEqual(reglaReactiva("suave"), { prob: 25, cooldown_s: 90 });
  assert.deepEqual(reglaReactiva("medio"), { prob: 45, cooldown_s: 45 });
  assert.deepEqual(reglaReactiva("animado"), { prob: 70, cooldown_s: 25 });
  assert.equal(intervaloParticipantes(undefined), 45);

  assert.deepEqual(parsearNombres("Carmen, Laura, carmen, , A, Elena\nSofía"), ["Carmen", "Laura", "Elena", "Sofía"]);
  assert.deepEqual(elencoParticipantes({ nombres: ["Maribel", "Conchi"] }), ["Maribel", "Conchi"]);
  assert.ok(elencoParticipantes({}).length >= 10);

  const elenco = ["Carmen", "Laura", "Elena", "Patricia"];
  const elegida = elegirParticipanteParaMensaje(elenco, ["Carmen", "Laura", "Elena"], "sesion-1-min-12");
  assert.equal(elegida, "Patricia");
});

test("participantes IA: sin mensajes reales ni momentos puntuales, no lanza comentarios constantes", () => {
  const soloReactivo: AjustesParticipantesIA = { activa: true, ritmo: "medio", responder_oyentes: true };
  assert.deepEqual(momentosPendientes(soloReactivo, 0), []);
  assert.deepEqual(momentosPendientes(soloReactivo, 300), []);
  assert.deepEqual(momentosPendientes(soloReactivo, 1800), []);

  // Un momento con cantidad = 0 solo guía respuestas reactivas, nunca dispara en solitario.
  const soloGuia: AjustesParticipantesIA = {
    activa: true,
    momentos: [{ id: "m1", desde_s: 60, hasta_s: 240, indicacion: "Saludar y decir ciudad", cantidad: 0 }],
  };
  assert.equal(momentoActivoEn(soloGuia, 120)?.id, "m1");
  assert.equal(momentoActivoEn(soloGuia, 300), null);
  assert.deepEqual(momentosPendientes(soloGuia, 120), []);
});

test("participantes IA: momentos con mensajes puntuales se evalúan y reparten por minuto", () => {
  const m = { id: "m2", desde_s: 600, hasta_s: 780, indicacion: "Comentar efecto rebote", cantidad: 3 };
  assert.equal(finMomento({ desde_s: 600 }), 780);
  assert.equal(debeDispararMomentoAhora(m, 599, 0), false);
  assert.equal(debeDispararMomentoAhora(m, 600, 0), true);
  assert.equal(debeDispararMomentoAhora(m, 630, 1), false);
  assert.equal(debeDispararMomentoAhora(m, 660, 1), true);
  assert.equal(debeDispararMomentoAhora(m, 720, 2), true);
  assert.equal(debeDispararMomentoAhora(m, 750, 3), false);
  assert.equal(debeDispararMomentoAhora(m, 781, 0), false);

  const cfg: AjustesParticipantesIA = { activa: true, momentos: [m] };
  assert.equal(momentosPendientes(cfg, 660, { m2: 1 }).length, 1);
  assert.equal(momentosPendientes(cfg, 660, { m2: 2 }).length, 0);
  assert.equal(momentosPendientes({ ...cfg, activa: false }, 660, {}).length, 0);
});

test("participantes IA: Q&A prioriza a una usuaria del elenco que ya habló en la sesión", () => {
  const elenco = ["Carmen", "Laura", "Elena", "Patricia"];
  assert.equal(elegirParticipanteParaQa({ id: "qa9" }, elenco, ["Elena"]), "Elena");
  assert.equal(elegirParticipanteParaQa({ id: "qa9", nombre: "Sofía" }, elenco, ["Elena"]), "Sofía");
  assert.ok(elenco.includes(elegirParticipanteParaQa({ id: "qa9" }, elenco, [])));
});

test("participantes IA: protección anti-bucle (solo responde a oyentes reales con visita_id)", () => {
  assert.equal(esElegibleRespuestaParticipante({ e: false, visita_id: "v-1", t: "A mí me cuesta mucho cenar ligero" }), true);
  assert.equal(esElegibleRespuestaParticipante({ e: false, visita_id: null, t: "A mí me cuesta mucho cenar ligero" }), false);
  assert.equal(esElegibleRespuestaParticipante({ e: true, visita_id: null, t: "Bienvenidas a todas" }), false);
  assert.equal(esElegibleRespuestaParticipante({ e: false, o: true, visita_id: "v-1", t: "Mensaje oculto largo" }), false);
  assert.equal(esElegibleRespuestaParticipante({ e: false, visita_id: "v-1", t: "ok" }), false);
  assert.equal(esElegibleRespuestaParticipante({ e: false, visita_id: "v-1", t: "Hola desde Madrid!" }), true);
});

test("modo replay: activo/inactivo, caducidad y resolución de enlace de vídeo", () => {
  const yt = "https://youtu.be/dQw4w9WgXcQ";
  const mp4 = "https://cdn.example.com/clase.mp4";
  // Inactivo por defecto
  assert.equal(replayDisponible({ ajustes: {}, video: yt, directo: null }, T0), null);
  assert.equal(replayDisponible({ ajustes: { replay: { activo: false } }, video: yt, directo: null }, T0), null);
  // Activo sin límite usando sala.video
  assert.deepEqual(replayDisponible({ ajustes: { replay: { activo: true } }, video: yt, directo: null }, T0), { url: yt, hasta: null });
  // Activo en sala directo usando sesion.directo como fallback
  assert.deepEqual(replayDisponible({ ajustes: { replay: { activo: true } }, video: null, directo: yt }, T0), { url: yt, hasta: null });
  // Vídeo específico de replay prevalece
  assert.deepEqual(replayDisponible({ ajustes: { replay: { activo: true, video: mp4 } }, video: yt, directo: null }, T0), { url: mp4, hasta: null });
  // Con fecha límite: antes disponible, después caducado
  const hasta = iso(3600);
  assert.deepEqual(replayDisponible({ ajustes: { replay: { activo: true, hasta } }, video: yt, directo: null }, T0 + 1000), { url: yt, hasta });
  assert.equal(replayDisponible({ ajustes: { replay: { activo: true, hasta } }, video: yt, directo: null }, T0 + 3600_000), null);
  // Sin enlace válido no se muestra
  assert.equal(replayDisponible({ ajustes: { replay: { activo: true, video: "https://loom.com/abc" } }, video: null, directo: null }, T0), null);
});

test("miniatura de la espera: se copia al cambiar de vídeo, salvo si se ha elegido a mano", () => {
  const s = { modo: "video" as const, video: "https://youtu.be/dQw4w9WgXcQ", ajustes: {} };
  assert.equal(miniaturaPendiente(s), "dQw4w9WgXcQ");
  assert.equal(miniaturaPendiente({ ...s, ajustes: { miniatura_de: "dQw4w9WgXcQ" } }), null);
  assert.equal(miniaturaPendiente({ ...s, ajustes: { miniatura_de: "otroVideo_1" } }), "dQw4w9WgXcQ");
  assert.equal(miniaturaPendiente({ ...s, ajustes: { miniatura_de: "propia" } }), null);
  assert.equal(miniaturaPendiente({ ...s, modo: "directo" }), null);
  assert.equal(miniaturaPendiente({ ...s, video: "https://a.b/c.mp4" }), null);
});
