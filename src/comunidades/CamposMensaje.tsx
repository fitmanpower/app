"use client";
// Campos de un mensaje (texto, nota de voz, imagen o vídeo), iguales en «Nuevo mensaje» y en los pasos de la secuencia.
import { Grabadora } from "./Grabadora";
import type { TipoEnvio } from "./datos";

export const TIPOS_ENVIO: { k: TipoEnvio; t: string }[] = [
  { k: "texto", t: "💬 Texto" }, { k: "audio", t: "🎤 Nota de voz" }, { k: "imagen", t: "📷 Imagen" }, { k: "video", t: "🎥 Vídeo" },
];

export function CamposMensaje({ tipo, texto, yaHay, filas = 4, onTipo, onTexto, onArchivo }: {
  tipo: TipoEnvio; texto: string; /** Ya tiene un archivo guardado y no se ha elegido otro. */ yaHay: boolean; filas?: number;
  onTipo: (t: TipoEnvio) => void; onTexto: (t: string) => void; onArchivo: (b: Blob | null) => void;
}) {
  return <>
    <div className="com-chips">{TIPOS_ENVIO.map((t) => <button key={t.k} type="button" className={"com-chip" + (tipo === t.k ? " on" : "")} aria-pressed={tipo === t.k} onClick={() => { if (t.k !== tipo) onTipo(t.k); }}>{t.t}</button>)}</div>
    {tipo === "audio" && <Grabadora onListo={onArchivo} />}
    {tipo !== "texto" && <label>{tipo === "audio" ? "o sube un audio" : tipo === "imagen" ? "Imagen" : "Vídeo"}{yaHay && <small className="sis-mut"> (ya hay uno; elige otro para cambiarlo)</small>}
      <input key={tipo} type="file" accept={tipo === "audio" ? "audio/*" : tipo === "imagen" ? "image/*" : "video/*"} onChange={(e) => { const f = e.target.files?.[0]; if (f) onArchivo(f); }} /></label>}
    {tipo === "audio" && <small className="sis-mut">Se manda como nota de voz real de WhatsApp (micrófono azul), no como archivo MP3.</small>}
    <label>{tipo === "texto" ? "Mensaje" : tipo === "audio" ? "Texto después del audio (opcional)" : "Pie (opcional)"}
      <textarea rows={filas} value={texto} onChange={(e) => onTexto(e.target.value)} placeholder={tipo === "texto" ? "Hoy a las 19:00 empieza la clase 1 👉 https://…" : ""} />
    </label>
  </>;
}
