"use client";
// Una clase: Preparar (vídeo, textos y guion por minutos), Fechas, Dirigir (en marcha) y Resultados.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { subirImagen } from "@/landings/datos";
import { useMarketing } from "@/marketing/Contexto";
import { crearSesion, borrarSesion, copiarMiniatura, enlaceClase, guardarSala, guardarSesion, leerSala, type Sala, type SesionFecha, type SesionFila } from "../datos";
import { aSegundos, cuandoPedirNombre, finMomento, fuenteDe, hms, miniaturaPendiente, nuevoId, parsearNombres, type Ajustes, type AjustesIA, type AjustesParticipantesIA, type AjustesReplay, type MomentoParticipantesIA, type RitmoParticipantes } from "../modelo";
import { Dirigir } from "./Dirigir";
import { Guion } from "./Guion";
import { Resultados } from "./Resultados";
import { faseSesion, fechaCorta, MODOS } from "./VistaSalas";

type Pest = "preparar" | "fechas" | "dirigir" | "resultados";
const PEST: [Pest, string][] = [["preparar", "Preparar"], ["fechas", "Fechas"], ["dirigir", "Dirigir"], ["resultados", "Resultados"]];

export function VistaSala({ id }: { id: string }) {
  const { editor, aviso } = useMarketing();
  const [d, setD] = useState<{ sala: Sala; sesiones: SesionFecha[]; previa: SesionFila | null } | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [pest, setPest] = useState<Pest>(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("p") === "dirigir" ? "dirigir" : "preparar"));
  const leer = () => leerSala(id).then(setD, (e) => setError(String(e.message ?? e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [id]);
  if (error) return <div className="frm-nuevo"><p>No se pudo abrir la clase: {error}</p></div>;
  if (d === undefined) return <div className="center">Cargando…</div>;
  if (!d) return <div className="frm-nuevo"><p>Esta clase ya no existe. <Link href="/salas">Ver todas</Link></p></div>;
  const { sala, sesiones, previa } = d;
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
      {pest === "preparar" && <fieldset disabled={!editor} className="sl-fs"><Preparar sala={sala} guardar={guardar} sesiones={sesiones} irA={setPest} copiar={copiar} /></fieldset>}
      {pest === "fechas" && <Fechas sala={sala} sesiones={sesiones} leer={leer} copiar={copiar} />}
      {pest === "dirigir" && <Dirigir sala={sala} sesiones={sesiones} previa={previa} leer={leer} alGuion={(guion) => setD((x) => x && { ...x, sala: { ...x.sala, guion } })} />}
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

const PASOS = ["Clase y vídeo", "Entrada y chat", "IA y guion", "Venta, cierre y replay"];

function Preparar({ sala, guardar, sesiones, irA, copiar }: {
  sala: Sala; guardar: (c: Partial<Sala>) => Promise<boolean>; sesiones: SesionFecha[];
  irA: (p: Pest) => void; copiar: (u: string) => void;
}) {
  const { aviso } = useMarketing();
  const [paso, setPaso] = useState(0);
  const [estado, setEstado] = useState<"ok" | "guardando" | "error">("ok");
  const [ahora] = useState(() => Date.now());
  const g = async (c: Partial<Sala>) => { setEstado("guardando"); const ok = await guardar(c); setEstado(ok ? "ok" : "error"); return ok; };
  const a = sala.ajustes, aj = (c: Partial<Ajustes>) => g({ ajustes: { ...a, ...c } });
  const ia = a.ia_carlos ?? {}, setIa = (c: Partial<AjustesIA>) => aj({ ia_carlos: { ...ia, ...c } });
  const part = a.ia_participantes ?? {}, setPart = (c: Partial<AjustesParticipantesIA>) => aj({ ia_participantes: { ...part, ...c } });
  const rep = a.replay ?? {}, setRep = (c: Partial<AjustesReplay>) => aj({ replay: { ...rep, ...c } });
  const modoNombre = cuandoPedirNombre(a);
  const proxima = [...sesiones].filter((x) => faseSesion(sala, x, ahora) !== "fin").sort((x, y) => x.empieza.localeCompare(y.empieza))[0];
  const ir = (n: number) => { setPaso(n); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); };

  const checks: [boolean, string][] = [
    [!!sala.nombre.trim(), "Nombre de la clase"],
    [sala.modo === "directo" || (!!sala.video && !!fuenteDe(sala.video)), sala.modo === "directo" ? "Emisión en directo" : "Vídeo de la clase válido"],
    [sala.modo === "directo" || !!sala.duracion_s, "Duración del vídeo"],
    [!!proxima, "Fecha programada"],
    [!a.fin_boton || /^https?:\/\//.test(a.fin_url ?? ""), "Botón de venta con enlace"],
  ];

  return (
    <section className="sl-prep sl-wiz">
      <ol className="sl-pasos">{PASOS.map((t, n) => (
        <li key={t}><button type="button" aria-current={paso === n ? "step" : undefined} className={n < paso ? "hecho" : ""} onClick={() => ir(n)}><i>{n + 1}</i><span>{t}</span></button></li>
      ))}</ol>
      <p className={"sl-guardado " + estado}>{estado === "guardando" ? "Guardando…" : estado === "error" ? "⚠️ No se guardó el último cambio" : "✓ Cambios guardados automáticamente"}</p>

      {paso === 0 && <div className="sl-paso">
        <h2>1 · Clase y vídeo</h2>
        <Campo t="Nombre de la clase" v={sala.nombre} alCambiar={(v) => v.trim() && g({ nombre: v.trim() })} />
        <p className="sl-lbl">¿Cómo se emite?</p>
        <div className="sl-modos">{MODOS.map((m) => <button key={m.k} type="button" aria-pressed={sala.modo === m.k} onClick={() => g({ modo: m.k })}><b>{m.ico} {m.t}</b><span>{m.d}</span></button>)}</div>
        {sala.modo !== "directo" && <div className="sl-campos">
          <Campo t="Enlace del vídeo" v={sala.video ?? ""} ph="https://youtu.be/…" ayuda={sala.video && !fuenteDe(sala.video) ? "⚠️ Tiene que ser de YouTube (oculto sirve) o un .mp4" : "YouTube en «oculto» o archivo .mp4."} alCambiar={(v) => g({ video: v.trim() || null })} />
          <Campo t="Cuánto dura" v={sala.duracion_s ? hms(sala.duracion_s) : ""} ph="1:15:00" ayuda="Al llegar aquí acaba la clase." alCambiar={(v) => {
            const s = v.trim() ? aSegundos(v) : null;
            if (v.trim() && !s) aviso("Escríbelo como 1:15:00 o 75:00"); else void g({ duracion_s: s });
          }} />
        </div>}
        <ImagenEspera sala={sala} aj={aj} />
        {sala.modo !== "video" && <p className="frm-mut">El enlace del directo (StreamYard / YouTube Live) se pone en cada fecha.</p>}
        <div className="sl-box">
          <b>📅 Fecha</b>
          <span className="frm-mut">{proxima ? "Próxima: " + fechaCorta(proxima.empieza) : "Aún no hay fecha. Con el enlace ya pueden entrar y chatear."}</span>
          <div className="sl-acc"><button type="button" className="btn mini" onClick={() => irA("fechas")}>{proxima ? "Ver fechas" : "+ Añadir fecha"}</button>
            <button type="button" className="btn mini" onClick={() => copiar(enlaceClase(sala.slug))}>🔗 Copiar enlace público</button></div>
        </div>
        <details className="sl-mas"><summary>Opciones avanzadas</summary><div className="sl-campos">
          <Campo t="Dirección del enlace" v={sala.slug} ayuda={"…/clase/" + sala.slug} alCambiar={(v) => g({ slug: v.trim().toLowerCase() })} />
        </div></details>
      </div>}

      {paso === 1 && <div className="sl-paso">
        <h2>2 · Entrada y chat</h2>
        <Campo t="Título que ven ellas (opcional)" v={a.titulo ?? ""} ph={sala.nombre} alCambiar={(v) => aj({ titulo: v })} />
        <p className="sl-lbl">¿Cuándo pedimos el nombre?</p>
        <div className="sl-seg">
          <button type="button" aria-pressed={modoNombre === "chat"} disabled={!!a.pedir_email} onClick={() => aj({ pedir_nombre: "chat" })}><b>💬 Al escribir en el chat</b><span>Entran directas a ver la clase (recomendado)</span></button>
          <button type="button" aria-pressed={modoNombre === "entrada"} onClick={() => aj({ pedir_nombre: "entrada" })}><b>🚪 Al entrar</b><span>Pantalla pidiendo el nombre antes de ver el vídeo</span></button>
        </div>
        <label className="ck"><input type="checkbox" checked={!!a.pedir_email} onChange={(e) => aj({ pedir_email: e.target.checked, ...(e.target.checked ? { pedir_nombre: "entrada" } : {}) })} /> Pedir también el email al entrar</label>
        {modoNombre === "entrada" && <Campo area t="Texto de bienvenida (opcional)" v={a.bienvenida ?? ""} ph="Ten a mano papel y boli…" alCambiar={(v) => aj({ bienvenida: v })} />}
        <Campo t="Nombre del equipo en el chat" v={a.equipo ?? ""} ph="Carlos" alCambiar={(v) => aj({ equipo: v })} />
      </div>}

      {paso === 2 && <div className="sl-paso">
        <h2>3 · IA y guion</h2>
        <div className="sl-box">
          <label className="ck sl-box-ck"><input type="checkbox" checked={!!ia.activa} onChange={(e) => setIa({ activa: e.target.checked, auto: ia.auto ?? true })} /><b>🤖 IA respondiendo como Carlos</b></label>
          {ia.activa && <>
            <div className="sl-seg">
              <button type="button" aria-pressed={ia.auto !== false} onClick={() => setIa({ auto: true })}><b>⚡ Automático</b><span>Responde sola a dudas reales</span></button>
              <button type="button" aria-pressed={ia.auto === false} onClick={() => setIa({ auto: false })}><b>👀 Solo sugerir</b><span>Revisas en Dirigir antes de enviar</span></button>
            </div>
            <details className="sl-mas"><summary>Opciones avanzadas</summary><div className="sl-campos">
              <Campo t="Nombre con el que firma" v={ia.nombre ?? ""} ph={a.equipo || "Carlos"} alCambiar={(v) => setIa({ nombre: v.trim() })} />
              <Campo t="Tono / instrucciones" v={ia.tono ?? ""} ph="Cercano, directo, sin dar precio" alCambiar={(v) => setIa({ tono: v })} />
            </div>
              <Campo area t="Qué debe saber de esta clase" v={ia.contexto ?? ""} ph="Resumen de la clase, cómo funciona el programa, dudas frecuentes…" alCambiar={(v) => setIa({ contexto: v })} />
            </details>
          </>}
        </div>
        <div className="sl-box">
          <label className="ck sl-box-ck"><input type="checkbox" checked={!!part.activa} onChange={(e) => setPart({ activa: e.target.checked, ritmo: part.ritmo ?? "medio", responder_oyentes: part.responder_oyentes ?? true })} /><b>💬 Participantes IA</b></label>
          <span className="frm-mut">Participan cuando escribe la gente real y en los momentos que indiques.</span>
          {part.activa && <>
            <div className="sl-seg">{([
              ["suave", "🌿 Suave", "De vez en cuando"], ["medio", "💬 Medio", "Acompañan la conversación"], ["animado", "🔥 Activo", "Muy participativas"],
            ] as [RitmoParticipantes, string, string][]).map(([k, t, d]) => (
              <button key={k} type="button" aria-pressed={(part.ritmo ?? "medio") === k} onClick={() => setPart({ ritmo: k })}><b>{t}</b><span>{d}</span></button>
            ))}</div>
            <MomentosIA momentos={part.momentos ?? []} alCambiar={(momentos) => setPart({ momentos })} />
            <details className="sl-mas"><summary>Opciones avanzadas</summary>
              <label className="ck"><input type="checkbox" checked={part.responder_oyentes !== false} onChange={(e) => setPart({ responder_oyentes: e.target.checked })} /> Responder a oyentes reales como otra clienta más</label>
              <Campo area t="Indicación general" v={part.indicacion ?? ""} ph="Mensajes cercanos de mujeres 40+ que han probado muchas dietas…" alCambiar={(v) => setPart({ indicacion: v.trim() || undefined })} />
              <Campo t="Nombres (separados por comas)" v={(part.nombres ?? []).join(", ")} ph="Carmen, Laura, Elena…" ayuda="Vacío = elenco realista automático." alCambiar={(v) => { const l = parsearNombres(v); void setPart({ nombres: l.length ? l : undefined }); }} />
            </details>
          </>}
        </div>
        <Guion sala={sala} guardar={g} />
      </div>}

      {paso === 3 && <div className="sl-paso">
        <h2>4 · Venta, cierre y replay</h2>
        <div className="sl-campos">
          <Campo t="Texto del botón de venta" v={a.fin_boton ?? ""} ph="Agendar mi llamada" alCambiar={(v) => aj({ fin_boton: v })} />
          <Campo t="Enlace de venta" v={a.fin_url ?? ""} ph="https://…" tipo="url" alCambiar={(v) => aj({ fin_url: v.trim() })} />
        </div>
        <Campo area t="Texto al terminar" v={a.fin_texto ?? ""} ph="Gracias por venir." alCambiar={(v) => aj({ fin_texto: v })} />
        <div className="sl-box">
          <label className="ck sl-box-ck"><input type="checkbox" checked={!!rep.activo} onChange={(e) => setRep({ activo: e.target.checked })} /><b>🎬 Replay al terminar</b></label>
          {rep.activo && <div className="sl-campos">
            <label className="sl-campo">Disponible hasta (opcional)
              <input type="datetime-local" value={rep.hasta ? paraInput(rep.hasta) : ""} onChange={(e) => { const v = e.target.value; void setRep({ hasta: v ? new Date(v).toISOString() : undefined }); }} />
              <small>Vacío = sin fecha límite.</small></label>
            <Campo t="Vídeo del replay (opcional)" v={rep.video ?? ""} ph="https://youtu.be/… o .mp4" ayuda={rep.video && !fuenteDe(rep.video) ? "⚠️ Enlace no válido" : "Vacío = usa el vídeo de la clase o del directo."} alCambiar={(v) => setRep({ video: v.trim() || undefined })} />
          </div>}
        </div>
        <div className="sl-box sl-resumen">
          <b>{checks.every(([ok]) => ok) ? "✅ Todo listo" : "Revisa antes de empezar"}</b>
          <ul>{checks.map(([ok, t]) => <li key={t} className={ok ? "ok" : "no"}>{ok ? "✓" : "•"} {t}</li>)}</ul>
          <div className="sl-acc">
            <button type="button" className="btn primary" onClick={() => irA("dirigir")}>Ir a Dirigir</button>
            <a className="btn" href={enlaceClase(sala.slug)} target="_blank" rel="noopener">Abrir la sala</a>
          </div>
        </div>
      </div>}

      <div className="sl-nav">
        <button type="button" className="btn" disabled={paso === 0} onClick={() => ir(paso - 1)}>← Anterior</button>
        <span className="sp" />
        {paso < PASOS.length - 1 && <button type="button" className="btn primary" onClick={() => ir(paso + 1)}>Siguiente →</button>}
      </div>
    </section>
  );
}

/** Imagen que se ve antes de empezar: la miniatura del vídeo de YouTube, que se copia sola, u otra subida a mano. */
function ImagenEspera({ sala, aj }: { sala: Sala; aj: (c: Partial<Ajustes>) => Promise<boolean> }) {
  const { editor, aviso } = useMarketing();
  const [va, setVa] = useState(false);
  const [falla, setFalla] = useState<string | null>(null);
  const a = sala.ajustes, guardar = useRef(aj), intentado = useRef<string | null>(null), fichero = useRef<HTMLInputElement>(null);
  const actual = useRef(sala);
  useEffect(() => { guardar.current = aj; actual.current = sala; });
  const pendiente = editor ? miniaturaPendiente(sala) : null;
  useEffect(() => {
    if (!pendiente || intentado.current === pendiente) return;
    intentado.current = pendiente;
    copiarMiniatura(sala.empresa_id, pendiente)
      // Si mientras tanto se ha cambiado el vídeo o se ha subido otra imagen, manda eso.
      .then((miniatura) => { setFalla(null); if (miniaturaPendiente(actual.current) === pendiente) return guardar.current({ miniatura, miniatura_de: pendiente }); })
      .catch((e) => {
        setFalla((e as Error).message);
        // La que había era de otro vídeo.
        if (actual.current.ajustes.miniatura && miniaturaPendiente(actual.current) === pendiente) void guardar.current({ miniatura: undefined });
      });
  }, [pendiente, sala.empresa_id]);
  const subir = async (f: File | undefined) => {
    if (!f) return;
    setVa(true);
    try { await guardar.current({ miniatura: await subirImagen(sala.empresa_id, f), miniatura_de: "propia" }); setFalla(null); } catch (e) { aviso((e as Error).message); }
    setVa(false);
  };
  const deYoutube = sala.modo !== "directo" && fuenteDe(sala.video)?.tipo === "youtube";
  return (
    <div className="sl-box sl-espera">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {a.miniatura && <img src={a.miniatura} alt="Imagen de la espera" />}
      <div><b>🖼️ Imagen de la espera</b>
        <span className="frm-mut">{falla && !a.miniatura ? falla : "Se ve antes de empezar, al lado del título y la cuenta atrás." + (deYoutube ? "" : " Con un vídeo de YouTube se pone sola su miniatura.")}</span>
        <div className="sl-acc">
          <input ref={fichero} type="file" accept="image/*" hidden onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" className="btn mini" disabled={va} onClick={() => fichero.current?.click()}>{va ? "Subiendo…" : a.miniatura ? "Cambiar imagen" : "Subir imagen"}</button>
          {deYoutube && (a.miniatura_de === "propia" || a.miniatura_de === "quitada") && <button type="button" className="btn mini" onClick={() => { intentado.current = null; void aj({ miniatura_de: undefined }); }}>Usar la del vídeo</button>}
          {a.miniatura && <button type="button" className="btn mini ghost" onClick={() => aj({ miniatura: undefined, miniatura_de: "quitada" })}>Quitar</button>}
        </div></div>
    </div>
  );
}

/** ISO → valor de <input type="datetime-local"> en la hora de este ordenador. */
const paraInput = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function Fechas({ sala, sesiones, leer, copiar }: { sala: Sala; sesiones: SesionFecha[]; leer: () => Promise<void>; copiar: (u: string) => void }) {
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
      {!sesiones.length && <p className="empty">Aún no hay fechas: con el enlace ya pueden entrar y chatear, sin cuenta atrás. Añade la primera y les saldrá sola: el enlace de la clase es siempre el mismo y abre la fecha que toca.</p>}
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
