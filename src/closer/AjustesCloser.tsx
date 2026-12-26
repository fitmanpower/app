"use client";
// Ajustes de Llamadas de venta (Configuración › Usuarios › Closers, solo admin): quién lleva a quién y los tipos de lead para repescar.
// Los programas, precios y comisiones están en Productos.
import { useCallback, useEffect, useState } from "react";
import { leerEquipo } from "@/ventas/datos";
import { guardarRepescaCfg, guardarResponsable, leerRepescaCfg, type Persona, type RepescaCfg } from "./datos";
import "./closer.css";

/** Lista editable de textos (añadir, quitar, subir). */
function Lista({ items, placeholder, onCambio }: { items: string[]; placeholder: string; onCambio: (x: string[]) => void }) {
  const [nuevo, setNuevo] = useState("");
  const anadir = () => { const t = nuevo.trim(); if (t && !items.includes(t)) onCambio([...items, t]); setNuevo(""); };
  return (
    <div className="cl-lista-ed">
      {items.map((t, i) => (
        <span key={t} className="cl-lista-it">{t}
          {i > 0 && <button type="button" aria-label={"Subir " + t} onClick={() => onCambio([...items.slice(0, i - 1), t, items[i - 1], ...items.slice(i + 1)])}>↑</button>}
          <button type="button" aria-label={"Quitar " + t} onClick={() => onCambio(items.filter((x) => x !== t))}>✕</button></span>
      ))}
      <span className="cl-lista-nuevo"><input className="cl-input" value={nuevo} placeholder={placeholder} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") anadir(); }} />
        <button type="button" className="btn mini" disabled={!nuevo.trim()} onClick={anadir}>Añadir</button></span>
    </div>
  );
}

export function AjustesCloser({ eid }: { eid: string }) {
  const [equipo, setEquipo] = useState<(Persona & { responsable_id?: string | null })[] | null>(null);
  const [cfg, setCfg] = useState<RepescaCfg | null>(null);
  const [error, setError] = useState<string | null>(null);
  const leer = useCallback(() => Promise.all([leerEquipo(eid), leerRepescaCfg(eid)]).then(([e, c]) => { setEquipo(e); setCfg(c); }, (e) => setError((e as Error).message)), [eid]);
  useEffect(() => { void leer(); }, [leer]);
  const hacer = async (f: () => Promise<unknown>) => { setError(null); try { await f(); await leer(); } catch (e) { setError((e as Error).message); } };
  if (!equipo || !cfg) return <div className="empty">{error ? "No se pudo cargar: " + error : "Cargando…"}</div>;

  return (
    <div className="cl-ajustes-pag">
      <h3>Quién lleva a quién</h3>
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

      <h3>Tipos de lead para repescar</h3>
      <p className="mut">Cuando una llamada no acaba en venta, el closer elige uno de estos tipos. Dice en qué lanzamiento volver a escribirle.</p>
      <label className="cl-lista-l">Tipos de lead (dicen en qué lanzamiento repescarle)</label>
      <Lista items={cfg.tipos} placeholder="Nuevo tipo (p. ej. No se ve para comprometerse)" onCambio={(tipos) => hacer(() => guardarRepescaCfg(eid, { ...cfg, tipos }))} />
      {cfg.tipos.length > 0 && <table className="frm-tabla">
        <thead><tr><th>Tipo de lead</th><th>Se le repesca en</th></tr></thead>
        <tbody>{cfg.tipos.map((t) => (
          <tr key={t}><td>{t}</td><td><input className="cl-input" defaultValue={cfg.lanzamientos[t] ?? ""} placeholder="Lanzamiento u oferta (p. ej. Programa corto)"
            onBlur={(e) => e.target.value.trim() !== (cfg.lanzamientos[t] ?? "") && hacer(() => guardarRepescaCfg(eid, { ...cfg, lanzamientos: { ...cfg.lanzamientos, [t]: e.target.value.trim() } }))} /></td></tr>
        ))}</tbody>
      </table>}
      {error && <p className="cl-error">{error}</p>}
    </div>
  );
}
