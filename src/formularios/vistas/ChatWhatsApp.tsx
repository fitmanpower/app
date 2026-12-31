"use client";
// Ventana lateral para escribir por WhatsApp sin salir de la app, desde el número conectado (servidor propio).
// Si ese teléfono ya tiene ficha en el CRM se abre el chat completo de Conversaciones (audios, archivos, responder a un mensaje,
// reacciones, notas, resumen…). Si aún no habéis hablado, se escribe el primer mensaje aquí y en cuanto sale pasa al chat completo.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { nuevaConversacion, pedirFotos, type FiltroNumeros, type UsoEnvio } from "@/crm/datos";
import { Conversacion } from "@/crm/vistas/Conversacion";
import type { Reunion } from "@/ventas/reunion";
import { FranjaReunion } from "@/ventas/vistas/EnlaceReunion";
import { Enlazado } from "./Enlazado";
import { leerConversacionesTel, tel9De, type ConvTel } from "../datos";
import { porContestar } from "./SinContestar";

type Msg = { mid: string; at: string; nos: boolean; texto: string | null; transcripcion?: string | null; adjunto?: { tipo?: string } | null; fallo?: string };

/** Teléfono a como lo guarda WhatsApp (sin +; si son 9 cifras, España). */
export const telWa = (t: string) => {
  let n = t.replace(/\D/g, "").replace(/^00/, "");
  if (n.length === 9) n = "34" + n;
  return n;
};
const hora = (s: string) => new Date(s).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ChatWhatsApp({ empresa, telefono, nombre, conv, onCerrar, uso = "setting", filtroNum, verSetter, reunion, onNoContestar, textoInicial }: { empresa: string; telefono: string; nombre?: string | null;
  /** Desde qué apartado se escribe: elige el número (Closer = el número del closer). */ uso?: UsoEnvio; filtroNum?: FiltroNumeros; /** Ver también lo que habló antes el setter (otro fondo). */ verSetter?: boolean;
  /** Ficha del CRM de ese teléfono, si ya se conoce (la lista de respuestas la tiene). */ conv?: ConvTel | null;
  /** Su llamada agendada: arriba del chat sale cuándo es y el botón para entrar. */ reunion?: Reunion | null; onCerrar: () => void;
  /** Quita el aviso de «por contestar» (sale arriba si lo último lo escribió el lead). */ onNoContestar?: (pid: string) => void;
  /** Mensaje ya escrito al abrir (sin enviar). */ textoInicial?: string }) {
  const tel = telWa(telefono);
  const [persona, setPersona] = useState<ConvTel | null | undefined>(conv ?? undefined);
  const [sinAviso, setSinAviso] = useState(false);
  useEffect(() => {
    if (conv) return;
    let vivo = true;
    leerConversacionesTel(empresa, [telefono]).then((m) => vivo && setPersona(m.get(tel9De(telefono) ?? "") ?? null), () => vivo && setPersona(null));
    return () => { vivo = false; };
  }, [empresa, telefono, conv]);
  // Foto de perfil de WhatsApp: el servidor la pide si no hay o tiene más de 3 días (los enlaces caducan).
  const pid = persona?.id;
  const fotoAt = persona?.foto_at ?? null;
  useEffect(() => {
    if (!pid || (fotoAt && Date.now() - Date.parse(fotoAt) < 3 * 864e5)) return;
    let vivo = true;
    pedirFotos(empresa, [pid], []).then((r) => { if (vivo && pid in (r.personas ?? {})) setPersona((p) => (p ? { ...p, foto: r.personas[pid], foto_at: new Date().toISOString() } : p)); }, () => {});
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresa, pid]);

  const cerrarConEsc = (e: React.KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onCerrar(); } };
  // Esc cierra la ventana aunque el foco no esté dentro (y no la ficha de debajo); con una foto ampliada, cierra solo la foto.
  const cerrarRef = useRef(onCerrar);
  useEffect(() => { cerrarRef.current = onCerrar; }, [onCerrar]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".wa-visor")) return;
      e.stopPropagation(); e.preventDefault(); cerrarRef.current();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, []);
  if (persona) {
    const titulo = nombre || persona.nombre || "+" + tel;
    return (
      <div className="frm-panel-fondo frm-chat-fondo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }} onKeyDown={cerrarConEsc}>
        <aside className="frm-chat frm-chat-full cv-chat" role="dialog" aria-label={"WhatsApp con " + titulo}>
          <div className="frm-chat-barra">
            <small>+{tel}</small>
            <span className="sp" />
            {onNoContestar && !sinAviso && porContestar(persona) && <button type="button" className="wa-no-cont" title="Quita el aviso hasta que vuelva a escribir"
              onClick={() => { setSinAviso(true); onNoContestar(persona.id); }}>✓ No hace falta contestar</button>}
            <Link href={`/conversaciones?p=${persona.id}`} className="btn mini ghost" title="Abrir esta conversación en Conversaciones">Abrir en Conversaciones ↗</Link>
            <button type="button" className="btn mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
          </div>
          <FranjaReunion cita={reunion} />
          <Conversacion key={persona.id} personaId={persona.id} titulo={titulo} foto={persona.foto} tieneIg={!!verSetter && !!persona.ig_id} tieneWa docs={[]} alto uso={uso} filtroNum={filtroNum} verSetter={verSetter} textoInicial={textoInicial} />
        </aside>
      </div>
    );
  }
  return <PrimerMensaje textoInicial={textoInicial} reunion={reunion} empresa={empresa} tel={tel} uso={uso} nombre={nombre} cargando={persona === undefined} onCerrar={onCerrar} cerrarConEsc={cerrarConEsc}
    alCrear={(id) => setPersona({ id, nombre: nombre ?? null, foto: null, foto_at: null, sin_leer: 0, msg_at: new Date().toISOString(), msg_nos: true, ig_id: null })} />;
}

