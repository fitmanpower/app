"use client";
// Vídeos de pantalla enviados a una clienta (en su ficha del Planificador): su historial, también para su coach.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { duracionTxt, leerPantallas, type PantallaFila } from "./datos";

export function VideosCliente({ clienteId }: { clienteId: string }) {
  const { sesion } = useMarketing();
  const [fs, setFs] = useState<PantallaFila[] | null>(null);
  useEffect(() => { leerPantallas(sesion.empresaId, { cliente: clienteId }).then(setFs, () => setFs([])); }, [sesion.empresaId, clienteId]);
  if (!fs?.length) return null;
  return (
    <div style={{ marginBottom: 18 }}>
      <h3 style={{ margin: "0 0 8px" }}>🎬 Vídeos enviados</h3>
      <div className="pan-feedbacks">
        {fs.map((f) => {
          const e = f.enviada?.[f.enviada.length - 1];
          return (
            <Link key={f.id} href={`/grabaciones-pantalla/${f.id}`}>
              <span aria-hidden>🎬</span>
              <span style={{ flex: 1 }}><b>{f.titulo}</b><br /><span className="m">{e ? `${new Date(e.at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · por ${e.por} · ${e.canal === "grupo" ? "grupo de soporte" : "WhatsApp"}` : f.autor_nombre} · {duracionTxt(f.duracion_s)} · 👁 {f.vistas}</span></span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
