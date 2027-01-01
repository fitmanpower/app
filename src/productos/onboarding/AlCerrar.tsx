"use client";
// Al cerrar una venta: si el producto tiene un onboarding activo, empieza solo al guardar, con el contrato dentro. Si no, el contrato sale como siempre.
// Lo usan el cierre de Llamadas de venta y «Añadir programa» en la ficha.
import { useEffect, useMemo, useRef, useState } from "react";
import { ContratoAlCerrar, MandarContrato, prepararContrato, type ContratoElegido } from "../contratos/AlCerrar";
import { contratosDeCompras } from "../contratos/datos";
import { activasDe, plantillaReserva } from "./elegir";
import { EnMarcha } from "./EnMarcha";
import { empezar, leerOnboardings, leerPlantillas, leerVentas, reservar, type ModoGrupo, type Plantilla } from "./datos";
import { mandaEnlace, resumenAccion } from "./onboarding";
import "./onboarding.css";

export type OnbElegido = { /** null = hay varios y falta elegir. */ plantilla: string | null; /** El contrato se firma dentro. */ conContrato: boolean };
export type Alta = { contrato: ContratoElegido | null; onb: OnbElegido | null; /** Ha pagado una reserva: solo su grupo, con este onboarding. */ reserva?: string | null };
/** Lo que se hace nada más empezar. */
const alEmpezar = (p: Plantilla) => p.contenido.flujo.filter((r) => r.cuando.t === "empieza").flatMap((r) => r.haz).filter((a) => a.tipo !== "esperar").map((a) => resumenAccion(a));
const firma = (p: Plantilla | undefined) => !!p?.contenido.pasos.some((x) => x.tipo === "contrato" && !x.oculto);

export function AltaAlCerrar({ onOnb, pagado = true, empezar: pedido, ...c }: React.ComponentProps<typeof ContratoAlCerrar> & { onOnb: (o: OnbElegido | null) => void; /** Aún no ha pagado nada: no empieza si no se pide. */ pagado?: boolean; /** Se ha pedido que empiece aunque no haya pagado. */ empezar?: boolean }) {
  const { eid, producto, cita, yaCerrada } = c;
  const [ps, setPs] = useState<Plantilla[] | null>(null), [ya, setYa] = useState(false), [conGrupo, setConGrupo] = useState(false), [siE, setSi] = useState<boolean | null>(null), [pl, setPl] = useState<string | null>(null), si = siE ?? (!yaCerrada && (pagado || !!pedido));
  useEffect(() => { Promise.all([leerPlantillas(eid), cita ? leerVentas(eid, { cita }).then((v) => (v[0] ? leerOnboardings(eid, { compras: [v[0].compra_id] }) : [])).catch(() => []) : []]).then(([p, o]) => { setPs(p); setYa(o.some((x) => !x.contenido.soloGrupo)); setConGrupo(o.some((x) => x.contenido.soloGrupo && x.grupo.jid)); }, () => setPs([])); }, [eid, cita]);
  const ops = useMemo(() => activasDe(ps ?? [], producto), [ps, producto]);
  const p = ops.length === 1 ? ops[0] : ops.find((x) => x.id === pl), hay = !!ops.length && !ya, dentro = hay && si && firma(p);
  const clave = hay && si ? `${p?.id ?? ""}|${dentro}` : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onOnb(clave === null ? null : { plantilla: p?.id ?? null, conContrato: dentro }); }, [clave]);
  if (!ps) return null;
  const hara = p ? alEmpezar(p).filter((x) => !conGrupo || x !== "Crear su grupo de WhatsApp") : [];
  return <>
    {!ops.length && !ya && producto && <p className="cl-ancho cl-aviso">Este producto no tiene ningún onboarding activo: al guardar no se crea el grupo ni se le manda nada. Se activa en Productos › Onboarding.</p>}
    {hay && <div className="cl-ancho ct-alcerrar"><p className="ct-linea">🚀 <span>{!si ? !pagado && !yaCerrada && siE === null ? "Aún no ha pagado: el onboarding no empieza todavía." : "Onboarding: ahora no empieza." : <>Al guardar empieza {ops.length === 1 ? <b>{ops[0].nombre}</b> : "su onboarding"}{hara.length ? <>: {hara.map((x) => (x.startsWith("WhatsApp") ? x : x[0].toLowerCase() + x.slice(1))).join(", ")}.</> : "."}{conGrupo && " Sigue en el grupo que ya tiene."}{p && !mandaEnlace(p.contenido) && " Su enlace se lo mandas tú."}</>}</span><button type="button" className="fc-link" onClick={() => setSi(!si)}>{si ? "Ahora no" : "Empezarlo al guardar"}</button></p>
      {si && ops.length > 1 && <div className="cl-pagos" role="radiogroup" aria-label="Qué onboarding">{ops.map((o) => <button key={o.id} type="button" role="radio" aria-checked={p?.id === o.id} onClick={() => setPl(o.id)}>{o.nombre}</button>)}</div>}</div>}
    <ContratoAlCerrar key={dentro ? "dentro" : "aparte"} {...c} dentro={dentro} />
  </>;
}

