// PDF del resultado, hecho en el navegador de cada persona. pdf-lib se carga solo al pulsar «Descargar».
import type { PDFFont, PDFPage } from "pdf-lib";
import { datosCaso, resolver, type LMPublico, type Respuestas } from "./motor";
import { calculos } from "./calculo";

const A4: [number, number] = [595.28, 841.89], M = 42, ANCHO = A4[0] - M * 2;
/** Las letras de serie del PDF no tienen emojis ni símbolos raros. */
const limpio = (t: string) => t.replace(/[\u2028\u2029]/g, "\n").replace(/−/g, "-").replace(/[^\n\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, "").replace(/ {2,}/g, " ");

export async function crearPdf(lm: LMPublico, r: Respuestas): Promise<Uint8Array> {
  const { PDFDocument, PDFName, PDFString, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica), negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const NEGRO = rgb(0.067, 0.067, 0.067), GRIS = rgb(0.36, 0.36, 0.36), AMARILLO = rgb(0.976, 0.725, 0), VERDE = rgb(0.145, 0.827, 0.4), CREMA = rgb(1, 0.973, 0.863);
  const res = resolver(lm.config, r, calculos(lm.config, r));
  let pag: PDFPage, y = 0;
  const pagina = () => { pag = doc.addPage(A4); y = A4[1] - M; };
  const sitio = (alto: number) => { if (y - alto < M) pagina(); };
  const lineas = (t: string, f: PDFFont, tam: number, ancho: number) => limpio(t).split("\n").flatMap((p) => {
    const out: string[] = []; let act = "";
    for (const w of p.split(" ")) {
      const x = act ? `${act} ${w}` : w;
      if (act && f.widthOfTextAtSize(x, tam) > ancho) { out.push(act); act = w; } else act = x;
    }
    return [...out, act];
  });
  const parrafo = (t: string, f: PDFFont, tam: number, color = NEGRO, x = M, ancho = ANCHO) => {
    for (const l of lineas(t, f, tam, ancho)) { sitio(tam * 1.45); y -= tam * 1.45; if (l) pag.drawText(l, { x, y, size: tam, font: f, color }); }
  };

  pagina();
  pag!.drawRectangle({ x: 0, y: A4[1] - 12, width: A4[0], height: 12, color: AMARILLO });
  pag!.drawText("FITMANPOWER", { x: M, y: y - 14, size: 12, font: negrita, color: NEGRO });
  y -= 30;
  const v = resolver({ ...lm.config, resultado: { titulo: lm.config.pdf.titulo || lm.config.resultado.titulo || lm.promesa, bloques: [] } }, r);
  parrafo(v.titulo || lm.promesa, negrita, 22);
  if (res.intro) { y -= 4; parrafo(res.intro, normal, 11.5, GRIS); }

  const recursos = lm.recursos.map((x) => ({ titulo: x.titulo, texto: x.texto, puntos: [], estilo: "normal" }));
  for (const b of [...res.bloques, ...recursos]) {
    y -= 13;
    const destacado = b.estilo === "destacado", x = destacado ? M + 14 : M, ancho = destacado ? ANCHO - 28 : ANCHO;
    if (destacado) {
      const alto = lineas(b.titulo, negrita, 14, ancho).length * 20.3 + lineas(b.texto, normal, 11.5, ancho).length * 16.7 + b.puntos.length * 34 + 22;
      sitio(alto);
      pag!.drawRectangle({ x: M, y: y - alto, width: ANCHO, height: alto, color: CREMA });
      pag!.drawRectangle({ x: M, y: y - alto, width: 4, height: alto, color: AMARILLO });
      y -= 7;
    } else sitio(60);
    if (b.titulo) parrafo(b.titulo, negrita, 14, NEGRO, x, ancho);
    if (b.texto) { y -= 2; parrafo(b.texto, normal, 11.5, NEGRO, x, ancho); }
    for (const p of b.puntos) { y -= 5; sitio(34); if (p.t) parrafo(p.t, negrita, 11.5, NEGRO, x + 10, ancho - 10); if (p.d) parrafo(p.d, normal, 11.5, GRIS, x + 10, ancho - 10); }
    if (destacado) y -= 9;
  }

  if (lm.casos.length) {
    y -= 18; sitio(80);
    parrafo(lm.config.casos.titulo, negrita, 14);
    for (const c of lm.casos) { y -= 6; sitio(40); parrafo(datosCaso(c), negrita, 11.5); if (c.cita) parrafo(`«${c.cita}»`, normal, 11.5, GRIS); }
  }

  y -= 14; sitio(100);
  if (lm.config.whatsapp.texto) { parrafo(lm.config.whatsapp.texto, normal, 11.5); y -= 10; }
  const alto = 40; sitio(alto + 24);
  const boton = limpio(lm.config.whatsapp.boton), w = Math.min(ANCHO, negrita.widthOfTextAtSize(boton, 13) + 44);
  pag!.drawRectangle({ x: M, y: y - alto, width: w, height: alto, color: VERDE });
  pag!.drawText(boton, { x: M + 22, y: y - alto / 2 - 4.5, size: 13, font: negrita, color: NEGRO });
  const enlace = doc.context.register(doc.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [M, y - alto, M + w, y], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(res.enlace) },
  }));
  pag!.node.set(PDFName.of("Annots"), doc.context.obj([enlace]));
  y -= alto + 4;
  parrafo(`WhatsApp: +${lm.config.whatsapp.numero.replace(/^34(\d{3})(\d{3})(\d{3})$/, "34 $1 $2 $3")}`, normal, 10, GRIS);
  doc.setTitle(limpio(v.titulo || lm.promesa)); doc.setAuthor("FitManPower"); doc.setLanguage("es");
  return doc.save();
}

/** Lo descarga. */
export async function descargarPdf(lm: LMPublico, r: Respuestas) {
  const nombre = `plan-${lm.slug}-fitmanpower.pdf`, blob = new Blob([(await crearPdf(lm, r)) as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/** El navegador de dentro de Instagram o Facebook no siempre deja descargar. */
export const navegadorDeApp = () => /Instagram|FBAN|FBAV/i.test(navigator.userAgent);
