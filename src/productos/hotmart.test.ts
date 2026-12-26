import assert from "node:assert/strict";
import { test } from "node:test";
import { leerHotmart } from "../../supabase/functions/mkt-cobros/hotmart.ts";

const aviso = (event: string, purchase: object = {}, data: object = {}) => ({
  id: "1", event, version: "2.0.0", creation_date: 1767272400000,
  data: { product: { id: 7, name: "Programa" }, buyer: { email: " Ana@Correo.es ", name: "Ana", checkout_phone: "+34 600 00 00 01" },
    purchase: { transaction: "HP1", status: "APPROVED", approved_date: 1767222000000, price: { value: 123.5, currency_value: "EUR" }, offer: { code: "abc123" }, ...purchase }, ...data },
});

test("compra aprobada: importe, código de oferta y día en hora de Madrid", () => {
  assert.deepEqual(leerHotmart(aviso("PURCHASE_APPROVED")), { ref: "HP1", estado: "pagado", importe: 123.5, moneda: "EUR", fecha: "2026-01-01", producto: "Programa", codigo: "abc123", nombre: "Ana", email: "ana@correo.es", telefono: "34600000001" });
  assert.equal(leerHotmart(aviso("PURCHASE_APPROVED", { approved_date: "1767222000000" }))?.fecha, "2026-01-01");
});
test("devoluciones y contracargos; la parcial se distingue", () => {
  assert.equal(leerHotmart(aviso("PURCHASE_REFUNDED"))?.estado, "devuelto");
  assert.equal(leerHotmart(aviso("PURCHASE_CHARGEBACK"))?.estado, "devuelto");
  assert.equal(leerHotmart(aviso("PURCHASE_REFUNDED", { status: "PARTIALLY_REFUNDED" }))?.estado, "devuelto_parte");
});
test("no cuentan: otros avisos, los de prueba y los de importe cero", () => {
  assert.equal(leerHotmart(aviso("PURCHASE_CANCELED")), null);
  assert.equal(leerHotmart(aviso("PURCHASE_APPROVED", {}, { product: { id: 0, name: "Produto test" } })), null);
  assert.equal(leerHotmart(aviso("PURCHASE_APPROVED", { price: { value: 0, currency_value: "EUR" } })), null);
  assert.equal(leerHotmart({}), null);
});
test("un pago sin transacción o sin importe es un error, no se pierde en silencio", () => {
  assert.throws(() => leerHotmart(aviso("PURCHASE_APPROVED", { transaction: "" })));
  assert.throws(() => leerHotmart(aviso("PURCHASE_APPROVED", { price: undefined })));
});
