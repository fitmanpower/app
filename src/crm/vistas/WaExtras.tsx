"use client";
// Piezas de la conversación de WhatsApp: archivos (fotos, audios, vídeos, documentos), resumen con IA y nota de voz.
import { useEffect, useRef, useState } from "react";
import { leerResumen, pedirResumen, urlArchivo, type ResumenIA } from "../datos";

/** adjunto = «evo:<instancia>|<tipo>|<nombre>» (llegó por WhatsApp) o «st:<ruta>|<tipo>|<nombre>» (enviado desde la app). */
export const esAdjuntoWa = (a?: string | null) => !!a && (a.startsWith("evo:") || a.startsWith("st:"));

export function AdjuntoWa({ empresa, mid, adjunto }: { empresa: string; mid: string; adjunto: string }) {
  const [, mime = "", nombre = ""] = adjunto.replace(/^(evo|st):/, "").split("|");
  const tipo = mime.startsWith("image/") ? "img" : mime.startsWith("audio/") ? "audio" : mime.startsWith("video/") ? "video" : "doc";
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const cargar = async () => {
    if (cargando) return;
    setCargando(true); setError("");
    try { setUrl(await urlArchivo(empresa, mid)); } catch (e) { setError((e as Error).message); }
    setCargando(false);
  };
  // Fotos y audios se cargan solos; vídeos y documentos al pulsar.
  useEffect(() => {
    if (tipo !== "img" && tipo !== "audio") return;
    let vivo = true;
    urlArchivo(empresa, mid).then((u) => vivo && setUrl(u), (e) => vivo && setError(e.message));
    return () => { vivo = false; };
  }, [empresa, mid, tipo]);

  if (error) return <span className="crm-adj-error">No se pudo abrir el archivo: {error}</span>;
  if (url && tipo === "img") return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={nombre || "Foto"} loading="lazy" /></a>;
  if (url && tipo === "audio") return <audio controls preload="none" src={url} className="crm-adj-audio" />;
  if (url && tipo === "video") return <video controls preload="metadata" src={url} className="crm-adj-video" />;
  if (url) return <a className="crm-adj-doc" href={url} target="_blank" rel="noreferrer">📄 {nombre || "Documento"} ↗</a>;
  if (tipo === "img" || tipo === "audio") return <span className="crm-adj-cargando">Cargando…</span>;
  return <button type="button" className="crm-adj-doc" onClick={cargar}>{tipo === "video" ? "🎥 Ver vídeo" : `📄 ${nombre || "Abrir documento"}`}{cargando ? " …" : ""}</button>;
}

const MIN_MENSAJES = 20, CADA = 20;
/** Resumen con IA arriba del chat. Se hace solo cuando hay bastantes mensajes y se rehace cuando hay bastantes nuevos. */
export function ResumenChat({ empresa, persona, grupo, mensajes }: { empresa: string; persona?: string; grupo?: string; mensajes: number | null }) {
  const [r, setR] = useState<ResumenIA | null>(null);
  const [leido, setLeido] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [haciendo, setHaciendo] = useState(false);
  const [error, setError] = useState("");
  const pedido = useRef(false);
  useEffect(() => {
    let vivo = true;
    leerResumen(empresa, { persona, grupo }).then((x) => { if (vivo) { setR(x); setLeido(true); } }, () => vivo && setLeido(true));
    return () => { vivo = false; };
  }, [empresa, persona, grupo]);
  const hacer = async () => {
    setHaciendo(true); setError("");
    try { setR(await pedirResumen(empresa, { persona, grupo })); setAbierto(true); } catch (e) { setError((e as Error).message); }
    setHaciendo(false);
  };
  // Automático: con 20 mensajes o más, si no hay resumen o hay 20 nuevos desde el último.
  useEffect(() => {
    if (!leido || pedido.current || mensajes == null || mensajes < MIN_MENSAJES) return;
    if (r?.resumen_ia && mensajes - (r.resumen_n ?? 0) < CADA) return;
    pedido.current = true;
    Promise.resolve().then(hacer);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (!r?.resumen_ia && !haciendo && !error) {
    return (mensajes ?? 0) >= 4 ? <div className="crm-resumen"><button type="button" className="btn ghost" onClick={hacer}>✨ Resumir con IA</button></div> : null;
  }
  return (
    <div className={"crm-resumen" + (abierto ? " abierto" : "")}>
      <button type="button" className="crm-resumen-cab" onClick={() => setAbierto(!abierto)}>
        ✨ Resumen IA{r?.resumen_at ? ` · ${new Date(r.resumen_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}` : ""}{haciendo ? " · actualizando…" : ""}
        <span>{abierto ? "▲" : "▼"}</span>
      </button>
      {abierto && r?.resumen_ia && <div className="crm-resumen-txt">{r.resumen_ia}</div>}
      {abierto && <button type="button" className="btn ghost" disabled={haciendo} onClick={hacer}>{haciendo ? "Resumiendo…" : "Actualizar resumen"}</button>}
      {error && <p className="crm-adj-error">{error}</p>}
    </div>
  );
}

/** Botón para grabar una nota de voz. Al parar, devuelve el audio. */
export function Grabadora({ alTerminar, disabled }: { alTerminar: (b: Blob) => void; disabled?: boolean }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [seg, setSeg] = useState(0);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSeg((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [rec]);
  const empezar = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const r = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined);
      const trozos: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && trozos.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); alTerminar(new Blob(trozos, { type: (r.mimeType || "audio/webm").split(";")[0] })); };
      r.start(); setSeg(0); setRec(r);
    } catch { alert("No se pudo usar el micrófono. Revisa los permisos del navegador."); }
  };
  const parar = () => { rec?.stop(); setRec(null); };
  return rec
    ? <button type="button" className="btn crm-grabando" onClick={parar} title="Parar y enviar">⏹ {Math.floor(seg / 60)}:{String(seg % 60).padStart(2, "0")}</button>
    : <button type="button" className="btn ghost" onClick={empezar} disabled={disabled} title="Grabar nota de voz">🎤</button>;
}
