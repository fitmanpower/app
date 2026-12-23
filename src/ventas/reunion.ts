// Enlace de la videollamada de una llamada agendada, para entrar con un clic desde las tablas y los chats.
import { ACTIVAS } from "./logica.ts";

/** Lo mínimo de una cita para saber si se puede entrar a su reunión. */
export type Reunion = { inicio: string; fin: string | null; estado: string; meet_url: string | null };

/** Se deja entrar hasta 2 h después de la hora de fin, por si la llamada empieza tarde o se alarga. */
const MARGEN = 2 * 36e5;

/** ¿La llamada sigue en pie, tiene enlace y no ha pasado? */
export function sePuedeEntrar(c: Reunion | null | undefined, ahora = Date.now()): boolean {
  return !!c?.meet_url && ACTIVAS.includes(c.estado) && Date.parse(c.fin || c.inicio) + MARGEN > ahora;
}
/** De varias llamadas de la misma persona, la próxima a la que se puede entrar. */
export function proximaReunion<T extends Reunion>(cs: T[], ahora = Date.now()): T | null {
  return cs.filter((c) => sePuedeEntrar(c, ahora)).sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio))[0] ?? null;
}
export const nombreReunion = (url: string) => (/zoom\.us/i.test(url) ? "Zoom" : /meet\.google\./i.test(url) ? "Meet" : "la reunión");
