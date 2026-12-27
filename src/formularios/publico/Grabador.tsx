"use client";
// Grabar vídeo o audio desde el propio formulario (cámara / micrófono del móvil u ordenador).
// Si el navegador no deja grabar, se puede subir un archivo. Al terminar se sube al almacenamiento privado.
import { useEffect, useRef, useState } from "react";

export type Subida = (archivo: Blob, meta: { nombre: string; mime: string; segundos?: number; grabado: boolean }, progreso: (p: number) => void) => Promise<{ archivo: string }>;
type Valor = { archivo: string; nombre?: string } | null;

const TIPOS_VIDEO = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const TIPOS_AUDIO = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"];
const elegirMime = (l: string[]) => (typeof MediaRecorder !== "undefined" ? l.find((t) => MediaRecorder.isTypeSupported?.(t)) : undefined) ?? "";
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const puedeGrabar = () => typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

type Estado =
  | { t: "inicio" } | { t: "permiso" } | { t: "listo" } | { t: "cuenta"; n: number } | { t: "grabando"; desde: number }
  | { t: "revisar"; blob: Blob; url: string; seg: number } | { t: "subiendo"; p: number } | { t: "hecho" } | { t: "error"; msg: string };

export function Grabador({ tipo, segundos = 120, cuenta = 0, valor, onValor, subir, local }: {
  tipo: "video" | "audio"; segundos?: number; /** Cuenta atrás antes de grabar, para colocarse. */ cuenta?: number; valor: Valor; onValor: (v: Valor) => void; subir: Subida; local?: boolean;
}) {
  const [e, setE] = useState<Estado>(valor?.archivo ? { t: "hecho" } : { t: "inicio" });
  const [seg, setSeg] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);
  const vivo = useRef<HTMLVideoElement | null>(null);
  const fichero = useRef<HTMLInputElement | null>(null);
  const nombre = tipo === "video" ? "vídeo" : "audio";

  const parar = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => () => parar(), []);
  useEffect(() => { if (vivo.current && stream.current && (e.t === "listo" || e.t === "cuenta" || e.t === "grabando")) { vivo.current.srcObject = stream.current; vivo.current.play().catch(() => {}); } }, [e.t]);

  // Contador mientras graba; corta solo al llegar al máximo.
  useEffect(() => {
    if (e.t !== "grabando") return;
    const i = setInterval(() => {
      const s = (Date.now() - e.desde) / 1000;
      setSeg(s);
      if (s >= segundos && rec.current?.state === "recording") rec.current.stop();
    }, 250);
    return () => clearInterval(i);
  }, [e, segundos]);

  const abrir = async () => {
    if (!puedeGrabar()) { setE({ t: "error", msg: `Tu navegador no deja grabar ${nombre} aquí. Sube un archivo desde tu ${tipo === "video" ? "galería" : "móvil u ordenador"}.` }); return; }
    setE({ t: "permiso" });
    try {
      stream.current = await navigator.mediaDevices.getUserMedia(tipo === "video"
        ? { video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } }
        : { audio: { echoCancellation: true, noiseSuppression: true } });
      setE({ t: "listo" });
    } catch {
      setE({ t: "error", msg: `No hemos podido usar ${tipo === "video" ? "la cámara" : "el micrófono"} (permiso denegado o en uso). Puedes darle permiso en el navegador y volver a probar, o subir un archivo.` });
    }
  };

  const empezar = () => {
    if (!stream.current) return;
    const mime = elegirMime(tipo === "video" ? TIPOS_VIDEO : TIPOS_AUDIO);
    trozos.current = [];
    const r = new MediaRecorder(stream.current, { ...(mime ? { mimeType: mime } : {}), ...(tipo === "video" ? { videoBitsPerSecond: 1_500_000 } : { audioBitsPerSecond: 96_000 }) });
    const desde = Date.now();
    r.ondataavailable = (ev) => { if (ev.data.size) trozos.current.push(ev.data); };
    r.onstop = () => {
      const blob = new Blob(trozos.current, { type: (r.mimeType || mime || (tipo === "video" ? "video/webm" : "audio/webm")).split(";")[0] });
      parar();
      setE({ t: "revisar", blob, url: URL.createObjectURL(blob), seg: (Date.now() - desde) / 1000 });
    };
    r.start(1000);
    rec.current = r;
    setSeg(0);
    setE({ t: "grabando", desde });
  };

  // La cuenta atrás; al llegar a cero, graba.
  const arranca = useRef(empezar); useEffect(() => { arranca.current = empezar; });
  const quedan = e.t === "cuenta" ? e.n : -1;
  useEffect(() => { if (quedan < 0) return; const i = setTimeout(() => (quedan <= 1 ? arranca.current() : setE({ t: "cuenta", n: quedan - 1 })), 1000); return () => clearTimeout(i); }, [quedan]);

  const usar = async (blob: Blob, meta: { nombre: string; segundos?: number; grabado: boolean }) => {
    if (local) { onValor({ archivo: "vista-previa", nombre: meta.nombre }); setE({ t: "hecho" }); return; }
    setE({ t: "subiendo", p: 0 });
    try {
      const { archivo } = await subir(blob, { ...meta, mime: blob.type }, (p) => setE({ t: "subiendo", p }));
      onValor({ archivo, nombre: meta.nombre });
      setE({ t: "hecho" });
    } catch (err) {
      setE({ t: "error", msg: (err as Error).message || "No se pudo subir. Prueba otra vez." });
    }
  };

  const elegirArchivo = (f: File | undefined) => {
    if (!f) return;
    const ok = tipo === "video" ? f.type.startsWith("video/") : f.type.startsWith("audio/") || /\.(m4a|mp3|wav|ogg|opus|aac)$/i.test(f.name);
    if (!ok) { setE({ t: "error", msg: `Ese archivo no es ${tipo === "video" ? "un vídeo" : "un audio"}.` }); return; }
    usar(f, { nombre: f.name, grabado: false });
  };

  const subirBtn = (
    <>
      <button type="button" className="ff-btn-sec" onClick={() => fichero.current?.click()}>Subir un archivo</button>
      <input ref={fichero} type="file" hidden accept={tipo === "video" ? "video/*" : "audio/*"} onChange={(ev) => elegirArchivo(ev.target.files?.[0])} />
    </>
  );

  return (
    <div className="ff-grab">
      {e.t === "inicio" && (
        <div className="ff-grab-ini">
          <button type="button" className="ff-btn" onClick={abrir}>{tipo === "video" ? "🎥 Grabar vídeo" : "🎙 Grabar audio"}</button>
          {subirBtn}
          <p className="ff-nota">Máximo {mmss(segundos)}. Podrás verlo antes de enviarlo.</p>
        </div>
      )}
      {e.t === "permiso" && <p className="ff-nota">Dale permiso a {tipo === "video" ? "la cámara y el micrófono" : "el micrófono"} en el aviso del navegador…</p>}
      {(e.t === "listo" || e.t === "cuenta" || e.t === "grabando") && (
        <div className="ff-grab-vivo">
          {tipo === "video" ? <div className="ff-vivo"><video ref={vivo} muted playsInline className="ff-video espejo" />{e.t === "cuenta" && <b role="status">{e.n}</b>}</div> : <div className={"ff-onda" + (e.t === "grabando" ? " on" : "")}><span /><span /><span /><span /><span /></div>}
          <div className="ff-grab-bar">
            {e.t === "cuenta" ? <button type="button" className="ff-btn-sec" onClick={() => setE({ t: "listo" })}>Parar la cuenta atrás</button> : e.t === "listo"
              ? <><button type="button" className="ff-btn rec" onClick={() => (cuenta ? setE({ t: "cuenta", n: cuenta }) : empezar())}>● Empezar a grabar</button><button type="button" className="ff-btn-sec" onClick={() => { parar(); setE({ t: "inicio" }); }}>Cancelar</button></>
              : <><span className="ff-rec">● {mmss(seg)} / {mmss(segundos)}</span><button type="button" className="ff-btn" onClick={() => rec.current?.stop()}>■ Parar</button></>}
          </div>
        </div>
      )}
      {e.t === "revisar" && (
        <div className="ff-grab-vivo">
          {tipo === "video" ? <video src={e.url} controls playsInline className="ff-video" /> : <audio src={e.url} controls className="ff-audio" />}
          <div className="ff-grab-bar">
            <button type="button" className="ff-btn" onClick={() => usar(e.blob, { nombre: `${nombre}-grabado`, segundos: Math.round(e.seg), grabado: true })}>Usar este {nombre}</button>
            <button type="button" className="ff-btn-sec" onClick={() => { URL.revokeObjectURL(e.url); abrir(); }}>Volver a grabar</button>
          </div>
        </div>
      )}
      {e.t === "subiendo" && (
        <div className="ff-subiendo"><div className="ff-prog"><i style={{ width: `${Math.round(e.p * 100)}%` }} /></div><p className="ff-nota">Subiendo… {Math.round(e.p * 100)} %. No cierres esta página.</p></div>
      )}
      {e.t === "hecho" && (
        <div className="ff-hecho">
          <span>✓ {tipo === "video" ? "Vídeo" : "Audio"} guardado{valor?.nombre && !valor.nombre.endsWith("-grabado") ? ` (${valor.nombre})` : ""}</span>
          <button type="button" className="ff-btn-sec" onClick={() => { onValor(null); setE({ t: "inicio" }); }}>Cambiar</button>
        </div>
      )}
      {e.t === "error" && (
        <div className="ff-grab-ini">
          <p className="ff-error">{e.msg}</p>
          {puedeGrabar() && <button type="button" className="ff-btn" onClick={abrir}>Probar otra vez</button>}
          {subirBtn}
        </div>
      )}
    </div>
  );
}

