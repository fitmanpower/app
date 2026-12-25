"use client";
// Mis ventas: las ventas de cada closer (las suyas y las de su gente a cargo; admin: todas) (cerradas y reservas) con lo contratado, lo recolectado y su comisión, por periodo.
import type { LlamadaCloser, Oferta } from "./datos";
import { esCierre, euros, fechaCorta } from "./logica";

export function MisVentas({ ls, ofertas, desde, hasta, nombreCloser, verCloser, onAbrir }: {
  ls: LlamadaCloser[]; ofertas: Oferta[]; desde: Date; hasta: Date; nombreCloser: (id: string | null) => string; verCloser: boolean; onAbrir: (id: string) => void;
}) {
  // La venta cuenta el día de la llamada (igual que las métricas de arriba). Las devoluciones salen aparte y no suman.
  const en = ls.filter((l) => { const i = new Date(l.inicio); return i >= desde && i < hasta; });
  const ventas = en.filter(esCierre).sort((a, b) => new Date(b.inicio).getTime() - new Date(a.inicio).getTime());
  const devueltas = en.filter((l) => l.estado === "devolucion");
  const suma = (k: "contratado" | "recolectado" | "comision") => ventas.reduce((s, l) => s + (Number(l[k]) || 0), 0);
  const programa = (id: string | null) => ofertas.find((o) => o.id === id)?.nombre ?? "—";
  return (
    <div className="cl-ventas">
      <div className="cl-kpis">
        <div className="cl-kpi"><span>Ventas</span><b>{ventas.length}</b><small>{ventas.filter((l) => l.estado === "cerrada").length} cerradas · {ventas.filter((l) => l.estado === "reserva").length} reservas</small></div>
        <div className="cl-kpi"><span>Contratado</span><b>{euros(suma("contratado"))}</b></div>
        <div className="cl-kpi"><span>Recolectado</span><b>{euros(suma("recolectado"))}</b></div>
        <div className="cl-kpi"><span>Comisión</span><b>{euros(suma("comision"))}</b><small>estimada, sobre lo contratado</small></div>
        {devueltas.length > 0 && <div className="cl-kpi"><span>Devoluciones</span><b>{devueltas.length}</b><small>no cuentan como venta</small></div>}
      </div>
      {!ventas.length ? <div className="empty">No hay ventas en este periodo.</div> : (
        <div className="frm-tabla-w rp-scroll">
          <table className="frm-tabla frm-tabla-clic cl-tabla">
            <thead><tr><th>Fecha</th><th>Cliente</th>{verCloser && <th>Closer</th>}<th>Programa</th><th>Forma de pago</th><th>Contratado</th><th>Recolectado</th><th>Comisión</th><th>Estado</th></tr></thead>
            <tbody>
              {ventas.map((l) => (
                <tr key={l.id} onClick={() => onAbrir(l.id)}>
                  <td>{fechaCorta(l.inicio)}</td>
                  <td><b>{l.nombre || l.email || "Sin nombre"}</b></td>
                  {verCloser && <td>{nombreCloser(l.equipo_id)}</td>}
                  <td>{programa(l.oferta_id)}{l.tiempo_extra && <small className="cl-importe">{l.tiempo_extra}</small>}</td>
                  <td>{l.pago_metodo || <span className="mut">—</span>}</td>
                  <td>{euros(l.contratado)}</td>
                  <td>{euros(l.recolectado)}</td>
                  <td>{euros(l.comision)}</td>
                  <td>{l.estado === "reserva" ? "Reserva" : l.pago_ok || (Number(l.recolectado) >= Number(l.contratado) && Number(l.contratado) > 0) ? "Pagado" : "Cobrando"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={verCloser ? 5 : 4}><b>Total</b></td><td><b>{euros(suma("contratado"))}</b></td><td><b>{euros(suma("recolectado"))}</b></td><td><b>{euros(suma("comision"))}</b></td><td /></tr></tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
