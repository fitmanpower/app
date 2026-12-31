import assert from "node:assert/strict";
import { test } from "node:test";
import { descartar, encolar, escucharEnvios, pendientesDe, reintentar, yaLlego } from "./envios.ts";
import type { MensajeGuardado } from "./datos.ts";

const msg = (mid: string, texto = mid): MensajeGuardado => ({ mid: "local:" + mid, at: new Date().toISOString(), nos: true, texto });
const espera = (ms = 0) => new Promise((r) => setTimeout(r, ms));
/** Envío que se resuelve a mano. */
const manual = () => { let ok!: (m: MensajeGuardado) => void, mal!: (e: Error) => void; const p = new Promise<MensajeGuardado>((a, b) => { ok = a; mal = b; }); return { p, ok, mal }; };

test("se ve al momento y en un chat salen en orden, de uno en uno", async () => {
  const a = manual(), orden: string[] = [];
  const t1 = encolar("c1", msg("1"), () => { orden.push("1"); return a.p; });
  const t2 = encolar("c1", msg("2"), async () => { orden.push("2"); return msg("r2"); });
  const otro = encolar("c2", msg("3"), async () => { orden.push("otro chat"); return msg("r3"); });
  const foto = encolar("c1", msg("4"), async () => { orden.push("archivo"); return msg("r4"); }, { archivo: true });
  assert.deepEqual(pendientesDe("c1").map((m) => m.texto), ["1", "2", "4"]);
  await Promise.all([otro, foto]);
  assert.deepEqual(orden, ["1", "otro chat", "archivo"]);
  a.ok(msg("r1")); await Promise.all([t1, t2]);
  assert.equal(orden.at(-1), "2");
  assert.equal(pendientesDe("c1").length, 0);
});

test("si falla se queda en su chat, no se reenvía solo y no retiene a los demás", async () => {
  let veces = 0; const avisos: string[] = [];
  const t = encolar("f", msg("x"), async () => { if (!veces++) throw new Error("sin red"); return msg("ok"); }, { alFallar: (e) => avisos.push(e) });
  const t2 = encolar("f", msg("y"), async () => msg("oky"));
  await Promise.all([t, t2]);
  assert.deepEqual(pendientesDe("f").map((m) => [m.texto, m.fallo]), [["x", "sin red"]]);
  assert.deepEqual(avisos, ["sin red"]); // el chat no estaba en pantalla
  assert.equal(veces, 1);
  const vistos: (string | undefined)[] = [];
  const parar = escucharEnvios("f", (m) => vistos.push(m?.mid));
  reintentar("f", "local:x"); reintentar("f", "local:x"); // doble clic
  await espera(5);
  assert.equal(veces, 2);
  assert.deepEqual(vistos, ["local:ok"]);
  assert.equal(pendientesDe("f").length, 0);
  parar();
});

test("con el chat abierto el fallo se ve ahí, sin aviso aparte, y se puede descartar", async () => {
  const avisos: string[] = [], vistos: (string | null)[] = [];
  const parar = escucharEnvios("g", (_, e) => vistos.push(e));
  await encolar("g", msg("z"), async () => { throw new Error("no"); }, { alFallar: (e) => avisos.push(e) });
  assert.deepEqual([vistos, avisos], [["no"], []]);
  descartar("g", "local:z");
  assert.equal(pendientesDe("g").length, 0);
  parar();
});

test("si el mensaje llega antes en directo no se ve dos veces; dos iguales se cuentan por separado", async () => {
  const a = manual(), b = manual();
  const t1 = encolar("h", msg("1", "ok"), () => a.p), t2 = encolar("h", msg("2", "ok"), () => b.p);
  yaLlego("h", { ...msg("real", "ok"), estado: "enviando" });
  yaLlego("h", { ...msg("viejo", "ok"), at: "2020-01-01T00:00:00Z" });
  assert.equal(pendientesDe("h").filter((m) => m.llego).length, 0);
  yaLlego("h", msg("real", "ok"));
  assert.deepEqual(pendientesDe("h").map((m) => !!m.llego), [true, false]);
  a.ok(msg("r")); b.ok(msg("r2")); await Promise.all([t1, t2]);
  assert.equal(pendientesDe("h").length, 0);
});
