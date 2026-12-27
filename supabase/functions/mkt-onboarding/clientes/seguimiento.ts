/* eslint-disable @typescript-eslint/no-explicit-any */
// Llamadas de seguimiento cada N semanas (4, 5 o 6, lo pone el entrenador en la ficha).
// Semana 0 = semana del alta. Cada 4 semanas: semanas 1-4 de trabajo y la 5 es la llamada; luego 6-8 y la 9; 10-12 y la 13…
// (llamadas en las semanas 1 + N·k). Una semana antes se le pone a la clienta un recordatorio para que la reserve.

import { addD, mon, today } from "./base.ts";
// deno-lint-ignore no-explicit-any
type Kit = Record<string, any>;

export const CADA_OPC: [string, string][] = [["", "Sin llamadas de seguimiento"], ["4", "Cada 4 semanas"], ["5", "Cada 5 semanas"], ["6", "Cada 6 semanas"]];

/** Lunes de la semana 0 (semana del alta). */
export const lunes0 = (c: any): string | null => (c?.start ? mon(c.start) : null);
export const semanaDe = (c: any, fecha: string): number | null => {
  const l0 = lunes0(c);
  return l0 ? Math.floor((Date.parse(mon(fecha)) - Date.parse(l0)) / (7 * 864e5)) : null;
};
/** Semanas de llamada (1 + N·k) hasta la semana «hasta». */
export function semanasLlamada(c: any, hasta = 104): number[] {
  const n = +c?.seguimientoCada || 0;
  if (!n || !lunes0(c)) return [];
  const r: number[] = [];
  for (let w = 1 + n; w <= hasta; w += n) r.push(w);
  return r;
}
export const lunesSemana = (c: any, w: number) => addD(lunes0(c)!, 7 * w);

/** Próxima llamada (la de esta semana cuenta mientras no termine). */
export function proximaLlamada(c: any): { semana: number; lunes: string } | null {
  const hoy = semanaDe(c, today());
  if (hoy == null) return null;
  const w = semanasLlamada(c, hoy + 60).find((x) => x >= hoy);
  return w == null ? null : { semana: w, lunes: lunesSemana(c, w) };
}

/** Tareas de recordatorio (las próximas 13) según su frecuencia. */
export const tareasSeguimiento = (c: any, hoy = today()): any[] => semanasLlamada(c).map((w) => ({ w, d: lunesSemana(c, w - 1) })).filter((x) => x.d >= hoy).slice(0, 13).map(({ w, d }) => ({
  id: crypto.randomUUID(), clientId: c.id, type: "recordatorio", date: d, time: "10:00", auto: "seguimiento",
  title: "Agenda tu llamada de seguimiento",
  text: `La semana que viene (semana ${w}) toca tu llamada de seguimiento con tu entrenador. Resérvala en la pestaña «Seguimiento» de la app.`,
}));
/** Rehace los recordatorios automáticos de la clienta (los futuros) según su frecuencia. */
export function recordatoriosSeguimiento(k: Kit, c: any) {
  const hoy = today();
  const viejos = k.d.tasksOf(c.id).filter((t: any) => t.auto === "seguimiento" && !t.done && t.date >= hoy);
  viejos.forEach((t: any) => k.del("tasks", t.id));
  const nuevos = tareasSeguimiento(c, hoy);
  nuevos.forEach((t, i) => k.put("tasks", t, i < nuevos.length - 1));
  return nuevos.length;
}
