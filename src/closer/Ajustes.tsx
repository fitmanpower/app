"use client";
// Ajustes del panel (solo admin): lista cerrada de ofertas con precio base y % de comisión, y quién tiene a quién a su cargo.
import { useState } from "react";
import { borrarOferta, guardarOferta, guardarResponsable, type Oferta, type Persona } from "./datos";

export function Ajustes({ eid, ofertas, equipo, onCerrar, onCambio }: {
  eid: string; ofertas: Oferta[]; equipo: (Persona & { responsable_id?: string | null })[]; onCerrar: () => void; onCambio: () => void;
}) {
  const [nueva, setNueva] = useState({ nombre: "", precio: "", comision_pct: "10" });
  const [error, setError] = useState<string | null>(null);
  const hacer = async (f: () => Promise<unknown>) => { setError(null); try { await f(); onCambio(); } catch (e) { setError((e as Error).message); } };
  const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="cl-modal-c cl-ajustes" role="dialog" aria-label="Ajustes del panel">
        <div className="cl-modal-cab"><h2>Ofertas y equipo</h2><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        <h3>Ofertas</h3>
        <p className="mut">Lo que puede elegir el closer al cerrar. Precio = base del programa sin financiación; la comisión estimada es ese % de lo contratado.</p>
        <table className="frm-tabla">
          <thead><tr><th>Oferta</th><th className="n">Precio base</th><th className="n">% comisión</th><th>Activa</th><th /></tr></thead>
          <tbody>
            {ofertas.map((o) => (
              <tr key={o.id}>
                <td><input className="cl-input" defaultValue={o.nombre} onBlur={(e) => e.target.value.trim() && e.target.value !== o.nombre && hacer(() => guardarOferta({ id: o.id, empresa_id: eid, nombre: e.target.value.trim() }))} /></td>
                <td className="n"><input className="cl-input cl-num" defaultValue={o.precio ?? ""} onBlur={(e) => num(e.target.value) !== o.precio && hacer(() => guardarOferta({ id: o.id, empresa_id: eid, precio: num(e.target.value) }))} /></td>
                <td className="n"><input className="cl-input cl-num" defaultValue={o.comision_pct} onBlur={(e) => num(e.target.value) !== o.comision_pct && hacer(() => guardarOferta({ id: o.id, empresa_id: eid, comision_pct: num(e.target.value) ?? 0 }))} /></td>
                <td><input type="checkbox" checked={o.activa} onChange={(e) => hacer(() => guardarOferta({ id: o.id, empresa_id: eid, activa: e.target.checked }))} /></td>
                <td><button type="button" className="btn mini ghost danger" onClick={() => window.confirm(`¿Borrar la oferta «${o.nombre}»? Las llamadas que ya la tengan se quedan sin oferta.`) && hacer(() => borrarOferta(o.id))}>Borrar</button></td>
              </tr>
            ))}
            <tr>
              <td><input className="cl-input" placeholder="Nueva oferta" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></td>
              <td className="n"><input className="cl-input cl-num" placeholder="€" value={nueva.precio} onChange={(e) => setNueva({ ...nueva, precio: e.target.value })} /></td>
              <td className="n"><input className="cl-input cl-num" value={nueva.comision_pct} onChange={(e) => setNueva({ ...nueva, comision_pct: e.target.value })} /></td>
              <td colSpan={2}><button type="button" className="btn mini primary" disabled={!nueva.nombre.trim()} onClick={() => hacer(async () => {
                await guardarOferta({ empresa_id: eid, nombre: nueva.nombre.trim(), precio: num(nueva.precio), comision_pct: num(nueva.comision_pct) ?? 10, orden: ofertas.length });
                setNueva({ nombre: "", precio: "", comision_pct: "10" });
              })}>Añadir</button></td>
            </tr>
          </tbody>
        </table>

        <h3>Gente a cargo</h3>
        <p className="mut">Quien tiene gente a su cargo ve en el panel y en la bandeja también las llamadas de esas personas. Los admins lo ven todo.</p>
        <table className="frm-tabla">
          <thead><tr><th>Persona</th><th>A cargo de</th></tr></thead>
          <tbody>{equipo.filter((p) => p.activo).map((p) => (
            <tr key={p.id}><td>{p.nombre}</td><td>
              <select value={p.responsable_id ?? ""} onChange={(e) => hacer(() => guardarResponsable(p.id, e.target.value || null))}>
                <option value="">— Nadie —</option>
                {equipo.filter((x) => x.id !== p.id && x.activo).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
            </td></tr>
          ))}</tbody>
        </table>
        {error && <p className="cl-error">{error}</p>}
      </div>
    </div>
  );
}
