"use client";
// Una newsletter o un email de una secuencia: el editor mientras es borrador; después, resultados y quién hizo qué.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import {
  accionCampana, clicsDe, crearCampana, fecha, FILTROS, leerAjustes, leerCampana, leerListas, leerPersonas, leerResumen, nf, pct, POR_PAGINA,
  type Ajustes, type Campana as TCampana, type Lista, type Persona, type Resumen,
} from "./datos";
import { leerSecuencia, leerSegmentos, type Secuencia, type Segmento } from "./datosSecuencias";
import { EditorEmail } from "./editor/EditorEmail";
import { VistaDoble } from "./editor/Vista";
import { lanzActual } from "@/marketing/embudos/lanzamientos";
import { ESTADOS } from "./VistaEmails";

export function Campana({ id }: { id: string }) {
  const { sesion, editor } = useMarketing();
  const eid = sesion.empresaId;
  const [c, setC] = useState<TCampana | null | "no">(null);
  const [aj, setAj] = useState<Ajustes | null>(null);
  const [listas, setListas] = useState<Lista[]>([]);
  const [segs, setSegs] = useState<Segmento[]>([]);
  const [sec, setSec] = useState<Secuencia | null>(null);
  const [vars, setVars] = useState<Record<string, string> | undefined>();   // las del lanzamiento, si la secuencia va con un embudo
  const [res, setRes] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const leer = useCallback(() => leerCampana(id).then(async (x) => { if (x?.secuencia_id) { const s = await leerSecuencia(x.secuencia_id); if (s?.embudo_id) setVars((await lanzActual(s.embudo_id))?.vars ?? {}); setSec(s); } else if (x?.embudo_id) setVars((await lanzActual(x.embudo_id))?.vars ?? {}); setC(x ?? "no"); }, (e) => setError((e as Error).message)), [id]);
  useEffect(() => {
    void leer();
    Promise.all([leerAjustes(eid), leerListas(eid), leerResumen(eid)]).then(([a, l, r]) => { setAj(a); setListas(l); setRes(r); }, (e) => setError((e as Error).message));
    leerSegmentos(eid).then(setSegs, () => undefined);
  }, [leer, eid]);
  const viva = c && c !== "no" && c.estado !== "borrador";
  useEffect(() => { if (!viva) return; const t = setInterval(leer, 20000); return () => clearInterval(t); }, [viva, leer]);
  if (error && !c) return <main className="em"><p>No se pudo abrir: {error}</p></main>;
  if (!c) return <div className="center">Cargando…</div>;
  if (c === "no") return <main className="em"><p>Este email no existe. <Link href="/emails">Volver</Link></p></main>;
  if (c.estado === "borrador" && editor) return <main className="ee-main"><EditorEmail key={c.id} c={c} aj={aj} listas={listas} segs={segs} sec={sec} vars={vars} ponerVars={setVars} res={res} releer={leer} resultados={sec && c.total > 0 ? <Cifras c={c} /> : undefined} /></main>;
  return <main className="em">{sec ? <VolverSec sec={sec} /> : <p className="em-volver"><Link href="/emails">← Newsletters</Link></p>}
    <Resultados c={c} aj={aj} listas={listas} segs={segs} releer={leer} />
  </main>;
}

const VolverSec = ({ sec }: { sec: Secuencia }) => <p className="em-volver"><Link href={`/emails/secuencias/${sec.id}`}>← {sec.nombre}</Link></p>;
function Resultados({ c, aj, listas, segs, releer }: { c: TCampana; aj: Ajustes | null; listas: Lista[]; segs: Segmento[]; releer: () => Promise<void> }) {
  const { sesion, editor, aviso } = useMarketing();
  const router = useRouter();
  const hacer = async (a: Parameters<typeof accionCampana>[1], pregunta?: string) => {
    if (pregunta && !window.confirm(pregunta)) return;
    try { await accionCampana(c.id, a); await releer(); } catch (e) { aviso((e as Error).message); }
  };
  const duplicar = async () => { try { router.push(`/emails/${await crearCampana(sesion.empresaId, { nombre: `${c.nombre} (copia)`, asunto: c.asunto, previo: c.previo, bloques: c.bloques, listas: c.listas, segmento: c.segmento, segmento_id: c.segmento_id })}`); } catch (e) { aviso((e as Error).message); } };
  return <>
    <div className="em-cab"><h1>{c.nombre}</h1><span className={"pill " + ESTADOS[c.estado].c}>{ESTADOS[c.estado].t}</span>{c.programada_at && <span className="em-mut">{fecha(c.programada_at)}</span>}<span className="sp" />
      {editor && !c.secuencia_id && <>
        {c.estado === "programada" && <button type="button" className="btn" onClick={() => hacer("borrador")}>Volver a borrador</button>}
        {c.estado === "enviando" && <button type="button" className="btn" onClick={() => hacer("pausar")}>Pausar</button>}
        {c.estado === "pausada" && <button type="button" className="btn primary" onClick={() => hacer("reanudar")}>Seguir enviando</button>}
        {(c.estado === "enviando" || c.estado === "pausada") && <button type="button" className="btn danger" onClick={() => hacer("cancelar", "¿Cancelar lo que falta por enviar? No se puede deshacer.")}>Cancelar</button>}
        <button type="button" className="btn ghost" onClick={duplicar}>Duplicar</button></>}
    </div>
    {!c.secuencia_id && <p className="em-mut">Para: {[c.listas.map((x) => listas.find((l) => l.id === x)?.nombre).filter(Boolean).join(", "), c.segmento_id && `segmento «${segs.find((s) => s.id === c.segmento_id)?.nombre ?? "…"}»`].filter(Boolean).join(" · ") || "–"}</p>}
    <Cifras c={c} />
    <VistaDoble c={c} aj={aj} />
  </>;
}

