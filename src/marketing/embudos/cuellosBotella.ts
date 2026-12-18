// Cálculo de cuellos de botella del embudo de webinar.
// Mapeo de clases en la app: c1 = inaugural, c2 = Clase 1, c3 = Clase 2, c4 = Clase 3 (venta).
import { calcular, type Edicion, type Metrica } from "./logica";

export type Valores = Record<string, number | null | undefined>;
export interface EdicionCB { id: string; nombre: string; fecha_clave: string; valores: Valores; noVerificado: boolean; }

export type PasoId = "cpm" | "optin" | "grupo" | "c1_grupo" | "c1_c2" | "c2_c3" | "agenda" | "cierre";
export interface PasoDef {
  id: PasoId; nombre: string; formula: string;
  mejor: "alto" | "bajo";
  /** fracción o valor (cpm en €) */
  valor: (v: Valores) => number | null;
  /** cadena = multiplica personas; cpm actúa como divisor de visitas */
  enCadena: boolean;
}

const div = (a: unknown, b: unknown): number | null => {
  const x = Number(a), y = Number(b);
  return Number.isFinite(x) && Number.isFinite(y) && y > 0 && a != null && b != null ? x / y : null;
};
/** Agendas: las del calendario (agendas_directo + agendas_post) o, si no hay, el valor manual "agendas". */
export const agendasDe = (v: Valores): number | null => {
  const d = v.agendas_directo, p = v.agendas_post;
  if (d != null || p != null) return Number(d ?? 0) + Number(p ?? 0);
  return v.agendas != null ? Number(v.agendas) : null;
};

export const PASOS: PasoDef[] = [
  { id: "cpm", nombre: "Coste por 1.000 impresiones (CPM)", formula: "inversión ÷ impresiones × 1.000", mejor: "bajo", enCadena: false,
    valor: v => { if (v.cpm != null) return Number(v.cpm); const x = div(v.inversion, v.impresiones); return x == null ? null : x * 1000; } },
  { id: "optin", nombre: "Se apuntan en la página", formula: "leads ÷ visitas a la página", mejor: "alto", enCadena: true, valor: v => div(v.leads, v.visitas_landing) },
  { id: "grupo", nombre: "Entran al WhatsApp", formula: "entradas al grupo ÷ leads", mejor: "alto", enCadena: true, valor: v => div(v.entradas_wa, v.leads) },
  { id: "c1_grupo", nombre: "Van a la Clase 1", formula: "pico Clase 1 ÷ entradas al grupo", mejor: "alto", enCadena: true, valor: v => div(v.asis_c2, v.entradas_wa) },
  { id: "c1_c2", nombre: "Pasan de la Clase 1 a la Clase 2", formula: "pico Clase 2 ÷ pico Clase 1", mejor: "alto", enCadena: true, valor: v => div(v.asis_c3, v.asis_c2) },
  { id: "c2_c3", nombre: "Pasan de la Clase 2 a la Clase 3", formula: "pico Clase 3 ÷ pico Clase 2", mejor: "alto", enCadena: true, valor: v => div(v.asis_c4, v.asis_c3) },
  { id: "agenda", nombre: "Agendan desde la Clase 3", formula: "agendas ÷ pico Clase 3", mejor: "alto", enCadena: true, valor: v => div(agendasDe(v), v.asis_c4) },
  { id: "cierre", nombre: "Compran en la llamada", formula: "ventas ÷ agendas", mejor: "alto", enCadena: true, valor: v => div(v.cierres, agendasDe(v)) },
];

/** Informativo (no entra en la cadena para no contar dos veces): Clase 1 ÷ leads. */
export const c1PorLead = (v: Valores) => div(v.asis_c2, v.leads);

