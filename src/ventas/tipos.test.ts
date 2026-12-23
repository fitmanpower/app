import { test } from "node:test";
import assert from "node:assert/strict";
import { ESTADOS_SIMPLES, conVideo, estadoSimple, tipoCita } from "./tipos.ts";

const agendas = [{ id: "v" }, { id: "c", tipo: "contratacion" }, { id: "e", tipo: "equipo" }, { id: "x", tipo: "inventado" }];

test("el tipo de la llamada es el de su calendario", () => {
  assert.equal(tipoCita({ agenda_id: "v" }, agendas), "leads", "sin tipo = venta");
  assert.equal(tipoCita({ agenda_id: "c" }, agendas), "contratacion");
  assert.equal(tipoCita({ agenda_id: "e" }, agendas, { mkt_llamada_tipos: { clave: "venta" } }), "equipo", "manda el calendario");
  assert.equal(tipoCita({ agenda_id: "x" }, agendas), "otro");
});

test("una llamada suelta usa el tipo de su grabación", () => {
  const de = (clave: string) => tipoCita({ agenda_id: null }, agendas, { mkt_llamada_tipos: { clave } });
  assert.equal(de("venta"), "leads");
  assert.equal(de("contratacion_setter"), "contratacion");
  assert.equal(de("seguimiento"), "clientes");
  assert.equal(tipoCita({ agenda_id: null }, agendas, { es_equipo: true }), "equipo");
  assert.equal(tipoCita({ agenda_id: null }, agendas), "otro");
});

test("fuera de venta: pendiente o realizada (o no vino / cancelada)", () => {
  assert.equal(estadoSimple("confirmada").t, "Pendiente");
  for (const e of ["realizada", "cerrada", "en_fup", "realizada_no_cualifica"]) assert.equal(estadoSimple(e).t, "Realizada");
  assert.equal(estadoSimple("no_asiste").t, "No asiste");
  assert.equal(estadoSimple("pendiente_reagenda").t, "Cancelada");
  for (const e of ESTADOS_SIMPLES) assert.equal(estadoSimple(e.guarda).k, e.k, "lo que se guarda se vuelve a leer igual");
});

test("solo se abre una grabación lista", () => {
  assert.equal(conVideo({ id: "g", cita_id: "c", estado: "programada" }), null);
  assert.equal(conVideo({ id: "g", cita_id: "c", estado: "lista" })?.id, "g");
});
