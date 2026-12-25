// Finanzas: cada pago del Sheet se asigna a un programa (una compra de un cliente) y de ahí salen el LTV y sus métricas.
// Sin dependencias: se prueba con node (logica.test.ts).

export type Pago = {
  id: string; fila: number; cliente_id: string | null; cliente: string; nombre: string | null; fecha: string | null; recibido: boolean; notas: string | null;
  primer_pago: string | null; duracion: number | null; recaudado: number | null; contratado: number | null; metodo: string | null; tipo: string | null;
  examen_iva: string | null; sin_iva: string | null; factura: string | null; setter: string | null; closer: string | null; coach: string | null; empresa: string | null;
  /** Programa puesto a mano en la app: manda sobre el calculado. */
  programa_manual: string | null;
};
export type Cliente = { id: string; nombre: string; no_cliente: boolean; distintos: string[] };

export type Familia = "alta" | "premium" | "basic" | "otro";
/** Una compra de un cliente: el programa, sus pagos y cuánto se ha contratado, cobrado y falta. */
export type Compra = {
  id: string; clienteId: string; programa: string; familia: Familia; inicio: string | null; semanas: number | null; pagos: Pago[];
  contratado: number; cobrado: number; previsto: number; devuelto: number;
  /** La primera cuota no está en el Sheet (empezó antes de enero de 2025 o falta la fila): lo contratado no se sabe. */
  sinInicio: boolean;
  setter: string | null; closer: string | null; coach: string | null;
};
export type Ficha = {
  cliente: Cliente; pagos: Pago[]; compras: Compra[];
  ltv: number; contratado: number; previsto: number; devuelto: number;
  altas: number; renovaciones: number; desde: string | null; hasta: string | null; meses: number;
  /** Tiene su alta en el Sheet: su LTV está completo. */
  completo: boolean;
};

const norm = (s: string | null | undefined) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const tipoDe = (t: string | null): "alta" | "premium" | "basic" | "reserva" | "devolucion" | "" => {
  const s = norm(t);
  if (s.startsWith("alta")) return "alta";
  if (s.includes("basic")) return "basic";
  if (s.startsWith("renov")) return "premium";
  if (s.startsWith("reserva")) return "reserva";
  if (s.startsWith("devol")) return "devolucion";
  return "";
};
export const FAMILIAS: Record<Familia, string> = { alta: "Alta", premium: "Renovación Premium", basic: "Renovación Basic", otro: "Otros" };

const dias = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400e3;
const importe = (p: Pago) => p.recaudado ?? 0;
const casi = (a: number, b: number) => Math.abs(a - b) <= 2;

/** Duración en meses (1, 3, 6 o 12) por las semanas del Sheet o, si no hay, por el texto del concepto. */
export function mesesPrograma(semanas: number | null, nombre: string | null): number | null {
  if (semanas && semanas > 0) return semanas <= 8 ? 1 : semanas <= 19 ? 3 : semanas <= 41 ? 6 : 12;
  const s = norm(nombre);
  if (/anual|1 ano|un ano|12 meses/.test(s)) return 12;
  const m = s.match(/(\d+) ?meses/);
  if (m) { const n = Number(m[1]); return n <= 2 ? 1 : n <= 4 ? 3 : n <= 9 ? 6 : 12; }
  if (/mes (de )?prueba/.test(s)) return 1;
  return null;
}
export function nombrePrograma(familia: Familia, meses: number | null) {
  if (familia === "otro") return "Otros";
  return meses ? `${FAMILIAS[familia]} ${meses === 1 ? "1 mes" : meses + " meses"}` : FAMILIAS[familia];
}
const familiaDe = (programa: string): Familia => {
  const s = norm(programa);
  return s.startsWith("alta") ? "alta" : s.includes("basic") ? "basic" : s.startsWith("renov") ? "premium" : "otro";
};
const esInicio = (p: Pago) => norm(p.primer_pago) === "yes" || norm(p.primer_pago) === "si" || (p.contratado ?? 0) > 0 || /\(1\/\d+\)/.test(p.nombre ?? "");

