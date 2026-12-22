"use client";
// Reproductor de una grabación de pantalla: baja los trozos del vídeo, los junta en uno (y le pone la duración, que el navegador no guarda en los webm)
// y se salta los trozos recortados al verlo. Lo usan la página de la grabación, la página pública y los SOPs de Sistemas.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import fixWebmDuration from "fix-webm-duration";
import type { Recorte } from "./datos";

export type ControlVideo = { ir: (s: number, reproducir?: boolean) => void; ahora: () => number; video: () => HTMLVideoElement | null; pausar: () => void };
type Props = {
  partes: string[] | null; mime?: string | null; duracion?: number | null; recortes?: Recorte[]; poster?: string | null;
  onTiempo?: (s: number) => void; onListo?: () => void; compacto?: boolean;
  /** Empezar solo y sin sonido (al insertarlo en una página). */ auto?: boolean;
  /** Ocupar todo el hueco (reproductor insertado en un iframe). */ lleno?: boolean;
};

// Lo ya juntado se guarda mientras dure la pestaña (para no bajarlo otra vez al volver a la misma grabación).
const cache = new Map<string, string>();

/** Baja los trozos del vídeo y los junta en uno (con su duración). Devuelve un enlace local (blob:) que sirve para verlo o descargarlo. */
export async function videoEntero(partes: string[], mime?: string | null, duracion?: number | null, progreso?: (pct: number) => void): Promise<string> {
  const clave = partes.map((u) => u.split("?")[0]).join("|");
  const ya = cache.get(clave);
  if (ya) return ya;
  const trozos: Blob[] = [];
  for (let i = 0; i < partes.length; i++) {
    const r = await fetch(partes[i]);
    if (!r.ok) throw new Error("No se pudo bajar el vídeo (" + r.status + ")");
    trozos.push(await r.blob());
    progreso?.(Math.round(((i + 1) / partes.length) * 100));
  }
  const tipo = (mime ?? "video/webm").split(";")[0];
  let blob = new Blob(trozos, { type: tipo });
  if (tipo.includes("webm") && duracion) blob = await fixWebmDuration(blob, duracion * 1000, { logger: false }).catch(() => blob);
  const u = URL.createObjectURL(blob);
  cache.set(clave, u);
  return u;
}

export const Reproductor = forwardRef<ControlVideo, Props>(function Reproductor({ partes, mime, duracion, recortes = [], poster, onTiempo, onListo, compacto, auto, lleno }, ref) {
  const v = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [carga, setCarga] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [vel, setVel] = useState(1);
  const clave = partes?.length ? partes.map((u) => u.split("?")[0]).join("|") : "";
  const rec = useRef(recortes);
  useEffect(() => { rec.current = recortes; }, [recortes]);

  useImperativeHandle(ref, () => ({
    ir: (s, reproducir = true) => { const x = v.current; if (!x) return; x.currentTime = Math.max(0, s); if (reproducir) void x.play().catch(() => {}); },
    ahora: () => v.current?.currentTime ?? 0,
    video: () => v.current,
    pausar: () => v.current?.pause(),
  }), []);

  useEffect(() => {
    if (!partes?.length) return;
    const ya = cache.get(clave);
    if (ya) { setSrc(ya); return; }
    let vivo = true;
    videoEntero(partes, mime, duracion, (n) => { if (vivo) setCarga(n); })
      .then((u) => { if (vivo) setSrc(u); }, (e) => { if (vivo) setError((e as Error).message); });
    return () => { vivo = false; };
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps -- los enlaces firmados cambian; lo que cuenta es qué archivos son

  // Saltar los trozos recortados mientras se ve.
  useEffect(() => {
    const x = v.current;
    if (!x || !src) return;
    let raf = 0;
    const mirar = () => {
      const t = x.currentTime;
      const r = rec.current.find((c) => t >= c.a && t < c.b - 0.05);
      if (r) {
        const fin = x.duration && isFinite(x.duration) ? x.duration : duracion ?? Infinity;
        if (r.b >= fin - 0.1) { x.pause(); x.currentTime = Math.max(0, r.a - 0.05); } else x.currentTime = r.b;
      }
      onTiempo?.(x.currentTime);
      if (!x.paused) raf = requestAnimationFrame(mirar);
    };
    const play = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(mirar); };
    x.addEventListener("play", play);
    x.addEventListener("seeked", mirar);
    x.addEventListener("timeupdate", mirar);
    return () => { cancelAnimationFrame(raf); x.removeEventListener("play", play); x.removeEventListener("seeked", mirar); x.removeEventListener("timeupdate", mirar); };
  }, [src, duracion, onTiempo]);

  useEffect(() => { if (v.current) v.current.playbackRate = vel; }, [vel, src]);

  if (!partes) return <div className={"pan-video vacio" + (compacto ? " compacto" : "")}><span className="pan-cargando" aria-hidden /></div>;
  if (!partes.length) return <div className={"pan-video vacio" + (compacto ? " compacto" : "")}>Esta grabación no tiene vídeo.</div>;
  return (
    <div className={"pan-video" + (compacto ? " compacto" : "") + (lleno ? " lleno" : "")}>
      {/* El primer trozo de recorte al principio: empezar ya después. */}
      <video ref={v} src={src ?? undefined} poster={poster ?? undefined} controls playsInline preload="metadata" autoPlay={auto} muted={auto}
        onLoadedMetadata={(e) => { const r = rec.current.find((c) => c.a <= 0.05); if (r) e.currentTarget.currentTime = r.b; onListo?.(); }}
        onError={() => { if (src && String(mime ?? "").includes("webm")) setError("Este vídeo se grabó en formato WebM y este navegador (iPhone/iPad) no lo reproduce. Ábrelo en el ordenador o descárgalo. Las grabaciones nuevas ya salen en MP4 y se ven en el móvil."); }} />
      {!src && !error && <div className="pan-carga"><span className="pan-cargando" aria-hidden /> Cargando el vídeo… {carga}%</div>}
      {error && <div className="pan-carga err">{error}</div>}
      {src && (
        <div className="pan-vel" role="group" aria-label="Velocidad">
          {[1, 1.25, 1.5, 2].map((x) => <button key={x} type="button" className={vel === x ? "on" : ""} onClick={() => setVel(x)}>{x}×</button>)}
        </div>
      )}
    </div>
  );
});