export type Color = "verde" | "amarillo" | "rojo" | "gris";
export interface ResultadoPaso {
  paso: PasoDef; actual: number | null; media: number | null; mejorValor: number | null; mejorEdicion: string | null;
  objetivo: number | null; objetivoManual: boolean; color: Color; nRef: number;
  /** si la edición aún no tiene dato (p. ej. edición abierta sin ventas), nombre de la edición de la que se toma */
  arrastreDe: string | null;
  /** multiplicador sobre personas al llevar este paso al objetivo (1 si ya lo cumple) */
  factor: number;
}
export interface Opciones {
  /** cuántas ediciones anteriores verificadas usar como referencia */
  ventana?: number;
  /** objetivos fijados por Carlos (fracción; cpm en €) */
  objetivos?: Partial<Record<PasoId, number>>;
  /** margen para amarillo (relativo a la media). 0,10 = hasta un 10 % peor que la media */
  margenAmarillo?: number;
  /** ticket medio para pasar ventas a dinero si la edición aún no tiene contratado */
  ticket?: number;
  /** si falta el dato en la edición, usar el de la última edición anterior que lo tenga (por defecto sí) */
  rellenarConAnterior?: boolean;
}

/** Valor de un paso en una edición (para comparar antes/después en el plan de acción). */
export const valorPaso = (id: PasoId, v: Valores) => PASOS.find(p => p.id === id)!.valor(v);

export function analizar(ed: EdicionCB, anteriores: EdicionCB[], op: Opciones = {}) {
  const ventana = op.ventana ?? 6, margen = op.margenAmarillo ?? 0.10;
  const refs = anteriores.filter(e => !e.noVerificado && e.fecha_clave < ed.fecha_clave)
    .sort((a, b) => b.fecha_clave.localeCompare(a.fecha_clave));
  const pasos: ResultadoPaso[] = PASOS.map(p => {
    const vals = refs.map(e => ({ e, x: p.valor(e.valores) })).filter(o => o.x != null).slice(0, ventana) as { e: EdicionCB; x: number }[];
    const media = vals.length ? vals.reduce((s, o) => s + o.x, 0) / vals.length : null;
    const best = vals.length ? vals.reduce((b, o) => (p.mejor === "alto" ? o.x > b.x : o.x < b.x) ? o : b) : null;
    const manual = op.objetivos?.[p.id];
    const objetivo = manual ?? media;
    let actual = p.valor(ed.valores);
    let arrastreDe: string | null = null;
    if (actual == null && (op.rellenarConAnterior ?? true)) {
      const o = refs.find(e => p.valor(e.valores) != null);
      if (o) { actual = p.valor(o.valores); arrastreDe = o.nombre; }
    }
    let color: Color = "gris";
    if (actual != null && media != null && !arrastreDe) {
      const ok = p.mejor === "alto" ? actual >= media : actual <= media;
      const casi = p.mejor === "alto" ? actual >= media * (1 - margen) : actual <= media * (1 + margen);
      color = ok ? "verde" : casi ? "amarillo" : "rojo";
    }
    let factor = 1;
    if (actual != null && objetivo != null && actual > 0) {
      factor = p.mejor === "alto" ? Math.max(1, objetivo / actual) : Math.max(1, actual / objetivo);
    }
    return { paso: p, actual, media, mejorValor: best?.x ?? null, mejorEdicion: best?.e.nombre ?? null, objetivo, objetivoManual: manual != null, color, nRef: vals.length, factor, arrastreDe };
  });
  return { pasos, refs: refs.slice(0, ventana).map(e => e.nombre) };
}

const POS_PASO: Record<PasoId, number> = { cpm: 0, optin: 1, grupo: 2, c1_grupo: 3, c1_c2: 4, c2_c3: 5, agenda: 6, cierre: 7 };

