"use client";
// Ventana lateral para escribir por WhatsApp sin salir de la app, desde el número conectado (servidor propio).
// Muestra la conversación que ya hay con ese teléfono y manda por mkt-crm (la misma vía que Conversaciones).
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { nuevaConversacion } from "@/crm/datos";
import { Enlazado } from "./Enlazado";

type Msg = { mid: string; at: string; nos: boolean; texto: string | null; transcripcion?: string | null; adjunto?: { tipo?: string } | null; fallo?: string };

/** Teléfono a como lo guarda WhatsApp (sin +; si son 9 cifras, España). */
export const telWa = (t: string) => {
  let n = t.replace(/\D/g, "").replace(/^00/, "");
  if (n.length === 9) n = "34" + n;
  return n;
};
const hora = (s: string) => new Date(s).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ChatWhatsApp({ empresa, telefono, nombre, onCerrar }: { empresa: string; telefono: string; nombre?: string | null; onCerrar: () => void }) {
  const tel = telWa(telefono);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vivo = true;
    const leer = async () => {
      const { data, error } = await supabase().from("mkt_mensajes").select("mid,at,nos,texto,transcripcion,adjunto")
        .eq("empresa_id", empresa).eq("canal", "WA").like("contacto", "%" + tel.slice(-9)).is("borrado_at", null)
        .order("at", { ascending: false }).limit(80);
      if (!vivo) return;
      if (error) { setErr("No se pudo leer la conversación: " + error.message); setMsgs((x) => x ?? []); return; }
      setMsgs((x) => {
        const nuevos = ((data ?? []) as Msg[]).reverse();
        const pendientes = (x ?? []).filter((m) => m.fallo);
        return [...nuevos, ...pendientes];
      });
    };
    leer();
    const t = setInterval(leer, 6000); // se refresca mientras está abierta
    return () => { vivo = false; clearInterval(t); };
  }, [empresa, tel]);

  useEffect(() => { fin.current?.scrollIntoView({ block: "end" }); }, [msgs?.length]);

  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true); setErr(null);
    try {
      const m = await nuevaConversacion(empresa, tel, t, "setting");
      setMsgs((x) => [...(x ?? []), { mid: m.mid, at: m.at, nos: true, texto: t }]);
      setTexto("");
    } catch (e) {
      setErr((e as Error).message);
    } finally { setEnviando(false); }
  };

  return (
    <div className="frm-panel-fondo frm-chat-fondo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCerrar(); } }}>
      <aside className="frm-chat" role="dialog" aria-label={"WhatsApp con " + (nombre || telefono)}>
        <header>
          <span className="frm-chat-av">{(nombre || "?").trim().charAt(0).toUpperCase()}</span>
          <div><b>{nombre || "Sin nombre"}</b><small>+{tel}</small></div>
          <span className="sp" />
          <button type="button" className="btn mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </header>
        <div className="frm-chat-msgs">
          {msgs === null && <p className="frm-mut">Cargando…</p>}
          {msgs?.length === 0 && <p className="frm-chat-vacio">Aún no habéis hablado por WhatsApp. Escribe abajo y le llegará desde el número conectado en Conexiones.</p>}
          {msgs?.map((m) => (
            <div key={m.mid} className={"frm-burbuja" + (m.nos ? " nos" : "")}>
              {m.texto || m.transcripcion ? <Enlazado texto={(m.texto || m.transcripcion)!} /> : m.adjunto ? `📎 ${m.adjunto.tipo ?? "archivo"}` : "—"}
              <small>{hora(m.at)}</small>
            </div>
          ))}
          <div ref={fin} />
        </div>
        {err && <p className="frm-chat-err">{err}</p>}
        <form className="frm-chat-escribir" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          <textarea rows={2} value={texto} placeholder="Escribe un mensaje" onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }} autoFocus />
          <button type="submit" className="btn primary" disabled={!texto.trim() || enviando}>{enviando ? "…" : "Enviar"}</button>
        </form>
        <small className="frm-chat-pie">Se envía desde el número de WhatsApp conectado (el mismo que en Conversaciones). La conversación completa está en Conversaciones.</small>
      </aside>
    </div>
  );
}