function Cifras({ c }: { c: TCampana }) {
  const [clics, setClics] = useState<Map<number, number>>(new Map());
  useEffect(() => { void clicsDe(c.id).then(setClics); }, [c]);
  const k = (v: string, t: string, mal = false) => <div className={mal ? "mal" : ""}><b>{v}</b><small>{t}</small></div>;
  return <>
    <div className="em-kpis">
      {k(`${nf(c.enviados)} de ${nf(c.total)}`, "enviados")}{k(pct(c.entregados, c.enviados), "entregados")}{k(pct(c.abiertos, c.entregados), "abren (aproximado)")}{k(pct(c.clics, c.entregados), "hacen clic")}
      {k(nf(c.whatsapps), "escriben por WhatsApp")}{k(pct(c.rebotes, c.enviados), "rebotan", c.rebotes > c.enviados * 0.03)}{k(pct(c.quejas, c.entregados), "marcan spam", c.quejas > c.entregados * 0.001)}{k(pct(c.bajas, c.entregados), "se dan de baja")}
    </div>
    {!!c.enlaces?.length && <div className="em-caja"><h2>Enlaces</h2><table className="em-tabla"><thead><tr><th>Enlace</th><th>Clics</th></tr></thead><tbody>{c.enlaces.map((u, i) => <tr key={i}><td className="em-url">{u}</td><td>{nf(clics.get(i) ?? 0)}</td></tr>)}</tbody></table></div>}
    {c.total > 0 && <Personas c={c} />}
  </>;
}

function Personas({ c }: { c: TCampana }) {
  const [filtro, setFiltro] = useState(c.whatsapps ? "wa_at" : "clic_at");
  const [pagina, setPagina] = useState(0);
  const [d, setD] = useState<{ filas: Persona[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let vivo = true; leerPersonas(c.id, filtro, pagina).then((x) => { if (vivo) { setD(x); setError(null); } }, (e) => { if (vivo) setError((e as Error).message); }); return () => { vivo = false; }; }, [c, filtro, pagina]);
  const corto = (i: number) => (c.enlaces?.[i] ?? "").replace(/^https?:\/\/(www\.)?/, "").replace(/\?.*$/, "");
  return <div className="em-caja"><h2>Quién hizo qué</h2>
    <select aria-label="Filtro" value={filtro} onChange={(e) => { setFiltro(e.target.value); setPagina(0); setD(null); }}>{FILTROS.map((f) => <option key={f.k} value={f.k}>{f.t}</option>)}</select>
    {error ? <p>No se pudo leer: {error}</p> : !d ? <p className="em-mut">Cargando…</p> : !d.total ? <p className="em-mut">Nadie todavía.</p> : <>
      <div className="em-scroll"><table className="em-tabla"><thead><tr><th>Persona</th><th>Abrió</th><th>Clic</th><th>WhatsApp</th><th>Notas</th></tr></thead><tbody>
        {d.filas.map((p) => <tr key={p.id}><td>{p.persona_id ? <Link href={`/crm/persona/${p.persona_id}`}><b>{p.contacto?.email}</b></Link> : <b>{p.contacto?.email}</b>}<small>{p.contacto?.nombre}</small></td>
          <td>{p.abierto_at ? fecha(p.abierto_at) : "–"}</td><td>{p.clic_at ? fecha(p.clic_at) : "–"}<small>{p.clicados.map(corto).join(", ")}</small></td>
          <td>{p.wa_at ? `Escribió · ${fecha(p.wa_at)}` : p.wa_clic_at ? "Pulsó, no escribió" : "–"}</td>
          <td>{[p.rebote && (p.rebote === "duro" ? "No existe" : "Rebote temporal"), p.queja_at && "Marcó spam", p.baja_at && "Baja", p.error].filter(Boolean).join(" · ")}</td></tr>)}
      </tbody></table></div>
      <div className="em-fila"><span className="em-mut">{nf(d.total)} personas</span><span className="sp" /><button type="button" className="btn mini" disabled={!pagina} onClick={() => setPagina(pagina - 1)}>← Anterior</button><button type="button" className="btn mini" disabled={(pagina + 1) * POR_PAGINA >= d.total} onClick={() => setPagina(pagina + 1)}>Siguiente →</button></div></>}
  </div>;
}
