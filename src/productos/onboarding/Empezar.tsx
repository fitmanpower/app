"use client";
// Empezar a mano el onboarding de una venta: cuál, y qué grupo de WhatsApp.
import { useEffect, useState } from "react";
import { ContratoAlCerrar, type ContratoElegido } from "../contratos/AlCerrar";
import { contratosDeCompras } from "../contratos/datos";
import { Empezando, empezarConContrato } from "./AlCerrar";
import { leerPlantillas, preparar, type ModoGrupo, type Plantilla, type Preparado, type VentaOnb } from "./datos";
import { grupoDe } from "./onboarding";

export function EmpezarOnboarding({ eid, venta: v, onCerrar, onHecho }: { eid: string; venta: VentaOnb; onCerrar: () => void; onHecho: () => void }) {
  const [ps, setPs] = useState<Plantilla[] | null>(null), [pl, setPl] = useState<string | null>(null), [ct, setCt] = useState(true), [contrato, setContrato] = useState<ContratoElegido | null>(null);
  const [pre, setPre] = useState<{ de: string; x: Preparado | { error: string } } | null>(null), [g, setG] = useState<ModoGrupo | null>(null), [error, setError] = useState<string | null>(null), [yendo, setYendo] = useState(false), [fin, setFin] = useState<Awaited<ReturnType<typeof empezarConContrato>> | null>(null);
  useEffect(() => { Promise.all([leerPlantillas(eid), contratosDeCompras([v.compra_id]).catch(() => [])]).then(([xs, cs]) => { const o = [...xs.filter((x) => x.productos.includes(v.producto_id ?? "")), ...xs.filter((x) => !x.productos.includes(v.producto_id ?? ""))]; setPs(o); setPl(o[0]?.id ?? null); setCt(cs.some((c) => c.estado === "enviado" || c.estado === "visto" || c.estado === "firmado")); }, (e) => setError((e as Error).message)); }, [eid, v]);
  useEffect(() => { if (!pl) return; let vivo = true; preparar({ empresa: eid, compra: v.compra_id, plantilla: pl }).then((x) => vivo && setPre({ de: pl, x }), (e) => vivo && setPre({ de: pl, x: { error: (e as Error).message } })); return () => { vivo = false; }; }, [eid, v, pl]);
  const p = ps?.find((x) => x.id === pl), falta = !!p?.contenido.pasos.some((x) => x.tipo === "contrato" && !x.oculto) && !ct, x = pre?.de === pl ? pre?.x : null, gr = x && "grupo" in x ? x.grupo : null, modo: ModoGrupo = g ?? (gr?.previo && p && grupoDe(p.contenido)?.aprovechar ? "previo" : "nuevo");
  const ir = async () => { if (!p) return; if (falta && contrato?.falta) return setError(contrato.falta); setYendo(true); setError(null); try { setFin(await empezarConContrato(eid, { compra: v.compra_id }, { plantilla: p.id, conContrato: falta }, contrato, gr ? modo : undefined)); } catch (e) { setError((e as Error).message); } setYendo(false); };
  return <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !yendo) (fin ? onHecho : onCerrar)(); }}><div className="cl-modal-c" role="dialog" aria-label="Empezar onboarding">
    <div className="cl-modal-cab"><div><h2>Empezar onboarding</h2><small>{v.nombre || "Sin nombre"} · {v.programa}</small></div><button type="button" className="btn ghost mini" aria-label="Cerrar" disabled={yendo} onClick={fin ? onHecho : onCerrar}>✕</button></div>
    {fin ? <><Empezando r={fin.r} nombre={v.nombre ?? "el cliente"} telefono={v.telefono} aviso={fin.aviso} /><div className="cl-modal-pie"><button type="button" className="btn primary" onClick={onHecho}>Listo</button></div></> : <>
      {!ps ? <p className="pr-nota">Cargando…</p> : !ps.length ? <p>Aún no hay ningún onboarding. Se crean en Productos › Onboarding.</p> : <div className="cl-campos">
        {ps.length > 1 && <label className="cl-ancho">Onboarding<select value={pl ?? ""} onChange={(e) => { setPl(e.target.value); setG(null); }}>{ps.map((y) => <option key={y.id} value={y.id}>{y.nombre}</option>)}</select></label>}
        {falta && <ContratoAlCerrar eid={eid} producto={v.producto_id} email={v.email} dentro onCambio={setContrato} />}
        {p && grupoDe(p.contenido) && (!x ? <p className="cl-ancho pr-nota">Mirando el grupo de WhatsApp…</p> : "error" in x ? <p className="cl-ancho cl-error">{x.error}</p> : gr && <div className="cl-ancho ct-alcerrar">
          <span className="cl-lbl">Grupo de WhatsApp</span><div className="cl-pagos" role="radiogroup" aria-label="Grupo de WhatsApp">{([...(gr.previo ? [["previo", "Seguir con el de la prellamada"]] : []), ["nuevo", "Crear uno nuevo"], ["no", "Sin grupo"]] as [ModoGrupo, string][]).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={modo === k} onClick={() => setG(k)}>{t}</button>)}</div>
          {modo === "no" && <p className="pr-nota">Lo que iba al grupo le llega por privado.</p>}{modo !== "no" && <p className="pr-nota">{modo === "previo" ? <>Grupo «{gr.previo}». Se añade a quien falte de: </> : gr.crea ? <>Lo crea <b>{gr.crea}</b>. Entran: </> : <span className="rojo">No hay ningún número conectado por QR para crearlo. Entrarían: </span>}{gr.entran.map((e) => e.quien + (e.admin ? " (administrador)" : "")).join(", ")}.</p>}
          {modo !== "no" && !!gr.sin_tel.length && <p className="cl-aviso">No se sabe el teléfono de: {gr.sin_tel.join(", ")}. Quedan fuera hasta que lo pongas; después se añaden desde su onboarding.</p>}</div>)}
      </div>}
      {error && <p className="cl-error">{error}</p>}<div className="cl-modal-pie"><button type="button" className="btn ghost" disabled={yendo} onClick={onCerrar}>Cancelar</button><button type="button" className="btn primary" disabled={yendo || !p || !p.contenido.pasos.some((y) => !y.oculto)} onClick={() => void ir()}>{yendo ? "Empezando…" : "Empezar"}</button></div></>}
  </div></div>;
}
