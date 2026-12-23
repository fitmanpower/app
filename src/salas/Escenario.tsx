"use client";
// La pantalla de la clase: vídeo sincronizado o directo sin controles y, encima, el comentario destacado.
// La usan la sala pública, la vista previa y el panel de dirigir.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { etiqueta, firma, fuenteDe, type EnPantalla, type Fase } from "./modelo";

type Mando = { play: () => void; silencio: (m: boolean) => void; t: () => number; ir: (s: number) => void; suena: () => boolean; fin: () => boolean; quitar: () => void };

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
async function montarYT(caja: HTMLElement, id: string, segIni?: () => number): Promise<Mando> {
  const YT = await cargarApi(), hueco = document.createElement("div");
  caja.appendChild(hueco);
  return new Promise((ok) => {
    let sincronizado = false;
    const p = new YT.Player(hueco, {
      host: "https://www.youtube-nocookie.com", videoId: id, width: "100%", height: "100%",
      playerVars: { rel: 0, playsinline: 1, disablekb: 1, controls: 0, fs: 0, iv_load_policy: 3, modestbranding: 1 },
      events: {
        onReady: () => ok({
          play: () => p.playVideo(), silencio: (m) => (m ? p.mute() : (p.unMute(), p.setVolume(100))), t: () => p.getCurrentTime?.() || 0,
          ir: (s) => p.seekTo(s, true), suena: () => [1, 3].includes(p.getPlayerState?.()), fin: () => p.getPlayerState?.() === 0, quitar: () => p.destroy(),
        }),
        onStateChange: (ev: { data: number }) => {
          if (ev.data === 1 && segIni && !sincronizado) {
            sincronizado = true;
            const target = Math.max(0, segIni());
            if (Math.abs((p.getCurrentTime?.() || 0) - target) > 3) p.seekTo(target, true);
          }
        },
      },
    });
  });
}
async function montarArchivo(caja: HTMLElement, url: string): Promise<Mando> {
  const v = document.createElement("video");
  v.src = url;
  v.playsInline = true;
  v.preload = "auto";
  v.disablePictureInPicture = true;
  v.setAttribute("controlsList", "nodownload noplaybackrate");
  v.oncontextmenu = (e) => e.preventDefault();
  caja.appendChild(v);
  let pendiente: number | null = null;
  v.addEventListener("loadedmetadata", () => {
    if (pendiente !== null) {
      v.currentTime = Math.min(pendiente, Number.isFinite(v.duration) ? Math.max(0, v.duration - 0.5) : pendiente);
      pendiente = null;
    }
  });
  return {
    play: () => void v.play().catch(() => {}),
    silencio: (m) => { v.muted = m; },
    t: () => v.currentTime,
    ir: (s) => {
      if (v.readyState >= 1) v.currentTime = Math.min(s, Number.isFinite(v.duration) ? Math.max(0, v.duration - 0.5) : s);
      else pendiente = s;
    },
    suena: () => !v.paused && !v.ended,
    fin: () => v.ended,
    quitar: () => { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); },
  };
}

