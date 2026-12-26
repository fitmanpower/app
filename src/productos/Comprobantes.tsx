"use client";
// Comprobantes de pago: soltar o elegir archivos (sin subirlos todavía) y la lista de los ya guardados. Son privados: se abren con un enlace que caduca.
import { useRef, useState } from "react";
import { noVale, TIPOS_COMPROBANTE, verComprobante, type Comprobante } from "./datos";

export function SoltarComprobante({ archivos, onCambio, guardados = [] }: { archivos: File[]; onCambio: (fs: File[]) => void; /** Los que ya tiene. */ guardados?: Comprobante[] }) {
  const [sobre, setSobre] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const poner = (fs: File[]) => { setError(fs.map(noVale).find(Boolean) ?? null); onCambio([...archivos, ...fs.filter((f) => !noVale(f))]); };
  const conArchivos = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");
  return (
    <div className="cl-ancho">
      <span className="cl-lbl">Comprobante de pago (opcional)</span>
      <button type="button" className={"pr-soltar" + (sobre ? " sobre" : "")} onClick={() => ref.current?.click()}
        onDragOver={(e) => { if (conArchivos(e)) { e.preventDefault(); setSobre(true); } }} onDragLeave={() => setSobre(false)}
        onDrop={(e) => { if (!conArchivos(e)) return; e.preventDefault(); setSobre(false); poner([...e.dataTransfer.files]); }}>
        📎 Arrastra aquí la captura o el PDF, o pulsa para elegirlo
      </button>
      <input ref={ref} type="file" hidden multiple accept={TIPOS_COMPROBANTE} aria-label="Comprobante de pago" onChange={(e) => { poner([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {error && <p className="cl-error" role="alert">{error}</p>}
      {archivos.length > 0 && <ul className="pr-archivos">{archivos.map((f, i) => <li key={i}>{f.name}<button type="button" className="btn mini ghost" aria-label={`Quitar ${f.name}`} onClick={() => onCambio(archivos.filter((_, k) => k !== i))}>✕</button></li>)}</ul>}
      {guardados.length > 0 && <VerComprobantes xs={guardados} />}
    </div>
  );
}

export function VerComprobantes({ xs, onBorrar }: { xs: Comprobante[]; onBorrar?: (c: Comprobante) => void }) {
  const [error, setError] = useState<string | null>(null);
  if (!xs.length) return null;
  return (
    <span className="pr-comps">{xs.map((c) => <span key={c.id}>
      <button type="button" className="fc-link" title={c.nombre} onClick={() => verComprobante(c).then(() => setError(null), (e) => setError((e as Error).message))}>📎 {c.nombre}</button>
      {onBorrar && <button type="button" className="btn mini ghost" aria-label={`Borrar ${c.nombre}`} onClick={() => window.confirm(`¿Borrar el comprobante «${c.nombre}»?`) && onBorrar(c)}>✕</button>}</span>)}
      {error && <small className="cl-error">{error}</small>}</span>
  );
}
