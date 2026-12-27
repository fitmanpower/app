"use client";
// Al cerrar una venta: si el producto tiene un onboarding activo, empieza solo al guardar, con el contrato dentro. Si no, el contrato sale como siempre.
// Lo usan el cierre de Llamadas de venta y «Añadir programa» en la ficha.
import { useEffect, useMemo, useRef, useState } from "react";
import { ContratoAlCerrar, MandarContrato, prepararContrato, type ContratoElegido } from "../contratos/AlCerrar";
import { EnlaceOnb } from "./Comun";
import { empezar, leerOnboardings, leerPlantillas, leerVentas, type Empezado, type ModoGrupo, type Plantilla } from "./datos";
import { mandaEnlace, resumenAccion } from "./onboarding";
import "./onboarding.css";

export type OnbElegido = { /** null = hay varios y falta elegir. */ plantilla: string | null; /** El contrato se firma dentro. */ conContrato: boolean };
export type Alta = { contrato: ContratoElegido | null; onb: OnbElegido | null };
/** Lo que se hace nada más empezar. */
const alEmpezar = (p: Plantilla) => p.contenido.flujo.filter((r) => r.cuando.t === "empieza").flatMap((r) => r.haz).filter((a) => a.tipo !== "esperar").map((a) => resumenAccion(a));
const firma = (p: Plantilla | undefined) => !!p?.contenido.pasos.some((x) => x.tipo === "contrato" && !x.oculto);

export function AltaAlCerrar({ onOnb, ...c }: React.ComponentProps<typeof ContratoAlCerrar> & { onOnb: (o: OnbElegido | null) => void }) {
  const { eid, producto, cita, yaCerrada } = c;
  const [ps, setPs] = useState<Plantilla[] | null>(null), [ya, setYa] = useState(false), [si, setSi] = useState(!yaCerrada), [pl, setPl] = useState<string | null>(null);
  useEffect(() => { Promise.all([leerPlantillas(eid), cita && yaCerrada ? leerVentas(eid, { cita }).then((v) => (v[0] ? leerOnboardings(eid, { compras: [v[0].compra_id] }) : [])) : []]).then(([p, o]) => { setPs(p.filter((x) => x.activa)); setYa(!!o.length); }, () => setPs([])); }, [eid, cita, yaCerrada]);
  const ops = useMemo(() => (producto ? (ps ?? []).filter((p) => p.productos.includes(producto)) : []), [ps, producto]);
  const p = ops.length === 1 ? ops[0] : ops.find((x) => x.id === pl), hay = !!ops.length && !ya, dentro = hay && si && firma(p);
  const clave = hay && si ? `${p?.id ?? ""}|${dentro}` : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onOnb(clave === null ? null : { plantilla: p?.id ?? null, conContrato: dentro }); }, [clave]);
  if (!ps) return null;
  return <>
    {hay && <div className="cl-ancho ct-alcerrar"><p className="ct-linea">🚀 <span>{!si ? "Onboarding: ahora no empieza." : <>Al guardar empieza {ops.length === 1 ? <b>{ops[0].nombre}</b> : "su onboarding"}{p && alEmpezar(p).length ? ` (${alEmpezar(p).map((x) => x[0].toLowerCase() + x.slice(1)).join(", ")}).` : "."}{p && !mandaEnlace(p.contenido) && " Su enlace se lo mandas tú."}</>}</span><button type="button" className="fc-link" onClick={() => setSi(!si)}>{si ? "Ahora no" : "Empezarlo al guardar"}</button></p>
      {si && ops.length > 1 && <div className="cl-pagos" role="radiogroup" aria-label="Qué onboarding">{ops.map((o) => <button key={o.id} type="button" role="radio" aria-checked={p?.id === o.id} onClick={() => setPl(o.id)}>{o.nombre}</button>)}</div>}</div>}
    <ContratoAlCerrar key={dentro ? "dentro" : "aparte"} {...c} dentro={dentro} />
  </>;
}

/** Cómo ha quedado al empezar. */
export function Empezando({ r, nombre, telefono, aviso }: { r: Empezado; nombre: string; telefono: string | null; aviso?: string | null }) {
  return <><p><b>Onboarding en marcha.</b></p>
    {!!r.hace?.length && <><p>Se está haciendo solo:</p><ul className="ob-hecho">{r.hace.map((x, i) => <li key={i}>{x}</li>)}</ul></>}<p className="pr-nota">Cómo va cada cosa se ve en Productos › Onboarding › Clientes. Este es su enlace:</p>
    {aviso && <p className="cl-aviso">{aviso}</p>}<EnlaceOnb enlace={r.enlace} nombre={nombre} telefono={telefono} /></>;
}
/** Prepara el contrato que va dentro (si toca) y empieza el onboarding. */
export async function empezarConContrato(eid: string, de: { compra?: string; cita?: string }, onb: OnbElegido, contrato: ContratoElegido | null, grupo?: ModoGrupo) {
  const [v] = await leerVentas(eid, de); if (!v) throw new Error("No se encuentra la venta, o no tienes permiso para empezar su onboarding.");
  const x = onb.conContrato && contrato && contrato.via !== "no" ? await prepararContrato(eid, { compra: v.compra_id }, contrato) : null;
  const r = await empezar({ empresa: eid, compra: v.compra_id, plantilla: onb.plantilla!, grupo });
  return { r, v, aviso: x && "error" in x ? `Su contrato no se ha podido preparar: ${x.error} Mándalo desde Productos › Contratos y le saldrá en sus pasos.` : null };
}
/** Después de guardar la venta: contrato y onboarding, y dice cómo ha ido. */
export function MandarAlta({ eid, compra, cita, alta, onListo }: { eid: string; compra?: string; cita?: string; alta: Alta; onListo: (aviso?: string) => void }) {
  const { contrato, onb } = alta, [parte, setParte] = useState<"contrato" | "onb">(contrato && !onb?.conContrato ? "contrato" : "onb");
  const [f, setF] = useState<Awaited<ReturnType<typeof empezarConContrato>> | { error: string } | null>(null), hecho = useRef(false);
  const ir = () => { setF(null); empezarConContrato(eid, { compra, cita }, onb!, contrato).then(setF, (e) => setF({ error: (e as Error).message })); };
  // Una sola vez, al llegar.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (parte === "onb" && onb && !hecho.current) { hecho.current = true; ir(); } }, [parte]);
  if (parte === "contrato") return <MandarContrato eid={eid} compra={compra} cita={cita} elegido={contrato!} onListo={(t) => (onb ? setParte("onb") : onListo(t))} />;
  if (!f) return <p className="pr-nota" role="status">Venta guardada. Empezando su onboarding…</p>;
  if ("error" in f) return <><p><b>La venta está guardada, pero el onboarding no ha empezado.</b></p><p className="cl-error">{f.error}</p><div className="cl-modal-pie"><button type="button" className="btn ghost" onClick={() => onListo()}>Más tarde</button><button type="button" className="btn primary" onClick={ir}>Probar otra vez</button></div></>;
  return <><Empezando r={f.r} nombre={f.v.nombre ?? "el cliente"} telefono={f.v.telefono} aviso={f.aviso} /><div className="cl-modal-pie"><button type="button" className="btn primary" onClick={() => onListo()}>Listo</button></div></>;
}
