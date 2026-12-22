"use client";
// Sala pública de una clase (/clase/<slug>): se entra con el nombre, se espera con cuenta atrás y se ve la clase con el chat al lado.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { botonActivo, encuestaActiva, enPantalla, faseDe, lineasChat, nombreEquipo, type Cue, type Linea, type Mensaje, type SesionPublica } from "../modelo";
import { clicBoton, entrar, escribir, escuchar, latido, verSala, votar, type Ver, type Votos } from "../datos";
import { AVISO_GRABADA, Escenario } from "../Escenario";

const guardado = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const olvidar = (k: string) => { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } };
const msg = (e: unknown) => (e as Error)?.message || "No se pudo. Prueba otra vez.";
/** Fecha y hora en la zona de quien la ve (hay asistentes fuera de España). */
const fechaLocal = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Hora del servidor aunque el reloj del móvil vaya mal. */
function useAhora() {
  const dif = useRef(0);
  const [t, setT] = useState(0);
  useEffect(() => { const f = () => setT(Date.now() + dif.current); f(); const i = setInterval(f, 500); return () => clearInterval(i); }, []);
  const poner = useCallback((iso: string, pedido: number) => { dif.current = Date.parse(iso) - (pedido + Date.now()) / 2; setT(Date.now() + dif.current); }, []);
  const ya = useCallback(() => Date.now() + dif.current, []);
  return { t, poner, ya };
}
function CuentaAtras({ ms }: { ms: number }) {
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400);
  const x: [number, string][] = [...(d ? [[d, d === 1 ? "día" : "días"] as [number, string]] : []), [Math.floor((s % 86400) / 3600), "h"], [Math.floor((s % 3600) / 60), "min"], [s % 60, "s"]];
  return <div className="sala-cuenta" role="timer">{x.map(([n, t]) => <span key={t}><b>{String(n).padStart(2, "0")}</b>{t}</span>)}</div>;
}

export function Sala({ slug, sesion, nombre }: { slug: string; sesion?: string; nombre?: string }) {
  const [v, setV] = useState<Ver | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [visita, setVisita] = useState<string | null>(null);
  const { t, poner, ya } = useAhora();
  useEffect(() => {
    let vivo = true;
    const leer = (n = 0) => { const p = Date.now(); verSala(slug, sesion).then((r) => {
      if (!vivo) return;
      if (r) { poner(r.ahora, p); if (r.sesion) setVisita(guardado("fmpSala:" + r.sesion.id)); }
      setV(r);
    }, (e) => { if (!vivo) return; if (n < 4) setTimeout(() => leer(n + 1), 1500 * (n + 1)); else setError(msg(e)); }); };
    leer();
    return () => { vivo = false; };
  }, [slug, sesion, poner]);

  if (error) return <div className="sala-aviso"><h1>No se puede abrir la clase</h1><p>Revisa tu conexión y recarga la página.</p></div>;
  if (v === undefined || !t) return <div className="sala-aviso"><p>Abriendo la clase…</p></div>;
  if (!v) return <div className="sala-aviso"><h1>Esta clase no existe</h1><p>Comprueba que has copiado el enlace entero.</p></div>;
  if (!v.sesion) return <div className="sala-aviso"><h1>{v.ajustes.titulo || v.nombre}</h1><p>Aún no hay fecha para esta clase.</p></div>;
  const s = v.sesion;
  if (visita) return <Dentro key={visita} visita={visita} inicial={s} poner={poner} ya={ya} t={t} fuera={() => { olvidar("fmpSala:" + s.id); setVisita(null); }} />;
  return <Entrada s={s} t={t} nombre={nombre} alEntrar={(id) => { guardar("fmpSala:" + s.id, id); setVisita(id); }} />;
}

