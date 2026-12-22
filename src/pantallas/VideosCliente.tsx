"use client";
// Vídeos de pantalla enviados a una clienta (ficha del Planificador) o a una conversación (panel de Conversaciones): su historial, también para su coach.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import "./pantallas.css";
import { canalTxt, duracionTxt, leerPantallas, type FiltroPantallas, type PantallaFila } from "./datos";

/** Vídeos enviados a una clienta (ficha del Planificador), a una persona o a un grupo (panel de Conversaciones). */
export function VideosCliente({ clienteId, personaId, grupoJid, compacto }: { clienteId?: string; personaId?: string; grupoJid?: string; compacto?: boolean }) {
  const { sesion } = useMarketing();
  const [fs, setFs] = useState<PantallaFila[] | null>(null);
  useEffect(() => {
    const f: FiltroPantallas = clienteId ? { cliente: clienteId } : personaId ? { persona: personaId } : grupoJid ? { grupo: grupoJid } : {};
    if (!clienteId && !personaId && !grupoJid) return;
    leerPantallas(sesion.empresaId, f).then(setFs, () => setFs([]));
  }, [sesion.empresaId, clienteId, personaId, grupoJid]);
  if (!fs?.length) return null;
  return (
    <div style={{ marginBottom: compacto ? 0 : 18 }}>
      {compacto ? <h3>🎬 Vídeos enviados</h3> : <h3 style={{ margin: "0 0 8px" }}>🎬 Vídeos enviados</h3>}
      <div className="pan-feedbacks">
        {fs.map((f) => {
          const e = f.enviada?.[f.enviada.length - 1];
          return (
            <Link key={f.id} href={`/grabaciones-pantalla/${f.id}`}>
              <span aria-hidden>🎬</span>
              <span style={{ flex: 1 }}><b>{f.titulo}</b><br /><span className="m">{e ? `${new Date(e.at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · por ${e.por} · ${canalTxt(e.canal)}` : f.autor_nombre} · {duracionTxt(f.duracion_s)} · 👁 {f.vistas}</span></span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
