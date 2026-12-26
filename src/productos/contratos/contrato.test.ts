import assert from "node:assert/strict";
import { test } from "node:test";
import { enlaceWhatsApp, opcionesPara } from "./elegir.ts";
import { bloques } from "../../formularios/rico-texto.ts";
import { AJUSTES, alFirmar, conAjustes, emailsMomento, enTexto, faltan, importar, pideCliente, rellenar, sumar, textoPagos, valoresDe, type DatosEmail } from "./contrato.ts";

const venta = { programa: "Programa 6 meses", meses: 6, contratado: 1597, forma: "Hotmart · 3 cuotas", inicio: "2027-01-04", pagos: [{ importe: 366, fecha: "2027-02-26" }, { importe: 865, fecha: "2026-12-26" }, { importe: 366, fecha: "2027-01-26" }] };

test("los datos del contrato salen del producto y la forma de pago", () => {
  const v = valoresDe({ ...venta, tiempo_extra: "+2 semanas" });
  assert.equal(v.duracion, "6 meses y 2 semanas");
  assert.equal(v.semanas, "28 semanas");
  assert.equal(v.precio, "1.597 €");
  assert.equal(v.forma_pago, "un pago de 865 € y 2 pagos de 366 € (Hotmart)");
  assert.equal(v.calendario_pagos, "865 € el 26 de diciembre de 2026, 366 € el 26 de enero de 2027 y 366 € el 26 de febrero de 2027");
  assert.equal(v.primer_pago, "865 €");
  assert.equal(v.fecha_fin, "18 de julio de 2027");
});
test("casos sueltos: un pago, un mes, sin duración, fin de mes", () => {
  assert.equal(textoPagos([{ importe: 97.5, fecha: "2027-01-01" }]), "un solo pago de 97,50 €");
  assert.equal(valoresDe({ ...venta, meses: 1 }).duracion, "1 mes");
  assert.equal(valoresDe({ ...venta, meses: null }).duracion, "");
  const s = valoresDe({ ...venta, meses: 8 / (52 / 12), unidad: "semanas" }), d = valoresDe({ ...venta, meses: 1 / 30, unidad: "dias" });
  assert.deepEqual([s.duracion, s.fecha_fin, s.plazo, d.duracion, d.fecha_fin], ["8 semanas", "1 de marzo de 2027", "0+56", "1 día", "5 de enero de 2027"]);
  assert.equal(sumar("2027-01-31", 1), "2027-02-28");
  assert.equal(sumar("2026-12-15", 2, 20), "2027-03-07");
});
test("se rellenan las variables; lo que falta queda marcado y lo que escribe el cliente no cambia el formato", () => {
  const doc = bloques("[centro] **{{programa}}**\n\nCliente: {{nombre}}, DNI {{ dni }}\n- {{precio}}");
  assert.equal(enTexto(rellenar(doc, { programa: "P", nombre: "**Ana** [x](https://malo.example)\nB", precio: "10 €" })), "P\n\nCliente: **Ana** [x](https://malo.example) B, DNI [DNI]\n- 10 €");
});
test("antes de enviar se pide lo que no pone el cliente", () => {
  assert.deepEqual(faltan("{{nombre}} {{dni}} {{fecha}} {{precio}} {{coach}} {{rara}}", { precio: "1 €" }), ["coach", "rara"]);
  assert.deepEqual(pideCliente("{{precio}}").map((v) => v.k), ["nombre", "dni"]);
  assert.deepEqual(pideCliente("{{domicilio}}").map((v) => v.k), ["nombre", "dni", "domicilio"]);
  // Los comentarios solo se piden si están en el contrato, y no frenan el envío ni la firma.
  assert.deepEqual(faltan("{{comentarios}}", {}), []);
  assert.deepEqual(pideCliente("{{comentarios}}").map((v) => [v.k, v.vacia]), [["nombre", undefined], ["dni", undefined], ["comentarios", "Sin comentarios"]]);
});
test("sin fecha de inicio, el contrato empieza el día que se firma", () => {
  const v = valoresDe({ ...venta, inicio: null, tiempo_extra: "+2 semanas" }), t = "{{fecha}} {{fecha_inicio}} {{fecha_fin}}";
  assert.deepEqual(faltan(t, v), []);
  assert.deepEqual([alFirmar(v, "2027-01-31")].map((x) => [x.fecha, x.fecha_inicio, x.fecha_fin]), [["31 de enero de 2027", "31 de enero de 2027", "14 de agosto de 2027"]]);
  // Con inicio, manda el de la venta. Sin saber cuánto dura, cuándo acaba se escribe.
  assert.equal(alFirmar(valoresDe(venta), "2027-01-02").fecha_inicio, "4 de enero de 2027");
  assert.deepEqual(faltan(t, valoresDe({ ...venta, inicio: null, meses: null })), ["fecha_fin"]);
});
test("al cerrar: con o sin garantía, y la propia del producto manda", () => {
  const p = (id: string, garantia: boolean | null, productos: string[] = []) => ({ id, nombre: id.toUpperCase(), garantia, productos }), dos = [p("sin", false), p("con", true)];
  assert.deepEqual(opcionesPara(dos, "x"), [{ id: "con", t: "Con garantía" }, { id: "sin", t: "Sin garantía" }]);
  assert.deepEqual(opcionesPara([...dos, p("con-x", true, ["x"])], "x").map((o) => o.id), ["con-x", "sin"]);
  assert.deepEqual(opcionesPara([...dos, p("mes", null, ["x"])], "x"), [{ id: "mes", t: "MES" }]);
  assert.deepEqual(opcionesPara([...dos, p("mes", null, ["x"])], "y").map((o) => o.id), ["con", "sin"]);
  assert.deepEqual(opcionesPara([p("a", null), p("b", null)], null).map((o) => o.t), ["A", "B"]);
  assert.deepEqual(opcionesPara([], "x"), []);
  assert.deepEqual(opcionesPara([...dos, { ...p("equipo", null), para: "equipo" }], "x").map((o) => o.id), ["con", "sin"]);
});
test("WhatsApp con el prefijo", () => {
  assert.equal(enlaceWhatsApp("600 11 12 22", "a b"), "https://wa.me/34600111222?text=a%20b");
  assert.equal(enlaceWhatsApp("+34 600111222", "x"), "https://wa.me/34600111222?text=x");
  assert.equal(enlaceWhatsApp(null, "x"), "https://wa.me/?text=x");
});
test("importar un texto con títulos", () => assert.equal(importar("# TÍTULO\r\n\n[SALTO]\n\n## PARTE\nHola"), "[centro] **TÍTULO**\n\n[centro] **PARTE**\nHola"));

