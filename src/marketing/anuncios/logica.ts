// Apartado Anuncios: a qué embudo va cada anuncio, su ángulo, sus cifras y si es ganador (criterios de Carlos, 21-dic).
import type { Embudo, Edicion } from "../embudos/logica";

export type Anuncio = {
  ad_id: string; cuenta: string; nombre: string; estado: string | null; estado_real: string | null;
  campana_id: string | null; campana: string | null; campana_estado: string | null; objetivo: string | null;
  conjunto_id: string | null; conjunto: string | null; conjunto_estado: string | null;
  presupuesto_diario: number | null; presupuesto_de: "conjunto" | "campana" | null;
  miniatura: string | null; imagen: string | null; titulo: string | null; texto: string | null; url_destino: string | null;
  video_id: string | null; permalink: string | null; creado_at: string | null;
  primer_dia: string | null; ultimo_dia: string | null; gasto_total: number;
  embudo_id: string | null; destino: string | null; angulo: string | null; nota: string | null;
};
export type Meta = { gasto: number; impresiones: number; alcance: number; clics: number; visitas_landing: number; registros_meta: number; seguidores: number; conversaciones: number; dias: number };
export type Resultado = { leads: number; agendas: number; realizadas: number; ventas: number; importe: number };
export type Cifras = Meta & Resultado;
export const CERO: Cifras = { gasto: 0, impresiones: 0, alcance: 0, clics: 0, visitas_landing: 0, registros_meta: 0, seguidores: 0, conversaciones: 0, dias: 0, leads: 0, agendas: 0, realizadas: 0, ventas: 0, importe: 0 };
export const sumar = (a: Cifras, b: Partial<Cifras>): Cifras => {
  const r = { ...a };
  for (const k of Object.keys(CERO) as (keyof Cifras)[]) r[k] = (a[k] ?? 0) + (Number(b[k]) || 0);
  return r;
};

/** Clave de una creatividad: los anuncios con el mismo nombre (aunque estén en varios conjuntos) son la misma. */
export const claveDe = (nombre: string) => nombre.trim().toLowerCase();

// ───────────── Embudo de cada anuncio ─────────────
export const INSTAGRAM = "instagram";
export type Destino = { k: string; t: string; ico: string; como: "a mano" | "landing" | "nombre" | "objetivo" | "" };

