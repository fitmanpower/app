"use client";
// Piezas de la conversación de WhatsApp: archivos (fotos, audios, vídeos, documentos), resumen con IA y nota de voz.
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { IcoChispa, IcoMicro, IcoPapelera, IcoParar, IcoPausa, IcoPersona, IcoPlay } from "./Iconos";
import { leerResumen, pedirResumen, transcribirAudio, urlArchivo, type MensajeGuardado, type ResumenIA } from "../datos";

/** adjunto = «evo:<instancia>|<tipo>|<nombre>|<segundos>» (llegó por WhatsApp), «meta:<id>|<tipo>|<nombre>» (por la API oficial)
 *  o «st:<ruta>|<tipo>|<nombre>» (ya copiado, o enviado desde la app). */
export const esAdjuntoWa = (a?: string | null) => !!a && /^(evo|st|meta):/.test(a);
/** Textos que pone el servidor cuando el mensaje es solo un archivo: con el archivo a la vista sobran. */
export const esEtiquetaArchivo = (t?: string | null) => !!t && /^(📷 Foto|🎥 Vídeo|🎤 Audio|🎵 Audio|📄 .*|Sticker)$/.test(t);

const mmss = (s: number) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");
const Play = () => <IcoPlay t={26} />;
const Pausa = () => <IcoPausa t={26} />;
/** Barras fijas (como la onda de WhatsApp) sacadas del id del mensaje, para que cada audio tenga la suya. */
function onda(mid: string, n = 34) {
  let h = 0;
  for (const c of mid) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Array.from({ length: n }, () => { h = (h * 1103515245 + 12345) >>> 0; return 0.25 + ((h >>> 8) % 1000) / 1333; });
}

/** Pide el enlace del archivo solo cuando hace falta (y una vez). */
function useArchivo(empresa: string, mid: string, solo: boolean) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const pedido = useRef<Promise<string> | null>(null);
  const cargar = () => {
    if (!pedido.current) {
      setCargando(true); setError("");
      pedido.current = urlArchivo(empresa, mid).then(
        (u) => { setUrl(u); setCargando(false); return u; },
        (e) => { setError((e as Error).message); setCargando(false); pedido.current = null; throw e; });
    }
    return pedido.current;
  };
  useEffect(() => { if (solo) cargar().catch(() => {}); }, [solo]); // eslint-disable-line react-hooks/exhaustive-deps
  return { url, error, cargando, cargar };
}

/** Nota de voz o audio con el aspecto de WhatsApp: botón redondo, onda, tiempo y velocidad. */
function AudioWa({ empresa, mid, segundos, nos, transcripcion, sinIA }: { empresa: string; mid: string; segundos: number; nos?: boolean; transcripcion?: string | null; sinIA?: boolean }) {
  const a = useArchivo(empresa, mid, false);
  const ref = useRef<HTMLAudioElement>(null);
  const [sonando, setSonando] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(segundos);
  const [vel, setVel] = useState(1);
  const [oido, setOido] = useState(false);
  const barras = onda(mid);
  const pulsar = async () => {
    const el = ref.current;
    if (!el) return;
    if (sonando) { el.pause(); return; }
    try {
      if (!a.url) { el.src = await a.cargar(); }
      el.playbackRate = vel;
      await el.play();
    } catch { /* el error se enseña abajo */ }
  };
  const saltar = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current, r = e.currentTarget.getBoundingClientRect();
    if (!el || !a.url || !dur) return;
    el.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur;
  };
  const p = dur ? Math.min(1, t / dur) : 0;
  return (
    <div className={"wa-audio" + (nos ? " nos" : "")}>
      <div className={"wa-audio-ava" + (oido ? " oido" : "")} aria-hidden="true"><IcoPersona t={30} /><span className="wa-audio-mic"><IcoMicro t={15} /></span></div>
      <button type="button" className="wa-audio-play" onClick={pulsar} aria-label={sonando ? "Pausar" : "Escuchar"} disabled={a.cargando}>
        {a.cargando ? <span className="wa-spin" /> : sonando ? <Pausa /> : <Play />}
      </button>
      <div className="wa-audio-centro">
        <div className="wa-onda" onClick={saltar} role="slider" aria-label="Posición" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(t)} tabIndex={-1}>
          {barras.map((h, i) => <i key={i} style={{ height: `${Math.round(h * 100)}%` }} className={i / barras.length < p ? "on" : ""} />)}
          <b style={{ left: `${p * 100}%` }} />
        </div>
        <div className="wa-audio-pie">
          <span>{mmss(sonando || t ? t : dur)}</span>
          {(sonando || t > 0) && <button type="button" className="wa-vel" onClick={() => { const v = vel === 1 ? 1.5 : vel === 1.5 ? 2 : 1; setVel(v); if (ref.current) ref.current.playbackRate = v; }}>{vel}×</button>}
        </div>
        {a.error && <span className="crm-adj-error">No se pudo cargar el audio: {a.error}</span>}
      </div>
      <audio ref={ref} preload="none" onPlay={() => { setSonando(true); setOido(true); }} onPause={() => setSonando(false)}
        onEnded={() => { setSonando(false); setT(0); }} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setDur(e.currentTarget.duration)} />
      {!sinIA && <Transcripcion empresa={empresa} mid={mid} inicial={transcripcion} />}
    </div>
  );
}

