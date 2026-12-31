import { test } from "node:test";
import assert from "node:assert/strict";
import { claveFlujo, deDia, mensajeDe, nombrePila, textoFlujo, trasEnviar, trasFallo, type Fila, type Flujo } from "../../supabase/functions/mkt-comunidades/flujo.ts";

const f: Flujo = { id: "r", bienvenida: { id: "b", tipo: "plantilla" }, respuesta: [{ id: "p1", tipo: "texto", texto: "¿?" }, { id: "p2", tipo: "texto", espera_min: 3 }],
  repesca: [{ id: "x1", tipo: "plantilla", horas: 4 }, { id: "x2", tipo: "plantilla", horas: 24 }] };
const p: Fila = { id: "i", fase: "bienvenida", paso: 0, prueba: false, intentos: 1, enviados: 0, primer_envio_at: null };
const T = Date.parse("2027-01-07T10:00:00Z"); // 11:00 en Madrid

test("bienvenida → espera 4 h → repesca 1 → 24 h → repesca 2 → solo esperar", () => {
  const a = trasEnviar(f, p, "k", T);
  assert.deepEqual([a.fase, a.paso, a.proximo_at], ["repesca", 0, "2027-01-07T14:00:00.000Z"]);
  const b = trasEnviar(f, { ...p, fase: "repesca", paso: 0, enviados: 1, primer_envio_at: a.primer_envio_at! }, "k", T);
  assert.deepEqual([b.paso, b.proximo_at, b.enviados], [1, "2027-01-08T10:00:00.000Z", 2]);
  const c = trasEnviar(f, { ...p, fase: "repesca", paso: 1 }, "k", T);
  assert.deepEqual([c.estado, c.paso, c.proximo_at], ["activo", 2, null]);
});
test("la repesca que cae de noche sale a las 9 h, también con cambio de hora", () => {
  const tarde = Date.parse("2027-01-07T18:30:00Z"); // 19:30; +4 h = 23:30
  assert.equal(trasEnviar(f, p, "k", tarde).proximo_at, "2027-01-08T08:00:00.000Z");
  assert.equal(trasEnviar({ ...f, horario: false }, p, "k", tarde).proximo_at, "2027-01-07T22:30:00.000Z");
  assert.equal(new Date(deDia(Date.parse("2027-01-07T04:00:00Z"))).toISOString(), "2027-01-07T08:00:00.000Z");
  assert.equal(new Date(deDia(Date.parse("2027-03-27T22:00:00Z"))).toISOString(), "2027-03-28T08:00:00.000Z");
  assert.equal(new Date(deDia(Date.parse("2027-10-30T21:00:00Z"))).toISOString(), "2027-10-31T08:00:00.000Z");
});
test("respuesta: mensajes seguidos y se acaba", () => {
  const a = trasEnviar(f, { ...p, fase: "respuesta" }, "k", T);
  assert.deepEqual([a.estado, a.paso, a.proximo_at], ["activo", 1, "2027-01-07T10:03:00.000Z"]);
  assert.equal(trasEnviar(f, { ...p, fase: "respuesta", paso: 1 }, "k", T).estado, "terminado");
});
test("en la prueba las esperas son de 2 minutos", () => assert.equal(trasEnviar(f, { ...p, prueba: true }, "k", T).proximo_at, "2027-01-07T10:02:00.000Z"));
test("un no claro de Meta no se repite; un corte antes de salir, hasta 3 veces", () => {
  assert.equal(trasFallo(p, "fallido", "x", T).estado, "fallido");
  assert.equal(trasFallo(p, "servidor", "x", T).estado, "activo");
  assert.equal(trasFallo({ ...p, intentos: 3 }, "servidor", "x", T).estado, "fallido");
});
test("qué mensaje toca y su clave fija", () => {
  assert.equal(mensajeDe(f, { fase: "repesca", paso: 1 })?.id, "x2");
  assert.equal(mensajeDe(f, { fase: "repesca", paso: 2 }), null);
  assert.equal(claveFlujo({ id: "i", fase: "repesca" }, f.repesca![0]), "com-flujo:i:repesca:x1");
});
test("nombre y variables", () => {
  assert.equal(nombrePila("María José"), "María"); assert.equal(nombrePila("+34600000000"), ""); assert.equal(nombrePila(null), "");
  assert.equal(textoFlujo("{nombre}", {}, "", "😊"), "😊");
  assert.equal(textoFlujo("¡Hola {nombre}! Es el {{fecha_clase_1}}", { fecha_clase_1: "jueves" }, ""), "¡Hola! Es el jueves");
});
