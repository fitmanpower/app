"use client";
// Dirección antigua (/marketing/contenido#vista): lleva a la pestaña nueva equivalente.
import { useEffect } from "react";

const VISTAS: Record<string, string> = { hoy: "hoy", planificar: "planificar", calendario: "planificar", perfil: "perfil", resultados: "resultados", panel: "resultados", datos: "datos", tabla: "datos", grokbot: "datos" };

export default function Contenido() {
  useEffect(() => { window.location.replace("/marketing/" + (VISTAS[window.location.hash.slice(1)] ?? "hoy")); }, []);
  return null;
}
