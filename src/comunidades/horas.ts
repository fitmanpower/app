// Horas de Comunidades: se leen y se escriben siempre en hora de España, esté donde esté el ordenador.
// Funciones puras para poder probarlas con `node --test`.
import type { Hito, Paso } from "./datos";

const ZONA = { timeZone: "Europe/Madrid" } as const;
const PARED = new Intl.DateTimeFormat("en-GB", { ...ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const pared = (t: number) => Object.fromEntries(PARED.formatToParts(new Date(t)).map((x) => [x.type, x.value]));

/** Instante UTC de una fecha (YYYY-MM-DD) y hora (HH:MM) de Madrid. */
export function madrid(fecha: string, hora: string) {
  const [y, m, d] = fecha.split("-").map(Number), [h, mi] = hora.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const p = pared(guess);
  return guess - (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess);
}
/** Día de Madrid (YYYY-MM-DD) de un instante. */
export function diaMadrid(t: number | Date) { const p = pared(+t); return `${p.year}-${p.month}-${p.day}`; }

/** Hora de un paso (repetición n), igual que mkt_com_paso_at en SQL. */
export function pasoAt(hitos: Hito[], p: Paso, n = 0): Date | null {
  const h = hitos.find((x) => x.k === p.ancla);
  if (!h?.at) return null;
  const u = { min: 60000, h: 3600000, d: 86400000 }[p.unidad ?? "d"];
  let t = Date.parse(h.at) + (p.antes ? -1 : 1) * (p.cuanto || 0) * u;
  if (p.unidad === "d" && /^\d{1,2}:\d{2}$/.test(p.hora ?? "")) t = madrid(diaMadrid(t), p.hora!);
  if (n > 0 && p.repetir) t += n * Math.max(1, p.repetir.cada || 1) * { h: 3600000, d: 86400000, sem: 604800000 }[p.repetir.unidad ?? "d"];
  return new Date(t);
}

// ─────────────── campos <input type="datetime-local">
/** Instante guardado → valor del campo, en hora de España. */
export function aCampo(iso?: string | null): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (isNaN(t)) return "";
  const p = pared(t);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/** Valor del campo → instante. Vacío o con el año a medio escribir = null. */
export function deCampo(v: string): string | null {
  const m = /^(2\d{3}-\d\d-\d\d)T(\d\d:\d\d)/.exec(v);
  return m ? new Date(madrid(m[1], m[2])).toISOString() : null;
}

// ─────────────── cómo se leen
/** «11:05» */
export const horaDe = (d: Date) => d.toLocaleTimeString("es-ES", { ...ZONA, hour: "2-digit", minute: "2-digit" });
/** «Domingo, 10 de enero» (con el año si no es el de ahora). */
export function diaLargo(d: Date, ahora = Date.now()) {
  const t = d.toLocaleDateString("es-ES", { ...ZONA, weekday: "long", day: "numeric", month: "long", ...(diaMadrid(d).slice(0, 4) !== diaMadrid(ahora).slice(0, 4) ? { year: "numeric" } : {}) });
  return t[0].toUpperCase() + t.slice(1);
}
/** «dom, 10 ene, 11:05» */
export const diaCorto = (d: Date) => d.toLocaleString("es-ES", { ...ZONA, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** «hoy», «mañana» o nada. */
export function cerca(d: Date, ahora: number) {
  const dias = Math.round((Date.parse(diaMadrid(d)) - Date.parse(diaMadrid(ahora))) / 86400000);
  return dias === 0 ? "hoy" : dias === 1 ? "mañana" : "";
}
/** Minutos que tarda un mensaje en llegar a todos los grupos, con las pausas y el tope por minuto de la cola. */
export function minutosCola(grupos: number, a: { pausa_min: number; pausa_max: number; max_por_minuto: number } | null) {
  return Math.ceil((grupos * Math.max(((a?.pausa_min ?? 5) + (a?.pausa_max ?? 15)) / 2, 60 / Math.max(1, a?.max_por_minuto ?? 6))) / 60);
}
/** Junta por día (de Madrid) una lista ya ordenada; los que no tienen fecha van al final. */
export function porDias<T extends { at: Date | null }>(l: T[]): { dia: string; at: Date | null; filas: T[] }[] {
  const out: { dia: string; at: Date | null; filas: T[] }[] = [];
  for (const x of l) {
    const dia = x.at ? diaMadrid(x.at) : "";
    if (out.at(-1)?.dia !== dia) out.push({ dia, at: x.at, filas: [] });
    out.at(-1)!.filas.push(x);
  }
  return out;
}