/** Texto de la nota de voz debajo del audio (o la frase que resume un vídeo de YouTube/Loom enlazado).
 *  Si aún no está, se pide cuando aparece en pantalla. */
export function Transcripcion({ empresa, mid, inicial, video }: { empresa: string; mid: string; inicial?: string | null; video?: boolean }) {
  const [hecho, setTxt] = useState("");
  const txt = inicial || hecho;
  const [estado, setEstado] = useState<"espera" | "haciendo" | "error">("espera");
  const [abierta, setAbierta] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (txt || !ref.current) return;
    let vivo = true;
    const ob = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      ob.disconnect();
      setEstado("haciendo");
      transcribirAudio(empresa, mid).then((t) => vivo && setTxt(t), () => vivo && setEstado("error"));
    });
    ob.observe(ref.current);
    return () => { vivo = false; ob.disconnect(); };
  }, [empresa, mid, txt]);
  if (txt) {
    const largo = txt.length > 280;
    return (
      <div className={"wa-transcripcion" + (video ? " video" : "")}>
        {largo && !abierta ? txt.slice(0, 260) + "… " : txt}
        {largo && <button type="button" onClick={() => setAbierta(!abierta)}>{abierta ? "Ver menos" : "Leer más"}</button>}
      </div>
    );
  }
  return <div ref={ref} className={"wa-transcripcion vacia" + (video ? " video" : "")}>{estado === "error" ? (video ? "No se pudo resumir el vídeo" : "No se pudo transcribir") : (video ? "Resumiendo el vídeo…" : "Transcribiendo…")}</div>;
}

/** Foto a pantalla completa (clic fuera o Esc para cerrar). */
function VerFoto({ url, alCerrar }: { url: string; alCerrar: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [alCerrar]);
  return (
    <div className="wa-visor" onClick={alCerrar} role="dialog" aria-label="Foto">
      <img src={url} alt="Foto" onClick={(e) => e.stopPropagation()} />
      <a className="wa-visor-bajar" href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Abrir original ↗</a>
    </div>
  );
}

/** sinIA: número en modo prueba, no se transcribe. */
export function AdjuntoWa({ empresa, mid, adjunto, nos, transcripcion, sinIA }: { empresa: string; mid: string; adjunto: string; nos?: boolean; transcripcion?: string | null; sinIA?: boolean }) {
  const [, mime = "", nombre = "", seg = ""] = adjunto.replace(/^(evo|st|meta):/, "").split("|");
  const tipo = mime === "image/webp" && !nombre ? "sticker" : mime.startsWith("image/") ? "img" : mime.startsWith("audio/") ? "audio" : mime.startsWith("video/") ? "video" : "doc";
  if (tipo === "audio") return <AudioWa empresa={empresa} mid={mid} segundos={Number(seg) || 0} nos={nos} transcripcion={transcripcion} sinIA={sinIA} />;
  return <ArchivoWa empresa={empresa} mid={mid} tipo={tipo} nombre={nombre} mime={mime} segundos={Number(seg) || 0} />;
}

