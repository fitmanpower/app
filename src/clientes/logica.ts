// Cálculos del apartado Clientes: nombre, semana del programa, cumplimiento y semáforo.
import type { ClienteFila } from "./datos";

export const nombreDe = (c: { nombre: string | null; apellidos: string | null }) => [c.nombre, c.apellidos].filter(Boolean).join(" ").trim() || "Sin nombre";
export const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
export const fecha = (d: string | null) => (d ? new Date(d + (d.length === 10 ? "T12:00" : "")).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" }) : "—");
export const euros = (n: number | null) => (n == null ? "—" : n.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
export const dias = (d: string | null) => (d ? Math.floor((Date.now() - new Date(d + "T12:00").getTime()) / 864e5) : null);

/** Semana del programa en la que está (descontando pausas) y total. */
export function semanaPrograma(c: Pick<ClienteFila, "inicio" | "semanas" | "semanas_pausa">): { actual: number; total: number } | null {
  if (!c.inicio || !c.semanas) return null;
  const d = dias(c.inicio)!;
  if (d < 0) return { actual: 0, total: c.semanas };
  return { actual: Math.min(c.semanas, Math.max(1, Math.floor(d / 7) + 1 - (c.semanas_pausa ?? 0))), total: c.semanas };
}

/** Cumplimiento de las últimas 4 semanas: entrenos apuntados sobre 3 por semana (objetivo habitual). */
export const cumplimiento = (c: ClienteFila) => (c.entrenos_4s == null ? null : Math.min(100, Math.round((c.entrenos_4s / 12) * 100)));

export type Alerta = { t: string; nivel: "bad" | "warn" | "good" };
/** Lo que el coach debería mirar de cada clienta activa. */
export function alertas(c: ClienteFila): Alerta[] {
  if (c.estado !== "activo") return [];
  const a: Alerta[] = [];
  const sin = dias(c.ult_semana);
  if (c.en_pausa) a.push({ t: "En pausa", nivel: "warn" });
  if (sin == null) a.push({ t: "Sin seguimiento", nivel: "warn" });
  else if (sin > 14) a.push({ t: `Sin datos hace ${Math.floor(sin / 7)} sem`, nivel: "bad" });
  if (c.pendientes > 0) a.push({ t: `${c.pendientes} pago${c.pendientes > 1 ? "s" : ""} pendiente${c.pendientes > 1 ? "s" : ""}`, nivel: "bad" });
  const fin = c.fin ? -dias(c.fin)! : null;
  if (fin != null && fin >= 0 && fin <= 28) a.push({ t: `Termina en ${Math.ceil(fin / 7)} sem`, nivel: "warn" });
  if (fin != null && fin < 0) a.push({ t: "Programa terminado", nivel: "warn" });
  return a;
}
