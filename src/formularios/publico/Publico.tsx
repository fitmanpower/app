"use client";
// Formulario conversacional (una pregunta por pantalla, avance con botón o Enter, barra de progreso, transiciones suaves).
// Modo «vivo»: /f/<slug>, habla con la función mkt-formularios (guarda, sube archivos, roleplay, puntúa en el servidor).
// Modo «local»: vista previa del editor; no guarda nada y calcula la puntuación aquí para comprobar la lógica.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { llamar, LOGO, subirFirmado, ErrorApi } from "../api";
import {
  contacto, descartadaYa, errorDe, esFiltro, esPantalla, kArch, kCom, perfilGanador, primera, progreso, puntuar, recorrido, respondida, siguiente, urlLanding, visible,
  type Contenido, type Pregunta, type Respuestas, type Senales, type Valor,
} from "../motor";
import { Grabador, SubirArchivo, type Subida } from "./Grabador";
import { Roleplay, type RespRP, type LlamarRP } from "./Roleplay";
import { Rico } from "../rico";

type Final = { titulo: string; texto: string; boton?: { t: string; url: string } | null; imagen?: string | null; debug?: string; landing?: { url: string; segundos: number } | null };
type Fase = { t: "cargando" } | { t: "error"; msg: string } | { t: "preguntas" } | { t: "enviando" } | { t: "final"; f: Final };
const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const query = (k: string) => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(k));
// Abierto desde un onboarding, cada cliente tiene su respuesta aunque compartan móvil.
const clave = (slug: string) => { const o = query("onb"); return `fmp-form-${slug}${o ? "-" + o.slice(0, 8) : ""}`; };
/** Página de pasos del cliente a la que se vuelve al terminar. */
const volverA = () => { const t = query("volver"); return t && /^[0-9a-f]{48}$/.test(t) ? `/bienvenida/${t}?hecho=formulario` : null; };

// Precarga (página de reserva): las preguntas se piden en cuanto se sabe qué formulario es, aunque el lead esté aún
// en otro paso, para que al llegar a las preguntas salgan al momento.
const precargas = new Map<string, Promise<{ contenido: Contenido; prueba: boolean }>>();
export function precargarFormulario(slug: string) {
  if (!precargas.has(slug)) {
    const p = llamar<{ contenido: Contenido; prueba: boolean }>("info", { slug });
    p.catch(() => precargas.delete(slug));
    precargas.set(slug, p);
  }
  return precargas.get(slug)!;
}
/** Despierta la función de formularios (la primera llamada tras un rato parado tarda ~1,5 s). */
export function despertarFormularios() { llamar("ping", {}).catch(() => {}); }

/** Dentro de la reserva de un calendario: avisa al crear la respuesta y al terminar (en vez de enseñar la pantalla final,
 *  la reserva sigue con el paso que toque). `diseno` = el que elige el calendario. */
export type EnCalendario = {
  alEmpezar?: (token: string) => void; alTerminar: (token: string) => void; diseno?: "simple" | "pasos";
  /** Respuesta ya creada por la reserva (p. ej. al guardar los datos de contacto): el formulario sigue con ella, no crea otra. */
  token?: () => string | null;
  /** Antes de enviar (diseño simple con los datos de contacto en la misma pantalla): false = no se envía. */
  antesDeEnviar?: () => Promise<boolean>;
};

/** `marco` (diseño simple dentro de la reserva): las preguntas van en la tarjeta de la página de reserva, como el formulario
 *  de siempre (desplegables y casillas); `marco` pone esa tarjeta alrededor. */
/** Dentro de una landing (iframe): avisa a la página para que cuente la conversión (test A/B y evento Lead del píxel). */
function avisarEnviado() {
  try { if (window.parent !== window) window.parent.postMessage({ fmpEnviado: 1 }, location.origin); } catch { /* */ }
}

