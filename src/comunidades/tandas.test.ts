import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoTanda, juntable, juntar, mover, porTandas } from "./tandas.ts";
import { grupoAGrupo } from "../../supabase/functions/mkt-comunidades/envio.ts";
import type { AccionPaso, Paso } from "./datos.ts";

const paso = (id: string, tipos: AccionPaso["tipo"][] = ["mensaje"], x: Partial<Paso> = {}): Paso =>
  ({ id, ancla: "c", cuanto: 0, unidad: "min", antes: true, acciones: tipos.map((tipo, i) => ({ id: `${id}${i}`, tipo })), ...x });
const a = (hm: string) => new Date(`2027-01-11T${hm}:00Z`);

test("la cola va grupo a grupo, con los mensajes en su orden", () => {
  const f = (jid: string, m: number) => ({ jid, m });
  assert.deepEqual(grupoAGrupo([[f("A", 1), f("B", 1)], [f("A", 2), f("B", 2)], [f("A", 3), f("B", 3)]]).map((x) => x.jid + x.m), ["A1", "A2", "A3", "B1", "B2", "B3"]);
});
test("la lista junta cada tanda en su orden y deja sueltos los demás", () => {
  const l = [{ id: "2", tanda: "t", tanda_orden: 1 }, { id: "x" }, { id: "1", tanda: "t", tanda_orden: 0 }];
  assert.deepEqual(porTandas(l).map((t) => t.map((e) => e.id).join()), ["1,2", "x"]);
});
test("estado de una tanda", () => {
  assert.equal(estadoTanda([{ estado: "enviado" }, { estado: "enviando" }]), "enviando");
  assert.equal(estadoTanda([{ estado: "enviado" }, { estado: "con_fallos" }]), "con_fallos");
  assert.equal(estadoTanda([{ estado: "cancelado" }, { estado: "cancelado" }]), "cancelado");
});
test("mover", () => {
  assert.deepEqual(mover([1, 2, 3], 2, 0), [3, 1, 2]);
  assert.deepEqual(mover([1, 2], 0, -1), [1, 2]);
});
test("solo se juntan pasos de mensajes, pendientes y a 15 min como mucho", () => {
  const si = () => true;
  const con = (p: Paso, q: Paso, h = "10:03") => juntable([{ p, at: a("10:00") }, { p: q, at: a(h) }], 1, si)?.id ?? null;
  assert.equal(con(paso("p"), paso("q")), "p");
  assert.equal(con(paso("p"), paso("q"), "10:16"), null);
  assert.equal(con(paso("p", ["cerrar"]), paso("q")), null);
  assert.equal(con(paso("p"), paso("q", ["mensaje"], { activo: false })), null);
  assert.equal(con(paso("p"), paso("q", ["mensaje"], { repetir: { cada: 1, unidad: "d", veces: 2 } })), null);
  assert.equal(juntable([{ p: paso("p"), at: a("10:00") }, { p: paso("q"), at: a("10:03") }], 1, (x) => x.id !== "p"), null);
  assert.equal(juntable([{ p: paso("p"), at: a("10:00") }], 0, si), null);
});
test("juntar conserva el orden y los demás pasos", () => {
  const r = juntar([paso("p"), paso("q", ["mensaje", "mensaje"]), paso("z")], "p", "q");
  assert.deepEqual(r.map((p) => p.acciones.map((x) => x.id).join()), ["p0,q0,q1", "z0"]);
});
