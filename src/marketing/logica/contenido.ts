// Lógica del calendario de contenidos: pasos del proceso, listas, fechas, métricas por visualización,
// lead magnets y plantilla semanal. Funciones puras, sin React ni base de datos.
import type { Estado, LeadMagnet, Listas, Pieza } from "../tipos";

/* ---------- pasos del proceso ---------- */
export const ESTADOS_DEF: Estado[] = [
  { n: "Idea", todo: "escribir el guion", ayuda: "Falta el guion" },
  { n: "Guión", todo: "grabar", ayuda: "Falta grabar" },
  { n: "Grabado", todo: "subir a Drive", ayuda: "Falta subir a Drive" },
  { n: "Subido a Drive", todo: "editar", ayuda: "Falta editar" },
  { n: "Editado", todo: "revisar", ayuda: "Falta revisar (y reutilizados)" },
  { n: "Revisado", todo: "programar", ayuda: "Falta programar" },
  { n: "Programado", todo: "publicar", ayuda: "Listos para salir" },
  { n: "Publicado", todo: "", ayuda: "Últimos 14 días" },
];
const CORTO: Record<string, string> = { "Subido a Drive": "Drive" };

export type Proceso = {
  lista: Estado[]; pipe: string[]; todos: string[];
  next: Record<string, string>; todo: Record<string, string>; ayuda: Record<string, string>;
  listo: number; grab: number; reut: number;
};

export function proceso(lista: Estado[] | null | undefined): Proceso {
  const L = (Array.isArray(lista) && lista.length > 1 ? lista : ESTADOS_DEF).filter((e) => e && e.n);
  const pipe = L.map((e) => e.n), next: Record<string, string> = {}, todo: Record<string, string> = {}, ayuda: Record<string, string> = {};
  L.forEach((e, i) => {
    if (i < L.length - 1) { next[e.n] = pipe[i + 1]; todo[e.n] = e.todo || "pasar a " + pipe[i + 1].toLowerCase(); }
    ayuda[e.n] = e.ayuda || "";
  });
  const ix = (n: string, d: number) => { const i = pipe.indexOf(n); return i >= 0 ? i : d; };
  const listo = ix("Programado", pipe.length - 2), grab = ix("Grabado", Math.min(2, listo)), reut = Math.max(0, listo - 1);
  next["Reutilizar"] = pipe[listo];
  todo["Reutilizar"] = todo[pipe[listo - 1]] || "programar";
  return { lista: L, pipe, todos: [...pipe, "Reutilizar", "Descartado"], next, todo, ayuda, listo, grab, reut };
}
export const estadoDe = (P: Proceso, p: Pick<Pieza, "estado">) => p.estado || P.pipe[0];
export const pasoDe = (P: Proceso, e: string) => (e === "Reutilizar" ? P.reut : Math.max(0, P.pipe.indexOf(e || P.pipe[0])));
export const estadoCorto = (e: string) => CORTO[e] || e.split(/\s+/)[0];
export const estadoMedio = (e: string) => CORTO[e] || e;

/* ---------- listas editables ---------- */
export const FORMATOS = ["Reel", "Carrusel", "Historias", "Infografía", "Directo"];
export const PERSONAS = ["Carlos", "Marina", "Clienta", "Patri", "Mariví"];
export const LUGARES = ["Casa", "Cocina", "Gimnasio", "Calle/Exterior"];
const IDEAS_DEF = ["Relación con la comida", "Comer más", "Fuerza", "Mentalidad", "Casos de éxito"];
const ESTILOS_DEF = ["POV", "A cámara", "Pantalla verde", "Pantalla dividida", "Vlog", "Comparación platos", "Lista", "Voz en off", "Tutorial"];

export type ListasOk = { ideas: string[]; estilos: string[]; ctas: string[] };
export function listas(l: Listas | null | undefined): ListasOk {
  const ok = (a: unknown) => (Array.isArray(a) && a.length ? a.map((x) => String(x).trim()).filter(Boolean) : null);
  return { ideas: ok(l?.ideas) || [...IDEAS_DEF], estilos: ok(l?.estilos) || [...ESTILOS_DEF], ctas: (ok(l?.ctas) || []).map((x) => x.toUpperCase()) };
}
/** CTA de la lista; si la lista está vacía, los que usan las piezas, del más usado al menos. */
export function ctasDe(L: ListasOk, piezas: Iterable<Pieza>) {
  if (L.ctas.length) return L.ctas;
  const c = new Map<string, number>();
  for (const p of piezas) { const k = String(p.cta || "").trim().toUpperCase(); if (k) c.set(k, (c.get(k) || 0) + 1); }
  return [...c.keys()].sort((a, b) => c.get(b)! - c.get(a)! || a.localeCompare(b));
}

