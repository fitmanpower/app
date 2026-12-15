"use client";
// Librería › Ejercicios: tarjetas con la portada del vídeo y ficha de edición con vídeo incrustado y etiquetas por categorías.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { FIGP, MUS } from "../../base";
import { uid } from "../../datos";
import { useKit, type Kit } from "../../kit";
import { Pagina } from "../../Marco";
import { Icono, Sel } from "../../ui";
import { embebido, esVideo, Portada, Reproductor, tienePortada } from "../../Miniatura";

export const Figura = ({ m }: { m: string }) => (
  <div className="fig"><svg viewBox="0 0 100 70" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: FIGP[m] || FIGP.Core }} /></div>
);

// Categorías para clasificar ejercicios (se guardan como listas en cada ejercicio).
const CATS: [string, string, string[]][] = [
  ["musculos", "Músculo principal", ["abdominales", "abductores", "aductores", "antebrazo", "bíceps", "cuello", "cuádriceps", "dorsal", "espalda", "flexores de cadera", "gemelo", "glúteo", "hombro", "isquiotibiales", "lumbar", "oblicuos", "pecho", "trapecio", "tríceps"]],
  ["equipamiento", "Equipamiento", ["peso corporal", "barra", "mancuernas", "kettlebell", "polea", "máquina", "banco", "barra de dominadas", "goma elástica", "TRX", "balón medicinal", "fitball", "step", "disco", "cuerda", "landmine"]],
  ["movimiento", "Movimiento", ["empuje horizontal", "empuje vertical", "tracción horizontal", "tracción vertical", "sentadilla", "bisagra de cadera", "zancada", "rotación", "antirrotación", "acarreo", "salto", "carrera"]],
  ["nivel", "Nivel", ["principiante", "intermedio", "avanzado"]],
  ["especialidad", "Especialidad", ["fuerza", "hipertrofia", "potencia", "resistencia", "movilidad", "estiramiento", "pliometría", "cardio", "calentamiento", "readaptación", "embarazo y posparto"]],
  ["mecanica", "Mecánica", ["compuesto", "aislado"]],
  ["articulacion", "Articulación", ["bilateral", "unilateral", "alterno"]],
];
const DE_GRUPO: Record<string, string[]> = { Pecho: ["pecho"], Espalda: ["espalda"], Piernas: ["cuádriceps"], Glúteo: ["glúteo"], Hombro: ["hombro"], Brazos: [], Core: ["abdominales"], Cardio: [] };
const lista = (x: any): string[] => (Array.isArray(x) ? x : x ? [String(x)] : []).filter(Boolean);

/** Valores de una categoría, con valores por defecto sacados del grupo y material de los ejercicios base. */
function valores(e: any, n: string): string[] {
  if (Array.isArray(e[n])) return e[n];
  if (n === "musculos") return DE_GRUPO[e.muscle] || [];
  if (n === "equipamiento") return e.equip ? String(e.equip).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) : [];
  return [];
}
export const etiquetasDe = (e: any) => [...CATS.flatMap(([n]) => valores(e, n)), ...lista(e.etiquetas)];

/** Guarda cambios en un ejercicio; los de la librería base se guardan como personalización propia («of»). */
function guardarEj(k: Kit, e: any, cambios: any) {
  if (e.base) {
    const prev = e.own ? k.S.exercises[e.own] : null;
    k.put("exercises", { ...(prev || {}), id: e.own || uid(), of: e.id, name: e.name, muscle: e.muscle, equip: e.equip, cues: e.cues, ...cambios });
  } else k.put("exercises", { ...k.S.exercises[e.id], ...cambios });
}

/** Reduce una imagen subida a JPEG de 800 px como mucho (se guarda con el ejercicio). */
function reducir(f: File): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onerror = mal;
    r.onload = () => {
      const im = new Image();
      im.onerror = mal;
      im.onload = () => {
        const esc = Math.min(1, 800 / Math.max(im.width, im.height));
        const c = document.createElement("canvas");
        c.width = Math.round(im.width * esc); c.height = Math.round(im.height * esc);
        c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
        ok(c.toDataURL("image/jpeg", 0.8));
      };
      im.src = String(r.result);
    };
    r.readAsDataURL(f);
  });
}

