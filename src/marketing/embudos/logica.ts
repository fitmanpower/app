// Embudos configurables: métricas definidas por el usuario (datos y fórmulas) y su cálculo por edición.
import type { Flujo } from "./flujo";
// Una métrica vale, por orden: lo metido a mano > lo traído por una conexión > su fórmula.

export type Formato = "num" | "eur" | "pct" | "x" | "tiempo";
export type Origen = "manual" | "auto" | "formula";
/** Lo que se enseña debajo del número: «45 % de leads» (pct), «−20 % vs clase anterior» (caida) o el valor de otra métrica, p. ej. «32 % medio visto» (valor). */
export type Rel = { k: string; t: string; modo?: "pct" | "caida" | "valor" };
export type Metrica = {
  k: string; n: string; g: string; origen: Origen;
  fuente?: string; f?: string; fmt: Formato; rel?: Rel[];
  obj?: number | null; mejor?: "alto" | "bajo" | ""; ayuda?: string;
  /** "pct": el color y el objetivo van por el % respecto a rel[0] (p. ej. entradas ÷ clics), no por el número. */
  color?: "valor" | "pct";
  /** Solo se ve al meter datos (sirve para calcular otras, p. ej. duración del directo). */
  oculta?: boolean;
  /** Métrica de una clase en directo: la edición guarda el vídeo de YouTube de esa clase (cfg.videos[clase]). */
  clase?: string;
  /** Herramienta que aún no se puede conectar de la que saldrá el dato (p. ej. «Stripe · cobros»). Mientras, a mano. */
  pide?: string;
  /** Paso del mapa del que sale esta métrica (las métricas se crean solas al montar el embudo). */
  paso?: string;
};
/** Vista guardada de la tabla: qué filas se esconden. */
export type Vista = { id: string; nombre: string; ocultas: string[] };

/** Bloques del embudo (constructor sencillo). clases = número de clases en directo. */
export type Bloques = { meta?: boolean; landing?: boolean; whatsapp?: boolean; clases?: number; llamada?: boolean; dinero?: boolean };
export type Embudo = {
  id: string; empresa_id: string; nombre: string; descripcion: string;
  edicion_nombre: string; fecha_clave_nombre: string; metricas: Metrica[];
  cfg: { meta?: { cuenta?: string; filtro?: string }; ghl?: { form?: string }; bloques?: Bloques; extra?: Metrica[]; quitadas?: string[]; avanzado?: boolean; vistas?: Vista[]; flujo?: Flujo }; orden: number; archivado: boolean;
};
export type Edicion = {
  id: string; embudo_id: string; empresa_id: string; nombre: string;
  inicio: string | null; fin: string | null; fecha_clave: string | null;
  /** Hora de inicio y fin de la captación (hora de Madrid, «08:00»). Vacía = el día entero. */
  inicio_hora?: string | null; fin_hora?: string | null;
  valores: Record<string, number>; valores_auto: Record<string, number>;
  auto_at: string | null; auto_error: string | null;
  cfg: { meta?: { cuenta?: string; filtro?: string }; videos?: Record<string, string>; notas?: Record<string, string>; sendflow?: string;
    /** Fecha y hora (Madrid, «2026-12-08T19:00») de la clase 1 y de la clase de venta: cortes de las salidas del grupo. */
    clases?: { c1?: string; venta?: string } }; notas: string; doc?: string | null;
};

