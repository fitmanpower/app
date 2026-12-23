// Tipo de cada llamada del calendario (venta, contratación, equipo, clientes u otra) y estado simple de las que no son de venta.
// Solo las de venta llevan resultado (cerrada, follow-up, no cerrada…). El resto está pendiente o realizada (o no vino / cancelada).
import type { Agenda, Cita } from "./logica";

export type TipoCita = "leads" | "contratacion" | "equipo" | "clientes" | "otro";
/** Mismas claves que TIPOS_CALENDARIO (mkt_agendas.tipo). */
export const TIPOS_CITA: { k: TipoCita; t: string; i: string; color: string }[] = [
  { k: "leads", t: "Venta", i: "💰", color: "#b98900" },
  { k: "contratacion", t: "Contratación", i: "🧑‍💼", color: "#4f46e5" },
  { k: "equipo", t: "Equipo", i: "👥", color: "#0891b2" },
  { k: "clientes", t: "Clientes", i: "🤝", color: "#4d7c0f" },
  { k: "otro", t: "Otras", i: "📌", color: "#64748b" },
];
export const tipoInfo = (k: TipoCita) => TIPOS_CITA.find((t) => t.k === k)!;

/** Lo que el calendario necesita de la grabación de una llamada. */
export type GrabCita = { id: string; cita_id: string; estado: string; es_equipo?: boolean | null; mkt_llamada_tipos?: { clave: string } | null };
export type Grabs = Map<string, GrabCita>;

/** Tipo de una llamada: el de su calendario. Las sueltas (sin calendario) usan el tipo de llamada de su grabación. */
export function tipoCita(c: Pick<Cita, "agenda_id">, agendas: Pick<Agenda, "id" | "tipo">[], grab?: Pick<GrabCita, "es_equipo" | "mkt_llamada_tipos"> | null): TipoCita {
  const a = c.agenda_id ? agendas.find((x) => x.id === c.agenda_id) : undefined;
  if (a) { const t = a.tipo || "leads"; return TIPOS_CITA.some((x) => x.k === t) ? t as TipoCita : "otro"; }
  const clave = grab?.mkt_llamada_tipos?.clave ?? "";
  if (grab?.es_equipo || clave === "equipo") return "equipo";
  if (clave === "venta" || clave === "follow_up") return "leads";
  if (clave.startsWith("contratacion")) return "contratacion";
  if (clave === "onboarding" || clave === "seguimiento") return "clientes";
  return "otro";
}

/** Estados de las llamadas que no son de venta. guarda = estado de mkt_citas que se escribe al elegirlo. */
export const ESTADOS_SIMPLES: { k: string; t: string; color: string; guarda: string; ayuda: string }[] = [
  { k: "s_pendiente", t: "Pendiente", color: "#3b82f6", guarda: "agendada", ayuda: "Aún no se ha hecho" },
  { k: "s_realizada", t: "Realizada", color: "#16a34a", guarda: "realizada", ayuda: "Ya se hizo. Se marca sola cuando hay grabación" },
  { k: "s_no_asiste", t: "No asiste", color: "#9ca3af", guarda: "no_asiste", ayuda: "No se presentó" },
  { k: "s_cancelada", t: "Cancelada", color: "#9ca3af", guarda: "cancelada", ayuda: "No se va a hacer" },
];
const PENDIENTES = ["agendada", "pendiente_setteo", "confirmada", "contactada"];
const CANCELADAS = ["cancelada", "pendiente_reagenda", "no_cualifica_pre", "reagendada"];
export function estadoSimple(estado: string) {
  const k = PENDIENTES.includes(estado) ? "s_pendiente" : estado === "no_asiste" ? "s_no_asiste" : CANCELADAS.includes(estado) ? "s_cancelada" : "s_realizada";
  return ESTADOS_SIMPLES.find((e) => e.k === k)!;
}

/** Grabación que ya se puede abrir. */
export const conVideo = (g?: GrabCita | null) => (g?.estado === "lista" ? g : null);
