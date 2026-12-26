// Productos → ofertas → formas de pago: tipos y cálculo de lo contratado y lo que se cobra hoy.
// Sin dependencias: se prueba con node (logica.test.ts).

export type Producto = { id: string; empresa_id: string; nombre: string; descripcion: string | null; meses: number | null; tipo: "programa" | "reserva" | "otro"; activo: boolean; orden: number };
export type OfertaCat = {
  id: string; empresa_id: string; producto_id: string | null; nombre: string; precio: number | null; comision_pct: number; activa: boolean; orden: number;
  publico: "nueva" | "renovacion"; notas: string | null; hasta: string | null;
};
/** Opción de cuotas. En «cuotas» es lo que cobramos cada mes; en «financiera», lo que paga el cliente a Klarna o Sequra (informativo). */
export type Cuota = { n: number; cuota?: number | null; primera?: number | null; con?: string; ok?: boolean; nota?: string };
export type Forma = {
  id: string; empresa_id: string; oferta_id: string; nombre: string; tipo: "unico" | "financiera" | "cuotas"; transferencia: boolean; enlace: string | null;
  precio: number | null; reserva: number; cuotas: Cuota[]; max_cuotas: number | null; nota: string | null; activa: boolean; orden: number;
};
/** Datos para cobrar por transferencia y el orden en que se ofrecen las formas de pago. */
export type CobroCfg = { titular?: string; cuenta?: string; swift?: string; banco?: string; concepto?: string; orden?: string };
export type Catalogo = { productos: Producto[]; ofertas: OfertaCat[]; formas: Forma[]; cobro: CobroCfg };

export const TIPOS_FORMA: { k: Forma["tipo"]; t: string; d: string }[] = [
  { k: "unico", t: "Pago único", d: "Se cobra todo de una vez" },
  { k: "financiera", t: "Financiera", d: "El cliente paga a plazos a Klarna o Sequra y nosotros cobramos todo" },
  { k: "cuotas", t: "Cuotas nuestras", d: "Cobramos una parte cada mes" },
];

const red = (n: number) => Math.round(n * 100) / 100;

/** Se puede vender hoy: activa y sin caducar. */
export const vigente = (o: Pick<OfertaCat, "activa" | "hasta">, hoy: string) => o.activa && (!o.hasta || o.hasta >= hoy);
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
/** «3x400, 6x250» o «6x700+300» ↔ lista de cuotas, para escribirlas rápido. */
export function leerCuotas(s: string): Cuota[] | null {
  const out: Cuota[] = [];
  const num = (x: string) => Number(x.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  for (const p of s.split(/[;\n]|,\s+/).map((x) => x.trim()).filter(Boolean)) {
    const m = p.match(/^(\d+)\s*[x×]\s*([\d.,]+)\s*€?(?:\s*\+\s*([\d.,]+)\s*€?)?$/i);
    if (!m) return null;
    const a = num(m[2]), b = m[3] ? num(m[3]) : null;
    if (!Number(m[1]) || isNaN(a) || (b != null && isNaN(b))) return null;
    out.push(b == null ? { n: Number(m[1]), cuota: a } : { n: Number(m[1]), primera: a, cuota: b });
  }
  return out;
}
export const escribirCuotas = (cs: Cuota[]) => cs.filter((c) => c.cuota != null).map((c) => `${c.n}x${c.primera != null ? String(c.primera).replace(".", ",") + "+" : ""}${String(c.cuota).replace(".", ",")}`).join("; ");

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