/** Fuentes automáticas. listo = la app ya las lee; si no, se ven como «pendiente» y mientras tanto se pueden meter a mano. */
export const FUENTES: { k: string; t: string; herramienta: string; fmt: Formato; listo: boolean }[] = [
  { k: "meta.gasto", t: "Meta Ads · Gasto", herramienta: "meta", fmt: "eur", listo: true },
  { k: "meta.impresiones", t: "Meta Ads · Impresiones", herramienta: "meta", fmt: "num", listo: true },
  { k: "meta.clics", t: "Meta Ads · Clics en el enlace", herramienta: "meta", fmt: "num", listo: true },
  { k: "meta.ctr", t: "Meta Ads · CTR (enlace)", herramienta: "meta", fmt: "pct", listo: true },
  { k: "meta.visitas_landing", t: "Meta Ads · Visitas a la landing", herramienta: "meta", fmt: "num", listo: true },
  { k: "meta.registros", t: "Meta Ads · Registros (píxel)", herramienta: "meta", fmt: "num", listo: true },
  { k: "pagina.visitas", t: "Contador de la página · Visitas", herramienta: "contador", fmt: "num", listo: true },
  { k: "pagina.registros", t: "Contador de la página · Registros (página de gracias)", herramienta: "contador", fmt: "num", listo: true },
  { k: "ghl.leads", t: "GoHighLevel · Registros (envíos del formulario)", herramienta: "ghl", fmt: "num", listo: true },
  { k: "sendflow.clics", t: "Sendflow · Clics al grupo", herramienta: "sendflow", fmt: "num", listo: true },
  { k: "sendflow.entradas", t: "Sendflow · Entradas al grupo", herramienta: "sendflow", fmt: "num", listo: true },
  { k: "sendflow.salidas", t: "Sendflow · Salidas del grupo", herramienta: "sendflow", fmt: "num", listo: true },
  { k: "sendflow.salidas_c1", t: "Sendflow · Salidas hasta la víspera de la clase 1", herramienta: "sendflow", fmt: "num", listo: true },
  { k: "sendflow.entradas_c1", t: "Sendflow · Entradas hasta la víspera de la clase 1", herramienta: "sendflow", fmt: "num", listo: true },
  { k: "sendflow.salidas_venta", t: "Sendflow · Salidas hasta la víspera de la clase de venta", herramienta: "sendflow", fmt: "num", listo: true },
  { k: "sendflow.entradas_venta", t: "Sendflow · Entradas hasta la víspera de la clase de venta", herramienta: "sendflow", fmt: "num", listo: true },
  { k: "youtube.pico", t: "YouTube · Pico de espectadores", herramienta: "youtube", fmt: "num", listo: true },
  { k: "youtube.duracion_media", t: "YouTube · Duración media vista", herramienta: "youtube", fmt: "tiempo", listo: true },
  { k: "youtube.duracion", t: "YouTube · Duración del directo", herramienta: "youtube", fmt: "tiempo", listo: true },
  { k: "repesca.total", t: "Repescas de los closers · Repescables", herramienta: "repesca", fmt: "num", listo: true },
  { k: "repesca.escritos", t: "Repescas de los closers · Les ha escrito el closer", herramienta: "repesca", fmt: "num", listo: true },
  { k: "repesca.responden", t: "Repescas de los closers · Responden", herramienta: "repesca", fmt: "num", listo: true },
  { k: "repesca.se_unen", t: "Repescas de los closers · Se unen al lanzamiento", herramienta: "repesca", fmt: "num", listo: true },
  { k: "repesca.compran", t: "Repescas de los closers · Compran", herramienta: "repesca", fmt: "num", listo: true },
  { k: "ia.en_venta", t: "IA · Personas al salir la diapositiva de agendar", herramienta: "gemini", fmt: "num", listo: false },
  { k: "calendario.directo", t: "Calendario de la app · Agendas en directo", herramienta: "calendario", fmt: "num", listo: false },
  { k: "calendario.post", t: "Calendario de la app · Agendas post directo", herramienta: "calendario", fmt: "num", listo: false },
];

export const FORMATOS: { k: Formato; t: string }[] = [
  { k: "num", t: "Número" }, { k: "eur", t: "Euros" }, { k: "pct", t: "Porcentaje" }, { k: "x", t: "Multiplicador (x)" }, { k: "tiempo", t: "Minutos" },
];

// ───────────── Fórmulas: + − × ÷, paréntesis, números y claves de métricas ─────────────
type Tok = { t: "n"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

function tokens(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.,]/.test(c)) {
      let j = i; while (j < s.length && /[0-9.,]/.test(s[j])) j++;
      const v = Number(s.slice(i, j).replace(",", "."));
      if (!Number.isFinite(v)) throw new Error(`Número no válido: ${s.slice(i, j)}`);
      out.push({ t: "n", v }); i = j; continue;
    }
    if (/[a-z_]/i.test(c)) {
      let j = i; while (j < s.length && /[a-z0-9_]/i.test(s[j])) j++;
      out.push({ t: "id", v: s.slice(i, j) }); i = j; continue;
    }
    if ("+-*/()×÷".includes(c)) { out.push({ t: "op", v: c === "×" ? "*" : c === "÷" ? "/" : c }); i++; continue; }
    throw new Error(`Símbolo no permitido: «${c}»`);
  }
  return out;
}

