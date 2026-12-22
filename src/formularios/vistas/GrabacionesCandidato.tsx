"use client";
// Llamadas grabadas de un candidato (formularios de contratación): vídeo, resumen y evaluación con la scorecard del tipo de llamada,
// para tener toda la contratación en la ficha de la respuesta. Se unen por la cita: la reservada desde este formulario
// (mkt_citas.candidato_respuesta_id) o la que coincide por email/teléfono.
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { duracion, ESTADOS_GRAB, fnGrab, type Analisis, type EstadoGrab, type Resumen } from "@/crm/grabaciones";
import { EvaluacionScorecard } from "@/sistemas/Evaluacion";
import { leerEvaluaciones, type CriterioSc, type EvalHumana } from "@/sistemas/datos";
import { citaDe, type CitaPersona } from "../datos";

type Fila = {
  id: string; empresa_id: string; titulo: string | null; estado: EstadoGrab; motivo: string | null; inicio: string | null; duracion_s: number | null;
  video: { tipo: string } | null; resumen: Resumen | null; analisis: Analisis | null; cita_id?: string | null;
  mkt_llamada_tipos?: { nombre: string; scorecard_id: string | null } | null;
};
const COLS = "id,empresa_id,cita_id,titulo,estado,motivo,inicio,duracion_s,video,resumen,analisis,mkt_llamada_tipos(nombre,scorecard_id)";

/** Citas de un candidato: la reservada desde su respuesta y la que coincide por email/teléfono. */
const citasDe = (rid: string, propias: Map<string, string[]>, citaId: string | null) => [...new Set([...(propias.get(rid) ?? []), ...(citaId ? [citaId] : [])])];

/** Para la tabla de respuestas: por respuesta, su última llamada grabada (nota de la IA y resumen) y tu evaluación de esa llamada. */
export type LlamadaCandidato = { grab: Fila; humana: EvalHumana | null };
export async function leerLlamadasCandidatos(rs: { id: string; email: string | null; telefono: string | null }[], citas: CitaPersona[]): Promise<Map<string, LlamadaCandidato>> {
  const out = new Map<string, LlamadaCandidato>();
  if (!rs.length) return out;
  const propias = new Map<string, string[]>();
  for (let i = 0; i < rs.length; i += 150) {
    const { data } = await supabase().from("mkt_citas").select("id,candidato_respuesta_id").in("candidato_respuesta_id", rs.slice(i, i + 150).map((r) => r.id));
    for (const c of data ?? []) propias.set(c.candidato_respuesta_id as string, [...(propias.get(c.candidato_respuesta_id as string) ?? []), c.id as string]);
  }
  const porR = new Map(rs.map((r) => [r.id, citasDe(r.id, propias, citaDe(citas, r)?.id ?? null)]));
  const ids = [...new Set([...porR.values()].flat())];
  const grabs: Fila[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await supabase().from("mkt_grabaciones").select(COLS).in("cita_id", ids.slice(i, i + 150)).neq("estado", "programada");
    grabs.push(...((data ?? []) as unknown as Fila[]));
  }
  const hum = await leerEvaluaciones("llamada", grabs.map((g) => g.id)).catch(() => ({} as Record<string, EvalHumana>));
  for (const [rid, cs] of porR) {
    const g = grabs.filter((x) => x.cita_id && cs.includes(x.cita_id)).sort((a, b) => (b.inicio ?? "").localeCompare(a.inicio ?? ""))[0];
    if (g) out.set(rid, { grab: g, humana: hum[g.id] ?? null });
  }
  return out;
}


export function GrabacionesCandidato({ respuestaId, citaId, editor, onEvaluada }: { respuestaId: string; citaId: string | null; editor: boolean; onEvaluada?: (e: EvalHumana) => void }) {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data: cs } = await supabase().from("mkt_citas").select("id").eq("candidato_respuesta_id", respuestaId);
      const ids = [...new Set([...(cs ?? []).map((c) => c.id as string), ...(citaId ? [citaId] : [])])];
      if (!ids.length) return [] as Fila[];
      const { data, error } = await supabase().from("mkt_grabaciones").select(COLS)
        .in("cita_id", ids).order("inicio", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Fila[];
    })().then((f) => vivo && setFilas(f), () => vivo && setFilas([]));
    return () => { vivo = false; };
  }, [respuestaId, citaId]);

  if (!filas?.length) return null;
  return (
    <div className="frm-llamada frm-grabs">
      <h2>🎥 Llamada grabada</h2>
      {filas.map((g) => <Una key={g.id} g={g} editor={editor} onEvaluada={onEvaluada} />)}
    </div>
  );
}

