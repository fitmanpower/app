"use client";
// Un paso de la secuencia desplegado: cada mensaje entero como llegará al grupo, con sus variables puestas y su foto, vídeo o audio.
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { verMedia, type AccionPaso, type Paso } from "./datos";
import { trozos } from "./mensaje";

export function DetallePaso({ p, vars, titulo }: { p: Paso; vars: Record<string, string>; titulo: (a: AccionPaso) => string }) {
  if (!p.acciones.length) return <p className="com-det sis-mut">Este paso no hace nada todavía.</p>;
  return <div className="com-det">{p.acciones.map((a) => {
    if (a.tipo !== "mensaje") return <div key={a.id}><small>{titulo(a)}</small>
      {a.valor && <div className="com-burbuja"><Texto t={a.valor} vars={vars} /></div>}
      {a.tipo === "foto" && a.ruta && <Media ruta={a.ruta} tipo="imagen" />}</div>;
    const e = a.envio, voz = e?.tipo === "audio";
    return <div key={a.id}>
      {voz && e.media_ruta && <Media ruta={e.media_ruta} tipo="audio" />}
      {(e?.texto?.trim() || (!voz && e?.media_ruta)) && <div className="com-burbuja">
        {!voz && e?.tipo !== "texto" && e?.media_ruta && <Media ruta={e.media_ruta} tipo={e.tipo} />}
        {e?.texto && <Texto t={e.texto.trim()} vars={vars} />}
      </div>}
      {!e?.texto?.trim() && !e?.media_ruta && <span className="sis-mut">Mensaje vacío</span>}
    </div>;
  })}</div>;
}

function Texto({ t, vars }: { t: string; vars: Record<string, string> }) {
  return <>{trozos(t, vars).map((x, i) => {
    const y = x.falta ? <mark title="Variable sin rellenar">{`{{${x.t}}}`}</mark> : x.enlace ? <a href={x.t} target="_blank" rel="noopener noreferrer">{x.t}</a> : x.t;
    const E = x.estilo ?? "span";
    return <E key={i}>{y}</E>;
  })}</>;
}

/** El enlace al archivo dura 10 minutos: si caduca mientras se repasa, se pide otro. */
function Media({ ruta, tipo }: { ruta: string; tipo: "imagen" | "video" | "audio" }) {
  const { sesion } = useMarketing();
  const [url, setUrl] = useState<string | null>(null), [mal, setMal] = useState(false);
  const pedido = useRef(0);
  const pedir = useCallback(() => { pedido.current = Date.now(); return verMedia(sesion.empresaId, ruta).then(setUrl, () => setMal(true)); }, [sesion.empresaId, ruta]);
  useEffect(() => { void pedir(); }, [pedir]);
  const fallo = () => { if (Date.now() - pedido.current > 9 * 60000) void pedir(); else setMal(true); };
  if (mal) return <small className="sis-mut">No se ha podido abrir el archivo.</small>;
  if (!url) return <small className="sis-mut">Cargando {tipo === "video" ? "el vídeo" : tipo === "audio" ? "el audio" : "la imagen"}…</small>;
  return tipo === "audio" ? <audio src={url} controls preload="metadata" onError={fallo} />
    // eslint-disable-next-line @next/next/no-img-element
    : tipo === "imagen" ? <img src={url} alt="" className="com-media" onError={fallo} />
    : <video src={url} controls playsInline preload="metadata" className="com-media" onError={fallo} />;
}
