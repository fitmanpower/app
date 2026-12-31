import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTIVAS, HECHAS, REAGENDABLES, estadoAlReagendar } from "./logica.ts";

test("una llamada que sigue en pie no cambia de estado al reagendarla", () => {
  for (const e of ACTIVAS) for (const por of ["closer", "setter", "lead"] as const) assert.equal(estadoAlReagendar(e, true, por), e);
});

test("pendiente de reagenda, no asistió y cancelada vuelven a estar en pie", () => {
  for (const e of ["pendiente_reagenda", "no_asiste", "cancelada"]) {
    assert.equal(estadoAlReagendar(e, true, "closer"), "contactada");
    assert.equal(estadoAlReagendar(e, true, "setter"), "confirmada");
    assert.equal(estadoAlReagendar(e, true, "lead", true), "confirmada", "la reagendaba el closer: le sale en Nuevas");
    assert.equal(estadoAlReagendar(e, true, "lead"), "agendada");
    assert.equal(estadoAlReagendar(e, false, "closer"), "agendada", "fuera de venta no hay closer ni setter");
  }
});

test("una llamada ya hecha no se reagenda ni pierde su resultado", () => {
  for (const e of HECHAS) { assert.ok(!REAGENDABLES.includes(e)); assert.equal(estadoAlReagendar(e, true, "closer"), e); }
});