function Una({ g, editor, onEvaluada }: { g: Fila; editor: boolean; onEvaluada?: (e: EvalHumana) => void }) {
  // Criterios de la scorecard del tipo de llamada (Sistemas); si no, los que puntuó la IA.
  const sid = g.mkt_llamada_tipos?.scorecard_id ?? null;
  const [deSc, setDeSc] = useState<{ sid: string; c: CriterioSc[] } | null>(null);
  useEffect(() => {
    if (!sid) return;
    let vivo = true;
    Promise.resolve(supabase().from("mkt_sistemas").select("scorecard").eq("id", sid).maybeSingle()).then(({ data }) => {
      if (vivo) setDeSc({ sid, c: Array.isArray(data?.scorecard?.criterios) ? (data!.scorecard.criterios as CriterioSc[]) : [] });
    }, () => vivo && setDeSc({ sid, c: [] }));
    return () => { vivo = false; };
  }, [sid]);
  const deIA: CriterioSc[] = (g.analisis?.criterios ?? []).map((k) => ({ id: k.id, nombre: k.nombre, max: k.max }));
  const crit: CriterioSc[] | null = !sid ? deIA : deSc?.sid !== sid ? null : deSc.c.length ? deSc.c : deIA;
  const [video, setVideo] = useState<string | null>(null);
  const [errVideo, setErrVideo] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const e = ESTADOS_GRAB[g.estado] ?? ESTADOS_GRAB.error;
  const r = g.resumen, a = g.analisis;
  const verVideo = () => {
    setCargando(true);
    fnGrab<{ url: string }>("enlace_video", { empresa: g.empresa_id, id: g.id }).then((x) => setVideo(x.url), (x) => setErrVideo(x.message)).finally(() => setCargando(false));
  };
  return (
    <div className="frm-grab">
      <div className="frm-grab-cab">
        <b>{g.titulo || "Llamada"}</b>
        <span className="frm-grab-chip" style={{ color: e.c, borderColor: e.c }}>{e.t}</span>
        {g.mkt_llamada_tipos?.nombre && <span className="frm-mut">{g.mkt_llamada_tipos.nombre}</span>}
        <span className="frm-mut">{g.inicio ? new Date(g.inicio).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}{g.duracion_s ? ` · ${duracion(g.duracion_s)}` : ""}</span>
        <span style={{ flex: 1 }} />
        <Link className="btn mini" href={`/llamadas/grabacion/${g.id}`}>Abrir con transcripción ›</Link>
      </div>
      {g.estado === "sin_grabacion" && g.motivo && <p className="frm-mut">{g.motivo}</p>}
      {g.estado === "programada" && <p className="frm-mut">Se grabará sola cuando se haga la llamada.</p>}

      {g.video && (video ? <video className="frm-grab-video" src={video} controls preload="metadata" playsInline />
        : <button type="button" className="btn mini ghost" disabled={cargando} onClick={verVideo}>{cargando ? "Cargando…" : "▶ Ver la llamada aquí"}</button>)}
      {errVideo && <p className="frm-mut">No se pudo cargar el vídeo: {errVideo}</p>}

      {r?.error && !r.resumen && <p className="frm-mut">🧠 {r.reintentar ? "La IA aún no la ha evaluado (" + r.error + "). Se reintenta sola." : r.error}</p>}
      {r?.resumen && <p>{r.resumen}</p>}
      {r?.resultado && <p><b>Resultado:</b> {r.resultado}</p>}

      {g.estado === "lista" && crit && crit.length > 0 && (
        <EvaluacionScorecard criterios={crit} ia={a} origen="llamada" refId={g.id} empresaId={g.empresa_id} scorecardId={sid} puedeEditar={editor}
          titulo="Scorecard de la llamada" sinIA={a ? "La IA no puntuó este criterio" : "La IA aún no la ha evaluado"} onGuardada={onEvaluada} />
      )}
      {!!r?.puntos?.length && <details><summary>Puntos clave</summary><ul>{r.puntos.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
      {!!r?.siguientes?.length && <details><summary>Siguientes pasos</summary><ul>{r.siguientes.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
    </div>
  );
}
