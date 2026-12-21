// Cálculo de los paneles de Métricas: valores de un periodo (mes, trimestre o año), objetivos y semáforo.
// Las cifras base se suman (o se promedian si son porcentajes del propio Sheet) y las fórmulas se recalculan con los totales.
import { calcular, type Metrica } from "@/marketing/embudos/logica";
import type { Def } from "./catalogo";

/** Valores por «clave|año|mes» (ya filtrados por el desglose elegido). */
export type Datos = Map<string, number>;
/** Objetivos del Sheet CEO por clave de métrica del Sheet. */
export type Objetivos = { mes: Map<string, number>; anio: Map<string, number> };
export type Columna = { id: string; t: string; meses: number[]; tipo: "mes" | "trim" | "anio" };

export const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Columnas de la vista anual: los 12 meses con su trimestre detrás y el año entero. */
export function columnas(conTrimestres = true): Columna[] {
  const out: Columna[] = [];
  for (let q = 0; q < 4; q++) {
    for (let i = 1; i <= 3; i++) { const m = q * 3 + i; out.push({ id: `m${m}`, t: MESES_CORTOS[m - 1], meses: [m], tipo: "mes" }); }
    if (conTrimestres) out.push({ id: `t${q + 1}`, t: `T${q + 1}`, meses: [q * 3 + 1, q * 3 + 2, q * 3 + 3], tipo: "trim" });
  }
  out.push({ id: "anio", t: "Año", meses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], tipo: "anio" });
  return out;
}

/** Porcentajes, multiplicadores y fórmulas con división (costes, CAC…): no se suman ni se multiplica su objetivo por los meses. */
const esRatio = (d: Def) => d.fmt === "pct" || d.fmt === "x" || !!d.f?.includes("/");

/** Valor de cada métrica del catálogo en unos meses de un año. */
export function periodo(defs: Def[], datos: Datos, anio: number, meses: number[]): Map<string, number | null> {
  const valores: Record<string, number> = {};
  // Si el periodo tiene datos, lo que falta de una cifra que se suma es 0 (p. ej. ningún «no asiste» ese mes).
  const hay = hayDatos(defs, datos, anio, meses);
  for (const d of defs) {
    if (!d.m) continue;
    const media = (d.agg ?? (d.fmt === "pct" || d.fmt === "x" ? "media" : "suma")) === "media";
    const xs = meses.map((m) => datos.get(`${d.m}|${anio}|${m}`)).filter((x): x is number => typeof x === "number");
    if (!xs.length) { if (hay && !media && !d.sinCero) valores[d.k] = 0; continue; }
    const s = xs.reduce((a, b) => a + b, 0);
    valores[d.k] = media ? s / xs.length : s;
  }
  const ms: Metrica[] = defs.map((d) => ({ k: d.k, n: d.t, g: d.g, origen: d.m ? "manual" : "formula", f: d.m ? undefined : d.f, fmt: d.fmt }));
  const r = calcular(ms, { valores, valores_auto: {} });
  const out = new Map<string, number | null>();
  for (const d of defs) { const v = r.get(d.k)?.v ?? null; out.set(d.k, v != null && Number.isFinite(v) ? v : null); }
  return out;
}

/** ¿Hay algún dato base en esos meses? (para no pintar ceros en meses aún sin cifras). */
export function hayDatos(defs: Def[], datos: Datos, anio: number, meses: number[]) {
  return defs.some((d) => d.m && meses.some((m) => datos.has(`${d.m}|${anio}|${m}`)));
}

/** Objetivo de una métrica para un periodo de n meses: el puesto a mano (mensual) o el del Sheet CEO. Las sumas se multiplican por los meses. */
export function objetivo(d: Def, obj: Objetivos, manual: Record<string, number> | undefined, anio: number, n: number): number | null {
  if (manual?.[d.k] == null && d.objFijo != null) return d.objFijo;
  const mes = manual?.[d.k] ?? (d.obj ? obj.mes.get(`${d.obj}|${anio}`) : undefined);
  if (esRatio(d)) return mes ?? null;
  if (n === 12 && manual?.[d.k] == null && d.obj) { const a = obj.anio.get(`${d.obj}|${anio}`); if (a != null) return a; }
  return mes != null ? mes * n : null;
}

export type Color = "verde" | "ambar" | "rojo" | "";
/** Frente al objetivo: verde si lo cumple, ámbar si está a menos del 15 %, rojo si no. */
export function color(v: number | null, ref: number | null, mejor?: "alto" | "bajo"): Color {
  if (v == null || ref == null || !mejor || ref === 0) return "";
  const r = mejor === "alto" ? v / ref : v === 0 ? Infinity : ref / v;
  if (!Number.isFinite(r)) return mejor === "bajo" ? "verde" : "";
  return r >= 1 ? "verde" : r >= 0.85 ? "ambar" : "rojo";
}
/** Variación frente al periodo anterior, en tanto por uno (null si no hay con qué comparar). */
export const variacion = (v: number | null, antes: number | null) => (v == null || antes == null || antes === 0 ? null : (v - antes) / Math.abs(antes));
