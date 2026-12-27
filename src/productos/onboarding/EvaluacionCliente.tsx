"use client";
// Evaluación inicial desde el enlace del cliente: una pregunta por pantalla y, las abiertas, también hablando. Lo que va contestando se queda en su móvil hasta que la envía: con el enlace no se puede volver a leer.
import { useEffect, useRef, useState } from "react";
import { Pregunta } from "@/clientes/nutri/Pregunta";
import { pega, SECCIONES_EV, toca, vacia, type Respuestas } from "@/clientes/nutri/cuestionario";

const TODAS = SECCIONES_EV.flatMap((s) => s.preguntas.map((q) => ({ q, s: s.titulo })));
const leido = (k: string) => { if (!k) return {}; try { return JSON.parse(localStorage.getItem(k) ?? "{}") as Respuestas; } catch { return {}; } };
const apunta = (k: string, v: string) => { if (k) try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

const MAX_SEG = 300, mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
/** Contestar hablando: se graba, se pasa a texto y queda escrito en la casilla para repasarlo. El audio no se guarda. */
function Dictar({ oir, texto, ocupado }: { oir: (b: Blob) => Promise<string>; texto: (t: string) => void; /** Mientras graba o escribe no se cambia de pregunta. */ ocupado: (si: boolean) => void }) {
  const [e, setE] = useState<"nada" | "pide" | "graba" | "pasa">("nada"), [seg, setSeg] = useState(0), [error, setError] = useState<string | null>(null), [falla, setFalla] = useState<Blob | null>(null);
  const rec = useRef<MediaRecorder | null>(null), vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; const r = rec.current; if (r) { r.onstop = null; if (r.state !== "inactive") r.stop(); r.stream.getTracks().forEach((t) => t.stop()); } }; }, []);
  useEffect(() => { if (e !== "graba") return; const d = Date.now(), i = setInterval(() => { const s = Math.floor((Date.now() - d) / 1000); setSeg(s); if (s >= MAX_SEG && rec.current?.state === "recording") rec.current.stop(); }, 500); return () => clearInterval(i); }, [e]);
  const pasa = async (b: Blob) => {
    setE("pasa"); setError(null); setFalla(null); ocupado(true);
    try { const t = await oir(b); if (vivo.current) texto(t); } catch (x) { if (vivo.current) { setError((x as Error).message); setFalla(b); } }
    if (vivo.current) { setE("nada"); ocupado(false); }
  };
  const graba = async () => {
    setError(null); setFalla(null); setE("pide"); ocupado(true);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!vivo.current) return s.getTracks().forEach((t) => t.stop());
      const mimeType = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)), r = new MediaRecorder(s, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 48_000 }), trozos: Blob[] = [];
      r.ondataavailable = (x) => { if (x.data.size) trozos.push(x.data); };
      r.onstop = () => { s.getTracks().forEach((t) => t.stop()); rec.current = null; void pasa(new Blob(trozos, { type: (r.mimeType || "audio/webm").split(";")[0] })); };
      rec.current = r; r.start(1000); setSeg(0); setE("graba");
    } catch { if (vivo.current) { setE("nada"); ocupado(false); setError("No podemos usar el micrófono. Dale permiso en el navegador o escríbelo."); } }
  };
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  return <div className="ev-voz">
    {e === "graba" ? <button type="button" className="ev-mic on" onClick={() => rec.current?.stop()}><i aria-hidden="true" />Terminar · {mmss(seg)}</button>
      : e === "pasa" ? <p role="status">Pasando tu audio a texto…</p> : <button type="button" className="ev-mic" disabled={e === "pide"} onClick={() => void graba()}>🎙 {e === "pide" ? "Dale permiso al micrófono…" : "Contestar con un audio"}</button>}
    {error && <p className="cf-error" role="alert">{error} {falla && <button type="button" className="ob-otra" onClick={() => void pasa(falla)}>Probar otra vez</button>}</p>}
  </div>;
}

