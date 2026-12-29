// Renovaciones: cuándo acaba el programa de cada clienta y cuánto le queda. Sin dependencias de React: se prueba con node (renovaciones.test.ts).
// Cuenta desde la semana 0 (el lunes de la primera planificación del coach), no desde la firma, y dura lo que dice el contrato.
import { addD, daysBetween, mon, sumaMeses } from "../clientes/base.ts";

export type Contrato = { id: string; programa: string; fecha: string; duracion: string | null };
export type Compra = { programa: string; fecha: string; meses: number; extra: string | null };
/** Lo que devuelve mkt_renovaciones. ant_* = la app anterior; plan = primera planificación en esta. */
export type Fila = {
  /** null = todavía solo está en la app anterior. */ cliente_id: string | null; nombre: string; coach: string | null; suya: boolean | null; traspaso: boolean;
  ant_inicio: string | null; ant_semanas: number | null; ant_pausa: number | null; plan: string | null;
  semana0: string | null; semanas: number | null; nota: string | null; ajustado: string | null; compras: Compra[]; contratos: Contrato[];
};
export type Dur = { meses: number; dias: number };
export type Fuente = "contrato" | "venta" | "anterior" | "mano";
export const FUENTES: Record<Fuente, string> = { contrato: "Según su contrato", venta: "Según su venta", anterior: "Según la app anterior", mano: "Puesto a mano" };
export type Estado = "vencida" | "toca" | "pronto" | "bien" | "sin0" | "sinDuracion";
export type Renovacion = Fila & {
  programa: string; /** Lunes de la semana 0. */ l0: string | null; /** Último día. */ fin: string | null; /** Días que quedan (negativo = hace cuánto acabó). */ quedan: number | null;
  /** Semana en la que está, empezando en 0. */ semana: number | null; /** Semanas en total. */ total: number | null; fuente: Fuente | null; estado: Estado;
};

/** «24 semanas», «6 meses y 2 semanas», «1 año», «+15 días». null = no dice cuánto. */
export function leerDur(t: string | null | undefined): Dur | null {
  let meses = 0, dias = 0, hay = false;
  for (const m of (t ?? "").matchAll(/(\d+(?:[.,]\d+)?)\s*(semana|mes|d[ií]a|año)/gi)) {
    const n = Number(m[1].replace(",", ".")), u = m[2].toLowerCase();
    hay ||= n > 0;
    if (u === "semana") dias += Math.round(n * 7); else if (u.startsWith("d")) dias += Math.round(n);
    else { const x = u === "año" ? n * 12 : n; meses += Math.floor(x); dias += Math.round((x % 1) * 30); }
  }
  return hay ? { meses, dias } : null;
}
const mas = (d: string, x: Dur) => addD(x.meses ? sumaMeses(d, x.meses) : d, x.dias);
const deCompra = (c: Compra): Dur => { const m = Number(c.meses), x = leerDur(c.extra); return { meses: Math.floor(m) + (x?.meses ?? 0), dias: Math.round((m % 1) * 30) + (x?.dias ?? 0) }; };

type Prog = { programa: string; fecha: string; dur: Dur | null; de: "contrato" | "venta" };
/** Sus programas por orden. Un contrato firmado a menos de 3 semanas de otro (o de su venta) es el mismo programa corregido, no uno más. */
export function programas(f: Pick<Fila, "compras" | "contratos">): Prog[] {
  const out: Prog[] = f.compras.map((c) => ({ programa: c.programa, fecha: c.fecha, dur: deCompra(c), de: "venta" as const }));
  for (const c of f.contratos) {
    const p: Prog = { programa: c.programa, fecha: c.fecha, dur: leerDur(c.duracion), de: "contrato" }, i = out.findIndex((x) => Math.abs(daysBetween(x.fecha, c.fecha)) < 21);
    if (i < 0) out.push(p); else if (p.dur) out[i] = { ...p, fecha: out[i].fecha };
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Días. Toca renovar con 4 semanas o menos; pronto, con 8 o menos (contando semanas enteras, como se enseñan). */
export const TOCA = 34, PRONTO = 62;

export function calcular(f: Fila, hoy: string): Renovacion {
  const ps = programas(f), primero = ps[0];
  // Semana 0: la puesta a mano; la de la app anterior, donde empezó; o la primera planificación hecha aquí. A quien vino de fuera ya empezada,
  // su primera planificación aquí solo le vale si es de cuando firmó.
  const plan = f.plan && !(f.traspaso && primero && daysBetween(primero.fecha, f.plan) > 60) ? f.plan : null, ini = f.semana0 ?? f.ant_inicio ?? plan, l0 = ini ? mon(ini) : null;
  let fin: string | null = null, fuente: Fuente | null = null; // aquí, «fin» es el primer día que ya no entra
  if (l0) {
    if (f.semanas) { fin = addD(l0, f.semanas * 7); fuente = "mano"; }
    for (const p of ps) {
      if (!p.dur || (f.semanas && p.fecha <= (f.ajustado ?? ""))) continue;
      // El primero va desde la semana 0; una renovación, desde que acaba el anterior o, si ya había acabado, desde su fecha.
      const desde: string = daysBetween(l0, p.fecha) <= 60 && !fin ? l0 : fin && fin > p.fecha ? fin : mon(p.fecha);
      fin = mas(desde, p.dur); fuente = p.de;
    }
    // La app anterior lleva las renovaciones y pausas hechas allí: vale lo que acabe más tarde.
    if (f.ant_inicio && !f.semanas) {
      const pausa = f.ant_pausa ?? 0, ant = f.ant_semanas ? addD(l0, f.ant_semanas * 7 + pausa) : null;
      if (fin && pausa && ps.length === 1) fin = addD(fin, pausa);
      if (ant && (!fin || ant > fin)) { fin = ant; fuente = "anterior"; }
    }
  }
  const ultimo = fin ? addD(fin, -1) : null, quedan = ultimo ? daysBetween(hoy, ultimo) : null;
  const estado: Estado = !l0 ? "sin0" : quedan == null ? "sinDuracion" : quedan < 0 ? "vencida" : quedan <= TOCA ? "toca" : quedan <= PRONTO ? "pronto" : "bien";
  return { ...f, programa: ps.at(-1)?.programa ?? "", l0, fin: ultimo, quedan, semana: l0 ? Math.floor(daysBetween(l0, hoy) / 7) : null, total: l0 && fin ? Math.round(daysBetween(l0, fin) / 7) : null, fuente, estado };
}
/** Primero lo más urgente; al final, a quien le falta algún dato. */
export const ordenar = (rs: Renovacion[]) => [...rs].sort((a, b) => (a.fin ?? "9999").localeCompare(b.fin ?? "9999") || a.nombre.localeCompare(b.nombre, "es"));

const pl = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export function textoQuedan(q: number | null): string {
  if (q == null) return "—";
  if (q === 0) return "Acaba hoy";
  const n = Math.abs(q), t = n < 14 ? pl(n, "día", "días") : pl(Math.floor(n / 7), "semana", "semanas");
  return q < 0 ? `Acabó hace ${t}` : t;
}
