"use client";
// Página pública de una grabación de pantalla (/v/<token>): solo si quien la grabó activó el enlace público. Sin entrar en la app.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { mmss, type Linea, type Recorte, type ResumenPantalla } from "./datos";
import { Reproductor, type ControlVideo } from "./Reproductor";
import { Reacciones } from "./Reacciones";

type Datos = { titulo: string; descripcion: string | null; autor: string | null; duracion_s: number | null; recortes: Recorte[]; resumen: ResumenPantalla | null;
  transcripcion: Linea[]; mime: string | null; creada: string; partes: string[]; poster: string | null; comentarios?: ComentarioPublico[] };
type ComentarioPublico = { id: string; nombre: string | null; s: number | null; texto: string; emoji?: string | null; created_at: string };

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

type Pest = "resumen" | "transcripcion" | "comentarios";
const NOMBRE = "fmpNombreComentario";

/** Página del enlace público (/v/<token>): vídeo, descripción, capítulos y, como en la app, resumen, transcripción y comentarios. */
export function PantallaPublica({ token }: { token: string }) {
  const { d, error } = usePublica(token);
  const [ahora, setAhora] = useState(0);
  const [pest, setPest] = useState<Pest>("resumen");
  const [coms, setComs] = useState<ComentarioPublico[] | null>(null);
  const [reaccionando, setReaccionando] = useState(false);
  const ctl = useRef<ControlVideo>(null);
  const onTiempo = useCallback((s: number) => setAhora(s), []);
  const ir = useCallback((s: number) => ctl.current?.ir(s), []);
  if (error) return <div className="pan-publica"><p>{error}</p></div>;
  if (!d) return <div className="pan-publica"><p className="m">Cargando…</p></div>;
  const r = d.resumen;
  const lista = coms ?? d.comentarios ?? [];
  const hayResumen = !!(r?.resumen || r?.puntos?.length || r?.tareas?.length || r?.bien?.length || r?.mejorar?.length);
  const pestanas: [Pest, string][] = [
    ...(hayResumen ? [["resumen", "Resumen"] as [Pest, string]] : []),
    ...(d.transcripcion?.length ? [["transcripcion", "Transcripción"] as [Pest, string]] : []),
    ["comentarios", `Comentarios${lista.length ? ` (${lista.length})` : ""}`],
  ];
  const activa = pestanas.some(([k]) => k === pest) ? pest : pestanas[0][0];
  return (
    <div className="pan-publica">
      <h1 className="pan-titulo">{d.titulo}</h1>
      <p className="m pan-meta">{d.autor ?? "FitManPower"} · {new Date(d.creada).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}</p>
      <div className="pan-cols">
        <div className="pan-izq">
          <Reproductor ref={ctl} partes={d.partes} mime={d.mime} duracion={d.duracion_s} recortes={d.recortes ?? []} poster={d.poster} onTiempo={onTiempo} />
          <Reacciones lista={lista} duracion={d.duracion_s} ir={ir} enviando={reaccionando} onEmoji={async (emoji) => {
            setReaccionando(true);
            let nombre = "";
            try { nombre = localStorage.getItem(NOMBRE) ?? ""; } catch { /* sin almacenamiento */ }
            const { data } = await supabase().functions.invoke(`mkt-pantallas?accion=comentar`, { body: { token, nombre, emoji, s: Math.round(ctl.current?.ahora() ?? 0) } });
            setReaccionando(false);
            if ((data as { comentarios?: ComentarioPublico[] })?.comentarios) setComs((data as { comentarios: ComentarioPublico[] }).comentarios);
          }} />
          {d.descripcion && <p className="pan-desc-pub">{d.descripcion}</p>}
          {!!r?.capitulos?.length && (
            <ul className="pan-caps">
              {r.capitulos.map((c, i) => <li key={i}><button className={ahora >= c.s && ahora < (r.capitulos![i + 1]?.s ?? Infinity) ? "on" : ""} onClick={() => ir(c.s)}><b>{mmss(c.s)}</b> {c.t}</button></li>)}
            </ul>
          )}
        </div>
        <div className="pan-der">
          <nav className="crm-tabs gr-tabs">
            {pestanas.map(([k, t]) => <button key={k} className={"crm-tab" + (activa === k ? " on" : "")} onClick={() => setPest(k)}>{t}</button>)}
          </nav>
          {activa === "resumen" && r && (
            <div className="pan-res">
              {r.resumen && <p>{r.resumen}</p>}
              {!!r.puntos?.length && <><h4>Puntos clave</h4><ul>{r.puntos.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {!!r.bien?.length && <><h4>✅ Lo que está bien</h4><ul>{r.bien.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {!!r.mejorar?.length && <><h4>🎯 Lo que mejorar</h4><ul>{r.mejorar.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {!!r.tareas?.length && <><h4>Tareas</h4><ul>{r.tareas.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
            </div>
          )}
          {activa === "transcripcion" && (
            <div className="gr-trans">
              {d.transcripcion.map((l, i) => {
                const on = ahora >= l.s && ahora < (d.transcripcion[i + 1]?.s ?? Infinity);
                return <button key={i} className={"gr-linea" + (on ? " on" : "")} onClick={() => ir(l.s)}><span className="gr-t">{mmss(l.s)}</span><span>{l.t}</span></button>;
              })}
            </div>
          )}
          {activa === "comentarios" && <ComentariosPublicos token={token} lista={lista} ctl={ctl} ir={ir} onNuevos={setComs} />}
        </div>
      </div>
    </div>
  );
}

function ComentariosPublicos({ token, lista, ctl, ir, onNuevos }: { token: string; lista: ComentarioPublico[]; ctl: React.RefObject<ControlVideo | null>; ir: (s: number) => void; onNuevos: (l: ComentarioPublico[]) => void }) {
  const [nombre, setNombre] = useState(() => { try { return localStorage.getItem(NOMBRE) ?? ""; } catch { return ""; } });
  const [t, setT] = useState("");
  const [conT, setConT] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enviar = async () => {
    if (!t.trim() || !nombre.trim() || enviando) return;
    setEnviando(true); setError(null);
    try { localStorage.setItem(NOMBRE, nombre.trim()); } catch { /* sin almacenamiento */ }
    const { data, error: e } = await supabase().functions.invoke(`mkt-pantallas?accion=comentar`, { body: { token, nombre: nombre.trim(), texto: t.trim(), s: conT ? Math.round(ctl.current?.ahora() ?? 0) : null } });
    setEnviando(false);
    if (e) {
      let msg = "No se pudo enviar el comentario";
      try { const j = await (e as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
      setError(msg); return;
    }
    setT("");
    onNuevos((data as { comentarios: ComentarioPublico[] }).comentarios ?? []);
  };
  return (
    <div className="pan-coms">
      {!lista.length && <p className="m">Aún no hay comentarios. Escribe el tuyo: le llega a quien grabó el vídeo.</p>}
      {lista.map((c) => (
        <div key={c.id} className="pan-com">
          <div><b>{c.nombre ?? "—"}</b> <span className="m">{new Date(c.created_at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
            {c.s != null && <button className="pan-ts" onClick={() => ir(Number(c.s))}>▶ {mmss(Number(c.s))}</button>}</div>
          {c.emoji ? <p><span className="pan-emoji">{c.emoji}</span> <span className="m">reaccionó</span></p> : <p style={{ whiteSpace: "pre-wrap" }}>{c.texto}</p>}
        </div>
      ))}
      <input className="pan-nombre-pub" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre" maxLength={60} aria-label="Tu nombre" />
      <textarea rows={3} value={t} onChange={(e) => setT(e.target.value)} placeholder="Escribe un comentario o una pregunta…" maxLength={2000}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void enviar(); }} />
      {error && <p className="pan-error">{error}</p>}
      <div className="pan-acc">
        <label className="pan-ck"><input type="checkbox" checked={conT} onChange={(e) => setConT(e.target.checked)} /> En el segundo actual del vídeo</label>
        <span className="sp" /><button className="btn mini primary" onClick={enviar} disabled={!t.trim() || !nombre.trim() || enviando}>{enviando ? "Enviando…" : "Comentar"}</button>
      </div>
    </div>
  );
}
