// Avisos sobre las clientas que comparten el Inicio del Planificador y el Inicio del entrenador.
import { addD, mon } from "./base.ts";

export type TareaAviso = { type: string; title?: string | null; date: string; done?: boolean | null };

/** Tipos que hace la clienta en la app (los mensajes programados y recordatorios no cuentan como «sin completar»). */
const DE_CLIENTA = new Set(["workout", "cardio", "habito", "metricas", "foto", "formulario", "video", "documento"]);
/** Lo que se suele programar cada semana: entreno, pasos y fotos de comida. */
const BLOQUES: [string, (x: TareaAviso) => boolean][] = [
  ["entreno", (x) => x.type === "workout" || x.type === "cardio"],
  ["pasos", (x) => /paso/i.test(x.title || "")],
  ["fotos de comida", (x) => /comida|plato/i.test(x.title || "")],
];

/** Tareas de hace 2 días o más (hasta 2 semanas atrás) sin completar, de la más antigua a la más reciente. */
export function sinCompletar<T extends TareaAviso>(ts: T[], hoy: string): T[] {
  const hace2 = addD(hoy, -2), hace14 = addD(hoy, -14);
  return ts.filter((x) => !x.done && DE_CLIENTA.has(x.type) && x.date <= hace2 && x.date >= hace14).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Qué falta por programar la semana que viene (entreno siempre; pasos y fotos de comida si los ha tenido el último mes). */
export function faltaProgramar(ts: TareaAviso[], hoy: string): { f: string[]; nada: boolean } {
  const nw = addD(mon(hoy), 7), nw2 = addD(nw, 7), mes = addD(mon(hoy), -28);
  const sig = ts.filter((x) => x.date >= nw && x.date < nw2), antes = ts.filter((x) => x.date >= mes && x.date < nw);
  return { f: BLOQUES.filter(([n, es]) => !sig.some(es) && (n === "entreno" || antes.some(es))).map(([n]) => n), nada: !sig.length };
}