type Nodo = { n: number } | { id: string } | { op: string; a: Nodo; b: Nodo } | { neg: Nodo };

/** Convierte una fórmula en árbol. Lanza un Error con un mensaje legible si está mal escrita. */
export function parsear(s: string): Nodo {
  const ts = tokens(s);
  let p = 0;
  const ver = () => ts[p];
  const expr = (): Nodo => {
    let a = term();
    while (ver()?.t === "op" && (ver()!.v === "+" || ver()!.v === "-")) { const op = ts[p++].v as string; a = { op, a, b: term() }; }
    return a;
  };
  const term = (): Nodo => {
    let a = fac();
    while (ver()?.t === "op" && (ver()!.v === "*" || ver()!.v === "/")) { const op = ts[p++].v as string; a = { op, a, b: fac() }; }
    return a;
  };
  const fac = (): Nodo => {
    const t = ts[p++];
    if (!t) throw new Error("La fórmula está incompleta");
    if (t.t === "n") return { n: t.v };
    if (t.t === "id") return { id: t.v };
    if (t.v === "-") return { neg: fac() };
    if (t.v === "(") { const e = expr(); if (ts[p++]?.v !== ")") throw new Error("Falta cerrar un paréntesis"); return e; }
    throw new Error(`Sobra «${t.v}»`);
  };
  if (!ts.length) throw new Error("Fórmula vacía");
  const e = expr();
  if (p < ts.length) throw new Error(`Sobra «${(ts[p] as { v: unknown }).v}»`);
  return e;
}

export function claves(n: Nodo, out = new Set<string>()): Set<string> {
  if ("id" in n) out.add(n.id);
  else if ("op" in n) { claves(n.a, out); claves(n.b, out); }
  else if ("neg" in n) claves(n.neg, out);
  return out;
}

function evaluar(n: Nodo, val: (k: string) => number | null): number | null {
  if ("n" in n) return n.n;
  if ("id" in n) return val(n.id);
  if ("neg" in n) { const v = evaluar(n.neg, val); return v == null ? null : -v; }
  const a = evaluar(n.a, val), b = evaluar(n.b, val);
  if (a == null || b == null) return null;
  if (n.op === "+") return a + b;
  if (n.op === "-") return a - b;
  if (n.op === "*") return a * b;
  if (b === 0) return null;
  return a / b;
}

/** Comprueba una fórmula contra las claves existentes. Devuelve el error o null. */
export function validarFormula(f: string, existentes: string[], propia?: string): string | null {
  try {
    const n = parsear(f);
    const faltan = [...claves(n)].filter((k) => !existentes.includes(k));
    if (faltan.length) return `No existe: ${faltan.join(", ")}`;
    if (propia && claves(n).has(propia)) return "Una métrica no puede usarse a sí misma";
    return null;
  } catch (e) { return (e as Error).message; }
}

export type Valor = { v: number | null; de: "manual" | "auto" | "formula" | null };

/** Calcula todas las métricas de una edición. Detecta ciclos (A usa B y B usa A) y los deja vacíos. */
/** Métricas cuyo dato automático no se puede pisar a mano (la fuente es la verdad: registros de GHL). */
export const autoManda = (m: Metrica) => m.origen === "auto" && !!m.fuente?.startsWith("ghl.");

export function calcular(ms: Metrica[], ed: Pick<Edicion, "valores" | "valores_auto">): Map<string, Valor> {
  const def = new Map(ms.map((m) => [m.k, m]));
  const arboles = new Map<string, Nodo | null>();
  for (const m of ms) if (m.f) { try { arboles.set(m.k, parsear(m.f)); } catch { arboles.set(m.k, null); } }
  const res = new Map<string, Valor>();
  const enCurso = new Set<string>();
  const val = (k: string): Valor => {
    const hecho = res.get(k);
    if (hecho) return hecho;
    const m = def.get(k);
    if (!m || enCurso.has(k)) return { v: null, de: null };
    enCurso.add(k);
    let r: Valor = { v: null, de: null };
    const man = ed.valores?.[k], aut = ed.valores_auto?.[k];
    // Los registros de GoHighLevel mandan: si hay dato automático, el valor a mano no se usa.
    if (autoManda(m) && typeof aut === "number") r = { v: aut, de: "auto" };
    else if (typeof man === "number") r = { v: man, de: "manual" };
    else if (m.origen === "auto" && typeof aut === "number") r = { v: aut, de: "auto" };
    else if (m.f && arboles.get(k)) r = { v: evaluar(arboles.get(k)!, (x) => val(x).v), de: "formula" };
    enCurso.delete(k);
    res.set(k, r);
    return r;
  };
  for (const m of ms) val(m.k);
  return res;
}

