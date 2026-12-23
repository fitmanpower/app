"use client";
// Abre la grabación de una llamada (vídeo, transcripción y resumen) desde el calendario, la lista, el pipeline o su ficha.
import Link from "next/link";
import { conVideo, type GrabCita } from "../tipos";

export function VerGrabacion({ g, className = "btn mini", style, corto = false }: { g?: GrabCita | null; className?: string; style?: React.CSSProperties; corto?: boolean }) {
  const v = conVideo(g);
  if (!v) return null;
  return (
    <Link href={`/llamadas/grabacion/${v.id}`} target="_blank" className={className} style={style} title="Ver la grabación de la llamada" aria-label="Ver la grabación de la llamada"
      onClick={(e) => e.stopPropagation()}>▶{corto ? "" : " Ver grabación"}</Link>
  );
}
