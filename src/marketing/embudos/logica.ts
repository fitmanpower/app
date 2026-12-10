// Embudos configurables: métricas definidas por el usuario (datos y fórmulas) y su cálculo por edición.
// Una métrica vale, por orden: lo metido a mano > lo traído por una conexión > su fórmula.

export type Formato = "num" | "eur" | "pct" | "x" | "tiempo";
export type Origen = "manual" | "auto" | "formula";
export type Rel = { k: string; t: string };
export type Metrica = {
  k: string; n: string; g: string; origen: Origen;
  fuente?: string; f?: string; fmt: Formato; rel?: Rel[];
  obj?: number | null; mejor?: "alto" | "bajo" | ""; ayuda?: string;
};
export type Embudo = {
  id: string; empresa_id: string; nombre: string; descripcion: string;
  edicion_nombre: string; fecha_clave_nombre: string; metricas: Metrica[];
  cfg: { meta?: { cuenta?: string; filtro?: string } }; orden: number; archivado: boolean;
};
export type Edicion = {
  id: string; embudo_id: string; empresa_id: string; nombre: string;
  inicio: string | null; fin: string | null; fecha_clave: string | null;
  valores: Record<string, number>; valores_auto: Record<string, number>;
  auto_at: string | null; auto_error: string | null;
  cfg: { meta?: { cuenta?: string; filtro?: string } }; notas: string;
};

/** Fuentes automáticas disponibles hoy (las que rellena la función mkt-embudo-sync). */
export const FUENTES: { k: string; t: string; herramienta: string; fmt: Formato }[] = [
  { k: "meta.gasto", t: "Meta Ads · Gasto", herramienta: "meta_ads", fmt: "eur" },
  { k: "meta.impresiones", t: "Meta Ads · Impresiones", herramienta: "meta_ads", fmt: "num" },
  { k: "meta.clics", t: "Meta Ads · Clics en el enlace", herramienta: "meta_ads", fmt: "num" },
  { k: "meta.ctr", t: "Meta Ads · CTR (enlace)", herramienta: "meta_ads", fmt: "pct" },
  { k: "meta.visitas_landing", t: "Meta Ads · Visitas a la landing", herramienta: "meta_ads", fmt: "num" },
  { k: "meta.registros", t: "Meta Ads · Registros (píxel)", herramienta: "meta_ads", fmt: "num" },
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
    if (typeof man === "number") r = { v: man, de: "manual" };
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
    case "tiempo": { const m = Math.floor(v), s = Math.round((v - m) * 60); return `${m}:${String(s).padStart(2, "0")}`; }
    default: return nf(Math.abs(v) < 10 && v % 1 ? 2 : 0).format(v);
  }
}