/** Subir un archivo cualquiera (tipo «Subir archivo»). */
export function SubirArchivo({ aceptar, mb = 50, valor, onValor, subir, local }: {
  aceptar?: string; mb?: number; valor: Valor; onValor: (v: Valor) => void; subir: Subida; local?: boolean;
}) {
  const [p, setP] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement | null>(null);
  const elegir = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > mb * 1024 * 1024) { setErr(`El archivo pesa más de ${mb} MB.`); return; }
    setErr(null);
    if (local) { onValor({ archivo: "vista-previa", nombre: f.name }); return; }
    setP(0);
    try { const { archivo } = await subir(f, { nombre: f.name, mime: f.type, grabado: false }, setP); onValor({ archivo, nombre: f.name }); }
    catch (e) { setErr((e as Error).message); }
    finally { setP(null); }
  };
  return (
    <div className="ff-grab">
      {p != null ? <div className="ff-subiendo"><div className="ff-prog"><i style={{ width: `${Math.round(p * 100)}%` }} /></div><p className="ff-nota">Subiendo… {Math.round(p * 100)} %</p></div>
        : valor?.archivo ? <div className="ff-hecho"><span>✓ {valor.nombre ?? "Archivo subido"}</span><button type="button" className="ff-btn-sec" onClick={() => onValor(null)}>Cambiar</button></div>
        : <div className="ff-drop" onClick={() => ref.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); elegir(e.dataTransfer.files?.[0]); }}>
            <b>Elige un archivo</b><span>o arrástralo aquí · máximo {mb} MB</span>
          </div>}
      <input ref={ref} type="file" hidden accept={aceptar} onChange={(e) => elegir(e.target.files?.[0])} />
      {err && <p className="ff-error">{err}</p>}
    </div>
  );
}
