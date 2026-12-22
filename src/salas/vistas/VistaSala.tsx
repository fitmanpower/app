"use client";
// Una clase: Preparar (vídeo, textos y guion por minutos), Fechas, Dirigir (en marcha) y Resultados.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { crearSesion, borrarSesion, enlaceClase, guardarSala, guardarSesion, leerSala, type Sala, type SesionFila } from "../datos";
import { aSegundos, cuandoPedirNombre, finMomento, fuenteDe, hms, nuevoId, parsearNombres, type Ajustes, type AjustesIA, type AjustesParticipantesIA, type AjustesReplay, type MomentoParticipantesIA, type RitmoParticipantes } from "../modelo";
import { Dirigir } from "./Dirigir";
import { Guion } from "./Guion";
import { Resultados } from "./Resultados";
import { faseSesion, fechaCorta, MODOS } from "./VistaSalas";

type Pest = "preparar" | "fechas" | "dirigir" | "resultados";
const PEST: [Pest, string][] = [["preparar", "Preparar"], ["fechas", "Fechas"], ["dirigir", "Dirigir"], ["resultados", "Resultados"]];

export function VistaSala({ id }: { id: string }) {
  const { editor, aviso } = useMarketing();
  const [d, setD] = useState<{ sala: Sala; sesiones: SesionFila[] } | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [pest, setPest] = useState<Pest>(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("p") === "dirigir" ? "dirigir" : "preparar"));
  const leer = () => leerSala(id).then(setD, (e) => setError(String(e.message ?? e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [id]);
  if (error) return <div className="frm-nuevo"><p>No se pudo abrir la clase: {error}</p></div>;
  if (d === undefined) return <div className="center">Cargando…</div>;
  if (!d) return <div className="frm-nuevo"><p>Esta clase ya no existe. <Link href="/salas">Ver todas</Link></p></div>;
  const { sala, sesiones } = d;
  const guardar = async (c: Partial<Sala>) => {
    const antes = sala;
    setD((x) => x && { ...x, sala: { ...x.sala, ...c } });
    try { await guardarSala(id, c); return true; }
    catch (e) { setD((x) => x && { ...x, sala: antes }); aviso("No se guardó: " + (e as Error).message); return false; }
  };
  const copiar = (u: string) => navigator.clipboard?.writeText(u).then(() => aviso("Enlace copiado"), () => aviso(u));
  return (
    <div className="lpl sl">
      <div className="lpl-cab">
        <div><Link href="/salas" className="frm-mut">‹ Clases</Link><h1>{sala.nombre}</h1></div>
        <span className="sp" />
        <button type="button" className="btn" onClick={() => copiar(enlaceClase(sala.slug))}>🔗 Copiar enlace</button>
        <a className="btn" href={enlaceClase(sala.slug)} target="_blank" rel="noopener">Abrir la sala</a>
      </div>
      <div className="seg3 sl-pest">{PEST.map(([k, t]) => <button key={k} type="button" aria-pressed={pest === k} onClick={() => setPest(k)}>{t}</button>)}</div>
      {pest === "preparar" && <fieldset disabled={!editor} className="sl-fs"><Preparar sala={sala} guardar={guardar} /><Guion sala={sala} guardar={guardar} /></fieldset>}
      {pest === "fechas" && <Fechas sala={sala} sesiones={sesiones} leer={leer} copiar={copiar} />}
      {pest === "dirigir" && <Dirigir sala={sala} sesiones={sesiones} leer={leer} alGuion={(guion) => setD((x) => x && { ...x, sala: { ...x.sala, guion } })} />}
      {pest === "resultados" && <Resultados sala={sala} sesiones={sesiones} />}
    </div>
  );
}

/** Campo que se guarda al salir de él. */
export function Campo({ t, v, alCambiar, ph, area, tipo, ayuda }: { t: string; v: string; alCambiar: (v: string) => void; ph?: string; area?: boolean; tipo?: string; ayuda?: string }) {
  const [x, setX] = useState(v);
  const [de, setDe] = useState(v);
  if (de !== v) { setDe(v); setX(v); }
  const p = { value: x, placeholder: ph, onChange: (e: { target: { value: string } }) => setX(e.target.value), onBlur: () => { if (x !== v) alCambiar(x); } };
  return <label className="sl-campo">{t}{area ? <textarea rows={3} {...p} /> : <input type={tipo ?? "text"} {...p} />}{ayuda && <small>{ayuda}</small>}</label>;
}

function Preparar({ sala, guardar }: { sala: Sala; guardar: (c: Partial<Sala>) => Promise<boolean> }) {
  const { aviso } = useMarketing();
  const a = sala.ajustes, aj = (c: Partial<Ajustes>) => guardar({ ajustes: { ...a, ...c } });
  const ia = a.ia_carlos ?? {}, setIa = (c: Partial<AjustesIA>) => aj({ ia_carlos: { ...ia, ...c } });
  const part = a.ia_participantes ?? {}, setPart = (c: Partial<AjustesParticipantesIA>) => aj({ ia_participantes: { ...part, ...c } });
  const rep = a.replay ?? {}, setRep = (c: Partial<AjustesReplay>) => aj({ replay: { ...rep, ...c } });
  const modoNombre = cuandoPedirNombre(a);
  return (
    <section className="sl-prep">
      <div className="sl-modos">{MODOS.map((m) => <button key={m.k} type="button" aria-pressed={sala.modo === m.k} onClick={() => guardar({ modo: m.k })}><b>{m.ico} {m.t}</b><span>{m.d}</span></button>)}</div>
      <div className="sl-campos">
        {sala.modo !== "directo" && <>
          <Campo t="Vídeo de la clase" v={sala.video ?? ""} ph="https://youtu.be/…" ayuda={sala.video && !fuenteDe(sala.video) ? "⚠️ Este enlace no vale: tiene que ser de YouTube (oculto sirve) o un .mp4" : "YouTube en «oculto» o archivo .mp4. Sin controles ni barra de tiempo para ellas."} alCambiar={(v) => guardar({ video: v.trim() || null })} />
          <Campo t="Cuánto dura" v={sala.duracion_s ? hms(sala.duracion_s) : ""} ph="1:15:00" ayuda={sala.duracion_s ? "Al llegar aquí acaba la clase." : "⚠️ Hace falta para saber cuándo termina."} alCambiar={(v) => {
            const s = v.trim() ? aSegundos(v) : null;
            if (v.trim() && !s) aviso("Escríbelo como 1:15:00 o 75:00"); else void guardar({ duracion_s: s });
          }} />
        </>}
        <Campo t="Nombre (para vosotros)" v={sala.nombre} alCambiar={(v) => v.trim() && guardar({ nombre: v.trim() })} />
        <Campo t="Título que ven ellas" v={a.titulo ?? ""} ph={sala.nombre} alCambiar={(v) => aj({ titulo: v })} />
        <Campo t="Dirección" v={sala.slug} ayuda={`…/clase/${sala.slug}`} alCambiar={(v) => guardar({ slug: v.trim().toLowerCase() })} />
        <Campo t="Firma del equipo" v={a.equipo ?? ""} ph="Carlos" alCambiar={(v) => aj({ equipo: v })} />
      </div>

      <div className="sl-box">
        <div className="sl-box-cab">
          <b>👤 Cuándo pedir el nombre a la oyente</b>
          <span className="frm-mut">{a.pedir_email ? "Como pides email, se solicita al entrar." : "Elige entre entrar directo a ver la clase o pedir el nombre antes."}</span>
        </div>
        <div className="sl-seg">
          <button type="button" aria-pressed={modoNombre === "chat"} disabled={!!a.pedir_email} onClick={() => aj({ pedir_nombre: "chat" })}>
            <b>💬 Al escribir en el chat</b>
            <span>Entra directa a ver la clase y le pide el nombre al enviar su primer mensaje</span>
          </button>
          <button type="button" aria-pressed={modoNombre === "entrada"} onClick={() => aj({ pedir_nombre: "entrada" })}>
            <b>🚪 Al entrar a la sala</b>
            <span>Pantalla clásica pidiendo su nombre antes de ver el vídeo</span>
          </button>
        </div>
      </div>

      <div className="sl-box">
        <label className="ck sl-box-ck">
          <input type="checkbox" checked={!!ia.activa} onChange={(e) => setIa({ activa: e.target.checked, auto: ia.auto ?? true })} />
          <b>🤖 IA que responde en el chat en mi nombre</b>
        </label>
        {ia.activa && <>
          <div className="sl-seg">
            <button type="button" aria-pressed={ia.auto !== false} onClick={() => setIa({ auto: true })}>
              <b>⚡ Automático</b>
              <span>Responde sola a dudas y preguntas reales del chat (ignora saludos sueltos)</span>
            </button>
            <button type="button" aria-pressed={ia.auto === false} onClick={() => setIa({ auto: false })}>
              <b>👀 Solo sugerir en Dirigir</b>
              <span>Pulsa «Responder IA» en cualquier mensaje para revisar antes de enviar</span>
            </button>
          </div>
          <div className="sl-campos">
            <Campo t="Nombre con el que firma la IA" v={ia.nombre ?? ""} ph={a.equipo || "Carlos"} alCambiar={(v) => setIa({ nombre: v.trim() })} />
            <Campo t="Tono / reglas rápidas (opcional)" v={ia.tono ?? ""} ph="Cercano, directo, sin dar precio del programa" alCambiar={(v) => setIa({ tono: v })} />
          </div>
          <Campo area t="Qué debe saber la IA de esta clase y de FitManPower" v={ia.contexto ?? ""} ph="Resumen de la clase, cómo funciona el programa, dudas frecuentes (menopausia, tiempo, horarios, si hay que ir al gimnasio, cómo agendar llamada…)." alCambiar={(v) => setIa({ contexto: v })} />
        </>}
      </div>

      <div className="sl-box">
        <div className="sl-box-cab">
          <label className="ck sl-box-ck">
            <input type="checkbox" checked={!!part.activa} onChange={(e) => setPart({ activa: e.target.checked, ritmo: part.ritmo ?? "medio", responder_oyentes: part.responder_oyentes ?? true })} />
            <b>💬 Participantes IA en el chat (cuando participa la gente)</b>
          </label>
          <span className="frm-mut">No lanzan mensajes cada pocos minutos en automático: participan cuando escriben oyentes reales y en los momentos concretos que indiques.</span>
        </div>
        {part.activa && <>
          <div className="sl-seg">
            {([
              ["suave", "🌿 Suave", "Responden de vez en cuando (~25 %, pausa ~90 s)"],
              ["medio", "💬 Medio", "Acompañan la conversación (~45 %, pausa ~45 s)"],
              ["animado", "🔥 Activo", "Muy participativas cuando escribe gente (~70 %, pausa ~25 s)"],
            ] as [RitmoParticipantes, string, string][]).map(([k, t, d]) => (
              <button key={k} type="button" aria-pressed={(part.ritmo ?? "medio") === k} onClick={() => setPart({ ritmo: k })}>
                <b>{t}</b><span>{d}</span>
              </button>
            ))}
          </div>
          <label className="ck">
            <input type="checkbox" checked={part.responder_oyentes !== false} onChange={(e) => setPart({ responder_oyentes: e.target.checked })} />
            Participar y responder como otra clienta más cuando escriben oyentes reales (anti-bucle, nunca responde a otra IA ni pisa a Carlos)
          </label>
          <Campo
            area
            t="Indicación general (opcional)"
            v={part.indicacion ?? ""}
            ph="Ej: Mensajes cercanos de mujeres 40+ que han probado muchas dietas, empatizando con lo que cuentan otras oyentes, sin hablar de precios."
            alCambiar={(v) => setPart({ indicacion: v.trim() || undefined })}
          />
          <MomentosIA
            momentos={part.momentos ?? []}
            alCambiar={(momentos) => setPart({ momentos })}
          />
          <Campo
            t="Nombres de participantes IA (opcional, separados por comas)"
            v={(part.nombres ?? []).join(", ")}
            ph="Carmen, Laura, Elena, Patricia, Lucía, Sofía…"
            ayuda="Si lo dejas vacío se usa automáticamente un elenco realista de mujeres 40+. En momentos Q&A prioriza a quien ya haya hablado."
            alCambiar={(v) => {
              const lista = parsearNombres(v);
              void setPart({ nombres: lista.length ? lista : undefined });
            }}
          />
        </>}
      </div>

      <div className="sl-box">
        <label className="ck sl-box-ck">
          <input type="checkbox" checked={!!rep.activo} onChange={(e) => setRep({ activo: e.target.checked })} />
          <b>🎬 Activar replay al terminar la clase</b>
        </label>
        {rep.activo && <div className="sl-campos">
          <label className="sl-campo">
            Disponible hasta (opcional)
            <input
              type="datetime-local"
              value={rep.hasta ? paraInput(rep.hasta) : ""}
              onChange={(e) => {
                const v = e.target.value;
                void setRep({ hasta: v ? new Date(v).toISOString() : undefined });
              }}
            />
            <small>{rep.hasta ? "Pasada esta fecha se ocultará el replay." : "Vacío = disponible sin fecha límite."}</small>
          </label>
          <Campo
            t="Vídeo del replay (opcional)"
            v={rep.video ?? ""}
            ph="https://youtu.be/… o .mp4"
            ayuda={rep.video && !fuenteDe(rep.video) ? "⚠️ Enlace no válido (YouTube o .mp4)" : "Si lo dejas vacío, usa el vídeo de la clase o el enlace del directo."}
            alCambiar={(v) => setRep({ video: v.trim() || undefined })}
          />
        </div>}
      </div>

      <details className="sl-mas"><summary>Textos de entrada, final y enlace de venta</summary><div className="sl-campos">
        <Campo area t="Texto de entrada (si pides nombre al entrar)" v={a.bienvenida ?? ""} ph="Ten a mano papel y boli…" alCambiar={(v) => aj({ bienvenida: v })} />
        <Campo area t="Texto al terminar" v={a.fin_texto ?? ""} ph="Gracias por venir." alCambiar={(v) => aj({ fin_texto: v })} />
        <Campo t="Botón al terminar" v={a.fin_boton ?? ""} ph="Agendar mi llamada" alCambiar={(v) => aj({ fin_boton: v })} />
        <Campo t="Enlace del botón" v={a.fin_url ?? ""} ph="https://…" tipo="url" alCambiar={(v) => aj({ fin_url: v.trim() })} />
        <label className="ck"><input type="checkbox" checked={!!a.pedir_email} onChange={(e) => aj({ pedir_email: e.target.checked, ...(e.target.checked ? { pedir_nombre: "entrada" } : {}) })} /> Pedir también el email al entrar</label>
      </div></details>
    </section>
  );
}

/** ISO → valor de <input type="datetime-local"> en la hora de este ordenador. */
const paraInput = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function Fechas({ sala, sesiones, leer, copiar }: { sala: Sala; sesiones: SesionFila[]; leer: () => Promise<void>; copiar: (u: string) => void }) {
  const { editor, aviso } = useMarketing();
  const [cuando, setCuando] = useState("");
  const [url, setUrl] = useState("");
  const [ahora] = useState(() => Date.now());
  const conDirecto = sala.modo !== "video";
  const hacer = async (f: () => Promise<void>, ok: string) => { try { await f(); aviso(ok); await leer(); return true; } catch (e) { aviso((e as Error).message); return false; } };
  return (
    <section>
      {editor && <form className="sl-nueva" onSubmit={(e) => { e.preventDefault(); void hacer(() => crearSesion(sala, new Date(cuando).toISOString(), url.trim()), "Fecha añadida").then((ok) => { if (ok) { setCuando(""); setUrl(""); } }); }}>
        <label className="sl-campo">Día y hora<input type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} required /></label>
        {conDirecto && <label className="sl-campo">Enlace del directo (YouTube)<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Se puede poner después" /></label>}
        <button className="btn primary" disabled={!cuando}>Añadir fecha</button>
      </form>}
      {!sesiones.length && <p className="empty">Aún no hay fechas. Añade la primera: el enlace de la clase es siempre el mismo y abre la fecha que toca.</p>}
      <div className="sl-lista">{sesiones.map((x) => {
        const f = faseSesion(sala, x, ahora);
        return <div key={x.id} className="sl-fila sl-fecha">
          <span className="sl-nom">{f === "antes" && editor ? <input type="datetime-local" aria-label="Día y hora" defaultValue={paraInput(x.empieza)} key={x.empieza} onBlur={(e) => { const v = e.target.value; if (v && v !== paraInput(x.empieza)) void hacer(() => guardarSesion(x.id, { empieza: new Date(v).toISOString() }), "Fecha cambiada"); }} /> : <b>{fechaCorta(x.empieza)}</b>}</span>
          {conDirecto && f !== "fin" ? <input type="url" aria-label="Enlace del directo" placeholder="Enlace del directo" defaultValue={x.directo ?? ""} disabled={!editor}
            onBlur={(e) => { const v = e.target.value.trim(); if (v === (x.directo ?? "")) return; if (v && !fuenteDe(v)) { aviso("Ese enlace no es de YouTube"); return; } void hacer(() => guardarSesion(x.id, { directo: v || null }), "Enlace guardado"); }} /> : <span />}
          <span><i className={"pill" + (f === "fin" ? "" : f === "antes" ? " warn" : " good")}>{f === "fin" ? "Terminada" : f === "antes" ? "Programada" : "Ahora"}</i></span>
          <span className="sl-acc"><button type="button" className="btn mini" onClick={() => copiar(enlaceClase(sala.slug, x.id))}>Enlace de esta fecha</button>
            {editor && <button type="button" className="frm-x" aria-label="Borrar fecha" onClick={() => { if (window.confirm("¿Borrar esta fecha con su chat y su asistencia? No se puede deshacer.")) void hacer(() => borrarSesion(x.id), "Fecha borrada"); }}>✕</button>}</span>
        </div>;
      })}</div>
    </section>
  );
}

function MomentosIA({ momentos, alCambiar }: { momentos: MomentoParticipantesIA[]; alCambiar: (m: MomentoParticipantesIA[]) => void }) {
  const { aviso } = useMarketing();
  const ordenados = [...momentos].sort((a, b) => a.desde_s - b.desde_s);
  const anadir = () => {
    const ult = ordenados[ordenados.length - 1];
    const ini = ult ? finMomento(ult) : 0;
    alCambiar([...momentos, { id: nuevoId(), desde_s: ini, hasta_s: ini + 180, indicacion: "", cantidad: 0 }]);
  };
  const editar = (id: string, cambio: Partial<MomentoParticipantesIA>) => {
    alCambiar(momentos.map((m) => (m.id === id ? { ...m, ...cambio } : m)));
  };
  const borrar = (id: string) => alCambiar(momentos.filter((m) => m.id !== id));

  return (
    <div className="sl-moms">
      <div className="sl-box-cab">
        <b>🎯 Momentos y tipo de mensajes (opcional)</b>
        <span className="frm-mut">Define tramos de la clase para guiar qué comentan cuando participa gente (o lanzar 1–5 mensajes puntuales en ese tramo).</span>
      </div>
      {ordenados.map((m) => (
        <FilaMomentoIA key={m.id} m={m} editar={(c) => editar(m.id, c)} borrar={() => borrar(m.id)} aviso={aviso} />
      ))}
      <button type="button" className="btn mini" onClick={anadir}>+ Añadir momento</button>
    </div>
  );
}

function FilaMomentoIA({ m, editar, borrar, aviso }: {
  m: MomentoParticipantesIA;
  editar: (c: Partial<MomentoParticipantesIA>) => void;
  borrar: () => void;
  aviso: (t: string) => void;
}) {
  const [desde, setDesde] = useState(hms(m.desde_s));
  const [hasta, setHasta] = useState(hms(finMomento(m)));
  const [ind, setInd] = useState(m.indicacion);
  return (
    <div className="sl-mom">
      <label className="sl-campo">Desde<input value={desde} onChange={(e) => setDesde(e.target.value)} onBlur={() => {
        const s = aSegundos(desde);
        if (s === null) { aviso("Escribe el minuto como 5:00 o 12:30"); setDesde(hms(m.desde_s)); return; }
        if (s !== m.desde_s) editar({ desde_s: s });
      }} /></label>
      <label className="sl-campo">Hasta<input value={hasta} onChange={(e) => setHasta(e.target.value)} onBlur={() => {
        const s = aSegundos(hasta);
        if (s === null) { aviso("Escribe el minuto como 8:00 o 15:00"); setHasta(hms(finMomento(m))); return; }
        if (s !== m.hasta_s) editar({ hasta_s: s });
      }} /></label>
      <label className="sl-campo sl-mom-ind">
        Qué tipo de mensajes poner
        <input value={ind} maxLength={240} placeholder="Ej: Saludar y decir desde qué ciudad se conectan" onChange={(e) => setInd(e.target.value)} onBlur={() => { if (ind !== m.indicacion) editar({ indicacion: ind.trim() }); }} />
      </label>
      <label className="sl-campo">
        Mensajes puntuales
        <select value={String(m.cantidad ?? 0)} onChange={(e) => editar({ cantidad: Number(e.target.value) })}>
          <option value="0">0 (solo al escribir gente)</option>
          <option value="1">1 mensaje en el tramo</option>
          <option value="2">2 mensajes en el tramo</option>
          <option value="3">3 mensajes en el tramo</option>
          <option value="4">4 mensajes en el tramo</option>
          <option value="5">5 mensajes en el tramo</option>
        </select>
      </label>
      <button type="button" className="frm-x" aria-label="Borrar momento" onClick={borrar}>✕</button>
    </div>
  );
}