/** Reparte los pagos de un cliente en compras: cada primer pago abre una; las cuotas, reservas y devoluciones van a la que les toca. */
export function comprasDe(clienteId: string, pagos: Pago[]): Compra[] {
  const ps = [...pagos].sort((a, b) => (a.fecha ?? "9999").localeCompare(b.fecha ?? "9999") || a.fila - b.fila);
  const cs: Compra[] = [];
  const nueva = (p: Pago, familia: Familia, programa: string, sinInicio: boolean): Compra => {
    const c: Compra = { id: p.id, clienteId, programa, familia, inicio: p.fecha, semanas: p.duracion, pagos: [], contratado: 0, cobrado: 0, previsto: 0, devuelto: 0,
      sinInicio, setter: null, closer: null, coach: null };
    cs.push(c);
    return c;
  };
  const meter = (c: Compra, p: Pago) => {
    c.pagos.push(p);
    const v = importe(p);
    if (p.recibido) { c.cobrado += v; if (v < 0) c.devuelto -= v; } else c.previsto += v;
    if (tipoDe(p.tipo) !== "reserva") c.contratado += p.contratado ?? 0; // en las reservas «Contratado» repite la señal, que ya va dentro del programa
    c.setter ??= p.setter; c.closer ??= p.closer; c.coach ??= p.coach;
  };
  const pendiente = (c: Compra) => c.contratado - c.cobrado - c.previsto;
  const ultima = (f: (c: Compra) => boolean) => [...cs].reverse().find(f);
  // Las reservas esperan al programa que reservan: el siguiente que empiece en los 6 meses de después.
  let reservas: Pago[] = [];
  const soltarReservas = (c: Compra, fecha: string | null) => {
    reservas = reservas.filter((r) => {
      if (r.fecha && fecha && dias(r.fecha, fecha) > 183) return true;
      meter(c, r);
      return false;
    });
  };

  for (const p of ps) {
    const t = tipoDe(p.tipo);
    if (p.programa_manual) {
      const f = familiaDe(p.programa_manual); // un nombre propio («Mantenimiento») toma el tipo del Sheet
      const c = ultima((x) => x.programa === p.programa_manual) ?? nueva(p, f === "otro" && (t === "alta" || t === "premium" || t === "basic") ? t : f, p.programa_manual, !esInicio(p));
      soltarReservas(c, p.fecha);
      meter(c, p);
      continue;
    }
    if (t === "reserva" && importe(p) >= 0) { reservas.push(p); continue; }
    if (t === "devolucion" || importe(p) < 0) {
      const v = -importe(p);
      const r = reservas.findIndex((x) => casi(importe(x), v)); // devolución de una reserva que no llegó a programa
      if (r >= 0) { const c = nueva(reservas[r], "otro", "Reserva de plaza", false); meter(c, reservas[r]); meter(c, p); reservas.splice(r, 1); continue; }
      meter(ultima((c) => c.cobrado + 2 >= v) ?? cs.at(-1) ?? nueva(p, "otro", "Devolución", true), p);
      continue;
    }
    if (!t && /cena|curso|evento|afiliacion|intercompany|sequra/.test(norm(p.nombre))) { meter(nueva(p, "otro", "Otros", false), p); continue; }
    const familia: Familia = t === "alta" || t === "premium" || t === "basic" ? t : "otro";
    if (esInicio(p) && t !== "") {
      const c = nueva(p, familia, nombrePrograma(familia, mesesPrograma(p.duracion, p.nombre)), false);
      soltarReservas(c, p.fecha);
      meter(c, p);
      continue;
    }
    // Cuota: a la compra de su tipo a la que le falte ese dinero; si no, a la última de su tipo del último año.
    const v = importe(p);
    const cerca = (c: Compra) => !!c.inicio && !!p.fecha && dias(c.inicio, p.fecha) <= 430;
    const suya = (c: Compra) => (t === "" ? c.familia !== "otro" : c.familia === familia);
    const cabe = (c: Compra) => pendiente(c) + 2 >= v;
    const c = ultima((x) => suya(x) && casi(pendiente(x), v)) ?? ultima((x) => suya(x) && cabe(x))
      ?? ultima((x) => suya(x) && x.sinInicio && cerca(x))
      ?? (t === "premium" || t === "basic" ? ultima((x) => x.familia !== "alta" && x.familia !== "otro" && cabe(x) && cerca(x)) : undefined)
      ?? ultima((x) => suya(x) && cerca(x) && !(t !== "" && v > 400 && pendiente(x) < 2))
      ?? nueva(p, familia, nombrePrograma(familia, mesesPrograma(p.duracion, p.nombre)), true);
    if (c.sinInicio && !c.pagos.length) soltarReservas(c, p.fecha);
    meter(c, p);
  }
  for (const r of reservas) meter(nueva(r, "otro", "Reserva de plaza", false), r);
  return cs.sort((a, b) => (a.inicio ?? "9999").localeCompare(b.inicio ?? "9999"));
}

