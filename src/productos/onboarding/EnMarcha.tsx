"use client";
// Lo que se va haciendo solo tras una venta o una reserva, en directo, para el closer: grupo, mensajes, contrato y pasos. Lo que falla se repite o se marca como hecho a mano.
// Lo usan el final del cierre, la ficha de la llamada y «Ha pagado».
import { useCallback, useEffect, useState } from "react";
import { EmpezarOnboarding } from "./Empezar";
import { enlaceDe, hechoAMano, leerOnboardings, leerPlantillas, leerVentas, llevarGrupo, repetirAccion, reservar, type Onboarding, type VentaOnb } from "./datos";
import { marchaDe, type Linea } from "./enMarcha";
import { EnlaceOnb } from "./Comun";
import { plantillaReserva } from "./elegir";
import "./onboarding.css";

const ICONO: Record<Linea["estado"], string> = { hecho: "✓", yendo: "", espera: "·", mal: "!" };
type D = { o: Onboarding | null; venta: VentaOnb | null };
export function EnMarcha({ eid, compra, cita, reserva, enlace, onCambio }: {
  eid: string; compra?: string; cita?: string; /** Todavía es una reserva. */ reserva?: boolean; /** Con su enlace a la vista. */ enlace?: boolean; /** Ha cambiado algo de la llamada (el grupo ya está). */ onCambio?: () => void;
}) {
  const [d, setD] = useState<D | null>(null), [error, setError] = useState<string | null>(null), [yendo, setYendo] = useState<string | null>(null), [url, setUrl] = useState<string | null>(null), [empezar, setEmpezar] = useState(false), [copiado, setCopiado] = useState(false);
  const leer = useCallback(async () => {
    const [v] = await leerVentas(eid, compra ? { compra } : { cita }), [o] = v ? await leerOnboardings(eid, { compras: [v.compra_id] }) : [];
    setD({ o: o ?? null, venta: v ?? null });
  }, [eid, compra, cita]);
  const o = d?.o ?? null, ls = o ? marchaDe(o) : [], rapido = ls.some((x) => x.estado === "yendo") || (!!o && !o.contenido.soloGrupo && Object.keys(o.acciones).length === 0), dentro = !!o?.grupo.jid;
  useEffect(() => { const ir = () => { if (!document.hidden) leer().then(() => setError(null), (e) => setError((e as Error).message)); }; ir(); const i = setInterval(ir, rapido ? 3000 : 20_000); return () => clearInterval(i); }, [leer, rapido]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (dentro) onCambio?.(); }, [dentro]);
  const con = async (k: string, fn: () => Promise<unknown>) => { setYendo(k); setError(null); try { await fn(); await leer(); setUrl(null); } catch (e) { setError((e as Error).message); } setYendo(null); };
  const b = (k: string, t: string, fn: () => Promise<unknown>, primary = false) => <button type="button" className={"btn mini" + (primary ? " primary" : "")} disabled={!!yendo} onClick={() => void con(k, fn)}>{yendo === k ? "Un momento…" : t}</button>;
  if (!d) return error ? <p className="cl-error">{error}</p> : <p className="pr-nota" role="status">Mirando cómo va…</p>;
  const v = d.venta;
  const crearGrupo = async () => { const p = plantillaReserva(await leerPlantillas(eid), v!.producto_id); if (!p) throw new Error("Este producto no tiene ningún onboarding. Se crea en Productos › Onboarding."); await reservar({ empresa: eid, compra: v!.compra_id, plantilla: p.id }); };
  const acciones = (x: Linea) => {
    if (!o || !x.que) return null;
    if (x.que === "grupo") return <>{b("g", "Probar otra vez", () => llevarGrupo(o.id, "nuevo"), true)}<button type="button" className="btn mini" disabled={!!yendo} onClick={() => setUrl(url === null ? "" : null)}>Lo he creado yo</button></>;
    if (x.que === "faltan") return b("f", "Añadirles", () => llevarGrupo(o.id, "faltan"));
    if (x.que === "entrar") return <>{o.grupo.url && <button type="button" className="btn mini" onClick={() => void navigator.clipboard.writeText(o.grupo.url!).then(() => setCopiado(true), () => setError("No se pudo copiar el enlace."))}>{copiado ? "✓ Copiado" : "Copiar invitación"}</button>}{b("d", "Ya está dentro", () => llevarGrupo(o.id, "dentro"))}</>;
    return <>{b("r" + x.id, "Probar otra vez", () => repetirAccion(o.id, x.id), true)}{b("m" + x.id, "Ya lo he hecho yo", () => hechoAMano(o.id, x.id))}</>;
  };
  return <div className="em">
    {!v ? <p className="pr-nota">No se encuentra la venta, o no tienes permiso para ver su onboarding.</p>
      : !o ? <div className="em-nada"><p>{reserva ? "Aún no se ha creado su grupo de WhatsApp." : "Su onboarding no ha empezado."}</p>{reserva ? b("c", "Crear ya su grupo", crearGrupo, true) : <button type="button" className="btn mini primary" onClick={() => setEmpezar(true)}>Empezar onboarding</button>}</div>
      : <>
        <ul className="em-lista" aria-live="polite">{ls.map((x) => <li key={x.id} className={x.estado}><i aria-hidden="true">{ICONO[x.estado]}</i><div><b>{x.t}</b>{x.detalle && <small>{x.detalle}</small>}
          {x.que && <span className="em-acc">{acciones(x)}</span>}
          {x.que === "grupo" && url !== null && <span className="em-acc"><input className="cl-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Pega su enlace: https://chat.whatsapp.com/…" aria-label="Enlace de invitación del grupo" />{b("u", "Usarlo", () => llevarGrupo(o.id, "enlace", url), true)}<small>Uno de los números conectados tiene que estar ya en el grupo.</small></span>}</div></li>)}</ul>
        {o.contenido.soloGrupo && (reserva ? <p className="pr-nota">El contrato y sus pasos le llegan solos cuando pague y cierres la venta.</p> : <div className="em-nada"><p>De momento solo tiene su grupo.</p><button type="button" className="btn mini primary" onClick={() => setEmpezar(true)}>Empezar el resto</button></div>)}
        {!o.contenido.soloGrupo && enlace && <details className="em-enlace"><summary>Su enlace, por si quieres mandárselo tú</summary><EnlaceOnb enlace={enlaceDe(o.token)} nombre={o.cliente_nombre} telefono={o.cliente_telefono} /></details>}
      </>}
    {error && <p className="cl-error" role="alert">{error}</p>}
    {empezar && v && <EmpezarOnboarding eid={eid} venta={v} onCerrar={() => setEmpezar(false)} onHecho={() => { setEmpezar(false); void leer(); }} />}
  </div>;
}
