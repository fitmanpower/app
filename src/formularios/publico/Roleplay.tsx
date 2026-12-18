"use client";
// Test con IA (roleplay): la IA hace de lead y la persona de setter, como en un chat de Instagram o WhatsApp.
// Cada intento se guarda entero en el servidor, que también lleva la cuenta de intentos (máximo configurable, por defecto 2).
// Como en un chat de verdad, la persona puede mandar varios mensajes seguidos: el lead espera unos segundos
// (cfg.espera, por defecto 8) desde el último mensaje, o mientras sigue escribiendo, y contesta a todos juntos.
import { useEffect, useRef, useState } from "react";
import type { Pregunta } from "../motor";
import { Rico } from "../rico";

export type MsgRP = { rol: "lead" | "setter"; t: string };
export type RespRP = { intento: number; mensajes: MsgRP[]; terminado: boolean; quedan: number };
export type LlamarRP = (paso: "empezar" | "mensaje" | "terminar", texto?: string[]) => Promise<RespRP>;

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
  const espera = Math.max(0, Math.min(p.cfg?.espera ?? 8, 60)) * 1000;
  // Mensajes ya enviados por la persona que el lead aún no ha leído, y cuándo tocó el teclado por última vez.
  const pendientes = useRef<string[]>([]);
  const ultimaTecla = useRef(0);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ocupado = useRef(false);
  useEffect(() => () => { if (reloj.current) clearTimeout(reloj.current); }, []);

  useEffect(() => { fondo.current?.scrollTo({ top: fondo.current.scrollHeight, behavior: "smooth" }); }, [chat?.mensajes.length, cargando]);

  const run = async (paso: "empezar" | "mensaje" | "terminar", t?: string[]) => {
    setErr(null); setCargando(true); ocupado.current = true;
    let fallo = false;
    try {
      const r = await llamar(paso, t);
      // Lo que la persona haya escrito mientras el lead contestaba sigue en pantalla y va en la siguiente tanda.
      const cola = pendientes.current;
      setChat(cola.length && !r.terminado ? { ...r, mensajes: [...r.mensajes, ...cola.map((x) => ({ rol: "setter" as const, t: x }))] } : r);
      if (r.terminado) pendientes.current = [];
      setN(r.intento);
      onIntentos(r.intento);
      setTimeout(() => caja.current?.focus(), 50);
    } catch (e) {
      fallo = true;
      setErr((e as Error).message);
      if (paso !== "empezar" && t?.length) {
        // No se pierde: vuelve a la cola y se reintenta con el próximo mensaje (o al volver a terminar).
        pendientes.current = [...t, ...pendientes.current];
      }
    } finally {
      setCargando(false); ocupado.current = false;
      if (!fallo && pendientes.current.length && paso === "mensaje") programar();
    }
  };

  // Cuenta atrás desde el último mensaje; si la persona sigue escribiendo, se espera a que pare.
  const programar = () => {
    if (reloj.current) clearTimeout(reloj.current);
    reloj.current = setTimeout(function tic() {
      if (ocupado.current || !pendientes.current.length) return;
      const escribiendo = !!caja.current?.value.trim() && Date.now() - ultimaTecla.current < 4000;
      if (escribiendo) { reloj.current = setTimeout(tic, 1000); return; }
      const lote = pendientes.current; pendientes.current = [];
      run("mensaje", lote);
    }, espera);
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
    if (!t || !chat || chat.terminado) return;
    setChat({ ...chat, mensajes: [...chat.mensajes, { rol: "setter", t }] });
    setTexto(""); if (caja.current) caja.current.style.height = "auto";
    pendientes.current = [...pendientes.current, t];
    if (!ocupado.current) programar();
    setTimeout(() => caja.current?.focus(), 0);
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
        {!chat.terminado && <button type="button" className="ff-btn-sec mini" disabled={cargando} onClick={() => { if (reloj.current) clearTimeout(reloj.current); const lote = pendientes.current; pendientes.current = []; run("terminar", lote); }}>Terminar intento</button>}
      </div>
      <div className="ff-rp-msgs" ref={fondo}>
        {chat.mensajes.map((m, i) => <div key={i} className={"ff-burbuja " + m.rol}>{m.t}</div>)}
        {cargando && <div className="ff-burbuja lead escribiendo"><i /><i /><i /></div>}
      </div>
      {!chat.terminado ? (
        <div className="ff-rp-caja">
          {/* Enter = salto de línea (como en el móvil); se envía con el botón (o Ctrl/Cmd + Enter en ordenador). */}
          <textarea ref={caja} rows={1} value={texto} placeholder="Escribe tu mensaje…" enterKeyHint="enter"
            onChange={(e) => { ultimaTecla.current = Date.now(); setTexto(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px"; }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); if (e.ctrlKey || e.metaKey) { e.preventDefault(); enviar(); } } }} />
          <button type="button" className="ff-btn ff-rp-enviar" disabled={!texto.trim()} onClick={enviar}>Enviar ➤</button>
        </div>
      ) : null}
      {!chat.terminado && <p className="ff-rp-nota">Enter hace un salto de línea. Pulsa «Enviar» para mandar el mensaje. Puedes mandar varios seguidos: el lead contesta cuando dejas de escribir.</p>}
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
