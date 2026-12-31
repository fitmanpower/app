// Mover o duplicar tareas y programas al arrastrarlos a otro día. Lógica pura.
import { addD, daysBetween } from "./base.ts";
import type { Doc } from "./modelo";

/** Lo hecho y lo marcado como «no realizado» es historial: al mover el programa se queda en su día. */
export const porHacer = (t: Doc) => !t.done && t.result !== "missed";

/** Programa al que pertenece una tarea en el calendario. Cada copia del programa lleva su propia «tanda» para no mezclarse con el original. */
export const grupoPrograma = (t: Doc): string => String(t.tanda || t.programId || "");

/** Copia pendiente de una tarea en otro día: lleva lo programado, pero no los resultados ni las respuestas. */
export function copiaTarea(t: Doc, id: string, date: string): Doc {
  const o: Doc = JSON.parse(JSON.stringify(t));
  for (const c of ["doneAt", "result", "rpe", "loads", "series", "res", "dur", "val", "note", "answers", "fromApp", "seen", "auto"]) delete o[c];
  return { ...o, id, date, done: false };
}

/** Copia del programa entero (también lo ya hecho, otra vez pendiente) n días después o antes. */
export function duplicarPrograma(tareas: Doc[], grupo: string, n: number, nuevoId: () => string): Doc[] {
  const tanda = nuevoId();
  return tareas.filter((t) => grupoPrograma(t) === grupo).map((t) => ({ ...copiaTarea(t, nuevoId(), addD(String(t.date), n)), tanda }));
}

/** El archivado cae justo al acabar la última semana del programa: si es el de este programa, su nueva fecha n días después. */
function archivado(suyas: Doc[], n: number, archivarEl?: string | null): string | null {
  const ult = suyas.map((t) => String(t.date)).sort().pop();
  const falta = ult && archivarEl ? daysBetween(ult, archivarEl) : 0;
  return n && archivarEl && falta >= 1 && falta <= 7 ? addD(archivarEl, n) : null;
}
/** Al duplicar hacia delante, la clienta no se archiva hasta acabar la copia. */
export const archivadoAlDuplicar = (tareas: Doc[], grupo: string, n: number, archivarEl?: string | null) =>
  n > 0 ? archivado(tareas.filter((t) => grupoPrograma(t) === grupo), n, archivarEl) : null;

/** Cambios de fecha al mover un programa n días, y la fecha de archivado si dependía de su final. */
export function moverPrograma(tareas: Doc[], grupo: string, n: number, archivarEl?: string | null): { fechas: { id: string; date: string }[]; archivarEl: string | null } {
  const suyas = tareas.filter((t) => grupoPrograma(t) === grupo);
  const fechas = suyas.filter(porHacer).map((t) => ({ id: t.id, date: addD(String(t.date), n) }));
  return { fechas, archivarEl: fechas.length ? archivado(suyas, n, archivarEl) : null };
}

/** Desasignar: lo pendiente del programa, lo que esperaba (él mismo o el que iba detrás) y si su archivado dependía de él. Lo ya hecho se queda. */
export function quitarPrograma(tareas: Doc[], siguientes: Doc[], programa: string, archivarEl?: string | null): { tareas: Doc[]; siguientes: Doc[]; sinArchivar: boolean } {
  const suyas = tareas.filter((t) => t.programId === programa), quitar = suyas.filter(porHacer);
  return {
    tareas: quitar, siguientes: siguientes.filter((x) => x.programId === programa || x.afterId === programa),
    sinArchivar: quitar.length > 0 && !!archivado(suyas, 1, archivarEl),
  };
}

type Semana = { days: Doc[][] };
/** En el editor de programas: lleva una tarea a otro día (o deja allí una copia si se da copiaId). Cambia el plan recibido; false = nada que hacer. */
export function llevarEnPlan(plan: Semana[], id: string, semana: number, dia: number, copiaId?: string): boolean {
  const destino = plan[semana]?.days[dia];
  if (!destino) return false;
  for (const w of plan) for (const d of w.days) {
    const i = d.findIndex((t) => t.id === id);
    if (i < 0) continue;
    if (d === destino && !copiaId) return false;
    if (copiaId) destino.push({ ...JSON.parse(JSON.stringify(d[i])), id: copiaId });
    else destino.push(...d.splice(i, 1));
    return true;
  }
  return false;
}