function Chips({ n, l, opts, v0, abierto }: { n: string; l: string; opts: string[]; v0: string[]; abierto?: boolean }) {
  const [v, setV] = useState<string[]>(v0);
  const [nuevo, setNuevo] = useState("");
  const todas = [...new Set([...opts, ...v])];
  const cambia = (x: string) => setV((a) => (a.includes(x) ? a.filter((y) => y !== x) : [...a, x]));
  const libre = n === "etiquetas";
  const anadir = () => { const t = nuevo.trim(); if (t && !v.includes(t)) setV((a) => [...a, t]); setNuevo(""); };
  return (
    <details className="exchips" open={abierto || v.length > 0}>
      <summary>{l}{v.length > 0 && <span className="pill y">{v.length}</span>}</summary>
      {v.map((x) => <input key={x} type="hidden" name={n} value={x} />)}
      <div className="row">
        {todas.map((x) => <button type="button" key={x} className={"chipb" + (v.includes(x) ? " on" : "")} aria-pressed={v.includes(x)} onClick={() => cambia(x)}>{x}</button>)}
        {libre && <span className="row" style={{ gap: 6 }}>
          <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); anadir(); } }} placeholder="Nueva etiqueta" aria-label="Nueva etiqueta" style={{ width: 160 }} />
          <button type="button" className="s" onClick={anadir}><Icono k="plus" />Añadir</button>
        </span>}
        {libre && !todas.length && <span className="muted" style={{ fontSize: 13 }}>Crea tus propias etiquetas para encontrar ejercicios rápido.</span>}
      </div>
    </details>
  );
}

function CuerpoEj({ e, misEtiquetas }: { e: any; misEtiquetas: string[] }) {
  const [modo, setModo] = useState<string>(e.media || (e.imagen && !e.video ? "imagen" : e.video ? "video" : "video"));
  const [url, setUrl] = useState<string>(e.video || "");
  const [img, setImg] = useState<string>(e.imagen || "");
  const [fav, setFav] = useState<boolean>(!!e.fav);
  const [error, setError] = useState("");
  const emb = embebido(url);
  return <>
    <label>Nombre del ejercicio<input name="name" defaultValue={e.name} required placeholder="Ej.: Remo con barra" /></label>
    <button type="button" className="g favb" aria-pressed={fav} onClick={() => setFav(!fav)}><Corazon on={fav} />Marcar como favorito</button>
    <input type="hidden" name="fav" value={fav ? "1" : ""} />
    <fieldset className="exmedia">
      <legend>¿Quieres añadir un vídeo o una imagen?</legend>
      {[["video", "Añadir un enlace de YouTube o Vimeo"], ["imagen", "Subir imagen"], ["nada", "Sin vídeo ni imagen"]].map(([v, l]) =>
        <label key={v} className="radio"><input type="radio" name="media" value={v} checked={modo === v} onChange={() => setModo(v)} />{l}</label>)}
    </fieldset>
    {modo === "video" && <>
      <label>Enlace del vídeo <small>YouTube, Vimeo, Google Drive o archivo .mp4</small>
        <input name="video" type="url" value={url} onChange={(x) => setUrl(x.target.value.trim())} placeholder="https://www.youtube.com/watch?v=…" /></label>
      {esVideo(url) && <div className="exvid">{emb || /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(url) ? <Reproductor url={url} alt={e.name || "Vídeo"} /> : <p className="muted">No reconozco este enlace como vídeo de YouTube, Vimeo o Drive.</p>}</div>}
    </>}
    {modo === "imagen" && <>
      <input type="hidden" name="imagen" value={img} />
      <label>Imagen
        <input type="file" accept="image/*" onChange={async (x) => { const f = x.target.files?.[0]; if (!f) return; try { setImg(await reducir(f)); setError(""); } catch { setError("No se pudo leer la imagen"); } }} /></label>
      {error && <p className="muted">{error}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img && <div className="exvid"><img src={img} alt={e.name || "Imagen del ejercicio"} /></div>}
    </>}
    <label>Instrucciones <small>opcional</small><textarea name="cues" defaultValue={e.cues} rows={4} placeholder="Ej.: pies a la anchura de los hombros, espalda neutra, baja controlando…" /></label>
    <Sel n="muscle" l="Pestaña de la librería" v={e.muscle || "Pecho"} opts={MUS} />
    {CATS.map(([n, l, o], i) => <Chips key={n} n={n} l={l} opts={o} v0={valores(e, n)} abierto={i === 0} />)}
    <Chips n="etiquetas" l="Mis etiquetas" opts={misEtiquetas} v0={lista(e.etiquetas)} />
  </>;
}

