"use client";
// En la página de una llamada grabada: los vídeos de feedback que se han grabado sobre ella y el botón para grabar uno nuevo
// (le llega a quien hizo la llamada: aviso en el menú y email).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { duracionTxt, feedbackDeLlamada, type PantallaFila } from "./datos";
import { useGrabador } from "./Grabador";

export function FeedbackLlamada({ grabacionId, equipo, sobre }: { grabacionId: string; equipo: { id: string; nombre: string; email: string | null } | null; sobre: string }) {
  const { sesion } = useMarketing();
  const { abrir, puede, fase } = useGrabador();
  const [fs, setFs] = useState<PantallaFila[] | null>(null);
  useEffect(() => { if (fase === "cerrado") feedbackDeLlamada(grabacionId).then(setFs, () => setFs([])); }, [grabacionId, fase]);
  if (!sesion.apartados.includes("pantallas")) return null;
  return (
    <section className="crm-sec">
      <h2>💬 Feedback en vídeo<span className="sp" />
        {puede && <button className="btn mini primary" onClick={() => abrir({ tipo: "feedback", grabacionId, paraEquipoId: equipo?.id ?? null, paraEmail: equipo?.email ?? null, paraNombre: equipo?.nombre ?? null, sobre })}>⏺ Grabar feedback</button>}
      </h2>
      {!fs ? <p className="m">Cargando…</p> : !fs.length ? (
        <p className="m">Graba tu pantalla mientras pones la llamada y comentas lo que ves{equipo ? <>: le llegará a <b>{equipo.nombre}</b>.</> : "."}</p>
      ) : (
        <div className="pan-feedbacks">
          {fs.map((f) => (
            <Link key={f.id} href={`/grabaciones-pantalla/${f.id}`}>
              <span aria-hidden>🎬</span>
              <span style={{ flex: 1 }}><b>{f.autor_nombre ?? "—"}</b> <span className="m">· {new Date(f.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · {duracionTxt(f.duracion_s)}</span>
                {f.resumen?.resumen && <><br /><span className="m">{f.resumen.resumen.slice(0, 140)}</span></>}</span>
              <span className="m">{f.estado !== "lista" ? "Transcribiendo…" : f.para_email ? (f.visto_at ? "✓ Visto" : "Sin ver") : ""}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
