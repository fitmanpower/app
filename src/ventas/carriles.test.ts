import { test } from "node:test";
import assert from "node:assert/strict";
import { carriles } from "./carriles.ts";
const t = (id: string, a: string, b: string) => ({ id, inicio: `2026-12-23T${a}:00Z`, fin: `2026-12-23T${b}:00Z` });

test("las que no coinciden ocupan todo el ancho", () => {
  const m = carriles([t("a", "10:00", "11:00"), t("b", "11:00", "12:00")]);
  assert.deepEqual([m.get("a"), m.get("b")], [{ c: 0, n: 1 }, { c: 0, n: 1 }]);
});
test("las que coinciden se reparten y el carril libre se reutiliza", () => {
  const m = carriles([t("a", "10:00", "12:00"), t("b", "10:30", "11:00"), t("c", "11:00", "11:30"), t("d", "13:00", "14:00")]);
  assert.deepEqual(["a", "b", "c", "d"].map((k) => m.get(k)), [{ c: 0, n: 2 }, { c: 1, n: 2 }, { c: 1, n: 2 }, { c: 0, n: 1 }]);
});
test("una llamada muy corta cuenta con su alto mínimo en pantalla", () => {
  assert.equal(carriles([t("a", "10:00", "10:05"), t("b", "10:15", "11:00")]).get("b")!.n, 2);
});
