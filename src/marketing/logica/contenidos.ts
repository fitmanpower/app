// Lógica de la vista Contenidos. La unidad es la PETICIÓN: una persona comenta la palabra de un reel en una fecha.
// Sus pasos (le escribimos, responde, propuesta, enlace, agenda) se miden en la conversación después de comentar y antes
// de su siguiente petición, así la agenda y la venta quedan en el último reel antes de agendar (criterio de Carlos, dic 2026).
// Los DM con la palabra sin comentario cuentan para su CTA, nunca para un reel.
import type { DatosContenidos, LeadC, MediaC, Peticion } from "../datos/contenidos";
import type { Pieza } from "../tipos";

export const PASOS = ["conv", "resp", "prop", "enlace", "agenda", "venta"] as const;
export type Paso = (typeof PASOS)[number];
export const NOMBRE_PASO: Record<Paso, string> = {
  conv: "Pide", resp: "Responde", prop: "Propuesta de llamada", enlace: "Enlace enviado", agenda: "Agenda", venta: "Compra",
};

/** Contacto: una petición (reel o DM con palabra) o la entrada de un lead de otro origen (DM info, destacada, botón…). */
export type Contacto = {
  k: string; conv_id: string; usuario: string | null; origen: string; cta: string | null; ig_media_id: string | null; via: string;
  at: string; resp: string | null; prop: string | null; enlace: string | null; agenda: string | null; venta: string | null; importe: number | null;
};
export const fechaPaso = (c: Contacto, p: Paso): number | null => {
  const v = p === "conv" ? c.at : p === "resp" ? c.resp : p === "prop" ? c.prop : p === "enlace" ? c.enlace : p === "agenda" ? c.agenda : c.venta;
  return v ? Date.parse(v) : null;
};

const dePeticion = (p: Peticion): Contacto => ({
  k: `${p.conv_id}|${p.ig_media_id ?? p.cta}|${p.at}`, conv_id: p.conv_id, usuario: p.usuario, origen: p.via === "dm" ? "dm-palabra" : "reels",
  cta: p.cta, ig_media_id: p.ig_media_id, via: p.via, at: p.at, resp: p.respuesta_at, prop: p.propuesta_at, enlace: p.enlace_at,
  agenda: p.agenda_at, venta: null, importe: null,
});
const deLead = (l: LeadC): Contacto => ({
  k: l.conv_id, conv_id: l.conv_id, usuario: l.usuario, origen: l.fuente, cta: l.subtipo || null, ig_media_id: null, via: l.fuente, at: l.primer_at,
  resp: l.respuesta_at, prop: l.propuesta_at, enlace: l.enlace_at, agenda: l.agenda_at ?? l.agenda_aviso_at, venta: l.venta_at, importe: l.importe,
});

/** Todos los contactos del periodo: peticiones por fecha de petición y leads de otros orígenes que empezaron a escribir en él. */
export function contactos(D: DatosContenidos, a: number, b: number): Contacto[] {
  const dentro = (t: string) => { const x = Date.parse(t); return x >= a && x < b; };
  const ps = D.peticiones.filter((p) => dentro(p.at)).map(dePeticion);
  const otros = D.leads.filter((l) => !["reels", "anclados", "bienvenida"].includes(l.fuente) && dentro(l.primer_at)).map(deLead);
  return [...ps, ...otros].sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
}

export type Fila = {
  m: MediaC; p: Pieza | null; n: Record<Paso, number>; importe: number;
  alcance: number | null; views: number | null; impacto: number | null; com: number | null;
  /** Seguidores que trajo y alcance a no seguidores (a mano o de la captura); null si no se han puesto. */
  seg: number | null; noSeg: number | null;
  /** Se quedan = parte de quien lo ve que no lo salta en los 3 primeros segundos (0-1); tiempo medio visto en segundos. */
  quedan: number | null; tiempo: number | null;
  /** Retención = tiempo medio visto ÷ duración del vídeo (0-1, puede pasar de 1 si lo repiten). */
  retencion: number | null;
  /** Duración del vídeo en segundos; null si no se sabe. */
  duracion: number | null;
  leads: Contacto[];
};

const cuenta = (cs: Contacto[]) => Object.fromEntries(PASOS.map((p) => [p, cs.filter((c) => fechaPaso(c, p) != null).length])) as Record<Paso, number>;

export function filas(D: DatosContenidos, piezas: Map<string, Pieza>, desde: number, hasta = Infinity): Fila[] {
  const porMedia = new Map<string, Contacto[]>();
  for (const p of D.peticiones) if (p.ig_media_id) porMedia.set(p.ig_media_id, [...(porMedia.get(p.ig_media_id) ?? []), dePeticion(p)]);
  return D.media.filter((m) => { const t = Date.parse(m.publicado); return t >= desde && t < hasta; }).map((m) => {
    const ls = porMedia.get(m.ig_media_id) ?? [];
    const alcance = m.alcance, views = m.visualizaciones;
    return {
      m, p: m.pieza_id ? piezas.get(m.pieza_id) ?? null : null, n: cuenta(ls), importe: ls.reduce((s, c) => s + (Number(c.importe) || 0), 0),
      alcance, views, impacto: alcance && views != null ? views / alcance : null, com: m.comentarios, leads: ls, seg: m.seg_reel, noSeg: m.alcance_no_seg,
      quedan: m.tasa_salto == null ? null : Math.max(0, 1 - Number(m.tasa_salto) / 100), tiempo: m.tiempo_medio_ms == null ? null : Number(m.tiempo_medio_ms) / 1000,
      duracion: Number(m.duracion_s) > 0 ? Number(m.duracion_s) : null,
      retencion: m.tiempo_medio_ms != null && Number(m.duracion_s) > 0 ? Number(m.tiempo_medio_ms) / 1000 / Number(m.duracion_s) : null,
    };
  });
}

