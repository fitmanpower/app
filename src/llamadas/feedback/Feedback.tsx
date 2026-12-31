"use client";
// Feedback de una llamada: la llamada entera a un lado y las correcciones punto a punto al otro.
// Quien lo escribe añade puntos (a mano, hablando a la cámara o con el borrador de la IA) y lo envía.
// Quien lo recibe pulsa una corrección y va directo a ese trozo; al acabar el trozo, la llamada se para y enseña qué cambiar.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerEquipo } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";
import { fnGrab, leerGrabacion, mmss, type Grabacion } from "@/crm/grabaciones";
import { yo } from "@/pantallas/datos";
import { borrarFeedback, enlaceClip, enviarFeedback, guardarFeedback, leerFeedback, marcarHecho, marcarVisto, pasarALimpio, proponer, quitarClip, subirClip, type Feedback as F, type Punto } from "./datos";
import { cuenta, enOrden, moverPunto, otroEnElMismo, paraEn, puntoEn, repartir, vacio } from "./logica";
import { GrabarPunto, puedeGrabarse } from "./GrabarPunto";
import "./feedback.css";

const nuevoId = () => crypto.randomUUID().slice(0, 8);
const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

export function Feedback({ id }: { id: string }) {
  const { sesion, admin, aviso } = useMarketing();
  const router = useRouter();
  const params = useSearchParams();
  const [f, setF] = useState<F | null | undefined>(undefined);
  const [g, setG] = useState<Grabacion | null>(null);
  const [video, setVideo] = useState<string | null>(null);
  const [errVideo, setErrVideo] = useState<string | null>(null);
  const [eq, setEq] = useState<Persona[]>([]);
  const [soy, setSoy] = useState<{ email: string; equipoId: string | null } | null>(null);
  const [act, setAct] = useState<string | null>(null);       // punto abierto
  const [parado, setParado] = useState<string | null>(null); // punto en el que se ha parado la llamada
  const [grabando, setGrabando] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [clip, setClip] = useState<{ punto: string; url: string } | null>(null);
  const [pensando, setPensando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [guardado, setGuardado] = useState<"si" | "no" | "error">("si");
  const [ahora, setAhora] = useState(0);
  const [largo, setLargo] = useState(0);
  const [pest, setPest] = useState<"puntos" | "trans">("puntos");
  const [estrecha] = useState(() => typeof window !== "undefined" && window.innerWidth <= 900);
  const v = useRef<HTMLVideoElement>(null), antes = useRef(0), lista = useRef<HTMLOListElement>(null);
  const fRef = useRef<F | null>(null);
  const cola = useRef<{ t?: ReturnType<typeof setTimeout>; c: Parameters<typeof guardarFeedback>[1]; va: Promise<void> }>({ c: {}, va: Promise.resolve() });

  const mio = !!f && f.user_id === sesion.userId;
  const paraMi = !!f && !!soy && !!f.para_equipo_id && f.para_equipo_id === soy.equipoId && !mio;
  const edito = mio && f?.estado === "borrador";

  useEffect(() => {
    leerFeedback(id).then((x) => {
      fRef.current = x; setF(x);
      if (!x) return;
      leerGrabacion(x.grabacion_id).then((y) => {
        setG(y);
        if (y?.video) fnGrab<{ url: string }>("enlace_video", { empresa: y.empresa_id, id: y.id }).then((r) => setVideo(r.url), (e) => setErrVideo((e as Error).message));
      }, () => {});
      if (x.estado === "enviado") void marcarVisto(x.id).then(() => window.dispatchEvent(new Event("fmp-feedbacks")));
    }, (e) => { aviso((e as Error).message); setF(null); });
  }, [id, aviso]);
  useEffect(() => {
    void yo(sesion.empresaId).then(setSoy);
    leerEquipo(sesion.empresaId).then(setEq, () => {});
  }, [sesion.empresaId]);

  // ── Guardado solo, poco después de cada cambio ──
  const volcar = useCallback((): Promise<void> => {
    const q = cola.current;
    clearTimeout(q.t); q.t = undefined;
    if (!Object.keys(q.c).length) return q.va;
    const c = q.c; q.c = {};
    q.va = q.va.catch(() => {}).then(() => guardarFeedback(id, c)).then(
      () => { if (!Object.keys(cola.current.c).length) setGuardado("si"); },
      (e) => { cola.current.c = { ...c, ...cola.current.c }; setGuardado("error"); throw e; });
    return q.va;
  }, [id]);
  const cambiar = useCallback((c: Partial<Pick<F, "para_equipo_id" | "para_nombre" | "privado" | "resumen" | "puntos">>) => {
    if (!fRef.current) return;
    fRef.current = { ...fRef.current, ...c }; setF(fRef.current);
    cola.current.c = { ...cola.current.c, ...c };
    setGuardado("no");
    clearTimeout(cola.current.t);
    cola.current.t = setTimeout(() => { volcar().catch(() => {}); }, 800);
  }, [volcar]);
  const conPuntos = useCallback((h: (ps: Punto[]) => Punto[]) => cambiar({ puntos: enOrden(h(fRef.current?.puntos ?? [])) }), [cambiar]);
  const editar = useCallback((pid: string, c: Partial<Punto>) => conPuntos((ps) => ps.map((p) => (p.id === pid ? { ...p, ...c } : p))), [conPuntos]);
  useEffect(() => {
    const salir = (e: BeforeUnloadEvent) => { if (Object.keys(cola.current.c).length) { void volcar().catch(() => {}); e.preventDefault(); } };
    window.addEventListener("beforeunload", salir);
    return () => { window.removeEventListener("beforeunload", salir); void volcar().catch(() => {}); };
  }, [volcar]);

  // ── La llamada ──
  const puntos = useMemo(() => f?.puntos ?? [], [f]);
  const ir = useCallback((s: number, seguir = true) => {
    const x = v.current;
    setClip(null); setParado(null);
    if (!x) return;
    antes.current = s; x.currentTime = Math.max(0, s);
    if (seguir) void x.play().catch(() => {}); else x.pause();
  }, []);
  const abrir = useCallback((p: Punto) => {
    setAct(p.id); setPest("puntos"); ir(p.s);
    lista.current?.querySelector(`[data-p="${p.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [ir]);
  const verClip = async (p: Punto) => {
    if (!p.clip) return;
    v.current?.pause();
    try { setClip({ punto: p.id, url: await enlaceClip(p.clip) }); } catch (e) { aviso((e as Error).message); }
  };
  const pararEn = (p: Punto) => {
    v.current?.pause(); setParado(p.id); setAct(p.id);
    lista.current?.querySelector(`[data-p="${p.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (p.clip) void verClip(p);
  };
  const seguir = () => {
    const p = puntos.find((x) => x.id === parado), otro = p && otroEnElMismo(puntos, p);
    setClip(null);
    if (otro) { pararEn(otro); return; }
    setParado(null); void v.current?.play().catch(() => {});
  };
  const alPasar = (s: number) => {
    const a = antes.current;
    antes.current = s;
    if (Math.floor(s) !== ahora) setAhora(Math.floor(s));
    if (edito || grabando || v.current?.paused) return; // mientras se escribe el feedback no se para sola
    const p = paraEn(puntos, a, s);
    if (p) pararEn(p);
  };

  // ?t=segundos (enlaces del email): al punto que empieza ahí.
  const tIni = params.get("t");
  const alListo = () => {
    const x = v.current;
    if (!x) return;
    if (Number.isFinite(x.duration)) setLargo(x.duration);
    if (tIni === null) return;
    const s = Number(tIni), p = puntos.find((q) => Math.round(q.s) === s);
    if (p) setAct(p.id);
    if (s >= 0) { antes.current = s; x.currentTime = s; }
  };

  // ── Escribir ──
  const anadir = (s = v.current?.currentTime ?? ahora, grabar = false) => {
    v.current?.pause(); setClip(null); setParado(null);
    const p = puntoEn(s, nuevoId());
    conPuntos((ps) => [...ps, p]); setAct(p.id); setPest("puntos");
    if (grabar) setGrabando(p.id);
    else setTimeout(() => lista.current?.querySelector<HTMLInputElement>(`[data-p="${p.id}"] input`)?.focus(), 60);
  };
  const quitar = (p: Punto) => {
    if (!vacio(p) && !window.confirm("¿Quitar este punto?")) return;
    conPuntos((ps) => ps.filter((x) => x.id !== p.id)); setAct(null);
    if (clip?.punto === p.id) setClip(null);
    if (p.clip) void quitarClip(p.clip).catch(() => {});
  };
  const cancelarGrabar = (error?: string) => {
    const p = fRef.current?.puntos.find((x) => x.id === grabando);
    setGrabando(null);
    if (error) aviso(error);
    else if (p && vacio(p)) { conPuntos((ps) => ps.filter((x) => x.id !== p.id)); setAct(null); }
  };
  const grabado = async (b: Blob, seg: number, audio: boolean) => {
    const pid = grabando!;
    setGrabando(null); setSubiendo(pid);
    try {
      const viejo = fRef.current?.puntos.find((x) => x.id === pid)?.clip;
      const c = await subirClip({ id, empresa_id: sesion.empresaId }, pid, b, seg, audio);
      editar(pid, { clip: c });
      await volcar();
      if (viejo) void quitarClip(viejo).catch(() => {});
      // Lo dicho, pasado a limpio: solo rellena lo que siga vacío.
      const r = await pasarALimpio({ id, empresa_id: sesion.empresaId }, fRef.current!.puntos.find((x) => x.id === pid)!, c.ruta);
      const p = fRef.current?.puntos.find((x) => x.id === pid);
      if (p) editar(pid, { titulo: p.titulo || r.titulo, texto: p.texto || r.texto, mejor: p.mejor || r.mejor, tipo: vacio({ ...p, clip: null }) && r.tipo ? r.tipo : p.tipo });
    } catch (e) {
      const tiene = !!fRef.current?.puntos.find((x) => x.id === pid)?.clip;
      aviso(tiene ? "El vídeo está guardado, pero no se pudo pasar a texto: ponle un título. " + (e as Error).message : (e as Error).message);
    } finally { setSubiendo(null); }
  };
  const borradorIA = async () => {
    setPensando(true);
    try {
      const r = await proponer({ id, empresa_id: sesion.empresaId });
      conPuntos((ps) => [...ps.filter((p) => !p.ia || p.clip), ...r.puntos.map((p) => ({ ...p, id: nuevoId(), ia: true }))]);
      if (!fRef.current?.resumen?.trim() && r.resumen) cambiar({ resumen: r.resumen });
    } catch (e) { aviso((e as Error).message); } finally { setPensando(false); }
  };
  const enviar = async () => {
    const x = fRef.current;
    if (!x) return;
    const mal = x.puntos.find((p) => !p.titulo.trim() && !p.texto.trim());
    if (mal) { setAct(mal.id); setPest("puntos"); aviso(`Escribe qué corriges en el punto del ${mmss(mal.s)} o quítalo`); return; }
    setEnviando(true);
    try {
      await volcar();
      const email = await enviarFeedback(x);
      fRef.current = { ...fRef.current!, estado: "enviado", enviado_at: new Date().toISOString() }; setF(fRef.current);
      setAct(null);
      window.dispatchEvent(new Event("fmp-revisiones"));
      aviso(x.para_nombre ? `✓ Enviado a ${x.para_nombre}${email ? " (también por email)" : ""}` : "✓ Feedback guardado");
    } catch (e) { aviso((e as Error).message); } finally { setEnviando(false); }
  };
  const hecho = async (p: Punto, si: boolean) => {
    const poner = (x: boolean) => setF((y) => (y ? { ...y, hechos: x ? [...y.hechos, p.id] : y.hechos.filter((h) => h !== p.id) } : y));
    poner(si);
    try { await marcarHecho(id, p.id, si); } catch (e) { poner(!si); aviso((e as Error).message); }
  };

  if (f === undefined) return <p className="crm-vacio">Cargando…</p>;
  if (!f) return <p className="crm-vacio">Este feedback no existe o no lo puedes ver. <Link href="/llamadas/feedbacks">Ver feedbacks</Link></p>;

  const n = cuenta(puntos), total = largo || g?.duracion_s || Math.max(60, ...puntos.map((p) => p.e));
  const lineas = g?.transcripcion ?? [], sitios = repartir(puntos, total, estrecha ? 7 : 4);
  const pParado = puntos.find((p) => p.id === parado);
  const sig = puntos.find((p) => p.s > ahora + 1 && p.id !== act), ant = [...puntos].reverse().find((p) => p.e < ahora - 1 && p.id !== act);
  const linea = lineas.reduce((i, l, k) => (l.s <= ahora ? k : i), -1);

  return (
    <div className="fb">
      <Link href="/llamadas/feedbacks" className="crm-volver">‹ Feedbacks</Link>
      <header className="fb-cab">
        <div>
          <h1>{f.con ? `Llamada con ${f.con}` : g?.titulo ?? "Feedback de llamada"}</h1>
          <p className="m">
            {edito ? <label>Para <select value={f.para_equipo_id ?? ""} onChange={(e) => { const p = eq.find((x) => x.id === e.target.value); cambiar({ para_equipo_id: p?.id ?? null, para_nombre: p?.nombre ?? null }); }}>
              <option value="">Elige persona…</option>
              {eq.filter((p) => p.activo || p.id === f.para_equipo_id).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select></label> : <>De <b>{f.autor_nombre ?? "—"}</b>{f.para_nombre && <> para <b>{f.para_nombre}</b></>} · {new Date(f.enviado_at ?? f.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}{mio && f.para_nombre ? (f.visto_at ? " · ✓ Visto" : " · Sin abrir") : ""}</>}
          </p>
        </div>
        <span className="sp" />
        {edito && <>
          <span className={"m" + (guardado === "error" ? " fb-mal" : "")}>{guardado === "si" ? "Guardado" : guardado === "error" ? "Sin guardar: revisa la conexión" : "Guardando…"}</span>
          <label className="fb-priv" title="Si no lo marcas, el resto del equipo también puede verlo en Feedbacks para aprender"><input type="checkbox" checked={f.privado} onChange={(e) => cambiar({ privado: e.target.checked })} /> Privado</label>
          <button type="button" className="btn primary" disabled={enviando || pensando || !!subiendo || !!grabando || !puntos.length} onClick={enviar}>{enviando ? "Enviando…" : f.para_nombre ? `Enviar a ${f.para_nombre.split(" ")[0]}` : "Terminar"}</button>
        </>}
        {(mio || admin) && <button type="button" className="btn ghost" title="Borrar el feedback" aria-label="Borrar el feedback" onClick={async () => {
          if (!window.confirm("¿Borrar este feedback? La llamada no se borra.")) return;
          clearTimeout(cola.current.t); cola.current.c = {};
          try { await borrarFeedback(f); router.push("/llamadas/feedbacks"); } catch (e) { aviso((e as Error).message); }
        }}>🗑</button>}
      </header>

      <div className="fb-cuerpo">
        <div className="fb-izq">
          <div className="fb-video">
            {video ? <video ref={v} className={g?.video?.tipo === "audio" ? "audio" : ""} src={video} controls playsInline preload="metadata" onLoadedMetadata={alListo}
              onTimeUpdate={(e) => alPasar(e.currentTarget.currentTime)} onSeeking={(e) => { antes.current = e.currentTarget.currentTime; }}
              onPlay={() => { if (grabando) { v.current?.pause(); return; } setClip(null); setParado(null); }} />
              : <div className="fb-sin">{errVideo ? `No se pudo abrir el vídeo: ${errVideo}` : g && !g.video ? "Esta llamada no tiene vídeo." : "Cargando la llamada…"}</div>}
            {grabando && <GrabarPunto key={grabando} onListo={grabado} onCancelar={cancelarGrabar} />}
            {clip && <div className="fb-bolita ver"><video src={clip.url} autoPlay playsInline controls={false} onClick={(e) => { const x = e.currentTarget; if (x.paused) void x.play(); else x.pause(); }}
              onEnded={() => { if (parado) seguir(); else setClip(null); }} title="Pulsa para parar o seguir" /></div>}
          </div>

          <div className="fb-linea" aria-label="Puntos de la llamada">
            <i style={{ width: `${Math.min(100, (ahora / total) * 100)}%` }} />
            {puntos.map((p, i) => <button key={p.id} type="button" className={p.tipo + (act === p.id ? " on" : "")} style={{ left: `${sitios[i]}%` }} onClick={() => abrir(p)}
              title={`${mmss(p.s)} · ${p.titulo || "Sin título"}`} aria-label={`Punto ${i + 1}: ${p.titulo || "sin título"}, ${mmss(p.s)}`}>{i + 1}</button>)}
          </div>

          <div className="fb-mandos">
            {edito ? <>
              <button type="button" className="btn primary" disabled={!!grabando || !!subiendo} onClick={() => anadir()}>＋ Corregir aquí ({mmss(ahora)})</button>
              {puedeGrabarse() && <button type="button" className="btn" disabled={!!grabando || !!subiendo} onClick={() => anadir(undefined, true)}>🎥 Decirlo a cámara</button>}
            </> : !!puntos.length && <>
              <button type="button" className="btn" disabled={!ant} onClick={() => ant && abrir(ant)}>‹ Anterior</button>
              <button type="button" className="btn" disabled={!sig} onClick={() => sig && abrir(sig)}>Siguiente<span className="fb-largo"> corrección</span> ›</button>
            </>}
          </div>

          {pParado && (
            <section className={"fb-parada " + pParado.tipo} aria-live="polite">
              <b>{pParado.tipo === "bien" ? "✅ " : "🎯 "}{pParado.titulo}</b>
              {pParado.texto && <p>{pParado.texto}</p>}
              {pParado.mejor && <p className="fb-mejor"><small>Mejor así</small>«{pParado.mejor}»</p>}
              <div><button type="button" className="btn mini primary" onClick={seguir}>▶ Seguir</button> <button type="button" className="btn mini" onClick={() => ir(pParado.s)}>↺ Volver a oírlo</button></div>
            </section>
          )}
        </div>

        <div className="fb-der">
          <nav className="crm-tabs gr-tabs">
            <button type="button" className={"crm-tab" + (pest === "puntos" ? " on" : "")} onClick={() => setPest("puntos")}>Punto a punto{puntos.length ? ` (${puntos.length})` : ""}</button>
            {!!lineas.length && <button type="button" className={"crm-tab" + (pest === "trans" ? " on" : "")} onClick={() => setPest("trans")}>Transcripción</button>}
          </nav>

          {pest === "puntos" && <>
            {edito && (pensando ? <p className="fb-ia"><span className="fb-gira" aria-hidden /> La IA está leyendo la llamada para prepararte un borrador. Tarda cerca de un minuto.</p>
              : lineas.length >= 5 ? !puntos.some((p) => p.ia) && <div className="fb-ia"><span><b>✨ Borrador con IA</b><br />Propone las correcciones con su minuto. Tú quitas, cambias y añades antes de enviar.</span><button type="button" className="btn primary" onClick={borradorIA}>Preparar borrador</button></div>
              : g && !puntos.length && <p className="fb-ia">Esta llamada no tiene transcripción, así que la IA no puede proponer nada. Ve la llamada y pulsa «Corregir aquí» en cada momento.</p>)}
            {edito ? !!(puntos.length || f.resumen) && <textarea className="fb-resumen" rows={3} value={f.resumen ?? ""} onChange={(e) => cambiar({ resumen: e.target.value })} placeholder="En general… (opcional)" aria-label="Resumen" />
              : f.resumen && <p className="fb-resumen">{f.resumen}</p>}
            {!!puntos.length && <p className="m fb-n">{[n.mejorar && plural(n.mejorar, "corrección", "correcciones"), n.bien && plural(n.bien, "acierto", "aciertos"), paraMi && n.mejorar && `${puntos.filter((p) => p.tipo === "mejorar" && f.hechos.includes(p.id)).length} de ${n.mejorar} ya las tienes`].filter(Boolean).join(" · ")}</p>}
            <ol className="fb-puntos" ref={lista}>
              {puntos.map((p, i) => {
                const on = act === p.id;
                return (
                  <li key={p.id} data-p={p.id} className={p.tipo + (on ? " on" : "")}>
                    <button type="button" className="fb-p-cab" onClick={() => abrir(p)} aria-expanded={on}>
                      <span className="fb-num">{i + 1}</span><span className="fb-t">{mmss(p.s)}</span>
                      <b>{p.titulo || (subiendo === p.id ? "Pasando a texto lo que has dicho…" : "Punto nuevo")}</b>
                      {p.clip && <span title="Con vídeo">🎥</span>}{!edito && f.hechos.includes(p.id) && <span title="Lo tengo" className="fb-ok">✓</span>}
                    </button>
                    {on && (edito
                      ? <Editar p={p} ahora={ahora} ocupado={subiendo === p.id} grabar={puedeGrabarse() && !grabando && !subiendo ? () => { v.current?.pause(); setClip(null); setGrabando(p.id); } : null}
                          onCambio={(c) => editar(p.id, c)} onQuitar={() => quitar(p)} onVer={() => void verClip(p)} onOir={() => ir(p.s)} />
                      : <div className="fb-p-cuerpo">
                          {p.dijo && <p className="fb-dijo">«{p.dijo}»</p>}
                          {p.texto && <p>{p.texto}</p>}
                          {p.mejor && <p className="fb-mejor"><small>Mejor así</small>«{p.mejor}»</p>}
                          <div className="fb-p-pie">
                            <button type="button" className="btn mini" onClick={() => ir(p.s)}>▶ Oír {mmss(p.s)}</button>
                            {p.clip && <button type="button" className="btn mini" onClick={() => void verClip(p)}>🎥 Ver comentario ({mmss(p.clip.seg)})</button>}
                            {paraMi && p.tipo === "mejorar" && <label className="fb-lo-tengo"><input type="checkbox" checked={f.hechos.includes(p.id)} onChange={(e) => void hecho(p, e.target.checked)} /> Lo tengo</label>}
                          </div>
                        </div>)}
                  </li>
                );
              })}
            </ol>
          </>}

          {pest === "trans" && (
            <div className="gr-trans">
              {lineas.map((l, i) => {
                const hay = puntos.find((p) => l.s >= p.s && l.s < p.e);
                return (
                  <div key={i} className={"fb-tl" + (hay ? " " + hay.tipo : "")}>
                    <button type="button" className={"gr-linea" + (i === linea ? " on" : "")} onClick={() => ir(l.s)}><span className="gr-t">{mmss(l.s)}</span><span><b>{l.q}</b> {l.t}</span></button>
                    {edito && <button type="button" className="fb-mas" title="Corregir esta frase" aria-label={`Corregir la frase del ${mmss(l.s)}`} onClick={() => {
                      const p: Punto = { ...puntoEn(0, nuevoId()), s: l.s, e: Math.max(l.s + 5, lineas[i + 1]?.s ?? l.s + 15), dijo: l.t.slice(0, 300) };
                      conPuntos((ps) => [...ps, p]); abrir(p);
                    }}>＋</button>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Editar({ p, ahora, ocupado, grabar, onCambio, onQuitar, onVer, onOir }: {
  p: Punto; ahora: number; ocupado: boolean; grabar: (() => void) | null; onCambio: (c: Partial<Punto>) => void; onQuitar: () => void; onVer: () => void; onOir: () => void;
}) {
  const mover = (c: { s?: number; e?: number }) => { const x = moverPunto(p, c); onCambio({ s: x.s, e: x.e }); };
  return (
    <div className="fb-p-cuerpo">
      <div className="fb-tipo" role="group" aria-label="Tipo">
        <button type="button" className={p.tipo === "mejorar" ? "on" : ""} onClick={() => onCambio({ tipo: "mejorar" })}>🎯 A corregir</button>
        <button type="button" className={p.tipo === "bien" ? "on" : ""} onClick={() => onCambio({ tipo: "bien" })}>✅ Bien hecho</button>
      </div>
      <input type="text" value={p.titulo} maxLength={90} onChange={(e) => onCambio({ titulo: e.target.value })} placeholder={ocupado ? "Pasando a texto lo que has dicho…" : "Qué corriges, en corto"} aria-label="Título" />
      {p.dijo && <p className="fb-dijo">«{p.dijo}»</p>}
      <textarea rows={3} value={p.texto} onChange={(e) => onCambio({ texto: e.target.value })} placeholder={p.tipo === "bien" ? "Qué ha hecho bien y por qué funciona" : "Qué pasa aquí y por qué importa"} aria-label="Comentario" />
      {p.tipo === "mejorar" && <textarea rows={2} value={p.mejor ?? ""} onChange={(e) => onCambio({ mejor: e.target.value })} placeholder="Mejor así: la frase que diría en su lugar" aria-label="Mejor así" />}
      <div className="fb-trozo m">Trozo de la llamada <b>{mmss(p.s)}</b>–<b>{mmss(p.e)}</b>
        <button type="button" className="crm-mas" onClick={() => mover({ s: ahora })}>Empieza en {mmss(ahora)}</button>
        <button type="button" className="crm-mas" onClick={() => mover({ e: ahora })}>Acaba en {mmss(ahora)}</button>
      </div>
      <div className="fb-p-pie">
        <button type="button" className="btn mini" onClick={onOir}>▶ Oír</button>
        {p.clip && <button type="button" className="btn mini" onClick={onVer}>🎥 Ver ({mmss(p.clip.seg)})</button>}
        {grabar && <button type="button" className="btn mini" onClick={grabar}>{p.clip ? "Repetir vídeo" : "🎥 Decirlo a cámara"}</button>}
        <span className="sp" />
        <button type="button" className="btn mini ghost danger" onClick={onQuitar}>Quitar</button>
      </div>
    </div>
  );
}
