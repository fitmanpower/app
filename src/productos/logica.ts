// Productos → ofertas → formas de pago: tipos y cálculo de lo contratado y lo que se cobra hoy.
// Sin dependencias: se prueba con node (logica.test.ts).

export type Producto = { id: string; empresa_id: string; nombre: string; descripcion: string | null; /** Duración, siempre guardada en meses. */ meses: number | null; /** Cómo se escribe y sale en el contrato. */ unidad?: Unidad; tipo: "programa" | "reserva" | "otro"; activo: boolean; orden: number };
export type OfertaCat = {
  id: string; empresa_id: string; producto_id: string | null; nombre: string; precio: number | null; comision_pct: number; activa: boolean; orden: number;
  publico: "nueva" | "renovacion"; notas: string | null; hasta: string | null;
};
/** Opción de cuotas. En «cuotas» es lo que cobramos cada mes; en «financiera», lo que paga el cliente a Klarna o Sequra (informativo). */
export type Cuota = { n: number; cuota?: number | null; primera?: number | null; con?: string; ok?: boolean; nota?: string };
/** Un pago de «Pagos a medida»: cuánto y cuánto tiempo después de contratar. */
export type Unidad = "meses" | "semanas" | "dias";
export const UNIDADES: { k: Unidad; uno: string; varios: string; /** Cuántas caben en un mes. */ mes: number }[] = [{ k: "meses", uno: "mes", varios: "meses", mes: 1 }, { k: "semanas", uno: "semana", varios: "semanas", mes: 52 / 12 }, { k: "dias", uno: "día", varios: "días", mes: 30 }];
const unidadDe = (u: Unidad | null | undefined) => UNIDADES.find((x) => x.k === u) ?? UNIDADES[0];
/** 1,846… meses en semanas → 8. */
export const enUnidad = (meses: number, u: Unidad | null | undefined) => Math.round(meses * unidadDe(u).mes * 100) / 100;
export const aMeses = (n: number, u: Unidad | null | undefined) => n / unidadDe(u).mes;
/** «6 meses», «8 semanas», «1 día». */
export const textoDuracion = (meses: number, u?: Unidad | null) => { const n = enUnidad(meses, u), x = unidadDe(u); return `${String(n).replace(".", ",")} ${n === 1 ? x.uno : x.varios}`; };
export type PagoPlan = { importe: number; meses?: number; dias?: number };
/** Un pago acordado solo para una venta («A medida»), con su fecha y cómo lo paga. */
export type PagoMedida = { importe: number; fecha: string; metodo?: string; cobrado?: boolean };
export type Forma = {
  id: string; empresa_id: string; oferta_id: string; nombre: string; tipo: "unico" | "financiera" | "cuotas" | "plan"; transferencia: boolean; enlace: string | null;
  precio: number | null; reserva: number; cuotas: Cuota[]; pagos: PagoPlan[]; max_cuotas: number | null; nota: string | null; activa: boolean; orden: number;
};
/** Datos para cobrar por transferencia y el orden en que se ofrecen las formas de pago. */
export type CobroCfg = { titular?: string; cuenta?: string; swift?: string; banco?: string; concepto?: string; orden?: string };
export type Catalogo = { productos: Producto[]; ofertas: OfertaCat[]; formas: Forma[]; cobro: CobroCfg };

export const TIPOS_FORMA: { k: Forma["tipo"]; t: string; d: string }[] = [
  { k: "unico", t: "Pago único", d: "Se cobra todo de una vez" },
  { k: "cuotas", t: "Pagos mensuales", d: "Se cobra lo mismo cada mes" },
  { k: "plan", t: "Pagos a medida", d: "Un pago y luego otros de importes distintos, cada uno en su fecha" },
  { k: "financiera", t: "Financiación", d: "El cliente paga a plazos a Klarna o SeQura y nosotros cobramos todo" },
];

const red = (n: number) => Math.round(n * 100) / 100;

