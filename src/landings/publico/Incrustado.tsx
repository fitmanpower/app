"use client";
// Formulario o calendario de la app dentro de la landing. La página de dentro avisa de su altura (AvisarAltura) y el marco crece.
import { useEffect, useRef, useState } from "react";

export function Incrustado({ src, alto, titulo }: { src: string; alto: number; titulo: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(alto);
  useEffect(() => {
    const f = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== ref.current?.contentWindow) return;
      const a = Number((e.data as { fmpAltura?: number })?.fmpAltura);
      if (a > 100) setH((h0) => (Math.abs(h0 - a) < 3 ? h0 : Math.min(a, 4000)));
    };
    window.addEventListener("message", f);
    return () => window.removeEventListener("message", f);
  }, []);
  return <iframe ref={ref} className="lp-incrustado" src={src} title={titulo} style={{ height: h }} allow="camera; microphone; autoplay; clipboard-write" />;
}
