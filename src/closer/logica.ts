// Lógica del panel de closers: estados de llamada (sobre los de Calendarios), resultados, chips, semáforo de alta y métricas.
import type { LlamadaCloser, Resultado } from "./datos";

export type EstadoUI = "pendiente" | "realizada" | "no_asiste" | "cancelada" | "reagendar" | "no_cualifica";
export const ESTADOS_UI: { k: EstadoUI; t: string; color: string }[] = [
  { k: "pendiente", t: "Pendiente", color: "azul" },
  { k: "realizada", t: "Realizada", color: "verde" },
  { k: "no_asiste", t: "No asiste", color: "rojo" },
  { k: "cancelada", t: "Cancelada", color: "gris" },
  { k: "reagendar", t: "Reagendar", color: "amarillo" },
  { k: "no_cualifica", t: "No cualifica", color: "morado" },
];
/** Estado de Calendarios → estado del panel. */
export function estadoUI(e: string): EstadoUI {
  switch (e) {
    case "realizada": case "cerrada": case "no_cerrada": return "realizada";
    case "realizada_no_cualifica": case "no_cualifica_pre": return "no_cualifica";
    case "no_asiste": return "no_asiste";
    case "cancelada": case "reagendada": return "cancelada";
    case "pendiente_reagenda": return "reagendar";
    default: return "pendiente"; // agendada, pendiente_setteo, confirmada, contactada
  }
}
/** Estado del panel → estado de Calendarios (se conserva el de antes si ya era de ese grupo). */
export function estadoCita(ui: EstadoUI, l: Pick<LlamadaCloser, "estado" | "inicio">, resultado?: Resultado | null): string {
  if (estadoUI(l.estado) === ui && ui !== "realizada" && ui !== "no_cualifica") return l.estado;
  switch (ui) {
    case "pendiente": return "agendada";
    case "realizada": return resultado === "cerrada" || resultado === "reserva" ? "cerrada" : resultado === "no_entra" ? "no_cerrada" : "realizada";
    case "no_asiste": return "no_asiste";
    case "cancelada": return "cancelada";
    case "reagendar": return "pendiente_reagenda";
    case "no_cualifica": return new Date(l.inicio) < new Date() ? "realizada_no_cualifica" : "no_cualifica_pre";
  }
}

export const RESULTADOS: { k: Resultado; t: string; color: string }[] = [
  { k: "sin_cerrar", t: "Sin cerrar", color: "gris" },
  { k: "en_fup", t: "En FUp", color: "amarillo" },
  { k: "reserva", t: "Reserva", color: "azul" },
  { k: "cerrada", t: "Cerrada", color: "verde" },
  { k: "no_entra", t: "No entra", color: "rojo" },
];
export const resultadoDe = (k: string | null | undefined) => RESULTADOS.find((r) => r.k === k) ?? null;
export const esCierre = (l: Pick<LlamadaCloser, "resultado">) => l.resultado === "cerrada" || l.resultado === "reserva";

export const METODOS_PAGO = ["Tarjeta", "Transferencia", "Bizum", "PayPal", "Financiado", "Pago en plazos (nuestro)", "Otro"];
export const FRENOS = ["Dinero", "Pareja / familia", "Tiempo", "Miedo a no conseguirlo", "Confianza en nosotros", "Lo tiene que pensar", "Ya probó antes y no funcionó", "Salud / médico", "Otro"];
export const MOTIVOS_NO_ENTRA = ["No le encaja el precio", "No es el momento", "No cree que funcione", "Prefiere otra opción", "No cualifica", "Otro"];

// ───── Semáforo de alta ─────
// Control del alta: el closer no marca nada a mano; cada check se pone solo (y lo hará la automatización de alta cuando exista).
export const CHECKS_ALTA = [
  { k: "pago", t: "Pago OK", auto: "Se marca solo cuando lo recolectado cubre lo contratado (o cuando llegue el pago completo)" },
  { k: "inicio", t: "Inicio", auto: "Se marca solo al poner la fecha de inicio del programa" },
  { k: "coach", t: "Coach", auto: "Se marca solo al asignar coach" },
  { k: "grupo", t: "Grupo WA", auto: "Se marcará solo cuando el alta automática cree el grupo de WhatsApp" },
] as const;
export type CheckAlta = (typeof CHECKS_ALTA)[number]["k"];
export function checksAlta(l: LlamadaCloser): Record<CheckAlta, boolean> {
  const c = Number(l.contratado) || 0, r = Number(l.recolectado) || 0;
  return { pago: !!l.pago_ok || (c > 0 && r >= c), inicio: !!l.inicio_programa, coach: !!l.coach?.trim(), grupo: !!l.grupo_wa };
}
export const faltaAlta = (l: LlamadaCloser) => esCierre(l) && Object.values(checksAlta(l)).some((x) => !x);

// ───── Fechas ─────
export const inicioDia = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const finDia = (d = new Date()) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
export const esHoy = (s: string | null | undefined) => !!s && new Date(s).toDateString() === new Date().toDateString();
/** Follow-up: vencido (antes de hoy), hoy o futuro. */
export function fupEstado(s: string | null | undefined): "vencido" | "hoy" | "futuro" | null {
  if (!s) return null;
  const f = new Date(s);
  if (f < inicioDia()) return "vencido";
  if (f <= finDia()) return "hoy";
  return "futuro";
}
export const fupAbierto = (l: LlamadaCloser) => l.resultado === "en_fup" && !!l.fup_at;