/** Se puede vender hoy: activa y sin caducar. */
export const vigente = (o: Pick<OfertaCat, "activa" | "hasta">, hoy: string) => o.activa && (!o.hasta || o.hasta >= hoy);
/** El precio normal del producto. Los demás (renovación, promoción…) son «otros precios». */
export const precioBase = (p: Pick<Producto, "nombre">, os: OfertaCat[]) => os.find((o) => o.nombre === p.nombre) ?? os.find((o) => o.publico === "nueva") ?? os[0] ?? null;
/** Nombre de otro precio sin el del producto delante: «Programa · Renovación» → «Renovación». */
export const nombreCorto = (p: Pick<Producto, "nombre">, o: Pick<OfertaCat, "nombre">) => (o.nombre.startsWith(p.nombre + " · ") ? o.nombre.slice(p.nombre.length + 3) : o.nombre);
/** Forma de pago cuyo enlace de Hotmart lleva ese código de oferta («off=»). null si no hay o si lo comparten varias. */
export function formaDeCodigo(fs: Forma[], codigo: string | null): Forma | null {
  const xs = codigo ? fs.filter((f) => f.activa && f.enlace?.match(/[?&]off=([^&#]+)/)?.[1] === codigo) : [];
  return xs.length === 1 ? xs[0] : null;
}
/** Números de cuotas que se pueden elegir: los de la lista o, si solo hay un máximo, de 2 al máximo. */
export function opcionesCuotas(f: Pick<Forma, "tipo" | "cuotas" | "max_cuotas">): number[] {
  if (f.tipo !== "cuotas") return [];
  const ns = [...new Set(f.cuotas.map((c) => c.n))];
  for (let n = 2; n <= (f.max_cuotas ?? 0); n++) if (!ns.includes(n)) ns.push(n);
  return ns.filter((n) => n > 1).sort((a, b) => a - b);
}
/** Reservas con las que hay formas de pago propias (100 €, 200 €…). */
export const reservasDe = (fs: Forma[]) => [...new Set(fs.map((f) => Number(f.reserva) || 0))].filter((r) => r > 0).sort((a, b) => a - b);

/** Lo contratado y lo cobrado al cerrar (con la reserva ya incluida). hoy = lo que se cobra en este momento, sin la reserva.
 *  Con financiera cuenta el precio de la oferta: el recargo que paga el cliente se lo queda la plataforma. */
export function importes(precio: number | null, forma: Forma | null, n: number | null, reservado = 0): { contratado: number | null; recolectado: number | null; hoy: number | null } {
  if (forma?.tipo === "plan" && forma.pagos.length) {
    const primero = forma.pagos[0].importe;
    return { contratado: red(reservado + forma.pagos.reduce((t, x) => t + x.importe, 0)), recolectado: red(reservado + primero), hoy: red(primero) };
  }
  if (forma?.tipo === "cuotas") {
    if (!n) return { contratado: precio, recolectado: null, hoy: null };
    const c = forma.cuotas.find((x) => x.n === n);
    if (c?.cuota != null) {
      const primera = c.primera ?? c.cuota;
      return { contratado: red(reservado + primera + c.cuota * (n - 1)), recolectado: red(reservado + primera), hoy: red(primera) };
    }
    if (precio == null) return { contratado: null, recolectado: null, hoy: null };
    const cuota = red((precio - reservado) / n);
    return { contratado: precio, recolectado: red(reservado + cuota), hoy: cuota };
  }
  return { contratado: precio, recolectado: precio, hoy: precio == null ? null : red(precio - reservado) };
}
/** Cómo queda escrita la forma de pago («Cuotas Hotmart · 3 cuotas»). */
export const textoForma = (f: Forma, n: number | null) => f.nombre + (f.tipo === "cuotas" && n ? ` · ${n} cuotas` : "");

const eur = (v: number) => v.toLocaleString("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2, useGrouping: "always" as never });
export const euros = (v: number | null | undefined) => (v == null || isNaN(Number(v)) ? "—" : eur(Number(v)));
/** «3 × 400 €» o «700 € + 5 × 300 €». */
export function textoCuota(c: Cuota): string {
  if (c.cuota == null) return `${c.n} cuotas`;
  return c.primera != null && c.primera !== c.cuota ? `${eur(c.primera)} + ${c.n - 1} × ${eur(c.cuota)}` : `${c.n} × ${eur(c.cuota)}`;
}
/** Texto con los datos de la transferencia para mandárselo al cliente. */
export function textoTransferencia(c: CobroCfg, importe: number | null): string {
  return [importe != null && `Importe: ${eur(importe)}`, c.titular && `Beneficiario: ${c.titular}`, c.cuenta && `Cuenta: ${c.cuenta}`, `Concepto: ${c.concepto || "Nombre y apellidos"}`].filter(Boolean).join("\n");
}
/** Lo contratado y lo cobrado con pagos a medida. «Antes» = lo guardado de esa venta: lo que se haya cobrado después de cerrarla no se pierde. */
export function importesMedida(ps: PagoMedida[], reservado: number, antes?: { pagos: PagoMedida[]; recolectado: number | null } | null): { contratado: number; recolectado: number } {
  const cobrado = (xs: PagoMedida[]) => xs.reduce((t, x) => t + (x.cobrado ? x.importe : 0), 0);
  return {
    contratado: red(reservado + ps.reduce((t, x) => t + x.importe, 0)),
    recolectado: red(antes?.recolectado != null ? antes.recolectado + cobrado(ps) - cobrado(antes.pagos) : reservado + cobrado(ps)),
  };
}
/** Cuándo toca un pago: «al contratar», «al mes», «a los 15 días». */
export const cuandoPago = (x: PagoPlan) => (x.dias ? (x.dias === 1 ? "al día siguiente" : `a los ${x.dias} días`) : x.meses ? (x.meses === 1 ? "al mes" : `a los ${x.meses} meses`) : "al contratar");
/** «500 € al contratar + 300 € al mes + 200 € a los 2 meses». */
export const textoPlan = (ps: PagoPlan[]) => ps.map((x) => `${eur(x.importe)} ${cuandoPago(x)}`).join(" + ");
/** En una línea, cómo se paga (para la lista de formas de pago). */
export function resumenForma(f: Forma, precio: number | null): string {
  if (f.tipo === "plan") return textoPlan(f.pagos);
  if (f.tipo === "cuotas") return f.cuotas.filter((c) => c.cuota != null).map(textoCuota).join(" o ") || `Hasta ${f.max_cuotas} cuotas, las elige el cliente`;
  if (f.tipo === "financiera") return `El cliente paga ${euros(f.precio ?? precio)} a plazos`;
  return euros(precio == null ? null : red(precio - f.reserva));
}

// ───── Programas contratados y sus cobros ─────
export type Compra = {
  id: string; persona_id: string | null; cita_id: string | null; programa: string; forma: string | null; cuotas: number | null; contratado: number | null; meses: number | null;
  tiempo_extra: string | null; fecha: string; inicio: string | null; coach: string | null; estado: "reserva" | "activa" | "devolucion" | "anulada";
};
export type Cobro = { id: string; compra_id: string; concepto: string; importe: number; vence: string; cobrado_el: string | null; metodo: string | null; origen: string; nota: string | null };
export function cuentas(c: Pick<Compra, "contratado" | "estado">, cobros: Cobro[], hoy: string) {
  const cobrado = red(cobros.filter((x) => x.cobrado_el).reduce((s, x) => s + Number(x.importe), 0));
  const pend = cobros.filter((x) => !x.cobrado_el);
  const viva = c.estado === "activa" || c.estado === "reserva";
  return {
    cobrado, falta: viva ? Math.max(0, red((Number(c.contratado) || 0) - cobrado)) : 0,
    vencido: red(pend.filter((x) => x.vence < hoy).reduce((s, x) => s + Number(x.importe), 0)),
    proximo: [...pend].sort((a, b) => a.vence.localeCompare(b.vence))[0] ?? null,
  };
}

/** Lo que se sabe de un pago cobrado en el Sheet de Finanzas (lo calcula mkt_fin_casar). */
export type EstadoHoja = "ok" | "doble" | "previsto" | "duda" | "apuntado" | "falta";
/** Días que se dan para que un pago cobrado aparezca en el Sheet antes de avisar de que falta. */
export const DIAS_FINANZAS = 3;
/** Pagos que alguien tiene que mirar: repetidos, dudosos, o que siguen sin aparecer. */
export function revisarEnFinanzas(x: { estado: EstadoHoja; cobrado_el: string }, hoy: string): boolean {
  if (x.estado === "ok" || x.estado === "previsto") return false;
  return x.estado === "doble" || x.estado === "duda" || (Date.parse(hoy) - Date.parse(x.cobrado_el)) / 86400_000 > DIAS_FINANZAS;
}
