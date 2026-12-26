// PDF del contrato firmado: el documento, las dos firmas y una hoja final con el registro de la firma.
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";
import type { Bloque, Nodo } from "./rico-texto.ts";

export type DatosPdf = {
  numero: string; titulo: string; bloques: Bloque[];
  cliente: { nombre: string; dni: string; firma: string; cuando: string; /** «El cliente» o «El colaborador». */ quien: string };
  empresa: { firmante: string; cargo: string; firma: string };
  registro: [string, string][];
};
const A4: [number, number] = [595.28, 841.89], MX = 62, ARRIBA = 64, ABAJO = 62, ANCHO = A4[0] - MX * 2;
const NEGRO = rgb(0.07, 0.07, 0.07), GRIS = rgb(0.42, 0.42, 0.42), RAYA = rgb(0.8, 0.8, 0.8);
type Estilo = { b?: boolean; i?: boolean; u?: boolean; s?: boolean };
type Trozo = Estilo & { v: string };

export const bytesDe = (dataUrl: string) => Uint8Array.from(atob(dataUrl.split(",")[1] ?? ""), (c) => c.charCodeAt(0));

export async function hacerPdf(d: DatosPdf): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${d.titulo} · ${d.numero}`); doc.setLanguage("es");
  const F = { n: await doc.embedFont(StandardFonts.Helvetica), b: await doc.embedFont(StandardFonts.HelveticaBold), i: await doc.embedFont(StandardFonts.HelveticaOblique), bi: await doc.embedFont(StandardFonts.HelveticaBoldOblique) };
  const fuente = (e: Estilo): PDFFont => (e.b ? (e.i ? F.bi : F.b) : e.i ? F.i : F.n);
  // La letra del PDF solo tiene los caracteres occidentales: los demás salen sin acento o como «?».
  const tiene = new Set(F.n.getCharacterSet());
  const PARECIDA: Record<string, string> = { "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "ı": "i", "−": "-", "‑": "-" };
  const seguro = (t: string) => [...t.replace(/[\u00a0\u202f\t]/g, " ").replace(/[\u200b-\u200d\ufeff\ufe0f]/g, "")].map((c) => PARECIDA[c] ?? c).map((c) => tiene.has(c.codePointAt(0)!) ? c : [...c.normalize("NFD")].filter((x) => tiene.has(x.codePointAt(0)!)).join("") || "?").join("");

  let pag: PDFPage = doc.addPage(A4), y = A4[1] - ARRIBA;
  const hueco = (alto: number) => { if (y - alto < ABAJO) { pag = doc.addPage(A4); y = A4[1] - ARRIBA; } };
  const trozos = (ns: Nodo[], e: Estilo = {}): Trozo[] => ns.flatMap((n) => n.t === "txt" ? [{ ...e, v: seguro(n.v) }] : n.t === "a" ? trozos(n.h, { ...e, u: true }) : trozos(n.h, { ...e, [n.t]: true }));

  /** Escribe un párrafo con formato, partido en líneas. */
  const parrafo = (ts: Trozo[], o: { tam?: number; x?: number; alin?: string; marca?: string; color?: typeof NEGRO; junto?: number } = {}) => {
    const tam = o.tam ?? 10.5, alto = tam * 1.42, x0 = MX + (o.x ?? 0), ancho = ANCHO - (o.x ?? 0);
    type Pal = { ts: Trozo[]; w: number };
    const pals: Pal[] = []; let abierta = false;
    const mide = (t: Trozo) => fuente(t).widthOfTextAtSize(t.v, tam);
    for (const t of ts) for (const p of t.v.split(/( +)/)) {
      if (!p) continue;
      if (/^ +$/.test(p)) { abierta = false; continue; }
      // Una palabra más larga que la línea (una dirección web) se parte.
      let resto = p;
      while (resto) {
        let n = resto.length; while (n > 1 && fuente(t).widthOfTextAtSize(resto.slice(0, n), tam) > ancho) n--;
        const x = { ...t, v: resto.slice(0, n) }; resto = resto.slice(n);
        if (abierta) { const u = pals[pals.length - 1]; u.ts.push(x); u.w += mide(x); } else pals.push({ ts: [x], w: mide(x) });
        abierta = !resto;
      }
    }
    const esp = F.n.widthOfTextAtSize(" ", tam), lineas: Pal[][] = [[]]; let w = 0;
    for (const p of pals) { const l = lineas[lineas.length - 1]; if (l.length && w + esp + p.w > ancho) { lineas.push([p]); w = p.w; } else { w += (l.length ? esp : 0) + p.w; l.push(p); } }
    hueco(alto * Math.min(lineas.length, 2) + (o.junto ?? 0));
    lineas.forEach((l, k) => {
      hueco(alto); y -= alto;
      const usado = l.reduce((s, p) => s + p.w, 0) + esp * (l.length - 1), ultima = k === lineas.length - 1;
      const sep = o.alin === "justificar" && !ultima && l.length > 1 ? esp + (ancho - usado) / (l.length - 1) : esp;
      let x = o.alin === "centro" ? x0 + (ancho - usado) / 2 : o.alin === "derecha" ? x0 + ancho - usado : x0;
      if (k === 0 && o.marca) pag.drawText(o.marca, { x: x0 - F.n.widthOfTextAtSize(o.marca, tam) - 6, y, size: tam, font: F.n, color: NEGRO });
      l.forEach((p, j) => {
        for (const t of p.ts) {
          const a = mide(t);
          pag.drawText(t.v, { x, y, size: tam, font: fuente(t), color: o.color ?? NEGRO });
          if (t.u) pag.drawLine({ start: { x, y: y - 1.6 }, end: { x: x + a, y: y - 1.6 }, thickness: 0.6, color: NEGRO });
          if (t.s) pag.drawLine({ start: { x, y: y + tam * 0.3 }, end: { x: x + a, y: y + tam * 0.3 }, thickness: 0.6, color: NEGRO });
          x += a;
        }
        if (j < l.length - 1) x += sep;
      });
    });
  };
  const texto = (v: string, o: Parameters<typeof parrafo>[1] & Estilo = {}) => parrafo([{ v: seguro(v), b: o.b, i: o.i }], o);

  for (const b of d.bloques) {
    if (b.t === "vacio") { y -= 7; continue; }
    if (b.t === "p") {
      const ts = trozos(b.h), titulo = ts.some((t) => t.v.trim()) && ts.every((t) => t.b || !t.v.trim());
      parrafo(ts, { alin: b.alin, tam: titulo && b.alin === "centro" ? 12 : 10.5, junto: titulo ? 30 : 0 }); y -= 2;
      continue;
    }
    const cuenta: number[] = [];
    for (const it of b.items) { cuenta.length = it.n + 1; cuenta[it.n] = (cuenta[it.n] ?? 0) + 1; parrafo(trozos(it.h), { x: 20 + it.n * 16, marca: it.tipo === "ul" ? (it.n % 2 ? "–" : "•") : `${cuenta[it.n]}.` }); y -= 1.5; }
  }

  // Firmas, siempre juntas en la misma página.
  hueco(170); y -= 26;
  const col = ANCHO / 2, arriba = y;
  const firma = async (x: number, quien: string, img: string, lineas: string[]) => {
    pag.drawText(seguro(quien), { x, y: arriba, size: 9.5, font: F.b, color: GRIS });
    if (img) try {
      const im = await doc.embedPng(bytesDe(img)), k = Math.min((col - 40) / im.width, 70 / im.height, 1);
      pag.drawImage(im, { x, y: arriba - 14 - im.height * k, width: im.width * k, height: im.height * k });
    } catch { /* imagen no válida: queda el nombre */ }
    pag.drawLine({ start: { x, y: arriba - 92 }, end: { x: x + col - 30, y: arriba - 92 }, thickness: 0.7, color: RAYA });
    lineas.filter(Boolean).forEach((l, i) => { let t = seguro(l); while (t.length > 1 && F.n.widthOfTextAtSize(t, 9.5) > col - 30) t = t.slice(0, -1); pag.drawText(t, { x, y: arriba - 106 - i * 13, size: 9.5, font: i ? F.n : F.b, color: NEGRO }); });
  };
  await firma(MX, "La empresa", d.empresa.firma, [d.empresa.firmante, d.empresa.cargo]);
  await firma(MX + col, d.cliente.quien, d.cliente.firma, [d.cliente.nombre, d.cliente.dni && `DNI ${d.cliente.dni}`, d.cliente.cuando]);

  // Registro de la firma.
  pag = doc.addPage(A4); y = A4[1] - ARRIBA;
  texto("Registro de la firma", { tam: 15, b: true }); y -= 4;
  texto("Datos que se guardaron al firmar este contrato por internet.", { color: GRIS }); y -= 12;
  for (const [t, v] of d.registro) { texto(t, { tam: 9, color: GRIS, junto: 16 }); texto(v); y -= 7; }

  const ps = doc.getPages();
  ps.forEach((p, i) => {
    p.drawText(seguro(`Contrato ${d.numero}`), { x: MX, y: 34, size: 8.5, font: F.n, color: GRIS });
    const t = `Página ${i + 1} de ${ps.length}`; p.drawText(t, { x: A4[0] - MX - F.n.widthOfTextAtSize(t, 8.5), y: 34, size: 8.5, font: F.n, color: GRIS });
  });
  return doc.save();
}
/** ¿Es una imagen PNG que se puede poner en el PDF? */
export async function pngValido(dataUrl: string): Promise<boolean> {
  try { const im = await (await PDFDocument.create()).embedPng(bytesDe(dataUrl)); return im.width > 20 && im.height > 10 && im.width <= 3000 && im.height <= 3000; } catch { return false; }
}
