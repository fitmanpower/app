"use client";
// Contrato al cerrar una venta: sale el que tenga vinculado el producto (si hay varios, se elige) y se marca cómo mandarlo. Al guardar la venta sale solo, ya relleno.
// Lo usan el cierre de Llamadas de venta y «Añadir programa» en la ficha.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { emailValido, ESTADOS, faltan, nombreVar, valoresDe } from "./contrato";
import { contratoDeCita, enviarContrato, leerAjustes, leerEquipo, leerPlantillas, leerVentas, type ContratoFila, type Plantilla, type Via } from "./datos";
import { contratosDe } from "./elegir";
import { EnviarContrato } from "./Enviar";
import { EnlaceListo } from "./EnlaceListo";
import "./contratos.css";

export type ContratoElegido = { via: Via | "no"; plantilla: string | null; email: string; /** Qué falta por elegir (null = completo). */ falta: string | null };

export function ContratoAlCerrar({ eid, producto, email, cita, yaCerrada, dentro, onCambio }: {
  eid: string; producto: string | null; /** El que ya se sabe de la persona. */ email: string | null; /** Llamada que se cierra: para ver si ya tiene contrato. */ cita?: string;
  /** Solo se está completando o cambiando: no se manda si no se pide. */ yaCerrada?: boolean; /** Se firma dentro de su onboarding: no se manda aparte. */ dentro?: boolean; onCambio: (c: ContratoElegido | null) => void;
}) {
  const [ps, setPs] = useState<Plantilla[] | null>(null);
  const [sinFirma, setSinFirma] = useState(false);
  const [ya, setYa] = useState<ContratoFila | null>(null);
  const [viaE, setVia] = useState<Via | "no">(yaCerrada ? "no" : emailValido(email?.trim()) ? "email" : "enlace");
  const via = dentro ? "enlace" : viaE;
  const [correo, setCorreo] = useState(email ?? "");
  const [pl, setPl] = useState<string | null>(null);
  const [cambia, setCambia] = useState(!!yaCerrada);
  useEffect(() => {
    // Si no se puede leer, el cierre sigue como siempre y el contrato se envía después desde Contratos.
    Promise.all([leerPlantillas(eid), leerAjustes(eid), cita && yaCerrada ? contratoDeCita(cita) : null]).then(([p, a, c]) => { setPs(p.filter((x) => x.texto.trim())); setSinFirma(!a.firma); setYa(c); }, () => setPs([]));
  }, [eid, cita, yaCerrada]);
  const ops = useMemo(() => contratosDe(ps ?? [], producto), [ps, producto]);
  const elegida = ops.length === 1 ? ops[0].id : ops.find((o) => o.id === pl)?.id ?? null;
  const hay = !!ops.length && !ya;
  const falta = via === "no" ? null : !elegida ? "Marca qué contrato se le manda." : via === "email" && !emailValido(correo.trim()) ? "Pon el email del cliente para mandarle el contrato, o elige «Con un enlace»." : null;
  useEffect(() => {
    onCambio(!hay ? null : { via, plantilla: elegida, email: correo.trim(), falta });
    // Solo cuando cambia algo de lo elegido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hay, via, elegida, correo, falta]);

  if (ya) return <p className="cl-ancho pr-nota">Contrato: <Link href={`/productos/contratos/${ya.id}`}>{ESTADOS[ya.estado].t.toLowerCase()}</Link>. {ya.estado === "firmado" ? "Lo firmado no cambia aunque cambies la venta." : "Si cambias la venta, ábrelo y pulsa «Corregir»."}</p>;
  // El producto no tiene ninguno: no se manda nada, y se dice.
  if (!hay && dentro) return ps && producto ? <p className="cl-ancho cl-aviso">Su onboarding pide firmar el contrato, pero este producto no tiene ninguno vinculado. Se vincula en Productos, dentro del producto.</p> : null;
  if (!hay) return ps?.length && producto ? <p className="cl-ancho pr-nota">📄 Este producto no tiene contrato vinculado: no se manda ninguno. Se vincula en Productos, dentro del producto.</p> : null;
  const VIAS: { k: Via | "no"; t: string }[] = [{ k: "email", t: "Por email" }, { k: "enlace", t: "Con un enlace" }, { k: "no", t: "Ahora no" }];
  return (
    <div className="cl-ancho ct-alcerrar">
      <p className="ct-linea">📄 <span>{dentro ? <>{ops.length === 1 ? <b>{ops[0].nombre}</b> : "El contrato"} lo firma dentro de su onboarding.</> : via === "no" ? "Contrato: ahora no se manda." : via === "email" ? <>Al guardar se envía {ops.length === 1 ? <b>{ops[0].nombre}</b> : "el contrato"} a <b>{correo.trim() || "su email"}</b>.</> : <>Al guardar te sale el enlace de {ops.length === 1 ? <b>{ops[0].nombre}</b> : "el contrato"} para mandárselo.</>}</span>
        {!cambia && !dentro && <button type="button" className="fc-link" onClick={() => setCambia(true)}>Cambiar</button>}</p>
      {cambia && !dentro && <div className="cl-pagos" role="radiogroup" aria-label="Cómo se le manda el contrato">{VIAS.map((x) => <button key={x.k} type="button" role="radio" aria-checked={via === x.k} onClick={() => setVia(x.k)}>{x.t}</button>)}</div>}
      {via !== "no" && <>
        {cambia && via === "email" && <input className="cl-input" type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="Email del cliente" aria-label="Email del cliente" />}
        {ops.length > 1 && <div><span className="cl-lbl">¿Qué contrato? *</span><div className="cl-pagos" role="radiogroup" aria-label="Qué contrato">{ops.map((o) => <button key={o.id} type="button" role="radio" aria-checked={elegida === o.id} onClick={() => setPl(o.id)}>{o.nombre}</button>)}</div></div>}
        {sinFirma && <p className="cl-aviso">Aún no está puesta la firma de la empresa: saldrá sin ella. Se pone en Productos › Contratos › Avisos y firma.</p>}
      </>}
    </div>
  );
}

type VentaC = Awaited<ReturnType<typeof leerVentas>>[number];
/** Crea el contrato de una venta ya relleno. Si algo no cuadra devuelve el motivo y la venta, para poder terminarlo a mano. */
export async function prepararContrato(eid: string, de: { compra?: string; cita?: string }, elegido: ContratoElegido): Promise<{ venta: VentaC; r: Awaited<ReturnType<typeof enviarContrato>> } | { error: string; venta: VentaC | null }> {
  let venta: VentaC | null = null;
  try {
    const [vs, ps, equipo] = await Promise.all([leerVentas(eid, de.compra ? { compra: de.compra } : { cita: de.cita }), leerPlantillas(eid), leerEquipo(eid)]);
    venta = vs[0] ?? null;
    if (!venta) throw new Error("No se encuentra la venta, o no tienes permiso para mandar su contrato.");
    const v = { ...venta, email: elegido.email || venta.email }; venta = v;
    const pl = ps.find((p) => p.id === elegido.plantilla);
    if (!pl) throw new Error("Esa plantilla ya no existe.");
    if (!v.nombre?.trim()) throw new Error("La persona no tiene nombre en su ficha.");
    const quien = (nombre: string | null, email: string | null) => ({ nombre: nombre ?? "", email: email || equipo.find((x) => x.nombre.trim().toLowerCase() === nombre?.trim().toLowerCase())?.email || "" });
    const valores = valoresDe(v), sin = faltan(pl.texto, valores);
    if (sin.length) throw new Error(`Falta por rellenar: ${sin.map(nombreVar).join(", ")}.`);
    const r = await enviarContrato({ empresa: eid, plantilla: pl.id, compra: v.compra_id, persona: v.persona_id, programa: v.programa, valores, via: elegido.via === "enlace" ? "enlace" : "email",
      cliente: { nombre: v.nombre, email: emailValido(v.email?.trim()) ? v.email!.trim() : "", telefono: v.telefono ?? "" }, closer: quien(v.closer, v.closer_email), coach: quien(v.coach, v.coach_email) });
    return { venta: v, r };
  } catch (e) { return { error: (e as Error).message, venta }; }
}

/** Después de guardar la venta: manda el contrato y dice cómo ha ido. Si algo no cuadra, abre el envío a mano ya relleno. */
export function MandarContrato({ eid, compra, cita, elegido, onListo }: { eid: string; compra?: string; cita?: string; elegido: ContratoElegido; onListo: (aviso?: string) => void }) {
  type Fase = { t: "yendo" } | { t: "enlace"; enlace: string; nombre: string; programa: string; telefono: string | null } | { t: "mal"; error: string; venta: VentaC | null };
  const [f, setF] = useState<Fase>({ t: "yendo" });
  const [mano, setMano] = useState(false);
  const mandar = async () => {
    const x = await prepararContrato(eid, { compra, cita }, elegido);
    if ("error" in x) return setF({ t: "mal", ...x });
    const { venta: v, r } = x, enlace = { t: "enlace" as const, enlace: r.enlace, nombre: v.nombre ?? "", programa: v.programa, telefono: v.telefono };
    if (elegido.via === "enlace") return setF(enlace);
    if (r.emails.find((y) => y.para === v.email!.trim().toLowerCase())?.ok) return onListo(`Venta guardada y contrato enviado a ${v.email!.trim()}`);
    // El contrato está hecho, pero el email no ha salido: queda el enlace.
    setF(enlace);
  };
  const hecho = useRef(false);
  useEffect(() => {
    // Una sola vez, al abrirse.
    if (hecho.current) return;
    hecho.current = true; void mandar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (f.t === "yendo") return <p className="pr-nota" role="status">Venta guardada. {elegido.via === "enlace" ? "Preparando" : "Enviando"} el contrato…</p>;
  if (f.t === "enlace") return <>{elegido.via === "email" && <p className="cl-error">El email no ha salido. Mándale el enlace tú:</p>}<EnlaceListo {...f} /><div className="cl-modal-pie"><button type="button" className="btn primary" onClick={() => onListo()}>Listo</button></div></>;
  if (mano && f.venta) return <EnviarContrato eid={eid} venta={f.venta} plantilla={elegido.plantilla ?? undefined} onCerrar={() => setMano(false)} onHecho={() => onListo()} />;
  return <><p><b>La venta está guardada, pero el contrato no ha salido.</b></p><p className="cl-error">{f.error}</p>
    <div className="cl-modal-pie"><button type="button" className="btn ghost" onClick={() => onListo()}>Más tarde</button>{f.venta && <button type="button" className="btn primary" onClick={() => setMano(true)}>Revisarlo y enviar</button>}</div></>;
}
