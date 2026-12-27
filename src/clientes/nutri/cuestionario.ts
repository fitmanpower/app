// Preguntas de la evaluación inicial: cuáles tocan, si falta algo y cómo se leen. Las comparten el enlace de bienvenida, la ficha y la función mkt-onboarding.
import PREGUNTAS from "./evaluacion-preguntas.json";

export type Respuestas = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type PreguntaEv = {
  id: string; texto: string; ayuda?: string; obligatoria?: boolean;
  /** comidas = cuántas y a qué horas (horasComida); siNo = «No» o lo que cuente; quitar = todo puesto y se quita lo que no quiere. */
  tipo: "text" | "area" | "number" | "date" | "radio" | "check" | "siNo" | "comidas" | "quitar";
  opciones?: string[]; grupos?: { t: string; o: string[] }[];
  /** check: la que quita las demás, y el nombre de la casilla para escribir otra. */ ninguna?: string; otro?: string;
  /** check: se guarda como texto, separado por comas. */ enTexto?: boolean;
  /** Se puede contestar hablando. */ audio?: boolean;
  /** Solo sale si otra respuesta es (o no es) esa. */ si?: { id: string; es?: string; no?: string };
  /** Ya viene de la venta: solo se pregunta si falta. */ contacto?: boolean;
  /** siNo: qué se pide si dice que sí. */ detalle?: string;
  /** number: botón para no contestarla. Guarda «Sí» en ese id. */ noDecir?: { id: string; texto: string }; unidad?: string; min?: number; max?: number;
};
export type SeccionEv = { titulo: string; intro?: string; preguntas: PreguntaEv[] };
export const SECCIONES_EV = PREGUNTAS as SeccionEv[];
/** Lo que ya no se pregunta aquí: lo habla el coach en la primera llamada. */
export const PARA_LA_LLAMADA = ["Cuáles son sus fortalezas", "Qué hace después de un día en que come más de lo que quería"];
/** Preguntas de la evaluación larga, para seguir leyendo lo que ya se contestó. */
const ANTES: Record<string, string> = {
  evento: "Evento o fecha para lograrlo", motivacion: "Qué le motivará", obstaculos: "Obstáculos", pensamientos: "Pensamientos con los que se identifica", fortalezas: "Fortalezas", dia: "Un día normal",
  relEj: "Relación con el ejercicio", gym: "Pensamientos sobre el gimnasio", horas: "Horas de trabajo a la semana", horarios: "Horarios de trabajo", actividades: "Otras actividades", dietas: "Dietas que ha hecho", facil: "Lo más fácil de las dietas",
  dificil: "Lo más difícil de las dietas", despues: "Qué hace después de un descontrol", obstComida: "Obstáculos con la comida", leche: "Leche en el desayuno", platosFav: "Platos indispensables", indispensable: "Alimento indispensable",
  fPdes: "Proteína en desayuno y snacks", fCdes: "Hidratos en desayuno y snacks", fGdes: "Grasa en desayuno y snacks", fPcom: "Proteína en comida y cena", fCcom: "Hidratos en comida y cena", fGcom: "Grasa en comida y cena", contraDesc: "Contraindicaciones",
};

