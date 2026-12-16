"use client";
// Test con IA (roleplay): la IA hace de lead y la persona de setter, como en un chat de Instagram o WhatsApp.
// Cada intento se guarda entero en el servidor, que también lleva la cuenta de intentos (máximo configurable, por defecto 2).
import { useEffect, useRef, useState } from "react";
import type { Pregunta } from "../motor";
import { Rico } from "../rico";

export type MsgRP = { rol: "lead" | "setter"; t: string };
export type RespRP = { intento: number; mensajes: MsgRP[]; terminado: boolean; quedan: number };
export type LlamarRP = (paso: "empezar" | "mensaje" | "terminar", texto?: string) => Promise<RespRP>;

export function Roleplay({ p, hechos, abierto, onIntentos, llamar, local }: {
  p: Pregunta; hechos: number; abierto: boolean; onIntentos: (n: number) => void; llamar: LlamarRP; local?: boolean;
}) {
  const max = p.cfg?.intentos ?? 2;
  const [chat, setChat] = useState<RespRP | null>(null);
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [n, setN] = useState(hechos);
  const fondo = useRef<HTMLDivElement | null>(null);
  const caja = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => { fondo.current?.scrollTo({ top: fondo.current.scrollHeight, behavior: "smooth" }); }, [chat?.mensajes.length, cargando]);

  const run = async (paso: "empezar" | "mensaje" | "terminar", t?: string) => {
    setErr(null); setCargando(true);
    try {
      const r = await llamar(paso, t);
      setChat(r);
      setN(r.intento);
      onIntentos(r.intento);
      if (paso === "mensaje") { setTexto(""); if (caja.current) caja.current.style.height = "auto"; }
      setTimeout(() => caja.current?.focus(), 50);
    } catch (e) {
      setErr((e as Error).message);
      if (paso === "mensaje" && t) setChat((c) => c && { ...c, mensajes: c.mensajes.filter((m, i) => !(i === c.mensajes.length - 1 && m.rol === "setter" && m.t === t)) });
    } finally { setCargando(false); }
  };

  // Si había un intento a medias (recargó la página), se retoma.
  useEffect(() => {
    if (!abierto || local) return;
    const t = setTimeout(() => run("empezar"), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, local]);

  const enviar = () => {
    const t = texto.trim();
    if (!t || cargando || !chat || chat.terminado) return;
    setChat({ ...chat, mensajes: [...chat.mensajes, { rol: "setter", t }] });
    run("mensaje", t);
  };

  if (local) return <div className="ff-rp-aviso">🤖 Test con IA: en la vista previa no se abre la conversación. Usa «Probar» para hacerlo de verdad.</div>;

  if (!chat) return (
    <div className="ff-rp-ini">
      {p.cfg?.instrucciones && <Rico className="ff-rp-instr" texto={p.cfg.instrucciones} />}
      <p className="ff-nota">Tú haces de setter y la IA hace de lead. {max === 1 ? "Tienes 1 intento." : `Tienes ${max} intentos; se guardan todos.`}{n > 0 ? ` Llevas ${n}.` : ""}</p>
      {n < max
        ? <button type="button" className="ff-btn" disabled={cargando} onClick={() => run("empezar")}>{cargando ? "Abriendo…" : n === 0 ? "Empezar la conversación" : `Empezar el intento ${n + 1} de ${max}`}</button>
        : <p className="ff-hecho"><span>✓ Has hecho los {max} intentos</span></p>}
      {err && <p className="ff-error">{err}</p>}
    </div>
  );

  return (
    <div className="ff-rp">
      <div className="ff-rp-top">
        <span className="ff-rp-av">L</span>
        <div><b>Lead</b><small>Intento {chat.intento} de {max}{chat.terminado ? " · terminado" : ""}</small></div>
        {!chat.terminado && <button type="button" className="ff-btn-sec mini" disabled={cargando} onClick={() => run("terminar")}>Terminar intento</button>}
      </div>
      <div className="ff-rp-msgs" ref={fondo}>
        {chat.mensajes.map((m, i) => <div key={i} className={"ff-burbuja " + m.rol}>{m.t}</div>)}
        {cargando && <div className="ff-burbuja lead escribiendo"><i /><i /><i /></div>}
      </div>
      {!chat.terminado ? (
        <div className="ff-rp-caja">
          {/* Enter = salto de línea (como en el móvil); se envía con el botón (o Ctrl/Cmd + Enter en ordenador). */}
          <textarea ref={caja} rows={1} value={texto} placeholder="Escribe tu mensaje…" enterKeyHint="enter"
            onChange={(e) => { setTexto(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px"; }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); if (e.ctrlKey || e.metaKey) { e.preventDefault(); enviar(); } } }} />
          <button type="button" className="ff-btn ff-rp-enviar" disabled={cargando || !texto.trim()} onClick={enviar}>Enviar ➤</button>
        </div>
      ) : null}
      {!chat.terminado && <p className="ff-rp-nota">Enter hace un salto de línea. Pulsa «Enviar» para mandar el mensaje.</p>}
      {chat.terminado ? (
        <div className="ff-rp-fin">
          <p>Intento {chat.intento} guardado.</p>
          {chat.quedan > 0 && <button type="button" className="ff-btn-sec" onClick={() => { setChat(null); run("empezar"); }}>Hacer otro intento ({chat.quedan} {chat.quedan === 1 ? "queda" : "quedan"})</button>}
        </div>
      ) : null}
      {err && <p className="ff-error">{err}</p>}
    </div>
  );
}
