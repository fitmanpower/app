"use client";
// Cómo se ve un email: en el buzón, abierto y en miniatura (plantillas). Usa el mismo HTML que se envía.
import { useMemo, useState } from "react";
import type { Ajustes, Campana } from "../datos";
import { conEvento, renderizar, variables, type Contenido, type Estilo, type Evento, type Marca } from "../email";
import { bloquesDe, deMuestra, PLANTILLAS, type Plantilla } from "../plantillas";

export const marcaDe = (aj: Ajustes | null): Marca => ({ remitente: aj?.remitente || "Tu nombre", direccion: aj?.direccion || "Tu dirección postal" });
type P = { c: Pick<Campana, "nombre" | "asunto" | "previo" | "bloques">; aj: Ajustes | null; evento?: Evento | null };

export function Vista({ c, aj, evento = null, movil }: P & { movil: boolean }) {
  const html = useMemo(() => renderizar(conEvento(c, evento), { nombre: "Ana", email: "ana@ejemplo.com", evento }, marcaDe(aj), { baja: "#" }).html, [c, aj, evento]);
  return <div className={"ee-ver " + (movil ? "movil" : "grande")}><iframe title="Vista previa del email" sandbox="" srcDoc={html} /></div>;
}
export function Buzon({ c, aj, evento = null }: P) {
  const d = { nombre: "Ana", evento }, de = marcaDe(aj).remitente;
  return <div className="ee-buzon"><i>{de.charAt(0).toUpperCase()}</i><div><b>{de}</b><span>{variables(c.asunto, d) || "Sin asunto"}</span><small>{variables(c.previo, d) || "Aquí se verán las primeras palabras del email"}</small></div><small>9:00</small></div>;
}
/** Vista previa con botón para cambiar entre móvil y ordenador. */
export function VistaDoble(p: P) {
  const [movil, setMovil] = useState(true);
  return <div className="ee-doble"><div className="em-fila"><b>Vista previa</b><span className="sp" /><button type="button" className="btn mini" onClick={() => setMovil(!movil)}>{movil ? "Ver en ordenador" : "Ver en móvil"}</button></div><Buzon {...p} /><Vista {...p} movil={movil} /></div>;
}

/** Plantillas en miniatura. «estilo» = el diseño que ya se usa, para verlas con él. */
export function Galeria({ aj, estilo, elegir, ocupado }: { aj: Ajustes | null; estilo: Estilo | null; elegir: (k: string) => void; ocupado?: boolean }) {
  return <div className="ee-galeria">{PLANTILLAS.map((p) => <button key={p.k} type="button" disabled={ocupado} onClick={() => elegir(p.k)}><Mini p={p} aj={aj} estilo={estilo} /><b>{p.t}</b><span>{p.d}</span></button>)}</div>;
}
function Mini({ p, aj, estilo }: { p: Plantilla; aj: Ajustes | null; estilo: Estilo | null }) {
  const html = useMemo(() => { const c: Contenido = { nombre: "", asunto: "", previo: "", bloques: bloquesDe(p, estilo).map(deMuestra) }; return renderizar(c, { nombre: "Ana", email: "ana@ejemplo.com" }, marcaDe(aj), { baja: "#" }).html; }, [p, aj, estilo]);
  return <span className="ee-min" aria-hidden="true"><iframe title="" tabIndex={-1} sandbox="" loading="lazy" srcDoc={html} /></span>;
}
