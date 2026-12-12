"use client";
// Página que abre un closer (sin cuenta en la app) para conectar su Google Calendar a la agenda.
import { useEffect, useState } from "react";
import { ElegirCalendario } from "./ElegirCalendario";

const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-conexiones`;
const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;

export function ConectarGoogle({ token }: { token: string }) {
  const [estado, setEstado] = useState<{ nombre?: string; email?: string; error?: string; listo?: boolean } | null>(null);
  const [yendo, setYendo] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    fetch(`${FN}?accion=gcal_estado`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) })
      .then((r) => r.json()).then((j) => setEstado({ ...j, error: q.get("error") ?? j.error, listo: !!q.get("conectado") || j.conectado }), () => setEstado({ error: "No se pudo cargar" }));
  }, [token]);

  const conectar = async () => {
    setYendo(true);
    const r = await fetch(`${FN}?accion=gcal_inicio`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, vuelta: window.location.origin + window.location.pathname }) });
    const j = await r.json().catch(() => ({}));
    if (j.url) window.location.href = j.url; else { setEstado({ ...estado, error: j.error ?? "No se pudo iniciar la conexión" }); setYendo(false); }
  };

  return (
    <div className="rs">
      <header className="rs-top"><img src={LOGO} alt="FitManPower" /></header>
      <main className="rs-main">
        {!estado ? <p className="rs-meta">Cargando…</p> : estado.listo ? (
          <div className="rs-fin"><div className="rs-check">✓</div><h1>Google Calendar conectado</h1>
            <p className="rs-desc">{estado.nombre ? `${estado.nombre}, ya` : "Ya"} está todo listo{estado.email ? ` con ${estado.email}` : ""}. Las llamadas que te reserven aparecerán en tu calendario con su enlace de Meet, y no se ofrecerán horas en las que ya estés ocupado. Abajo puedes elegir en qué calendario salen y cuáles cuentan como ocupado.</p>
            <ElegirCalendario token={token} nombrePersona={estado.nombre} /></div>
        ) : (
          <div className="rs-fin">
            <h1>Conecta tu Google Calendar</h1>
            <p className="rs-desc">{estado.nombre ? `Hola, ${estado.nombre}. ` : ""}Así la agenda de FitManPower solo ofrecerá horas en las que estés libre y cada llamada entrará en tu calendario con su Google Meet. Solo se lee si estás ocupado (no el contenido de tus eventos) y se crean los eventos de las llamadas.</p>
            {estado.error && <p className="rs-err">{estado.error}</p>}
            <button type="button" className="rs-ok" disabled={yendo || !estado.nombre} onClick={conectar}>{yendo ? "Abriendo Google…" : "Conectar con Google"}</button>
          </div>
        )}
      </main>
    </div>
  );
}
