// Lógica del panel de closers: estados de llamada (sobre los de Calendarios), resultados, chips, semáforo de alta y métricas.
import type { LlamadaCloser, Resultado } from "./datos";

// Un solo campo: el estado de la llamada (mismos estados que Calendarios, incluidos los de después: follow-up, reserva, cerrada…).
import { ACTIVAS, HECHAS, VENTAS } from "@/ventas/logica";

/** Estados que se eligen en el paso guiado de «¿Cómo ha ido la llamada?». */
export const RESULTADOS: { k: Resultado; t: string; d: string }[] = [
  { k: "cerrada", t: "Cerrada", d: "Pagado el programa completo" },
  { k: "reserva", t: "Reserva", d: "Ha pagado la señal" },
  { k: "en_fup", t: "En follow-up", d: "Hay que volver a hablar (pon el día y qué queda)" },
  { k: "no_cerrada", t: "No cerrada", d: "No compra" },
];
/** Otros finales que se pueden poner desde el aviso de llamadas sin resultado. */
export const OTROS_FINALES: { k: Resultado; t: string }[] = [
  { k: "no_asiste", t: "No asiste" },
  { k: "realizada_no_cualifica", t: "No cualifica (tras la llamada)" },
  { k: "pendiente_reagenda", t: "Pendiente de reagenda" },
  { k: "devolucion", t: "Devolución" },
];
/** Resultados de una llamada hecha que no son cierre: piden el tipo de lead (para saber en qué lanzamiento repescarle).
 *  «No asiste» no pide nada: si no vino, no hay nada que rellenar. */
export const SIN_CIERRE = ["en_fup", "no_cerrada", "realizada_no_cualifica", "devolucion"];
/** Piden el motivo, que queda en las notas (no cualifica, antes o después de la llamada, y cancelada). */
export const CON_MOTIVO = ["no_cualifica_pre", "realizada_no_cualifica", "cancelada"];
/** Piden día de follow-up (pendiente de reagenda: para volver a escribirle; cuenta como cancelada en las métricas). */
export const CON_DIA = ["en_fup", "pendiente_reagenda"];
/** Elegir uno de estos en el desplegable abre el paso guiado (piden datos). */
export const CON_PASO = ["cerrada", "reserva", ...SIN_CIERRE, "pendiente_reagenda", "no_cualifica_pre", "cancelada"];
export const esPendiente = (e: string) => ACTIVAS.includes(e);
export const esHecha = (e: string) => HECHAS.includes(e);
/** Sin resultado: aún «por hacer» o «Falta resultado» (la grabación dice que se hizo). */
export const sinResultado = (e: string) => esPendiente(e) || e === "realizada";
export const esCierre = (l: Pick<LlamadaCloser, "estado">) => VENTAS.includes(l.estado);

// ───── Lo que ve el closer ─────
/** El setter aún no ha confirmado la llamada. */
export const SIN_CONFIRMAR = ["agendada", "pendiente_setteo"];
export const sinConfirmar = (l: Pick<LlamadaCloser, "estado">) => SIN_CONFIRMAR.includes(l.estado);
/** Sin confirmar, pero ya cerca (menos de 3 h) o pasada: sale también en las demás pestañas, marcada. */
export const sinConfirmarUrgente = (l: Pick<LlamadaCloser, "estado" | "inicio">) => sinConfirmar(l) && new Date(l.inicio).getTime() - Date.now() < 3 * 3600e3;
/** Llamadas sin resultado de antes de hoy (de los últimos 30 días): las tiene que rellenar sí o sí. */
export function faltaResultado(l: Pick<LlamadaCloser, "estado" | "inicio">): boolean {
  const i = new Date(l.inicio).getTime();
  return sinResultado(l.estado) && i < inicioDia().getTime() && i > Date.now() - 30 * 864e5;
}

