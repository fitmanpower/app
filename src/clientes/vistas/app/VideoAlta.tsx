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

export function VideoAlta({ url, visto, siguiente }: { url: string; visto: () => void; siguiente?: boolean }) {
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
      <p className="alta-intro">Mira este vídeo hasta el final. Te explica cómo funciona todo; cuando termine podrás seguir.</p>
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
        {fin ? (siguiente ? "Siguiente →" : "Empezar →") : `Termina el vídeo para seguir (${pct}%)`}
      </button>
    </div>
  );
}

const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Tras el vídeo: escribe la frase con las palabras clave y la envía por WhatsApp a su grupo de seguimiento. */
export function FraseAlta({ claves, enviada }: { claves: string; enviada: (texto: string) => void }) {
  const [txt, setTxt] = useState("");
  const lista = claves.split(",").map((x) => x.trim()).filter(Boolean);
  const faltan = lista.filter((w) => !norm(txt).includes(norm(w)));
  const ok = txt.trim().length > 0 && faltan.length === 0;
  const enviar = () => {
    if (!ok) return;
    // WhatsApp se abre con la frase escrita; ella elige su grupo de seguimiento y pulsa enviar.
    window.open("https://wa.me/?text=" + encodeURIComponent(txt.trim()), "_blank", "noopener");
    enviada(txt.trim());
  };
  return (
    <div className="valta">
      <p className="alta-intro">Escribe la frase con las palabras clave que has oído en el vídeo. Al pulsar el botón se abre WhatsApp con tu frase: elige tu <b>grupo de seguimiento</b> y dale a enviar.</p>
      <textarea rows={3} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Escribe aquí tu frase…" style={{ width: "100%" }} />
      {txt.trim() && faltan.length > 0 && <p className="alta-intro" style={{ color: "#c0392b", marginTop: 6 }}>A tu frase le faltan palabras clave del vídeo. Vuelve a escucharlo si lo necesitas.</p>}
      <button className="btn k wa" type="button" disabled={!ok} onClick={enviar} style={{ width: "100%", marginTop: 10 }}>
        <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: 18, height: 18, flex: "none" }}><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.5-.3Z" /></svg>
        Enviar por WhatsApp a tu entrenador
      </button>
    </div>
  );
}
