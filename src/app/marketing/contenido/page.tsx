"use client";
// Dirección antigua (/marketing/contenido#vista): lleva a la pestaña nueva equivalente.
import { useEffect } from "react";

const VISTAS: Record<string, string> = { hoy: "hoy", planificar: "planificar", calendario: "planificar", perfil: "perfil", resultados: "contenidos", panel: "contenidos", datos: "contenidos", tabla: "contenidos", grokbot: "contenidos" };

export default function Contenido() {
  useEffect(() => { window.location.replace("/marketing/" + (VISTAS[window.location.hash.slice(1)] ?? "hoy")); }, []);
  return null;
}