export function Publico({ slug, prueba, contenido: local, nombre, inicio, enCalendario, marco, arriba }: { slug?: string; prueba?: boolean; contenido?: Contenido; nombre?: string; inicio?: string | null; enCalendario?: EnCalendario; marco?: (cuerpo: ReactNode) => ReactNode; arriba?: ReactNode }) {
  const esLocal = !!local;
  const [remoto, setC] = useState<Contenido | null>(null);
  const c = local ?? remoto;
  const simple = (enCalendario?.diseno ?? c?.ajustes?.diseno) === "simple";
  const [fase, setFase] = useState<Fase>(local ? { t: "preguntas" } : { t: "cargando" });
  const [idx, setIdx] = useState(0);
  const [hist, setHist] = useState<number[]>([]);
  const [r, setR] = useState<Respuestas>({});
  const [err, setErr] = useState<string | null>(null);
  const [dir, setDir] = useState<"sig" | "atras">("sig");
  const [token, setToken] = useState<string | null>(null);
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const [esPrueba, setEsPrueba] = useState(false);
  const empezando = useRef<Promise<string> | null>(null);
  const finalForzado = useRef<string | null>(null);
  // Señales de escritura por pregunta (texto pegado, teclas, tiempo): las usa el detector de IA de la evaluación. No guardan lo que se escribe.
  const senales = useRef<Senales>({});
  const enPantalla = useRef<{ id: string; t: number } | null>(null);

  // Vista previa: al elegir una pregunta en el editor, se salta a ella (ajuste durante el render, sin efecto).
  const [inicioVisto, setInicioVisto] = useState<string | null | undefined>(undefined);
  if (local && inicio !== inicioVisto) {
    setInicioVisto(inicio);
    const j = inicio ? local.preguntas.findIndex((q) => q.id === inicio) : -1;
    if (j >= 0) { setIdx(j); setHist([]); setErr(null); setFase({ t: "preguntas" }); }
  }
  // Si se borran preguntas en el editor, que no quede apuntando fuera.
  if (c && c.preguntas.length && idx >= c.preguntas.length) setIdx(c.preguntas.length - 1);

  const params = useMemo(() => {
    if (typeof window === "undefined") return {};
    const o: Record<string, string> = {};
    new URLSearchParams(window.location.search).forEach((v, k) => { if (v && k !== "prueba" && k !== "seguir" && k !== "volver") o[k] = v.slice(0, 300); });
    return o;
  }, []);

  // Carga del formulario (y, si este navegador lo había empezado, se retoma).
  useEffect(() => {
    if (esLocal || !slug) return;
    (prueba ? llamar<{ contenido: Contenido; prueba: boolean }>("info", { slug, prueba }, true) : precargarFormulario(slug)).then(async (j) => {
      setC(j.contenido); setEsPrueba(j.prueba);
      let previo: string | null = null;
      try { previo = localStorage.getItem(clave(slug)); } catch { /* sin almacenamiento */ }
      // Enlace del recordatorio (?seguir=<token>): sigue por donde lo dejó, aunque sea en otro móvil u ordenador.
      const seguir = new URLSearchParams(window.location.search).get("seguir");
      if (seguir && /^[a-f0-9]{20,100}$/.test(seguir)) {
        previo = seguir;
        try { localStorage.setItem(clave(slug), seguir); } catch { /* */ }
        try { const u = new URL(window.location.href); u.searchParams.delete("seguir"); window.history.replaceState(null, "", u.toString()); } catch { /* */ }
      }
      if (previo) {
        try {
          const e = await llamar<{ token: string; respuestas: Respuestas; intentos: { pregunta: string; terminado: boolean }[] }>("empezar", { slug, prueba, token: previo, params }, !!prueba);
          if (e.token === previo) {
            setToken(e.token); setR(e.respuestas);
            setAbiertos(new Set(e.intentos.filter((i) => !i.terminado).map((i) => i.pregunta)));
            // Vuelve a la primera pregunta del camino que aún no tiene respuesta.
            let i = primera(j.contenido, e.respuestas);
            for (let n = 0; n < j.contenido.preguntas.length; n++) {
              const p = j.contenido.preguntas[i];
              if (!esPantalla(p) && !respondida(e.respuestas[p.id])) break;
              const s = siguiente(j.contenido, i, e.respuestas);
              if ("fin" in s) break;
              i = s.idx;
            }
            setIdx(i);
          } else { try { localStorage.removeItem(clave(slug)); } catch { /* */ } }
        } catch { /* empieza de cero */ }
      } else setIdx(primera(j.contenido, {}));
      setFase({ t: "preguntas" });
    }, (e: Error) => setFase({ t: "error", msg: e.message }));
  }, [slug, prueba, esLocal, params]);

  /** Crea la respuesta en el servidor la primera vez que hace falta (al pasar de la bienvenida o al subir algo). */
  const asegurarToken = useCallback(async (): Promise<string> => {
    if (token) return token;
    if (!empezando.current) {
      const ya = enCalendario?.token?.() ?? undefined;
      empezando.current = llamar<{ token: string; respuestas: Respuestas }>("empezar", { slug, prueba, params, ua: navigator.userAgent, token: ya }, !!prueba).then((e) => {
        setToken(e.token);
        setR((x) => ({ ...e.respuestas, ...x }));
        try { localStorage.setItem(clave(slug!), e.token); } catch { /* */ }
        enCalendario?.alEmpezar?.(e.token);
        return e.token;
      });
      empezando.current.catch(() => { empezando.current = null; });
    }
    return empezando.current;
  }, [token, slug, prueba, params, enCalendario]);

  useEffect(() => {
    if (esLocal) return;
    const de = (e: Event) => (e.target as HTMLElement | null)?.closest?.("[data-preg]")?.getAttribute("data-preg") ?? null;
    const sn = (id: string) => (senales.current[id] ??= {});
    const pegar = (e: ClipboardEvent) => { const id = de(e); if (!id) return; const n = e.clipboardData?.getData("text")?.length ?? 0; if (!n) return; const x = sn(id); x.pegado = (x.pegado ?? 0) + n; x.pegados = (x.pegados ?? 0) + 1; };
    const tecla = (e: KeyboardEvent) => { const id = de(e); if (!id || e.ctrlKey || e.metaKey) return; if (e.key.length === 1 || e.key === "Backspace" || e.key === "Enter") { const x = sn(id); x.teclas = (x.teclas ?? 0) + 1; } };
    document.addEventListener("paste", pegar, true);
    document.addEventListener("keydown", tecla, true);
    return () => { document.removeEventListener("paste", pegar, true); document.removeEventListener("keydown", tecla, true); };
  }, [esLocal]);
  /** Suma el tiempo de la pregunta en pantalla (en el diseño de una pregunta por pantalla). */
  const cerrarTiempo = useCallback(() => {
    const a = enPantalla.current;
    if (!a) return;
    const x = (senales.current[a.id] ??= {});
    x.ms = (x.ms ?? 0) + (Date.now() - a.t);
    enPantalla.current = { id: a.id, t: Date.now() };
  }, []);
  const pid = c && !simple && fase.t === "preguntas" ? c.preguntas[idx]?.id ?? null : null;
  useEffect(() => {
    if (esLocal || !pid) return;
    enPantalla.current = { id: pid, t: Date.now() };
    return () => { cerrarTiempo(); enPantalla.current = null; };
  }, [pid, esLocal, cerrarTiempo]);
  const conSenales = () => { cerrarTiempo(); return Object.keys(senales.current).length ? { senales: senales.current } : {}; };

  const p: Pregunta | undefined = c?.preguntas[idx];
  const valor = p ? r[p.id] : undefined;
  const pct = c ? (fase.t === "final" ? 1 : progreso(c, idx, r)) : 0;
  const numero = useMemo(() => (c && p ? c.preguntas.slice(0, idx + 1).filter((q) => !esPantalla(q) && visible(q, r)).length : 0), [c, p, idx, r]);
  // «Parte X de Y» en las pantallas de sección (tipo info con título)
  const parte = useMemo(() => {
    if (!c || !p || p.tipo !== "info") return null;
    const secs = c.preguntas.filter((q) => q.tipo === "info" && q.titulo && visible(q, r));
    const i = secs.findIndex((q) => q.id === p.id);
    return i >= 0 && secs.length > 1 ? { n: i + 1, de: secs.length } : null;
  }, [c, p, r]);

  const poner = (v: Valor) => { if (!p) return; setErr(null); setR((x) => ({ ...x, [p.id]: v })); };
  const ponerExtra = (k: string, v: Valor) => { setErr(null); setR((x) => ({ ...x, [k]: v })); };

  const enviar = async (resp: Respuestas) => {
    if (!c) return;
    if (esLocal) {
      const res = puntuar(c, resp, finalForzado.current);
      const f = c.finales.find((x) => x.id === res.final);
      const url = f ? urlLanding(f, { perfil: perfilGanador(res.dims), puntos: res.puntos, contacto: contacto(c, resp) }) : null;
      setFase({ t: "final", f: { titulo: f?.titulo ?? "¡Gracias!", texto: f?.texto ?? "", boton: f?.boton, imagen: f?.imagen,
        debug: `Vista previa · ${res.puntos} puntos${res.eliminado ? " · ELIMINADO" : ""}${Object.keys(res.dims).length ? " · perfiles: " + Object.entries(res.dims).map(([k, v]) => `${k} ${v}`).join(", ") : ""}${f ? ` · final «${f.titulo}»` : ""}${url ? ` · llevaría a ${url}` : ""}` } });
      return;
    }
    setFase({ t: "enviando" });
    try {
      const t = await asegurarToken();
      const j = await llamar<{ final: Final }>("enviar", { token: t, respuestas: resp, final: finalForzado.current, ...conSenales() }, !!prueba);
      try { localStorage.removeItem(clave(slug!)); } catch { /* */ }
      avisarEnviado();
      if (enCalendario) { enCalendario.alTerminar(t); return; }
      setFase({ t: "final", f: j.final });
    } catch (e) {
      const d = (e as ErrorApi).datos;
      if (d?.pregunta) { const j = c.preguntas.findIndex((q) => q.id === d.pregunta); if (j >= 0) setIdx(j); }
      setErr((e as Error).message);
      setFase({ t: "preguntas" });
    }
  };

  const avanzar = async (resp = r) => {
    if (!c || !p) return;
    // En la vista previa no se graba ni se hace el test con IA: esas preguntas no bloquean.
    const e = esLocal && (["roleplay", "video", "audio", "archivo"].includes(p.tipo) || p.cfg?.adjunto) ? null : errorDe(p, resp[p.id], resp);
    if (e) { setErr(e); return; }
    setErr(null);
    if (esLocal && esFiltro(p) && descartadaYa(c, resp)) { finalForzado.current = null; await enviar(resp); return; }
    if (!esLocal && p.filtro) {
      // Pregunta-filtro: se espera al servidor por si con esta respuesta queda descartada (entonces termina aquí).
      setFase({ t: "enviando" });
      try {
        const t = await asegurarToken();
        const j = await llamar<{ ok: boolean; final?: Final }>("guardar", { token: t, respuestas: resp, ...conSenales() }, !!prueba);
        if (j.final) { try { localStorage.removeItem(clave(slug!)); } catch { /* */ } avisarEnviado(); if (enCalendario) { enCalendario.alTerminar(t); return; } setFase({ t: "final", f: j.final }); return; }
      } catch { /* si falla, sigue: al enviar se vuelve a comprobar */ }
      setFase({ t: "preguntas" });
    } else if (!esLocal) {
      asegurarToken().then((t) => llamar("guardar", { token: t, respuestas: resp, ...conSenales() }, !!prueba)).catch(() => {});
    }
    const s = siguiente(c, idx, resp);
    if ("fin" in s) { finalForzado.current = s.final ?? null; await enviar(resp); return; }
    setDir("sig"); setHist((h) => [...h, idx]); setIdx(s.idx);
  };
  const atras = () => { if (!hist.length) return; setErr(null); setDir("atras"); setIdx(hist[hist.length - 1]); setHist((h) => h.slice(0, -1)); };

  const elegir = (id: string) => {
    if (!p) return;
    const varias = p.tipo === "multiple" || (p.tipo === "medios" && p.cfg?.multiple);
    if (varias) {
      const a = Array.isArray(valor) ? valor : [];
      const nueva = a.includes(id) ? a.filter((x) => x !== id) : p.cfg?.maxSel && a.length >= p.cfg.maxSel ? a : [...a, id];
      poner(nueva);
    } else if (p.cfg?.comentario) poner(id); // con comentario no pasa sola: puede escribirlo antes
    else ponerYPasar(id); // como en los formularios conversacionales: elegir y pasar
  };

  const ponerYPasar = (v: Valor) => {
    if (!p) return;
    const resp = { ...r, [p.id]: v };
    setR(resp); setErr(null);
    setTimeout(() => avanzar(resp), 350);
  };

  // Enter = OK (en respuesta larga, Mayús+Enter hace salto de línea). Letras = elegir opción.
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if (simple || fase.t !== "preguntas" || !p || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const el = ev.target as HTMLElement | null;
      // Solo teclas de dentro del formulario (en la vista previa del editor, los campos del editor van aparte).
      if (el && (el.isContentEditable || (el !== document.body && typeof el.closest === "function" && !el.closest(".ff")))) return;
      const tag = el?.tagName;
      if (ev.key === "Enter" && !ev.shiftKey && tag !== "BUTTON" && p.tipo !== "roleplay" && !(tag === "SELECT")) { ev.preventDefault(); avanzar(); return; }
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const i = LETRAS.indexOf(ev.key.toUpperCase());
      if (i >= 0 && p.opciones?.[i] && ["unica", "multiple", "sino", "medios"].includes(p.tipo)) { ev.preventDefault(); elegir(p.opciones[i].id); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const subirDe = (q: Pregunta): Subida => async (blob, meta, prog) => {
    const t = await asegurarToken();
    const s = await llamar<{ archivo: string; ruta: string; token: string }>("subir", { token: t, pregunta: q.id, tipo: q.cfg?.adjunto ? "archivo" : q.tipo, mime: meta.mime, nombre: meta.nombre, bytes: blob.size, segundos: meta.segundos, grabado: meta.grabado }, !!prueba);
    await subirFirmado(s.ruta, s.token, blob, meta.mime, prog);
    return { archivo: s.archivo };
  };
  const subir: Subida = (blob, meta, prog) => subirDe(p!)(blob, meta, prog);
  const roleplayDe = (q: Pregunta) => async (paso: "empezar" | "mensaje" | "terminar", texto?: string[]) => {
    const t = await asegurarToken();
    return llamar<RespRP>("roleplay", { token: t, pregunta: q.id, paso, texto }, !!prueba);
  };

  // ── Diseño simple: todas las preguntas del camino en una sola página (como el formulario de agendar llamada).
  const [errs, setErrs] = useState<Record<string, string>>({});
  // Diseño simple: lo que va respondiendo se guarda solo (a los 2 s de dejar de escribir), para saber hasta dónde llegó quien no termina.
  const tocado = useRef(false);
  useEffect(() => {
    if (!simple || esLocal || !slug || fase.t !== "preguntas" || !tocado.current) return;
    const t = setTimeout(() => {
      asegurarToken().then((tk) => llamar("guardar", { token: tk, respuestas: r, ...conSenales() }, !!prueba)).catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  const enviarSimple = async () => {
    if (!c) return;
    if (enCalendario?.antesDeEnviar && !(await enCalendario.antesDeEnviar())) return;
    const rec = recorrido(c, r);
    const e: Record<string, string> = {};
    for (const id of rec.vistas) {
      const q = c.preguntas.find((x) => x.id === id)!;
      const m = esLocal && (["roleplay", "video", "audio", "archivo"].includes(q.tipo) || q.cfg?.adjunto) ? null : errorDe(q, r[id], r);
      if (m) e[id] = m;
    }
    setErrs(e);
    const primero = Object.keys(e)[0];
    if (primero) { document.getElementById("q-" + primero)?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    finalForzado.current = rec.final ?? null;
    await enviar(r);
  };

  if (fase.t === "cargando" && simple && marco) return <>{marco(<p className="gh-meta">Cargando preguntas…</p>)}</>;
  if (fase.t === "cargando") return <div className="ff"><div className="ff-centro"><div className="ff-cargando" /></div></div>;
  if (fase.t === "error") return <div className="ff"><Cabecera /><div className="ff-centro"><div className="ff-panel"><h1 className="ff-titulo">Vaya…</h1><p className="ff-ayuda">{fase.msg}</p></div></div></div>;
  if (!c || !c.preguntas.length) return <div className="ff"><div className="ff-centro"><p className="ff-ayuda">Este formulario aún no tiene preguntas.</p></div></div>;

  if (fase.t === "final") return (
    <div className="ff">
      <Cabecera pct={1} />
      <div className="ff-centro"><div className="ff-panel ff-entra-sig">
        {fase.f.imagen && <img className="ff-img" src={fase.f.imagen} alt="" />}
        <h1 className="ff-titulo">{fase.f.titulo}</h1>
        {fase.f.texto && <Rico className="ff-ayuda" texto={fase.f.texto} />}
        {fase.f.boton?.url && <a className="ff-btn" href={fase.f.boton.url} target="_top" rel="noopener">{fase.f.boton.t || "Continuar"}</a>}
        {!esLocal && volverA() && <a className="ff-btn" href={volverA()!}>Seguir con mis pasos</a>}
        {fase.f.landing && !volverA() && <Landing {...fase.f.landing} hayBoton={!!fase.f.boton?.url} />}
        {fase.f.debug && <p className="ff-debug">{fase.f.debug}</p>}
        {esLocal && <button type="button" className="ff-btn-sec" onClick={() => { setR({}); setHist([]); setIdx(primera(c, {})); setFase({ t: "preguntas" }); }}>Volver a empezar</button>}
      </div></div>
    </div>
  );

  if (simple && marco) {
    const vistas = recorrido(c, r).vistas.map((id) => c.preguntas.find((q) => q.id === id)!).filter(Boolean);
    const quitarErr = (id: string) => setErrs((x) => { const y = { ...x }; delete y[id]; return y; });
    const ponerV = (id: string, v: Valor) => { quitarErr(id); tocado.current = true; setR((x) => ({ ...x, [id]: v })); };
    return <>{marco(<>
      <form className="gh-campos" data-gh-frm onSubmit={(e) => { e.preventDefault(); enviarSimple(); }} noValidate>
        {arriba}
        {vistas.map((q) => {
          if (esPantalla(q)) return (q.titulo || q.ayuda) ? <div key={q.id} className="gh-campo gh-texto">{q.titulo && <b>{q.titulo}</b>}{q.ayuda && <Rico className="gh-ayuda" texto={q.ayuda} />}</div> : null;
          const v = r[q.id];
          const ops = q.opciones ?? [];
          const varias = q.tipo === "multiple";
          return (
            <div key={q.id} id={"q-" + q.id} className={"gh-campo" + (errs[q.id] ? " mal" : "")} data-preg={q.id}>
              <label htmlFor={"c-" + q.id}>{q.titulo || "Pregunta"}{q.obligatoria && " *"}</label>
              {q.ayuda && <Rico className="gh-ayuda" texto={q.ayuda} />}
              {(q.tipo === "unica" || q.tipo === "desplegable" || q.tipo === "sino") && (
                <select id={"c-" + q.id} value={typeof v === "string" ? v : ""} onChange={(e) => ponerV(q.id, e.target.value || null)}>
                  <option value="" />
                  {ops.map((o) => <option key={o.id} value={o.id}>{o.t}</option>)}
                </select>
              )}
              {varias && (
                <div className="gh-checks">{ops.map((o) => {
                  const a = Array.isArray(v) ? (v as string[]) : [];
                  const on = a.includes(o.id);
                  return <label key={o.id} className="gh-check-op"><input type="checkbox" checked={on} onChange={() => ponerV(q.id, on ? a.filter((x) => x !== o.id) : q.cfg?.maxSel && a.length >= q.cfg.maxSel ? a : [...a, o.id])} />{o.t}</label>;
                })}</div>
              )}
              {q.tipo === "larga" && <textarea id={"c-" + q.id} rows={3} value={typeof v === "string" ? v : ""} placeholder={q.cfg?.placeholder} onChange={(e) => ponerV(q.id, e.target.value)} />}
              {["corta", "email", "telefono", "numero", "url", "fecha"].includes(q.tipo) && (
                <div className="gh-input">
                  <input id={"c-" + q.id} type={q.tipo === "email" ? "email" : q.tipo === "telefono" ? "tel" : q.tipo === "numero" ? "number" : q.tipo === "fecha" ? "date" : q.tipo === "url" ? "url" : "text"}
                    value={v == null ? "" : String(v)} placeholder={q.cfg?.placeholder}
                    onChange={(e) => ponerV(q.id, q.tipo === "numero" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)} />
                </div>
              )}
              {!["unica", "desplegable", "sino", "multiple", "larga", "corta", "email", "telefono", "numero", "url", "fecha"].includes(q.tipo) && (
                <div className="ff-campo">
                  <Campo p={q} valor={v} local={esLocal} abierto={abiertos.has(q.id)} r={r} ponerExtra={ponerExtra}
                    poner={(x) => ponerV(q.id, x)} ponerYPasar={(x) => ponerV(q.id, x)}
                    elegir={(id) => { const a = Array.isArray(v) ? (v as string[]) : []; ponerV(q.id, q.cfg?.multiple ? (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]) : id); }}
                    subir={subirDe(q)} roleplay={roleplayDe(q)} />
                </div>
              )}
              {errs[q.id] && <p className="gh-err-c">{errs[q.id]}</p>}
            </div>
          );
        })}
        <button type="submit" hidden />
      </form>
      <div className="gh-pie">
        {err && <p className="gh-err">{err}</p>}
        <button type="button" className="gh-btn" disabled={fase.t === "enviando"} onClick={enviarSimple}>{fase.t === "enviando" ? "Enviando…" : "Siguiente →"}</button>
      </div>
    </>)}</>;
  }

  if (simple) {
    const vistas = recorrido(c, r).vistas.map((id) => c.preguntas.find((q) => q.id === id)!).filter(Boolean);
    const conResp = vistas.filter((q) => !esPantalla(q));
    const hechas = conResp.filter((q) => respondida(r[q.id]) || (q.cfg?.adjunto && respondida(r[kArch(q.id)]))).length;
    let n = 0;
    return (
      <div className="ff ff-simple">
        <Cabecera pct={conResp.length ? hechas / conResp.length : 0} prueba={esPrueba} nombre={esLocal ? nombre : undefined} />
        <div className="ff-simple-cuerpo">
          {vistas.map((q) => esPantalla(q) ? (
            <section key={q.id} className={"ff-simple-pant" + (q.tipo === "bienvenida" ? " bienvenida" : "")}>
              {q.cfg?.imagen && <img className="ff-img" src={q.cfg.imagen} alt="" />}
              {q.titulo && (q.tipo === "bienvenida" ? <h1 className="ff-titulo">{q.titulo}</h1> : <h2 className="ff-simple-sec">{q.titulo}</h2>)}
              {q.ayuda && <Rico className="ff-ayuda" texto={q.ayuda} />}
            </section>
          ) : (
            <section key={q.id} id={"q-" + q.id} className={"ff-simple-p" + (errs[q.id] ? " con-error" : "")}>
              <h3 className="ff-simple-t"><span className="ff-num">{++n}</span>{q.titulo || "Pregunta sin título"}{q.obligatoria && <span className="ff-ob">*</span>}</h3>
              {q.ayuda && <Rico className="ff-ayuda" texto={q.ayuda} />}
              <div className="ff-campo" data-preg={q.id}>
                <Campo p={q} valor={r[q.id]} local={esLocal} abierto={abiertos.has(q.id)} r={r} ponerExtra={ponerExtra}
                  poner={(v) => { setErrs((x) => { const y = { ...x }; delete y[q.id]; return y; }); setR((x) => ({ ...x, [q.id]: v })); }}
                  ponerYPasar={(v) => setR((x) => ({ ...x, [q.id]: v }))}
                  elegir={(id) => {
                    const varias = q.tipo === "multiple" || (q.tipo === "medios" && q.cfg?.multiple);
                    const a = Array.isArray(r[q.id]) ? (r[q.id] as string[]) : [];
                    const v = varias ? (a.includes(id) ? a.filter((x) => x !== id) : q.cfg?.maxSel && a.length >= q.cfg.maxSel ? a : [...a, id]) : id;
                    setErrs((x) => { const y = { ...x }; delete y[q.id]; return y; });
                    setR((x) => ({ ...x, [q.id]: v }));
                  }}
                  subir={subirDe(q)} roleplay={roleplayDe(q)} />
              </div>
              {errs[q.id] && <p className="ff-error" role="alert">⚠ {errs[q.id]}</p>}
            </section>
          ))}
          {err && <p className="ff-error" role="alert">⚠ {err}</p>}
          <div className="ff-acciones">
            <button type="button" className="ff-btn" disabled={fase.t === "enviando"} onClick={enviarSimple}>{fase.t === "enviando" ? "Enviando…" : enCalendario ? "Continuar →" : "Enviar"}</button>
          </div>
        </div>
      </div>
    );
  }

  if (!p) return null;
  const pantalla = esPantalla(p);
  const varias = p.tipo === "multiple" || (p.tipo === "medios" && p.cfg?.multiple);

  return (
    <div className="ff">
      <Cabecera pct={p.tipo === "bienvenida" ? undefined : pct} prueba={esPrueba} nombre={esLocal ? nombre : undefined} />
      <div className="ff-centro">
        <div key={p.id} className={"ff-panel ff-entra-" + dir + (p.tipo === "roleplay" ? " ancho" : "") + (pantalla ? " pantalla" : "")}>
          {p.cfg?.imagen && <img className="ff-img" src={p.cfg.imagen} alt="" />}
          {parte && <span className="ff-parte">Parte {parte.n} de {parte.de}</span>}
          <h1 className="ff-titulo">
            {!pantalla && <span className="ff-num">{numero}<span aria-hidden>→</span></span>}
            {p.titulo || (pantalla ? "" : "Pregunta sin título")}{p.obligatoria && !pantalla && <span className="ff-ob" title="Obligatoria">*</span>}
          </h1>
          {p.ayuda && <Rico className="ff-ayuda" texto={p.ayuda} />}

          <div className="ff-campo" data-preg={p.id}>
            <Campo p={p} valor={valor} poner={poner} elegir={elegir} subir={subir} local={esLocal} ponerYPasar={ponerYPasar}
              abierto={abiertos.has(p.id)} r={r} ponerExtra={ponerExtra}
              roleplay={roleplayDe(p)} />
          </div>

          {err && <p className="ff-error" role="alert">⚠ {err}</p>}

          <div className="ff-acciones">
            {(pantalla || !["unica", "sino", "desplegable", "roleplay"].includes(p.tipo) || varias || respondida(valor) || (p.tipo === "roleplay" && (!p.obligatoria || esLocal))) && (
              <button type="button" className="ff-btn" disabled={fase.t === "enviando"} onClick={() => avanzar()}>
                {fase.t === "enviando" ? "Enviando…" : pantalla ? (p.cfg?.boton || (p.tipo === "bienvenida" ? "Empezar" : "Seguir")) : "fin" in siguiente(c, idx, r) ? (enCalendario ? "Continuar →" : "Enviar") : "OK ✓"}
                {pantalla && fase.t !== "enviando" && <span className="ff-flecha" aria-hidden>→</span>}
              </button>
            )}
            {pantalla && <span className="ff-toca">{p.tipo === "bienvenida" ? "Toca el botón para empezar" : "Toca el botón para pasar a las preguntas"}</span>}
            {!pantalla && p.tipo !== "roleplay" && p.tipo !== "larga" && !p.cfg?.comentario && <span className="ff-enter">pulsa <b>Enter ↵</b></span>}
            {p.tipo === "larga" && <span className="ff-enter"><b>Mayús + Enter</b> para salto de línea</span>}
          </div>
        </div>
      </div>
      {c.ajustes?.atras !== false && (
        <div className="ff-nav">
          <button type="button" aria-label="Anterior" disabled={!hist.length} onClick={atras}>↑</button>
          <button type="button" aria-label="Siguiente" onClick={() => avanzar()}>↓</button>
        </div>
      )}
    </div>
  );
}

function Cabecera({ pct, prueba, nombre }: { pct?: number; prueba?: boolean; nombre?: string }) {
  return (
    <>
      <div className="ff-barra" aria-hidden><i style={{ width: `${Math.round((pct ?? 0) * 100)}%` }} /></div>
      <header className="ff-top">
        <img src={LOGO} alt="FitManPower" className="ff-logo" />
        {prueba && <span className="ff-prueba">Prueba · no cuenta como respuesta real</span>}
        {nombre && <span className="ff-prueba">Vista previa</span>}
        {pct != null && (
          <div className="ff-avance" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} aria-label="Completado">
            <span>{Math.round(pct * 100)}% completado</span>
            <span className="ff-avance-b"><i style={{ width: `${Math.round(pct * 100)}%` }} /></span>
          </div>
        )}
      </header>
    </>
  );
}

function Campo(props: {
  p: Pregunta; valor: Valor | undefined; poner: (v: Valor) => void; elegir: (id: string) => void; subir: Subida; local: boolean;
  ponerYPasar: (v: Valor) => void; roleplay: LlamarRP; abierto: boolean;
  r: Respuestas; ponerExtra: (k: string, v: Valor) => void;
}) {
  const { p, r, ponerExtra, subir, local } = props;
  const base = <CampoBase {...props} />;
  const com = p.cfg?.comentario;
  if (com) {
    const v = r[kCom(p.id)];
    return (
      <>
        {base}
        <label className="ff-com">
          <span>{typeof com === "string" && com.trim() ? com : "Comentario (opcional)"}</span>
          <textarea rows={1} value={typeof v === "string" ? v : ""} placeholder="Escribe aquí si quieres añadir algo…"
            onChange={(e) => ponerExtra(kCom(p.id), e.target.value)} />
        </label>
      </>
    );
  }
  if (p.cfg?.adjunto) {
    const v = r[kArch(p.id)];
    return (
      <>
        {base}
        <div className="ff-adjunto">
          <span>o adjunta un archivo</span>
          <SubirArchivo mb={p.cfg?.mb} valor={(v ?? null) as { archivo: string; nombre?: string } | null} onValor={(x) => ponerExtra(kArch(p.id), x)} subir={subir} local={local} />
        </div>
      </>
    );
  }
  return base;
}

function CampoBase({ p, valor, poner, elegir, subir, local, ponerYPasar, roleplay, abierto }: {
  p: Pregunta; valor: Valor | undefined; poner: (v: Valor) => void; elegir: (id: string) => void; subir: Subida; local: boolean;
  ponerYPasar: (v: Valor) => void; roleplay: LlamarRP; abierto: boolean;
}) {
  const cfg = p.cfg ?? {};
  const txt = typeof valor === "string" || typeof valor === "number" ? String(valor) : "";
  const foco = (el: HTMLInputElement | HTMLTextAreaElement | null) => { if (el && !el.dataset.f) { el.dataset.f = "1"; setTimeout(() => el.focus({ preventScroll: true }), 380); } };
  const sel = (id: string) => (Array.isArray(valor) ? valor.includes(id) : valor === id);

  switch (p.tipo) {
    case "bienvenida": case "info": return null;
    case "corta": case "email": case "telefono": case "url":
      return <input ref={foco} className="ff-input" type={p.tipo === "email" ? "email" : p.tipo === "telefono" ? "tel" : p.tipo === "url" ? "url" : "text"}
        inputMode={p.tipo === "telefono" ? "tel" : p.tipo === "email" ? "email" : p.tipo === "url" ? "url" : undefined}
        autoComplete={p.cfg?.campo === "nombre" ? "name" : p.tipo === "email" ? "email" : p.tipo === "telefono" ? "tel" : "off"}
        placeholder={cfg.placeholder || (p.tipo === "email" ? "nombre@ejemplo.com" : p.tipo === "telefono" ? "+34 600 000 000" : p.tipo === "url" ? "https://" : "Escribe tu respuesta aquí…")}
        value={txt} onChange={(e) => poner(e.target.value)} />;
    case "numero":
      return <input ref={foco} className="ff-input" type="number" inputMode="decimal" min={cfg.min} max={cfg.max} step={cfg.paso ?? "any"} placeholder={cfg.placeholder || "Escribe un número"}
        value={txt} onChange={(e) => poner(e.target.value === "" ? null : Number(e.target.value))} />;
    case "fecha":
      return <input className="ff-input" type="date" value={txt} onChange={(e) => poner(e.target.value)} />;
    case "larga":
      return <textarea ref={foco} className="ff-input ff-larga" rows={3} placeholder={cfg.placeholder || "Escribe tu respuesta aquí…"} value={txt}
        onChange={(e) => { poner(e.target.value); e.target.style.height = "auto"; e.target.style.height = e.target.scrollHeight + "px"; }} />;
    case "desplegable":
      return (
        <select className="ff-input ff-select" value={txt} onChange={(e) => poner(e.target.value || null)}>
          <option value="">Elige una opción…</option>
          {p.opciones?.map((o) => <option key={o.id} value={o.id}>{o.t}</option>)}
        </select>
      );
    case "unica": case "multiple": case "sino":
      return (
        <div className={"ff-opciones" + (p.tipo === "sino" ? " fila" : "")} role={p.tipo === "multiple" ? "group" : "radiogroup"}>
          {p.tipo === "multiple" && <p className="ff-nota">{cfg.maxSel ? `Elige hasta ${cfg.maxSel}` : "Elige todas las que quieras"}</p>}
          {p.opciones?.map((o, i) => (
            <button type="button" key={o.id} className="ff-op" aria-pressed={sel(o.id)} onClick={() => elegir(o.id)}>
              <span className="ff-letra">{LETRAS[i]}</span><span>{o.t}</span>{sel(o.id) && <span className="ff-check">✓</span>}
            </button>
          ))}
        </div>
      );
    case "medios":
      return (
        <div className="ff-medios">
          {p.opciones?.map((o, i) => (
            <button type="button" key={o.id} className="ff-medio" aria-pressed={sel(o.id)} onClick={() => elegir(o.id)}>
              <span className="ff-medio-m">
                {o.media?.url ? (o.media.tipo === "video" ? <video src={o.media.url} muted playsInline loop autoPlay preload="metadata" /> : <img src={o.media.url} alt={o.t} />) : <span className="ff-medio-vacio">Sin {o.media?.tipo === "video" ? "vídeo" : "imagen"}</span>}
              </span>
              <span className="ff-medio-t"><span className="ff-letra">{LETRAS[i]}</span>{o.t}{sel(o.id) && <span className="ff-check">✓</span>}</span>
            </button>
          ))}
        </div>
      );
    case "ordenar": {
      const orden = Array.isArray(valor) && valor.length ? valor : (p.opciones ?? []).map((o) => o.id);
      const mover = (i: number, d: number) => { const a = [...orden]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; poner(a); };
      return (
        <ol className="ff-ordenar">
          {orden.map((id, i) => {
            const o = p.opciones?.find((x) => x.id === id);
            return o ? <li key={id}><span className="ff-letra">{i + 1}</span><span className="t">{o.t}</span>
              <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
              <button type="button" aria-label="Bajar" disabled={i === orden.length - 1} onClick={() => mover(i, 1)}>↓</button></li> : null;
          })}
          {!(Array.isArray(valor) && valor.length) && <li className="ff-nota-li"><button type="button" className="ff-btn-sec mini" onClick={() => poner(orden)}>Me vale este orden</button></li>}
        </ol>
      );
    }
    case "escala": case "opinion": {
      const min = cfg.min ?? (p.tipo === "opinion" ? 0 : 1), max = cfg.max ?? (p.tipo === "opinion" ? 10 : 5);
      const n = typeof valor === "number" ? valor : null;
      const estrellas = p.tipo === "escala" && cfg.estilo === "estrellas";
      const vals = Array.from({ length: Math.max(0, Math.min(max - min, 20)) + 1 }, (_, i) => min + i);
      return (
        <div className="ff-escala-w">
          <div className={"ff-escala" + (estrellas ? " estrellas" : "")}>
            {vals.map((v) => (
              <button type="button" key={v} aria-pressed={n === v} aria-label={String(v)} className={estrellas && n != null && v <= n ? "on" : ""}
                onClick={() => ponerYPasar(v)}>{estrellas ? "★" : v}</button>
            ))}
          </div>
          {(cfg.etqMin || cfg.etqMax) && <div className="ff-escala-etq"><span>{cfg.etqMin}</span><span>{cfg.etqMax}</span></div>}
        </div>
      );
    }
    case "archivo":
      return <SubirArchivo aceptar={cfg.aceptar} mb={cfg.mb} valor={valor as { archivo: string; nombre?: string } | null} onValor={poner} subir={subir} local={local} />;
    case "video": case "audio":
      return <Grabador tipo={p.tipo} segundos={cfg.segundos} valor={valor as { archivo: string; nombre?: string } | null} onValor={poner} subir={subir} local={local} />;
    case "roleplay": {
      const hechos = valor && typeof valor === "object" && "intentos" in valor ? valor.intentos : 0;
      return <Roleplay p={p} hechos={hechos} abierto={abierto} local={local} llamar={roleplay} onIntentos={(n) => poner({ intentos: n })} />;
    }
  }
  return null;
}

/** Lleva a la landing del resultado tras unos segundos (o al momento), con un enlace por si el navegador no lo hace. */
function Landing({ url, segundos, hayBoton }: { url: string; segundos: number; hayBoton: boolean }) {
  const [quedan, setQuedan] = useState(segundos);
  useEffect(() => {
    const ir = () => { try { (window.top ?? window).location.href = url; } catch { window.location.href = url; } };
    if (segundos <= 0) { ir(); return; }
    const t0 = Date.now();
    const iv = window.setInterval(() => {
      const q = Math.max(0, segundos - Math.floor((Date.now() - t0) / 1000));
      setQuedan(q);
      if (q <= 0) { window.clearInterval(iv); ir(); }
    }, 250);
    return () => window.clearInterval(iv);
  }, [url, segundos]);
  return (
    <p className="ff-ayuda ff-landing">
      {quedan > 0 ? <>Te llevamos a tu resultado en {quedan} s…</> : <>Te llevamos a tu resultado…</>}{" "}
      {!hayBoton && <a href={url} target="_top" rel="noopener">Ir ahora</a>}
    </p>
  );
}