/** Personas en cada punto de la cadena, aplicando factores (por paso) a la edición. */
export function proyectar(ed: EdicionCB, res: ResultadoPaso[], aplicar: Set<PasoId>, op: Opciones = {}) {
  const v = ed.valores;
  const get = (id: PasoId) => res.find(r => r.paso.id === id)!;
  const tasa = (id: PasoId) => { const r = get(id); const x = r.actual ?? r.media ?? null; if (x == null) return null; return aplicar.has(id) && r.objetivo != null ? (r.paso.mejor === "alto" ? Math.max(x, r.objetivo) : x) : x; };
  const fCpm = aplicar.has("cpm") ? get("cpm").factor : 1;
  const visitas = v.visitas_landing != null ? Number(v.visitas_landing) * fCpm : null;
  const leads = visitas != null && tasa("optin") != null ? visitas * tasa("optin")! : null;
  const grupo = leads != null && tasa("grupo") != null ? leads * tasa("grupo")! : null;
  const c1 = grupo != null && tasa("c1_grupo") != null ? grupo * tasa("c1_grupo")! : null;
  const c2 = c1 != null && tasa("c1_c2") != null ? c1 * tasa("c1_c2")! : null;
  const c3 = c2 != null && tasa("c2_c3") != null ? c2 * tasa("c2_c3")! : null;
  const agendas = c3 != null && tasa("agenda") != null ? c3 * tasa("agenda")! : null;
  const ventas = agendas != null && tasa("cierre") != null ? agendas * tasa("cierre")! : null;
  const ticket = div(v.contratado, v.cierres) ?? op.ticket ?? null;
  const roas = ventas != null && ticket != null && Number(v.inversion) > 0 ? (ventas * ticket) / Number(v.inversion) : null;
  return { visitas, leads, grupo, c1, c2, c3, agendas, ventas, roas };
}

/** Impacto de arreglar cada paso por separado, ordenado de mayor a menor, y el de arreglarlos todos. */
export function impacto(ed: EdicionCB, res: ResultadoPaso[], op: Opciones = {}) {
  const base = proyectar(ed, res, new Set(), op);
  const porPaso = res.filter(r => r.factor > 1.0001).map(r => ({ paso: r.paso, factor: r.factor, ...proyectar(ed, res, new Set([r.paso.id]), op) }))
    .sort((a, b) => b.factor - a.factor || POS_PASO[a.paso.id] - POS_PASO[b.paso.id]);
  const todos = proyectar(ed, res, new Set(res.map(r => r.paso.id)), op);
  return { base, porPaso, todos };
}

/** «NO VERIFICADO» en las notas de la edición = datos solo de la hoja: no cuentan para la media ni el mejor. */
export const esNoVerificado = (notas: string | null | undefined) => /no\s+verificado/i.test(notas ?? "");

/** Pasa una edición de la app al formato del cálculo: valores finales (a mano > automático > fórmula)
 *  más los datos automáticos que el embudo aún no tenga como métrica (p. ej. impresiones).
 *  CPM: gasto e impresiones de la MISMA lectura de Meta (valores_auto), para no mezclar la inversión
 *  escrita a mano con impresiones de un filtro de campañas distinto. */
export function aEdicionCB(ed: Edicion, ms: Metrica[]): EdicionCB {
  const calc = calcular(ms, ed);
  const valores: Valores = { ...(ed.valores_auto ?? {}) };
  for (const [k, r] of calc) if (r.v != null) valores[k] = r.v;
  for (const [k, v] of Object.entries(ed.valores ?? {})) if (typeof v === "number" && !calc.has(k)) valores[k] = v;
  const au = ed.valores_auto ?? {};
  const imp = Number(au.impresiones), gasto = Number(au.inversion);
  if (imp > 0 && gasto > 0 && ed.valores?.cpm == null) valores.cpm = gasto / imp * 1000;
  return { id: ed.id, nombre: ed.nombre, fecha_clave: ed.fecha_clave ?? "9999-12-31", valores, noVerificado: esNoVerificado(ed.notas) };
}

/** Ticket medio (contratado ÷ cierres) de las últimas 6 ediciones verificadas con ventas. */
export function ticketMedio(eds: EdicionCB[]): number | undefined {
  const v = eds.filter(e => !e.noVerificado && Number(e.valores.cierres) > 0 && Number(e.valores.contratado) > 0)
    .sort((a, b) => b.fecha_clave.localeCompare(a.fecha_clave)).slice(0, 6);
  const c = v.reduce((s, e) => s + Number(e.valores.cierres), 0), t = v.reduce((s, e) => s + Number(e.valores.contratado), 0);
  return c > 0 ? t / c : undefined;
}
