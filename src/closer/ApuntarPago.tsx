"use client";
// El cliente ha pagado otra parte de lo que compró: se marca cuál y ya está. Si su onboarding aún no había empezado, se puede empezar aquí mismo.
import { useEffect, useState } from "react";
import { SoltarComprobante } from "@/productos/Comprobantes";
import { hoyLocal } from "@/productos/Contexto";
import { guardarCobro, leerCompras, subirComprobantes } from "@/productos/datos";
import { euros, type Cobro, type Compra } from "@/productos/logica";
import { EnMarcha } from "@/productos/onboarding/EnMarcha";
import { METODOS } from "@/productos/PagosMedida";
import "@/productos/productos.css";
import type { LlamadaCloser } from "./datos";

const dia = (s: string) => new Date(s + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" });
export function ApuntarPago({ llamada: l, onCerrar, onGuardado }: { llamada: Pick<LlamadaCloser, "id" | "empresa_id" | "persona_id" | "nombre" | "email">; onCerrar: () => void; onGuardado: () => void }) {
  const [d, setD] = useState<{ c: Compra; ps: Cobro[] } | null>(null), [cual, setCual] = useState<string[]>([]), [fecha, setFecha] = useState(hoyLocal), [metodo, setMetodo] = useState(""), [archivos, setArchivos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null), [yendo, setYendo] = useState(false), [hecho, setHecho] = useState<number | null>(null);
  const [falta, setFalta] = useState<string | null>(null);
  useEffect(() => {
    if (!l.persona_id) return;
    leerCompras(l.persona_id).then(({ compras, cobros }) => {
      const c = compras.find((x) => x.cita_id === l.id); if (!c) return setFalta("No se encuentra esta venta.");
      const ps = cobros.filter((x) => x.compra_id === c.id && !x.cobrado_el).sort((a, b) => a.vence.localeCompare(b.vence));
      setD({ c, ps }); setCual(ps[0] ? [ps[0].id] : []); setMetodo(ps[0]?.metodo ?? "");
    }, (e) => setFalta((e as Error).message));
  }, [l.id, l.persona_id]);
  const total = d?.ps.filter((x) => cual.includes(x.id)).reduce((t, x) => t + Number(x.importe), 0) ?? 0, hoy = hoyLocal();
  const guardar = async () => {
    if (!cual.length) return setError("Marca qué ha pagado.");
    if (!fecha) return setError("Pon el día en que ha pagado.");
    setYendo(true); setError(null);
    let quedan = cual;
    try {
      for (const id of cual) { await guardarCobro(d!.c.id, id, { cobrado_el: fecha, ...(metodo ? { metodo } : {}) }); quedan = quedan.filter((x) => x !== id); }
    } catch (e) { setD({ ...d!, ps: d!.ps.filter((x) => !cual.includes(x.id) || quedan.includes(x.id)) }); setCual(quedan); setError("No se ha podido apuntar: " + (e as Error).message); setYendo(false); onGuardado(); return; }
    let mal: string | null = null;
    if (archivos.length) try { await subirComprobantes(l.empresa_id, archivos, { compra_id: d!.c.id, cobro_id: cual[0] }); } catch (e) { mal = `El pago está apuntado, pero el comprobante no se ha subido: ${(e as Error).message}`; }
    window.dispatchEvent(new Event("fmp-compras")); onGuardado(); setHecho(total); setError(mal); setYendo(false);
  };
  return <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !yendo) onCerrar(); }}><div className="cl-modal-c" role="dialog" aria-label="Apuntar pago">
    <div className="cl-modal-cab"><div><h2>{hecho != null ? "Pago apuntado" : "Ha pagado"}</h2><small>{[l.nombre || l.email || "Sin nombre", d?.c.programa].filter(Boolean).join(" · ")}</small></div><button type="button" className="btn ghost mini" aria-label="Cerrar" disabled={yendo} onClick={onCerrar}>✕</button></div>
    {hecho != null ? <><p className="em-ok">✓ {euros(hecho)} cobrados</p><EnMarcha eid={l.empresa_id} cita={l.id} enlace /></>
      : !l.persona_id ? <p className="cl-aviso">Esta llamada no está unida a una persona del CRM: el pago no se puede apuntar aquí.</p>
      : falta ? <p className="cl-error">{falta}</p> : !d ? <p className="pr-nota">Mirando qué le queda por pagar…</p>
      : !d.ps.length ? <p>No le queda ningún pago pendiente. Si ha pagado algo más, se añade en su ficha, pestaña Compras.</p> : <>
        <p className="cl-pregunta">¿Qué ha pagado?</p>
        <ul className="cl-pendientes">{d.ps.map((x) => <li key={x.id}><label><input type="checkbox" checked={cual.includes(x.id)} onChange={(e) => setCual(e.target.checked ? [...cual, x.id] : cual.filter((y) => y !== x.id))} /><span><b>{x.concepto}</b><small className={x.vence < hoy ? "rojo" : ""}>{x.vence < hoy ? "Vencía" : "Toca"} el {dia(x.vence)}</small></span><b>{euros(x.importe)}</b></label></li>)}</ul>
        <div className="cl-campos"><label>¿Qué día?<input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} /></label>
          <label>¿Cómo? (opcional)<select value={metodo} onChange={(e) => setMetodo(e.target.value)}><option value="">— Elige —</option>{[...new Set([...METODOS, ...(metodo ? [metodo] : [])])].map((m) => <option key={m}>{m}</option>)}</select></label>
          <SoltarComprobante archivos={archivos} onCambio={setArchivos} /></div>
        <p className="pr-nota">¿Ha pagado otra cantidad? Se cambia en su ficha, pestaña Compras.</p></>}
    {error && <p className="cl-error" role="alert">{error}</p>}
    <div className="cl-modal-pie">{hecho != null || (d && !d.ps.length) || falta || !l.persona_id ? <button type="button" className="btn primary" onClick={onCerrar}>Listo</button>
      : <><button type="button" className="btn ghost" disabled={yendo} onClick={onCerrar}>Cancelar</button><button type="button" className="btn primary" disabled={yendo || !d || !cual.length} onClick={() => void guardar()}>{yendo ? "Guardando…" : cual.length ? `Apuntar ${euros(total)}` : "Apuntar"}</button></>}</div>
  </div></div>;
}
