// Varios mensajes seguidos en uno («tanda»): cómo se agrupan en la lista y qué pasos de la secuencia se pueden juntar.
// Funciones puras para poder probarlas con `node --test`.
import type { Envio, Paso } from "./datos";

export const MAX_TANDA = 10;

/** Junta los envíos de una misma tanda, en su orden; los sueltos van solos. Mantiene el orden de la lista. */
export function porTandas<T extends Pick<Envio, "id" | "tanda" | "tanda_orden">>(l: T[]): T[][] {
  const m = new Map<string, T[]>();
  for (const e of l) { const k = e.tanda ?? e.id; m.set(k, [...(m.get(k) ?? []), e]); }
  return [...m.values()].map((t) => t.sort((a, b) => (a.tanda_orden ?? 0) - (b.tanda_orden ?? 0)));
}

/** Estado del conjunto: lo que aún se mueve manda; después, si algo ha fallado. */
export function estadoTanda(t: Pick<Envio, "estado">[]): Envio["estado"] {
  for (const e of ["enviando", "programado", "borrador", "con_fallos", "enviado"] as const) if (t.some((x) => x.estado === e)) return e;
  return "cancelado";
}

/** Cambia de sitio un elemento. */
export function mover<T>(l: T[], i: number, a: number): T[] {
  if (a < 0 || a >= l.length) return l;
  const x = [...l]; x.splice(a, 0, ...x.splice(i, 1)); return x;
}

const MARGEN = 15 * 60000;
const soloMensajes = (p: Paso) => p.acciones.length > 0 && p.acciones.every((a) => a.tipo === "mensaje");
/** Paso al que se puede juntar este: el que va justo antes, a 15 min como mucho, los dos solo con mensajes, encendidos, sin repetir y sin hacer. */
export function juntable(linea: { p: Paso; at: Date | null }[], i: number, pendiente: (p: Paso) => boolean): Paso | null {
  const x = linea[i], y = linea[i - 1];
  if (!x?.at || !y?.at || +x.at - +y.at > MARGEN) return null;
  const vale = (p: Paso) => soloMensajes(p) && !p.repetir && p.activo !== false && pendiente(p);
  return vale(x.p) && vale(y.p) && x.p.acciones.length + y.p.acciones.length <= MAX_TANDA ? y.p : null;
}
/** Pasa los mensajes de `de` al final de `a` y quita `de`. */
export const juntar = (pasos: Paso[], a: string, de: string): Paso[] => {
  const q = pasos.find((p) => p.id === de);
  return q ? pasos.filter((p) => p.id !== de).map((p) => p.id === a ? { ...p, acciones: [...p.acciones, ...q.acciones] } : p) : pasos;
};
