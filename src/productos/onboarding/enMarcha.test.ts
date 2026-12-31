import assert from "node:assert/strict";
import { test } from "node:test";
import { marchaDe, resumenMarcha } from "./enMarcha.ts";
import { completo, conBase, contenidoNuevo, tocan, type Contenido } from "./onboarding.ts";

const at = "2027-01-01T10:00:00Z", c = contenidoNuevo(), msg = c.flujo[0].haz.find((a) => a.tipo === "mensaje")!, mail = c.flujo[0].haz.find((a) => a.tipo === "email")!;
const o = (x: object = {}) => ({ contenido: c, grupo: {}, acciones: {}, pasos: {}, estado: "en_curso", cliente_nombre: "Ana Ruiz", ...x }) as Parameters<typeof marchaDe>[0];
const de = (x: object, id: string) => marchaDe(o(x)).find((l) => l.id === id);

test("el closer ve el grupo desde que se empieza a crear hasta que el cliente entra", () => {
  assert.equal(de({}, "grupo")?.estado, "yendo");
  assert.equal(de({ grupo: { estado: "error", detalle: "WhatsApp 500" } }, "grupo")?.que, "grupo");
  const esperando = { estado: "esperando", jid: "1@g.us", nombre: "Seg. Ana", cola: [{ t: "x" }] };
  assert.equal(de({ grupo: esperando }, "grupo")?.estado, "hecho"); assert.equal(de({ grupo: esperando }, "entrar")?.estado, "espera");
  // En cola no es enviado.
  assert.equal(de({ grupo: esperando, acciones: { [msg.id]: { ok: true, detalle: "Saldrá en cuanto entre", at } } }, msg.id)?.estado, "espera");
  assert.equal(de({ grupo: { estado: "error" }, acciones: { [msg.id]: { ok: true, detalle: "Saldrá en cuanto entre", at } } }, msg.id)?.estado, "espera");
  assert.equal(de({ grupo: { ...esperando, estado: "listo", cola: [] }, acciones: { [msg.id]: { ok: true, detalle: "Enviado", at } } }, msg.id)?.estado, "hecho");
  assert.equal(de({ grupo: { ...esperando, sin_tel: ["Marcos"] } }, "faltan")?.estado, "mal");
  assert.equal(de({ grupo: { no: true } }, "grupo"), undefined);
});
test("lo que falla se puede arreglar a mano y se cuenta", () => {
  const x = o({ grupo: { estado: "listo", jid: "1@g.us" }, acciones: { [mail.id]: { ok: false, detalle: "No se sabe su email", at } } });
  assert.equal(marchaDe(x).find((l) => l.id === mail.id)?.que, "accion"); assert.deepEqual(resumenMarcha(x), { mal: 1, yendo: false, t: "0 de 3" });
});
test("con una reserva solo se crea el grupo: nada más se mueve ni se da por terminado", () => {
  const r: Contenido = conBase({ ...c, pasos: [], soloGrupo: true });
  assert.equal(r.soloGrupo, true); assert.equal(conBase(c).soloGrupo, undefined); assert.equal(completo(r, {}), false);
  assert.deepEqual(tocan(r, { estado: "en_curso", hechos: {}, creado: at, entro: at, marcha: {} }, Date.parse(at) + 30 * 86400_000), []);
  assert.deepEqual(marchaDe(o({ contenido: r, grupo: { estado: "listo", jid: "1@g.us" } })).map((l) => l.id), ["grupo", "entrar"]);
});
