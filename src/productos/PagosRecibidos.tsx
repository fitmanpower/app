"use client";
// Pagos que han llegado solos (Hotmart) de una persona: si están apuntados en su programa y, si pagó con otro email, buscarlos para decir que son suyos.
import { useEffect, useEffectEvent, useState } from "react";
import { asignarPago, hotmartConectado, leerPagos, leerPagosSinDueno, type PagoRecibido } from "./datos";
import { euros, type Compra } from "./logica";

const dia = (s: string) => new Date(s + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" });
const plataforma = (p: PagoRecibido) => p.origen[0].toUpperCase() + p.origen.slice(1);
const importe = (p: PagoRecibido) => (p.moneda === "EUR" ? euros(p.importe) : `${p.importe} ${p.moneda}`);
const quien = (p: PagoRecibido) => [p.nombre, p.email ?? p.telefono].filter(Boolean).join(" · ");

export function PagosRecibidos({ eid, personaId, compras = [], alCerrar, onPagos, onCambio }: {
  eid: string; personaId: string;
  /** Programas en los que se puede apuntar un pago cuyo importe no cuadra. */ compras?: Compra[];
  /** En el cierre de la llamada: el pago se apunta al guardar. */ alCerrar?: boolean;
  onPagos?: (ps: PagoRecibido[]) => void; onCambio?: () => void;
}) {
  const [ps, setPs] = useState<PagoRecibido[]>([]);
  const [conectado, setConectado] = useState(false);
  const [otros, setOtros] = useState<PagoRecibido[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [yendo, setYendo] = useState(false);
  const [vez, setVez] = useState(0);
  const poner = useEffectEvent((x: PagoRecibido[]) => {
    const cambia = x.length !== ps.length || x.some((p, i) => p.id !== ps[i].id || p.estado !== ps[i].estado || p.cobro_id !== ps[i].cobro_id);
    if (!cambia) return;
    setPs(x); onPagos?.(x);
  });
  // Mientras está abierto se mira cada 10 segundos: el closer ve entrar el pago sin recargar.
  useEffect(() => {
    let vivo = true;
    const leer = () => leerPagos(personaId).then((x) => { if (vivo) poner(x); });
    void hotmartConectado(eid).then((x) => { if (vivo) setConectado(x); });
    void leer();
    const t = setInterval(() => { if (!document.hidden) void leer(); }, 10_000);
    return () => { vivo = false; clearInterval(t); };
  }, [eid, personaId, vez]);

  const hacer = async (p: PagoRecibido, persona: string | null, compra?: string) => {
    setYendo(true); setError(null);
    try { await asignarPago(p.id, persona, compra); setOtros(null); setQ(""); setVez((n) => n + 1); onCambio?.(); }
    catch (e) { setError((e as Error).message); }
    setYendo(false);
  };
  if (!ps.length && !conectado) return null;
  const b = q.trim().toLowerCase();
  const lista = otros?.filter((p) => !b || `${quien(p)} ${p.producto ?? ""} ${p.importe}`.toLowerCase().includes(b)).slice(0, 8);
  const vivas = compras.filter((c) => c.estado === "activa" || c.estado === "reserva");
  return (
    <div className="cl-ancho pr-recibidos" aria-live="polite">
      {(!alCerrar || !!ps.length || otros) && <span className="cl-lbl">Pagos recibidos</span>}
      {ps.map((p) => (
        <div key={p.id} className="pr-recibido">
          <b>{importe(p)}</b>
          <span>{plataforma(p)} · {dia(p.fecha)}{p.producto ? " · " + p.producto : ""}<small>{quien(p)}</small></span>
          {p.estado !== "pagado" ? <span className="pr-chip rojo">{p.estado === "devuelto" ? "Devuelto" : "Devuelto en parte"}</span>
            : p.cobro_id ? <span className="pr-chip verde">✓ Apuntado</span>
            : <>
              <span className="pr-chip verde">✓ Pagado</span>
              {!alCerrar && p.moneda === "EUR" && vivas.map((c) => <button key={c.id} type="button" className="btn mini" disabled={yendo} onClick={() => void hacer(p, personaId, c.id)}>Apuntar{vivas.length > 1 ? ` en ${c.programa}` : ""}</button>)}
              <button type="button" className="btn mini ghost" disabled={yendo} onClick={() => void hacer(p, null)}>No es suyo</button>
            </>}
        </div>))}
      {!ps.length && !alCerrar && <p className="pr-nota">Aún no ha llegado ningún pago de Hotmart con su email o su teléfono.</p>}
      {!otros ? <button type="button" className="fc-link" onClick={() => leerPagosSinDueno(eid).then(setOtros, (e) => setError((e as Error).message))}>¿Ha pagado con otro email? Buscar el pago</button> : <>
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, email o importe" aria-label="Buscar el pago" />
        {lista!.map((p) => <div key={p.id} className="pr-recibido"><b>{importe(p)}</b><span>{plataforma(p)} · {dia(p.fecha)}{p.producto ? " · " + p.producto : ""}<small>{quien(p)}</small></span>
          <button type="button" className="btn mini" disabled={yendo} onClick={() => void hacer(p, personaId)}>Es suyo</button></div>)}
        {!lista!.length && <p className="pr-nota">{otros.length ? "Ninguno coincide." : "No hay pagos sin dueño en los últimos 30 días."}</p>}
        <button type="button" className="fc-link" onClick={() => { setOtros(null); setQ(""); }}>Cerrar la búsqueda</button>
      </>}
      {error && <p className="cl-error" role="alert">{error}</p>}
    </div>
  );
}