export const METODOS_PAGO = ["Tarjeta", "Transferencia", "Bizum", "PayPal", "Financiado", "Pago en plazos (nuestro)", "Otro"];
export const TIEMPOS_EXTRA = ["+1 semana", "+2 semanas", "+4 semanas", "+8 semanas", "+3 meses"];
/** Próximo lunes (el programa empieza siempre en lunes). */
export function proximoLunes(d = new Date()): string {
  const x = new Date(d); x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() + (((8 - x.getDay()) % 7) || 7));
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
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
/** Pasos para apuntar una venta o una reserva. El cliente recibe los datos de pago en «Pago» y paga mientras se hace el alta: por eso se confirma al final. */
export type PasoCierre = "resultado" | "producto" | "pago" | "alta" | "cobro";
export const PASOS_CIERRE: { k: PasoCierre; t: string }[] = [{ k: "resultado", t: "Resultado" }, { k: "producto", t: "Producto" }, { k: "pago", t: "Pago" }, { k: "alta", t: "Alta" }, { k: "cobro", t: "Cobro" }];
/** Por dónde se empieza: lo que ya se sabe no se vuelve a preguntar. */
export function pasoInicial(l: Pick<LlamadaCloser, "estado" | "oferta_id">, inicial: string | null | undefined, exigir?: boolean): PasoCierre {
  if (inicial !== "cerrada" && inicial !== "reserva") return "resultado";
  if (exigir) return !l.oferta_id ? "producto" : "alta";
  return l.estado === "reserva" && inicial === "cerrada" && l.oferta_id ? "pago" : "producto";
}
/** Follow-up: vencido (antes de hoy), hoy o futuro. */
export function fupEstado(s: string | null | undefined): "vencido" | "hoy" | "futuro" | null {
  if (!s) return null;
  const f = new Date(s);
  if (f < inicioDia()) return "vencido";
  if (f <= finDia()) return "hoy";
  return "futuro";
}
export const fupAbierto = (l: Pick<LlamadaCloser, "estado" | "fup_at">) => (CON_DIA.includes(l.estado) || l.estado === "reserva") && !!l.fup_at;

// ───── Lo importante que falta (sale en rojo) ─────
type ParaFaltas = Pick<LlamadaCloser, "estado" | "inicio" | "fup_at" | "resultado_motivo" | "tipo_lead" | "contratado" | "recolectado" | "pago_ok" | "inicio_programa" | "coach" | "grupo_wa"> & { fin?: string | null };
/** Solo lo que ya toca: resultado de una llamada que ya pasó, alta incompleta de una venta (y qué falta),
 *  follow-up sin día o vencido y el motivo de una «No cerrada». Una llamada futura no tiene nada que falte. */
export function faltas(l: Partial<ParaFaltas> & Pick<ParaFaltas, "estado" | "inicio">): { k: string; t: string }[] {
  const out: { k: string; t: string }[] = [];
  if (sinResultado(l.estado) && new Date(l.fin || l.inicio) < new Date()) out.push({ k: "resultado", t: "Falta resultado" });
  if (VENTAS.includes(l.estado)) {
    const ch = checksAlta(l as LlamadaCloser);
    const no = CHECKS_ALTA.filter((c) => !ch[c.k]).map((c) => c.t);
    if (no.length) out.push({ k: "alta", t: "Falta alta: " + no.join(", ") });
  }
  if (CON_DIA.includes(l.estado)) {
    if (!l.fup_at) out.push({ k: "fup", t: "Falta día de follow-up" });
    else if (fupEstado(l.fup_at) === "vencido") out.push({ k: "fup", t: "Follow-up vencido" });
  }
  // Tipo de lead en los resultados que no son cierre (solo llamadas del último mes: las antiguas no se rellenaban).
  if (SIN_CIERRE.includes(l.estado) && new Date(l.inicio).getTime() > Date.now() - 30 * 864e5 && !l.tipo_lead?.trim()) out.push({ k: "tipo", t: "Falta tipo de lead" });
  return out;
}
/** Lo que el closer tiene que rellenar (sin lo del alta que se pone solo: pago completo y grupo de WhatsApp). */
export function faltasCloser(l: LlamadaCloser): { k: string; t: string }[] {
  return faltas(l).flatMap((f) => {
    if (f.k !== "alta") return [f];
    const no = [...(!l.inicio_programa ? ["Inicio"] : []), ...(!l.coach?.trim() ? ["Coach"] : []), ...(!l.pago_metodo ? ["Forma de pago"] : [])];
    return no.length ? [{ k: "alta", t: "Falta: " + no.join(", ") }] : [];
  });
}
/** Llamadas propias de días anteriores (último mes) a las que les falta algo: salen en la ventana del día siguiente. */
export function porCompletar(l: LlamadaCloser): boolean {
  const i = new Date(l.inicio).getTime();
  // Un follow-up vencido no es un dato que falte: sale en rojo en la tabla, pero no bloquea.
  return i < inicioDia().getTime() && i > Date.now() - 30 * 864e5 && faltasCloser(l).some((f) => f.t !== "Follow-up vencido");
}