function ArchivoWa({ empresa, mid, tipo, nombre, mime, segundos }: { empresa: string; mid: string; tipo: string; nombre: string; mime: string; segundos: number }) {
  // Fotos y stickers se cargan solos; vídeos y documentos al pulsar.
  const a = useArchivo(empresa, mid, tipo === "img" || tipo === "sticker");
  const [grande, setGrande] = useState(false);
  const [verVideo, setVerVideo] = useState(false);
  if (tipo === "img" || tipo === "sticker") {
    if (a.error) return <div className="wa-foto vacia"><span className="crm-adj-error">No se pudo cargar la foto: {a.error}</span></div>;
    if (!a.url) return <div className={"wa-foto vacia" + (tipo === "sticker" ? " sticker" : "")}><span className="wa-spin" /></div>;
    return <>
      <button type="button" className={"wa-foto" + (tipo === "sticker" ? " sticker" : "")} onClick={() => setGrande(true)}><img src={a.url} alt={nombre || "Foto"} loading="lazy" /></button>
      {grande && <VerFoto url={a.url} alCerrar={() => setGrande(false)} />}
    </>;
  }
  if (tipo === "video") {
    if (verVideo && a.url) return <video className="wa-video" controls autoPlay playsInline src={a.url} />;
    return (
      <button type="button" className="wa-video vacio" onClick={() => a.cargar().then(() => setVerVideo(true), () => {})} disabled={a.cargando}>
        <span className="wa-video-play">{a.cargando ? <span className="wa-spin claro" /> : <Play />}</span>
        <span className="wa-video-pie">{segundos ? mmss(segundos) : "Vídeo"}</span>
        {a.error && <span className="crm-adj-error">No se pudo cargar el vídeo: {a.error}</span>}
      </button>
    );
  }
  const ext = (nombre.split(".").pop() || mime.split("/").pop() || "doc").slice(0, 4).toUpperCase();
  return (
    <button type="button" className="wa-doc" disabled={a.cargando} onClick={() => a.cargar().then((u) => window.open(u, "_blank", "noopener"), () => {})}>
      <span className="wa-doc-ico">{ext}</span>
      <span className="wa-doc-txt"><b>{nombre || "Documento"}</b><small>{a.cargando ? "Abriendo…" : a.error ? `No se pudo abrir: ${a.error}` : "Pulsa para abrir"}</small></span>
    </button>
  );
}

const MIN_MENSAJES = 20, CADA = 20;
/** Resumen con IA arriba del chat. Se hace solo cuando hay bastantes mensajes y se rehace cuando hay bastantes nuevos. */
export function ResumenChat({ empresa, persona, grupo, mensajes, orden = 0, alNota }: { empresa: string; persona?: string; grupo?: string; mensajes: number | null; orden?: number; alNota?: (m: MensajeGuardado) => void }) {
  const [r, setR] = useState<ResumenIA | null>(null);
  const [leido, setLeido] = useState(false);
  const [haciendo, setHaciendo] = useState(false);
  const [error, setError] = useState("");
  const pedido = useRef(false);
  useEffect(() => {
    let vivo = true;
    leerResumen(empresa, { persona, grupo }).then((x) => { if (vivo) { setR(x); setLeido(true); } }, () => vivo && setLeido(true));
    return () => { vivo = false; };
  }, [empresa, persona, grupo]);
  // El resumen queda como nota interna fijada arriba del chat (la anterior se desfija).
  const hacer = async () => {
    setHaciendo(true); setError("");
    try { const x = await pedirResumen(empresa, { persona, grupo }); setR(x); if (x.nota) alNota?.(x.nota); } catch (e) { setError((e as Error).message); }
    setHaciendo(false);
  };
  // Botón «Resumir conversación» de la cabecera.
  useEffect(() => {
    if (!orden) return;
    pedido.current = true;
    Promise.resolve().then(hacer);
  }, [orden]); // eslint-disable-line react-hooks/exhaustive-deps
  // Automático: con 20 mensajes o más, si no hay resumen o hay 20 nuevos desde el último.
  useEffect(() => {
    if (!leido || pedido.current || mensajes == null || mensajes < MIN_MENSAJES) return;
    if (r?.resumen_ia && mensajes - (r.resumen_n ?? 0) < CADA) return;
    pedido.current = true;
    Promise.resolve().then(hacer);
  });

  if (!haciendo && !error) return null;
  return (
    <div className="crm-resumen">
      <div className="crm-resumen-cab"><span className="wa-chispa"><IcoChispa t={15} /></span> {haciendo ? "Resumiendo la conversación con IA… quedará como nota fijada" : "No se pudo resumir"}</div>
      {error && <p className="crm-adj-error">{error} <button type="button" className="btn ghost" onClick={hacer}>Reintentar</button></p>}
    </div>
  );
}

