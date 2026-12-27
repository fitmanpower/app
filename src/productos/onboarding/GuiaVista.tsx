"use client";
// Explicación gráfica: una pantalla cada vez, con su imagen y puntos numerados que se pulsan.
import { useState } from "react";
import type { Pantalla } from "./onboarding";

export function ImagenMarcada({ p, sel, onSel }: { p: Pantalla; sel?: number | null; onSel?: (i: number) => void }) {
  return p.imagen ? (
    // eslint-disable-next-line @next/next/no-img-element
    <div className="og-img"><img src={p.imagen} alt={p.titulo} />{p.marcas.map((m, i) => <button key={i} type="button" className={"og-marca" + (sel === i ? " sel" : "")} style={{ left: m.x + "%", top: m.y + "%" }} aria-label={`Punto ${i + 1}: ${m.t}`} onClick={() => onSel?.(i)}>{i + 1}</button>)}</div>) : null;
}
export function GuiaVista({ pantallas, fin }: { pantallas: Pantalla[]; /** Botón en la última. */ fin?: React.ReactNode }) {
  const [i, setI] = useState(0), [sel, setSel] = useState<number | null>(null), p = pantallas[Math.min(i, pantallas.length - 1)];
  if (!p) return <p className="cf-peq">Aún no hay nada que ver aquí.</p>;
  const ir = (n: number) => { setI(n); setSel(null); }, ult = i >= pantallas.length - 1;
  return (
    <div className="og">
      <ImagenMarcada p={p} sel={sel} onSel={setSel} />
      <div className="og-t" aria-live="polite">{p.titulo && <b>{p.titulo}</b>}{p.texto && <p>{p.texto}</p>}
        {!!p.marcas.length && <ol>{p.marcas.map((m, n) => <li key={n} className={sel === n ? "sel" : ""}>{m.t}</li>)}</ol>}</div>
      <div className="og-nav"><button type="button" className="cf-sec" disabled={!i} onClick={() => ir(i - 1)}>‹ Atrás</button><span>{i + 1} de {pantallas.length}</span>{ult ? fin ?? <span /> : <button type="button" className="cf-boton" onClick={() => ir(i + 1)}>Siguiente</button>}</div>
    </div>
  );
}