function Entrada({ s, t, nombre, alEntrar }: { s: SesionPublica; t: number; nombre?: string; alEntrar: (id: string) => void }) {
  const [n, setN] = useState(() => nombre || guardado("fmpSalaNombre") || "");
  const [em, setEm] = useState("");
  const [va, setVa] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const f = faseDe(s, t);
  if (f === "fin") return <div className="sala-aviso"><Fin s={s} /></div>;
  const ir = async (e: React.FormEvent) => {
    e.preventDefault(); setVa(true); setError(null);
    try { const id = await entrar(s.id, n, em); guardar("fmpSalaNombre", n.trim()); alEntrar(id); }
    catch (x) { setError(msg(x)); setVa(false); }
  };
  return (
    <div className="sala-aviso">
      <h1>{s.ajustes.titulo || s.nombre}</h1>
      {f === "antes" ? <><p>Empieza el {fechaLocal(s.empieza)}, en tu hora local.</p><CuentaAtras ms={Date.parse(s.empieza) - t} /></>
        : <p>La clase ya ha empezado.</p>}
      {s.modo !== "directo" && f !== "directo" && f !== "esperando" && <p>{s.modo === "mixto" ? "Primero, clase grabada con chat en directo; después, entramos en directo" : AVISO_GRABADA}.</p>}
      {s.ajustes.bienvenida && <p className="sala-bien">{s.ajustes.bienvenida}</p>}
      <form onSubmit={ir}>
        <label>Tu nombre<input value={n} onChange={(e) => setN(e.target.value)} maxLength={40} autoComplete="given-name" required /></label>
        {s.ajustes.pedir_email && <label>Tu email<input type="email" value={em} onChange={(e) => setEm(e.target.value)} autoComplete="email" required /></label>}
        {error && <p className="sala-error">{error}</p>}
        <button className="sala-cta" disabled={va || n.trim().length < 2}>{va ? "Entrando…" : "Entrar en la clase"}</button>
        <p className="sala-peq">Tu nombre se verá en el chat y puede salir en la pantalla de la clase si el equipo destaca tu mensaje.</p>
      </form>
    </div>
  );
}

