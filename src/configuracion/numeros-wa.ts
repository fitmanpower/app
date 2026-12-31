// Números de WhatsApp: funciones de cada uno, quién tiene acceso y qué números entran en cada apartado.
// Las reglas las aplica el servidor (20270213_mkt_wa_numeros_accesos.sql); aquí solo se muestran y se filtra lo que se ve.
export type Funcion = "setting" | "contratacion" | "closer" | "soporte" | "comunidades";
export const FUNCIONES: { k: Funcion; t: string; d: string }[] = [
  { k: "setting", t: "Setting", d: "Chats con leads, en Conversaciones" },
  { k: "contratacion", t: "Contratación", d: "Chats con candidatos, en Formularios" },
  { k: "closer", t: "Llamadas de venta", d: "Chats con quien ha agendado una llamada" },
  { k: "soporte", t: "Soporte", d: "Grupos con clientas, en Servicio" },
  { k: "comunidades", t: "Comunidades", d: "Crear grupos de campañas y enviar en ellos" },
];
export const nombreFuncion = (k: Funcion) => FUNCIONES.find((f) => f.k === k)?.t ?? k;
/** La API oficial de Meta no tiene grupos. */
export const funcionesDe = (modo: string) => FUNCIONES.filter((f) => modo !== "api" || f.k !== "soporte");
/** Las de un número personal sin tocar: las que da el puesto de su dueño (igual que mkt_wa_funciones_auto). */
export const funcionesPuesto = (uso: string): Funcion[] => (uso === "closer" ? ["closer"] : uso === "soporte" ? ["soporte"] : ["setting", "contratacion"]);

type N = { numero: string; equipo_id: string | null; funciones: Funcion[] };
/** Setting: todos los chats menos los de números que no son de setting. */
export const filtroSetting = (l: N[]) => ({ sin: l.filter((n) => !n.funciones.includes("setting")).map((n) => n.numero) });
/** Llamadas de venta: los números con esa función. De una llamada concreta, el de su closer y los de la empresa; si no hay ninguno, todos. */
export function filtroCloser(l: N[], equipoId?: string | null) {
  const cl = l.filter((n) => n.funciones.includes("closer"));
  const suyos = equipoId === undefined ? cl : cl.filter((n) => !n.equipo_id || n.equipo_id === equipoId);
  return { solo: (suyos.length ? suyos : cl).map((n) => n.numero) };
}
/** «Administradores, Setters y Ana»: quién puede usar un número de empresa. */
export function quienAccede(n: { puestos: string[]; personas: string[] }, puestos: { k: string; t: string }[], equipo: { id: string; nombre: string }[]): string {
  const l = ["Administradores", ...puestos.filter((p) => p.k !== "admin" && n.puestos.includes(p.k)).map((p) => plural(p.t)), ...equipo.filter((p) => n.personas.includes(p.id)).map((p) => p.nombre)];
  return l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}` : l[0];
}
/** «Setter» → «Setters». Los de varias palabras o que ya acaban en s se quedan igual. */
export const plural = (t: string) => (/^\S+[^s\s]$/i.test(t) && !/ing$/i.test(t) ? t + (/[aeiouáéíóú]$/i.test(t) || /er$/i.test(t) ? "s" : "es") : t);
