import assert from "node:assert/strict";
import { test } from "node:test";
import { duracionDe, enlaceEnEmail, leerDoc, mismoFirmante, programaDe, rutaPdf, tituloDe, type DocGhl } from "../../../supabase/functions/mkt-ghl-clientes/logica.ts";

const doc = (name: string, campos: Record<number, string>, contactName = "ana lópez", email = "Ana@Ejemplo.com"): DocGhl => ({ _id: "d1", name, status: "completed", createdAt: "2026-07-24T10:00:00Z", updatedAt: "2026-07-25T10:00:00Z",
  recipients: [{ id: "c1", contactName, email, hasCompleted: true, imgUrl: "data:image/png;base64,AAAA", signedDate: "2026-07-25T09:00:00Z" }], fillableFields: Object.entries(campos).map(([n, value]) => ({ fieldId: `text_field_${n}`, value })) });

test("contrato de cliente: datos, fecha y firma", () => {
  const l = leerDoc(doc("Contrato Adelgaza - Template - Template", { 1: "  ANA LÓPEZ DE LA FUENTE \n", 2: "12345678 z", 3: "Calle Mayor 1", 6: "\n\n" }));
  assert.deepEqual([l.nombre, l.dni, l.domicilio, l.comentarios, l.email, l.propio, l.equipo], ["Ana López de la Fuente", "12345678 z", "Calle Mayor 1", "", "ana@ejemplo.com", true, false]);
  assert.deepEqual([l.titulo, l.programa, l.firmado_at], ["Contrato Adelgaza", "Adelgaza", "2026-07-25T09:00:00Z"]);
});
test("contrato del equipo: el domicilio y el DNI van al revés", () => {
  const l = leerDoc(doc("Prestación de servicios coach", { 1: "Ana López", 2: "Calle Agustina 27, 2D", 3: "12345678j", 4: "Coach" }));
  assert.deepEqual([l.equipo, l.dni, l.domicilio], [true, "12345678j", "Calle Agustina 27, 2D"]);
  assert.equal(leerDoc(doc("Contrato", { 1: "Ana López", 2: "X1234567L", 3: "Calle 2" })).dni, "X1234567L");
});
test("si firma otra persona, el email del contacto no es suyo", () => {
  assert.equal(mismoFirmante("María del Mar Cano", "mariadelmar", "x@e.com"), true);
  assert.equal(mismoFirmante("Mercedes Arcos Guerra", "merce", "merce.arcos@e.com"), true);
  assert.equal(mismoFirmante("Isabel Pariente", "natalia vigueras", "natcomun@e.com"), false);
  assert.equal(mismoFirmante("Ana Gil", "ana g", "zz@e.com"), true);
});
test("nombres de documento y enlace del PDF", () => {
  assert.equal(tituloDe("Contrato X - SIN Copiar"), "Contrato X - SIN");
  assert.equal(programaDe("Contrato X"), "X");
  assert.equal(rutaPdf("L", doc("Contrato X - Template", {})), "location/L/documents/d1/Contrato_X_-_Template.pdf");
  assert.equal(rutaPdf("L", doc("Contrato GARANTÍA", {})), "location/L/documents/d1/Contrato_GARANT%CDA.pdf");
  const u = "https://services.leadconnectorhq.com/proposals/document/public/download-pdf?p=location/L/documents/d1/Contrato_GARANT%C3%8DA.pdf";
  assert.equal(enlaceEnEmail(`Hola\nDownload PDF\n[${u.replace("d1", "otro")}]\n[${u}]\n`, "d1"), u);
  const latin1 = u.replace("%C3%8D", "%CD");
  assert.equal(enlaceEnEmail(`[${latin1}]`, "d1"), latin1);
  assert.equal(enlaceEnEmail("nada", "d1"), null);
});

test("duración del programa dentro del texto del contrato", () => {
  const t = (d: string) => `La duración del programa queda indicada en la llamada. - Servicio online de entrenamiento, nutrición y\ncoaching online de ${d} de  duración incluyendo la semana inicial. Pausa por un plazo máximo de 3 semanas consecutivas.`;
  assert.deepEqual([t("24 semanas"), t("6 meses"), t("seis meses"), t("6 meses y 2 semanas"), t("24 (veinticuatro) semanas")].map((x) => duracionDe(x)), ["24 semanas", "6 meses", "6 meses", "6 meses y 2 semanas", "24 semanas"]);
  assert.equal(duracionDe("Pausa por un plazo máximo de 3 semanas consecutivas o alternas."), "");
  assert.equal(duracionDe("", "Contrato La última bala - 897 € 17 semanas"), "17 semanas");
});
