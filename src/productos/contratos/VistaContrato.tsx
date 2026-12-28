"use client";
// Un contrato: el documento, a quién se ha avisado y qué se puede hacer con él.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { ESTADOS, MOMENTOS, nombreVar, PAPELES, pendiente } from "./contrato";
import { abrirPdf, anularContrato, enlaceFirma, leerContrato, reenviarContrato, resumenEmails, type Contrato, type Evento } from "./datos";
import { Documento } from "./Documento";
import { EnviarContrato } from "./Enviar";

const hora = (s: string) => new Date(s).toLocaleString("es-ES", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const TIPOS: Record<string, string> = { enviado: "Enviado para firmar", visto: "Abierto", recordatorio: "Recordatorio", firmado: "Firmado", caducado: "Caducado sin firmar", anulado: "Anulado", importado: "Traído de GoHighLevel" };
const deQuien = (p?: string) => PAPELES.find((x) => x.k === p)?.t.toLowerCase() ?? "";

export function VistaContrato({ id }: { id: string }) {
  const { sesion, aviso } = useMarketing(), router = useRouter();
  const [d, setD] = useState<{ c: Contrato; eventos: Evento[] } | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [yendo, setYendo] = useState(false);
  const [corrige, setCorrige] = useState(false);
  const leer = useCallback(() => leerContrato(id).then((x) => { setD(x); setError(null); }, (e) => setError((e as Error).message)), [id]);
  useEffect(() => { void leer(); const i = setInterval(() => { if (!document.hidden) void leer(); }, 30_000); return () => clearInterval(i); }, [leer]);
  // Los emails que salieron a la vez van juntos en una línea.
  const pasos = useMemo(() => (d?.eventos ?? []).reduce<{ e: Evento; emails: Evento[] }[]>((r, e) => { if (e.tipo !== "email") r.push({ e, emails: [] }); else { const u = r[r.length - 1]; if (u) u.emails.push(e); else r.push({ e, emails: [e] }); } return r; }, []), [d]);
  const volver = <Link href="/productos/contratos" className="pr-volver">‹ Contratos</Link>;
  if (error && !d) return <>{volver}<div className="empty">No se pudo cargar: {error}</div></>;
  if (d === undefined) return <>{volver}<div className="empty">Cargando…</div></>;
  if (!d) return <>{volver}<div className="empty">Ese contrato no existe o no tienes permiso para verlo.</div></>;
  const { c } = d, vivo = pendiente(c.estado);
  const hacer = async (fn: () => Promise<string>) => { setYendo(true); try { aviso(await fn()); await leer(); } catch (e) { aviso((e as Error).message); } setYendo(false); };
  const reenviar = () => void hacer(async () => resumenEmails(await reenviarContrato(c.id), c.cliente_email ? `Enviado otra vez a ${c.cliente_email}` : "El enlace vuelve a valer: cópialo y mándaselo"));
  return (
    <>
      {volver}
      <div className="pr-cab"><div><h1>{c.cliente_nombre}</h1><p className="pr-nota">{c.programa} · contrato {c.numero} · <span className={"pr-chip " + ESTADOS[c.estado].color}>{ESTADOS[c.estado].t}</span></p></div>
        <div className="pr-acc">
          {c.pdf_ruta && <button type="button" className="btn primary" onClick={() => void abrirPdf(c.pdf_ruta!).catch((e) => aviso((e as Error).message))}>Ver PDF firmado</button>}
          {c.estado === "firmado" && !c.pdf_ruta && <span className="pr-nota">Preparando el PDF…</span>}
          {vivo && <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(enlaceFirma(c.token)).then(() => aviso("Enlace copiado: es solo para quien firma"), () => aviso("No se pudo copiar"))}>Copiar enlace para firmar</button>}
          {c.estado !== "anulado" && (c.cliente_email || c.estado === "caducado") && <button type="button" className={"btn" + (vivo ? " primary" : "")} disabled={yendo} onClick={reenviar}>{c.estado === "firmado" ? "Mandarle su copia otra vez" : vivo ? "Recordar ahora" : "Volver a enviar"}</button>}
          {(vivo || c.estado === "caducado") && <><button type="button" className="btn" onClick={() => setCorrige(true)}>Corregir</button>
            <button type="button" className="btn ghost danger" disabled={yendo} onClick={() => window.confirm("¿Anular este contrato? Ya no se podrá firmar.") && void hacer(async () => { await anularContrato(c.id); return "Contrato anulado"; })}>Anular</button></>}
        </div></div>
      <div className="ct-detalle">
        <div className="ct-previa">{c.ghl_id && <section className="pr-caja"><h2>Firmado en GoHighLevel</h2><p className="pr-nota">El texto completo está en el PDF firmado. Estos son los datos que rellenó.</p><dl className="ct-datos">
          {(["nombre", "dni", "domicilio", "comentarios"] as const).filter((k) => c.valores[k]).map((k) => <Fragment key={k}><dt>{nombreVar(k)}</dt><dd>{c.valores[k]}</dd></Fragment>)}</dl></section>}<Documento texto={c.texto} valores={{ ...c.valores, numero: c.numero }} empresa={c.ghl_id ? undefined : c.empresa_firma} cliente={{ nombre: c.cliente_nombre, firma: c.firma?.imagen, cuando: c.firmado_at ? `Firmado el ${hora(c.firmado_at)}` : "Sin firmar" }} para={c.para} /></div>
        <aside>
          <section className="pr-caja"><h2>Personas</h2><dl className="ct-datos">
            <dt>{c.para === "equipo" ? "Equipo" : "Cliente"}</dt><dd>{c.cliente_nombre}<small>{c.cliente_email || "sin email: lo pone al firmar"}</small></dd>
            {c.para !== "equipo" && <><dt>Closer</dt><dd>{c.closer_nombre ?? "—"}<small>{c.closer_email ?? (c.closer_nombre ? "sin email: no se le avisa" : "")}</small></dd>
            <dt>Coach</dt><dd>{c.coach_nombre ?? "—"}<small>{c.coach_email ?? (c.coach_nombre ? "sin email: no se le avisa" : "")}</small></dd></>}</dl>
            {c.persona_id && <Link href={`/crm/persona/${c.persona_id}`} className="fc-link">Ver su ficha</Link>}{c.equipo_id && <Link href={`/ventas/equipo?p=${c.equipo_id}`} className="fc-link">Ver su ficha</Link>}</section>
          <section className="pr-caja"><h2>Qué ha pasado</h2><ol className="ct-pasos">{pasos.map(({ e, emails }) => <li key={e.id} className={e.tipo}>
            <b>{e.tipo === "enviado" && e.datos.otra_vez ? "Enviado otra vez" : e.tipo === "enviado" && e.datos.via === "enlace" ? "Enviado con un enlace" : TIPOS[e.tipo] ?? "Emails"}</b><small>{hora(e.at)}{e.datos.motivo ? ` · ${e.datos.motivo}` : ""}</small>
            {emails.map((x) => <small key={x.id} className={x.datos.ok ? "" : "ct-mal"} title={MOMENTOS.find((m) => m.k === x.datos.momento)?.t}>{x.datos.ok ? "✉ " : "✕ No ha salido: "}{deQuien(x.datos.papel)}, {x.datos.para}</small>)}</li>)}
            {vivo && <li className="futuro"><b>Caduca</b><small>{hora(c.caduca_at)}</small></li>}</ol></section>
        </aside>
      </div>
      {corrige && <EnviarContrato eid={sesion.empresaId} corrige={c} onCerrar={() => setCorrige(false)} onHecho={(x) => { setCorrige(false); router.push(`/productos/contratos/${x}`); }} />}
    </>
  );
}
