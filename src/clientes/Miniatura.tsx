"use client";
// Miniatura del vídeo enlazado a un ejercicio (YouTube, Vimeo, Google Drive o archivo de vídeo).
import { useEffect, useState } from "react";

const YT = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/;
const VIMEO = /vimeo\.com\/(?:video\/)?(\d+)(?:\/([0-9a-f]{6,}))?/;
const DRIVE = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([\w-]+)/;
const ARCHIVO = /\.(mp4|mov|webm|m4v)(\?|#|$)/i;

export const esVideo = (u?: string) => !!u && /^https:\/\//.test(u);

/** Dirección para ver el vídeo dentro de la app (reproductor incrustado), o null si no se puede incrustar. */
export function embebido(u?: string): string | null {
  if (!esVideo(u)) return null;
  const y = u!.match(YT); if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}?rel=0`;
  const v = u!.match(VIMEO); if (v) return `https://player.vimeo.com/video/${v[1]}${v[2] ? "?h=" + v[2] : ""}`;
  const d = u!.match(DRIVE); if (d) return `https://drive.google.com/file/d/${d[1]}/preview`;
  return null;
}

/** URL de imagen directa si se conoce sin pedir nada; "vimeo" si hay que preguntarla; "archivo" si es un vídeo suelto. */
function tipo(u: string): { img?: string; vimeo?: string; archivo?: boolean } {
  const y = u.match(YT); if (y) return { img: `https://i.ytimg.com/vi/${y[1]}/hqdefault.jpg` };
  const d = u.match(DRIVE); if (d) return { img: `https://drive.google.com/thumbnail?id=${d[1]}&sz=w640` };
  if (VIMEO.test(u)) return { vimeo: u };
  if (ARCHIVO.test(u)) return { archivo: true };
  return {};
}

const cacheVimeo = new Map<string, Promise<string | null>>();
function vimeoImg(u: string) {
  if (!cacheVimeo.has(u)) cacheVimeo.set(u, fetch("https://vimeo.com/api/oembed.json?width=640&url=" + encodeURIComponent(u))
    .then((r) => (r.ok ? r.json() : null)).then((j) => j?.thumbnail_url || null).catch(() => null));
  return cacheVimeo.get(u)!;
}

/** Imagen de portada del vídeo (o el propio archivo de vídeo). Devuelve null si no hay nada que enseñar. */
export function Portada({ url, imagen, alt }: { url?: string; imagen?: string; alt: string }) {
  const t = esVideo(url) ? tipo(url!) : {};
  const [vim, setVim] = useState<{ u: string; img: string | null } | null>(null);
  const [fallo, setFallo] = useState("");
  useEffect(() => {
    if (!t.vimeo) return;
    let vivo = true;
    vimeoImg(t.vimeo).then((img) => { if (vivo) setVim({ u: t.vimeo!, img }); });
    return () => { vivo = false; };
  }, [t.vimeo]);
  const img = imagen || t.img || (vim && vim.u === t.vimeo ? vim.img : null);
  // eslint-disable-next-line @next/next/no-img-element
  if (img && fallo !== img) return <img src={img} alt={alt} loading="lazy" onError={() => setFallo(img)} />;
  if (t.archivo) return <video src={url + "#t=0.5"} preload="metadata" muted playsInline />;
  return null;
}

export const tienePortada = (e: { video?: string; imagen?: string }) => !!e.imagen || esVideo(e.video);

/** Reproductor dentro de la app (sin salir a YouTube/Vimeo). */
export function Reproductor({ url, alt, auto }: { url: string; alt: string; auto?: boolean }) {
  const emb = embebido(url);
  if (emb) return <iframe src={emb + (auto ? (emb.includes("?") ? "&" : "?") + "autoplay=1" : "")} title={alt} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />;
  return <video src={url} controls autoPlay={auto} playsInline />;
}

/** Miniatura que, al pulsarla, reproduce el vídeo ahí mismo. */
export function Miniatura({ url, alt, sinVideo, alto }: { url?: string; alt: string; sinVideo: React.ReactNode; alto?: number }) {
  const [ver, setVer] = useState(false);
  if (!esVideo(url)) return <>{sinVideo}</>;
  if (ver) return <div className="mini on" style={alto ? { height: alto } : undefined}><Reproductor url={url!} alt={alt} auto /></div>;
  return (
    <button type="button" className="mini" style={alto ? { height: alto } : undefined} onClick={(e) => { e.stopPropagation(); setVer(true); }} aria-label={"Ver vídeo: " + alt}>
      <Portada url={url} alt={alt} />
      <span className="play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
    </button>
  );
}
