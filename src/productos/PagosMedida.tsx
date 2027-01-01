"use client";
// Pagos acordados solo para una venta: importe, fecha y método de cada uno, y si ya está cobrado. No cambia las formas de pago del producto.
import { useState } from "react";
import { euros, type PagoMedida } from "./logica";

export const METODOS = ["Transferencia", "Hotmart", "Klarna", "SeQura", "Stripe", "Bizum"];
export type FilaMedida = { k: string; importe: string; fecha: string; metodo: string; cobrado: boolean };
const num = (s: string) => Number(s.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
/** Mismo día del mes siguiente (o el último, si no existe). */
export function mesSiguiente(f: string): string {
  const [a, m, d] = f.split("-").map(Number), ultimo = new Date(a, m + 1, 0).getDate(), x = new Date(a, m, Math.min(d, ultimo));
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
const nueva = (x: Partial<FilaMedida>): FilaMedida => ({ k: crypto.randomUUID(), importe: "", fecha: "", metodo: "", cobrado: false, ...x });
export const filasDe = (ps: PagoMedida[]) => ps.map((p) => nueva({ importe: String(p.importe).replace(".", ","), fecha: p.fecha, metodo: p.metodo ?? "", cobrado: !!p.cobrado }));
export const filasIniciales = (hoy: string) => [nueva({ fecha: hoy, cobrado: true }), nueva({ fecha: mesSiguiente(hoy) })];
/** Los pagos ya en números, o qué falta por rellenar. */
export function leerFilas(fs: FilaMedida[], hoy: string): { pagos: PagoMedida[]; falta: string | null } {
  const pagos = fs.map((f) => ({ importe: num(f.importe), fecha: f.fecha, ...(f.metodo ? { metodo: f.metodo } : {}), ...(f.cobrado ? { cobrado: true } : {}) }));
  const falta = fs.some((f, i) => !f.importe.trim() || !(pagos[i].importe > 0)) ? "Pon el importe de cada pago." : fs.some((f) => !f.fecha) ? "Pon la fecha de cada pago."
    : fs.some((f) => f.cobrado && f.fecha > hoy) ? "Un pago ya cobrado no puede tener una fecha futura." : null;
  return { pagos: pagos.filter((p) => p.importe > 0).sort((a, b) => a.fecha.localeCompare(b.fecha)), falta };
}

export function PagosMedida({ filas, onCambio, precio, reservado, sinCobrado }: { /** Si está cobrado se pregunta después. */ sinCobrado?: boolean; filas: FilaMedida[]; onCambio: (f: FilaMedida[]) => void; precio: number | null; reservado: number }) {
  const [tocado, setTocado] = useState(false);
  const poner = (k: string, c: Partial<FilaMedida>) => { setTocado(true); onCambio(filas.map((f) => (f.k === k ? { ...f, ...c } : f))); };
  const total = filas.reduce((t, f) => t + (num(f.importe) || 0), 0) + reservado, dif = precio == null ? 0 : Math.round((precio - total) * 100) / 100;
  const u = filas[filas.length - 1];
  return (
    <div className="cl-ancho pr-filas pr-medida">
      <p className="pr-nota">Solo para esta venta: el producto no cambia.</p>
      {filas.map((f, i) => <div key={f.k}>
        <span>{i + 1}.º</span>
        <input inputMode="decimal" value={f.importe} placeholder="€" aria-label={`Importe del pago ${i + 1}`} autoFocus={i === 0 && !tocado && !f.importe} onChange={(e) => poner(f.k, { importe: e.target.value })} />
        <input type="date" value={f.fecha} aria-label={`Fecha del pago ${i + 1}`} onChange={(e) => poner(f.k, { fecha: e.target.value })} />
        <select value={f.metodo} aria-label={`Método del pago ${i + 1}`} onChange={(e) => poner(f.k, { metodo: e.target.value })}>
          <option value="">Método</option>{[...METODOS, ...(f.metodo && !METODOS.includes(f.metodo) ? [f.metodo] : [])].map((m) => <option key={m}>{m}</option>)}</select>
        {!sinCobrado && <label className="cl-check"><input type="checkbox" checked={f.cobrado} onChange={(e) => poner(f.k, { cobrado: e.target.checked })} />Cobrado</label>}
        {filas.length > 1 && <button type="button" className="btn mini ghost" aria-label={`Quitar el pago ${i + 1}`} onClick={() => onCambio(filas.filter((x) => x.k !== f.k))}>✕</button>}
      </div>)}
      <div>
        <button type="button" className="btn mini" onClick={() => onCambio([...filas, nueva({ fecha: u.fecha ? mesSiguiente(u.fecha) : "", metodo: u.metodo })])}>＋ Otro pago</button>
        {dif !== 0 && total > reservado && <span className="pr-cuando">{dif > 0 ? `Faltan ${euros(dif)} para llegar al precio` : `Son ${euros(-dif)} más que el precio`} ({euros(precio)})</span>}
      </div>
    </div>
  );
}
