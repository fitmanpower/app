"use client";
// Dirigir la clase mientras se da: destacar comentarios en pantalla, escribir como equipo, lanzar lo del guion y moderar.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { anadirAlGuion, bloquear, escribirEquipo, escuchar, guardarSesion, leerDentro, leerMensajes, leerSala, ocultarMensaje, type Dentro, type MensajePanel, type Sala, type SesionFila } from "../datos";
import { botonActivo, cuando, encuestaActiva, enPantalla, falta, hms, lineasChat, nombreEquipo, nuevaCue, type Cue, type EnPantalla } from "../modelo";
import { Escenario } from "../Escenario";
import { Encuesta, LineaChat } from "../publico/Sala";
import { faseSesion, fechaCorta } from "./VistaSalas";
import { FilaCue } from "./Guion";

const mesDe = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { month: "long", year: "numeric" });

export function Dirigir({ sala, sesiones, leer, alGuion }: { sala: Sala; sesiones: SesionFila[]; leer: () => Promise<void>; alGuion: (g: Cue[]) => void }) {
  const [ahora] = useState(() => Date.now());
  // De partida, la que está en marcha; si no, la siguiente; si no, la última.
  const toca = sesiones.find((x) => !["antes", "fin"].includes(faseSesion(sala, x, ahora)))
    ?? [...sesiones].reverse().find((x) => faseSesion(sala, x, ahora) === "antes") ?? sesiones[0];
  const [sel, setSel] = useState<string | null>(null);
  const s = sesiones.find((x) => x.id === sel) ?? toca;
  if (!s) return <p className="empty">Añade una fecha en «Fechas» para poder dirigir la clase.</p>;
  return <>
    {sesiones.length > 1 && <label className="sl-sel">Fecha <select value={s.id} onChange={(e) => setSel(e.target.value)}>{sesiones.map((x) => <option key={x.id} value={x.id}>{fechaCorta(x.empieza)}</option>)}</select></label>}
    <Mesa key={s.id} sala={sala} inicial={s} leer={leer} alGuion={alGuion} />
  </>;
}

