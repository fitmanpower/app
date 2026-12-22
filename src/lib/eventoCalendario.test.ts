import assert from "node:assert/strict";
import { test } from "node:test";
import { archivoIcs, enlaceGoogle } from "./eventoCalendario.ts";

const e = { uid: "abc-clase_1", titulo: "Clase 1: comer, sin dieta", desc: "Trae papel.\n\nEntra a la clase aquí: https://team.fitmanpower.com/d/abc1234/clase_1", lugar: "https://team.fitmanpower.com/d/abc1234/clase_1", inicio: new Date("2027-01-14T18:00:00Z"), min: 90 };

test("Google Calendar lleva título, horas y enlace en la descripción", () => {
  const p = new URL(enlaceGoogle(e)).searchParams;
  assert.equal(p.get("dates"), "20270114T180000Z/20270114T193000Z");
  assert.equal(p.get("text"), e.titulo); assert.ok(p.get("details")!.includes(e.lugar));
});
test("el .ics escapa comas y saltos, y ninguna línea pasa de 75 bytes", () => {
  const t = archivoIcs(e);
  assert.ok(t.includes("SUMMARY:Clase 1: comer\\, sin dieta\r\n"));
  assert.ok(t.replace(/\r\n /g, "").includes("DESCRIPTION:Trae papel.\\n\\nEntra a la clase aquí: https://team.fitmanpower.com/d/abc1234/clase_1\r\n"));
  assert.ok(t.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
});
