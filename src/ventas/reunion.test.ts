import { test } from "node:test";
import assert from "node:assert/strict";
import { nombreReunion, proximaReunion, sePuedeEntrar } from "./reunion.ts";

const ahora = Date.parse("2026-12-23T10:00:00Z");
const c = (inicio: string, fin: string, estado = "confirmada", meet_url: string | null = "https://meet.google.com/abc") => ({ inicio, fin, estado, meet_url });

test("solo se entra a llamadas en pie, con enlace y que no han pasado", () => {
  assert.equal(sePuedeEntrar(c("2026-12-24T10:00:00Z", "2026-12-24T11:00:00Z"), ahora), true);
  assert.equal(sePuedeEntrar(c("2026-12-23T08:30:00Z", "2026-12-23T09:30:00Z"), ahora), true, "en curso o recién acabada");
  assert.equal(sePuedeEntrar(c("2026-12-22T10:00:00Z", "2026-12-22T11:00:00Z"), ahora), false, "de ayer");
  assert.equal(sePuedeEntrar(c("2026-12-24T10:00:00Z", "2026-12-24T11:00:00Z", "cancelada"), ahora), false);
  assert.equal(sePuedeEntrar(c("2026-12-24T10:00:00Z", "2026-12-24T11:00:00Z", "pendiente_reagenda"), ahora), false);
  assert.equal(sePuedeEntrar(c("2026-12-24T10:00:00Z", "2026-12-24T11:00:00Z", "agendada", null), ahora), false);
  assert.equal(sePuedeEntrar(null, ahora), false);
});

test("con varias llamadas, la más próxima", () => {
  const a = c("2026-12-26T10:00:00Z", "2026-12-26T11:00:00Z"), b = c("2026-12-24T10:00:00Z", "2026-12-24T11:00:00Z"), x = c("2026-12-23T12:00:00Z", "2026-12-23T13:00:00Z", "cancelada");
  assert.equal(proximaReunion([a, x, b], ahora), b);
  assert.equal(proximaReunion([x], ahora), null);
});

test("nombre según el enlace", () => {
  assert.equal(nombreReunion("https://us02web.zoom.us/j/1"), "Zoom");
  assert.equal(nombreReunion("https://meet.google.com/abc"), "Meet");
  assert.equal(nombreReunion("https://otra.com/x"), "la reunión");
});