// ───── Periodos ─────
export type Periodo = "hoy" | "semana" | "mes" | "historico" | "personalizado";
export const PERIODOS: { k: Periodo; t: string }[] = [
  { k: "hoy", t: "Hoy" }, { k: "semana", t: "Esta semana" }, { k: "mes", t: "Este mes" }, { k: "historico", t: "Histórico" }, { k: "personalizado", t: "Personalizado" },
];
/** `pers` = días «AAAA-MM-DD» elegidos en Personalizado (ambos incluidos). */
export function rangoPeriodo(p: Periodo, pers?: { desde: string; hasta: string }): { desde: Date; hasta: Date } {
  const hoy = inicioDia();
  if (p === "personalizado" && pers?.desde && pers?.hasta) {
    const d = new Date(pers.desde + "T00:00:00"), h = new Date(pers.hasta + "T00:00:00"); h.setDate(h.getDate() + 1);
    return d <= h ? { desde: d, hasta: h } : { desde: h, hasta: d };
  }
  if (p === "historico") return { desde: new Date(0), hasta: new Date(hoy.getFullYear() + 5, 0, 1) };
  if (p === "hoy") return { desde: hoy, hasta: finDia() };
  if (p === "semana") { const d = new Date(hoy); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const h = new Date(d); h.setDate(h.getDate() + 7); return { desde: d, hasta: h }; }
  const d = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  return { desde: d, hasta: new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1) };
}

// ───── Métricas ─────
export type Metricas = {
  agendadas: number; realizadas: number; vencidas: number; asistencia: number | null;
  cerradas: number; completas: number; reservas: number; devoluciones: number; cierre: number | null;
  recolectado: number; contratado: number; comision: number;
};
export function metricas(ls: LlamadaCloser[], desde: Date, hasta: Date): Metricas {
  const ahora = new Date();
  const en = ls.filter((l) => { const i = new Date(l.inicio); return i >= desde && i < hasta && l.estado !== "reagendada"; });
  const realizadas = en.filter((l) => esHecha(l.estado));
  // Vencidas: las que ya tenían que haberse hecho (sin canceladas, reagendas ni las que descartamos antes de la llamada).
  const vencidas = en.filter((l) => new Date(l.inicio) < ahora && !["cancelada", "pendiente_reagenda", "no_cualifica_pre"].includes(l.estado));
  const cierres = en.filter(esCierre);
  const completas = cierres.filter((l) => l.estado === "cerrada").length;
  const devoluciones = en.filter((l) => l.estado === "devolucion").length;
  const suma = (k: "recolectado" | "contratado" | "comision") => cierres.reduce((s, l) => s + (Number(l[k]) || 0), 0);
  return {
    agendadas: en.length, realizadas: realizadas.length, vencidas: vencidas.length,
    asistencia: vencidas.length ? realizadas.length / vencidas.length : null,
    cerradas: cierres.length, completas, reservas: cierres.length - completas, devoluciones,
    cierre: realizadas.length ? cierres.length / realizadas.length : null,
    recolectado: suma("recolectado"), contratado: suma("contratado"), comision: suma("comision"),
  };
}

