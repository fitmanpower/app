"use client";
// Emails masivos (Amazon SES): campañas, contactos y entregabilidad.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { crearCampana, fecha, leerAjustes, leerCampanas, leerResumen, nf, pct, reanudarEnvios, type Ajustes, type Campana, type EstadoCampana, type Resumen } from "./datos";
import { PLANTILLAS } from "./plantillas";
import { Contactos } from "./Contactos";
import { Entregabilidad } from "./Entregabilidad";

const PESTANAS = [{ k: "campanas", t: "Campañas" }, { k: "contactos", t: "Contactos" }, { k: "entregabilidad", t: "Entregabilidad" }];
export const ESTADOS: Record<EstadoCampana, { t: string; c: string }> = {
  borrador: { t: "Borrador", c: "" }, programada: { t: "Programada", c: "warn" }, enviando: { t: "Enviando", c: "warn" },
  pausada: { t: "Pausada", c: "bad" }, enviada: { t: "Enviada", c: "good" }, cancelada: { t: "Cancelada", c: "" },
};

export function VistaEmails() {
  const { sesion, admin, aviso } = useMarketing();
  const eid = sesion.empresaId, router = useRouter(), v = useSearchParams().get("v") ?? "campanas";
  const [aj, setAj] = useState<Ajustes | null>(null);
  const [res, setRes] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const leer = useCallback(() => Promise.all([leerAjustes(eid), leerResumen(eid)]).then(([a, r]) => { setAj(a); setRes(r); }, (e) => setError((e as Error).message)), [eid]);
  useEffect(() => { void leer(); const t = setInterval(leer, 60000); return () => clearInterval(t); }, [leer]);

  if (error) return <main className="em"><h1>Emails</h1><p className="em-mut">No se pudo cargar: {error}</p></main>;
  if (!res) return <div className="center">Cargando…</div>;
  return (
    <main className="em">
      <div className="em-cab"><h1>Emails</h1>
        {aj?.listo && <span className="em-mut">Hoy puedes enviar <b>{nf(res.hueco)}</b> de {nf(res.cupo)}{res.pendientes ? ` · ${nf(res.pendientes)} en cola` : ""}</span>}
      </div>
      <nav className="tabs em-tabs" aria-label="Partes de Emails">
        {PESTANAS.map((p) => <Link key={p.k} href={`/emails?v=${p.k}`} aria-current={v === p.k ? "page" : undefined}>{p.t}</Link>)}
      </nav>
      {aj?.pausado_motivo && <div className="em-alerta mal" role="alert"><b>Los envíos están parados.</b> {aj.pausado_motivo}
        {admin && <button type="button" className="btn mini" onClick={async () => { if (!window.confirm("¿Reanudar los envíos? Hazlo solo si ya has arreglado el motivo.")) return; try { await reanudarEnvios(eid); await leer(); aviso("Envíos reanudados"); } catch (e) { aviso((e as Error).message); } }}>Reanudar</button>}</div>}
      {!aj?.listo && v !== "entregabilidad" && <div className="em-alerta">Aún no se puede enviar: falta conectar Amazon SES. Mientras tanto puedes preparar campañas e importar contactos. <button type="button" className="btn mini" onClick={() => router.push("/emails?v=entregabilidad")}>Ver qué falta</button></div>}
      {v === "contactos" ? <Contactos alCambiar={leer} /> : v === "entregabilidad" ? <Entregabilidad alCambiar={leer} /> : <Campanas />}
    </main>
  );
}

function Campanas() {
  const { sesion, editor, aviso } = useMarketing();
  const router = useRouter();
  const [lista, setLista] = useState<Campana[] | null>(null);
  const [nueva, setNueva] = useState(false);
  const [nombre, setNombre] = useState("");
  const [creando, setCreando] = useState(false);
  useEffect(() => {
    const leer = () => leerCampanas(sesion.empresaId).then(setLista, (e) => { setLista((l) => l ?? []); aviso("No se pudieron leer las campañas: " + (e as Error).message); });
    void leer(); const t = setInterval(leer, 30000); return () => clearInterval(t);
  }, [sesion.empresaId, aviso]);
  const crear = async (k: string) => {
    const p = PLANTILLAS.find((x) => x.k === k)!;
    setCreando(true);
    try { router.push(`/emails/${await crearCampana(sesion.empresaId, { nombre: nombre.trim() || "Campaña sin nombre", asunto: p.asunto, previo: p.previo, bloques: p.bloques() })}`); }
    catch (e) { aviso("No se pudo crear: " + (e as Error).message); setCreando(false); }
  };
  if (!lista) return <p className="em-mut">Cargando…</p>;
  return (
    <section>
      {editor && !nueva && <button type="button" className="btn primary" onClick={() => setNueva(true)}>+ Nueva campaña</button>}
      {nueva && <div className="em-caja">
        <label>Nombre (solo lo ves tú)<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Webinar enero · invitación" autoFocus /></label>
        <div className="em-plantillas">{PLANTILLAS.map((p) => <button key={p.k} type="button" disabled={creando} onClick={() => crear(p.k)}><b>{p.t}</b><span>{p.d}</span></button>)}</div>
        <button type="button" className="btn ghost" onClick={() => setNueva(false)}>Cancelar</button>
      </div>}
      {!lista.length ? !nueva && <p className="em-vacio">Aún no hay campañas. Crea la primera y mándate una prueba.</p> : (
        <div className="em-scroll"><table className="em-tabla">
          <thead><tr><th>Campaña</th><th>Estado</th><th>Enviados</th><th>Abren</th><th>Clic</th><th>WhatsApp</th><th>Rebotan</th><th>Bajas</th></tr></thead>
          <tbody>{lista.map((c) => <tr key={c.id}>
            <td><Link href={`/emails/${c.id}`}><b>{c.nombre}</b></Link><small>{c.asunto || "Sin asunto"}</small></td>
            <td><span className={"pill " + ESTADOS[c.estado].c}>{ESTADOS[c.estado].t}</span>{c.programada_at && <small>{fecha(c.programada_at)}</small>}</td>
            <td>{c.total ? <>{nf(c.enviados)}<small>de {nf(c.total)}</small></> : "–"}</td>
            <td>{pct(c.abiertos, c.entregados)}</td><td>{pct(c.clics, c.entregados)}</td><td>{c.whatsapps ? nf(c.whatsapps) : "–"}</td><td>{pct(c.rebotes, c.enviados)}</td><td>{pct(c.bajas, c.entregados)}</td>
          </tr>)}</tbody>
        </table></div>)}
    </section>
  );
}