export const Corazon = ({ on }: { on?: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill={on ? "#f9b900" : "none"} stroke={on ? "#f9b900" : "currentColor"} strokeWidth={2} aria-hidden="true">
    <path d="M12 21s-7.5-4.6-9.5-9.2C1 8.3 3.2 5 6.6 5c2 0 3.4 1.1 4.1 2.3h.6C12 6.1 13.4 5 15.4 5 18.8 5 21 8.3 19.5 11.8 17.5 16.4 12 21 12 21z" />
  </svg>
);

export function exForm(k: Kit, e0?: any) {
  const isNew = !e0;
  const e = e0 || { muscle: "Pecho" };
  const misEtiquetas = [...new Set(k.d.allEx(true).flatMap((x: any) => lista(x.etiquetas)))].sort();
  k.form({
    titulo: isNew ? "Crear un ejercicio" : "Editar ejercicio",
    ancho: true,
    cuerpo: <CuerpoEj e={e} misEtiquetas={misEtiquetas} />,
    guardar: (_f, fd) => {
      const media = String(fd.get("media") || "nada");
      const c: any = { name: String(fd.get("name") || "").trim(), cues: String(fd.get("cues") || ""), muscle: String(fd.get("muscle") || "Pecho"), fav: !!fd.get("fav"), media };
      for (const [n] of CATS) c[n] = fd.getAll(n).map(String);
      c.etiquetas = fd.getAll("etiquetas").map(String);
      c.equip = c.equipamiento.join(", ");
      c.video = media === "video" ? String(fd.get("video") || "") : "";
      c.imagen = media === "imagen" ? String(fd.get("imagen") || "") : "";
      if (isNew) k.put("exercises", { id: uid(), ...c });
      else guardarEj(k, e, c);
      k.toast("Ejercicio guardado");
    },
    borrar: isNew ? null : e.base ? () => { guardarEj(k, e, { oculto: true }); k.toast("Ejercicio quitado de la librería"); } : () => k.del("exercises", e.id, "Ejercicio"),
  });
}

function Tarjeta({ k, e }: { k: Kit; e: any }) {
  const tags = etiquetasDe(e);
  const abrir = () => exForm(k, e.base ? e : k.S.exercises[e.id]);
  return (
    <div className="exc" role="button" tabIndex={0} onClick={abrir} onKeyDown={(x) => { if (x.key === "Enter") abrir(); }} aria-label={"Editar " + e.name}>
      <div className="exc-fondo">{tienePortada(e) ? <Portada url={e.video} imagen={e.imagen} alt={e.name} /> : <Figura m={e.muscle} />}</div>
      <div className="exc-capa" />
      <span className="exc-autor">{e.autor || (e.base ? "Librería FitManPower" : "Creado por ti")}{esVideo(e.video) && <> · <Icono k="play" style={{ width: 12, height: 12 }} /> vídeo</>}</span>
      <button type="button" className="exc-fav" aria-label={e.fav ? "Quitar de favoritos" : "Marcar como favorito"} aria-pressed={!!e.fav}
        onClick={(x) => { x.stopPropagation(); guardarEj(k, e, { fav: !e.fav }); }}><Corazon on={e.fav} /></button>
      {e.oculto && <span className="exc-oculto">Oculto</span>}
      <div className="exc-pie">
        <h3>{e.name}</h3>
        {tags.length > 0 && <div className="exc-tags">{tags.map((t) => <span key={t}>{t}</span>)}</div>}
      </div>
    </div>
  );
}

export function Ejercicios() {
  const k = useKit();
  const [m, setM] = useState("");
  const [q, setQ] = useState("");
  const [ocultos, setOcultos] = useState(false);
  const [ver, setVer] = useState(60);
  const todos = [...k.d.allEx()].sort((a: any, b: any) => a.name.localeCompare(b.name, "es"));
  const nOcultos = k.d.allEx(true).length - todos.length;
  const base = ocultos ? k.d.allEx(true).filter((e: any) => e.oculto) : todos;
  const f = base.filter((e: any) => (!m || (m === "fav" ? e.fav : e.muscle === m)) && (!q || (e.name + " " + etiquetasDe(e).join(" ")).toLowerCase().includes(q.toLowerCase())));
  return (
    <Pagina sec="libreria" sub="ejercicios">
      <div className="head"><h1>Ejercicios <sup>{todos.length}</sup></h1><button className="p" onClick={() => exForm(k)}><Icono k="plus" />Crear un ejercicio</button></div>
      <div className="tbar">
        <div className="search"><Icono k="search" /><input value={q} onChange={(e) => { setQ(e.target.value); setVer(60); }} placeholder="Busca por nombre, músculo, material o etiqueta…" aria-label="Buscar ejercicio" /></div>
        {nOcultos > 0 && <button className={"s" + (ocultos ? " p" : "")} onClick={() => setOcultos(!ocultos)}>{ocultos ? "Volver a la librería" : `Ocultos (${nOcultos})`}</button>}
      </div>
      <div className="tabs">{["", "fav", ...MUS].map((x) => <button key={x} className={m === x ? "on" : ""} onClick={() => { setM(x); setVer(60); }}>{x === "fav" ? "Favoritos" : x || "Todos"}</button>)}</div>
      {ocultos && <p className="muted">Ejercicios quitados de la librería. Pulsa «Mostrar en la librería» para recuperar uno.</p>}
      <div className="exgrid">{f.slice(0, ver).map((e: any) => ocultos
        ? <div key={e.id} className="exc-wrap"><Tarjeta k={k} e={e} /><button className="s" onClick={() => guardarEj(k, e, { oculto: false })}>Mostrar en la librería</button></div>
        : <Tarjeta key={e.id} k={k} e={e} />)}</div>
      {f.length > ver && <div className="row" style={{ justifyContent: "center", marginTop: 16 }}><button onClick={() => setVer(ver + 60)}>Ver más ({f.length - ver} restantes)</button></div>}
      {!f.length && <p className="muted">{m === "fav" ? "Aún no tienes favoritos: pulsa el corazón de un ejercicio." : "Sin resultados."}</p>}
    </Pagina>
  );
}
