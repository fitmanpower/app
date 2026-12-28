"use client";
// Chat con el agente y vista previa en vivo de lo que hay en el editor. El agente contesta en segundo plano: se mira cada 3 segundos.
import { useCallback, useEffect, useRef, useState } from "react";
import { esReact, midePreguntas } from "../medida";
import { leerCharla, paraVer, pedirAlAgente, type LM, type Recurso, type Turno } from "../datos";

const IDEAS_MEDIDA = ["Una ruleta de meriendas: la giras y te sale una para hoy", "Un test de 4 preguntas que diga por qué vuelves a empezar cada lunes", "Un antes y después de un día de comidas, para ir tocando"];
const IDEAS_PARTES = ["Haz la segunda pregunta más directa", "Acorta los textos del resultado", "Dame 3 promesas distintas para elegir"];
const PIDE_CONECTAR = "Conecta esta página con la app sin cambiar su aspecto ni sus textos: mide cada pregunta y el resultado, y usa el botón de WhatsApp de la app.";
export const PIDE_CONVERTIR = "He traído el código de un artefacto. Pásalo a una página que funcione aquí, igual que era, midiendo cada pregunta y con el botón de WhatsApp.";

export function Agente({ f, eid, editor, recursos, onUsar }: { f: LM; eid: string; editor: boolean; recursos: Recurso[]; onUsar: (t: Turno) => void }) {
  const [charla, setCharla] = useState<Turno[] | null>(null), [t, setT] = useState(""), [msg, setMsg] = useState(""), [mandando, setMandando] = useState(false);
  const [ver, setVer] = useState<"chat" | "pagina">("chat"), [fallo, setFallo] = useState<{ de: string; m: string } | null>(null);
  const lista = useRef<HTMLDivElement>(null), esperaba = useRef(""), usar = useRef(onUsar), primera = useRef(true);
  useEffect(() => { usar.current = onUsar; });
  const medida = f.tipo === "medida", react = medida && esReact(f.html), haciendo = charla?.at(-1)?.estado === "haciendo", conAlgo = !medida || !!f.html;

  const leer = useCallback(async () => {
    const c = await leerCharla(eid, f.id), u = c.at(-1);
    // Lo que se estaba esperando se pone solo en el editor (sin guardar). Al abrir, solo si aún no hay página.
    if (u?.estado === "haciendo") esperaba.current = u.id;
    else if (u && esperaba.current === u.id) { esperaba.current = ""; if (u.html || u.cambios) usar.current(u); }
    else if (primera.current && medida && (!f.html || esReact(f.html))) { const v = c.findLast((x) => x.html && !esReact(x.html)); if (v) usar.current(v); }
    primera.current = false;
    setCharla(c);
  }, [eid, f.id, f.html, medida]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (charla === null) leer().catch((e) => { setCharla([]); setMsg((e as Error).message); }); }, [charla, leer]);
  useEffect(() => { if (!haciendo) return; const i = setInterval(() => { leer().catch(() => {}); }, 3000); return () => clearInterval(i); }, [haciendo, leer]);
  useEffect(() => { lista.current?.scrollTo({ top: lista.current.scrollHeight }); }, [charla]);

  const pedir = async (m: string) => {
    if (!m.trim() || haciendo || mandando) return;
    setMandando(true); setMsg(""); setFallo(null);
    try { await pedirAlAgente(eid, f, m.trim()); setT(""); await leer(); } catch (e) { setMsg((e as Error).message); }
    setMandando(false);
  };
  const ideas = medida ? IDEAS_MEDIDA : IDEAS_PARTES, error = fallo && fallo.de === f.html ? fallo.m : "";
  const actual = (x: Turno) => (x.html ? x.html === f.html : x.cambios?.config ? JSON.stringify(x.cambios.config) === JSON.stringify(f.config) : true);

  return (
    <section className="lmg-agente" data-ver={ver}>
      <div className="bar"><h2>Agente de IA</h2><span className="sp" />
        <div className="seg lmg-solo-movil" role="group" aria-label="Qué se ve"><button type="button" aria-pressed={ver === "chat"} onClick={() => setVer("chat")}>Chat</button><button type="button" aria-pressed={ver === "pagina"} onClick={() => setVer("pagina")}>Página</button></div></div>
      <div className="lmg-dos">
        <div className="lmg-chat">
          <div className="lmg-turnos" ref={lista} role="log" aria-label="Conversación">
            {!charla && <p className="meta">Cargando…</p>}
            {charla && !charla.length && <><p>{conAlgo ? "Dime qué cambio y lo ves al momento al lado. No se guarda hasta que pulses «Guardar»." : "Cuéntame qué quieres que consiga quien lo abra y hago una primera versión. Luego la vamos cambiando hablando."}</p>
              {editor && <div className="lmg-ideas">{ideas.map((i) => <button key={i} type="button" className="btn" onClick={() => setT(i)}>{i}</button>)}</div>}</>}
            {charla?.map((x) => (
              <div key={x.id} className="lmg-turno">
                <p className="yo">{x.peticion}</p>
                {x.estado === "haciendo" ? <p className="ia" aria-live="polite">Trabajando… Una página nueva tarda uno o dos minutos. Puedes cerrar y volver luego.</p> : <div className={"ia" + (x.estado === "error" ? " mal" : "")}>
                  <p>{x.respuesta}</p>
                  {x.avisos.length > 0 && <p className="meta">Revisa: {x.avisos.join("; ")}</p>}
                  {(x.html || x.cambios?.config) && (actual(x) ? <span className="meta">Es la versión que estás viendo</span> : editor && <button type="button" className="btn" onClick={() => onUsar(x)}>Volver a esta versión</button>)}
                </div>}
              </div>))}
          </div>
          {editor && react && !haciendo && <p className="alert">Es el código de un artefacto y no se puede enseñar tal cual. <button type="button" className="btn" onClick={() => pedir(PIDE_CONVERTIR)}>Que la IA lo convierta</button></p>}
          {editor && medida && f.html && !react && !midePreguntas(f.html) && !haciendo && <p className="alert">Se miden visitas, botones y WhatsApp, pero la página no dice qué contesta cada persona. <button type="button" className="btn" onClick={() => pedir(PIDE_CONECTAR)}>Conectar las respuestas</button></p>}
          {editor && error && !haciendo && <p className="alert">La página da un error: {error} <button type="button" className="btn" onClick={() => pedir(`La página da este error al usarla, arréglalo sin cambiar nada más: ${error}`)}>Que lo arregle la IA</button></p>}
          {editor && <form onSubmit={(e) => { e.preventDefault(); void pedir(t); }}>
            <textarea aria-label="Mensaje para el agente" rows={3} maxLength={8000} placeholder={conAlgo ? "Qué cambio" : "Qué quieres crear"} value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void pedir(t); } }} />
            <div className="bar"><span className="err" role="alert">{msg}</span><span className="sp" /><button type="submit" className="btn primary" disabled={!t.trim() || haciendo || mandando}>{mandando ? "Enviando…" : "Enviar"}</button></div>
          </form>}
        </div>
        <Previa f={f} recursos={recursos} react={react} onFallo={(m) => setFallo({ de: f.html, m })} />
      </div>
    </section>
  );
}

