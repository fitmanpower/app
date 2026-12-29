// Lo que se lee de un documento de GoHighLevel, sin red ni base de datos. Pruebas: src/productos/contratos/ghl.test.ts.
export type CampoGhl = { fieldId?: string; type?: string; value?: unknown };
export type DocGhl = {
  _id: string; name?: string; status?: string; createdAt?: string; updatedAt?: string; fillableFields?: CampoGhl[];
  recipients?: { id?: string; firstName?: string; lastName?: string; contactName?: string; email?: string; imgUrl?: string; signedDate?: string; hasCompleted?: boolean; role?: string }[];
};
const limpio = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const DNI = /^(?:[A-Z]?\d{7,8}[A-Z]?|[A-Z]{1,3}\d{5,9}[A-Z]?)$/;
const esDni = (s: string) => DNI.test(s.toUpperCase().replace(/[^A-Z0-9]/g, "")) && /\d{5}/.test(s.replace(/\D/g, ""));

/** Los contratos con gente del equipo llevan su puesto en el nombre. */
export const esDeEquipo = (nombre: string) => /\bcoach\b|colaborador/i.test(nombre);
/** «Contrato Adelgaza Sin Ansiedad - Template - Template» → «Contrato Adelgaza Sin Ansiedad». */
export const tituloDe = (nombre: string) => limpio(nombre).replace(/(?:\s*-\s*Template|\s+Copiar)+$/i, "").trim() || "Contrato";
export const programaDe = (titulo: string) => titulo.replace(/^Contrato\s+/i, "").trim() || titulo;

/** ¿El contacto al que se envió es quien firmó? Vale que coincida alguna palabra de su nombre con el del contacto o con su email. */
export function mismoFirmante(firmante: string, contacto: string, email: string): boolean {
  const donde = plano(contacto + " " + email.split("@")[0]).replace(/[^a-z0-9]/g, ""), ps = plano(firmante).split(/[^a-z0-9]+/);
  return ps.some((p) => p.length >= 4 && donde.includes(p)) || ps.filter((p) => p.length === 3 && plano(contacto).split(/[^a-z0-9]+/).includes(p)).length > 0;
}
const bonito = (s: string) => (s === s.toUpperCase() || s === s.toLowerCase() ? s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/(?<= )(De|Del|La|Las|Los|Y)(?= )/g, (x) => x.toLowerCase()) : s);

export type Leido = { ghl_id: string; contacto: string; email: string; propio: boolean; equipo: boolean; titulo: string; programa: string; nombre: string; dni: string; domicilio: string; comentarios: string; firma: string; enviado_at: string | null; firmado_at: string };
export function leerDoc(d: DocGhl): Leido {
  const r = d.recipients?.find((x) => x.hasCompleted && x.imgUrl) ?? d.recipients?.[0] ?? {}, campo = (n: number) => limpio(d.fillableFields?.find((f) => f.fieldId === `text_field_${n}`)?.value);
  const contacto = limpio(r.contactName || `${r.firstName ?? ""} ${r.lastName ?? ""}`), email = limpio(r.email).toLowerCase(), titulo = tituloDe(d.name ?? ""), nombre = bonito(campo(1) || contacto);
  // El DNI y el domicilio van en el 2 y el 3, en un orden u otro según la plantilla.
  const [a, b] = [campo(2), campo(3)], alReves = !esDni(a) && esDni(b);
  const firmado = r.signedDate ?? d.updatedAt;
  if (!firmado || Number.isNaN(Date.parse(firmado))) throw new Error("sin fecha de firma");
  return { ghl_id: d._id, contacto: r.id ?? "", email, propio: mismoFirmante(nombre, contacto, email), equipo: esDeEquipo(d.name ?? ""), titulo, programa: programaDe(titulo), nombre,
    dni: alReves ? b : a, domicilio: alReves ? a : b, comentarios: esDeEquipo(d.name ?? "") ? "" : campo(6), firma: /^data:image\/(png|jpe?g|svg\+xml);base64,/.test(r.imgUrl ?? "") ? r.imgUrl! : "", enviado_at: d.createdAt ?? null, firmado_at: firmado };
}
/** Parámetro del enlace directo al PDF firmado. GHL lee las tildes en latin1 (Í es %CD) y no encuentra algunos si las barras van codificadas.
 *  Con símbolos de fuera de latin1 (€) no hay enlace directo que valga: se usa el del email de «firmado». */
export const rutaPdf = (loc: string, d: DocGhl) => `location/${loc}/documents/${d._id}/${(d.name ?? "").replace(/ /g, "_")}.pdf`
  .replace(/[^A-Za-z0-9/_.\-]/gu, (c) => (c.codePointAt(0)! < 256 ? "%" + c.codePointAt(0)!.toString(16).toUpperCase().padStart(2, "0") : encodeURIComponent(c)));
/** El enlace de ese documento dentro del email que GHL mandó al firmar. No se descodifica entero: con tildes en latin1 no es UTF-8 válido. */
export function enlaceEnEmail(cuerpo: string, id: string): string | null {
  const t = cuerpo.replace(/&amp;/g, "&").replace(/=\r?\n/g, "");
  return [...t.matchAll(/https:\/\/services\.leadconnectorhq\.com\/proposals\/document\/public\/download-pdf\?p=[^\s"'<>\]]+/g)].map((m) => m[0]).find((u) => u.replace(/%2F/gi, "/").includes(`/documents/${id}/`)) ?? null;
}

const NUM: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, dieciseis: 16, veinte: 20, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintiocho: 28 };
const TIEMPO = /(\d{1,3}|[a-záéíóú]+)\s*(?:\([^)]{1,20}\)\s*)?(semanas?|mes(?:es)?|años?|d[ií]as?)(?![\p{L}])/giu;
function tiempos(t: string): string {
  const xs = [...t.matchAll(TIEMPO)].map((m) => ({ n: /^\d/.test(m[1]) ? Number(m[1]) : NUM[plano(m[1])], u: plano(m[2]).replace(/^ano/, "año") })).filter((x) => x.n > 0);
  return xs.map((x) => `${x.n} ${x.u}`).join(" y ");
}
/** Cuánto dura el programa, según el texto del contrato: «…coaching online de 24 semanas de duración…». Vacío si no lo dice.
 *  Las «3 semanas» de pausa y las «2 semanas» sin responder no cuentan: solo vale lo que va pegado a «de duración» o en el nombre del contrato. */
export function duracionDe(texto: string, titulo = ""): string {
  const t = texto.normalize("NFC").replace(/\s+/g, " ");
  const a = /coaching online\s*(?:de|durante|por)?\s*(.{1,80}?)\s*de\s*duraci[oó]n/i.exec(t)?.[1] ?? /((?:\S+\s){1,6})de duraci[oó]n incluyendo/i.exec(t)?.[1] ?? /una duraci[oó]n(?: total)? de (.{1,40})/i.exec(t)?.[1]?.split(/[.,;]/)[0] ?? "";
  return tiempos(a) || tiempos(titulo);
}
