import assert from "node:assert/strict";
import test from "node:test";
import { moverPunto, otroEnElMismo, paraEn, puntoEn, repartir, type Punto } from "./logica.ts";
import { ajustarPuntos, aSegundos } from "../../../supabase/functions/mkt-pantallas/puntos.ts";

const p = (id: string, s: number, e: number): Punto => ({ id, s, e, tipo: "mejorar", titulo: id, texto: "" });

test("un punto nuevo recoge lo que se acaba de oír y nunca empieza antes de la llamada", () => {
  assert.deepEqual([puntoEn(100.4, "a").s, puntoEn(100.4, "a").e], [85, 100]);
  assert.deepEqual([puntoEn(4, "a").s, puntoEn(4, "a").e], [0, 4]);
  assert.deepEqual([puntoEn(0, "a").s, puntoEn(0, "a").e], [0, 1]);
});
test("el principio y el final no se cruzan", () => {
  assert.deepEqual([moverPunto(p("a", 10, 20), { s: 30 }).s, moverPunto(p("a", 10, 20), { s: 30 }).e], [30, 35]);
  assert.deepEqual([moverPunto(p("a", 10, 20), { e: 8 }).s, moverPunto(p("a", 10, 20), { e: 8 }).e], [3, 8]);
});
test("se para al acabar el trozo, no al saltar por el vídeo ni dos veces", () => {
  const ps = [p("b", 50, 60), p("a", 10, 20)];
  assert.equal(paraEn(ps, 19.8, 20.05)?.id, "a");
  assert.equal(paraEn(ps, 20.05, 20.3), null);
  assert.equal(paraEn(ps, 5, 40), null);
  assert.equal(paraEn(ps, 60.2, 59), null);
});
test("dos puntos que acaban a la vez se ven uno tras otro", () => {
  const ps = [p("a", 10, 20), p("b", 15, 20), p("c", 30, 40)];
  assert.equal(otroEnElMismo(ps, ps[0])?.id, "b");
  assert.equal(otroEnElMismo(ps, ps[1]), null);
});
test("los números de la barra no se tapan ni se salen", () => {
  assert.deepEqual(repartir([p("a", 10, 12), p("b", 11, 13), p("c", 50, 60)], 100), [10, 14, 50]);
  assert.deepEqual(repartir([p("a", 98, 99), p("b", 99, 100), p("c", 100, 101)], 100), [92, 96, 100]);
  assert.deepEqual(repartir([], 100), []);
});

const l = [{ s: 0, q: "Ana", t: "Hola, ¿qué tal estás?" }, { s: 12, q: "Lead", t: "Bien, con ganas de empezar" }, { s: 1500, q: "Ana", t: "El precio son mil doscientos euros, ¿qué te parece?" }, { s: 1520, q: "Lead", t: "Uf, me lo tengo que pensar" }];
test("los minutos de la IA", () => { assert.deepEqual([aSegundos("25:00"), aSegundos("1:02:03"), aSegundos("[0:12]"), aSegundos(40), aSegundos("nada")], [1500, 3723, 12, 40, null]); });
test("un punto con el minuto mal se lleva a donde se dijo la frase", () => {
  const r = ajustarPuntos([{ tipo: "mejorar", desde: "0:25", hasta: "0:40", titulo: "Precio sin más", dijo: "el precio son mil doscientos euros", texto: "Lo sueltas sin conectar", mejor: "Por lo que me cuentas…" }], l, 1600);
  assert.deepEqual([r[0].s, r[0].e, r[0].dijo.length > 0], [1500, 1520, true]);
});
test("una cita que no está en la llamada no se enseña y lo que cae fuera se quita", () => {
  const r = ajustarPuntos([{ tipo: "bien", desde: "0:12", hasta: "0:20", titulo: "Bien", dijo: "esto nunca se dijo en ninguna parte", texto: "x", mejor: "y" }, { desde: "50:00", titulo: "Fuera", texto: "x" }, { desde: "0:05", titulo: "", texto: "x" }, null], l, 1600);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].dijo, r[0].mejor, r[0].s], ["", "", 12]);
});