const RE_INSTAGRAM = /seguidor|lead ?magnet|instagram|perfil|\big\b|reels?|stories|bio/i;
const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const sinProtocolo = (u: string) => normal(u).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[?#].*$/, "").replace(/\/+$/, "");

/**
 * A qué embudo va un anuncio. Por orden: lo puesto a mano › la landing a la que lleva › el nombre de la campaña
 * (filtro de Meta del embudo, o su nombre: «WEBINAR» = embudo Webinar) › Instagram (campañas de seguidores,
 * lead magnets, interacción…) › sin embudo.
 */
export function destinoDe(a: Anuncio, embudos: Embudo[]): Destino {
  const emb = (e: Embudo, como: Destino["como"]): Destino => ({ k: e.id, t: e.nombre, ico: "🔻", como });
  if (a.destino === INSTAGRAM) return { k: INSTAGRAM, t: "Instagram", ico: "📸", como: "a mano" };
  if (a.embudo_id) { const e = embudos.find((x) => x.id === a.embudo_id); if (e) return emb(e, "a mano"); }
  if (a.url_destino) {
    const u = sinProtocolo(a.url_destino);
    for (const e of embudos) {
      const urls = (e.cfg?.flujo?.pasos ?? []).filter((p) => p.tipo === "landing" && p.cfg.url).map((p) => sinProtocolo(String(p.cfg.url)));
      if (urls.some((x) => x && u.startsWith(x))) return emb(e, "landing");
    }
  }
  const c = normal(`${a.campana ?? ""} ${a.conjunto ?? ""}`);
  for (const e of embudos) {
    const f = normal(e.cfg?.meta?.filtro ?? "").trim();
    if (f && c.includes(f)) return emb(e, "nombre");
  }
  for (const e of embudos) {
    const palabra = normal(e.nombre).split(/\s+/).find((w) => w.length >= 4);
    if (palabra && c.includes(palabra)) return emb(e, "nombre");
  }
  if (RE_INSTAGRAM.test(c) || a.objetivo === "OUTCOME_ENGAGEMENT" || a.objetivo === "OUTCOME_AWARENESS") return { k: INSTAGRAM, t: "Instagram", ico: "📸", como: "nombre" };
  if (a.url_destino && /instagram\.com/.test(a.url_destino)) return { k: INSTAGRAM, t: "Instagram", ico: "📸", como: "landing" };
  return { k: "", t: "Sin embudo", ico: "❔", como: "" };
}

/** Edición del embudo en la que estuvo encendido el anuncio (si es algo puntual, se asocia por fecha). */
export function edicionDe(primer: string | null, ultimo: string | null, eds: Edicion[]): Edicion | null {
  if (!primer) return null;
  const fin = ultimo ?? primer;
  let mejor: { e: Edicion; d: number } | null = null;
  for (const e of eds) {
    const ini = e.inicio ?? (e.fecha_clave ? new Date(new Date(e.fecha_clave).getTime() - 14 * 864e5).toISOString().slice(0, 10) : null);
    const hasta = e.fecha_clave ?? e.fin;
    if (!ini || !hasta) continue;
    const solape = Math.min(+new Date(fin), +new Date(hasta)) - Math.max(+new Date(primer), +new Date(ini));
    if (solape >= 0 && (!mejor || solape > mejor.d)) mejor = { e, d: solape };
  }
  return mejor?.e ?? null;
}

// ───────────── Ángulo ─────────────
const RELLENO = /^(escalado|testeo|test|test [a-z0-9]+|webinar|frio|templado|caliente|retargeting.*|enlace( \d+)?|abo|cbo|dupli.*|copia.*|v\d+|\d+)$/i;
/** Ángulo de una creatividad a partir de su nombre: «ESCALADO - TALLAS MENOPAUSIA - WEBINAR - FRIO» → «Tallas menopausia». */
export function anguloDe(a: Pick<Anuncio, "angulo" | "nombre">): string {
  if (a.angulo) return a.angulo;
  const partes = a.nombre.split(/\s+[-–|·]\s+/).map((p) => p.trim()).filter(Boolean);
  const util = partes.find((p) => !RELLENO.test(normal(p)));
  const t = (util ?? partes[0] ?? a.nombre).toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ───────────── Ratios y ganadores ─────────────
export const div = (a: number, b: number) => (b > 0 ? a / b : null);
export const ratios = (c: Cifras) => ({
  cpl: div(c.gasto, c.leads || c.registros_meta),
  cpa: div(c.gasto, c.agendas),
  cpr: div(c.gasto, c.realizadas),
  cac: div(c.gasto, c.ventas),
  roas: div(c.importe, c.gasto),
  cps: div(c.gasto, c.seguidores),
  ctr: div(c.clics, c.impresiones),
  cpm: c.impresiones ? (c.gasto / c.impresiones) * 1000 : null,
});

/** Criterios de Carlos (21-dic). Se pueden cambiar en «Criterios». */
export type Criterios = { cac: number; roas: number; costeLlamada: number; costeAgenda: number; gastoMin: number; seguidorVsMedia: number };
export const CRITERIOS: Criterios = { cac: 300, roas: 4, costeLlamada: 70, costeAgenda: 70, gastoMin: 100, seguidorVsMedia: 0.8 };

export type Veredicto = { k: "ganador" | "promete" | "malo" | "pocos"; t: string; por: string[] };
/**
 * ¿Es ganador?
 *  · Con ventas atribuibles: CAC por debajo del límite y ROAS por encima.
 *  · Sin ventas todavía: coste por llamada hecha, por agenda o por registro buenos → «Promete».
 *  · Anuncios de seguidores (no se sabe quién compra): coste por seguidor muy por debajo de la media de esos anuncios.
 */
export function veredicto(c: Cifras, tipo: "seguidores" | "atribuible", cr: Criterios, medias: { cps: number | null; cpl: number | null }): Veredicto {
  const r = ratios(c);
  if (c.gasto < cr.gastoMin) return { k: "pocos", t: "Pocos datos", por: [`Menos de ${cr.gastoMin} € invertidos`] };
  if (tipo === "seguidores") {
    if (r.cps == null || medias.cps == null) return { k: "pocos", t: "Sin seguidores medidos", por: [] };
    const ok = r.cps <= medias.cps * cr.seguidorVsMedia;
    return ok ? { k: "ganador", t: "Ganador", por: [`Coste por seguidor ${r.cps.toFixed(2)} € (media ${medias.cps.toFixed(2)} €)`] }
      : { k: r.cps <= medias.cps ? "promete" : "malo", t: r.cps <= medias.cps ? "Promete" : "Por debajo", por: [`Coste por seguidor ${r.cps.toFixed(2)} € (media ${medias.cps.toFixed(2)} €)`] };
  }
  const por: string[] = [];
  if (c.ventas > 0 && r.cac != null) {
    const okCac = r.cac <= cr.cac, okRoas = r.roas != null && r.roas >= cr.roas;
    por.push(`CAC ${Math.round(r.cac)} € ${okCac ? "≤" : ">"} ${cr.cac} €`);
    if (r.roas != null) por.push(`ROAS ${r.roas.toFixed(1)}x ${okRoas ? "≥" : "<"} ${cr.roas}x`);
    if (okCac && okRoas) return { k: "ganador", t: "Ganador", por };
    if (okCac || okRoas) return { k: "promete", t: "Promete", por };
    return { k: "malo", t: "Por debajo", por };
  }
  if (r.cpr != null) {
    por.push(`Coste por llamada hecha ${Math.round(r.cpr)} € (objetivo ${cr.costeLlamada} €)`);
    return { k: r.cpr <= cr.costeLlamada ? "promete" : "malo", t: r.cpr <= cr.costeLlamada ? "Promete" : "Por debajo", por };
  }
  if (r.cpa != null) {
    por.push(`Coste por agenda ${Math.round(r.cpa)} € (objetivo ${cr.costeAgenda} €)`);
    return { k: r.cpa <= cr.costeAgenda ? "promete" : "malo", t: r.cpa <= cr.costeAgenda ? "Promete" : "Por debajo", por };
  }
  if (r.cpl != null && medias.cpl != null) {
    por.push(`Coste por registro ${r.cpl.toFixed(2)} € (media ${medias.cpl.toFixed(2)} €)`);
    return { k: r.cpl <= medias.cpl * 0.85 ? "promete" : r.cpl <= medias.cpl ? "pocos" : "malo", t: r.cpl <= medias.cpl * 0.85 ? "Promete" : r.cpl <= medias.cpl ? "Normal" : "Por debajo", por };
  }
  return { k: "pocos", t: "Sin resultados medidos", por };
}

/** ¿Es un anuncio de seguidores (Instagram), donde no se sabe quién compra? */
export const esDeSeguidores = (a: Pick<Anuncio, "campana" | "objetivo">) => /seguidor/i.test(a.campana ?? "") || a.objetivo === "OUTCOME_AWARENESS";

export const activo = (a: Pick<Anuncio, "estado_real">) => a.estado_real === "ACTIVE";
export const ESTADO: Record<string, string> = {
  ACTIVE: "Activo", PAUSED: "Apagado", CAMPAIGN_PAUSED: "Campaña apagada", ADSET_PAUSED: "Conjunto apagado", DISAPPROVED: "Rechazado",
  WITH_ISSUES: "Con problemas", PENDING_REVIEW: "En revisión", IN_PROCESS: "Procesando", ARCHIVED: "Archivado", DELETED: "Borrado",
};

export const eur = (v: number | null | undefined, dec?: number) => (v == null || !Number.isFinite(v) ? "—" : new Intl.NumberFormat("es-ES", { maximumFractionDigits: dec ?? (Math.abs(v) < 100 ? 2 : 0) }).format(v) + " €");
export const num = (v: number | null | undefined) => (v == null ? "—" : new Intl.NumberFormat("es-ES").format(Math.round(v)));
export const pct = (v: number | null | undefined) => (v == null ? "—" : new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(v * 100) + " %");
export const xx = (v: number | null | undefined) => (v == null ? "—" : new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(v) + "x");
export const fecha = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" }) : "—");
