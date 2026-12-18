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

/** Formularios que puntúan sus preguntas: tu total (puntos automáticos + tus notas) y el de la IA (automáticos + sus notas;
 *  en vídeos y audios, que la IA no ve, cuenta tu nota). Así solo hay dos números: el tuyo y el de la IA. */
export function totalesPreguntas(c: Contenido, r: { puntos_auto: number; puntos_total: number; puntos_manual?: Record<string, number> | null; ia?: Ev | null }) {
  const ks = criteriosDePreguntas(c);
  const pm = r.puntos_manual ?? {};
  const ia = r.ia ? Math.round((Number(r.puntos_auto) + ks.reduce((s, k) => {
    const a = r.ia!.criterios.find((x) => x.id === k.id);
    return s + (a ? a.puntos : k.soloPersona && typeof pm[k.id] === "number" ? Number(pm[k.id]) : 0);
  }, 0)) * 10) / 10 : null;
  return { tu: Number(r.puntos_total), ia, max: ks.reduce((s, k) => s + k.max, 0) };
}
/** Puntos de una pregunta ↔ nota del 1 al 10 (la nota se guarda en puntos según el máximo de la pregunta). */
export const aDiez = (puntos: number, max: number) => (max ? Math.round((puntos / max) * 100) / 10 : 0);
export const dePuntos = (nota: number, max: number) => Math.round((nota / 10) * max * 10) / 10;

/** Nota de la IA en pequeño (para la lista de respuestas), con aviso si parece hecho con IA.
 *  Con «puntos», se enseñan esos puntos (formularios que puntúan sus preguntas) en vez del porcentaje. */
export function NotaIA({ ia, umbral, puntos }: { ia?: Ev | null; umbral?: number; puntos?: number | null }) {
  if (!ia) return <span className="frm-mut">—</span>;
  const r = RECOMENDACION[ia.recomendacion];
  const g = ia.iaGenerada;
  const nv = g ? nivelIA(g.prob, umbral) : "bajo";
  return (
    <span style={{ whiteSpace: "nowrap" }}>
      <span className={"frm-ia-nota est-" + r.color} title={`${r.t} · ${ia.resumen}`}>{puntos != null ? <>{n1(puntos)}<small> pts</small></> : <>{pct(ia)}<small>/100</small></>}</span>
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

export function BloqueIA({ ia, respuesta, empresa, editor, scorecard, onCambio, humana, contenido, manual }: {
  ia?: Ev | null; respuesta: string; empresa: string; editor: boolean; scorecard?: Scorecard | null; onCambio: (ia: Ev) => void;
  humana?: EvalHumana | null;
  /** Formulario (para saber qué preguntas puntúa). Si puntúa sus preguntas, las notas se ponen en cada pregunta, no aquí. */
  contenido?: Contenido | null;
  /** Tus notas de cada pregunta (puntos de la «Puntuación de la revisión»), para el resumen con barras. */
  manual?: Record<string, number> | null;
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
        {ia && r && <>{!porPreguntas && <span className={"frm-ia-nota grande est-" + r.color}>{n1(ia.total)}<small> / {ia.max}</small></span>}<span className={"frm-ia-rec est-" + r.color}>{r.t}</span></>}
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
      {!ia && !error && <p className="frm-mut">{porPreguntas ? "La IA aún no la ha evaluado. Puedes poner tus notas en cada pregunta igualmente." : "La IA aún no la ha evaluado. Puedes poner tu nota igualmente."}</p>}
      {porPreguntas && criterios.length > 0 && <ResumenPreguntas criterios={criterios} ia={ia} manual={manual} />}
      {!porPreguntas && criterios.length > 0 && (
        <EvaluacionScorecard criterios={criterios} ia={ia} origen="formulario" refId={respuesta} empresaId={empresa} scorecardId={scorecard?.sistemaId ?? null}
          puedeEditar={editor} sinIA={ia ? "La IA no puntuó este criterio" : "Sin evaluar"} inicial={humana}
          />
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

/** Resumen de la scorecard por preguntas: una fila por pregunta con la barra de la IA y la tuya (del 1 al 10).
 *  Solo se ve aquí; las notas se ponen en cada pregunta, más abajo. Pulsar una fila lleva a la pregunta. */
function ResumenPreguntas({ criterios, ia, manual }: { criterios: CriterioSc[]; ia?: Ev | null; manual?: Record<string, number> | null }) {
  const diez = (p: number, max: number) => (max ? Math.round((p / max) * 100) / 10 : 0);
  const barra = (v: number | null, cls: string) => (
    <span className={"frm-res-v " + cls}>
      <span className="sis-barra"><i style={{ width: (v == null ? 0 : v * 10) + "%" }} /></span>
      <b>{v == null ? "—" : n1(v)}</b>
    </span>
  );
  return (
    <div className="frm-res">
      <div className="frm-res-f cab"><span>Pregunta</span><span>🧠 IA</span><span>👤 Tú</span></div>
      {criterios.map((k) => {
        const a = ia?.criterios.find((x) => x.id === k.id);
        const h = manual?.[k.id];
        return (
          <a key={k.id} className="frm-res-f" href={"#preg-" + k.id}>
            <span className="t">{k.nombre}{k.soloPersona ? " 🎥" : ""}</span>
            {barra(a ? diez(a.puntos, k.max) : null, "ia")}
            {barra(typeof h === "number" ? diez(h, k.max) : null, "tu")}
          </a>
        );
      })}
      <small className="frm-mut">Notas del 1 al 10. Se ponen en cada pregunta, más abajo; aquí solo se ve el resumen.</small>
    </div>
  );
}
