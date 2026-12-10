"use client";
// Página pública de reserva (la ve el lead). Una pregunta por pantalla, después elige día y hora.
// Las reglas de cualificación se comprueban en el servidor (el lead nunca las ve).
import { useEffect, useMemo, useState } from "react";
import { FN_AGENDA } from "./datos";
import type { Pregunta } from "./logica";

type Info = { nombre: string; descripcion: string; duracion_min: number; zona: string; logo?: string; formulario: { preguntas: Pregunta[]; ajustes: { whatsapp?: string } } | null };
type Hueco = { inicio: string };
type Paso = { t: "cargando" } | { t: "error"; msg: string } | { t: "pregunta"; i: number } | { t: "bloqueado"; msg: string } | { t: "hora" } | { t: "hecho"; msg: string; meet?: string };

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const zonaLocal = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Madrid"; } catch { return "Europe/Madrid"; } };
async function llamar(accion: string, cuerpo: object) {
  const r = await fetch(`${FN_AGENDA}?accion=${accion}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error ?? `Error ${r.status}`);
  return j;
}
const waUrl = (n?: string) => (n ? `https://wa.me/${n.replace(/[^\d]/g, "")}?text=${encodeURIComponent("¡Hola! Estaba intentando reservar una llamada y necesito ayuda.")}` : null);

export function Reserva({ slug }: { slug: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [paso, setPaso] = useState<Paso>({ t: "cargando" });
  const [resp, setResp] = useState<Record<string, string | string[]>>({});
  const [huecos, setHuecos] = useState<Hueco[] | null>(null);
  const [dia, setDia] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const zona = useMemo(() => zonaLocal(), []);

  const visibles = useMemo(() => (info?.formulario?.preguntas ?? []).filter((p) => p.tipo !== "oculto"), [info]);
  const atribucion = useMemo(() => {
    if (typeof window === "undefined") return {};
    const q = new URLSearchParams(window.location.search), out: Record<string, string> = {};
    q.forEach((v, k) => { if (v) out[k] = v.slice(0, 200); });
    return out;
  }, []);

  useEffect(() => {
    llamar("info", { slug }).then((j: Info) => {
      setInfo(j);
      setPaso((j.formulario?.preguntas ?? []).some((p) => p.tipo !== "oculto") ? { t: "pregunta", i: 0 } : { t: "hora" });
    }, (e) => setPaso({ t: "error", msg: e.message }));
  }, [slug]);

  useEffect(() => {
    if (paso.t !== "hora" || huecos) return;
    llamar("huecos", { slug }).then((j) => { setHuecos(j.huecos); if (j.huecos[0]) setDia(new Date(j.huecos[0].inicio).toLocaleDateString("sv-SE", { timeZone: zona })); },
      (e) => setPaso({ t: "error", msg: e.message }));
  }, [paso, huecos, slug, zona]);

  const respuestasConOcultas = () => {
    const r = { ...resp };
    for (const p of info?.formulario?.preguntas ?? []) if (p.tipo === "oculto" && p.param) r[p.id] = atribucion[p.param] ?? "";
    return r;
  };

  const siguiente = async () => {
    if (paso.t !== "pregunta") return;
    const p = visibles[paso.i];
    const v = resp[p.id];
    const vacio = !v || (Array.isArray(v) ? !v.length : !String(v).trim());
    if (p.obligatoria && vacio) { setAviso("Responde para continuar"); return; }
    if (p.tipo === "email" && !vacio && !/^\S+@\S+\.\S+$/.test(String(v))) { setAviso("Revisa el email"); return; }
    if (p.tipo === "telefono" && !vacio && String(v).replace(/\D/g, "").length < 8) { setAviso("Revisa el teléfono (con prefijo si no es de España)"); return; }
    setAviso(null);
    if (paso.i + 1 < visibles.length) { setPaso({ t: "pregunta", i: paso.i + 1 }); return; }
    setEnviando(true);
    try {
      const j = await llamar("comprobar", { slug, respuestas: respuestasConOcultas() });
      setPaso(j.bloquear ? { t: "bloqueado", msg: j.mensaje } : { t: "hora" });
    } catch (e) { setAviso((e as Error).message); }
    setEnviando(false);
  };

  const reservar = async () => {
    if (!hora) return;
    setEnviando(true); setAviso(null);
    try {
      const j = await llamar("reservar", { slug, inicio: hora, respuestas: respuestasConOcultas(), atribucion, zona });
      if (j.url) { window.location.href = j.url; return; }
      setPaso({ t: "hecho", msg: j.mensaje, meet: j.meet_url });
    } catch (e) {
      setAviso((e as Error).message);
      setHuecos(null); setHora(null); // la hora puede haberse ocupado: recargar
    }
    setEnviando(false);
  };

  const dias = useMemo(() => {
    const m = new Map<string, Hueco[]>();
    for (const h of huecos ?? []) { const k = new Date(h.inicio).toLocaleDateString("sv-SE", { timeZone: zona }); m.set(k, [...(m.get(k) ?? []), h]); }
    return m;
  }, [huecos, zona]);

  const wa = waUrl(info?.formulario?.ajustes?.whatsapp);
  return (
    <div className="rs">
      <header className="rs-top"><img src={info?.logo || LOGO} alt="FitManPower" /></header>
      <main className="rs-main">
        {paso.t === "cargando" && <p className="rs-meta">Cargando…</p>}
        {paso.t === "error" && <p className="rs-err">{paso.msg}</p>}
        {info && paso.t === "pregunta" && (() => {
          const p = visibles[paso.i];
          const v = resp[p.id];
          return (
            <form className="rs-preg" key={p.id} onSubmit={(e) => { e.preventDefault(); siguiente(); }}>
              {paso.i === 0 && <><h1>{info.nombre}</h1>{info.descripcion && <p className="rs-desc">{info.descripcion}</p>}</>}
              <div className="rs-prog"><span style={{ width: `${((paso.i + 1) / visibles.length) * 100}%` }} /></div>
              <label className="rs-q"><span className="rs-n">{paso.i + 1} →</span> {p.titulo}{p.obligatoria && " *"}</label>
              {p.ayuda && <p className="rs-meta">{p.ayuda}</p>}
              {p.tipo === "opcion" && (
                <div className="rs-ops">{(p.opciones ?? []).map((o, k) => (
                  <button type="button" key={k} className={"rs-op" + (v === o.t ? " on" : "")} onClick={() => { setResp({ ...resp, [p.id]: o.t }); setAviso(null); }}>
                    <span className="rs-k">{String.fromCharCode(65 + k)}</span>{o.t}</button>
                ))}</div>
              )}
              {p.tipo === "multiple" && (
                <div className="rs-ops">{(p.opciones ?? []).map((o, k) => {
                  const sel = Array.isArray(v) && v.includes(o.t);
                  return <button type="button" key={k} className={"rs-op" + (sel ? " on" : "")} onClick={() => {
                    const act = Array.isArray(v) ? v : [];
                    setResp({ ...resp, [p.id]: sel ? act.filter((x) => x !== o.t) : [...act, o.t] }); setAviso(null);
                  }}><span className="rs-k">{sel ? "✓" : String.fromCharCode(65 + k)}</span>{o.t}</button>;
                })}</div>
              )}
              {p.tipo === "largo" && <textarea autoFocus rows={4} value={String(v ?? "")} onChange={(e) => setResp({ ...resp, [p.id]: e.target.value })} />}
              {["texto", "email", "telefono"].includes(p.tipo) && (
                <input autoFocus type={p.tipo === "email" ? "email" : p.tipo === "telefono" ? "tel" : "text"} value={String(v ?? "")}
                  autoComplete={p.campo === "nombre" ? "name" : p.tipo === "email" ? "email" : p.tipo === "telefono" ? "tel" : "off"}
                  onChange={(e) => setResp({ ...resp, [p.id]: e.target.value })} />
              )}
              {aviso && <p className="rs-err">{aviso}</p>}
              <div className="rs-nav">
                {paso.i > 0 && <button type="button" className="rs-atras" onClick={() => setPaso({ t: "pregunta", i: paso.i - 1 })}>←</button>}
                <button type="submit" className="rs-ok" disabled={enviando}>{paso.i + 1 < visibles.length ? "Siguiente" : enviando ? "Un momento…" : "Ver horas disponibles"}</button>
              </div>
            </form>
          );
        })()}
        {paso.t === "bloqueado" && (
          <div className="rs-fin">
            <h1>Gracias por tus respuestas</h1>
            <p className="rs-desc">{paso.msg}</p>
            {wa && <a className="rs-ok" href={wa}>Escríbenos por WhatsApp</a>}
          </div>
        )}
        {info && paso.t === "hora" && (
          <div className="rs-hora">
            <h1>Elige día y hora</h1>
            <p className="rs-meta">Llamada de {info.duracion_min} min por videollamada · horas en tu zona ({zona.replace(/_/g, " ")})</p>
            {!huecos ? <p className="rs-meta">Buscando horas libres…</p> : !huecos.length ? (
              <div className="rs-fin"><p className="rs-desc">Ahora mismo no quedan horas libres.</p>{wa && <a className="rs-ok" href={wa}>Escríbenos por WhatsApp</a>}</div>
            ) : (
              <>
                <div className="rs-dias">
                  {[...dias.keys()].map((d) => (
                    <button type="button" key={d} className={"rs-dia" + (d === dia ? " on" : "")} onClick={() => { setDia(d); setHora(null); }}>
                      {new Date(d + "T12:00").toLocaleDateString("es-ES", { weekday: "short" })}<b>{new Date(d + "T12:00").getDate()}</b>{new Date(d + "T12:00").toLocaleDateString("es-ES", { month: "short" })}
                    </button>
                  ))}
                </div>
                <div className="rs-horas">
                  {(dia ? dias.get(dia) ?? [] : []).map((h) => (
                    <button type="button" key={h.inicio} className={"rs-h" + (hora === h.inicio ? " on" : "")} onClick={() => setHora(h.inicio)}>
                      {new Date(h.inicio).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: zona })}
                    </button>
                  ))}
                </div>
                {aviso && <p className="rs-err">{aviso}</p>}
                <div className="rs-nav">
                  {visibles.length > 0 && <button type="button" className="rs-atras" onClick={() => setPaso({ t: "pregunta", i: visibles.length - 1 })}>←</button>}
                  <button type="button" className="rs-ok" disabled={!hora || enviando} onClick={reservar}>
                    {enviando ? "Reservando…" : hora ? `Reservar ${new Date(hora).toLocaleString("es-ES", { weekday: "long", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: zona })}` : "Elige una hora"}
                  </button>
                </div>
              </>
            )}
            {wa && huecos && huecos.length > 0 && <p className="rs-meta">¿No te encaja ninguna hora? <a href={wa}>Escríbenos por WhatsApp</a></p>}
          </div>
        )}
        {paso.t === "hecho" && (
          <div className="rs-fin">
            <div className="rs-check">✓</div>
            <h1>¡Llamada reservada!</h1>
            <p className="rs-desc">{paso.msg}</p>
            {paso.meet && <p className="rs-meta">Enlace de la videollamada: <a href={paso.meet}>{paso.meet}</a></p>}
          </div>
        )}
      </main>
    </div>
  );
}
