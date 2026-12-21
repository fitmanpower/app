// De una grabación de pantalla a un SOP de Sistemas: la IA escribe los pasos con el segundo de cada uno,
// aquí se saca una captura del vídeo en ese segundo y se monta el documento por bloques (con el vídeo arriba).
import { supabase } from "@/lib/supabase";
import { bloque, type Bloque } from "@/sistemas/bloques";
import { guardarSistema } from "@/sistemas/datos";
import { fnPan, guardarPantalla, mmss, type Pantalla } from "./datos";

type SopIA = { titulo: string; objetivo: string; cuando: string; quien: string; antes: string[]; errores: string[]; hecho: string; pasos: { s: number; titulo: string; detalle: string }[] };

/** Fotograma del vídeo en el segundo s (en un vídeo aparte, para no mover el que se está viendo). */
async function capturas(src: string, segundos: number[]): Promise<(Blob | null)[]> {
  const v = document.createElement("video");
  v.muted = true; v.preload = "auto"; v.src = src;
  await new Promise<void>((ok, ko) => { v.onloadeddata = () => ok(); v.onerror = () => ko(new Error("No se pudo abrir el vídeo")); });
  const c = document.createElement("canvas");
  const k = Math.min(1, 1280 / (v.videoWidth || 1280));
  c.width = Math.round((v.videoWidth || 1280) * k); c.height = Math.round((v.videoHeight || 720) * k);
  const out: (Blob | null)[] = [];
  for (const s of segundos) {
    try {
      // Un segundo después de que lo diga: suele verse ya el resultado del paso.
      await new Promise<void>((ok) => { v.onseeked = () => ok(); v.currentTime = Math.min(Math.max(0, s + 1), Math.max(0, (isFinite(v.duration) ? v.duration : s + 1) - 0.2)); });
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      out.push(await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82)));
    } catch { out.push(null); }
  }
  v.removeAttribute("src"); v.load();
  return out;
}

async function subir(eid: string, b: Blob): Promise<string | null> {
  const ruta = `sistemas/${eid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
  const { error } = await supabase().storage.from("mkt-portadas").upload(ruta, b, { upsert: false, contentType: "image/jpeg" });
  return error ? null : supabase().storage.from("mkt-portadas").getPublicUrl(ruta).data.publicUrl;
}

/** Crea el SOP en Sistemas (en la carpeta elegida) y lo enlaza con la grabación. Devuelve el id del documento. */
export async function crearSop(p: Pantalla, src: string | null, carpetaId: string | null, avance: (t: string) => void): Promise<string> {
  avance("La IA está escribiendo los pasos…");
  const r = await fnPan<SopIA>("sop", { empresa: p.empresa_id, id: p.id });
  let fotos: (string | null)[] = r.pasos.map(() => null);
  if (src && r.pasos.length) {
    avance("Sacando una captura de cada paso…");
    const bs = await capturas(src, r.pasos.map((x) => x.s)).catch(() => [] as (Blob | null)[]);
    fotos = await Promise.all(r.pasos.map((_, i) => (bs[i] ? subir(p.empresa_id, bs[i]!) : Promise.resolve(null))));
  }
  avance("Guardando el SOP en Sistemas…");
  const enlace = `/grabaciones-pantalla/${p.id}`;
  const bl: Bloque[] = [
    bloque("aviso", `Hecho con la grabación de pantalla de **${p.autor_nombre ?? "el equipo"}**. Revísalo y cambia lo que haga falta.`, { ico: "🎬", color: "b" }),
    bloque("video", p.titulo, { url: enlace }),
  ];
  if (r.objetivo) bl.push(bloque("h2", "Para qué sirve"), bloque("p", r.objetivo));
  if (r.cuando || r.quien) {
    bl.push(bloque("h2", "Cuándo y quién"));
    if (r.cuando) bl.push(bloque("ul", `**Cuándo:** ${r.cuando}`));
    if (r.quien) bl.push(bloque("ul", `**Quién:** ${r.quien}`));
  }
  if (r.antes.length) { bl.push(bloque("h2", "Antes de empezar")); r.antes.forEach((x) => bl.push(bloque("todo", x))); }
  if (r.pasos.length) {
    bl.push(bloque("h2", "Pasos"));
    r.pasos.forEach((x, i) => {
      bl.push(bloque("h3", `${i + 1}. ${x.titulo}`));
      if (x.detalle) bl.push(bloque("p", x.detalle));
      if (fotos[i]) bl.push(bloque("img", `Paso ${i + 1} · ${mmss(x.s)} del vídeo`, { url: fotos[i]! }));
      bl.push(bloque("p", `[▶ Verlo en el vídeo (${mmss(x.s)})](${enlace}?t=${x.s})`));
    });
  }
  if (r.errores.length) { bl.push(bloque("h2", "Errores que evitar")); r.errores.forEach((x) => bl.push(bloque("ul", x))); }
  if (r.hecho) bl.push(bloque("h2", "Cómo saber que está bien hecho"), bloque("p", r.hecho));

  const s = await guardarSistema({
    empresa_id: p.empresa_id, tipo: "sop", titulo: r.titulo || p.titulo, descripcion: r.objetivo || p.resumen?.resumen || null,
    carpeta_id: carpetaId, bloques: bl, icono: "🎬", contenido: null,
  });
  await guardarPantalla(p.id, { sistema_id: s.id, carpeta_id: carpetaId });
  return s.id;
}