// ───── Periodos ─────
export type Periodo = "hoy" | "semana" | "webinar" | "mes";
export const PERIODOS: { k: Periodo; t: string }[] = [
  { k: "hoy", t: "Hoy" }, { k: "semana", t: "Esta semana" }, { k: "webinar", t: "Este webinar" }, { k: "mes", t: "Este mes" },
];
export function rangoPeriodo(p: Periodo, webinar: string | null): { desde: Date; hasta: Date } {
  const hoy = inicioDia();
  if (p === "hoy") return { desde: hoy, hasta: finDia() };
  if (p === "semana") { const d = new Date(hoy); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const h = new Date(d); h.setDate(h.getDate() + 7); return { desde: d, hasta: h }; }
  if (p === "webinar" && webinar) return { desde: new Date(webinar), hasta: finDia() };
  const d = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  return { desde: d, hasta: new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1) };
}

// ───── Métricas ─────
export type Metricas = {
  agendadas: number; realizadas: number; vencidas: number; asistencia: number | null;
  cerradas: number; completas: number; reservas: number; cierre: number | null;
  recolectado: number; contratado: number; comision: number;
};
export function metricas(ls: LlamadaCloser[], desde: Date, hasta: Date): Metricas {
  const ahora = new Date();
  const en = ls.filter((l) => { const i = new Date(l.inicio); return i >= desde && i < hasta && l.estado !== "reagendada"; });
  const realizadas = en.filter((l) => estadoUI(l.estado) === "realizada" || l.estado === "realizada_no_cualifica");
  // Vencidas: las que ya tenían que haberse hecho (sin canceladas, reagendas ni las que descartamos antes de la llamada).
  const vencidas = en.filter((l) => new Date(l.inicio) < ahora && !["cancelada", "pendiente_reagenda", "no_cualifica_pre"].includes(l.estado));
  const cierres = en.filter(esCierre);
  const completas = cierres.filter((l) => l.resultado === "cerrada").length;
  const suma = (k: "recolectado" | "contratado" | "comision") => cierres.reduce((s, l) => s + (Number(l[k]) || 0), 0);
  return {
    agendadas: en.length, realizadas: realizadas.length, vencidas: vencidas.length,
    asistencia: vencidas.length ? realizadas.length / vencidas.length : null,
    cerradas: cierres.length, completas, reservas: cierres.length - completas,
    cierre: realizadas.length ? cierres.length / realizadas.length : null,
    recolectado: suma("recolectado"), contratado: suma("contratado"), comision: suma("comision"),
  };
}

// ───── Chips (filtros rápidos) ─────
export type Chip = "hoy" | "nuevas" | "prellamada" | "fups" | "sin_resultado" | "pagos" | "alta" | "historico";
export const CHIPS: { k: Chip; t: string; ayuda: string }[] = [
  { k: "hoy", t: "Hoy", ayuda: "Llamadas de hoy y follow-ups para hoy" },
  { k: "nuevas", t: "Nuevas agendas", ayuda: "Reservadas en las últimas 48 horas" },
  { k: "prellamada", t: "Prellamada", ayuda: "Llamadas en las próximas 24 horas" },
  { k: "fups", t: "Follow-ups", ayuda: "En FUp, los vencidos y los de hoy primero" },
  { k: "sin_resultado", t: "Sin resultado", ayuda: "Llamadas que ya pasaron y siguen en Pendiente" },
  { k: "pagos", t: "Reservas / pagos pendientes", ayuda: "Reservas y cierres sin el pago confirmado" },
  { k: "alta", t: "Falta para alta", ayuda: "Cierres y reservas a los que les falta algún check del alta" },
  { k: "historico", t: "Histórico", ayuda: "Todas las llamadas, también las antiguas" },
];
export function cumpleChip(c: Chip | null, l: LlamadaCloser): boolean {
  const ahora = Date.now();
  const i = new Date(l.inicio).getTime();
  switch (c) {
    case null: case "historico": return true;
    case "hoy": return esHoy(l.inicio) || (fupAbierto(l) && fupEstado(l.fup_at) !== "futuro");
    case "nuevas": return new Date(l.created_at).getTime() >= ahora - 48 * 3600e3;
    case "prellamada": return i >= ahora && i <= ahora + 24 * 3600e3 && estadoUI(l.estado) === "pendiente";
    case "fups": return fupAbierto(l);
    case "sin_resultado": return new Date(l.fin || l.inicio).getTime() < ahora && estadoUI(l.estado) === "pendiente";
    case "pagos": return l.resultado === "reserva" || (l.resultado === "cerrada" && !l.pago_ok);
    case "alta": return faltaAlta(l);
  }
}

// ───── Formato ─────
export const euros = (v: number | string | null | undefined) => { const n = v == null || v === "" ? null : Number(v); return n == null || isNaN(n) ? "—" : n.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: n % 1 ? 2 : 0 }); };
export const pct = (n: number | null) => (n == null ? "—" : Math.round(n * 100) + " %");
export const fechaHora = (s: string) => new Date(s).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const fechaCorta = (s: string) => new Date(s).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
/** Valor para un <input type="datetime-local"> en hora local. */
export const aLocal = (s: string | null | undefined) => { if (!s) return ""; const d = new Date(s); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
export const deLocal = (s: string) => (s ? new Date(s).toISOString() : "");
