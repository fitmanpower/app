"use client";
// Lo que la app ya rellena sola al cerrar una venta: plegado, con un resumen para ver de un vistazo qué se va a guardar.
import type { ReactNode } from "react";

export function MasDatos({ resumen, abierto, onAbrir, children }: { resumen: (string | false | null | undefined)[]; abierto: boolean; onAbrir: (v: boolean) => void; children: ReactNode }) {
  return (
    <div className="cl-ancho cl-mas">
      <button type="button" aria-expanded={abierto} onClick={() => onAbrir(!abierto)}><b>{abierto ? "▾" : "▸"} Más datos (opcional)</b><small>{resumen.filter(Boolean).join(" · ")}</small></button>
      {abierto && <div className="cl-campos">{children}</div>}
    </div>
  );
}