function Fin({ s, onClic }: { s: SesionPublica; onClic?: () => void }) {
  const a = s.ajustes;
  return <>
    <h2>La clase ha terminado</h2>
    <p>{a.fin_texto || "Gracias por venir."}</p>
    {a.fin_boton && /^https?:\/\//.test(a.fin_url ?? "") && <a className="sala-cta" href={a.fin_url} target="_blank" rel="noopener" onClick={onClic}>{a.fin_boton}</a>}
  </>;
}

function Dentro({ visita, inicial, poner, ya, t, fuera }: { visita: string; inicial: SesionPublica; poner: (iso: string, p: number) => void; ya: () => number; t: number; fuera: () => void }) {
  const [s, setS] = useState(inicial);
  const [ms, setMs] = useState<Mensaje[]>([]);
  const [votos, setVotos] = useState<Votos>({});
  const [mios, setMios] = useState<Record<string, number>>({});
  const [callada, setCallada] = useState(false);
  const ultimo = useRef(0), enVivo = useRef(false);

  const juntar = useCallback((nuevos: Mensaje[], ocultos: number[] = []) => setMs((xs) => {
    const m = new Map(xs.map((x) => [x.id, x]));
    nuevos.forEach((x) => (x.o ? m.delete(x.id) : m.set(x.id, x)));
    ocultos.forEach((id) => m.delete(id));
    return [...m.values()].sort((a, b) => a.id - b.id).slice(-300);
  }), []);

  useEffect(() => {
    let vivo = true, reloj = 0;
    const latir = async () => {
      window.clearTimeout(reloj);
      const p = Date.now();
      try {
        // Se pide desde unos cuantos mensajes atrás: dos que se guardan a la vez pueden llegar en otro orden.
        const r = await latido(visita, Math.max(0, ultimo.current - 20), document.visibilityState === "visible");
        if (!vivo) return;
        if (!r) { fuera(); return; }
        poner(r.ahora, p); setS(r.sesion); setVotos(r.votos); setMios(r.mis_votos); setCallada(r.bloqueada);
        ultimo.current = Math.max(ultimo.current, ...r.mensajes.map((m) => m.id));
        juntar(r.mensajes, r.ocultos);
      } catch { /* sin conexión: se vuelve a intentar */ }
      // Con tiempo real basta un repaso cada 20-25 s; sin él, cada 4-5 s. El azar reparte las consultas de toda la sala.
      if (vivo) reloj = window.setTimeout(latir, (enVivo.current ? 20000 : 4000) * (1 + Math.random() / 4));
    };
    void latir();
    const dejar = escuchar(inicial.id, {
      msj: (m) => juntar([m]),
      sesion: (x) => setS((y) => ({ ...y, ...x })),
      estado: (ok) => { enVivo.current = ok; },
    });
    const volver = () => { if (document.visibilityState === "visible") void latir(); };
    document.addEventListener("visibilitychange", volver);
    return () => { vivo = false; window.clearTimeout(reloj); dejar(); document.removeEventListener("visibilitychange", volver); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visita, inicial.id]);

  const ini = Date.parse(s.empieza), seg = Math.floor((t - ini) / 1000);
  const fase = faseDe(s, t), equipo = nombreEquipo(s.ajustes);
  const segYa = useCallback(() => (ya() - ini) / 1000, [ya, ini]);
  const lineas = useMemo(() => lineasChat(s, ms, seg), [s, ms, seg]);
  const vivo = fase !== "fin" && fase !== "antes";
  const boton = vivo ? botonActivo(s, seg) : null, encuesta = vivo ? encuestaActiva(s, seg) : null;
  const clic = (id: string) => { void clicBoton(visita, id).catch(() => {}); };

  return (
    <div className="sala">
      <section className="sala-izq">
        <Escenario fase={fase} video={s.video} directo={s.directo} seg={segYa} destacado={enPantalla(s, seg)} equipo={equipo}>
          {fase === "antes" ? <><h2>{s.ajustes.titulo || s.nombre}</h2><p>Empieza el {fechaLocal(s.empieza)}</p><CuentaAtras ms={ini - t} /></>
            : fase === "fin" ? <Fin s={s} onClic={() => clic("fin")} />
            : <p>{fase === "esperando" ? "Enseguida entramos en directo…" : "Cargando la clase…"}</p>}
        </Escenario>
        {fase === "video" && <p className="sala-grab">{AVISO_GRABADA}</p>}
        {boton && <a className="sala-cta sala-oferta" href={boton.url} target="_blank" rel="noopener" onClick={() => clic(boton.id)}>{boton.texto}</a>}
        {encuesta && <Encuesta e={encuesta} votos={votos[encuesta.id] ?? {}} mio={mios[encuesta.id]} votar={async (o) => {
          setMios((x) => ({ ...x, [encuesta.id]: o }));
          try { const r = await votar(visita, encuesta.id, o); if (r) setVotos((x) => ({ ...x, [encuesta.id]: r })); } catch { setMios((x) => { const y = { ...x }; delete y[encuesta.id]; return y; }); }
        }} />}
        <h1 className="sala-tit">{s.ajustes.titulo || s.nombre}</h1>
      </section>
      <Chat lineas={lineas} cerrado={fase === "fin" ? "El chat se ha cerrado." : callada ? "El equipo ha desactivado tus comentarios." : null}
        enviar={async (x) => { juntar([await escribir(visita, x)]); }} />
    </div>
  );
}

export function Encuesta({ e, votos, mio, votar: alVotar }: { e: Cue; votos: Record<string, number>; mio?: number; votar?: (o: number) => void }) {
  const total = Object.values(votos).reduce((a, b) => a + b, 0), ver = mio !== undefined || !alVotar;
  return (
    <div className="sala-enc">
      <b>{e.texto}</b>
      {(e.opciones ?? []).map((o, i) => {
        if (!o.trim()) return null;
        const p = total ? Math.round(((votos[i] ?? 0) / total) * 100) : 0;
        return <button key={i} type="button" disabled={ver} className={mio === i ? "mio" : ""} onClick={() => alVotar?.(i)}>
          {ver && <i style={{ width: `${p}%` }} aria-hidden />}<span>{o}</span>{ver && <em>{p} %</em>}</button>;
      })}
      {ver && <small>{total} {total === 1 ? "voto" : "votos"}</small>}
    </div>
  );
}

export function LineaChat({ l, children }: { l: Linea; children?: React.ReactNode }) {
  return <div className={"sala-l" + (l.equipo ? " eq" : "") + (l.tipo !== "chat" ? " prog" : "")}>
    <p><b>{l.nombre || l.eti}</b>{l.nombre && l.eti && l.eti !== l.nombre && <span className="sala-eti">{l.eti}</span>}</p><p>{l.texto}</p>{children}</div>;
}

function Chat({ lineas, cerrado, enviar }: { lineas: Linea[]; cerrado: string | null; enviar: (t: string) => Promise<void> }) {
  const [x, setX] = useState("");
  const [va, setVa] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null), abajo = useRef(true);
  const n = lineas.length;
  useEffect(() => { const c = caja.current; if (c && abajo.current) c.scrollTop = c.scrollHeight; }, [n]);
  const mandar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!x.trim() || va) return;
    setVa(true); setError(null); abajo.current = true;
    try { await enviar(x.trim()); setX(""); } catch (y) { setError(msg(y)); }
    setVa(false);
  };
  return (
    <section className="sala-chat" aria-label="Chat">
      <div className="sala-ls" ref={caja} onScroll={(e) => { const c = e.currentTarget; abajo.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60; }}>
        {!n && <p className="sala-vacio">Escribe el primer mensaje: ¿desde dónde nos ves?</p>}
        {lineas.map((l) => <LineaChat key={l.k} l={l} />)}
      </div>
      {cerrado ? <p className="sala-vacio">{cerrado}</p> : <form onSubmit={mandar}>
        {error && <p className="sala-error">{error}</p>}
        <input value={x} onChange={(e) => setX(e.target.value)} maxLength={500} placeholder="Escribe un mensaje…" aria-label="Tu mensaje" enterKeyHint="send" />
        <button disabled={!x.trim() || va} aria-label="Enviar">➤</button>
      </form>}
    </section>
  );
}
