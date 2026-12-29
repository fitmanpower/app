"use client";
// Registro de tipos de lead magnet. Para añadir uno: su clave en TIPOS (motor.ts) y en el check de la base de datos, y su componente aquí.
import { useState, type ComponentType } from "react";
import { contestada, type Pregunta, type TipoLM } from "../motor";
import { BloqueLM, Casos, Cierre, Resultado, type Props } from "./Resultado";

function PreguntaLM({ q, valor, texto, onResponder }: { q: Pregunta; valor?: string; texto?: string; onResponder: (r: Record<string, string>) => void }) {
  const libre = q.opciones.find((o) => o.libre);
  const [abierta, setAbierta] = useState(!!libre && valor === libre.id);
  const [t, setT] = useState((q.tipo === "numero" ? valor : texto) ?? "");
  const seguir = (r: Record<string, string>) => (ev: React.FormEvent) => { ev.preventDefault(); if (contestada(q, r)) onResponder(r); };
  if (q.tipo === "numero") {
    const r = { [q.id]: t.trim() };
    return (
      <form className="lmp-libre" onSubmit={seguir(r)}>
        <label>{q.unidad || "Escribe el número"}<input inputMode="decimal" autoComplete="off" value={t} onChange={(e) => setT(e.target.value)} /></label>
        <button type="submit" className="lmp-seguir" disabled={!contestada(q, r)}>Seguir</button>
      </form>
    );
  }
  const r = libre ? { [q.id]: libre.id, [`${q.id}_texto`]: t.trim() } : {};
  return (
    <div className="lmp-ops">
      {q.opciones.map((o) => (
        <button key={o.id} type="button" aria-pressed={valor === o.id || (o.libre && abierta) || undefined} aria-expanded={o.libre ? abierta : undefined}
          onClick={() => (o.libre ? setAbierta(true) : onResponder({ [q.id]: o.id }))}>
          {o.ico && <span aria-hidden>{o.ico}</span>}{o.t}
        </button>
      ))}
      {libre && abierta && (
        <form className="lmp-libre" onSubmit={seguir(r)}>
          <label>¿Cuál?<input autoFocus maxLength={40} autoComplete="off" value={t} onChange={(e) => setT(e.target.value)} /></label>
          <button type="submit" className="lmp-seguir" disabled={!t.trim()}>Seguir</button>
        </form>
      )}
    </div>
  );
}

/** Preguntas de una en una y, al contestar la última, el resultado al instante. */
function ConPreguntas({ lm, ses }: Props) {
  const qs = lm.config.preguntas;
  if (ses.terminado) return <Resultado lm={lm} ses={ses} />;
  const q = qs[ses.paso];
  return (
    <div className="lmp-preg">
      {ses.paso === 0 ? <h1>{lm.promesa}</h1> : <button type="button" className="lmp-atras" onClick={ses.atras}>‹ Atrás</button>}
      <p className="lmp-paso">Pregunta {ses.paso + 1} de {qs.length}</p>
      <h2>{q.titulo}</h2>
      {q.ayuda && <p className="lmp-intro">{q.ayuda}</p>}
      <PreguntaLM key={q.id} q={q} valor={ses.respuestas[q.id]} texto={ses.respuestas[`${q.id}_texto`]} onResponder={ses.responder} />
    </div>
  );
}

/** Los bloques, de uno en uno; al final, casos, WhatsApp y PDF. */
function Guia({ lm, ses }: Props) {
  const [i, setI] = useState(-1);
  const bs = lm.config.resultado.bloques, ir = (n: number) => { setI(n); window.scrollTo({ top: 0 }); };
  if (i < 0) return (
    <div className="lmp-preg"><h1>{lm.promesa}</h1>{lm.config.resultado.intro && <p className="lmp-intro">{lm.config.resultado.intro}</p>}
      <button type="button" className="lmp-seguir" onClick={() => ir(0)}>{lm.config.boton_empezar || "Empezar"}</button></div>
  );
  if (i >= bs.length) return <div className="lmp-res"><button type="button" className="lmp-atras" onClick={() => ir(i - 1)}>‹ Atrás</button><Casos {...lm.config.casos} casos={lm.casos} /><Cierre lm={lm} ses={ses} /></div>;
  return (
    <div className="lmp-res">
      <button type="button" className="lmp-atras" onClick={() => ir(i - 1)}>‹ Atrás</button>
      <p className="lmp-paso">Paso {i + 1} de {bs.length}</p>
      <BloqueLM {...bs[i]} />
      <button type="button" className="lmp-seguir" onClick={() => ir(i + 1)}>Seguir</button>
    </div>
  );
}

function PdfDirecto({ lm, ses }: Props) {
  return (
    <div className="lmp-res">
      <h1>{lm.promesa}</h1>
      {lm.config.resultado.intro && <p className="lmp-intro">{lm.config.resultado.intro}</p>}
      {lm.casos.length > 0 && <Casos {...lm.config.casos} casos={lm.casos} />}
      <Cierre lm={lm} ses={ses} />
    </div>
  );
}

export const RENDERERS: Record<Exclude<TipoLM, "medida">, ComponentType<Props>> = {
  hibrido_2_pasos: ConPreguntas, quiz_diagnostico: ConPreguntas, calculadora: ConPreguntas, guia_interactiva: Guia, pdf_directo: PdfDirecto,
};
