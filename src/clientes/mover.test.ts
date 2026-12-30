import assert from "node:assert/strict";
import { test } from "node:test";
import { archivadoAlDuplicar, duplicarPrograma, llevarEnPlan, moverPrograma, quitarPrograma } from "./mover.ts";

const t = (id: string, date: string, extra = {}) => ({ id, date, programId: "p", ...extra });
test("mover un programa desplaza lo pendiente, también al cambiar de mes, y deja lo hecho en su día", () => {
  const r = moverPrograma([t("a", "2026-12-28", { done: true }), t("b", "2026-12-29", { result: "missed" }), t("c", "2026-12-30"), t("d", "2027-01-02"), t("e", "2026-12-30", { programId: "otro" })], "p", 3);
  assert.deepEqual(r, { fechas: [{ id: "c", date: "2027-01-02" }, { id: "d", date: "2027-01-05" }], archivarEl: null });
});
test("el archivado se mueve solo si es el del final de ese programa", () => {
  const ts = [t("a", "2026-12-28"), t("b", "2027-01-02")];
  assert.equal(moverPrograma(ts, "p", 7, "2027-01-04").archivarEl, "2027-01-11");
  assert.equal(moverPrograma(ts, "p", 7, "2027-03-01").archivarEl, null);
});
test("duplicar un programa copia también lo hecho, como pendiente, y la copia se mueve aparte", () => {
  let n = 0;
  const ts = [t("a", "2026-12-28", { done: true, result: "completed", rpe: 8, items: [1] }), t("b", "2026-12-30")];
  const c = duplicarPrograma(ts, "p", 7, () => "n" + n++);
  assert.deepEqual(c.map((x) => [x.date, x.done, x.result, x.rpe, x.programId]), [["2027-01-04", false, undefined, undefined, "p"], ["2027-01-06", false, undefined, undefined, "p"]]);
  assert.equal(new Set([...ts, ...c].map((x) => x.id)).size, 4);
  assert.deepEqual(moverPrograma([...ts, ...c], String((c[0] as { tanda?: string }).tanda), 1).fechas.map((x) => x.id), c.map((x) => x.id));
  assert.deepEqual(moverPrograma([...ts, ...c], "p", 1).fechas.map((x) => x.id), ["b"]);
});
test("en el editor de programas se mueve o se copia entre días y semanas", () => {
  const plan = () => [{ days: [[{ id: "x" }, { id: "y" }], [], [], [], [], [], []] }, { days: [[], [], [], [], [], [], []] }];
  const a = plan(); assert.equal(llevarEnPlan(a, "x", 1, 2), true);
  assert.deepEqual([a[0].days[0], a[1].days[2]], [[{ id: "y" }], [{ id: "x" }]]);
  const b = plan(); assert.equal(llevarEnPlan(b, "x", 0, 3, "z"), true);
  assert.deepEqual([b[0].days[0].length, b[0].days[3]], [2, [{ id: "z" }]]);
  assert.equal(llevarEnPlan(plan(), "x", 0, 0), false); assert.equal(llevarEnPlan(plan(), "x", 5, 0), false);
});
test("al duplicar un programa el archivado espera a la copia", () => {
  const ts = [t("a", "2026-12-28"), t("b", "2027-01-02")];
  assert.deepEqual([7, -7].map((n) => archivadoAlDuplicar(ts, "p", n, "2027-01-04")), ["2027-01-11", null]);
});

test("desasignar quita lo pendiente, conserva lo hecho y anula el archivado que dependía de él", () => {
  const ts = [t("a", "2026-12-28", { done: true }), t("b", "2026-12-29", { result: "missed" }), t("c", "2027-01-02"), t("d", "2027-01-02", { programId: "otro" })];
  const sig = [{ id: "1", programId: "p" }, { id: "2", programId: "q", afterId: "p" }, { id: "3", programId: "q", afterId: "otro" }];
  const r = quitarPrograma(ts, sig, "p", "2027-01-04");
  assert.deepEqual([r.tareas.map((x) => x.id), r.siguientes.map((x) => x.id), r.sinArchivar], [["c"], ["1", "2"], true]);
  assert.equal(quitarPrograma(ts, [], "p", "2027-03-01").sinArchivar, false);
});
