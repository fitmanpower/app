// Lógica de la vista Contenidos: métricas por publicación y por grupo (idea, formato, estilo, CTA) con atribución
// de agendas y ventas al ÚLTIMO reel por el que escribió la persona antes de agendar (criterio de Carlos, dic 2026).
import type { DatosContenidos, LeadC, MediaC, Toque } from "../datos/contenidos";
import type { Pieza } from "../tipos";

const H = 3_600_000;
export const PASOS = ["conv", "resp", "prop", "enlace", "agenda", "venta"] as const;
export type Paso = (typeof PASOS)[number];
export const NOMBRE_PASO: Record<Paso, string> = {
  conv: "Escriben", resp: "Responden", prop: "Propuesta de llamada", enlace: "Enlace enviado", agenda: "Agendan", venta: "Compran",
};

export type Fila = {
  m: MediaC; p: Pieza | null; n: Record<Paso, number>; importe: number;
  alcance: number | null; views: number | null; impacto: number | null; com: number | null;
  /** Personas que iniciaron conversación por esta publicación: comentando la palabra o escribiéndola por DM. */
  porComentario: number; porDm: number;
  leads: { l: LeadC; pasos: Paso[]; toques: number }[];
};

/** Fecha de cada paso de un lead (la agenda real si la hay; si no, el aviso de reserva del chat). */
export function fechaPaso(l: LeadC, p: Paso): number | null {
  const v = p === "conv" ? l.primer_at : p === "resp" ? l.respuesta_at : p === "prop" ? l.propuesta_at : p === "enlace" ? l.enlace_at
    : p === "agenda" ? l.agenda_at ?? l.agenda_aviso_at : l.venta_at;
  return v ? Date.parse(v) : null;
}

/** Atribuye cada paso de cada lead a una publicación. «Escriben» cuenta en TODAS las publicaciones por las que escribió;
 *  el resto de pasos van a la última publicación por la que escribió antes de ese paso, y la venta va donde fue la agenda. */
export function atribuir(D: DatosContenidos) {
  const porConv = new Map<string, Toque[]>();
  for (const t of D.toques) porConv.set(t.conv_id, [...(porConv.get(t.conv_id) ?? []), t]);
  const res = new Map<string, Map<string, Paso[]>>(); // media → conv → pasos
  const poner = (media: string, conv: string, p: Paso) => {
    if (!res.has(media)) res.set(media, new Map());
    const m = res.get(media)!; m.set(conv, [...(m.get(conv) ?? []), p]);
  };
  const leads = new Map(D.leads.map((l) => [l.conv_id, l]));
  for (const [conv, ts] of porConv) {
    const l = leads.get(conv);
    if (!l) continue;
    const orden = [...ts].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    for (const t of new Set(orden.map((x) => x.ig_media_id))) poner(t, conv, "conv");
    const ultimoAntes = (f: number) => [...orden].reverse().find((t) => Date.parse(t.at) <= f + H) ?? orden[0];
    let mediaAgenda: string | null = null;
    for (const p of ["resp", "prop", "enlace", "agenda", "venta"] as Paso[]) {
      const f = fechaPaso(l, p);
      if (f == null) continue;
      const media: string = p === "venta" && mediaAgenda ? mediaAgenda : ultimoAntes(f).ig_media_id;
      if (p === "agenda") mediaAgenda = media;
      poner(media, conv, p);
    }
  }
  return { res, porConv, leads };
}

export function filas(D: DatosContenidos, piezas: Map<string, Pieza>, desde: number, hasta = Infinity): Fila[] {
  const { res, porConv, leads } = atribuir(D);
  const via = new Map<string, { c: Set<string>; d: Set<string> }>();
  for (const t of D.toques) {
    if (!leads.has(t.conv_id)) continue; // clientas y equipo excluidos
    if (!via.has(t.ig_media_id)) via.set(t.ig_media_id, { c: new Set(), d: new Set() });
    via.get(t.ig_media_id)![t.via === "comentario" ? "c" : "d"].add(t.conv_id);
  }
  return D.media.filter((m) => { const t = Date.parse(m.publicado); return t >= desde && t < hasta; }).map((m) => {
    const n = Object.fromEntries(PASOS.map((p) => [p, 0])) as Record<Paso, number>;
    let importe = 0;
    const ls: Fila["leads"] = [];
    for (const [conv, pasos] of res.get(m.ig_media_id) ?? []) {
      for (const p of pasos) n[p]++;
      const l = leads.get(conv)!;
      if (pasos.includes("venta")) importe += Number(l.importe) || 0;
      ls.push({ l, pasos, toques: new Set((porConv.get(conv) ?? []).map((t) => t.ig_media_id)).size });
    }
    const alcance = m.alcance, views = m.visualizaciones;
    return { m, p: m.pieza_id ? piezas.get(m.pieza_id) ?? null : null, n, importe, alcance, views, impacto: alcance && views != null ? views / alcance : null, com: m.comentarios, leads: ls,
      porComentario: via.get(m.ig_media_id)?.c.size ?? 0, porDm: [...(via.get(m.ig_media_id)?.d ?? [])].filter((c) => !via.get(m.ig_media_id)!.c.has(c)).length };
  });
}

export type Grupo = { k: string; filas: Fila[]; n: Record<Paso, number>; importe: number; alcance: number; views: number; com: number; porComentario: number; porDm: number; medianaViews: number | null; impacto: number | null };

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
    porComentario: filas.reduce((s, f) => s + f.porComentario, 0), porDm: filas.reduce((s, f) => s + f.porDm, 0),
    medianaViews: mediana(filas.map((f) => f.views).filter((v): v is number => v != null)), impacto: alcance ? vA / alcance : null,
  };
}

/** Por cada 1.000 de alcance. */
export const por1000 = (n: number, alcance: number | null) => (alcance ? (n / alcance) * 1000 : null);

/** Color relativo a la media de la cuenta: verde si iguala o supera la media, ámbar si llega a la mitad, rojo por debajo. */
export function color(v: number | null, media: number | null): "verde" | "ambar" | "rojo" | "gris" {
  if (v == null || media == null || media === 0) return v ? "verde" : "gris";
  return v >= media ? "verde" : v >= media * 0.5 ? "ambar" : "rojo";
}

/** Orden para «qué vende»: ventas → agendas → conversaciones por alcance. */
export const ordenVenta = (a: Grupo | Fila, b: Grupo | Fila) => {
  const al = (x: Grupo | Fila) => x.alcance ?? 0;
  return (por1000(b.n.venta, al(b)) ?? -1) - (por1000(a.n.venta, al(a)) ?? -1)
    || (por1000(b.n.agenda, al(b)) ?? -1) - (por1000(a.n.agenda, al(a)) ?? -1)
    || (por1000(b.n.conv, al(b)) ?? -1) - (por1000(a.n.conv, al(a)) ?? -1);
};

/** Métricas del setting: cuántos pasan de cada paso al siguiente y cuánto tardan (mediana, en horas). */
export function setting(leads: LeadC[], desde: number, hasta = Infinity) {
  const ls = leads.filter((l) => { const t = Date.parse(l.primer_at); return t >= desde && t < hasta; });
  return PASOS.map((p, i) => {
    const con = ls.filter((l) => fechaPaso(l, p) != null);
    const ant = i ? PASOS[i - 1] : null;
    const tiempos = ant ? con.map((l) => { const a = fechaPaso(l, ant), b = fechaPaso(l, p); return a != null && b != null && b >= a ? (b - a) / H : null; }).filter((x): x is number => x != null) : [];
    return { p, n: con.length, horas: mediana(tiempos) };
  });
}
