// Condiciones: las usan los segmentos, los «Si…» de las secuencias y su objetivo. Se calculan en SQL (mkt_em_regla).
import { ESTADOS_VISIBLES } from "@/ventas/logica";

export type Regla = { c: string; op: "si" | "no"; v?: string; n?: number; dias?: number };
export type Reglas = { modo: "todas" | "alguna"; reglas: Regla[] };
export const sinReglas = (modo: Reglas["modo"] = "todas"): Reglas => ({ modo, reglas: [] });

export type Opcion = { v: string; t: string };
export type Catalogo = { listas: Opcion[]; etiquetas: Opcion[]; emails: Opcion[]; formularios: Opcion[]; secuencias: Opcion[]; segmentos: Opcion[]; citas: Opcion[];
  /** Si la secuencia va con un embudo: las fechas de sus lanzamientos y sus variables. */ fechas?: Opcion[]; vars?: Record<string, string> };
export const CATALOGO_VACIO: Catalogo = { listas: [], etiquetas: [], emails: [], formularios: [], secuencias: [], segmentos: [], citas: [] };
export const ESTADOS_LLAMADA: Opcion[] = ESTADOS_VISIBLES.map((e) => ({ v: e.k, t: e.t }));

type Tipo = { c: string; g: string; si: string; no: string; elige?: Exclude<keyof Catalogo, "fechas" | "vars">; libre?: string; n?: string; dias?: string; opcional?: boolean };
/** dias: texto de detrás del número; vacío o 0 = desde siempre (menos en «alta»). */
export const TIPOS: Tipo[] = [
  { c: "abrio", g: "Lo que hace con tus emails", si: "Ha abierto algún email", no: "No ha abierto ningún email", dias: "en los últimos días" },
  { c: "clic", g: "Lo que hace con tus emails", si: "Ha hecho clic", no: "No ha hecho clic", dias: "en los últimos días" },
  { c: "sin_abrir", g: "Lo que hace con tus emails", si: "Lleva sin abrir al menos", no: "Lleva sin abrir menos de", n: "emails seguidos" },
  { c: "recibidos", g: "Lo que hace con tus emails", si: "Ha recibido al menos", no: "Ha recibido menos de", n: "emails" },
  { c: "campana_abrio", g: "Lo que hace con tus emails", si: "Abrió el email", no: "No abrió el email", elige: "emails" },
  { c: "campana_clic", g: "Lo que hace con tus emails", si: "Hizo clic en el email", no: "No hizo clic en el email", elige: "emails" },
  { c: "campana_recibio", g: "Lo que hace con tus emails", si: "Recibió el email", no: "No recibió el email", elige: "emails" },
  { c: "whatsapp", g: "Lo que hace con tus emails", si: "Escribió por WhatsApp desde un email", no: "No ha escrito por WhatsApp desde un email" },
  { c: "formulario", g: "Ventas", si: "Completó el formulario", no: "No ha completado el formulario", elige: "formularios", dias: "en los últimos días" },
  { c: "cita", g: "Ventas", si: "Reservó una llamada", no: "No ha reservado llamada", elige: "citas", opcional: true, dias: "en los últimos días" },
  { c: "clienta", g: "Ventas", si: "Ya es cliente", no: "Todavía no es cliente" },
  { c: "lista", g: "Cómo está organizado", si: "Está en la lista", no: "No está en la lista", elige: "listas" },
  { c: "etiqueta", g: "Cómo está organizado", si: "Tiene la etiqueta", no: "No tiene la etiqueta", libre: "etiqueta" },
  { c: "crm_etiqueta", g: "Cómo está organizado", si: "Tiene en el CRM la etiqueta", no: "No tiene en el CRM la etiqueta", libre: "etiqueta del CRM" },
  { c: "en_secuencia", g: "Cómo está organizado", si: "Está ahora en la secuencia", no: "No está ahora en la secuencia", elige: "secuencias" },
  { c: "hizo_secuencia", g: "Cómo está organizado", si: "Ha pasado por la secuencia", no: "Nunca ha pasado por la secuencia", elige: "secuencias" },
  { c: "alta", g: "Quién es", si: "Se apuntó hace menos de", no: "Se apuntó hace más de", dias: "días" },
  { c: "email", g: "Quién es", si: "Su email contiene", no: "Su email no contiene", libre: "@gmail.com" },
  { c: "nombre", g: "Quién es", si: "Su nombre contiene", no: "Su nombre no contiene", libre: "Ana" },
];
export const tipoDe = (c: string) => TIPOS.find((t) => t.c === c);
export const incompleta = (r: Regla) => { const t = tipoDe(r.c); return !t || (!!(t.elige || t.libre) && !t.opcional && !r.v?.trim()); };
export function describirRegla(r: Regla, cat: Catalogo): string {
  const t = tipoDe(r.c); if (!t) return "condición desconocida";
  const v = t.elige ? r.v ? `«${cat[t.elige].find((o) => o.v === r.v)?.t ?? "ya no existe"}»` : t.opcional ? "" : "…" : t.libre ? `«${r.v || "…"}»` : "";
  const que = r.op === "no" ? t.no : t.si;
  return [que[0].toLowerCase() + que.slice(1), v, t.n && `${r.n ?? 1} ${t.n}`, t.dias && (r.c === "alta" ? `${r.dias || 1} días` : r.dias ? `(últimos ${r.dias} días)` : "")].filter(Boolean).join(" ");
}
/** En minúscula, para seguir a «Si…» o «Esperar hasta que…». */
export const describir = (rs: Reglas | undefined, cat: Catalogo) => rs?.reglas.length ? rs.reglas.map((r) => describirRegla(r, cat)).join(rs.modo === "alguna" ? " o " : " y ") : "sin condiciones";
