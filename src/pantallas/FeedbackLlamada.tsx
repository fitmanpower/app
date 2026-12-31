"use client";
// En la página de una llamada grabada: el feedback que se ha dado sobre ella y el botón para dar uno nuevo, punto a punto (/llamadas/feedbacks/<id>).
// También se puede grabar la pantalla comentándola (Grabaciones de pantalla).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { crearFeedback, feedbacksDe, type Feedback } from "@/llamadas/feedback/datos";
import { duracionTxt, feedbackDeLlamada, type PantallaFila } from "./datos";
import { useGrabador } from "./Grabador";

const dia = (d: string) => new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

export function FeedbackLlamada({ grabacionId, equipo, sobre, con, hay }: {
  grabacionId: string; equipo: { id: string; nombre: string; email: string | null } | null; sobre: string; con: string | null; /** Ya hay grabación que comentar. */ hay: boolean;
}) {
  const { sesion, aviso } = useMarketing();
  const router = useRouter();
  const { abrir, puede, fase } = useGrabador();
  const [fs, setFs] = useState<Feedback[] | null>(null);
  const [vs, setVs] = useState<PantallaFila[]>([]);
  const [creando, setCreando] = useState(false);
  useEffect(() => { feedbacksDe(grabacionId).then(setFs, () => setFs([])); }, [grabacionId]);
  useEffect(() => { if (fase === "cerrado") feedbackDeLlamada(grabacionId).then(setVs, () => {}); }, [grabacionId, fase]);
  const borrador = fs?.find((f) => f.estado === "borrador" && f.user_id === sesion.userId);
  const dar = async () => {
    if (borrador) { router.push(`/llamadas/feedbacks/${borrador.id}`); return; }
    setCreando(true);
    try { router.push(`/llamadas/feedbacks/${await crearFeedback(sesion.empresaId, { id: grabacionId, con }, equipo)}`); }
    catch (e) { aviso((e as Error).message); setCreando(false); }
  };
  const enviados = (fs ?? []).filter((f) => f.estado === "enviado");
  return (
    <section className="crm-sec">
      <h2>🎯 Feedback<span className="sp" />
        {hay && fs && <button className="btn mini primary" disabled={creando} onClick={dar}>{creando ? "Abriendo…" : borrador ? "Seguir con mi borrador" : "Dar feedback"}</button>}
      </h2>
      {!fs ? <p className="m">Cargando…</p> : !enviados.length && !vs.length ? (
        <p className="m">Corrige punto a punto sobre la llamada{equipo ? <>: a <b>{equipo.nombre}</b> le llega el aviso y va directo a cada corrección.</> : "."}</p>
      ) : (
        <div className="pan-feedbacks">
          {enviados.map((f) => (
            <Link key={f.id} href={`/llamadas/feedbacks/${f.id}`}>
              <span aria-hidden>🎯</span>
              <span style={{ flex: 1 }}><b>{f.autor_nombre ?? "—"}</b> <span className="m">· {dia(f.enviado_at ?? f.created_at)} · {f.puntos.length} {f.puntos.length === 1 ? "punto" : "puntos"}</span></span>
              <span className="m">{f.para_nombre ? (f.visto_at ? "✓ Visto" : "Sin ver") : ""}</span>
            </Link>
          ))}
          {vs.map((f) => (
            <Link key={f.id} href={`/grabaciones-pantalla/${f.id}`}>
              <span aria-hidden>🎬</span>
              <span style={{ flex: 1 }}><b>{f.autor_nombre ?? "—"}</b> <span className="m">· {dia(f.created_at)} · {duracionTxt(f.duracion_s)}</span></span>
              <span className="m">{f.estado !== "lista" ? "Transcribiendo…" : f.para_email ? (f.visto_at ? "✓ Visto" : "Sin ver") : ""}</span>
            </Link>
          ))}
        </div>
      )}
      {hay && puede && <button type="button" className="crm-mas" onClick={() => abrir({ tipo: "feedback", grabacionId, paraEquipoId: equipo?.id ?? null, paraEmail: equipo?.email ?? null, paraNombre: equipo?.nombre ?? null, sobre })}>O graba tu pantalla comentándola</button>}
    </section>
  );
}
