"use client";
// Dentro de una landing (en un marco), el formulario o calendario avisa de su altura para que no salga barra de desplazamiento.
import { useEffect } from "react";

export function AvisarAltura() {
  useEffect(() => {
    if (window.parent === window) return;
    document.documentElement.classList.add("incrustado");
    document.documentElement.style.background = document.body.style.background = "transparent";
    const avisar = () => window.parent.postMessage({ fmpAltura: document.documentElement.scrollHeight }, window.location.origin);
    const o = new ResizeObserver(avisar);
    o.observe(document.body);
    avisar();
    return () => o.disconnect();
  }, []);
  return null;
}
