"use client";
// Asistente de IA para crear formularios: le dices qué quieres, te hace preguntas y genera el formulario completo.
// Lo que genera se queda como propuesta: solo cambia el borrador si pulsas «Usar este formulario». Nunca publica.
import { useEffect, useRef, useState } from "react";
import { llamar } from "../api";
import type { Contenido } from "../motor";
import type { TipoForm } from "../datos";

type Msg = { rol: "yo" | "ia"; t: string; propuesta?: { nombre: string; tipo?: TipoForm; contenido: Contenido } };

const EJEMPLOS = [
  "Un formulario para seleccionar setters",
  "Un test para saber qué tipo de relación con la comida tienes",
  "Un formulario de alta para clientas nuevas",
];

export function Asistente({ empresa, actual, hayContenido, onAplicar, onCerrar }: {
  empresa: string; actual: Contenido; hayContenido: boolean;
  onAplicar: (p: { nombre: string; tipo?: TipoForm; contenido: Contenido }) => void; onCerrar: () => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([{ rol: "ia", t: hayContenido
    ? "¿Qué quieres cambiar de este formulario? Puedo añadir preguntas, reglas de puntuación, condiciones o rehacerlo entero."
    : "¡Hola! Cuéntame qué formulario quieres y para qué. Te haré unas preguntas y lo monto. Quedará como borrador para que lo revises tú." }]);
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const fondo = useRef<HTMLDivElement | null>(null);
  useEffect(() => { fondo.current?.scrollTo({ top: fondo.current.scrollHeight, behavior: "smooth" }); }, [msgs.length, cargando]);

  const enviar = async (t = texto) => {
    const m = t.trim();
    if (!m || cargando) return;
    const nuevos: Msg[] = [...msgs, { rol: "yo", t: m }];
    setMsgs(nuevos); setTexto(""); setCargando(true);
    try {
      const j = await llamar<{ respuesta: string; formulario: { nombre: string; tipo?: TipoForm; contenido: Contenido } | null }>("asistente", {
        empresa,
        // Se manda el historial sin la propuesta (va en «formulario» si ya hay algo montado).
        mensajes: nuevos.slice(1).map((x) => ({ rol: x.rol, t: x.t + (x.propuesta ? `\n\n[Propuse un formulario de ${x.propuesta.contenido.preguntas.length} pantallas]` : "") })),
        formulario: hayContenido || nuevos.some((x) => x.propuesta) ? (([...nuevos].reverse().find((x) => x.propuesta)?.propuesta?.contenido) ?? actual) : null,
      }, true);
      setMsgs([...nuevos, { rol: "ia", t: j.respuesta || (j.formulario ? "Aquí lo tienes." : "…"), ...(j.formulario ? { propuesta: j.formulario } : {}) }]);
    } catch (e) {
      setMsgs([...nuevos, { rol: "ia", t: "⚠ " + (e as Error).message }]);
    } finally { setCargando(false); }
  };

  return (
    <aside className="frm-asis" aria-label="Asistente de IA">
      <div className="frm-asis-top"><b>✨ Asistente</b><span className="sp" /><button type="button" className="frm-x" onClick={onCerrar} aria-label="Cerrar">×</button></div>
      <div className="frm-asis-msgs" ref={fondo}>
        {msgs.map((m, i) => (
          <div key={i} className={"frm-asis-m " + m.rol}>
            <div className="pre">{m.t}</div>
            {m.propuesta && (
              <div className="frm-asis-prop">
                <b>{m.propuesta.nombre || "Formulario"}</b>
                <span>{m.propuesta.contenido.preguntas.length} pantallas · {m.propuesta.contenido.finales.length} {m.propuesta.contenido.finales.length === 1 ? "final" : "finales"}
                  {" · "}{m.propuesta.contenido.preguntas.filter((p) => p.opciones?.some((o) => o.efecto && o.efecto !== "nada") || p.reglas?.length).length} con puntuación</span>
                <ol>{m.propuesta.contenido.preguntas.slice(0, 30).map((p) => <li key={p.id}>{p.titulo || p.tipo}</li>)}</ol>
                <button type="button" className="btn primary mini" onClick={() => onAplicar(m.propuesta!)}>Usar este formulario</button>
                <small>Sustituye el borrador actual (no se publica). Puedes deshacerlo.</small>
              </div>
            )}
          </div>
        ))}
        {cargando && <div className="frm-asis-m ia"><span className="frm-mut">Pensando… (puede tardar un poco cuando monta el formulario entero)</span></div>}
      </div>
      {msgs.length === 1 && !hayContenido && <div className="frm-asis-ej">{EJEMPLOS.map((e) => <button key={e} type="button" className="btn mini" onClick={() => enviar(e)}>{e}</button>)}</div>}
      <div className="frm-asis-caja">
        <textarea rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe aquí…"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
        <button type="button" className="btn primary" disabled={cargando || !texto.trim()} onClick={() => enviar()}>Enviar</button>
      </div>
      {msgs.length > 2 && <button type="button" className="btn mini ghost" disabled={cargando} onClick={() => enviar("Con lo que te he contado, genera ya el formulario completo.")}>Genéralo ya</button>}
    </aside>
  );
}
