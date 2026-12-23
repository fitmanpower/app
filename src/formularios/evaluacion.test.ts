import test from "node:test";
import assert from "node:assert/strict";
import { criteriosIA, evaluacionVigente, evaluaSola, limpiarEvaluacion, normalizar } from "./motor.ts";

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
