"use client";
// Cuenta atrás: hasta una fecha fija o de X minutos desde que la persona entra (se recuerda en su navegador).
import { useEffect, useState } from "react";

export function Cuenta({ id, modo, fecha, minutos, textoFin }: { id: string; modo: "fecha" | "minutos"; fecha?: string; minutos?: number; textoFin?: string }) {
  const [fin, setFin] = useState<number | null>(null);
  const [ahora, setAhora] = useState(0);
  useEffect(() => {
    let f: number;
    if (modo === "fecha") f = fecha ? new Date(fecha).getTime() : Date.now();
    else {
      const k = "lpCuenta:" + id;
      let ini = 0;
      try { ini = Number(localStorage.getItem(k)) || 0; if (!ini) { ini = Date.now(); localStorage.setItem(k, String(ini)); } } catch { ini = Date.now(); }
      f = ini + (minutos ?? 15) * 60000;
    }
    const t0 = setTimeout(() => { setFin(f); setAhora(Date.now()); }, 0);
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [id, modo, fecha, minutos]);
  const queda = fin == null ? null : Math.max(0, fin - ahora);
  if (queda === 0) return <div className="lp-cuenta-fin">{textoFin || "¡Se acabó el tiempo!"}</div>;
  const s = Math.floor((queda ?? 0) / 1000);
  const partes = [["días", Math.floor(s / 86400)], ["horas", Math.floor(s / 3600) % 24], ["min", Math.floor(s / 60) % 60], ["seg", s % 60]] as const;
  return <div className="lp-cuenta" aria-live="off">
    {partes.filter(([k, v]) => k !== "días" || v > 0).map(([k, v]) => <div key={k}><b>{queda == null ? "--" : String(v).padStart(2, "0")}</b><span>{k}</span></div>)}
  </div>;
}
