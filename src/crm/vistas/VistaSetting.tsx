"use client";
// CRM › Setting: una fila por conversación de Instagram con cada paso (primer contacto, respuesta, propuesta, enlace, agenda)
// y cuánto tardó cada uno. Al pulsar se abre la ficha con la conversación.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerSetting, POR_PAGINA } from "../datos";
import { entre, fHora, FUENTES, fuenteTxt, type ConvCrm } from "../tipos";
import { Cabecera, Etapa, Paginas, useRetraso } from "./Cabecera";

const PASOS = [
  { k: "", t: "Todas" },
  { k: "sin_respuesta", t: "Sin respuesta" },
  { k: "respuesta", t: "Responde (sin propuesta)" },
  { k: "propuesta", t: "Propuesta (sin enlace)" },
  { k: "enlace", t: "Enlace (sin agenda)" },
  { k: "agenda", t: "Agendan" },
];
const PERIODOS = [{ k: "7", t: "Últimos 7 días" }, { k: "30", t: "Últimos 30 días" }, { k: "90", t: "Últimos 90 días" }, { k: "", t: "Todo" }];

/** Fecha de un paso y lo que tardó desde el anterior. */
function Paso({ at, antes }: { at: string | null; antes: string | null }) {
  if (!at) return <span className="m">—</span>;
  const d = entre(antes, at);
  return <>{fHora(at)}{d && <div className="m">+{d}</div>}</>;
}

export function VistaSetting() {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [paso, setPaso] = useState("");
  const [fuente, setFuente] = useState("");
  const [periodo, setPeriodo] = useState("30");
  const [pagina, setPagina] = useState(0);
  const [res, setRes] = useState<{ filas: ConvCrm[]; total: number } | null>(null);
  const qd = useRetraso(q);

  useEffect(() => {
    let vivo = true;
    const desde = periodo ? new Date(Date.now() - Number(periodo) * 864e5).toISOString() : undefined;
    leerSetting(sesion.empresaId, { q: qd, paso, fuente: fuente || undefined, desde, pagina })
      .then((r) => vivo && setRes(r), (e) => aviso("No se pudo leer el setting: " + e.message));
    return () => { vivo = false; };
  }, [sesion.empresaId, qd, paso, fuente, periodo, pagina, aviso]);

  return (
    <>
      <Cabecera />
      <div className="crm-bar">
        <input type="search" placeholder="Buscar @usuario" value={q} onChange={(e) => { setPagina(0); setQ(e.target.value); }} />
        <select value={paso} onChange={(e) => { setPagina(0); setPaso(e.target.value); }} aria-label="Paso">{PASOS.map((p) => <option key={p.k} value={p.k}>{p.t}</option>)}</select>
        <select value={fuente} onChange={(e) => { setPagina(0); setFuente(e.target.value); }} aria-label="Origen">
          <option value="">Todos los orígenes</option>
          {Object.entries(FUENTES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <select value={periodo} onChange={(e) => { setPagina(0); setPeriodo(e.target.value); }} aria-label="Periodo">{PERIODOS.map((p) => <option key={p.k} value={p.k}>{p.t}</option>)}</select>
        <span className="sp" />
        {res && <span className="crm-tot">{res.total.toLocaleString("es-ES")} conversaciones</span>}
      </div>
      {!res ? <p className="crm-vacio">Cargando…</p> : !res.filas.length ? <p className="crm-vacio">No hay conversaciones con esos filtros.</p> : (
        <div className="crm-scroll">
          <table className="crm-tabla">
            <thead><tr><th>Persona</th><th>Origen</th><th>Primer contacto</th><th>1ª respuesta</th><th>Propuesta</th><th>Enlace</th><th>Agenda</th><th>Etapa</th></tr></thead>
            <tbody>
              {res.filas.map((c) => {
                const ag = c.agenda_at ?? c.agenda_aviso_at;
                return (
                  <tr key={c.conv_id} className="clic" onClick={() => c.persona_id && router.push(`/crm/persona/${c.persona_id}?chat=1`)}>
                    <td className="n">@{c.usuario ?? "—"}{c.mkt_personas?.nombre && c.mkt_personas.nombre !== c.usuario && <div className="m">{c.mkt_personas.nombre}</div>}</td>
                    <td>{fuenteTxt(c.fuente)}{c.subtipo && <div className="m">{c.subtipo}</div>}</td>
                    <td>{fHora(c.primer_at)}</td>
                    <td><Paso at={c.respuesta_at} antes={c.primer_at} /></td>
                    <td><Paso at={c.propuesta_at} antes={c.respuesta_at} /></td>
                    <td><Paso at={c.enlace_at} antes={c.propuesta_at} /></td>
                    <td><Paso at={ag} antes={c.enlace_at ?? c.propuesta_at} /></td>
                    <td>{c.mkt_personas ? <Etapa k={c.mkt_personas.etapa} /> : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {res && <Paginas pagina={pagina} total={res.total} por={POR_PAGINA} ir={setPagina} />}
    </>
  );
}