export function EvaluacionCliente({ clave, datos, enviar, oir }: { /** Para guardar el borrador en su móvil. Sin ella, vista previa: no se guarda. */ clave?: string; datos: { nombre: string; email: string; tel: string }; enviar: (a: Respuestas) => Promise<void>; oir: (pregunta: string, b: Blob) => Promise<string> }) {
  const k = clave ? "fmp-ev2-" + clave : "", [tiene] = useState(() => Object.entries(datos).filter(([, v]) => !vacia(v)).map(([id]) => id));
  const [a, setA] = useState<Respuestas>(() => ({ ...datos, ...leido(k) })), [id, setId] = useState(() => { try { return (k && localStorage.getItem(k + "-n")) || ""; } catch { return ""; } });
  const [error, setError] = useState<string | null>(null), [yendo, setYendo] = useState(false), [ocupado, setOcupado] = useState(false), caja = useRef<HTMLDivElement>(null), salto = useRef<ReturnType<typeof setTimeout>>(undefined);
  const de = (x: Respuestas) => TODAS.filter((y) => toca(y.q, x, tiene)), xs = de(a), n = Math.max(0, xs.findIndex((x) => x.q.id === id)), { q, s } = xs[n], ult = n === xs.length - 1;
  useEffect(() => () => clearTimeout(salto.current), []);
  const ir = (otra: string) => { clearTimeout(salto.current); setId(otra); if (k) apunta(k + "-n", otra); setError(null); if (k) window.scrollTo(0, 0); requestAnimationFrame(() => caja.current?.querySelector<HTMLElement>("legend")?.focus({ preventScroll: true })); };
  const sigue = (x: Respuestas) => { const ys = de(x), i = ys.findIndex((y) => y.q.id === q.id); if (ys[i + 1]) ir(ys[i + 1].q.id); };
  const poner = (c: Respuestas) => {
    clearTimeout(salto.current); const x = { ...a, ...c }; setA(x); apunta(k, JSON.stringify(x)); setError(null);
    // Las de un solo toque pasan solas, con un momento para ver lo elegido.
    if ((q.tipo === "radio" || (q.tipo === "siNo" && c[q.id] === "No")) && !ult) salto.current = setTimeout(() => sigue(x), 280);
  };
  const seguir = async () => {
    clearTimeout(salto.current); const m = pega(q, a); if (m) return setError(m);
    if (!ult) return sigue(a);
    // Si algo de antes se quedó a medias (al cambiar una respuesta salen otras), se vuelve ahí.
    const f = xs.find((x) => pega(x.q, a)); if (f) { ir(f.q.id); return setError(pega(f.q, a)); }
    setYendo(true); setError(null);
    try { await enviar(a); if (k) try { localStorage.removeItem(k); localStorage.removeItem(k + "-n"); } catch { /* */ } } catch (e) { setError((e as Error).message); setYendo(false); }
  };
  return (
    <div className="ob-ev" ref={caja}>
      <div className="ob-barra" role="progressbar" aria-label="Evaluación" aria-valuemin={0} aria-valuemax={xs.length} aria-valuenow={n + 1}><i style={{ width: `${((n + 1) / xs.length) * 100}%` }} /></div>
      <p className="cf-peq">{s} · {n + 1} de {xs.length}</p>
      <form onSubmit={(e) => { e.preventDefault(); if (!yendo && !ocupado) void seguir(); }}>
        <fieldset key={q.id} data-q={q.id}><legend tabIndex={-1}>{q.texto}</legend>{q.ayuda && <p className="cf-peq">{q.ayuda}</p>}
          {q.audio && <Dictar oir={(b) => oir(q.id, b)} ocupado={setOcupado} texto={(t) => poner({ [q.id]: [String(a[q.id] ?? "").trim(), t].filter(Boolean).join("\n") })} />}
          <Pregunta q={q} a={a} poner={poner} />{q.audio && <p className="cf-peq">Escríbelo o cuéntalo en un audio y repasa el texto. El audio no se guarda.</p>}</fieldset>
        {error && <p className="cf-error" role="alert">{error}</p>}
        <div className="og-nav">{n ? <button type="button" className="cf-sec" disabled={yendo || ocupado} onClick={() => ir(xs[n - 1].q.id)}>‹ Atrás</button> : <span />}<button className="cf-boton" disabled={yendo || ocupado}>{yendo ? "Enviando…" : ult ? "Enviar mi evaluación" : !q.obligatoria && vacia(a[q.id]) ? q.tipo === "quitar" ? "Como de todo" : "Saltar" : "Siguiente"}</button></div>
      </form>
    </div>
  );
}
