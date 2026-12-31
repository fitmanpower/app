// Renovaciones: cuándo acaba el programa de cada clienta y cuánto le queda. Sin dependencias de React: se prueba con node (renovaciones.test.ts).
// Cuenta desde la semana 0 (el lunes de la primera planificación del coach), no desde la firma, y dura lo que dice el contrato.
// Regla de Carlos, en semanas con la 0 incluida: mes de prueba 5 (4 + la 0), 3 meses 13 (12 + la 0), 6 meses 25 (24 + la 0) y anual 52.
import { addD, daysBetween, mon } from "../clientes/base.ts";

export type Contrato = { id: string; programa: string; fecha: string; duracion: string | null };
export type Compra = { programa: string; fecha: string; meses: number; extra: string | null; /** Apuntada desde Renovaciones: siempre se suma a lo de antes. */ renovacion?: boolean };
/** La última renovación apuntada aquí. */
export type Renueva = {
  id: string; persona_id: string; estado: "reserva" | "activa"; programa: string; oferta_id: string | null; fecha: string; inicio: string | null; contratado: number | null; cobrado: number;
  contrato: { id: string; estado: "enviado" | "visto" | "firmado" | "caducado"; caduca: string } | null;
};
/** Lo que devuelve mkt_renovaciones. ant_* = la app anterior; plan = primera planificación en esta. */
export type Fila = {
  /** null = todavía solo está en la app anterior. */ cliente_id: string | null; nombre: string; coach: string | null; suya: boolean | null; traspaso: boolean;
  ant_inicio: string | null; ant_semanas: number | null; ant_pausa: number | null; plan: string | null;
  semana0: string | null; semanas: number | null; nota: string | null; ajustado: string | null; compras: Compra[]; contratos: Contrato[];
  /** Su id allí, si solo está en la app anterior. */ anterior_id?: number | null; renueva?: Renueva | null;
};
/** Semanas del programa y lo que se añade aparte («+2 semanas»), en días. */
export type Dur = { semanas: number; dias: number };
export type Fuente = "contrato" | "venta" | "anterior" | "mano";
export const FUENTES: Record<Fuente, string> = { contrato: "Según su contrato", venta: "Según su venta", anterior: "Según la app anterior", mano: "Puesto a mano" };
export type Estado = "vencida" | "toca" | "pronto" | "bien" | "sin0" | "sinDuracion";
export type Renovacion = Fila & {
  programa: string; /** Lunes de la semana 0. */ l0: string | null; /** Último día. */ fin: string | null; /** Días que quedan (negativo = hace cuánto acabó). */ quedan: number | null;
  /** Semana en la que está, empezando en 0. */ semana: number | null; /** Semanas en total, con la 0: con 25, la última es la 24. */ total: number | null; fuente: Fuente | null; estado: Estado;
};

