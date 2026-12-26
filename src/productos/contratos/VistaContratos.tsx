"use client";
// Contratos: de un vistazo, quién ha firmado, quién falta y a qué ventas no se les ha enviado.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { puedeEditar } from "@/marketing/datos/sesion";
import { useMarketing } from "@/marketing/Contexto";
import { euros } from "../logica";
import { ESTADOS, pendiente } from "./contrato";
import { abrirPdf, leerContratos, leerVentas, reenviarContrato, resumenEmails, type ContratoFila, type VentaContrato } from "./datos";
import { EnviarContrato } from "./Enviar";

const dia = (s: string) => new Date(s.length === 10 ? s + "T12:00" : s).toLocaleDateString("es-ES", { day: "numeric", month: "short", ...(new Date(s).getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
const hace = (s: string) => { const d = Math.floor((Date.now() - Date.parse(s)) / 86400_000); return d < 1 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`; };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
type Filtro = "todos" | "pendientes" | "firmados" | "sin" | "otros";
const DE: Record<Exclude<Filtro, "sin">, (c: ContratoFila) => boolean> = { todos: () => true, pendientes: (c) => pendiente(c.estado), firmados: (c) => c.estado === "firmado", otros: (c) => c.estado === "caducado" || c.estado === "anulado" };

/** Las páginas de plantillas y avisos solo las ve quien puede cambiarlas. */
export const useEditaContratos = () => { const { sesion } = useMarketing(); return puedeEditar(sesion) && sesion.apartados.includes("productos"); };

export function VistaContratos() {
  const { sesion, aviso } = useMarketing(), eid = sesion.empresaId, edita = useEditaContratos(), router = useRouter();
  const [d, setD] = useState<{ cs: ContratoFila[]; vs: VentaContrato[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState<Filtro>("todos");
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState<{ venta?: VentaContrato } | null>(null);
  const [yendo, setYendo] = useState<string | null>(null);
  const leer = useCallback(() => Promise.all([leerContratos(eid), leerVentas(eid)]).then(([cs, vs]) => { setD({ cs, vs }); setError(null); }, (e) => setError((e as Error).message)), [eid]);
  useEffect(() => { void leer(); const i = setInterval(() => { if (!document.hidden) void leer(); }, 60_000); return () => clearInterval(i); }, [leer]);
  const busca = useMemo(() => { const p = norm(q.trim()); return (...xs: (string | null)[]) => !p || xs.some((x) => x && norm(x).includes(p)); }, [q]);

  if (error && !d) return <div className="empty">No se pudieron cargar los contratos: {error}</div>;
  if (!d) return <div className="empty">Cargando contratos…</div>;
  const n = (k: Exclude<Filtro, "sin">) => d.cs.filter(DE[k]).length;
  const filtros: { k: Filtro; t: string; n: number; rojo?: boolean }[] = [{ k: "todos", t: "Todos", n: d.cs.length }, { k: "pendientes", t: "Pendientes de firmar", n: n("pendientes") }, { k: "firmados", t: "Firmados", n: n("firmados") },
    { k: "sin", t: "Ventas sin contrato", n: d.vs.length, rojo: true }, { k: "otros", t: "Caducados y anulados", n: n("otros") }];
  const cs = f === "sin" ? [] : d.cs.filter((c) => DE[f](c) && busca(c.cliente_nombre, c.cliente_email, c.programa, c.numero, c.closer_nombre, c.coach_nombre));
  const vs = f === "sin" ? d.vs.filter((v) => busca(v.nombre, v.email, v.programa, v.closer, v.coach)) : [];
  const hacer = async (id: string, fn: () => Promise<string | void>) => { setYendo(id); try { const t = await fn(); if (t) aviso(t); await leer(); } catch (e) { aviso((e as Error).message); } setYendo(null); };
  return (
    <>
      <div className="pr-cab"><h1>Contratos</h1><div className="pr-acc">
        {edita && <><Link className="btn" href="/productos/contratos/plantillas">Plantillas</Link><Link className="btn" href="/productos/contratos/ajustes">Avisos y firma</Link></>}
        <button type="button" className="btn primary" onClick={() => setAbierto({})}>＋ Enviar contrato</button></div></div>
      <div className="ct-filtros"><div role="group" aria-label="Filtrar">{filtros.map((x) => <button key={x.k} type="button" aria-pressed={f === x.k} onClick={() => setF(x.k)}>{x.t} <b className={x.rojo && x.n ? "rojo" : ""}>{x.n}</b></button>)}</div>
        <input className="cl-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, email o programa" aria-label="Buscar" /></div>
      {f === "sin" ? (vs.length ? <table className="ct-tabla"><thead><tr><th>Cliente</th><th>Programa</th><th>Vendido</th><th>Closer</th><th>Coach</th><th /></tr></thead><tbody>
        {vs.map((v) => <tr key={v.compra_id}><td data-t="Cliente"><b>{v.nombre || "Sin nombre"}</b><small>{v.email ?? "sin email"}</small></td><td data-t="Programa">{v.programa}<small>{euros(v.contratado)}</small></td><td data-t="Vendido">{dia(v.fecha)}</td><td data-t="Closer">{v.closer ?? "—"}</td><td data-t="Coach">{v.coach ?? "—"}</td>
          <td className="ct-acc"><button type="button" className="btn mini primary" onClick={() => setAbierto({ venta: v })}>Enviar contrato</button></td></tr>)}
      </tbody></table> : <div className="empty">{q ? "Nada con esa búsqueda." : "Todas las ventas tienen su contrato enviado o firmado."}</div>)
        : cs.length ? <table className="ct-tabla"><thead><tr><th>Cliente</th><th>Programa</th><th>Estado</th><th>Enviado</th><th>Closer</th><th>Coach</th><th /></tr></thead><tbody>
          {cs.map((c) => <tr key={c.id} onClick={(e) => { if (!(e.target as Element).closest("a,button")) router.push(`/productos/contratos/${c.id}`); }}>
            <td data-t="Cliente"><Link href={`/productos/contratos/${c.id}`}><b>{c.cliente_nombre}</b></Link>{c.para === "equipo" && <> <span className="pr-chip">Equipo</span></>}<small>{c.cliente_email || "sin email"}</small></td><td data-t="Programa">{c.programa}<small>{c.numero}</small></td>
            <td data-t="Estado"><span className={"pr-chip " + ESTADOS[c.estado].color}>{ESTADOS[c.estado].t}</span><small>{c.estado === "firmado" ? `el ${dia(c.firmado_at!)}` : pendiente(c.estado) ? `caduca el ${dia(c.caduca_at)}` : ""}</small></td>
            <td data-t="Enviado">{dia(c.enviado_at)}<small>{pendiente(c.estado) ? hace(c.enviado_at) : ""}</small></td><td data-t="Closer">{c.closer_nombre ?? "—"}</td><td data-t="Coach">{c.coach_nombre ?? "—"}</td>
            <td className="ct-acc">{c.pdf_ruta ? <button type="button" className="btn mini" onClick={() => void abrirPdf(c.pdf_ruta!).catch((e) => aviso((e as Error).message))}>PDF</button>
              : (pendiente(c.estado) || c.estado === "caducado") && c.cliente_email ? <button type="button" className="btn mini" disabled={yendo === c.id} onClick={() => void hacer(c.id, async () => resumenEmails(await reenviarContrato(c.id), `Enviado otra vez a ${c.cliente_nombre}`))}>{yendo === c.id ? "Enviando…" : c.estado === "caducado" ? "Volver a enviar" : "Recordar ahora"}</button> : null}</td></tr>)}
        </tbody></table> : <div className="empty">{q ? "Nada con esa búsqueda." : f === "todos" ? "Aún no se ha enviado ningún contrato." : f === "pendientes" ? "No hay nadie pendiente de firmar." : "No hay ninguno."}</div>}
      {abierto && <EnviarContrato eid={eid} venta={abierto.venta} ventas={abierto.venta ? undefined : d.vs} onCerrar={() => setAbierto(null)} onHecho={(id) => { setAbierto(null); router.push(`/productos/contratos/${id}`); }} />}
    </>
  );
}