const c: DatosEmail = { id: "1", numero: "2026-0001", programa: "Programa", cliente_nombre: "Ana Ruiz", cliente_email: "ana@x.es", closer_nombre: "Marta", closer_email: "marta@x.es", coach_nombre: "Pablo", coach_email: "", caduca: "1 de enero de 2027", enlace: "https://app/firma/t" };
test("emails: a los cuatro, sin repetir dirección, y el enlace de firma solo al cliente", () => {
  const a = conAjustes({ empresa_email: "info@x.es, MARTA@x.es" });
  const es = emailsMomento("enviado", c, a, "https://app");
  assert.deepEqual(es.map((e) => [e.papel, e.para]), [["cliente", "ana@x.es"], ["closer", "marta@x.es"], ["empresa", "info@x.es"]]);
  assert.ok(es[0].texto.startsWith("¡Hola, Ana!"));
  assert.deepEqual(es.filter((e) => e.boton.url.includes("/firma/")).map((e) => e.papel), ["cliente"]);
  assert.equal(emailsMomento("firmado", { ...c, coach_email: "pablo@x.es" }, a, "").filter((e) => e.adjunto).length, 4);
  assert.deepEqual(emailsMomento("caducado", c, a, "").map((e) => e.papel), ["closer", "empresa"]);
});
test("ajustes: lo guardado manda, pero el cliente siempre recibe el enlace y su copia", () => {
  const a = conAjustes({ avisos: { ...AJUSTES.avisos, enviado: [], recordatorio: [] }, recordatorios: [7, 2, 2, -1], caduca_dias: 0 });
  assert.deepEqual(a.avisos.enviado, ["cliente"]);
  assert.deepEqual(a.avisos.recordatorio, []);
  assert.deepEqual(a.recordatorios, [2, 7]);
  assert.equal(a.caduca_dias, 30);
});