/** seg = segundo de la clase ahora mismo; solo cuenta en el vídeo sincronizado (el directo va a su ritmo). */
function Video({ url, grabado, seg, sinSonido }: { url: string; grabado: boolean; seg: () => number; sinSonido?: boolean }) {
  const caja = useRef<HTMLDivElement>(null), mando = useRef<Mando | null>(null), segRef = useRef(seg);
  const [mudo, setMudo] = useState(!!sinSonido);
  const mudoRef = useRef(!!sinSonido);
  useEffect(() => { segRef.current = seg; });
  useEffect(() => {
    const f = fuenteDe(url), c = caja.current;
    if (!f || !c) return;
    let vivo = true, reloj = 0, desde = 0;
    const callar = (m: boolean) => { mudoRef.current = m; setMudo(m); mando.current?.silencio(m); };
    (f.tipo === "youtube" ? montarYT(c, f.id, grabado ? () => segRef.current() : undefined) : montarArchivo(c, f.url)).then((m) => {
      if (!vivo) { m.quitar(); return; }
      mando.current = m;
      m.silencio(mudoRef.current);
      if (grabado) m.ir(Math.max(0, segRef.current()));
      m.play();
      desde = Date.now();
      reloj = window.setInterval(() => {
        if (m.fin()) return;
        if (!m.suena()) {
          // El móvil no deja arrancar con sonido sin tocar la pantalla: empieza callado y se ofrece activarlo.
          if (Date.now() - desde > 1500 && !mudoRef.current) callar(true);
          m.play();
          return;
        }
        // Si se ha quedado atrás (mala conexión, móvil bloqueado), vuelve al segundo que toca.
        if (grabado && Math.abs(m.t() - segRef.current()) > 4) m.ir(Math.max(0, segRef.current()));
      }, 2000);
    });
    return () => { vivo = false; window.clearInterval(reloj); mando.current?.quitar(); mando.current = null; c.replaceChildren(); };
  }, [url, grabado]);
  const sonido = () => { const m = !mudoRef.current; mudoRef.current = m; setMudo(m); mando.current?.silencio(m); mando.current?.play(); };
  if (!fuenteDe(url)) return <div className="sala-msg">Este enlace de vídeo no vale. Tiene que ser de YouTube o un archivo .mp4.</div>;
  return <>
    <div className="sala-video" ref={caja} />
    <div className="sala-tapa" onContextMenu={(e) => e.preventDefault()} />
    {mudo && !sinSonido && <button type="button" className="sala-sonido" onClick={sonido}>🔊 Activar el sonido</button>}
    <button type="button" className="sala-bt sala-bt-s" onClick={sonido} aria-label={mudo ? "Activar el sonido" : "Quitar el sonido"}>{mudo ? "🔇" : "🔊"}</button>
  </>;
}

export function Comentario({ c, equipo }: { c: EnPantalla; equipo: string }) {
  const n = firma(c, equipo), e = etiqueta(c);
  return (
    <div key={c.id} className={`sala-dest t-${c.tipo}`} role="status">
      {n && c.tipo !== "aviso" && <span className="sala-ini" aria-hidden>{n.slice(0, 1).toUpperCase()}</span>}
      <div>{(n || e) && <p className="sala-dest-q">{n && <b>{n}</b>}{e && e !== n && <span>{e}</span>}</p>}<p className="sala-dest-t">{c.texto}</p></div>
    </div>
  );
}

export function Escenario({ fase, video, directo, seg, destacado, equipo, sinSonido, children }: {
  fase: Fase; video: string | null; directo: string | null; seg: () => number; destacado: EnPantalla | null; equipo: string; sinSonido?: boolean;
  /** Lo que se ve cuando no hay vídeo (cuenta atrás, fin…). */
  children?: React.ReactNode;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [grande, setGrande] = useState(false); // iPhone no deja poner a pantalla completa más que el vídeo solo: se hace con CSS
  const url = fase === "video" ? video : fase === "directo" ? directo : null;
  const enVivo = fase === "directo" || fase === "video";
  const completa = () => {
    const el = caja.current;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (el?.requestFullscreen) el.requestFullscreen().catch(() => setGrande(true));
    else setGrande(!grande);
  };
  return (
    <div className={"sala-esc" + (grande ? " grande" : "")} ref={caja}>
      {url ? <Video key={fase + url} url={url} grabado={fase === "video"} seg={seg} sinSonido={sinSonido} /> : <div className="sala-msg">{children}</div>}
      {enVivo && url && <span className="sala-badge vivo"><i aria-hidden /> En directo</span>}
      {url && <button type="button" className="sala-bt sala-bt-f" onClick={completa} aria-label="Pantalla completa">⛶</button>}
      {destacado && fase !== "fin" && <Comentario key={destacado.id} c={destacado} equipo={equipo} />}
    </div>
  );
}

/** Reproductor de grabación (replay) con controles normales: pausa, barra de tiempo, volumen y pantalla completa. */
export function VideoReplay({ url, poster }: { url: string; poster?: string }) {
  const f = fuenteDe(url);
  if (!f) return <div className="sala-esc replay"><div className="sala-msg"><p>El enlace de la grabación no es válido.</p></div></div>;
  return (
    <div className="sala-esc replay">
      <div className="sala-video">
        {f.tipo === "youtube" ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${f.id}?rel=0&playsinline=1&controls=1&fs=1`}
            title="Grabación de la clase"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <video src={f.url} poster={poster} controls playsInline preload="metadata" />
        )}
      </div>
    </div>
  );
}
