"use client";
// Qué significa cada color de las llamadas, en un desplegable para no quitar sitio al calendario.
import { useEffect, useRef } from "react";
import { ESTADOS_VISIBLES } from "../logica";
import { TIPOS_CITA } from "../tipos";

export function Leyenda({ calendario = false }: { calendario?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fuera = (e: MouseEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, []);
  return (
    <details className="fm gc-leyenda" ref={ref}>
      <summary className="fm-btn gc-leyenda-btn">🎨 Colores</summary>
      <div className="fm-menu gc-ley">
        <b>Venta: el color es su estado</b>
        <div className="gc-ley-2">{ESTADOS_VISIBLES.map((e) => <span key={e.k} style={{ textDecoration: e.k === "cancelada" ? "line-through" : undefined }}><i style={{ background: e.color }} />{e.t}</span>)}</div>
        <b>El resto: el color es su tipo</b>
        <div className="gc-ley-2">{TIPOS_CITA.filter((t) => t.k !== "leads").map((t) => <span key={t.k}><i style={{ background: t.color }} />{t.i} {t.t}</span>)}</div>
        {calendario && <><b>Además</b>
          <span><b className="gc-rec">▶</b>Abre la grabación</span>
          <span><b className="gc-falta suelta">!</b>Falta algo por rellenar (solo venta)</span>
          <span><i className="gc-ley-bloq" />Bloqueo: ocupado en Google o día cerrado</span></>}
      </div>
    </details>
  );
}
