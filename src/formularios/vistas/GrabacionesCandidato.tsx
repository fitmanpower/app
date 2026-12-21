"use client";
// Llamadas grabadas de un candidato (formularios de contratación): vídeo, resumen y evaluación con la scorecard del tipo de llamada,
// para tener toda la contratación en la ficha de la respuesta. Se unen por la cita: la reservada desde este formulario
// (mkt_citas.candidato_respuesta_id) o la que coincide por email/teléfono.
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { duracion, ESTADOS_GRAB, fnGrab, type Analisis, type EstadoGrab, type Resumen } from "@/crm/grabaciones";

type Fila = {
  id: string; empresa_id: string; titulo: string | null; estado: EstadoGrab; motivo: string | null; inicio: string | null; duracion_s: number | null;
  video: { tipo: string } | null; resumen: Resumen | null; analisis: Analisis | null; mkt_llamada_tipos?: { nombre: string } | null;
};

const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-ES");
const color = (p: number) => (p >= 0.75 ? "#1d8a4b" : p >= 0.5 ? "#f47230" : "#d93025");

export function GrabacionesCandidato({ respuestaId, citaId }: { respuestaId: string; citaId: string | null }) {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data: cs } = await supabase().from("mkt_citas").select("id").eq("candidato_respuesta_id", respuestaId);
      const ids = [...new Set([...(cs ?? []).map((c) => c.id as string), ...(citaId ? [citaId] : [])])];
      if (!ids.length) return [] as Fila[];
      const { data, error } = await supabase().from("mkt_grabaciones")
        .select("id,empresa_id,titulo,estado,motivo,inicio,duracion_s,video,resumen,analisis,mkt_llamada_tipos(nombre)")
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
      {filas.map((g) => <Una key={g.id} g={g} />)}
    </div>
  );
}

function Una({ g }: { g: Fila }) {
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

      {a && a.criterios.length > 0 && (
        <div className="frm-grab-sc">
          <div className="frm-grab-total"><b style={{ color: color(a.max ? a.total / a.max : 0) }}>{num(a.total)}</b><span>/ {num(a.max)}</span><small>Evaluación de la IA con la scorecard</small></div>
          {a.criterios.map((k) => {
            const p = k.max ? k.puntos / k.max : 0;
            return (
              <div key={k.id} className="frm-grab-crit">
                <div className="frm-grab-crit-cab"><span>{k.nombre}</span><b>{num(k.puntos)}<small>/{num(k.max)}</small></b></div>
                <div className="frm-grab-barra"><i style={{ width: `${Math.round(p * 100)}%`, background: color(p) }} /></div>
                {k.porque && <p className="frm-mut">{k.porque}</p>}
              </div>
            );
          })}
        </div>
      )}
      {!!r?.puntos?.length && <details><summary>Puntos clave</summary><ul>{r.puntos.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
      {!!r?.siguientes?.length && <details><summary>Siguientes pasos</summary><ul>{r.siguientes.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
    </div>
  );
}
