"use client";
// Dirigir la clase mientras se da: destacar comentarios, responder como Carlos (manual o con IA), resolver Q&A y moderar.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { anadirAlGuion, bloquear, escribirEquipo, escuchar, guardarSesion, leerDentro, leerMensajes, leerSala, ocultarMensaje, pulsoParticipantesIA, resolverQaServidor, responderConIA, type Dentro, type MensajePanel, type Sala, type SesionFecha, type SesionFila } from "../datos";
import { botonActivo, cuando, encuestaActiva, enPantalla, falta, hms, lineasChat, momentosPendientes, nombreEquipo, nuevaCue, qaPendientes, type Cue, type EnPantalla } from "../modelo";
import { Escenario } from "../Escenario";
import { Encuesta, LineaChat } from "../publico/Sala";
import { faseSesion, fechaCorta } from "./VistaSalas";
import { FilaCue } from "./Guion";

const mesDe = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { month: "long", year: "numeric" });

export function Dirigir({ sala, sesiones, previa, leer, alGuion }: { sala: Sala; sesiones: SesionFecha[]; /** Sin fechas: el chat de las que ya han entrado. */ previa: SesionFila | null; leer: () => Promise<void>; alGuion: (g: Cue[]) => void }) {
  const [ahora] = useState(() => Date.now());
  const toca = sesiones.find((x) => !["antes", "fin"].includes(faseSesion(sala, x, ahora)))
    ?? [...sesiones].reverse().find((x) => faseSesion(sala, x, ahora) === "antes") ?? sesiones[0];
  const [sel, setSel] = useState<string | null>(null);
  const s = sesiones.find((x) => x.id === sel) ?? toca ?? previa;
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
  const [iaOcupada, setIaOcupada] = useState<number | null>(null);
  const [yo, setYo] = useState(() => { try { return localStorage.getItem("fmpSalaEquipo") ?? ""; } catch { return ""; } });
  const dif = useRef(0), caja = useRef<HTMLDivElement>(null), abajo = useRef(true);
  const qaDisparados = useRef(new Set<string>());
  const momentosDisparados = useRef<Record<string, number>>({});
  const ya = useCallback(() => Date.now() + dif.current, []);

  const traer = useCallback(async () => {
    const p = Date.now();
    try {
      const [m, q, f] = await Promise.all([leerMensajes(inicial.id), leerDentro(inicial.id), leerSala(inicial.sala_id)]);
      dif.current = Date.parse(q.ahora) - (p + Date.now()) / 2;
      setMs(m); setD(q);
      const y = [...(f?.sesiones ?? []), f?.previa].find((z) => z?.id === inicial.id);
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

  const ini = Date.parse(s.empieza ?? ""), seg = Math.floor((t - ini) / 1000), equipo = nombreEquipo(sala.ajustes);
  const vista = useMemo(() => ({
    id: s.id, guion: sala.guion, lanzados: s.lanzados ?? {}, en_pantalla: s.en_pantalla,
    qa_resueltos: s.qa_resueltos ?? {}, empieza: s.empieza, ajustes: sala.ajustes,
  }), [sala, s]);
  const msPub = useMemo(() => ms.map((m) => ({ id: m.id, n: m.nombre, t: m.texto, e: m.equipo, o: m.oculto, a: m.created_at })), [ms]);
  const por = useMemo(() => new Map(ms.map((m) => [m.id, m])), [ms]);
  const lineas = useMemo(() => lineasChat(vista, ms.map((m) => ({ id: m.id, n: m.nombre, t: m.texto, e: m.equipo, o: false, a: m.created_at })), seg), [vista, ms, seg]);
  const n = lineas.length;
  useEffect(() => { const c = caja.current; if (c && abajo.current) c.scrollTop = c.scrollHeight; }, [n]);

  const fase = t ? faseSesion(sala, s, t) : "antes", vivo = fase !== "antes" && fase !== "fin";
  const pendientesKey = editor && vivo ? qaPendientes(vista, seg).map((c) => c.id).join(",") : "";
  useEffect(() => {
    if (!pendientesKey) return;
    for (const cueId of pendientesKey.split(",")) {
      if (qaDisparados.current.has(cueId)) continue;
      qaDisparados.current.add(cueId);
      void resolverQaServidor({ sesionId: s.id, cueId, conAuth: true })
        .then((r) => {
          if (r?.resultado) setS((prev) => ({ ...prev, qa_resueltos: { ...(prev.qa_resueltos ?? {}), [cueId]: r.resultado! } }));
        })
        .catch(() => {});
    }
  }, [pendientesKey, s.id]);

  const partCfg = sala.ajustes.ia_participantes;
  const partActiva = editor && vivo && !!partCfg?.activa && !s.ia_pausada && (partCfg.momentos?.some((m) => (m.cantidad ?? 0) > 0) ?? false);
  useEffect(() => {
    if (!partActiva) return;
    const pendientes = momentosPendientes(partCfg, seg, momentosDisparados.current);
    for (const m of pendientes) {
      momentosDisparados.current[m.id] = (momentosDisparados.current[m.id] ?? 0) + 1;
      void pulsoParticipantesIA({ sesionId: s.id, momentoId: m.id, conAuth: true }).catch(() => {});
    }
  }, [partActiva, partCfg, seg, s.id]);

  if (!t) return <div className="center">Cargando…</div>;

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
  const sugerirIA = async (m: MensajePanel) => {
    setIaOcupada(m.id);
    try {
      const r = await responderConIA({ sesionId: s.id, mensajeId: m.id, borrador: true, conAuth: true });
      if (r.texto) {
        if (!yo.trim()) setYo(sala.ajustes.ia_carlos?.nombre?.trim() || equipo);
        setX(r.texto);
        aviso("Borrador de IA listo abajo: revísalo y pulsa Enviar");
      } else {
        aviso("La IA no ha generado respuesta para este mensaje");
      }
    } catch (e) {
      aviso("No se pudo sugerir con IA: " + (e as Error).message);
    }
    setIaOcupada(null);
  };
  const guardarPregunta = (m: MensajePanel) => hacer(async () => alGuion(await anadirAlGuion(sala.id, [{
    ...nuevaCue("anterior", Math.max(0, (Date.parse(m.created_at) - (ini || Infinity)) / 1000)), nombre: m.nombre, texto: m.texto.slice(0, 400), origen: mesDe(s.empieza ?? m.created_at), no_en: s.id,
  }])), "Guardada en el guion");
  const lanzar = async (c: Cue) => {
    if (c.tipo === "qa") {
      await hacer(async () => {
        const r = await resolverQaServidor({ sesionId: s.id, cueId: c.id, forzar: true, conAuth: true });
        await guardarSesion(s.id, { lanzados: { ...s.lanzados, [c.id]: Math.max(0, seg) }, en_pantalla: null });
        if (r?.resultado) aviso(r.resultado.modo === "real" ? `Pinchada pregunta real de ${r.resultado.nombre}` : `Publicada y pinchada desde ${r.resultado.nombre} (IA)`);
      });
      return;
    }
    await cambiar({ lanzados: { ...s.lanzados, [c.id]: Math.max(0, seg) }, ...(c.pantalla ? { en_pantalla: null } : {}) }, "Lanzado");
  };
  const enc = vivo ? encuestaActiva(vista, seg) : null, bot = vivo ? botonActivo(vista, seg) : null;
  const arriba = vivo ? enPantalla(vista, seg, msPub) : s.en_pantalla;

  return (
    <div className="sl-mesa">
      <div className="sl-estado">
        <i className={"pill" + (vivo ? " good" : "")}>{!s.empieza ? "Sin fecha · la sala ya está abierta" : fase === "antes" ? `Empieza en ${hms(-seg)}` : fase === "fin" ? "Terminada" : `${fase === "video" ? "🎬 Vídeo como directo" : fase === "directo" ? "🔴 En directo" : "Esperando el directo"} · ${hms(seg)}`}</i>
        {d && <span><b>{d.dentro}</b> dentro · <b>{d.han_entrado}</b> en total · <b>{d.clics}</b> clics</span>}
        {sala.ajustes.ia_carlos?.activa && <span className="pill">{sala.ajustes.ia_carlos.auto !== false ? "🤖 IA Carlos: auto" : "🤖 IA Carlos: sugerir"}</span>}
        {sala.ajustes.ia_participantes?.activa && <span className="pill">{s.ia_pausada ? "💬 Chat IA: pausado" : `💬 Chat IA: reactivo (${sala.ajustes.ia_participantes.ritmo === "animado" ? "activo" : sala.ajustes.ia_participantes.ritmo ?? "medio"})`}</span>}
        <span className="sp" />
        {editor && vivo && sala.ajustes.ia_participantes?.activa && <>
          <button type="button" className="btn mini" onClick={() => hacer(() => pulsoParticipantesIA({ sesionId: s.id, forzar: true, conAuth: true }), "Comentario IA publicado")}>💬 Comentario IA</button>
          <button type="button" className="btn mini" onClick={() => cambiar({ ia_pausada: !s.ia_pausada }, s.ia_pausada ? "Chat IA reanudado" : "Chat IA pausado")}>{s.ia_pausada ? "▶ Reanudar chat IA" : "⏸ Pausar chat IA"}</button>
        </>}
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
            const q = cuando(c, vista.lanzados), salio = seg >= q, resQa = s.qa_resueltos?.[c.id];
            return <li key={c.id} className={"sl-cue" + (salio && vivo ? " salio" : "")}>
              <FilaCue c={c} s={q} equipo={equipo} />
              {resQa && <span className="pill">{resQa.modo === "real" ? `✓ Real: ${resQa.nombre}` : `🤖 IA: ${resQa.nombre}`}</span>}
              {editor && vivo && !falta(c) && <button type="button" className="btn mini" onClick={() => lanzar(c)}>{c.tipo === "qa" ? (resQa ? "Re-pinchar Q&A" : "Pinchar Q&A") : salio ? "Otra vez" : "Lanzar ya"}</button>}
            </li>;
          })}</ol></div>
        </div>
        <div className="sl-chat">
          <div className="sala-ls" ref={caja} onScroll={(e) => { const c = e.currentTarget; abajo.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60; }}>
            {!n && <p className="sala-vacio">Aún no ha escrito nadie.</p>}
            {lineas.map((l) => {
              const m = l.mid ? por.get(l.mid) : undefined, on = !!m && s.en_pantalla?.id === "m" + m.id;
              return <div key={l.k} className={m?.oculto ? "sl-oculto" : ""}><LineaChat l={l} panel>{m && editor && <span className="sl-acc">
                {!m.oculto && <button type="button" className={"btn mini" + (on ? " on" : "")} onClick={() => destacar(on ? null : { id: "m" + m.id, tipo: m.equipo ? "equipo" : "chat", nombre: m.nombre, texto: m.texto })}>{on ? "Quitar" : "📺 A pantalla"}</button>}
                {!m.equipo && !m.oculto && <button type="button" className="btn mini" disabled={iaOcupada === m.id} onClick={() => sugerirIA(m)}>{iaOcupada === m.id ? "Pensando…" : "✨ Responder IA"}</button>}
                {!m.equipo && !m.oculto && <button type="button" className="btn mini" onClick={() => guardarPregunta(m)} title="Guardar en el guion para próximas fechas">⭐ Guardar</button>}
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