/** Ficha de cada cliente: sus pagos, sus compras y su LTV (lo cobrado menos lo devuelto). */
export function fichas(clientes: Cliente[], pagos: Pago[]): Ficha[] {
  const por = new Map<string, Pago[]>();
  for (const p of pagos) if (p.cliente_id) { const a = por.get(p.cliente_id); if (a) a.push(p); else por.set(p.cliente_id, [p]); }
  return clientes.filter((c) => por.has(c.id)).map((cliente) => {
    const ps = por.get(cliente.id)!, compras = comprasDe(cliente.id, ps);
    const suma = (f: (c: Compra) => number) => compras.reduce((s, c) => s + f(c), 0);
    const fechas = ps.filter((p) => p.recibido && p.fecha).map((p) => p.fecha!).sort();
    const desde = fechas[0] ?? null, hasta = fechas.at(-1) ?? null;
    const altas = compras.filter((c) => c.familia === "alta");
    return { cliente, pagos: ps, compras, ltv: suma((c) => c.cobrado), contratado: suma((c) => c.contratado), previsto: suma((c) => c.previsto), devuelto: suma((c) => c.devuelto),
      altas: altas.length, renovaciones: compras.filter((c) => c.familia === "premium" || c.familia === "basic").length,
      desde, hasta, meses: desde && hasta ? dias(desde, hasta) / 30.44 : 0, completo: altas.some((c) => !c.sinInicio) };
  });
}

export type Resumen = {
  clientes: number; ltv: number | null; mediana: number | null; contratado: number | null; cobrado: number; previsto: number; devuelto: number;
  compras: number | null; ticket: number | null; pctRenueva: number | null; meses: number | null;
};
const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
/** Semanas desde el alta a partir de las cuales ya ha podido renovar un programa de 6 meses. */
const MADURO = 210;
export function resumen(fs: Ficha[], hoy: string): Resumen {
  const xs = fs.map((f) => f.ltv).sort((a, b) => a - b);
  const programas = fs.flatMap((f) => f.compras).filter((c) => c.familia !== "otro" && !c.sinInicio && c.contratado > 0);
  // % que renueva: solo quienes tienen el alta en el Sheet y ya han tenido tiempo de renovar.
  const maduros = fs.filter((f) => { const a = f.compras.find((c) => c.familia === "alta" && !c.sinInicio); return a?.inicio && dias(a.inicio, hoy) >= MADURO; });
  return {
    clientes: fs.length, ltv: media(xs), mediana: xs.length ? (xs[Math.floor((xs.length - 1) / 2)] + xs[Math.ceil((xs.length - 1) / 2)]) / 2 : null,
    contratado: media(fs.map((f) => f.contratado)), cobrado: xs.reduce((a, b) => a + b, 0),
    previsto: fs.reduce((s, f) => s + f.previsto, 0), devuelto: fs.reduce((s, f) => s + f.devuelto, 0),
    compras: media(fs.map((f) => f.altas + f.renovaciones)), ticket: media(programas.map((c) => c.contratado)),
    pctRenueva: maduros.length ? maduros.filter((f) => f.renovaciones > 0).length / maduros.length : null, meses: media(fs.map((f) => f.meses)),
  };
}