/** Un mes de programa son 4 semanas; un año, 52. */
const deMeses = (m: number) => (Number.isInteger(m) ? Math.floor(m / 12) * 52 + (m % 12) * 4 : Math.round((m * 52) / 12));
/** Con la semana 0: 24 → 25. Lo que ya no es múltiplo de 4 (25, 17) la lleva contada, y el anual son 52 justas. */
export const conSemana0 = (n: number) => (n % 4 === 0 && n % 52 !== 0 ? n + 1 : n);
/** «24 semanas», «6 meses y 2 semanas», «1 año». null = no dice cuánto. */
export function leerDur(t: string | null | undefined): Dur | null {
  const ps = [...(t ?? "").matchAll(/(\d+(?:[.,]\d+)?)\s*(semana|mes|d[ií]a|año)/gi)].map((m) => {
    const n = Number(m[1].replace(",", ".")), u = m[2].toLowerCase();
    return u === "semana" ? { semanas: n, dias: 0 } : u.startsWith("d") ? { semanas: 0, dias: n } : { semanas: deMeses(u === "año" ? n * 12 : n), dias: 0 };
  }).filter((x) => x.semanas || x.dias);
  if (!ps.length) return null;
  const [p, ...mas] = ps;
  return { semanas: p.semanas, dias: p.dias + mas.reduce((d, x) => d + x.semanas * 7 + x.dias, 0) };
}
const deCompra = (c: Compra): Dur => { const x = leerDur(c.extra); return { semanas: deMeses(Number(c.meses)), dias: x ? x.semanas * 7 + x.dias : 0 }; };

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
  const ps = programas({ ...f, compras: f.compras.filter((c) => !c.renovacion) }), primero = ps[0];
  // Semana 0: la puesta a mano; la de la app anterior; o la primera planificación hecha aquí. A quien vino de fuera ya empezada,
  // su primera planificación aquí solo le vale si es de cuando firmó.
  const plan = f.plan && !(f.traspaso && primero && daysBetween(primero.fecha, f.plan) > 60) ? f.plan : null, ant1 = f.ant_inicio ? mon(f.ant_inicio) : null;
  // La app anterior guarda el inicio de la semana 1 y la duración sin la semana 0: su semana 0 es la de antes.
  const l0 = f.semana0 ? mon(f.semana0) : ant1 ? addD(ant1, -7) : plan ? mon(plan) : null;
  let fin: string | null = null, fuente: Fuente | null = null; // aquí, «fin» es el primer día que ya no entra
  if (l0) {
    if (f.semanas) { fin = addD(l0, f.semanas * 7); fuente = "mano"; }
    for (const p of ps) {
      if (!p.dur || (f.semanas && p.fecha <= (f.ajustado ?? ""))) continue;
      // El primero va desde la semana 0; una renovación, desde que acaba el anterior o, si ya había acabado, desde su fecha.
      // La semana 0 es solo del primero.
      const es1 = !fin && daysBetween(l0, p.fecha) <= 60, desde: string = es1 ? l0 : fin && fin > p.fecha ? fin : mon(p.fecha);
      fin = addD(desde, (es1 ? conSemana0(p.dur.semanas) : p.dur.semanas) * 7 + p.dur.dias); fuente = p.de;
    }
    // La app anterior lleva las renovaciones y pausas hechas allí: vale lo que acabe más tarde.
    if (ant1 && !f.semanas) {
      const pausa = f.ant_pausa ?? 0, ant = f.ant_semanas ? addD(ant1, f.ant_semanas * 7 + pausa) : null;
      if (fin && pausa && ps.length === 1) fin = addD(fin, pausa);
      if (ant && (!fin || ant > fin)) { fin = ant; fuente = "anterior"; }
    }
    // Las renovaciones apuntadas aquí van detrás de todo lo anterior, aunque la duración esté puesta a mano.
    for (const c of f.compras.filter((x) => x.renovacion).sort((a, b) => a.fecha.localeCompare(b.fecha))) {
      const d = deCompra(c);
      fin = addD(fin && fin > c.fecha ? fin : mon(c.fecha), d.semanas * 7 + d.dias); fuente = "venta";
    }
  }
  const ultimo = fin ? addD(fin, -1) : null, quedan = ultimo ? daysBetween(hoy, ultimo) : null;
  const estado: Estado = !l0 ? "sin0" : quedan == null ? "sinDuracion" : quedan < 0 ? "vencida" : quedan <= TOCA ? "toca" : quedan <= PRONTO ? "pronto" : "bien";
  return { ...f, programa: ps.at(-1)?.programa ?? "", l0, fin: ultimo, quedan, semana: l0 ? Math.floor(daysBetween(l0, hoy) / 7) : null, total: l0 && fin ? Math.round(daysBetween(l0, fin) / 7) : null, fuente, estado };
}
/** Su renovación mientras haya algo que hacer o que ver: la reserva, hasta que empieza lo renovado y firma el contrato (como mucho, dos meses). Después se puede volver a renovar. */
export function enMarcha(r: Pick<Fila, "renueva">, hoy: string): Renueva | null {
  const x = r.renueva;
  if (!x || x.estado === "reserva") return x ?? null;
  const ini = x.inicio ?? x.fecha;
  return ini > hoy || (x.contrato?.estado !== "firmado" && daysBetween(ini, hoy) <= 60) ? x : null;
}
/** Cuándo empieza lo renovado: al acabar lo que tiene o, si ya acabó, el día del pago. */
export const empieza = (fin: string | null, pago: string) => (fin && fin >= pago ? addD(fin, 1) : pago);

/** Primero lo más urgente; al final, a quien le falta algún dato. */
export const ordenar = (rs: Renovacion[]) => [...rs].sort((a, b) => (a.fin ?? "9999").localeCompare(b.fin ?? "9999") || a.nombre.localeCompare(b.nombre, "es"));

const pl = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export function textoQuedan(q: number | null): string {
  if (q == null) return "—";
  if (q === 0) return "Acaba hoy";
  const n = Math.abs(q), t = n < 14 ? pl(n, "día", "días") : pl(Math.floor(n / 7), "semana", "semanas");
  return q < 0 ? `Acabó hace ${t}` : t;
}
