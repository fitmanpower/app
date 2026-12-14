"use client";
// Desplegable con casillas para filtrar por varios valores a la vez (vacío = todos).
import { useEffect, useRef } from "react";

export type OpcionFiltro = { k: string; t: string; color?: string | null };

export function FiltroMulti({ todos, opciones, valor, onCambio, etiqueta }: {
  todos: string; opciones: OpcionFiltro[]; valor: string[]; onCambio: (v: string[]) => void; etiqueta: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Se cierra al pulsar fuera.
  useEffect(() => {
    const fuera = (e: MouseEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, []);
  const elegidas = opciones.filter((o) => valor.includes(o.k));
  const texto = !elegidas.length ? todos : elegidas.length === 1 ? elegidas[0].t : `${elegidas[0].t} +${elegidas.length - 1}`;
  const cambiar = (k: string) => onCambio(valor.includes(k) ? valor.filter((x) => x !== k) : [...valor, k]);
  return (
    <details className="fm" ref={ref}>
      <summary className={"gc-sel fm-btn" + (elegidas.length ? " on" : "")} aria-label={etiqueta}>{texto} ▾</summary>
      <div className="fm-menu" role="group" aria-label={etiqueta}>
        {opciones.map((o) => (
          <label key={o.k} className="fm-op">
            <input type="checkbox" checked={valor.includes(o.k)} onChange={() => cambiar(o.k)} />
            {o.color && <i style={{ background: o.color }} />}{o.t}
          </label>
        ))}
        {!!valor.length && <button type="button" className="fm-limpiar" onClick={() => onCambio([])}>Ver todos</button>}
      </div>
    </details>
  );
}