export type Corte = "mes" | "programa" | "closer" | "setter" | "coach";
export const CORTES: { k: Corte; t: string }[] = [
  { k: "mes", t: "Mes de alta" }, { k: "programa", t: "Primer programa" }, { k: "closer", t: "Closer del alta" }, { k: "setter", t: "Setter del alta" }, { k: "coach", t: "Coach" },
];
/** Los nombres de equipo vienen escritos de varias formas («Marcos Diaz», «MARCOS DÍAZ»): se juntan sin tildes ni mayúsculas. */
export const claveEquipo = (s: string | null) => norm(s).replace(/\s+/g, " ");
/** Clientes agrupados por el corte elegido (de su primera compra de programa). */
export function agrupar(fs: Ficha[], corte: Corte): { k: string; t: string; fs: Ficha[] }[] {
  const g = new Map<string, { k: string; t: string; fs: Ficha[] }>();
  for (const f of fs) {
    const c = f.compras.find((x) => x.familia !== "otro") ?? f.compras[0];
    const v = !c ? null : corte === "mes" ? (c.familia === "alta" && !c.sinInicio ? c.inicio?.slice(0, 7) ?? null : null)
      : corte === "programa" ? c.programa : corte === "coach" ? (f.compras.findLast((x) => x.coach)?.coach ?? null) : c[corte];
    const k = claveEquipo(v) || "~";
    const x = g.get(k);
    if (x) x.fs.push(f); else g.set(k, { k, t: v ?? (corte === "mes" ? "Alta anterior a los datos" : "Sin asignar"), fs: [f] });
  }
  return [...g.values()].sort((a, b) => (a.k === "~" ? 1 : b.k === "~" ? -1 : corte === "mes" ? b.k.localeCompare(a.k) : b.fs.length - a.fs.length));
}

/** Parejas de clientes que parecen la misma persona: el nombre corto está entero dentro del largo y no encaja con ningún otro. */
export function posiblesDuplicados(cs: Cliente[]): [Cliente, Cliente][] {
  const NEXOS = new Set(["de", "del", "la", "las", "los", "y", "m"]);
  const xs = cs.filter((c) => !c.no_cliente && !c.nombre.startsWith("Sin nombre")).map((c) => ({ c, p: norm(c.nombre).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => w && !NEXOS.has(w)) })).filter((x) => x.p.length >= 2);
  const out: [Cliente, Cliente][] = [];
  for (const a of xs) {
    const caben = xs.filter((b) => b !== a && (b.p.length > a.p.length || (b.p.length === a.p.length && b.c.id > a.c.id)) && a.p.every((w) => b.p.includes(w)));
    // Con nombres muy comunes («María García») encajan varios: se enseñan solo si hay un único candidato.
    if (caben.length === 1 && !a.c.distintos.includes(caben[0].c.id) && !caben[0].c.distintos.includes(a.c.id)) out.push([a.c, caben[0].c]);
  }
  return out;
}

/** Programas que se pueden poner a mano (además de los del catálogo de ofertas). */
export const PROGRAMAS = (["alta", "premium", "basic"] as const).flatMap((f) => [1, 3, 6, 12].map((m) => nombrePrograma(f, m))).concat("Reserva de plaza", "Otros");