const IDEA_ALIAS: Record<string, string> = {
  "puedes comer mas de lo que crees": "Comer más", "no necesitas dieta, necesitas mejor relacion con la comida": "Relación con la comida",
  "sin fuerza no hay cambio, y menos en menopausia": "Fuerza", "en menopausia tienes que hacer fuerza": "Fuerza",
  "tu momento es ahora: priorizate": "Mentalidad", "es posible: casos reales": "Casos de éxito", testimonios: "Casos de éxito", "cambio fisico": "Casos de éxito",
};
export function ideaDe(t: string | null): string | null {
  if (typeof t !== "string") return t;
  const k = t.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return IDEA_ALIAS[k] || t.trim();
}
export const titulo = (p: Pick<Pieza, "titulo">) => p.titulo || "Sin título";
export const colorIdea = (ideas: string[], t: string | null) => { const i = t ? ideas.indexOf(t) : -1; return i < 0 ? "var(--gr)" : `var(--i${i % 10})`; };

/* ---------- fechas (AAAA-MM-DD, hora local) ---------- */
const dos = (x: number) => String(x).padStart(2, "0");
export const ymd = (d: Date) => d.getFullYear() + "-" + dos(d.getMonth() + 1) + "-" + dos(d.getDate());
export const pd = (s: string) => { const [a, b, c] = String(s).split("-").map(Number); return new Date(a, (b || 1) - 1, c || 1); };
export const hoy = () => ymd(new Date());
export const sumaDias = (s: string, n: number) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const difDias = (a: string, b: string) => Math.round((+pd(a) - +pd(b)) / 864e5);
export const lunes = (s: string) => { const d = pd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
export const diaSemana = (s: string) => (pd(s).getDay() + 6) % 7; // 0 = lunes
const WD = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
export const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const fCorta = (s: string | null) => { if (!s) return ""; const d = pd(s); return `${WD[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`; };
export const fMedia = (s: string | null) => (s ? pd(s).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" }) : "");
export const relativo = (s: string) => {
  const n = difDias(s, hoy());
  return n === 0 ? "hoy" : n === 1 ? "mañana" : n === -1 ? "ayer" : n < 0 ? `hace ${-n} días` : `en ${n} días`;
};

/* ---------- formato ---------- */
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
export const fmt = (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toLocaleString("es-ES"));
export const pct = (v: number | null | undefined) => (v == null ? "—" : (v * 100).toLocaleString("es-ES", { maximumFractionDigits: v < 0.1 ? 2 : 0 }) + " %");
export const dec = (v: number, d = 1) => v.toLocaleString("es-ES", { maximumFractionDigits: d });
export const https = (u: unknown) => (typeof u === "string" && /^https:\/\//i.test(u.trim()) ? u.trim() : "");
export const unaCada = (n: number, d: number) => (!d ? "—" : n ? "1 cada " + fmt(d / n) : "Ninguna");
const eur = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: v < 10 ? 1 : 0 }) + " €";
export const coste = (cpm: number, n: number, d: number) => (cpm && n && d ? eur((d / n) * cpm / 1000) : "");

/* ---------- métricas por visualización ---------- */
export const NUM = ["visitas", "visualizaciones", "inicios", "retenidas", "respuestas_cta", "seguidores", "conversaciones", "llamadas", "ventas"] as const;
export type CampoNum = (typeof NUM)[number];
export const ETIQUETA: Record<CampoNum, string> = {
  visitas: "Visitas", visualizaciones: "Visualizaciones", inicios: "Inician la reproducción", retenidas: "Ven más del X % del vídeo",
  respuestas_cta: "Respuestas CTA", seguidores: "Nuevos seguidores", conversaciones: "Conversaciones generadas", llamadas: "Llamadas agendadas", ventas: "Ventas",
};
const EMBUDO: CampoNum[] = ["respuestas_cta", "conversaciones", "llamadas", "ventas"];

export type Agregado = {
  n: number; suma: Record<CampoNum, number>; hay: Record<CampoNum, boolean>;
  fv: number; fvV: number; fvL: number; fvR: number;
  impacto: number | null; v10k: number | null; l10k: number | null; r10k: number | null; conv: number | null;
};
type ConNumeros = Partial<Record<CampoNum, number | null>>;

/** Suma las métricas. fv = visualizaciones de las piezas con algún dato del embudo (las demás no cuentan en el denominador). */
export function agregar(list: ConNumeros[]): Agregado {
  const suma = {} as Record<CampoNum, number>, hay = {} as Record<CampoNum, boolean>;
  for (const k of NUM) { suma[k] = 0; hay[k] = false; }
  let ri = 0, rk = 0, fv = 0, fvV = 0, fvL = 0, fvR = 0;
  for (const p of list) {
    for (const k of NUM) { const v = num(p[k]); if (v != null) { suma[k] += v; hay[k] = true; } }
    const vz = num(p.visualizaciones), ini = num(p.inicios), ret = num(p.retenidas);
    if (ini && ret != null) { ri += ini; rk += ret; }
    if (vz && EMBUDO.some((k) => num(p[k]) != null)) { fv += vz; fvV += num(p.ventas) || 0; fvL += num(p.llamadas) || 0; fvR += num(p.respuestas_cta) || 0; }
  }
  return {
    n: list.length, suma, hay, fv, fvV, fvL, fvR, impacto: ri ? rk / ri : null,
    v10k: fv ? (fvV / fv) * 1e4 : null, l10k: fv ? (fvL / fv) * 1e4 : null, r10k: fv ? (fvR / fv) * 1e4 : null, conv: fv ? fvR / fv : null,
  };
}
/** Escalera: ventas/visualiz. → llamadas/visualiz. → respuestas/visualiz. → impacto → visualizaciones. */
export const escalera = (a: Agregado, b: Agregado) =>
  (b.v10k ?? -1) - (a.v10k ?? -1) || (b.l10k ?? -1) - (a.l10k ?? -1) || (b.r10k ?? -1) - (a.r10k ?? -1) ||
  (b.impacto ?? -1) - (a.impacto ?? -1) || b.suma.visualizaciones - a.suma.visualizaciones;

export type Color = "verde" | "ambar" | "rojo" | "gris";
export type Veredicto = { c: Color; t: string; icono?: string };

export function veredicto(s: Agregado, base: Agregado): Veredicto {
  if (!s.fv) return { c: "gris", t: s.hay.visualizaciones ? "Faltan datos del CTA" : "Sin datos" };
  if (s.fvV > 0) return { c: "verde", t: "Impulsar: vende" };
  if (s.fvL > 0) return (s.l10k ?? 0) >= (base.l10k || 0) ? { c: "verde", t: "Impulsar: agenda" } : { c: "ambar", t: "Probar: agenda poco" };
  if (s.fvR > 0 && (s.r10k ?? 0) >= (base.r10k || 0)) return { c: "ambar", t: "Probar: comentan" };
  return { c: "rojo", t: "No impulsar" };
}
export function veredictoIdea(s: Agregado, base: Agregado): Veredicto {
  if (!s.fv) return { c: "gris", t: "Faltan datos", icono: "○" };
  if (s.fvV > 0 && (s.v10k ?? 0) >= (base.v10k || 0)) return { c: "verde", t: "Vende: haz más", icono: "▲" };
  const rl = base.l10k ? (s.l10k ?? 0) / base.l10k : null;
  if (rl != null && rl >= 1.15) return { c: "verde", t: "Agenda: haz más", icono: "▲" };
  if (rl != null && rl >= 0.75) return { c: "ambar", t: "Mantén", icono: "■" };
  if (base.r10k && (s.r10k ?? 0) / base.r10k >= 1.15) return { c: "ambar", t: "Comentan, no agendan", icono: "■" };
  return { c: "rojo", t: "Haz menos", icono: "▼" };
}
/** Qué peldaño de la escalera explica el resultado. */
export function peldano(s: Agregado) {
  if (!s.fv) return "sin datos del embudo";
  if (s.fvV) return `${fmt(s.fvV)} ${s.fvV === 1 ? "venta" : "ventas"}: 1 cada ${fmt(s.fv / s.fvV)} visualizaciones`;
  if (s.fvL) return `${fmt(s.fvL)} ${s.fvL === 1 ? "llamada" : "llamadas"}: 1 cada ${fmt(s.fv / s.fvL)} visualizaciones`;
  if (s.fvR) return `${fmt(s.fvR)} respuestas al CTA: 1 cada ${fmt(s.fv / s.fvR)} visualizaciones`;
  return `ninguna respuesta en ${fmt(s.fv)} visualizaciones`;
}
/** Color frente a la media: verde ≥ 120 %, ámbar ≥ 80 %, rojo por debajo. */
export const luz = (v: number | null, media: number | null): Color | "" => (v == null || !media ? "" : v / media >= 1.2 ? "verde" : v / media >= 0.8 ? "ambar" : "rojo");

export const publicadas = (list: Pieza[]) => { const h = hoy(); return list.filter((p) => p.fecha && p.fecha <= h && p.estado !== "Descartado"); };
export const ultimosDias = (list: Pieza[], d: number) => { const desde = d ? sumaDias(hoy(), -d) : ""; return publicadas(list).filter((p) => !desde || p.fecha! >= desde); };
export const proximas = (list: Pieza[], d: number) => {
  const h = hoy(), hasta = sumaDias(h, d);
  return list.filter((p) => p.fecha && p.fecha >= h && p.fecha <= hasta && p.estado !== "Descartado" && p.estado !== "Publicado");
};
export function diaLibre(list: Pieza[]) {
  const h = hoy();
  for (let i = 1; i < 90; i++) { const k = sumaDias(h, i); if (!list.some((p) => p.fecha === k && p.estado !== "Descartado")) return k; }
  return sumaDias(h, 1);
}
export const porIdea = (list: Pieza[], ideas: string[], base: Agregado) =>
  ideas.map((k) => { const ps = list.filter((p) => p.tema === k), s = agregar(ps); return { k, ps, s, v: veredictoIdea(s, base) }; });

/* ---------- lead magnets ---------- */
export const LM_ESTADOS = ["Listo", "Por preparar", "No hace falta"] as const;
export const claveCta = (c: unknown) => String(c || "").trim().toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
export const idLM = (k: string) => k.replace(/[^A-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "SIN";
export function lmDe(lms: Map<string, LeadMagnet>, cta: unknown): LeadMagnet | null {
  const k = claveCta(cta);
  return k ? lms.get(idLM(k)) || { id: idLM(k), cta: k, estado: "", nombre: "", link: "" } : null;
}

/* ---------- filtros de Planificar ---------- */
export const FILTROS = [["estado", "Estado"], ["formato", "Formato"], ["estilo", "Estilo"], ["tema", "Idea"], ["cta", "CTA"], ["quien", "Quién"], ["lugar", "Lugar"]] as const;
export type Filtro = (typeof FILTROS)[number][0];
export const valoresFiltro = (P: Proceso, p: Pieza, k: Filtro): string[] =>
  k === "quien" ? p.quien : k === "cta" ? [claveCta(p.cta)] : k === "estado" ? [estadoDe(P, p)] : [String(p[k] || "").trim()];
export const pasaFiltros = (P: Proceso, p: Pieza, f: Partial<Record<Filtro, string>>) =>
  FILTROS.every(([k]) => !f[k] || valoresFiltro(P, p, k).includes(f[k]!));

/* ---------- plantilla semanal (texto libre) ---------- */
// {filas:['Publicación 1',...], celdas:{'fila-dia':'texto'}}; día 0 = lunes.
export type Plan = { filas: string[]; celdas: Record<string, string> };
export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function normalizarPlan(x: unknown): Plan {
  const o = x as { filas?: unknown[]; celdas?: Record<string, unknown> } | null;
  if (o && !Array.isArray(o) && Array.isArray(o.filas))
    return {
      filas: o.filas.map(String).slice(0, 30),
      celdas: Object.fromEntries(Object.entries(o.celdas || {}).filter(([k, v]) => /^\d+-[0-6]$/.test(k) && typeof v === "string")) as Record<string, string>,
    };
  // formato antiguo: lista de huecos {d, formato, tema, cta}
  const out: Plan = { filas: [], celdas: {} }, n = [0, 0, 0, 0, 0, 0, 0];
  for (const h of Array.isArray(x) ? (x as { d: number; formato?: string; tema?: string; cta?: string }[]) : []) {
    if (!(h && h.d >= 0 && h.d < 7)) continue;
    const f = n[h.d]++;
    while (out.filas.length <= f) out.filas.push("Publicación " + (out.filas.length + 1));
    out.celdas[f + "-" + h.d] = [h.formato, h.tema, h.cta ? String(h.cta).toUpperCase() : ""].filter(Boolean).join(" · ");
  }
  return out;
}
export const planVacio = (p: Plan) => !p.filas.length || !Object.values(p.celdas).some((v) => v.trim());

const FMT_RX: [RegExp, string][] = [[/\breels?\b|v[ií]deo/i, "Reel"], [/carrusel/i, "Carrusel"], [/historia|stor(y|ies)/i, "Historias"], [/infograf/i, "Infografía"], [/directo|live/i, "Directo"]];
export type Hueco = { f: number; d: number; txt: string; formato: string; cta: string; tema: string };

/** Lee formato, CTA e idea del texto libre de un hueco. */
export function leerHueco(t: string, ctasConocidos: string[], ideas: string[]) {
  const formato = (FMT_RX.find(([r]) => r.test(t)) || [])[1] || "", k = " " + claveCta(t).replace(/[^A-Z0-9Ñ ]/g, " ") + " ";
  const cta = [...ctasConocidos].sort((x, y) => y.length - x.length).find((c) => k.includes(" " + c + " ")) || (t.match(/\b[A-ZÁÉÍÓÚÑ]{3,}\b/) || [])[0] || "";
  const tema = ideas.find((i) => t.toLowerCase().includes(i.toLowerCase())) || "";
  return { formato, cta, tema };
}
const huecosDia = (plan: Plan, d: number) => plan.filas.map((_, f) => ({ f, d, txt: (plan.celdas[f + "-" + d] || "").trim() })).filter((x) => x.txt);

/** Reparte las piezas del día entre los huecos de la plantilla y devuelve los huecos sin cubrir. */
export function huecosLibres(plan: Plan, dia: string, ps: Pieza[], ctas: string[], ideas: string[]): Hueco[] {
  const slots = huecosDia(plan, diaSemana(dia)).map((x) => ({ ...x, ...leerHueco(x.txt, ctas, ideas) }));
  if (!slots.length) return [];
  const libres = [...ps], faltan: Hueco[] = [];
  const nota = (p: Pieza, x: Hueco) => (x.formato && p.formato !== x.formato ? -9 : 0) + (x.cta && claveCta(p.cta) === claveCta(x.cta) ? 2 : 0) + (x.tema && p.tema === x.tema ? 1 : 0);
  for (const x of slots) {
    let bi = -1, bs = -1;
    libres.forEach((p, j) => { const sc = nota(p, x); if (sc > bs) { bs = sc; bi = j; } });
    if (bi >= 0 && bs >= 0) libres.splice(bi, 1); else faltan.push(x);
  }
  return faltan;
}
export function coberturaPlan(plan: Plan, dias: string[], activas: Pieza[], ctas: string[], ideas: string[]) {
  let tot = 0, fal = 0;
  const h = hoy();
  for (const k of dias) {
    if (k < h) continue;
    tot += huecosDia(plan, diaSemana(k)).length;
    fal += huecosLibres(plan, k, activas.filter((p) => p.fecha === k), ctas, ideas).length;
  }
  return { tot, fal };
}
/** Plantilla sugerida a partir de lo publicado en las últimas 8 semanas. */
export function sugerirPlan(list: Pieza[], ideas: string[]): Plan {
  const h = hoy(), desde = sumaDias(h, -56), ps = list.filter((p) => p.fecha && p.fecha >= desde && p.fecha < h && p.estado !== "Descartado");
  const out: Plan = { filas: [], celdas: {} };
  for (let d = 0; d < 7; d++) {
    const dia = ps.filter((p) => diaSemana(p.fecha!) === d), n = Math.min(3, Math.round(dia.length / 8));
    if (!n) continue;
    const top = (f: (p: Pieza) => string) => {
      const c: Record<string, number> = {};
      for (const p of dia) { const v = f(p); if (v) c[v] = (c[v] || 0) + 1; }
      return Object.entries(c).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    };
    const fm = top((p) => p.formato || ""), ct = top((p) => claveCta(p.cta)), tm = top((p) => (p.tema && ideas.includes(p.tema) ? p.tema : ""));
    for (let i = 0; i < n; i++) {
      while (out.filas.length <= i) out.filas.push("Publicación " + (out.filas.length + 1));
      out.celdas[i + "-" + d] = [fm[i] || fm[0] || "Reel", tm[i] || "", ct[i] || ""].filter(Boolean).join(" · ");
    }
  }
  return out;
}
