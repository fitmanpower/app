"use client";
// Conversación de la persona dentro de la app: Instagram en directo (sin abrir Instagram) y, si la llamada viene de la hoja,
// el documento con la conversación (WhatsApp u otros) incrustado.
import { useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerConversaciones } from "../datos";
import type { Mensaje } from "../tipos";

type Fuente = { k: string; t: string; tipo: "ig" } | { k: string; t: string; tipo: "doc"; url: string };
const diaTxt = (d: string) => new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const hora = (d: string) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
/** Documento de Google en modo vista (se ve dentro de la app si el navegador tiene sesión con acceso). */
const vistaDoc = (u: string) => { const m = u.match(/docs\.google\.com\/document\/d\/([\w-]+)/); return m ? `https://docs.google.com/document/d/${m[1]}/preview` : u; };

export function Conversacion({ personaId, tieneIg, docs }: { personaId: string; tieneIg: boolean; docs: { url: string; t: string }[] }) {
  const { sesion } = useMarketing();
  const fuentes: Fuente[] = [
    ...(tieneIg ? [{ k: "ig", t: "Instagram", tipo: "ig" as const }] : []),
    ...docs.map((d, i) => ({ k: "doc" + i, t: d.t, tipo: "doc" as const, url: d.url })),
  ];
  const [sel, setSel] = useState(fuentes[0]?.k ?? "");
  const [convs, setConvs] = useState<{ conv_id: string; error?: string; mensajes: Mensaje[] }[] | null>(null);
  const [error, setError] = useState("");
  const abajo = useRef<HTMLDivElement>(null);
  const f = fuentes.find((x) => x.k === sel) ?? fuentes[0];

  useEffect(() => {
    if (!tieneIg) return;
    leerConversaciones(sesion.empresaId, personaId).then((r) => setConvs(r.conversaciones), (e) => setError(e.message));
  }, [sesion.empresaId, personaId, tieneIg]);
  useEffect(() => { abajo.current?.scrollIntoView({ block: "end" }); }, [convs, sel]);

  if (!fuentes.length) return <aside className="crm-chat"><div className="crm-chat-cab"><b>Conversación</b></div><p className="crm-vacio">No hay conversación guardada de esta persona.</p></aside>;

  let ultDia = "";
  return (
    <aside className="crm-chat" aria-label="Conversación">
      <div className="crm-chat-cab">
        <b>Conversación</b>
        {fuentes.length > 1 && <select value={f.k} onChange={(e) => setSel(e.target.value)} aria-label="Qué conversación">{fuentes.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select>}
        {f.tipo === "doc" && <a className="btn ghost" href={f.url} target="_blank" rel="noreferrer">Abrir aparte ↗</a>}
      </div>
      {f.tipo === "doc" ? <iframe className="crm-doc" src={vistaDoc(f.url)} title={f.t} /> : (
        <div className="crm-chat-cuerpo">
          {error ? <p className="crm-vacio">No se pudo leer de Instagram: {error}</p> : !convs ? <p className="crm-vacio">Leyendo la conversación de Instagram…</p> : (
            convs.map((c, i) => (
              <div key={c.conv_id} style={{ display: "contents" }}>
                {convs.length > 1 && <div className="crm-conv-sep">Conversación {i + 1}</div>}
                {c.error && <p className="crm-vacio">{c.error}</p>}
                {!c.error && !c.mensajes.length && <p className="crm-vacio">Instagram no devuelve mensajes de esta conversación.</p>}
                {c.mensajes.map((m, j) => {
                  const d = diaTxt(m.at), nuevoDia = d !== ultDia;
                  ultDia = d;
                  return (
                    <div key={j} style={{ display: "contents" }}>
                      {nuevoDia && <div className="crm-dia">{d}</div>}
                      <div className={"crm-msg" + (m.nos ? " nos" : "")}>
                        {m.story && <span className="x">↩︎ Responde a una story</span>}
                        {m.texto || (m.adjunto ? "" : <i>(sin texto)</i>)}
                        {m.adjunto && (/\.(jpe?g|png|webp|gif)|fbcdn|cdninstagram/.test(m.adjunto) ? <img src={m.adjunto} alt="Adjunto" loading="lazy" /> : <a href={m.adjunto} target="_blank" rel="noreferrer">Adjunto ↗</a>)}
                        <span className="h">{hora(m.at)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
          <div ref={abajo} />
        </div>
      )}
    </aside>
  );
}