export type Grupo = { k: string; filas: Fila[]; n: Record<Paso, number>; importe: number; alcance: number; views: number; com: number;
  /** Solo de las publicaciones con dato de seguidores: seguidores, alcance a no seguidores (o alcance si falta) y cuántas tienen dato. */
  seg: number | null; noSeg: number | null; baseSeg: number; conSeg: number; medianaViews: number | null; impacto: number | null;
  /** Media ponderada por alcance de las publicaciones con dato. */
  quedan: number | null; tiempo: number | null; retencion: number | null; duracion: number | null;
  /** Fecha de la publicación más reciente del grupo (ms). */
  ultima: number };

const mediana = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };

export function agrupar(fs: Fila[], clave: (f: Fila) => string[]): Grupo[] {
  const g = new Map<string, Fila[]>();
  for (const f of fs) for (const k of clave(f)) g.set(k, [...(g.get(k) ?? []), f]);
  return [...g].map(([k, filas]) => resumen(k, filas));
}

export function resumen(k: string, filas: Fila[]): Grupo {
  const n = Object.fromEntries(PASOS.map((p) => [p, filas.reduce((s, f) => s + f.n[p], 0)])) as Record<Paso, number>;
  const conA = filas.filter((f) => f.alcance != null), alcance = conA.reduce((s, f) => s + f.alcance!, 0);
  const views = filas.reduce((s, f) => s + (f.views ?? 0), 0), vA = conA.reduce((s, f) => s + (f.views ?? 0), 0);
  return {
    k, filas, n, importe: filas.reduce((s, f) => s + f.importe, 0), alcance, views, com: conA.reduce((s, f) => s + (f.com ?? 0), 0),
    medianaViews: mediana(filas.map((f) => f.views).filter((v): v is number => v != null)), impacto: alcance ? vA / alcance : null,
    quedan: ponderada(filas, (f) => f.quedan), tiempo: ponderada(filas, (f) => f.tiempo), retencion: ponderada(filas, (f) => f.retencion), duracion: ponderada(filas, (f) => f.duracion), ultima: Math.max(0, ...filas.map((f) => Date.parse(f.m.publicado))),
    ...seguidores(filas),
  };
}

/** Media de un dato ponderada por el alcance de cada publicación (las que tienen dato y alcance). */
function ponderada(fs: Fila[], v: (f: Fila) => number | null) {
  let s = 0, w = 0;
  for (const f of fs) { const x = v(f); if (x != null && f.alcance) { s += x * f.alcance; w += f.alcance; } }
  return w ? s / w : null;
}

/** Por cada 1.000 de alcance. */
export const por1000 = (n: number, alcance: number | null) => (alcance ? (n / alcance) * 1000 : null);

/** Color relativo a la media de la cuenta: verde si iguala o supera la media, ámbar si llega a la mitad, rojo por debajo. */
export function color(v: number | null, media: number | null): "verde" | "ambar" | "rojo" | "gris" {
  if (v == null || media == null || media === 0) return v ? "verde" : "gris";
  return v >= media ? "verde" : v >= media * 0.5 ? "ambar" : "rojo";
}

/** Setting: de los contactos del periodo, cuántos llegan a cada paso y cuánto tardan desde el anterior (mediana, horas). */
export function setting(cs: Contacto[]) {
  return PASOS.map((p, i) => {
    const con = cs.filter((c) => fechaPaso(c, p) != null);
    const ant = i ? PASOS[i - 1] : null;
    const tiempos = ant ? con.map((c) => { const a = fechaPaso(c, ant), b = fechaPaso(c, p); return a != null && b != null && b >= a ? (b - a) / 3_600_000 : null; }).filter((x): x is number => x != null) : [];
    return { p, n: con.length, horas: mediana(tiempos) };
  });
}

/** Seguidores de un grupo: suma solo las publicaciones con dato. Base del % = alcance a no seguidores, o el alcance si falta ese dato. */
function seguidores(fs: Fila[]) {
  const con = fs.filter((f) => f.seg != null);
  if (!con.length) return { seg: null, noSeg: null, baseSeg: 0, conSeg: 0 };
  const noSeg = con.every((f) => f.noSeg != null) ? con.reduce((s, f) => s + f.noSeg!, 0) : null;
  return { seg: con.reduce((s, f) => s + f.seg!, 0), noSeg, baseSeg: con.reduce((s, f) => s + (f.noSeg ?? f.alcance ?? 0), 0), conSeg: con.length };
}
export const baseSeguidores = (x: Fila | Grupo) => ("filas" in x ? x.baseSeg : x.noSeg ?? x.alcance ?? 0);
