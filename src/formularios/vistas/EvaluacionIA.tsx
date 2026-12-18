"use client";
// Evaluación de una respuesta con la scorecard del formulario (propia o de Sistemas): por cada criterio, la nota de la IA
// con su porqué y al lado la nota y las notas de quien revisa; resumen, puntos fuertes y flojos, recomendación y detector de IA.
// La IA la hace con un botón (o sola al recibirla, si la scorecard lo pide).
import { useEffect, useState } from "react";
import { evaluarIA, RECOMENDACION } from "../datos";
import { criteriosDePreguntas, type Contenido, type EvaluacionIA as Ev, type Scorecard } from "../motor";
import { leerSistema, type CriterioSc, type EvalHumana } from "@/sistemas/datos";
import { EvaluacionScorecard, NotaHumana } from "@/sistemas/Evaluacion";
import "@/sistemas/sistemas.css";

const n1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-ES");
const pct = (e: Ev) => (e.max ? Math.round((e.total / e.max) * 100) : 0);

/** Nivel del detector de IA para pintarlo (alto = pasa el umbral; medio = a vigilar). */
const nivelIA = (prob: number, umbral = 70) => (prob >= umbral ? "alto" : prob >= Math.max(40, umbral - 30) ? "medio" : "bajo");

/** Nota de la IA en pequeño (para la lista de respuestas), con aviso si parece hecho con IA. */
export function NotaIA({ ia, umbral }: { ia?: Ev | null; umbral?: number }) {
  if (!ia) return <span className="frm-mut">—</span>;
  const r = RECOMENDACION[ia.recomendacion];
  const g = ia.iaGenerada;
  const nv = g ? nivelIA(g.prob, umbral) : "bajo";
  return (
    <span style={{ whiteSpace: "nowrap" }}>
      <span className={"frm-ia-nota est-" + r.color} title={`${r.t} · ${ia.resumen}`}>{pct(ia)}<small>/100</small></span>
      {g && nv !== "bajo" && <span className={"sis-ia-chip" + (nv === "medio" ? " medio" : "")} title={`Probabilidad de que lo haya escrito con IA: ${g.prob}%. ${g.porque}`}>🤖 {g.prob}%</span>}
    </span>
  );
}
export { NotaHumana };

/** Criterios de la scorecard que usa el formulario: sus preguntas con «Puntuación de la revisión», los de Sistemas o los propios. */
export function useCriterios(sc: Scorecard | undefined | null, c?: Contenido | null): CriterioSc[] | null {
  const [sis, setSis] = useState<{ id: string; criterios: CriterioSc[] } | null>(null);
  const sid = sc?.sistemaId ?? null;
  useEffect(() => {
    if (!sid) return;
    let vivo = true;
    leerSistema(sid).then((s) => vivo && setSis({ id: sid, criterios: s?.scorecard.criterios ?? [] }), () => vivo && setSis({ id: sid, criterios: [] }));
    return () => { vivo = false; };
  }, [sid]);
  if (!sc) return [];
  if (sc.fuente === "preguntas") return c ? criteriosDePreguntas(c) : [];
  if (!sid) return sc.criterios;
  return sis?.id === sid ? (sis.criterios.length ? sis.criterios : sc.criterios) : null;
}

export function BloqueIA({ ia, respuesta, empresa, editor, scorecard, onCambio, humana, contenido, manual, onManual }: {
  ia?: Ev | null; respuesta: string; empresa: string; editor: boolean; scorecard?: Scorecard | null; onCambio: (ia: Ev) => void;
  humana?: EvalHumana | null;
  /** Formulario (para puntuar sus preguntas) y la «Puntuación de la revisión» de cada una, que es la nota de la persona. */
  contenido?: Contenido | null; manual?: Record<string, number> | null; onManual?: (p: Record<string, number | null>) => Promise<void>;
}) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const porPreguntas = scorecard?.fuente === "preguntas";
  const hayScorecard = !!(scorecard && (scorecard.criterios.length || scorecard.sistemaId || porPreguntas));
  const crit0 = useCriterios(scorecard, contenido);
  if (!ia && !hayScorecard) return null;
  const pedir = async () => {
    setCargando(true); setError(null);
    try { onCambio(await evaluarIA(respuesta)); } catch (e) { setError((e as Error).message); }
    setCargando(false);
  };
  // Criterios a evaluar: los de la scorecard actual; si no hay (se quitó), los que evaluó la IA.
  const criterios: CriterioSc[] = crit0?.length ? crit0 : (ia?.criterios ?? []).map((k) => ({ id: k.id, nombre: k.nombre, max: k.max }));
  const r = ia ? RECOMENDACION[ia.recomendacion] : null;
  const g = ia?.iaGenerada;
  const nv = g ? nivelIA(g.prob, scorecard?.detectorIA?.umbral) : "bajo";
  return (
    <section className="frm-ia">
      <div className="frm-ia-cab">
        <h3>🧠 Evaluación</h3>
        {ia && r && <><span className={"frm-ia-nota grande est-" + r.color}>{n1(ia.total)}<small> / {ia.max}</small></span><span className={"frm-ia-rec est-" + r.color}>{r.t}</span></>}
        <span className="sp" />
        {editor && hayScorecard && <button type="button" className="btn mini" disabled={cargando} onClick={pedir}>{cargando ? "Evaluando…" : ia ? "Volver a evaluar con IA" : "Evaluar con IA"}</button>}
      </div>
      {error && <p className="frm-aviso">{error}</p>}
      {g && (
        <div className={"sis-ia-det " + nv}>
          <span aria-hidden>🤖</span>
          <div>
            <b>{g.prob}%</b> de probabilidad de que lo haya rellenado con IA{g.descarta ? " · por eso la recomendación es descartar" : ""}
            {g.porque && <p className="sis-mut" style={{ color: "inherit" }}>{g.porque}</p>}
          </div>
        </div>
      )}
      {ia?.resumen && <p className="frm-ia-resumen">{ia.resumen}</p>}
      {!ia && !error && <p className="frm-mut">La IA aún no la ha evaluado. Puedes poner tu nota igualmente.</p>}
      {criterios.length > 0 && (
        <EvaluacionScorecard criterios={criterios} ia={ia} origen="formulario" refId={respuesta} empresaId={empresa} scorecardId={scorecard?.sistemaId ?? null}
          puedeEditar={editor} sinIA={ia ? "La IA no puntuó este criterio" : "Sin evaluar"} inicial={humana}
          {...(porPreguntas ? { puntosExternos: manual ?? {}, onGuardarPuntos: onManual } : {})} />
      )}
      {ia && (
        <>
          {(ia.fuertes.length > 0 || ia.flojos.length > 0) && (
            <div className="frm-ia-pf">
              {ia.fuertes.length > 0 && <div><b>Puntos fuertes</b><ul>{ia.fuertes.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
              {ia.flojos.length > 0 && <div><b>A vigilar</b><ul>{ia.flojos.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
            </div>
          )}
          <small className="frm-mut">IA: evaluado el {new Date(ia.at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{ia.modelo ? ` · ${ia.modelo}` : ""} · No ve vídeos ni audios. Es una ayuda: no cambia los puntos ni el estado.</small>
        </>
      )}
    </section>
  );
}
