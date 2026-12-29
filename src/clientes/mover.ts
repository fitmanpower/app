// Mover tareas y programas de una clienta a otro día (arrastrando en su calendario). Lógica pura.
import { addD, daysBetween } from "./base.ts";
import type { Doc } from "./modelo";

/** Lo hecho y lo marcado como «no realizado» es historial: al mover el programa se queda en su día. */
export const porHacer = (t: Doc) => !t.done && t.result !== "missed";

/** Cambios de fecha al mover un programa n días, y la fecha de archivado si dependía de su final. */
export function moverPrograma(tareas: Doc[], programaId: string, n: number, archivarEl?: string | null): { fechas: { id: string; date: string }[]; archivarEl: string | null } {
  const suyas = tareas.filter((t) => t.programId === programaId);
  const fechas = suyas.filter(porHacer).map((t) => ({ id: t.id, date: addD(String(t.date), n) }));
  // El archivado cae justo al acabar la última semana del programa: si es el de este programa, se mueve con él.
  const ult = suyas.map((t) => String(t.date)).sort().pop();
  const falta = ult && archivarEl ? daysBetween(ult, archivarEl) : 0;
  return { fechas, archivarEl: n && fechas.length && archivarEl && falta >= 1 && falta <= 7 ? addD(archivarEl, n) : null };
}