/** Texto que el usuario escribe → número (acepta «1.234,5», «12 %» para porcentajes, «20:30» en minutos). */
export function leerNumero(s: string, f: Formato): number | null {
  const t = s.trim().replace(/[€x%\s]/g, "");
  if (!t) return null;
  if (f === "tiempo" && t.includes(":")) { const [m, sg] = t.split(":").map(Number); return Number.isFinite(m) && Number.isFinite(sg) ? m + sg / 60 : NaN; }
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

// ───────────── Plantillas ─────────────
const M = (k: string, n: string, g: string, x: Partial<Metrica> = {}): Metrica => ({ k, n, g, origen: x.f ? "formula" : "manual", fmt: "num", ...x });

export const PLANTILLA_WEBINAR: Metrica[] = [
  M("inversion", "Inversión", "Captación", { origen: "auto", fuente: "meta.gasto", fmt: "eur", ayuda: "Gasto en Meta Ads de las campañas del webinar, entre inicio y fin de captación." }),
  M("ctr", "CTR", "Captación", { origen: "auto", fuente: "meta.ctr", fmt: "pct", mejor: "alto", ayuda: "Clics en el enlace ÷ impresiones (Meta Ads)." }),
  M("visitas_landing", "Visitas a la landing", "Captación", { origen: "auto", fuente: "meta.visitas_landing" }),
  M("registros_meta", "Registros según Meta", "Captación", { origen: "auto", fuente: "meta.registros", ayuda: "Registros que cuenta el píxel. Sirve para comparar con los leads reales." }),
  M("leads", "Leads totales", "Captación", { ayuda: "Personas registradas de verdad (GoHighLevel)." }),
  M("optin", "Opt-in landing", "Captación", { f: "leads / visitas_landing", fmt: "pct", mejor: "alto" }),
  M("cpl", "CPL", "Captación", { f: "inversion / leads", fmt: "eur", mejor: "bajo", obj: 0.59 }),

  M("clics_wa", "Clic al WhatsApp", "WhatsApp", { rel: [{ k: "leads", t: "de leads" }] }),
  M("entradas_wa", "Entradas a WhatsApp", "WhatsApp", { rel: [{ k: "clics_wa", t: "de clics" }] }),
  M("salidas_wa", "Salidas de WhatsApp", "WhatsApp", { rel: [{ k: "entradas_wa", t: "de entradas" }], mejor: "bajo" }),
  M("en_grupo", "Se quedan en el grupo", "WhatsApp", { f: "entradas_wa - salidas_wa", rel: [{ k: "entradas_wa", t: "de entradas" }] }),
  M("pct_grupo", "% leads que llegan al grupo", "WhatsApp", { f: "entradas_wa / leads", fmt: "pct", mejor: "alto" }),

  M("resp_video", "Responden al vídeo inicial", "Proceso", { rel: [{ k: "en_grupo", t: "del grupo" }], mejor: "alto" }),
  M("asis_inaugural", "Asistencia clase inaugural", "Proceso", { rel: [{ k: "leads", t: "de leads" }], ayuda: "Pico de espectadores en directo." }),
  M("asis_c1", "Asistencia clase 1", "Proceso", { rel: [{ k: "leads", t: "de leads" }, { k: "asis_inaugural", t: "retención" }] }),
  M("asis_c2", "Asistencia clase 2", "Proceso", { rel: [{ k: "leads", t: "de leads" }, { k: "asis_c1", t: "retención" }] }),
  M("asis_c3", "Asistencia clase 3 (venta)", "Proceso", { rel: [{ k: "leads", t: "de leads" }, { k: "asis_c2", t: "retención" }], mejor: "alto" }),
  M("en_venta", "Personas durante la venta", "Proceso", { rel: [{ k: "asis_c3", t: "de la clase" }], ayuda: "Espectadores en el momento de presentar la oferta." }),

  M("agendas_directo", "Agendas en directo", "Llamadas y ventas", { rel: [{ k: "en_venta", t: "de los que ven la venta" }] }),
  M("agendas_post", "Agendas post directo", "Llamadas y ventas"),
  M("agendas", "Agendas totales", "Llamadas y ventas", { f: "agendas_directo + agendas_post", rel: [{ k: "leads", t: "de leads" }], mejor: "alto" }),
  M("coste_agenda", "Coste por agenda", "Llamadas y ventas", { f: "inversion / agendas", fmt: "eur", mejor: "bajo" }),
  M("llamadas", "Llamadas realizadas", "Llamadas y ventas", { rel: [{ k: "agendas", t: "de agendadas" }], mejor: "alto" }),
  M("coste_llamada", "Coste por llamada realizada", "Llamadas y ventas", { f: "inversion / llamadas", fmt: "eur", mejor: "bajo" }),
  M("cierres", "Cierres", "Llamadas y ventas", { rel: [{ k: "llamadas", t: "de llamadas" }] }),
  M("pct_cierre", "% cierre", "Llamadas y ventas", { f: "cierres / llamadas", fmt: "pct", mejor: "alto", obj: 0.5 }),

  M("contratado", "Contratado", "Dinero", { fmt: "eur" }),
  M("cobrado", "Cobrado", "Dinero", { fmt: "eur", rel: [{ k: "contratado", t: "de lo contratado" }] }),
  M("comisiones", "Comisiones", "Dinero", { fmt: "eur" }),
  M("ticket", "Ticket medio", "Dinero", { f: "contratado / cierres", fmt: "eur", mejor: "alto" }),
  M("cac", "CAC", "Dinero", { f: "inversion / cierres", fmt: "eur", mejor: "bajo", obj: 266 }),
  M("cac_real", "CAC con comisiones", "Dinero", { f: "(inversion + comisiones) / cierres", fmt: "eur", mejor: "bajo" }),
  M("roas", "ROAS cobrado", "Dinero", { f: "cobrado / inversion", fmt: "x", mejor: "alto", obj: 6 }),
  M("roas_contratado", "ROAS contratado", "Dinero", { f: "contratado / inversion", fmt: "x", mejor: "alto", obj: 6 }),
];

export const PLANTILLAS: { k: string; t: string; sub: string; edicion: string; fecha: string; ms: Metrica[] }[] = [
  { k: "vacio", t: "Desde cero", sub: "Sin métricas: las creas tú.", edicion: "Edición", fecha: "Fecha clave", ms: [] },
  { k: "webinar", t: "Webinar", sub: "Captación, WhatsApp, clases, llamadas y dinero.", edicion: "Webinar", fecha: "Clase de ventas", ms: PLANTILLA_WEBINAR },
  {
    k: "basico", t: "Captación con llamada", sub: "Inversión → leads → agendas → ventas. Sirve para lead magnet, reto, VSL…", edicion: "Mes", fecha: "Fecha",
    ms: PLANTILLA_WEBINAR.filter((m) => ["inversion", "ctr", "leads", "cpl", "agendas", "coste_agenda", "llamadas", "cierres", "pct_cierre", "contratado", "cobrado", "ticket", "cac", "roas"].includes(m.k))
      .map((m) => (m.k === "agendas" ? { ...m, origen: "manual" as const, f: undefined } : m)),
  },
];
