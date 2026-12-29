import assert from "node:assert/strict";
import { test } from "node:test";
import { moverPrograma } from "./mover.ts";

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
