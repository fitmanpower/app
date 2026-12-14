// Datos de la vista Contenidos: publicaciones con sus métricas, peticiones (quién comenta la palabra de cada reel,
// con los pasos medidos en su conversación DESPUÉS de comentar) y leads del resto de orígenes.
import { supabase } from "@/lib/supabase";
import { fallo } from "./sesion";
import { leerOrigenes } from "./origenes";
import { listaIn, origenesFuera } from "../logica/origenes";

export type MediaC = {
  ig_media_id: string; tipo: string; media_type: string | null; permalink: string | null; caption: string | null; portada: string | null;
  publicado: string; alcance: number | null; visualizaciones: number | null; comentarios: number | null; compartidos: number | null;
  guardados: number | null; pieza_id: string | null; cta: string | null; seg_reel: number | null; alcance_no_seg: number | null;
  /** % de quien lo ve que lo salta en los 3 primeros segundos (0-100) y tiempo medio visto (ms). */
  tasa_salto: number | null; tiempo_medio_ms: number | null;
  /** Duración del vídeo en segundos (0 = sin dato). */
  duracion_s: number | null;
};
/** Petición: una persona comenta la palabra de un reel (o la escribe por DM sin comentar: ig_media_id null). */
export type Peticion = {
  conv_id: string; ig_media_id: string | null; cta: string | null; via: "comentario" | "dm"; at: string; usuario: string | null;
  abrimos_at: string | null; respuesta_at: string | null; propuesta_at: string | null; enlace_at: string | null; agenda_at: string | null; importe: number | null;
};
export type LeadC = {
  conv_id: string; usuario: string | null; fuente: string; subtipo: string | null; primer_at: string; respuesta_at: string | null;
  propuesta_at: string | null; enlace_at: string | null; agenda_at: string | null; agenda_aviso_at: string | null; venta_at: string | null; importe: number | null;
};
export type DatosContenidos = { media: MediaC[]; peticiones: Peticion[]; leads: LeadC[] };

async function todo<T>(q: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let i = 0; i < 50; i++) {
    const { data, error } = await q(i * 1000, i * 1000 + 999);
    fallo(error);
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

export async function cargarContenidos(empresaId: string): Promise<DatosContenidos> {
  const sb = supabase(); // todo el histórico: el periodo se filtra en la vista
  const fuera = ["reels", "anclados", ...origenesFuera(await leerOrigenes(empresaId).catch(() => ({})))];
  const [media, peticiones, leads] = await Promise.all([
    todo<MediaC>((a, b) => sb.from("mkt_ig_media")
      .select("ig_media_id,tipo,media_type,permalink,caption,portada,publicado,alcance,visualizaciones,comentarios,compartidos,guardados,pieza_id,cta,seg_reel,alcance_no_seg,tasa_salto,tiempo_medio_ms,duracion_s")
      .eq("empresa_id", empresaId).neq("tipo", "STORY").order("publicado", { ascending: false }).range(a, b)),
    // Peticiones ya calculadas en el servidor (tabla mkt_peticiones_t, se rehace cada 10 min): leerlas es instantáneo.
    sb.rpc("mkt_peticiones_json", { eid: empresaId }).then(({ data, error }) => { fallo(error); return (data ?? []) as Peticion[]; }),
    todo<LeadC>((a, b) => sb.from("mkt_leads")
      .select("conv_id,usuario,fuente,subtipo,primer_at,respuesta_at,propuesta_at,enlace_at,agenda_at,agenda_aviso_at,venta_at,importe")
      .eq("empresa_id", empresaId).is("excluido", null)
      // Solo los orígenes que no van por un reel (DM info, botón, destacadas, stories…): los de reels ya vienen en las peticiones.
      // Los que no cuentan como captación (Configuración → Orígenes de Instagram) se quedan fuera.
      .not("fuente", "in", listaIn(fuera)).order("primer_at").range(a, b)),
  ]);
  return { media, peticiones, leads };
}

/** Guarda los seguidores que trajo un reel y su alcance a no seguidores (Instagram no los da por API en reels). */
export async function guardarSeguidoresReel(media: string, seguidores: number | null, noSeg: number | null) {
  const { error } = await supabase().rpc("mkt_guardar_seguidores_reel", { media, seguidores, no_seg: noSeg });
  fallo(error);
}

/** Reduce una captura a JPEG de 1600 px como mucho y la devuelve en base64 (para no mandar fotos enormes). */
async function aJpeg(f: File): Promise<{ mime: string; data: string }> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return { mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.85).split(",")[1] };
}

export type LecturaCaptura = { seguidores: number | null; alcance_no_seg: number | null; pct_no_seguidores: number | null; pct_de: string | null };

/** Manda las capturas de las estadísticas de un reel a Gemini, que lee seguidores y alcance a no seguidores y los guarda. */
export async function leerCapturaReel(media: string, files: File[]): Promise<LecturaCaptura> {
  const imagenes = await Promise.all(files.slice(0, 4).map(aJpeg));
  const { data, error } = await supabase().functions.invoke("mkt-ia-captura", { body: { media, imagenes } });
  if (error) {
    const msg = await (error as { context?: Response }).context?.json?.().then((j: { error?: string }) => j.error, () => null);
    throw new Error(msg || error.message);
  }
  return data as LecturaCaptura;
}
