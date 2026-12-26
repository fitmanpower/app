"use client";
// Contratos de una persona, dentro de su ficha: cliente (CRM y planificador) o alguien del equipo.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMarketing } from "@/marketing/Contexto";
import { ESTADOS, pendiente } from "./contrato";
import { abrirPdf, contratosDeEquipo, contratosDePersona, type ContratoFila } from "./datos";
import { EnviarContrato, type Destino } from "./Enviar";
import "../productos.css";
import "./contratos.css";

const dia = (s: string) => new Date(s).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
const cuando = (c: ContratoFila) => c.estado === "firmado" ? `Firmado el ${dia(c.firmado_at!)}` : pendiente(c.estado) ? `Enviado el ${dia(c.enviado_at)}, caduca el ${dia(c.caduca_at)}` : `Enviado el ${dia(c.enviado_at)}`;

/** persona = ficha del CRM; cliente = ficha del planificador; equipo = alguien del equipo. planificador = con los botones de ese módulo. titulo = sale solo si hay contratos, con ese título. */
export function ContratosPersona({ eid, persona, cliente, equipo, nombre, email, telefono, planificador, titulo }: { eid: string; persona?: string; cliente?: string; equipo?: string; nombre: string; email?: string | null; telefono?: string | null; planificador?: boolean; titulo?: string }) {
  const { sesion, admin, aviso } = useMarketing();
  const [cs, setCs] = useState<ContratoFila[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manda, setManda] = useState(false);
  const leer = useCallback(() => (equipo ? contratosDeEquipo(equipo) : contratosDePersona(eid, { persona, cliente, email })).then((x) => { setCs(x); setError(null); }, (e) => setError((e as Error).message)), [eid, persona, cliente, equipo, email]);
  useEffect(() => { void leer(); window.addEventListener("fmp-compras", leer); return () => window.removeEventListener("fmp-compras", leer); }, [leer]);
  const puede = equipo ? admin : ["productos", "contratos", "crm_clientes"].some((a) => sesion.apartados.includes(a));
  const para: Destino = { nombre, email: email ?? "", telefono: telefono ?? "", persona, equipo };
  const bot = planificador ? "s" : "btn mini", enl = planificador ? "s hbtn" : "btn mini ghost";
  if (titulo && !cs?.length) return null;
  const todo = (<>
    {error ? <p className="pr-nota">No se pudieron cargar: {error}</p> : !cs ? <p className="pr-nota">Cargando…</p> : !cs.length ? <p className="pr-nota">Todavía no tiene ningún contrato.</p>
      : <ul className="ct-suyos">{cs.map((c) => <li key={c.id}>
        <div><b>{c.programa || c.titulo}</b> <span className={"pr-chip " + ESTADOS[c.estado].color}>{ESTADOS[c.estado].t}</span><small>{cuando(c)} · {c.numero}</small></div>
        <div className="pr-acc">{c.pdf_ruta && <button type="button" className={bot} onClick={() => void abrirPdf(c.pdf_ruta!).catch((e) => aviso((e as Error).message))}>Ver PDF</button>}
          {puede && <Link className={enl} href={`/productos/contratos/${c.id}`}>Abrir</Link>}</div></li>)}</ul>}
    {puede && !error && !titulo && <button type="button" className={bot} onClick={() => setManda(true)}>＋ Enviar contrato</button>}
    {manda && createPortal(<EnviarContrato eid={eid} para={para} onCerrar={() => setManda(false)} onHecho={() => { setManda(false); void leer(); }} />, document.body)}
  </>);
  return titulo ? <section className="gd-card"><h3>{titulo}</h3>{todo}</section> : todo;
}