/** En una reserva: se pregunta si se crea ya su grupo de WhatsApp. El resto espera a que pague. */
export type GrupoReserva = { plantilla: string | null; falta: string | null };
export function GrupoAlReservar({ eid, producto, telefono, yaTiene, onCambio }: { eid: string; producto: string | null; telefono: string | null; yaTiene: boolean; onCambio: (g: GrupoReserva) => void }) {
  const [ps, setPs] = useState<Plantilla[] | null>(null), [si, setSi] = useState<boolean | null>(null);
  useEffect(() => { leerPlantillas(eid).then(setPs, () => setPs([])); }, [eid]);
  const p = useMemo(() => plantillaReserva(ps ?? [], producto), [ps, producto]), puede = !yaTiene && !!p;
  useEffect(() => { onCambio({ plantilla: puede && si ? p!.id : null, falta: puede && si === null ? "Di si se crea ya su grupo de WhatsApp." : null });
    // Solo cuando cambia algo de lo elegido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puede, si, p?.id]);
  if (!ps) return <p className="cl-ancho pr-nota">Mirando su onboarding…</p>;
  if (yaTiene) return <p className="cl-ancho pr-nota">👥 Su grupo de WhatsApp ya está creado.</p>;
  if (!p) return producto ? <p className="cl-ancho cl-aviso">Este producto no tiene ningún onboarding, así que su grupo no se puede crear desde aquí. Se prepara en Productos › Onboarding.</p> : null;
  return <div className="cl-ancho em-pregunta"><span id="em-p">¿Quieres que se cree ya su grupo de WhatsApp?</span>
    <div className="em-sino" role="radiogroup" aria-labelledby="em-p"><button type="button" role="radio" aria-checked={si === true} onClick={() => setSi(true)}><b>Sí, créalo</b><small>Se crea al guardar</small></button><button type="button" role="radio" aria-checked={si === false} onClick={() => setSi(false)}><b>Todavía no</b><small>Se crea cuando pague</small></button></div>
    {si && !telefono && <p className="cl-aviso">No se sabe su teléfono: el grupo se crearía sin el cliente.</p>}
    <p className="pr-nota">El contrato y sus pasos no le llegan hasta que cierres la venta.</p></div>;
}

/** Cómo va lo que se acaba de poner en marcha, en directo. */
export function Empezando({ eid, compra, aviso }: { eid: string; compra: string; aviso?: string | null }) {
  return <>{aviso && <p className="cl-aviso">{aviso}</p>}<EnMarcha eid={eid} compra={compra} enlace /><p className="pr-nota">Puedes cerrar: sigue solo. Lo ves cuando quieras al abrir la llamada.</p></>;
}
/** Prepara el contrato que va dentro (si toca) y empieza el onboarding. */
export async function empezarConContrato(eid: string, de: { compra?: string; cita?: string }, onb: OnbElegido, contrato: ContratoElegido | null, grupo?: ModoGrupo) {
  const [v] = await leerVentas(eid, de); if (!v) throw new Error("No se encuentra la venta, o no tienes permiso para empezar su onboarding.");
  // Al probar otra vez, el contrato puede estar ya hecho.
  const vivo = onb.conContrato && (await contratosDeCompras([v.compra_id]).catch(() => [])).some((c) => ["enviado", "visto", "firmado"].includes(c.estado));
  const x = onb.conContrato && !vivo && contrato && contrato.via !== "no" ? await prepararContrato(eid, { compra: v.compra_id }, contrato) : null;
  const r = await empezar({ empresa: eid, compra: v.compra_id, plantilla: onb.plantilla!, grupo });
  return { r, v, aviso: x && "error" in x ? `Su contrato no se ha podido preparar: ${x.error} Mándalo desde Productos › Contratos y le saldrá en sus pasos.` : null };
}
/** Después de guardar la venta: contrato y onboarding, y dice cómo ha ido. */
export function MandarAlta({ eid, compra, cita, alta, onListo }: { eid: string; compra?: string; cita?: string; alta: Alta; onListo: (aviso?: string) => void }) {
  const { contrato, onb, reserva } = alta, [parte, setParte] = useState<"contrato" | "onb">(contrato && !onb?.conContrato ? "contrato" : "onb");
  const [f, setF] = useState<Pick<Awaited<ReturnType<typeof empezarConContrato>>, "v" | "aviso"> | { error: string } | null>(null), hecho = useRef(false);
  const reservado = async () => { const [v] = await leerVentas(eid, { compra, cita }); if (!v) throw new Error("No se encuentra la reserva, o no tienes permiso para crear su grupo."); await reservar({ empresa: eid, compra: v.compra_id, plantilla: reserva! }); return { v, aviso: null }; };
  const ir = () => { setF(null); (reserva ? reservado() : empezarConContrato(eid, { compra, cita }, onb!, contrato)).then(setF, (e) => setF({ error: (e as Error).message })); };
  // Una sola vez, al llegar.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (parte === "onb" && (onb || reserva) && !hecho.current) { hecho.current = true; ir(); } }, [parte]);
  if (parte === "contrato") return <MandarContrato eid={eid} compra={compra} cita={cita} elegido={contrato!} onListo={(t) => (onb ? setParte("onb") : onListo(t))} />;
  if (!f) return <p className="pr-nota" role="status">{reserva ? "Reserva guardada. Creando su grupo…" : "Venta guardada. Empezando su onboarding…"}</p>;
  if ("error" in f) return <><p><b>{reserva ? "La reserva está guardada, pero su grupo no se ha empezado a crear." : "La venta está guardada, pero el onboarding no ha empezado."}</b></p><p className="cl-error">{f.error}</p><div className="cl-modal-pie"><button type="button" className="btn ghost" onClick={() => onListo()}>Más tarde</button><button type="button" className="btn primary" onClick={ir}>Probar otra vez</button></div></>;
  return <><p className="em-ok">✓ {reserva ? "Reserva guardada" : "Venta guardada"}</p>{reserva ? <EnMarcha eid={eid} compra={f.v.compra_id} reserva /> : <Empezando eid={eid} compra={f.v.compra_id} aviso={f.aviso} />}<div className="cl-modal-pie"><button type="button" className="btn primary" onClick={() => onListo()}>Listo</button></div></>;
}
