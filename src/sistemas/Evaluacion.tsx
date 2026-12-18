"use client";
// Evaluación con una scorecard, igual en todas partes (candidatos, llamadas, trabajadores):
// por cada criterio, a la izquierda la nota de la IA con su razonamiento y a la derecha la nota y las notas de una persona.
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { guardarEvaluacion, leerEvaluacion, totalHumano, type CriterioSc, type EvalHumana, type NotaCriterio, type OrigenEval } from "./datos";
import "./sistemas.css";

export type IACriterio = { id: string; puntos: number; max: number; porque?: string };
export type IAEval = { criterios: IACriterio[]; total: number; max: number } | null | undefined;

const n1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-ES");
const pct = (a: number, b: number) => (b ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);

/** Junta las notas guardadas con los puntos que viven en otro sitio (p. ej. la «Puntuación de la revisión» de cada pregunta del formulario). */
const conExternos = (n: Record<string, NotaCriterio> | undefined, ext?: Record<string, number> | null) => {
  const out: Record<string, NotaCriterio> = { ...(n ?? {}) };
  for (const [k, v] of Object.entries(ext ?? {})) if (typeof v === "number" && Number.isFinite(v)) out[k] = { ...(out[k] ?? {}), puntos: v };
  return out;
};

export function EvaluacionScorecard({ criterios, ia, origen, refId, empresaId, scorecardId, periodo = "", puedeEditar, sinIA, titulo, onGuardada, inicial, puntosExternos, onGuardarPuntos }: {
  criterios: CriterioSc[];
  ia?: IAEval;
  origen: OrigenEval; refId: string; empresaId: string; scorecardId?: string | null; periodo?: string;
  puedeEditar: boolean;
  /** Texto cuando no hay evaluación de la IA (null = no enseñar la columna de la IA, p. ej. trabajadores). */
  sinIA?: string | null;
  titulo?: string;
  onGuardada?: (e: EvalHumana) => void;
  /** Evaluación ya leída (para no volver a pedirla). */
  inicial?: EvalHumana | null;
  /** Puntos que se guardan además en otro sitio (formularios que puntúan sus preguntas: la «Puntuación de la revisión», que suma al total). */
  puntosExternos?: Record<string, number> | null;
  onGuardarPuntos?: (p: Record<string, number | null>) => Promise<void>;
}) {
  const [ev, setEv] = useState<EvalHumana | null | undefined>(inicial === undefined ? undefined : inicial);
  const [notas, setNotas] = useState<Record<string, NotaCriterio>>(() => conExternos(inicial?.criterios, puntosExternos));
  const externos = useRef(puntosExternos);
  const [general, setGeneral] = useState(inicial?.nota ?? "");
  const [cambios, setCambios] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (inicial !== undefined) return;
    let vivo = true;
    leerEvaluacion(origen, refId, periodo).then((e) => { if (!vivo) return; setEv(e); setNotas(conExternos(e?.criterios, externos.current)); setGeneral(e?.nota ?? ""); setCambios(false); }, (e) => vivo && setError(e.message));
    return () => { vivo = false; };
  }, [origen, refId, periodo, inicial]);

  const hum = useMemo(() => totalHumano(criterios, notas), [criterios, notas]);
  const conIA = sinIA !== null;
  const iaDe = (id: string) => ia?.criterios.find((k) => k.id === id);

  const poner = (id: string, x: Partial<NotaCriterio>) => { setNotas((n) => ({ ...n, [id]: { ...(n[id] ?? { puntos: null }), ...x } })); setCambios(true); };
  const copiarIA = () => {
    if (!ia) return;
    const n: Record<string, NotaCriterio> = { ...notas };
    for (const k of criterios) { const a = iaDe(k.id); if (a && (n[k.id]?.puntos == null)) n[k.id] = { ...n[k.id], puntos: a.puntos }; }
    setNotas(n); setCambios(true);
  };

  const guardar = async () => {
    setGuardando(true); setError(null);
    try {
      const { data } = await supabase().auth.getUser();
      const limpio: Record<string, NotaCriterio> = {};
      for (const k of criterios) {
        const x = notas[k.id];
        if (!x) continue;
        const p = typeof x.puntos === "number" && Number.isFinite(x.puntos) ? Math.max(0, Math.min(k.max, x.puntos)) : null;
        if (p !== null || x.nota?.trim()) limpio[k.id] = { puntos: p, ...(x.nota?.trim() ? { nota: x.nota.trim() } : {}) };
      }
      const t = totalHumano(criterios, limpio);
      if (onGuardarPuntos) await onGuardarPuntos(Object.fromEntries(criterios.map((k) => [k.id, limpio[k.id]?.puntos ?? null])));
      const g = await guardarEvaluacion({
        empresa_id: empresaId, scorecard_id: scorecardId ?? null, origen, ref_id: refId, periodo,
        criterios: limpio, nota: general.trim() || null, total: t.puntuados ? t.total : null, max: t.max,
        evaluador: data.user?.user_metadata?.full_name ?? data.user?.email ?? null,
      });
      setEv(g); setNotas(g.criterios); setCambios(false); onGuardada?.(g);
    } catch (e) { setError((e as Error).message); }
    setGuardando(false);
  };

  if (!criterios.length) return <p className="sis-mut">Esta scorecard no tiene criterios todavía.</p>;
  if (ev === undefined && !error) return <p className="sis-mut">Cargando evaluación…</p>;

  return (
    <section className="sis-ev">
      <div className="sis-ev-cab">
        {titulo && <h3>{titulo}</h3>}
        <span className="sp" />
        {conIA && ia && <span className="sis-ev-tot ia" title="Nota de la IA">🧠 IA <b>{n1(ia.total)}</b>/{ia.max}</span>}
        <span className="sis-ev-tot hum" title="Nota de la persona">👤 Persona <b>{hum.puntuados ? n1(hum.total) : "—"}</b>/{hum.max}</span>
      </div>
      <div className={"sis-ev-tabla" + (conIA ? "" : " sin-ia")}>
        <div className="sis-ev-fila cab">
          <span>Criterio</span>
          {conIA && <span>IA: nota y razonamiento</span>}
          <span>Tu nota y notas</span>
        </div>
        {criterios.map((k) => {
          const a = iaDe(k.id);
          const h = notas[k.id];
          const lejos = a && typeof h?.puntos === "number" && k.max && Math.abs(a.puntos - h.puntos) / k.max >= 0.3;
          return (
            <div key={k.id} className="sis-ev-fila">
              <div className="sis-ev-k">
                <b>{k.nombre}</b> <small>máx. {k.max}</small>
                {k.que && <p className="sis-mut">{k.que}</p>}
              </div>
              {conIA && (
                <div className="sis-ev-ia">
                  {a ? <>
                    <div className="sis-ev-n"><b>{n1(a.puntos)}</b>/{k.max}<span className="sis-barra"><i style={{ width: pct(a.puntos, k.max) + "%" }} /></span></div>
                    {a.porque && <p>{a.porque}</p>}
                  </> : <p className="sis-mut">{k.soloPersona ? "La IA no ve vídeos ni audios: esta nota es solo tuya." : sinIA || "Sin nota de la IA"}</p>}
                </div>
              )}
              <div className="sis-ev-hum">
                <div className="sis-ev-n">
                  <input type="number" min={0} max={k.max} step={0.5} disabled={!puedeEditar} value={h?.puntos ?? ""} placeholder="—" aria-label={`Tu nota en ${k.nombre}`}
                    onChange={(e) => poner(k.id, { puntos: e.target.value === "" ? null : Math.max(0, Math.min(k.max, Number(e.target.value))) })} />
                  <span>/{k.max}</span>
                  {lejos && <span className="sis-ev-dif" title="Tu nota y la de la IA se separan mucho">≠ IA</span>}
                </div>
                <textarea rows={2} disabled={!puedeEditar} value={h?.nota ?? ""} placeholder={puedeEditar ? "Tus notas (por qué esta nota)" : ""}
                  onChange={(e) => poner(k.id, { nota: e.target.value })} />
              </div>
            </div>
          );
        })}
      </div>
      <label className="sis-ev-gen">Notas generales
        <textarea rows={2} disabled={!puedeEditar} value={general} onChange={(e) => { setGeneral(e.target.value); setCambios(true); }} placeholder={puedeEditar ? "Conclusión, siguiente paso…" : ""} />
      </label>
      {error && <p className="sis-aviso">{error}</p>}
      <div className="sis-ev-pie">
        {puedeEditar && <button type="button" className="btn primary mini" disabled={!cambios || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar mi evaluación"}</button>}
        {puedeEditar && conIA && ia && <button type="button" className="btn ghost mini" onClick={copiarIA} title="Rellena con la nota de la IA los criterios que aún no has puntuado">Partir de la nota de la IA</button>}
        {cambios && <span className="sis-mut">Cambios sin guardar</span>}
        <span className="sp" />
        {ev && !cambios && <span className="sis-mut">Evaluado por {ev.evaluador ?? "alguien del equipo"}{ev.updated_at ? " · " + new Date(ev.updated_at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</span>}
      </div>
    </section>
  );
}

/** Nota humana en pequeño (listas). */
export function NotaHumana({ e }: { e?: EvalHumana | null }) {
  if (!e || e.total == null || !e.max) return <span className="sis-mut">—</span>;
  return <span className="sis-nota-h" title={`${e.evaluador ?? ""}${e.nota ? " · " + e.nota : ""}`}>{pct(Number(e.total), Number(e.max))}<small>/100</small></span>;
}
