import assert from "node:assert/strict";
import { test } from "node:test";
import { cuentas, formaDeCodigo, importes, importesMedida, nombreCorto, opcionesCuotas, precioBase, textoPlan, vigente, type Cobro, type Forma, type OfertaCat, revisarEnFinanzas } from "./logica.ts";

const forma = (f: Partial<Forma>): Forma => ({ id: "f", empresa_id: "e", oferta_id: "o", nombre: "x", tipo: "unico", transferencia: false, enlace: null, precio: null, reserva: 0, cuotas: [], pagos: [], max_cuotas: null, nota: null, activa: true, orden: 0, ...f });

test("pago único y financiera: se cobra todo; la reserva ya pagada se descuenta de hoy", () => {
  assert.deepEqual(importes(1000, forma({}), null), { contratado: 1000, recolectado: 1000, hoy: 1000 });
  assert.deepEqual(importes(1000, forma({ tipo: "financiera", precio: 1050.5 }), null, 100), { contratado: 1000, recolectado: 1000, hoy: 900 });
});
test("cuotas con importe: lo contratado es la suma de las cuotas", () => {
  assert.deepEqual(importes(1000, forma({ tipo: "cuotas", cuotas: [{ n: 3, cuota: 400 }] }), 3), { contratado: 1200, recolectado: 400, hoy: 400 });
  assert.deepEqual(importes(1000, forma({ tipo: "cuotas", cuotas: [{ n: 3, cuota: 366.67 }] }), 3, 100), { contratado: 1200.01, recolectado: 466.67, hoy: 366.67 });
  assert.deepEqual(importes(2000, forma({ tipo: "cuotas", cuotas: [{ n: 6, primera: 700, cuota: 300 }] }), 6), { contratado: 2200, recolectado: 700, hoy: 700 });
});
test("cuotas sin importe: reparte el precio; sin elegir cuántas, no se sabe lo de hoy", () => {
  const f = forma({ tipo: "cuotas", max_cuotas: 12 });
  assert.deepEqual(importes(2000, f, 4), { contratado: 2000, recolectado: 500, hoy: 500 });
  assert.equal(importes(2000, f, null).hoy, null);
  assert.equal(opcionesCuotas(f).length, 11);
  assert.deepEqual(opcionesCuotas(forma({ tipo: "cuotas", cuotas: [{ n: 6, cuota: 1 }, { n: 3, cuota: 1 }] })), [3, 6]);
});
test("pagos a medida: contratado es la suma, hoy el primero", () => {
  const f = forma({ tipo: "plan", pagos: [{ importe: 500 }, { importe: 300, meses: 1 }, { importe: 200.5, dias: 45 }] });
  assert.deepEqual(importes(900, f, null), { contratado: 1000.5, recolectado: 500, hoy: 500 });
  assert.deepEqual(importes(900, f, null, 100), { contratado: 1100.5, recolectado: 600, hoy: 500 });
  assert.match(textoPlan(f.pagos), /al contratar \+ .* al mes \+ .* a los 45 días/);
});
test("precio normal y otros precios de un producto", () => {
  const p = { nombre: "Uno" }, o = (nombre: string, publico: "nueva" | "renovacion" = "nueva") => ({ nombre, publico }) as OfertaCat;
  assert.equal(precioBase(p, [o("Uno · Promo"), o("Uno", "renovacion")])?.nombre, "Uno");
  assert.equal(precioBase(p, [o("Otro", "renovacion"), o("Dos")])?.nombre, "Dos");
  assert.equal(precioBase(p, []), null);
  assert.equal(nombreCorto(p, o("Uno · Promo")), "Promo");
});
test("cuentas de un programa", () => {
  const b = (importe: number, vence: string, cobrado_el: string | null = null): Cobro => ({ id: vence, compra_id: "c", concepto: "", importe, vence, cobrado_el, metodo: null, origen: "cierre", nota: null });
  const r = cuentas({ contratado: 1200, estado: "activa" }, [b(400, "2026-10-01", "2026-10-01"), b(400, "2026-11-01"), b(400, "2027-01-01")], "2026-12-26");
  assert.equal(r.cobrado, 400); assert.equal(r.falta, 800); assert.equal(r.vencido, 400); assert.equal(r.proximo?.vence, "2026-11-01");
  assert.equal(cuentas({ contratado: 1200, estado: "devolucion" }, [], "2026-12-26").falta, 0);
});
test("una oferta caducada no se ofrece", () => {
  assert.equal(vigente({ activa: true, hasta: "2026-12-25" }, "2026-12-26"), false);
  assert.equal(vigente({ activa: true, hasta: null }, "2026-12-26"), true);
});
test("un pago de Hotmart señala su forma de pago por el código del enlace, solo si es una", () => {
  const a = forma({ id: "a", enlace: "https://pay.hotmart.com/X?off=abc&checkoutMode=1" }), b = forma({ id: "b", enlace: "https://pay.hotmart.com/X?off=abcd" });
  assert.equal(formaDeCodigo([a, b], "abc")?.id, "a");
  assert.equal(formaDeCodigo([a, { ...a, id: "c" }], "abc"), null);
  assert.equal(formaDeCodigo([a, b], null), null);
});
test("a medida: suma los pagos y la reserva, y al reabrir la venta conserva lo cobrado después", () => {
  const ps = [{ importe: 300, fecha: "2027-01-01", cobrado: true }, { importe: 200.5, fecha: "2027-01-01", cobrado: true }, { importe: 400, fecha: "2027-02-01" }];
  assert.deepEqual(importesMedida(ps, 100), { contratado: 1000.5, recolectado: 600.5 });
  assert.deepEqual(importesMedida(ps, 0, { pagos: ps, recolectado: 900.5 }), { contratado: 900.5, recolectado: 900.5 });
  assert.equal(importesMedida(ps.map((p) => ({ ...p, cobrado: true })), 0, { pagos: ps, recolectado: 500.5 }).recolectado, 900.5);
});

test("pagos por revisar en Finanzas: repetidos y dudosos siempre, los que faltan pasados tres días", () => {
  const f = (estado: Parameters<typeof revisarEnFinanzas>[0]["estado"], hoy: string) => revisarEnFinanzas({ estado, cobrado_el: "2026-12-01" }, hoy);
  assert.deepEqual([f("falta", "2026-12-04"), f("falta", "2026-12-05"), f("apuntado", "2026-12-05")], [false, true, true]);
  assert.deepEqual([f("doble", "2026-12-01"), f("duda", "2026-12-01"), f("ok", "2026-12-30"), f("previsto", "2026-12-30")], [true, true, false, false]);
});
