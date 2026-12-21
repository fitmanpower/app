"use client";
// Página pública de una grabación de pantalla (/v/<token>): solo si quien la grabó activó el enlace público. Sin entrar en la app.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { mmss, type Linea, type Recorte, type ResumenPantalla } from "./datos";
import { Reproductor, type ControlVideo } from "./Reproductor";

type Datos = { titulo: string; descripcion: string | null; autor: string | null; duracion_s: number | null; recortes: Recorte[]; resumen: ResumenPantalla | null;
  transcripcion: Linea[]; mime: string | null; creada: string; partes: string[]; poster: string | null };

export function PantallaPublica({ token }: { token: string }) {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ahora, setAhora] = useState(0);
  const ctl = useRef<ControlVideo>(null);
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