// ───── Chips (filtros rápidos) ─────
export type Chip = "todas" | "hoy" | "nuevas" | "manana" | "futuras" | "fups" | "sin_resultado" | "pagos" | "alta" | "sin_confirmar";
export const CHIPS: { k: Chip; t: string; ayuda: string }[] = [
  { k: "todas", t: "Todas", ayuda: "Todas las llamadas del periodo elegido arriba, en cualquier estado" },
  { k: "hoy", t: "Hoy", ayuda: "Llamadas de hoy y follow-ups para hoy" },
  { k: "nuevas", t: "Nuevas agendas", ayuda: "Confirmadas por el setter y el closer aún no les ha escrito" },
  { k: "manana", t: "Mañana", ayuda: "Llamadas de mañana: haz hoy la prellamada" },
  { k: "futuras", t: "Futuras", ayuda: "Llamadas de pasado mañana en adelante" },
  { k: "fups", t: "Follow-ups", ayuda: "En FUp, los vencidos y los de hoy primero" },
  { k: "sin_resultado", t: "Sin resultado", ayuda: "Llamadas que ya pasaron y no tienen resultado" },
  { k: "pagos", t: "Pagos pendientes", ayuda: "Reservas y cierres sin el pago confirmado" },
  { k: "alta", t: "Alta sin rellenar", ayuda: "Cierres y reservas a los que les falta algún check del alta" },
  { k: "sin_confirmar", t: "Sin confirmar por setter", ayuda: "El setter aún no las ha confirmado: no salen en las demás pestañas hasta que falten menos de 3 horas" },
];
export function cumpleChip(c: Chip | null, l: LlamadaCloser): boolean {
  const ahora = Date.now();
  const i = new Date(l.inicio).getTime();
  if (c === "todas") return true;
  if (c === "sin_confirmar") return sinConfirmar(l);
  // Las que el setter no ha confirmado solo salen en el resto si ya están cerca o pasaron.
  if (sinConfirmar(l) && !sinConfirmarUrgente(l)) return false;
  switch (c) {
    case null: return true;
    case "hoy": return esHoy(l.inicio) || (fupAbierto(l) && fupEstado(l.fup_at) !== "futuro");
    case "nuevas": return l.estado === "confirmada" && new Date(l.fin || l.inicio).getTime() >= ahora;
    case "manana": { const m = finDia().getTime(); return i >= m && i < m + 864e5 && esPendiente(l.estado); }
    case "futuras": return i >= finDia().getTime() + 864e5 && esPendiente(l.estado);
    case "fups": return fupAbierto(l);
    case "sin_resultado": return new Date(l.fin || l.inicio).getTime() < ahora && sinResultado(l.estado);
    case "pagos": return l.estado === "reserva" || (l.estado === "cerrada" && !l.pago_ok);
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
/** Follow-up: solo el día (se guarda a las 9:00 de ese día). */
export const aDia = (s: string | null | undefined) => { if (!s) return ""; const d = new Date(s); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const deDia = (s: string) => (s ? new Date(s + "T09:00:00").toISOString() : "");
export const fechaDia = (s: string) => new Date(s).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });

// ───── A quién toca escribir hoy (bolita roja en WhatsApp) ─────
// Lo clave para que no se olvide: confirmar al agendar, escribir cada día (sobre todo el día antes) y hacer el follow-up cuando toca.
// `nosAt` = última vez que le escribimos (ms) o null si nunca.
export function tocaEscribir(l: LlamadaCloser, nosAt: number | null): string | null {
  const hoy = inicioDia().getTime();
  const escrito = (desde: number) => nosAt != null && nosAt >= desde;
  if (fupAbierto(l)) {
    const fe = fupEstado(l.fup_at);
    if (l.estado === "reserva") return fe !== "futuro" && !escrito(inicioDia(new Date(l.fup_at!)).getTime()) ? "Tiene que pagar el resto: escríbele" : null;
    if (fe !== "futuro" && !escrito(inicioDia(new Date(l.fup_at!)).getTime())) return fe === "hoy" ? "Follow-up de hoy: escríbele" : "Follow-up vencido: escríbele";
    return null;
  }
  if (!["confirmada", "contactada"].includes(l.estado)) return null;
  const i = new Date(l.inicio).getTime();
  if (new Date(l.fin || l.inicio).getTime() < Date.now()) return null;
  if (l.estado === "confirmada" && !escrito(new Date(l.created_at).getTime())) return "Llamada nueva: escríbele para confirmarla";
  if (escrito(hoy)) return null;
  const manana = finDia().getTime() + 1;
  return i < manana ? "Llamada hoy: aún no le has escrito hoy" : i < manana + 864e5 ? "Llamada mañana: escríbele hoy" : "Aún no le has escrito hoy";
}
