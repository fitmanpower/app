"use client";
// Página que abre una persona del equipo (sin cuenta en la app) para conectar su Google: calendarios y Google Meet.
import { useEffect, useState } from "react";
import { MisConexiones } from "./MisConexiones";

const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-conexiones`;
const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;

export function ConectarGoogle({ token }: { token: string }) {
  const [estado, setEstado] = useState<{ nombre?: string; error?: string } | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    fetch(`${FN}?accion=gcal_estado`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) })
      .then((r) => r.json()).then((j) => { setListo(!!new URLSearchParams(window.location.search).get("conectado")); setEstado(j); }, () => setEstado({ error: "No se pudo cargar" }));
  }, [token]);

  return (
    <div className="rs">
      <header className="rs-top"><img src={LOGO} alt="FitManPower" /></header>
      <main className="rs-main">
        {!estado ? <p className="rs-meta">Cargando…</p> : !estado.nombre ? <p className="rs-err">{estado.error ?? "Este enlace ya no es válido. Pide uno nuevo."}</p> : (
          <div className="rs-fin">
            <h1>{listo ? "✓ Google conectado" : "Conecta tu Google"}</h1>
            <p className="rs-desc">{listo ? `${estado.nombre}, ya está. Revisa abajo dónde se apuntan tus llamadas y qué cuenta como ocupado.`
              : `Hola, ${estado.nombre}. Inicia sesión con tu Google: la agenda solo ofrecerá horas en las que estés libre y cada llamada entrará en tu calendario con su Google Meet.`}</p>
            <MisConexiones token={token} nombrePersona={estado.nombre} />
          </div>
        )}
      </main>
    </div>
  );
}
