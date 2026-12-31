import { test } from "node:test";
import assert from "node:assert/strict";
import { APARTADOS, GRUPOS, PUESTOS, apartadosDe, conPermiso, editablesDe, permisoEn, puedeVer, resumenPuesto } from "./permisos.ts";

const de = (k: string) => PUESTOS.find((p) => p.k === k)!;
test("Los puestos preconfigurados solo editan apartados que ven, y todos existen", () => {
  const ks = APARTADOS.map((a) => a.k);
  for (const p of PUESTOS) {
    assert.ok(p.edita.every((k) => p.apartados.includes(k)), p.k);
    assert.ok(p.apartados.every((k) => ks.includes(k)), p.k);
    assert.equal(p.nivel, p.k === "admin" ? "admin" : p.edita.length ? "editor" : "lector");
  }
  assert.ok(APARTADOS.every((a) => GRUPOS.includes(a.g)));
});
test("Cambiar un permiso pone al día lo que ve, lo que edita y el nivel", () => {
  let p = conPermiso({ ...de("setter"), apartados: [], edita: [], nivel: "lector" }, "emails", "editar");
  assert.deepEqual([p.apartados, p.edita, p.nivel], [["emails"], ["emails"], "editor"]);
  p = conPermiso(p, "emails", "ver");
  assert.deepEqual([p.apartados, p.edita, p.nivel], [["emails"], [], "lector"]);
  assert.equal(permisoEn(conPermiso(p, "emails", "no"), "emails"), "no");
});
test("Cada persona hereda lo de su puesto", () => {
  assert.deepEqual(apartadosDe("editor", "coach", null), de("coach").apartados);
  const e = editablesDe("editor", "coach", null);
  assert.ok(puedeVer(e, "/clientes/1") && puedeVer(e, "/servicio/soporte") && puedeVer(e, "/crm/persona/1"));
  assert.ok(!puedeVer(e, "/llamadas") && !puedeVer(e, "/comunidades"));
  assert.deepEqual(editablesDe("lector", "coach", null), []);
  assert.equal(editablesDe("admin", null, null).length, APARTADOS.length);
});
test("Resumen en palabras", () => {
  assert.deepEqual(resumenPuesto({ ...de("coach"), apartados: ["pantallas", "productos"], edita: ["productos"] }), { edita: "Productos", ve: "Grabaciones de pantalla" });
});