function Mesa({ sala, inicial, leer, alGuion }: { sala: Sala; inicial: SesionFila; leer: () => Promise<void>; alGuion: (g: Cue[]) => void }) {
  const { editor, aviso } = useMarketing();
  const [s, setS] = useState(inicial);
  const [ms, setMs] = useState<MensajePanel[]>([]);
  const [d, setD] = useState<Dentro | null>(null);
  const [t, setT] = useState(0);
  const [x, setX] = useState("");
  const [yo, setYo] = useState(() => { try { return localStorage.getItem("fmpSalaEquipo") ?? ""; } catch { return ""; } });
  const dif = useRef(0), caja = useRef<HTMLDivElement>(null), abajo = useRef(true);
  const ya = useCallback(() => Date.now() + dif.current, []);

  const traer = useCallback(async () => {
    const p = Date.now();
    try {
      const [m, q, f] = await Promise.all([leerMensajes(inicial.id), leerDentro(inicial.id), leerSala(inicial.sala_id)]);
      dif.current = Date.parse(q.ahora) - (p + Date.now()) / 2;
      setMs(m); setD(q);
      const y = f?.sesiones.find((z) => z.id === inicial.id);
      if (y) setS(y);
    } catch { /* se reintenta en la siguiente vuelta */ }
  }, [inicial.id, inicial.sala_id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void traer();
    let pronto = 0;
    const luego = () => { window.clearTimeout(pronto); pronto = window.setTimeout(traer, 250); };
    const dejar = escuchar(inicial.id, { msj: luego, sesion: luego, estado: () => {} });
    const a = setInterval(traer, 4000), b = setInterval(() => setT(ya()), 500);
    return () => { clearInterval(a); clearInterval(b); window.clearTimeout(pronto); dejar(); };
  }, [traer, inicial.id, ya]);

  const ini = Date.parse(s.empieza), seg = Math.floor((t - ini) / 1000), equipo = nombreEquipo(sala.ajustes);
  const vista = useMemo(() => ({ id: s.id, guion: sala.guion, lanzados: s.lanzados ?? {}, en_pantalla: s.en_pantalla, empieza: s.empieza, ajustes: sala.ajustes }), [sala, s]);
  const por = useMemo(() => new Map(ms.map((m) => [m.id, m])), [ms]);
  const lineas = useMemo(() => lineasChat(vista, ms.map((m) => ({ id: m.id, n: m.nombre, t: m.texto, e: m.equipo, o: false, a: m.created_at })), seg), [vista, ms, seg]);
  const n = lineas.length;
  useEffect(() => { const c = caja.current; if (c && abajo.current) c.scrollTop = c.scrollHeight; }, [n]);
  if (!t) return <div className="center">Cargando…</div>;

  const fase = faseSesion(sala, s, t), vivo = fase !== "antes" && fase !== "fin";
  const cambiar = async (c: Partial<SesionFila>, ok?: string) => {
    const antes = s; setS({ ...s, ...c });
    try { await guardarSesion(s.id, c); if (ok) aviso(ok); if (c.empieza || c.terminada_at !== undefined) await leer(); } catch (e) { setS(antes); aviso("No se pudo: " + (e as Error).message); }
  };
  const hacer = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) aviso(ok); await traer(); } catch (e) { aviso("No se pudo: " + (e as Error).message); } };
  const destacar = (p: EnPantalla | null) => cambiar({ en_pantalla: p && { ...p, desde: new Date(ya()).toISOString() } });
  const decir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!x.trim()) return;
    try { localStorage.setItem("fmpSalaEquipo", yo.trim()); } catch { /* sin almacenamiento */ }
    abajo.current = true;
    await hacer(async () => { await escribirEquipo(s, yo.trim() || equipo, x.trim().slice(0, 500)); setX(""); });
  };
  // Guardar una pregunta real para otras fechas: en el mismo segundo en que se hizo, con el nombre de quien la hizo y su edición.
  const guardarPregunta = (m: MensajePanel) => hacer(async () => alGuion(await anadirAlGuion(sala.id, [{
    ...nuevaCue("anterior", Math.max(0, (Date.parse(m.created_at) - ini) / 1000)), nombre: m.nombre, texto: m.texto.slice(0, 400), origen: mesDe(s.empieza), no_en: s.id,
  }])), "Guardada en el guion");
  const lanzar = (c: Cue) => cambiar({ lanzados: { ...s.lanzados, [c.id]: Math.max(0, seg) }, ...(c.pantalla ? { en_pantalla: null } : {}) }, "Lanzado");
  const enc = vivo ? encuestaActiva(vista, seg) : null, bot = vivo ? botonActivo(vista, seg) : null;
  const arriba = vivo ? enPantalla(vista, seg) : s.en_pantalla;

  return (
    <div className="sl-mesa">
      <div className="sl-estado">
        <i className={"pill" + (vivo ? " good" : "")}>{fase === "antes" ? `Empieza en ${hms(-seg)}` : fase === "fin" ? "Terminada" : `${fase === "video" ? "🎬 Vídeo" : fase === "directo" ? "🔴 En directo" : "Esperando el directo"} · ${hms(seg)}`}</i>
        {d && <span><b>{d.dentro}</b> dentro · <b>{d.han_entrado}</b> en total · <b>{d.clics}</b> clics</span>}
        <span className="sp" />
        {editor && fase === "antes" && <button type="button" className="btn primary" onClick={() => window.confirm("¿Empezar la clase ahora mismo?") && cambiar({ empieza: new Date(ya()).toISOString() })}>Empezar ahora</button>}
        {editor && fase === "video" && sala.modo === "mixto" && <button type="button" className="btn primary" onClick={() => cambiar({ directo_desde: new Date(ya()).toISOString() })}>Pasar al directo</button>}
        {editor && vivo && <button type="button" className="btn danger" onClick={() => window.confirm("¿Terminar la clase? Se cierra el vídeo y el chat para todas.") && cambiar({ terminada_at: new Date(ya()).toISOString() })}>Terminar</button>}
        {editor && s.terminada_at && <button type="button" className="btn" onClick={() => cambiar({ terminada_at: null })}>Reabrir</button>}
      </div>
      <div className="sl-cols">
        <div className="sl-col1">
          <Escenario fase={fase} video={sala.video} directo={s.directo || sala.directo} seg={() => (ya() - ini) / 1000} destacado={arriba} equipo={equipo} sinSonido>
            <p>{fase === "antes" ? "Aún no ha empezado" : fase === "fin" ? "Terminada" : "Falta el enlace del directo: ponlo en «Fechas»"}</p></Escenario>
          {editor && s.en_pantalla && <button type="button" className="btn sl-quitar" onClick={() => destacar(null)}>✕ Quitar de la pantalla</button>}
          {bot && <p className="frm-mut">🔗 Botón puesto: <b>{bot.texto}</b></p>}
          {enc && <Encuesta e={enc} votos={d?.votos[enc.id] ?? {}} />}
          <div className="sl-gui"><h2>Guion</h2>
          {!sala.guion.length && <p className="frm-mut">Vacío. Se prepara en «Preparar».</p>}
          <ol className="sl-cues">{sala.guion.filter((c) => c.no_en !== s.id).sort((a, b) => cuando(a, vista.lanzados) - cuando(b, vista.lanzados)).map((c) => {
            const q = cuando(c, vista.lanzados), salio = seg >= q;
            return <li key={c.id} className={"sl-cue" + (salio && vivo ? " salio" : "")}><FilaCue c={c} s={q} equipo={equipo} />
              {editor && vivo && !falta(c) && <button type="button" className="btn mini" onClick={() => lanzar(c)}>{salio ? "Otra vez" : "Lanzar ya"}</button>}</li>;
          })}</ol></div>
        </div>
        <div className="sl-chat">
          <div className="sala-ls" ref={caja} onScroll={(e) => { const c = e.currentTarget; abajo.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60; }}>
            {!n && <p className="sala-vacio">Aún no ha escrito nadie.</p>}
            {lineas.map((l) => {
              const m = l.mid ? por.get(l.mid) : undefined, on = !!m && s.en_pantalla?.id === "m" + m.id;
              return <div key={l.k} className={m?.oculto ? "sl-oculto" : ""}><LineaChat l={l}>{m && editor && <span className="sl-acc">
                {!m.oculto && <button type="button" className={"btn mini" + (on ? " on" : "")} onClick={() => destacar(on ? null : { id: "m" + m.id, tipo: m.equipo ? "equipo" : "chat", nombre: m.nombre, texto: m.texto })}>{on ? "Quitar" : "📺 A pantalla"}</button>}
                {!m.equipo && !m.oculto && <button type="button" className="btn mini" onClick={() => guardarPregunta(m)} title="Saldrá en este minuto en las próximas fechas, como pregunta de esta edición">⭐ Guardar</button>}
                <button type="button" className="btn mini ghost" onClick={() => { if (on) void destacar(null); void hacer(() => ocultarMensaje(m.id, !m.oculto)); }}>{m.oculto ? "Mostrar" : "Ocultar"}</button>
                {m.visita_id && <button type="button" className="btn mini ghost" onClick={() => window.confirm(`¿Desactivar los comentarios de ${m.nombre}?`) && hacer(() => bloquear(m.visita_id!, true), "Ya no puede escribir")}>Silenciar</button>}
              </span>}</LineaChat></div>;
            })}
          </div>
          {editor && fase !== "fin" && <form onSubmit={decir}>
            <input value={yo} onChange={(e) => setYo(e.target.value)} placeholder="Tu nombre" aria-label="Tu nombre" maxLength={40} className="sl-yo" />
            <input value={x} onChange={(e) => setX(e.target.value)} placeholder="Escribe como equipo…" aria-label="Mensaje del equipo" maxLength={500} />
            <button className="btn primary" disabled={!x.trim()}>Enviar</button></form>}
        </div>
      </div>
    </div>
  );
}
