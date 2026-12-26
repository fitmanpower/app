// Aviso de Hotmart (webhook 2.0.0) → pago de la app. Sin dependencias: se prueba con node (src/productos/hotmart.test.ts).
export type PagoRecibido = {
  ref: string; estado: "pagado" | "devuelto" | "devuelto_parte"; importe: number; moneda: string; fecha: string;
  producto: string | null; codigo: string | null; nombre: string | null; email: string | null; telefono: string | null;
};
const ESTADO: Record<string, PagoRecibido["estado"]> = {
  PURCHASE_APPROVED: "pagado", PURCHASE_COMPLETE: "pagado", PURCHASE_REFUNDED: "devuelto", PURCHASE_CHARGEBACK: "devuelto",
};
const texto = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, 300) || null : null);
/** Hotmart manda las fechas en milisegundos (a veces como texto) o en ISO. */
function dia(...vs: unknown[]): string {
  for (const v of vs) {
    const d = new Date(typeof v === "string" && /^\d+$/.test(v) ? Number(v) : (v as string | number));
    if (v && !isNaN(d.getTime())) return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  }
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
}

/** null = aviso que no es un pago ni una devolución, o de prueba. Lanza un error si es un pago y le falta algo imprescindible. */
export function leerHotmart(a: unknown): PagoRecibido | null {
  // deno-lint-ignore no-explicit-any
  const x = a as any, estado = ESTADO[x?.event], c = x?.data?.purchase, b = x?.data?.buyer, prod = x?.data?.product;
  if (!estado) return null;
  // Botón «Enviar prueba» de Hotmart: datos inventados.
  if (prod?.id === 0 || /@example\.(com|org)$/i.test(b?.email ?? "")) return null;
  const importe = Number(c?.price?.value ?? c?.full_price?.value), ref = texto(c?.transaction);
  if (!ref || !(importe >= 0)) throw new Error("Aviso de Hotmart sin transacción o sin importe");
  if (importe === 0) return null;
  const tel = (texto(b?.checkout_phone) ?? "").replace(/\D/g, ""), pre = (texto(b?.checkout_phone_code) ?? "").replace(/\D/g, "");
  return {
    ref, importe, estado: c?.status === "PARTIALLY_REFUNDED" ? "devuelto_parte" : estado, moneda: (texto(c?.price?.currency_value ?? c?.full_price?.currency_value) ?? "EUR").toUpperCase(),
    fecha: dia(c?.approved_date, c?.order_date, x?.creation_date), producto: texto(prod?.name), codigo: texto(c?.offer?.code),
    nombre: texto(b?.name), email: texto(b?.email)?.toLowerCase() ?? null, telefono: tel ? (tel.length < 9 ? pre + tel : tel) : null,
  };
}
