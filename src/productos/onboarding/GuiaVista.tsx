"use client";
// Explicación gráfica: una pantalla cada vez, hecha con sus piezas (bien y mal, imagen con puntos, lista, texto, recuadro).
import { useState } from "react";
import { Dibujo } from "./Dibujo";
import { esHttps, video, type Bloque, type Imagen, type Pantalla } from "./onboarding";

export function Ima({ i, alt = "" }: { i: Imagen; alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return i.url ? <img src={i.url} alt={alt} draggable={false} /> : i.dibujo ? <Dibujo k={i.dibujo} /> : <span className="og-vacia" aria-hidden="true">🖼️</span>;
}
function Imagenes({ b }: { b: Extract<Bloque, { tipo: "imagen" }> }) {
  const [sel, setSel] = useState<number | null>(null);
  return <><div className={"og-img" + (b.movil ? " movil" : "")}><Ima i={b} />{b.marcas.map((m, i) => <button key={i} type="button" className={"og-marca" + (sel === i ? " sel" : "")} style={{ left: m.x + "%", top: m.y + "%" }} aria-label={`Punto ${i + 1}: ${m.t}`} onClick={() => setSel(i)}>{i + 1}</button>)}</div>
    {!!b.marcas.length && <ol className="og-puntos">{b.marcas.map((m, n) => <li key={n} className={sel === n ? "sel" : ""}>{m.t}</li>)}</ol>}</>;
}
/** Un vídeo sin más: el ejemplo de un ejercicio o el de una pantalla intermedia. */
export function Marco({ url, titulo }: { url?: string; titulo: string }) {
  const v = video(url);
  if (!v) return url ? <p><a href={esHttps(url) ? url : undefined} target="_blank" rel="noreferrer">Abrir el vídeo</a></p> : null;
  return <div className="ob-video">{v.tipo === "archivo" ? <video src={v.url + "#t=0.1"} controls playsInline preload="metadata" /> : <iframe src={v.tipo === "youtube" ? `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&playsinline=1` : v.url} title={titulo} allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen />}</div>;
}
const SIGNO = { bien: "✓", mal: "✗" } as const;
export function BloqueVista({ b }: { b: Bloque }) {
  if (b.tipo === "texto") return b.t ? <p className="og-p">{b.t}</p> : null;
  if (b.tipo === "aviso") return <div className={"og-aviso " + b.color}>{b.emoji && <i aria-hidden="true">{b.emoji}</i>}<span>{b.t}</span></div>;
  if (b.tipo === "video") return <Marco url={b.url} titulo="Vídeo" />;
  if (b.tipo === "imagen") return <Imagenes b={b} />;
  if (b.tipo === "lista") return b.estilo === "numeros" ? <ol className="og-lista">{b.items.map((x, i) => <li key={i}><i>{i + 1}</i><span>{x}</span></li>)}</ol> : <ul className="og-lista">{b.items.map((x, i) => <li key={i}><i className={b.estilo} aria-label={b.estilo === "bien" ? "Sí" : "No"}>{SIGNO[b.estilo as "bien"]}</i><span>{x}</span></li>)}</ul>;
  return <div className={"og-comparar n" + Math.min(3, b.items.length)}>{b.items.map((x) => <figure key={x.id} className={x.vale}><div><Ima i={x} />{x.vale && <i aria-label={x.vale === "bien" ? "Bien" : "Mal"}>{SIGNO[x.vale]}</i>}</div>{x.t && <figcaption>{x.t}</figcaption>}</figure>)}</div>;
}
export function GuiaVista({ pantallas, fin, ver }: { pantallas: Pantalla[]; /** Botón en la última. */ fin?: React.ReactNode; /** En el editor: la que se está tocando. */ ver?: number }) {
  const [i, setI] = useState(0), [de, setDe] = useState(ver); if (ver !== de) { setDe(ver); if (ver !== undefined) setI(ver); }
  const n = Math.min(i, pantallas.length - 1), p = pantallas[n];
  if (!p) return <p className="cf-peq">Aún no hay nada que ver aquí.</p>;
  return (
    <div className="og">
      <div key={p.id} className="og-t" aria-live="polite">{p.titulo && <b className="og-tit">{p.titulo}</b>}{p.bloques.map((b) => <BloqueVista key={b.id} b={b} />)}</div>
      <div className="og-nav"><button type="button" className="cf-sec" disabled={!n} onClick={() => setI(n - 1)}>‹ Atrás</button><span>{n + 1} de {pantallas.length}</span>{n >= pantallas.length - 1 ? fin ?? <span /> : <button type="button" className="cf-boton" onClick={() => setI(n + 1)}>Siguiente</button>}</div>
    </div>
  );
}
