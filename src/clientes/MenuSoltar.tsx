"use client";
// Al soltar una tarea o un programa en otro día: elegir entre moverlo y duplicarlo. Lo usan el calendario de la clienta y el editor de programas.
import { useEffect, useRef } from "react";
import { Icono } from "./ui";

/** Día (data-dia) bajo el puntero. La barra de un programa tapa varios días, así que no vale con el elemento del evento. */
export const diaEn = (e: React.DragEvent) => document.elementsFromPoint(e.clientX, e.clientY).map((x) => (x as HTMLElement).dataset?.dia).find(Boolean) || "";

export type Modo = "mover" | "duplicar";

export function MenuSoltar({ x, y, titulo, soloDuplicar, elegir, cerrar, apuntar }: {
  x: number; y: number; titulo: string; soloDuplicar?: boolean; elegir: (m: Modo) => void; cerrar: () => void;
  /** Opción bajo el puntero, para enseñar dónde caería. */
  apuntar?: (m: Modo) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector("button")?.focus({ preventScroll: true }); }, []);
  const op = (m: Modo, icono: string, texto: string) => <button type="button" role="menuitem" onMouseEnter={() => apuntar?.(m)} onFocus={() => apuntar?.(m)} onClick={() => elegir(m)}><Icono k={icono} />{texto}</button>;
  const izq = Math.max(8, Math.min(x, window.innerWidth - 208)), arr = Math.max(8, Math.min(y, window.innerHeight - 140));
  return (
    <div className="ms-fondo" onClick={cerrar} onKeyDown={(e) => { if (e.key === "Escape") cerrar(); }}>
      <div ref={ref} className="ms" role="menu" aria-label={titulo} style={{ left: izq, top: arr }} onClick={(e) => e.stopPropagation()}>
        <span>{titulo}</span>
        {!soloDuplicar && op("mover", "right", "Mover aquí")}
        {op("duplicar", "copy", "Duplicar aquí")}
      </div>
    </div>
  );
}