/** Aún no hay ficha con ese teléfono: lo que haya guardado y el primer mensaje. En cuanto sale, se abre el chat completo. */
function PrimerMensaje({ textoInicial, reunion, empresa, tel, uso, nombre, cargando, onCerrar, cerrarConEsc, alCrear }: { textoInicial?: string; reunion?: Reunion | null; empresa: string; tel: string; uso: UsoEnvio; nombre?: string | null; cargando: boolean;
  onCerrar: () => void; cerrarConEsc: (e: React.KeyboardEvent) => void; alCrear: (persona: string) => void }) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [texto, setTexto] = useState(textoInicial ?? "");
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
      const m = await nuevaConversacion(empresa, tel, t, uso);
      setTexto("");
      if (m.persona_id) { alCrear(m.persona_id); return; }
      setMsgs((x) => [...(x ?? []), { mid: m.mid, at: m.at, nos: true, texto: t }]);
    } catch (e) {
      setErr((e as Error).message);
    } finally { setEnviando(false); }
  };

  return (
    <div className="frm-panel-fondo frm-chat-fondo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }} onKeyDown={cerrarConEsc}>
      <aside className="frm-chat" role="dialog" aria-label={"WhatsApp con " + (nombre || "+" + tel)}>
        <header>
          <span className="frm-chat-av">{(nombre || "?").trim().charAt(0).toUpperCase()}</span>
          <div><b>{nombre || "Sin nombre"}</b><small>+{tel}</small></div>
          <span className="sp" />
          <button type="button" className="btn mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </header>
        <FranjaReunion cita={reunion} />
        <div className="frm-chat-msgs">
          {(msgs === null || cargando) && <p className="frm-mut">Cargando…</p>}
          {!cargando && msgs?.length === 0 && <p className="frm-chat-vacio">Aún no habéis hablado por WhatsApp. Escribe abajo y le llegará desde el número conectado en Conexiones.</p>}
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