export const vacia = (v: unknown) => v == null || (Array.isArray(v) ? !v.length : !String(v).trim());
export const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : String(v ?? "").split(",")).map((x) => x.trim()).filter(Boolean);
/** ¿Toca esta pregunta? «tiene» = datos de contacto que ya se saben. */
export function toca(q: PreguntaEv, a: Respuestas, tiene: string[] = []): boolean {
  if (q.contacto) return !tiene.includes(q.id);
  if (!q.si) return true;
  const v = a[q.si.id], es = (x: string) => (Array.isArray(v) ? v.includes(x) : v === x);
  return q.si.es !== undefined ? es(q.si.es) : !es(q.si.no ?? "");
}
const noDice = (q: PreguntaEv, a: Respuestas) => !!q.noDecir && a[q.noDecir.id] === "Sí";
/** Años cumplidos. null = la fecha no vale. */
export function edadDe(nac: unknown, hoy = new Date().toISOString().slice(0, 10)): number | null {
  const s = String(nac ?? ""); if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s > hoy) return null;
  return Number(hoy.slice(0, 4)) - Number(s.slice(0, 4)) - (hoy.slice(5) < s.slice(5) ? 1 : 0);
}
/** Por qué no se puede seguir, o null. */
export function pega(q: PreguntaEv, a: Respuestas, hoy?: string): string | null {
  const v = a[q.id];
  if (noDice(q, a)) return null;
  if (vacia(v)) return !q.obligatoria ? null : q.tipo === "siNo" && v !== undefined ? "Escríbelo en una línea, o elige «No»." : q.tipo === "check" ? "Marca al menos una." : "Contesta para seguir.";
  if (q.tipo === "number") { const n = parseFloat(String(v).replace(",", ".")); if (!Number.isFinite(n) || (q.min != null && n < q.min) || (q.max != null && n > q.max)) return `Pon un número entre ${q.min} y ${q.max}${q.unidad ? ` ${q.unidad}` : ""}.`; }
  if (q.tipo === "date") { const e = edadDe(v, hoy); if (e == null || e < 12 || e > 100) return "Revisa la fecha."; }
  if (q.id === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim())) return "Revisa el email.";
  if (q.id === "tel" && String(v).replace(/\D/g, "").length < 9) return "Revisa el teléfono.";
  return null;
}
/** Deja las respuestas como las usan la calculadora, el menú y la ficha: la edad sale de la fecha y se quita lo que no tocaba. */
export function cerrar(a: Respuestas, hoy?: string): Respuestas {
  const r: Respuestas = { ...a };
  for (const q of SECCIONES_EV.flatMap((s) => s.preguntas)) if (!q.contacto && !toca(q, a)) delete r[q.id];
  if (r.afecta === "Sí") delete r.peso;
  // «72,5 kg» se guarda como 72.5.
  for (const q of SECCIONES_EV.flatMap((s) => s.preguntas)) if (q.tipo === "number" && !vacia(r[q.id])) { const n = parseFloat(String(r[q.id]).replace(",", ".")); if (Number.isFinite(n)) r[q.id] = String(n); }
  const e = edadDe(r.nac, hoy); if (e != null) r.edad = String(e);
  if (!vacia(r.dolorDesc)) r.dolor = /^no\.?$/i.test(String(r.dolorDesc).trim()) ? "No" : "Sí";
  if (!vacia(r.comidas) && vacia(r.noQuiere)) r.noQuiere = "Nada";
  return r;
}
/** Lo contestado, con su pregunta y en orden. Las de la evaluación larga, al final. */
export function leidas(a: Respuestas): { id: string; t: string; v: string }[] {
  const uno = (id: string, t: string) => ({ id, t, v: Array.isArray(a[id]) ? a[id].join(", ") : String(a[id] ?? "").trim() });
  return [...SECCIONES_EV.flatMap((s) => s.preguntas).flatMap((q) => [uno(q.id, q.texto), ...(noDice(q, a) ? [{ id: q.noDecir!.id, t: q.noDecir!.texto, v: "Sí" }] : []), ...(q.tipo === "comidas" ? [uno("horasComida", "A qué horas")] : [])]),
    ...Object.entries(ANTES).map(([id, t]) => uno(id, t))].filter((x) => x.v);
}
/** Las preguntas tal como se guardan junto a las respuestas, para enseñarlas en su ficha. */
export function seccionesDe(a: Respuestas): { t: string; q: { id: string; l: string }[] }[] {
  const viejas = Object.entries(ANTES).filter(([id]) => !vacia(a[id])).map(([id, l]) => ({ id, l }));
  return [...SECCIONES_EV.map((s) => ({ t: s.titulo, q: s.preguntas.flatMap((q) => [{ id: q.id, l: q.texto }, ...(noDice(q, a) ? [{ id: q.noDecir!.id, l: q.noDecir!.texto }] : []), ...(q.tipo === "comidas" ? [{ id: "horasComida", l: "A qué horas" }] : [])]) })),
    ...(viejas.length ? [{ t: "De su evaluación anterior", q: viejas }] : [])];
}
// ───── Horas de las comidas: «Desayuno 08:00, Comida 14:00, Cena 21:00» ─────
const HORAS: Record<string, [string, string][]> = {
  "3": [["Desayuno", "08:00"], ["Comida", "14:00"], ["Cena", "21:00"]], "4": [["Desayuno", "08:00"], ["Comida", "14:00"], ["Merienda", "18:00"], ["Cena", "21:00"]],
  "5": [["Desayuno", "08:00"], ["Media mañana", "11:00"], ["Comida", "14:00"], ["Merienda", "18:00"], ["Cena", "21:00"]],
};
/** Las de siempre para ese número de comidas, con las que ya haya cambiado. */
export function horasDe(comidas: unknown, puestas: unknown): [string, string][] {
  const p = new Map(lista(puestas).map((x) => [x.replace(/\s*\d{1,2}:\d{2}$/, ""), x.match(/\d{1,2}:\d{2}$/)?.[0]]));
  return (HORAS[String(comidas)] ?? []).map(([t, h]) => [t, p.get(t)?.padStart(5, "0") ?? h]);
}
export const textoHoras = (hs: [string, string][]) => hs.map(([t, h]) => `${t} ${h}`).join(", ");
