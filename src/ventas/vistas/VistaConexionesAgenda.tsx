"use client";
// Configuración › Conexiones (como en GHL): el Google Calendar de cada closer y los avisos a Slack.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { enlaceGoogle, leerEquipo } from "../datos";
import type { Persona } from "../logica";

export function VistaConexionesAgenda() {
  const { sesion, aviso } = useMarketing();
  const [lista, setLista] = useState<Persona[] | null>(null);
  useEffect(() => { leerEquipo(sesion.empresaId).then(setLista, (e) => aviso("No se pudo leer el equipo: " + e.message)); }, [sesion.empresaId, aviso]);
  const copiar = async (p: Persona) => {
    try { await navigator.clipboard.writeText(enlaceGoogle(p)); aviso(`Enlace copiado: envíaselo a ${p.nombre}`); }
    catch { window.prompt("Copia este enlace y envíaselo:", enlaceGoogle(p)); }
  };
  if (!lista) return <div className="empty">Cargando…</div>;
  return (
    <div className="gd-card">
      <h3>Calendarios conectados</h3>
      <p className="ge-sub-t">Cada closer conecta su Google Calendar con un enlace (no necesita cuenta en la app). Así no se ofrecen horas en las que ya está ocupado y cada cita entra en su calendario con Google Meet.</p>
      <div className="gc-con">
        {lista.filter((p) => p.activo).map((p) => (
          <div key={p.id} className="gc-con-fila">
            <span className="ge-ini">{p.nombre.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
            <span className="gc-con-n"><b>{p.nombre}</b><small>{p.roles.join(" · ") || "sin rol"}</small></span>
            {p.google?.conectado ? <span className="pill good">✓ Google Calendar · {p.google.email}</span> : <span className="pill warn">Sin conectar</span>}
            <button type="button" className="btn" onClick={() => copiar(p)}>🔗 {p.google?.conectado ? "Enlace para reconectar" : "Copiar enlace para conectar"}</button>
          </div>
        ))}
      </div>
      <h3 style={{ marginTop: 26 }}>Avisos al equipo</h3>
      <p className="ge-sub-t">Cada reserva (y cada lead que hay que settear) llega a Slack.</p>
      <Link className="btn" href="/configuracion/conexiones?h=slack">Configurar Slack</Link>
    </div>
  );
}