// ───────────── Formato y semáforo ─────────────
const nf = (d: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: d, minimumFractionDigits: 0 });
export function fmt(v: number | null | undefined, f: Formato): string {
  if (v == null || !Number.isFinite(v)) return "—";
  switch (f) {
    case "eur": return nf(Math.abs(v) < 100 ? 2 : 0).format(v) + " €";
    case "pct": return nf(Math.abs(v) < 0.1 ? 2 : 1).format(v * 100) + " %";
    case "x": return nf(2).format(v) + "x";
    case "tiempo": {
      const t = Math.round(v * 60), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sg = t % 60;
      return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m}:${String(sg).padStart(2, "0")}`;
    }
    default: return nf(Math.abs(v) < 10 && v % 1 ? 2 : 0).format(v);
  }
}

/** Texto que el usuario escribe → número (acepta «1.234,5», «12 %» para porcentajes, «20:30» en minutos). */
export function leerNumero(s: string, f: Formato): number | null {
  const t = s.trim().replace(/[€x%\s]/g, "");
  if (!t) return null;
  if (f === "tiempo" && t.includes(":")) {
    const p = t.split(":").map(Number);
    if (p.some((x) => !Number.isFinite(x))) return NaN;
    return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p[0] + p[1] / 60; // h:mm:ss o mm:ss → minutos
  }
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t);
  if (!Number.isFinite(n)) return NaN;
  return f === "pct" ? n / 100 : n;
}

/** Número que se muestra en el cuadro de edición. */
export function aTexto(v: number | null | undefined, f: Formato): string {
  if (v == null) return "";
  if (f === "pct") return String(Math.round(v * 10000) / 100).replace(".", ",");
  if (f === "tiempo") { const m = Math.floor(v), s = Math.round((v - m) * 60); return `${m}:${String(s).padStart(2, "0")}`; }
  return String(Math.round(v * 100) / 100).replace(".", ",");
}

export type Color = "verde" | "ambar" | "rojo" | "";
/** Con objetivo: verde si lo cumple, ámbar si está a menos del 15 %, rojo si no. Sin objetivo: frente a la mediana de las demás ediciones. */
export function semaforo(v: number | null, m: Metrica, otras: number[]): Color {
  if (v == null || !m.mejor) return "";
  const ref = m.obj ?? (otras.length >= 2 ? mediana(otras) : null);
  if (ref == null || ref === 0) return "";
  const r = m.mejor === "alto" ? v / ref : ref / v;
  if (!Number.isFinite(r)) return "";
  if (r >= 1) return "verde";
  if (r >= 0.85) return "ambar";
  return "rojo";
}
export function mediana(xs: number[]): number | null {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

/** Clave a partir del nombre: «Leads totales» → leads_totales (única). */
export function claveDe(nombre: string, usadas: string[]): string {
  const base = nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "metrica";
  const b = /^[0-9]/.test(base) ? "m_" + base : base;
  let k = b, i = 2;
  while (usadas.includes(k)) k = `${b}_${i++}`;
  return k;
}

export const grupos = (ms: Metrica[]) => {
  const out: { g: string; ms: Metrica[] }[] = [];
  for (const m of ms) {
    const g = m.g || "General";
    const ult = out[out.length - 1];
    if (ult && ult.g === g) ult.ms.push(m); else out.push({ g, ms: [m] });
  }
  return out;
};

// ───────────── Constructor por bloques ─────────────
const M = (k: string, n: string, g: string, x: Partial<Metrica> = {}): Metrica => ({ k, n, g, origen: x.f ? "formula" : x.fuente ? "auto" : "manual", fmt: "num", ...x });

/** Bloques que se encienden y apagan al crear un embudo, con lo que añade cada uno. */
export const BLOQUES: { k: keyof Bloques; t: string; ico: string; sub: string }[] = [
  { k: "meta", t: "Anuncios en Meta", ico: "📣", sub: "Inversión, CTR y lo que cuesta cada paso" },
  { k: "landing", t: "Registro en una página", ico: "📝", sub: "Visitas, registros y % que se apunta" },
  { k: "whatsapp", t: "Grupo de WhatsApp", ico: "💬", sub: "Clics, entradas y salidas del grupo" },
  { k: "clases", t: "Clases en directo", ico: "🎥", sub: "Asistencia, caída entre clases y retención" },
  { k: "llamada", t: "Llamada de venta", ico: "📅", sub: "Agendas, llamadas hechas y cierres" },
  { k: "dinero", t: "Ventas y dinero", ico: "💶", sub: "Contratado, cobrado, ticket, CAC y ROAS" },
];

/** Genera las métricas de un embudo a partir de sus bloques. Las claves son siempre las mismas: los datos no se pierden al cambiar bloques. */
export function generar(b: Bloques): Metrica[] {
  const ms: Metrica[] = [];
  const G1 = "Captación", G2 = "WhatsApp", G3 = "Clases", G4 = "Llamadas y cierres", G5 = "Costes", G6 = "Dinero";
  if (b.meta) {
    ms.push(M("inversion", "Inversión", G1, { fuente: "meta.gasto", fmt: "eur", ayuda: "Gasto en Meta Ads de las campañas del embudo, entre inicio y fin de captación." }));
    ms.push(M("ctr", "CTR", G1, { fuente: "meta.ctr", fmt: "pct", mejor: "alto", ayuda: "Clics en el enlace ÷ impresiones." }));
    ms.push(M("impresiones", "Impresiones", G1, { fuente: "meta.impresiones", oculta: true, ayuda: "Impresiones de las campañas del embudo en Meta Ads (sirven para el CPM)." }));
    ms.push(M("cpm", "CPM (coste por 1.000 impresiones)", G1, { f: "inversion / impresiones * 1000", fmt: "eur", mejor: "bajo", ayuda: "Inversión ÷ impresiones × 1.000." }));
  }
  if (b.landing) {
    ms.push(M("visitas_landing", "Visitas a la página", G1, { fuente: "pagina.visitas", ayuda: "Personas distintas que abren la página (contador de la app, 1 por navegador y día)." }));
    ms.push(M("leads", "Registros (leads)", G1, { fuente: "ghl.leads", mejor: "alto", ayuda: "Personas únicas que envían el formulario de registro de GoHighLevel entre el inicio y el fin de captación (fecha y hora de Madrid), sin pruebas." }));
    if (b.meta) ms.push(M("registros_meta", "Registros según el píxel de Meta", G1, { fuente: "meta.registros", ayuda: "Evento «Registro completado» del píxel, con la misma atribución que el Administrador de anuncios. Sirve para comparar con GHL." }));
    ms.push(M("optin", "% que se registra", G1, { f: "leads / visitas_landing", fmt: "pct", mejor: "alto", ayuda: "Registros ÷ visitas a la página." }));
    if (b.meta) ms.push(M("cpl", "Coste por registro (CPL)", G1, { f: "inversion / leads", fmt: "eur", mejor: "bajo", obj: 0.59 }));
  }
  if (b.whatsapp) {
    ms.push(M("clics_wa", "Clic al WhatsApp", G2, { fuente: "sendflow.clics", rel: b.landing ? [{ k: "leads", t: "de los registros" }] : undefined, color: b.landing ? "pct" : undefined, mejor: "alto" }));
    ms.push(M("entradas_wa", "Entran al grupo", G2, { fuente: "sendflow.entradas", rel: [{ k: "clics_wa", t: "de los clics" }], color: "pct", mejor: "alto" }));
    const DIA = "Sale de la foto diaria del grupo (mkt_wa_dia), desde el inicio de captación hasta la víspera";
    if (b.clases) {
      ms.push(M("salidas_c1", "Salen del grupo antes de la clase 1", G2, { fuente: "sendflow.salidas_c1", rel: [{ k: "entradas_c1", t: "de los que han entrado hasta ese día" }], color: "pct", mejor: "bajo", ayuda: `${DIA} de la clase 1 (la inaugural no cuenta). Fecha de la clase 1 en la edición.` }));
      ms.push(M("entradas_c1", "Entran al grupo antes de la clase 1", G2, { fuente: "sendflow.entradas_c1", oculta: true }));
    }
    ms.push(M("salidas_venta", b.clases ? "Salen del grupo antes de la clase de venta" : "Salen del grupo", G2, { fuente: "sendflow.salidas_venta", rel: [{ k: "entradas_venta", t: "de los que han entrado hasta ese día" }], color: "pct", mejor: "bajo", ayuda: `${DIA} de la clase de venta. Fecha de la clase de venta en la edición.` }));
    ms.push(M("entradas_venta", "Entran al grupo antes de la clase de venta", G2, { fuente: "sendflow.entradas_venta", oculta: true }));
    if (b.landing) ms.push(M("pct_grupo", "% de registros que llega al grupo", G2, { f: "entradas_wa / leads", fmt: "pct", mejor: "alto" }));
    ms.push(M("resp_video", "Responden al vídeo inicial", G2, { rel: [{ k: "entradas_wa", t: "del grupo" }], color: "pct", mejor: "alto" }));
  }
  const n = Math.max(0, Math.min(8, b.clases ?? 0));
  for (let i = 1; i <= n; i++) {
    const c = `c${i}`, venta = i === n && b.llamada;
    const nombre = `Clase ${i}${i === 1 && n > 1 ? " (inaugural)" : ""}${venta ? " (venta)" : ""}`;
    // Una sola fila por clase: asistencia, % de los registros, % medio visto y caída frente a la clase anterior.
    const rel: Rel[] = [];
    if (b.landing) rel.push({ k: "leads", t: "de los registros" });
    if (b.whatsapp) rel.push({ k: "entradas_wa", t: "del grupo" });
    rel.push({ k: `ret_${c}`, t: "medio visto", modo: "valor" });
    if (i > 1) rel.push({ k: `asis_c${i - 1}`, t: "vs clase anterior", modo: "caida" });
    ms.push(M(`asis_${c}`, nombre, G3, { fuente: "youtube.pico", clase: c, rel, mejor: "alto", ayuda: "Asistencia = pico de espectadores en el directo." }));
    ms.push(M(`ret_${c}`, `% medio visto · clase ${i}`, G3, { f: `durmed_${c} / dur_${c}`, fmt: "pct", clase: c, oculta: true, ayuda: "Duración media vista ÷ duración del directo." }));
    ms.push(M(`durmed_${c}`, `Duración media vista · clase ${i}`, G3, { fuente: "youtube.duracion_media", fmt: "tiempo", clase: c, oculta: true }));
    ms.push(M(`dur_${c}`, `Duración del directo · clase ${i}`, G3, { fuente: "youtube.duracion", fmt: "tiempo", clase: c, oculta: true }));
  }
  if (n && b.llamada) ms.push(M("en_venta", "Personas al presentar la llamada", G3, {
    fuente: "ia.en_venta", clase: `c${n}`, rel: [{ k: `asis_c${n}`, t: "del pico de la clase" }], color: "pct", mejor: "alto",
    ayuda: "La IA mira la grabación y cuenta cuántas personas hay justo cuando sale la primera diapositiva de «agenda tu llamada».",
  }));
  if (b.llamada) {
    if (n) {
      ms.push(M("agendas_directo", "Agendas en directo", G4, { fuente: "calendario.directo", rel: [{ k: "en_venta", t: "de los que ven la presentación" }], ayuda: "Llamadas agendadas durante la clase de venta (calendario de la app)." }));
      ms.push(M("agendas_post", "Agendas después del directo", G4, { fuente: "calendario.post", ayuda: "Llamadas agendadas después de la clase de venta (calendario de la app)." }));
      ms.push(M("agendas", "Agendas totales", G4, { f: "agendas_directo + agendas_post", rel: b.landing ? [{ k: "leads", t: "de los registros" }] : undefined, mejor: "alto" }));
    } else ms.push(M("agendas", "Agendas", G4, { fuente: "calendario.directo", rel: b.landing ? [{ k: "leads", t: "de los registros" }] : undefined, mejor: "alto" }));
    ms.push(M("llamadas", "Llamadas hechas", G4, { rel: [{ k: "agendas", t: "de las agendadas" }], color: "pct", mejor: "alto" }));
    ms.push(M("cierres", "Cierres", G4, { rel: [{ k: "llamadas", t: "de las llamadas" }], color: "pct", mejor: "alto", obj: 0.5 }));
  }
  if (b.meta) {
    if (b.llamada) {
      ms.push(M("coste_agenda", "Coste por agenda", G5, { f: "inversion / agendas", fmt: "eur", mejor: "bajo" }));
      ms.push(M("coste_llamada", "Coste por llamada hecha", G5, { f: "inversion / llamadas", fmt: "eur", mejor: "bajo" }));
    }
  }
  if (b.dinero) {
    const ventas = b.llamada ? "cierres" : "ventas";
    if (!b.llamada) ms.push(M("ventas", "Ventas", G6, { mejor: "alto" }));
    if (b.meta) {
      ms.push(M("cac", "CAC (coste por cliente)", G5, { f: `inversion / ${ventas}`, fmt: "eur", mejor: "bajo", obj: 266 }));
      ms.push(M("comisiones", "Comisiones", G5, { fmt: "eur" }));
      ms.push(M("cac_real", "CAC con comisiones", G5, { f: `(inversion + comisiones) / ${ventas}`, fmt: "eur", mejor: "bajo" }));
    }
    ms.push(M("contratado", "Contratado", G6, { fmt: "eur", mejor: "alto" }));
    ms.push(M("cobrado", "Cobrado", G6, { fmt: "eur", rel: [{ k: "contratado", t: "de lo contratado" }], mejor: "alto" }));
    ms.push(M("ticket", "Ticket medio", G6, { f: `contratado / ${ventas}`, fmt: "eur", mejor: "alto" }));
    if (b.meta) {
      ms.push(M("roas", "ROAS cobrado", G6, { f: "cobrado / inversion", fmt: "x", mejor: "alto", obj: 6 }));
      ms.push(M("roas_contratado", "ROAS contratado", G6, { f: "contratado / inversion", fmt: "x", mejor: "alto", obj: 6 }));
    }
  }
  // Ordena por grupo (Captación → Dinero) manteniendo el orden dentro de cada grupo.
  const orden = [G1, G2, G3, G4, G5, G6];
  return ms.map((m, i) => ({ m, i })).sort((a, b2) => orden.indexOf(a.m.g) - orden.indexOf(b2.m.g) || a.i - b2.i).map((x) => x.m);
}

/** Métricas finales de un embudo: las de sus bloques (con los objetivos que haya cambiado el usuario) + sus datos extra. */
export function metricasDe(b: Bloques, extra: Metrica[], previas: Metrica[] = [], quitadas: string[] = []): Metrica[] {
  // Las métricas de los pasos conservan lo que se les haya cambiado (objetivo, nombre, fuente… desde la IA);
  // las que se quitaron a propósito no vuelven.
  const antes = new Map(previas.map((m) => [m.k, m]));
  const fuera = new Set(quitadas);
  const base = generar(b).filter((m) => !fuera.has(m.k)).map((m) => antes.get(m.k) ?? m);
  const ks = new Set(base.map((m) => m.k));
  return [...base, ...extra.filter((m) => !ks.has(m.k))];
}

export const BLOQUES_WEBINAR: Bloques = { meta: true, landing: true, whatsapp: true, clases: 4, llamada: true, dinero: true };

export const PLANTILLAS: { k: string; t: string; sub: string; edicion: string; fecha: string; b: Bloques }[] = [
  { k: "webinar", t: "Webinar", sub: "Anuncios → registro → WhatsApp → 4 clases → llamada → venta", edicion: "Webinar", fecha: "Clase de venta", b: BLOQUES_WEBINAR },
  { k: "llamada", t: "Lead magnet con llamada", sub: "Anuncios → registro → llamada → venta", edicion: "Mes", fecha: "Fecha", b: { meta: true, landing: true, llamada: true, dinero: true } },
  { k: "vacio", t: "Lo monto yo", sub: "Eliges tú los pasos", edicion: "Edición", fecha: "Fecha", b: {} },
];

/** Lo esencial para decidir de un vistazo (la vista «Resumen» que se crea sola). */
const RESUMEN = ["inversion", "leads", "pct_grupo", "asis_c1", "asis_c4", "en_venta", "agendas", "cierres", "cpl", "coste_agenda", "cac", "cobrado", "roas"];
export function vistasDe(ms: Metrica[], guardadas?: Vista[]): Vista[] {
  if (guardadas?.length) return guardadas;
  const ks = ms.filter((m) => !m.oculta).map((m) => m.k);
  const vs: Vista[] = [{ id: "completa", nombre: "Completa", ocultas: [] }];
  if (ks.some((k) => RESUMEN.includes(k))) vs.unshift({ id: "resumen", nombre: "Resumen", ocultas: ks.filter((k) => !RESUMEN.includes(k)) });
  return vs;
}