/** Texto con formato sencillo (negritas **así** y viñetas «- »), para las notas y el resumen de la IA. */
export function TextoNota({ t }: { t: string }) {
  const negritas = (x: string) => x.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b> : p));
  const bloques: ReactNode[] = [];
  let lista: string[] = [];
  const cerrar = () => { if (lista.length) bloques.push(<ul key={bloques.length}>{lista.map((l, i) => <li key={i}>{negritas(l)}</li>)}</ul>); lista = []; };
  for (const linea of t.split("\n")) {
    const l = linea.trim();
    const v = l.match(/^[-*•]\s+(.*)$/);
    if (v) { lista.push(v[1]); continue; }
    cerrar();
    if (!l) continue;
    const h = l.replace(/^#+\s*/, "");
    if (/^#+\s/.test(l) || /^\*\*[^*]+\*\*:?$/.test(l)) bloques.push(<div key={bloques.length} className="nota-tit">{h.replace(/\*\*/g, "").replace(/:$/, "")}</div>);
    else bloques.push(<p key={bloques.length}>{negritas(l)}</p>);
  }
  cerrar();
  return <div className="nota-md">{bloques}</div>;
}

/** Botón para grabar una nota de voz. Al parar, devuelve el audio. oficial: la API de Meta no admite WebM, se graba en OGG o MP4 (AAC). */
export function Grabadora({ alTerminar, disabled, oficial }: { alTerminar: (b: Blob) => void; disabled?: boolean; oficial?: boolean }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [seg, setSeg] = useState(0);
  const cancelado = useRef(false);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSeg((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [rec]);
  const empezar = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = (oficial ? ["audio/ogg;codecs=opus", "audio/mp4;codecs=mp4a.40.2"] : ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"]).find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      if (oficial && !tipo) { stream.getTracks().forEach((t) => t.stop()); alert("Este navegador no graba en un formato que admita la API oficial de WhatsApp. Actualízalo o usa Chrome, Edge o Firefox."); return; }
      const r = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined);
      const trozos: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && trozos.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); if (!cancelado.current) alTerminar(new Blob(trozos, { type: (r.mimeType || "audio/webm").split(";")[0] })); };
      cancelado.current = false; r.start(); setSeg(0); setRec(r);
    } catch { alert("No se pudo usar el micrófono. Revisa los permisos del navegador."); }
  };
  const parar = () => { rec?.stop(); setRec(null); };
  const cancelar = () => { cancelado.current = true; rec?.stop(); setRec(null); };
  return rec
    ? <>
        <button type="button" className="wa-redondo wa-cancelar" onClick={cancelar} title="Cancelar: no se envía" aria-label="Cancelar la nota de voz"><IcoPapelera t={22} /></button>
        <button type="button" className="wa-redondo grabando" onClick={parar} title="Parar y enviar"><span className="wa-rec-t">{Math.floor(seg / 60)}:{String(seg % 60).padStart(2, "0")}</span><IcoParar /></button>
      </>
    : <button type="button" className="wa-redondo" onClick={empezar} disabled={disabled} title="Grabar nota de voz" aria-label="Grabar nota de voz"><IcoMicro t={24} /></button>;
}
