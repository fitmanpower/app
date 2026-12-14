"use client";
// Conversación de la persona dentro de la app, como en Instagram: los mensajes guardados salen al instante, los nuevos llegan
// solos (webhook de Meta) y se puede escribir desde aquí. Si la llamada viene de la hoja, también el documento con la conversación.
import { useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { enviarMensaje, escucharMensajes, leerConversaciones, leerMensajes, marcarLeido, type MensajeGuardado } from "../datos";

type Fuente = { k: string; t: string; tipo: "ig" } | { k: string; t: string; tipo: "doc"; url: string };
const diaTxt = (d: string) => new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const hora = (d: string) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
/** Documento de Google en modo vista (se ve dentro de la app si el navegador tiene sesión con acceso). */
const vistaDoc = (u: string) => { const m = u.match(/docs\.google\.com\/document\/d\/([\w-]+)/); return m ? `https://docs.google.com/document/d/${m[1]}/preview` : u; };
const clave = (m: MensajeGuardado) => m.mid || `${m.at}|${m.nos}|${m.texto}`;
/** Une mensajes sin repetir, en orden. */
const unir = (a: MensajeGuardado[], b: MensajeGuardado[]) => {
  const mapa = new Map(a.map((m) => [clave(m), m]));
  for (const m of b) mapa.set(clave(m), { ...mapa.get(clave(m)), ...m });
  return [...mapa.values()].sort((x, y) => x.at.localeCompare(y.at));
};

/** Cuánto queda para poder escribirle (Meta: 24 h desde su último mensaje; hasta 7 días como respuesta del equipo). */
function ventana(ultLead: string | null) {
  if (!ultLead) return { puede: true, txt: "" };
  const h = (Date.now() - Date.parse(ultLead)) / 3600e3;
  if (h <= 24) return { puede: true, txt: `Puedes escribirle durante ${Math.max(1, Math.floor(24 - h))} h más` };
  if (h <= 24 * 7) return { puede: true, txt: `Han pasado más de 24 h: se enviará como respuesta del equipo (quedan ${Math.max(1, Math.floor(7 - h / 24))} días)` };
  return { puede: false, txt: "Han pasado más de 7 días desde su último mensaje: Instagram no deja escribirle hasta que vuelva a escribir" };
}

export function Conversacion({ personaId, tieneIg, docs, alto }: { personaId: string; tieneIg: boolean; docs: { url: string; t: string }[]; alto?: boolean }) {
  const { sesion, editor, aviso } = useMarketing();
  const fuentes: Fuente[] = [
    ...(tieneIg ? [{ k: "ig", t: "Instagram", tipo: "ig" as const }] : []),
    ...docs.map((d, i) => ({ k: "doc" + i, t: d.t, tipo: "doc" as const, url: d.url })),
  ];
  const [sel, setSel] = useState(fuentes[0]?.k ?? "");
  const [msgs, setMsgs] = useState<MensajeGuardado[] | null>(null);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const abajo = useRef<HTMLDivElement>(null);
  const f = fuentes.find((x) => x.k === sel) ?? fuentes[0];

  // 1) lo guardado (al instante), 2) lo de Instagram ahora mismo (por si falta algo), 3) lo que llegue mientras está abierto.
  useEffect(() => {
    if (!tieneIg) return;
    let vivo = true;
    leerMensajes(personaId).then((m) => vivo && setMsgs((x) => unir(x ?? [], m)), () => {});
    leerConversaciones(sesion.empresaId, personaId).then(
      (r) => vivo && setMsgs((x) => unir(x ?? [], r.conversaciones.flatMap((c) => c.mensajes as MensajeGuardado[]))),
      (e) => vivo && setError(e.message));
    marcarLeido(personaId).catch(() => {});
    const parar = escucharMensajes(sesion.empresaId, personaId, (m) => { setMsgs((x) => unir(x ?? [], [m])); if (!m.nos) marcarLeido(personaId).catch(() => {}); });
    return () => { vivo = false; parar(); };
  }, [sesion.empresaId, personaId, tieneIg]);
  useEffect(() => { abajo.current?.scrollIntoView({ block: "end" }); }, [msgs, sel]);

  const ultLead = [...(msgs ?? [])].reverse().find((m) => !m.nos)?.at ?? null;
  const v = ventana(ultLead);
  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    try {
      const m = await enviarMensaje(sesion.empresaId, personaId, t);
      setMsgs((x) => unir(x ?? [], [m]));
      setTexto("");
    } catch (e) { aviso((e as Error).message); }
    setEnviando(false);
  };

  if (!fuentes.length) return <aside className={"crm-chat" + (alto ? " alto" : "")}><div className="crm-chat-cab"><b>Conversación</b></div><p className="crm-vacio">No hay conversación de esta persona.</p></aside>;

  let ultDia = "";
  return (
    <aside className={"crm-chat" + (alto ? " alto" : "")} aria-label="Conversación">
      <div className="crm-chat-cab">
        <b>Conversación</b>
        {fuentes.length > 1 && <select value={f.k} onChange={(e) => setSel(e.target.value)} aria-label="Qué conversación">{fuentes.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select>}
        {f.tipo === "doc" && <a className="btn ghost" href={f.url} target="_blank" rel="noreferrer">Abrir aparte ↗</a>}
      </div>
      {f.tipo === "doc" ? <iframe className="crm-doc" src={vistaDoc(f.url)} title={f.t} /> : (
        <>
          <div className="crm-chat-cuerpo">
            {!msgs?.length && (error ? <p className="crm-vacio">No se pudo leer de Instagram: {error}</p> : !msgs ? <p className="crm-vacio">Cargando la conversación…</p> : <p className="crm-vacio">Instagram no devuelve mensajes de esta conversación.</p>)}
            {msgs?.map((m) => {
              const d = diaTxt(m.at), nuevoDia = d !== ultDia;
              ultDia = d;
              return (
                <div key={clave(m)} style={{ display: "contents" }}>
                  {nuevoDia && <div className="crm-dia">{d}</div>}
                  <div className={"crm-msg" + (m.nos ? " nos" : "")}>
                    {m.story && <span className="x">↩︎ Responde a una story</span>}
                    {m.texto || (m.adjunto ? "" : <i>(sin texto)</i>)}
                    {m.adjunto && (/\.(jpe?g|png|webp|gif)|fbcdn|cdninstagram|lookaside/.test(m.adjunto) ? <img src={m.adjunto} alt="Adjunto" loading="lazy" /> : <a href={m.adjunto} target="_blank" rel="noreferrer">Adjunto ↗</a>)}
                    <span className="h">{m.origen === "app" ? "Desde la app · " : ""}{hora(m.at)}</span>
                  </div>
                </div>
              );
            })}
            <div ref={abajo} />
          </div>
          {editor && (
            <div className="crm-escribir">
              {v.txt && <div className={"crm-ventana" + (v.puede ? "" : " no")}>{v.txt}</div>}
              <div className="crm-escribir-fila">
                <textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={v.puede ? "Escribe un mensaje… (Intro para enviar, Mayús+Intro para salto de línea)" : "No se puede escribir ahora"}
                  disabled={!v.puede || enviando} rows={2} maxLength={1000}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
                <button className="btn primary" onClick={enviar} disabled={!v.puede || enviando || !texto.trim()}>{enviando ? "Enviando…" : "Enviar"}</button>
              </div>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
