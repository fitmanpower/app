"use client";
// Miniatura del vídeo enlazado a un ejercicio (YouTube, Vimeo, Google Drive o archivo de vídeo).
import { useEffect, useState } from "react";

const YT = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/;
const VIMEO = /vimeo\.com\/(?:video\/)?(\d+)/;
const DRIVE = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([\w-]+)/;
const ARCHIVO = /\.(mp4|mov|webm|m4v)(\?|#|$)/i;

export const esVideo = (u?: string) => !!u && /^https:\/\//.test(u);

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

export function Miniatura({ url, alt, sinVideo, alto }: { url?: string; alt: string; sinVideo: React.ReactNode; alto?: number }) {
  const t = esVideo(url) ? tipo(url!) : {};
  const [vim, setVim] = useState<{ u: string; img: string | null } | null>(null);
  const [fallo, setFallo] = useState("");
  useEffect(() => {
    if (!t.vimeo) return;
    let vivo = true;
    vimeoImg(t.vimeo).then((img) => { if (vivo) setVim({ u: t.vimeo!, img }); });
    return () => { vivo = false; };
  }, [t.vimeo]);
  if (!esVideo(url)) return <>{sinVideo}</>;
  const img = t.img || (vim && vim.u === t.vimeo ? vim.img : null);
  const caja = alto ? { height: alto } : undefined;
  let dentro: React.ReactNode;
  if (t.archivo) dentro = <video src={url + "#t=0.5"} preload="metadata" muted playsInline />;
  // eslint-disable-next-line @next/next/no-img-element
  else if (img && fallo !== img) dentro = <img src={img} alt={alt} loading="lazy" onError={() => setFallo(img)} />;
  else dentro = null;
  return (
    <a className="mini" style={caja} href={url} target="_blank" rel="noopener noreferrer" aria-label={"Ver vídeo: " + alt}>
      {dentro}
      <span className="play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
    </a>
  );
}
