"use client";
// Página pública de una grabación de pantalla (/v/<token>): solo si quien la grabó activó el enlace público. Sin entrar en la app.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { mmss, type Linea, type Recorte, type ResumenPantalla } from "./datos";
import { Reproductor, type ControlVideo } from "./Reproductor";

type Datos = { titulo: string; descripcion: string | null; autor: string | null; duracion_s: number | null; recortes: Recorte[]; resumen: ResumenPantalla | null;
  transcripcion: Linea[]; mime: string | null; creada: string; partes: string[]; poster: string | null };

/** Datos públicos de la grabación (enlaces firmados de sus trozos), por su token. */
function usePublica(token: string) {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    supabase().functions.invoke(`mkt-pantallas?accion=publica`, { body: { token } }).then(async ({ data, error: e }) => {
      if (e) {
        let msg = "Este vídeo no existe o ya no se comparte";
        try { const j = await (e as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
        setError(msg); return;
      }
      setD(data as Datos);
    });
  }, [token]);
  return { d, error };
}

/**
 * Reproductor solo (/e/<token>), para meterlo en un iframe en cualquier página: landings, webs externas, Notion…
 * Avisa a la página que lo contiene del segundo que va viendo ({fmp: "pantalla", s, d}) para medir y lanzar automatizaciones.
 */
export function PantallaIncrustada({ token, auto }: { token: string; auto?: boolean }) {
  const { d, error } = usePublica(token);
  const ultimo = useRef(-1);
  const onTiempo = useCallback((s: number) => {
    const n = Math.floor(s);
    if (n === ultimo.current || window.parent === window) return;
    ultimo.current = n;
    window.parent.postMessage({ fmp: "pantalla", token, s, d: d?.duracion_s ?? undefined }, "*");
  }, [token, d?.duracion_s]);
  if (error) return <div className="pan-incrustado msg">{error}</div>;
  if (!d) return <div className="pan-incrustado msg"><span className="pan-cargando" aria-hidden /></div>;
  return (
    <div className="pan-incrustado">
      <Reproductor partes={d.partes} mime={d.mime} duracion={d.duracion_s} recortes={d.recortes ?? []} poster={d.poster} onTiempo={onTiempo} auto={auto} lleno />
    </div>
  );
}

export function PantallaPublica({ token }: { token: string }) {
  const { d, error } = usePublica(token);
  const [ahora, setAhora] = useState(0);
  const ctl = useRef<ControlVideo>(null);
  const onTiempo = useCallback((s: number) => setAhora(s), []);
  if (error) return <div className="pan-publica"><p>{error}</p></div>;
  if (!d) return <div className="pan-publica"><p className="m">Cargando…</p></div>;
  const r = d.resumen;
  return (
    <div className="pan-publica">
      <h1 className="pan-titulo">{d.titulo}</h1>
      <p className="m pan-meta">{d.autor ?? "FitManPower"} · {new Date(d.creada).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}</p>
      <Reproductor ref={ctl} partes={d.partes} mime={d.mime} duracion={d.duracion_s} recortes={d.recortes ?? []} poster={d.poster} onTiempo={onTiempo} />
      {d.descripcion && <p style={{ whiteSpace: "pre-wrap" }}>{d.descripcion}</p>}
      {!!r?.capitulos?.length && (
        <ul className="pan-caps">
          {r.capitulos.map((c, i) => <li key={i}><button className={ahora >= c.s && ahora < (r.capitulos![i + 1]?.s ?? Infinity) ? "on" : ""} onClick={() => ctl.current?.ir(c.s)}><b>{mmss(c.s)}</b> {c.t}</button></li>)}
        </ul>
      )}
      {r?.resumen && <div className="pan-res"><h3>Resumen</h3><p>{r.resumen}</p></div>}
      {!!d.transcripcion?.length && (
        <details style={{ marginTop: 14 }}><summary><b>Transcripción</b></summary>
          <div className="gr-trans" style={{ maxHeight: 420 }}>
            {d.transcripcion.map((l, i) => <button key={i} className="gr-linea" onClick={() => ctl.current?.ir(l.s)}><span className="gr-t">{mmss(l.s)}</span><span>{l.t}</span></button>)}
          </div>
        </details>
      )}
    </div>
  );
}
