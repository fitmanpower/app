"use client";
// Grabarse comentando un punto: la cara (bolita) y la voz, encima de la llamada parada. Sin cámara, graba solo la voz.
import { useEffect, useRef, useState } from "react";
import { mmss } from "@/crm/grabaciones";

const MIME_V = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1,opus", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const MIME_A = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
const elegir = (l: string[]) => l.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
const guardado = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const TOPE = 300; // 5 min

export const puedeGrabarse = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

export function GrabarPunto({ onListo, onCancelar }: { onListo: (b: Blob, seg: number, audio: boolean) => void; onCancelar: (error?: string) => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const rec = useRef<{ r: MediaRecorder; inicio: number; tirar: boolean } | null>(null);
  const [t, setT] = useState(0);
  const [listo, setListo] = useState(false);
  const [soloVoz, setSoloVoz] = useState(false);
  const fin = useRef({ onListo, onCancelar });
  useEffect(() => { fin.current = { onListo, onCancelar }; });

  useEffect(() => {
    let vivo = true, s: MediaStream | null = null, reloj: ReturnType<typeof setInterval> | undefined;
    // El mismo micrófono y cámara que en el grabador de pantalla (si ya se eligieron).
    const mic = guardado("fmpPanMic"), cam = guardado("fmpPanCam");
    const id = (x: string | null) => (x && x !== "def" && x !== "no" ? { deviceId: { ideal: x } } : {});
    const audio = { ...id(mic), echoCancellation: true, noiseSuppression: true };
    (async () => {
      let voz = false;
      try { s = await navigator.mediaDevices.getUserMedia({ audio, video: { ...id(cam), width: { ideal: 480 }, height: { ideal: 480 } } }); }
      catch { voz = true; s = await navigator.mediaDevices.getUserMedia({ audio }); }
      if (!vivo) { s.getTracks().forEach((k) => k.stop()); return; }
      setSoloVoz(voz);
      if (v.current && !voz) { v.current.srcObject = s; void v.current.play().catch(() => {}); }
      const r = new MediaRecorder(s, { mimeType: elegir(voz ? MIME_A : MIME_V), videoBitsPerSecond: 900_000, audioBitsPerSecond: 64_000 });
      const trozos: Blob[] = [], yo = { r, inicio: Date.now(), tirar: false };
      r.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
      r.onstop = () => {
        s?.getTracks().forEach((k) => k.stop());
        if (yo.tirar) return;
        fin.current.onListo(new Blob(trozos, { type: r.mimeType }), Math.max(1, (Date.now() - yo.inicio) / 1000), voz);
      };
      r.start(1000);
      rec.current = yo;
      setListo(true);
      reloj = setInterval(() => { const x = (Date.now() - yo.inicio) / 1000; setT(Math.floor(x)); if (x >= TOPE && r.state === "recording") r.stop(); }, 250);
    })().catch(() => { if (vivo) fin.current.onCancelar("No se pudo abrir el micrófono (¿permiso del navegador?)"); });
    return () => {
      vivo = false; clearInterval(reloj);
      const x = rec.current;
      if (x && x.r.state !== "inactive") { x.tirar = true; x.r.stop(); }
      s?.getTracks().forEach((k) => k.stop());
    };
  }, []);

  return (
    <div className="fb-grabar">
      <div className="fb-bolita">{soloVoz ? <span className="fb-voz" aria-label="Solo voz">🎙️</span> : <video ref={v} muted playsInline />}</div>
      <div className="fb-grabar-pie">
        <span className="fb-rec" aria-hidden /><b>{listo ? mmss(t) : "Abriendo…"}</b>
        <button type="button" className="btn mini primary" disabled={!listo} onClick={() => { const x = rec.current; if (x?.r.state === "recording") x.r.stop(); }}>✓ Listo</button>
        <button type="button" className="btn mini" onClick={() => onCancelar()}>Cancelar</button>
      </div>
    </div>
  );
}
