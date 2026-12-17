"use client";
// Evaluación con IA de una respuesta según la scorecard del formulario: nota por criterio con su porqué,
// resumen, puntos fuertes y flojos y recomendación. Se pide con un botón (o la hace sola la función al recibirla).
import { useState } from "react";
import { evaluarIA, RECOMENDACION } from "../datos";
import type { EvaluacionIA as Ev } from "../motor";

const n1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-ES");
const pct = (e: Ev) => (e.max ? Math.round((e.total / e.max) * 100) : 0);

/** Nota de la IA en pequeño (para la lista de respuestas). */
export function NotaIA({ ia }: { ia?: Ev | null }) {
  if (!ia) return <span className="frm-mut">—</span>;
  const r = RECOMENDACION[ia.recomendacion];
  return <span className={"frm-ia-nota est-" + r.color} title={`${r.t} · ${ia.resumen}`}>{pct(ia)}<small>/100</small></span>;
}

export function BloqueIA({ ia, respuesta, editor, hayScorecard, onCambio }: {
  ia?: Ev | null; respuesta: string; editor: boolean; hayScorecard: boolean; onCambio: (ia: Ev) => void;
}) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!ia && !hayScorecard) return null;
  const pedir = async () => {
    setCargando(true); setError(null);
    try { onCambio(await evaluarIA(respuesta)); } catch (e) { setError((e as Error).message); }
    setCargando(false);
  };
  const r = ia ? RECOMENDACION[ia.recomendacion] : null;
  return (
    <section className="frm-ia">
      <div className="frm-ia-cab">
        <h3>🧠 Evaluación con IA</h3>
        {ia && r && <><span className={"frm-ia-nota grande est-" + r.color}>{n1(ia.total)}<small> / {ia.max}</small></span><span className={"frm-ia-rec est-" + r.color}>{r.t}</span></>}
        <span className="sp" />
        {editor && hayScorecard && <button type="button" className="btn mini" disabled={cargando} onClick={pedir}>{cargando ? "Evaluando…" : ia ? "Volver a evaluar" : "Evaluar con IA"}</button>}
      </div>
      {error && <p className="frm-aviso">{error}</p>}
      {!ia && !error && <p className="frm-mut">Aún sin evaluar. La IA lee sus respuestas y el roleplay y las puntúa con la scorecard del formulario.</p>}
      {ia && (
        <>
          {ia.resumen && <p className="frm-ia-resumen">{ia.resumen}</p>}
          <ul className="frm-ia-crit">
            {ia.criterios.map((k) => (
              <li key={k.id}>
                <div className="fila"><b>{k.nombre}</b><span>{n1(k.puntos)} / {k.max}</span></div>
                <div className="barra"><i style={{ width: `${k.max ? Math.round((k.puntos / k.max) * 100) : 0}%` }} /></div>
                {k.porque && <small>{k.porque}</small>}
              </li>
            ))}
          </ul>
          {(ia.fuertes.length > 0 || ia.flojos.length > 0) && (
            <div className="frm-ia-pf">
              {ia.fuertes.length > 0 && <div><b>Puntos fuertes</b><ul>{ia.fuertes.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
              {ia.flojos.length > 0 && <div><b>A vigilar</b><ul>{ia.flojos.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
            </div>
          )}
          <small className="frm-mut">Evaluado el {new Date(ia.at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{ia.modelo ? ` · ${ia.modelo}` : ""} · No ve vídeos ni audios. Es una ayuda: no cambia los puntos ni el estado.</small>
        </>
      )}
    </section>
  );
}
