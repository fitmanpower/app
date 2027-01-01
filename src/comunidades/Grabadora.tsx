"use client";
import { useEffect, useRef, useState } from "react";

/** Graba una nota de voz con el micrófono (se manda como audio de voz de WhatsApp, no como archivo). */
export function Grabadora({ onListo }: { onListo: (b: Blob | null) => void }) {
  const [grabando, setGrabando] = useState(false);
  const [seg, setSeg] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  useEffect(() => { if (!grabando) return; const t = setInterval(() => setSeg((s) => s + 1), 1000); return () => clearInterval(t); }, [grabando]);
  const empezar = async () => {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    const tipo = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    const r = new MediaRecorder(st, tipo ? { mimeType: tipo } : undefined);
    const trozos: Blob[] = [];
    r.ondataavailable = (e) => trozos.push(e.data);
    r.onstop = () => { st.getTracks().forEach((t) => t.stop()); const b = new Blob(trozos, { type: r.mimeType || "audio/webm" }); setUrl(URL.createObjectURL(b)); onListo(b); };
    r.start(); rec.current = r; setSeg(0); setGrabando(true);
  };
  return (
    <div className="com-fila">
      {!grabando ? <button type="button" className="btn mini" onClick={() => empezar().catch(() => alert("No hay permiso para el micrófono"))}>🎙️ {url ? "Volver a grabar" : "Grabar"}</button>
        : <button type="button" className="btn mini danger" onClick={() => { rec.current?.stop(); setGrabando(false); }}>⏹ Parar ({seg} s)</button>}
      {url && !grabando && <audio src={url} controls />}
      {url && !grabando && <button type="button" className="btn mini ghost" onClick={() => { setUrl(null); onListo(null); }}>Quitar</button>}
    </div>
  );
}
