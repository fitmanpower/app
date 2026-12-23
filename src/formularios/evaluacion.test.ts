import test from "node:test";
import assert from "node:assert/strict";
import { criteriosIA, evaluacionVigente, evaluaSola, limpiarEvaluacion, mismaPersona, normalizar, pruebaCortada, textoParaIA, versionPublica } from "./motor.ts";

const base = {
  preguntas: [
    { id: "experiencia", tipo: "larga", titulo: "Experiencia", cfg: { manual: { max: 10 } } },
    { id: "video", tipo: "video", titulo: "Vídeo", cfg: { manual: { max: 15 } } },
  ],
  finales: [{ id: "fin", titulo: "Gracias" }],
};
const antiguos = [{ id: "comunicacion", nombre: "Comunicación", max: 15 }];
const publicado = normalizar({ ...base, scorecard: { activa: true, auto: true, criterios: antiguos } });
const borrador = normalizar({ ...base, scorecard: { activa: true, auto: true, criterios: antiguos, fuente: "preguntas" } });
const nota = (c: typeof borrador, id: string) => limpiarEvaluacion({ ...c.scorecard!, criterios: criteriosIA(c) }, { criterios: [{ id, puntos: 7, porque: "x" }] });

test("una evaluación con los criterios antiguos no sirve si ahora se puntúan las preguntas", () => {
  assert.equal(evaluacionVigente(borrador, nota(publicado, "comunicacion")), false);
  assert.equal(evaluacionVigente(publicado, nota(publicado, "comunicacion")), true);
  assert.equal(evaluacionVigente(borrador, null), false);
});

test("evaluada con el borrador, cada pregunta tiene su nota", () => {
  const ev = nota(borrador, "experiencia");
  assert.deepEqual(ev.criterios.map((k) => [k.id, k.puntos]), [["experiencia", 7]]);
  assert.equal(evaluacionVigente(borrador, ev), true);
});

test("se evalúa sola solo si la evaluación está activa y en automático", () => {
  assert.equal(evaluaSola(borrador), true);
  assert.equal(evaluaSola(normalizar({ ...base, scorecard: { activa: false, auto: true, criterios: antiguos } })), false);
  assert.equal(evaluaSola(normalizar({ ...base, scorecard: { activa: true, criterios: antiguos } })), false);
  assert.equal(evaluaSola(normalizar(base)), false);
});

const evaluar = (x: object) => limpiarEvaluacion({ ...borrador.scorecard!, criterios: criteriosIA(borrador) }, x);

test("la nota del 0 al 10 se pasa a los puntos de cada pregunta", () => {
  const c = normalizar({ ...base, preguntas: [{ id: "a", tipo: "larga", titulo: "A", cfg: { manual: { max: 20 } } }], scorecard: { activa: true, criterios: [], fuente: "preguntas" } });
  const ev = limpiarEvaluacion({ ...c.scorecard!, criterios: criteriosIA(c) }, { criterios: [{ id: "a", nota: 6, bien: "Cuenta un caso.", falta: "Sin datos." }] });
  assert.equal(ev.total, 12);
  assert.equal(ev.criterios[0].porque, "Cuenta un caso. Le falta: Sin datos.");
});

test("una línea roja grave, o menos de la mitad de los puntos, impide recomendar avanzar", () => {
  const con = (nota: number, lineas_rojas: object[]) => evaluar({ recomendacion: "avanzar", lineas_rojas, criterios: [{ id: "experiencia", nota }] });
  assert.equal(con(9, []).recomendacion, "avanzar");
  assert.equal(con(9, [{ que: "x", gravedad: "revisar" }]).recomendacion, "avanzar");
  assert.equal(con(4, []).recomendacion, "dudas");
  const g = con(9, [{ que: "leve", gravedad: "revisar" }, { que: "seria", gravedad: "grave", en_scorecard: false }, { que: " " }]);
  assert.equal(g.recomendacion, "dudas");
  assert.deepEqual(g.lineasRojas, [{ que: "seria", gravedad: "grave", fuera: true }, { que: "leve", gravedad: "revisar" }]);
});

test("la IA se entera de lo que se dejó sin contestar", () => {
  assert.match(textoParaIA(borrador, {}, {}, null, true), /No grabó el vídeo/);
  assert.equal(textoParaIA(borrador, {}), "");
});

test("un roleplay sin respuesta del lead se cortó por la app; uno abandonado, no", () => {
  const i = (roles: string, terminado = false) => ({ n: 1, terminado, mensajes: roles.split(" ").map((r) => ({ rol: r === "s" ? "setter" : "lead", t: "x" })) });
  assert.equal(pruebaCortada([i("l s")]), true);
  assert.equal(pruebaCortada([i("l s s", true), i("l", true)]), true);
  assert.equal(pruebaCortada([i("l s l")]), false);
  assert.equal(pruebaCortada([i("l")]), false);
  assert.equal(pruebaCortada([i("l s l s", true)]), false);
  assert.equal(pruebaCortada([i("l s"), i("l s l s l", true)]), false);
});

test("el test suelto encuentra la solicitud de la misma persona", () => {
  const r = (id: string, email: string | null, telefono: string | null, fase = "completa") => ({ id, email, telefono, fase });
  const l = [r("a", "ana@x.es", "+34 600 111 222", "en_curso"), r("b", "Ana@x.es ", null), r("c", "luis@x.es", "600333444")];
  assert.equal(mismaPersona(l, { email: "ANA@x.es" })?.id, "b");
  assert.equal(mismaPersona(l, { email: "otro@x.es", telefono: "0034600333444" })?.id, "c");
  assert.equal(mismaPersona(l, { email: "luis@x.es", telefono: "600111222" })?.id, "c");
  assert.equal(mismaPersona(l, { email: "nadie@x.es", telefono: "123" }), null);
  assert.equal(mismaPersona([r("d", null, null)], { email: "", telefono: "" }), null);
});

test("el formulario al que se une se conserva y no sale en la página pública", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const c = normalizar({ ...base, ajustes: { unirA: id } });
  assert.equal(c.ajustes?.unirA, id);
  assert.equal(versionPublica(c).ajustes?.unirA, undefined);
  assert.equal(normalizar({ ...base, ajustes: { unirA: "x" } }).ajustes?.unirA, undefined);
});
