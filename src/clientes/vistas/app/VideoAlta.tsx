"use client";
// Vídeo obligatorio al terminar el alta: se ve dentro de la app y, hasta que llega al final, no se puede seguir.
// Usa la API de YouTube para saber hasta dónde lo ha visto; si salta hacia delante, vuelve a donde iba.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";

export const VIDEO_ALTA = "https://youtu.be/HATddnR_1g0";
const YT = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/;
export const idYoutube = (u?: string) => (u || "").match(YT)?.[1] || "";

let api: Promise<any> | null = null;
function cargarApi(): Promise<any> {
  const w = window as any;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (!api) api = new Promise((ok) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => { prev?.(); ok(w.YT); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return api;
}

export function VideoAlta({ url, visto }: { url: string; visto: () => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const [pct, setPct] = useState(0);
  const [fin, setFin] = useState(false);
  const [suena, setSuena] = useState(false);
  const pl = useRef<any>(null);
  const id = idYoutube(url);
  useEffect(() => {
    if (!id || !caja.current) return;
    let player: any = null, max = 0, vivo = true;
    const hueco = document.createElement("div");
    caja.current.appendChild(hueco);
    const reloj = window.setInterval(() => {
      if (!player?.getCurrentTime) return;
      const t = player.getCurrentTime() || 0, dur = player.getDuration() || 0;
      if (t > max + 2) player.seekTo(max, true); // no se puede adelantar
      else if (t > max) max = t;
      if (dur) setPct(Math.min(100, Math.round((max / dur) * 100)));
    }, 500);
    cargarApi().then((YTApi) => {
      if (!vivo) return;
      player = new YTApi.Player(hueco, {
        host: "https://www.youtube-nocookie.com", videoId: id, width: "100%", height: "100%",
        // Sin controles de YouTube: encima va una capa propia, así nada del reproductor lleva a YouTube.
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1, disablekb: 1, controls: 0, fs: 0, iv_load_policy: 3 },
        events: {
          onReady: () => { pl.current = player; },
          onStateChange: (e: any) => {
            setSuena(e.data === 1 || e.data === 3);
            if (e.data !== 0) return;
            const dur = player.getDuration() || 0;
            if (!dur || max >= dur - 3) { setPct(100); setFin(true); } else player.seekTo(max, true);
          },
        },
      });
    });
    return () => { vivo = false; pl.current = null; window.clearInterval(reloj); try { player?.destroy(); } catch { /* ya no está */ } hueco.remove(); };
  }, [id]);
  if (!id) return null;
  return (
    <div className="valta">
      <p className="alta-intro">Mira este vídeo hasta el final. Te explica cómo funciona todo; cuando termine podrás entrar en tu app.</p>
      <div className="valta-v" ref={caja}>
        <button type="button" className={"valta-tapa" + (suena ? " on" : "")} aria-label={suena ? "Pausar" : "Reproducir"}
          onClick={() => { const p = pl.current; if (!p) return; if (suena) p.pauseVideo(); else p.playVideo(); }}>
          {!suena && <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,.55)" /><path d="M10 8v8l6-4z" fill="#fff" /></svg>}
        </button>
        <button type="button" className="valta-fs" aria-label="Pantalla completa"
          onClick={() => { const el = caja.current; if (!el) return; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.(); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="#fff" strokeWidth="2" /></svg>
        </button>
      </div>
      <div className="valta-bar" aria-label={"Visto " + pct + "%"}><i style={{ width: pct + "%" }} /></div>
      <button className="btn k" type="button" disabled={!fin} onClick={visto} style={{ width: "100%", marginTop: 10 }}>
        {fin ? "Empezar →" : `Termina el vídeo para seguir (${pct}%)`}
      </button>
    </div>
  );
}