/** La misma página pública, dentro de un marco de móvil, con lo que hay en el editor aunque no esté guardado. */
function Previa({ f, recursos, react, onFallo }: { f: LM; recursos: Recurso[]; react: boolean; onFallo: (m: string) => void }) {
  const marco = useRef<HTMLIFrameElement>(null), listo = useRef(false), avisar = useRef(onFallo), vacia = f.tipo === "medida" && (!f.html || react);
  const lm = JSON.stringify(paraVer(f, recursos)), ultimo = useRef(lm);
  useEffect(() => { avisar.current = onFallo; });
  useEffect(() => {
    const oir = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !marco.current || e.source !== marco.current.contentWindow) return;
      if (e.data?.lmListo) { listo.current = true; marco.current.contentWindow!.postMessage({ lmVivo: JSON.parse(ultimo.current) }, window.location.origin); }
      if (typeof e.data?.lmFallo === "string") avisar.current(e.data.lmFallo);
    };
    window.addEventListener("message", oir);
    return () => window.removeEventListener("message", oir);
  }, []);
  // Se espera a que se deje de escribir para no empezar la página en cada letra.
  useEffect(() => { ultimo.current = lm; const t = setTimeout(() => { if (listo.current) marco.current?.contentWindow?.postMessage({ lmVivo: JSON.parse(lm) }, window.location.origin); }, 500); return () => clearTimeout(t); }, [lm]);
  return (
    <div className="lmg-previa">
      {vacia ? <p className="empty">{react ? "Aquí se verá cuando la IA lo convierta." : "Aquí se verá la página."}</p>
        : <iframe ref={marco} title="Vista previa" src={`/lm/${f.slug || "vista"}?prueba=1&vivo=1`} />}
    </div>
  );
}
