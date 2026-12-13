"use client";
// Asistente de IA del embudo: le dices en tu idioma qué quieres medir y de dónde sale el dato, y propone los cambios.
// Nada se guarda hasta que pulsas «Aplicar».
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { leerConexiones } from "../../embudos/datos";
import { claveDe, validarFormula, FUENTES, type Embudo, type Metrica } from "../../embudos/logica";

type Msg = { rol: "yo" | "ia"; t: string; cambios?: string[] };
type Propuesta = { ms: Metrica[]; cambios: string[]; avisos: string[] };

const EJEMPLOS = [
  "Añade los emails abiertos, salen de GoHighLevel",
  "Quiero ver el coste por asistente a la clase 1",
  "Pon el objetivo de CPL en 3 €",
  "Los cobros salen de Stripe",
];

const FORMATOS = new Set(["num", "eur", "pct", "x", "tiempo"]);

/** Revisa lo que propone la IA: claves únicas y válidas, fuentes que existen, fórmulas correctas. */
function revisar(propuestas: Metrica[], antes: Metrica[]): { ms: Metrica[]; avisos: string[] } {
  const avisos: string[] = [];
  const previas = new Map(antes.map((m) => [m.k, m]));
  const vistas = new Set<string>();
  const ms: Metrica[] = [];
  for (const p0 of propuestas) {
    if (!p0?.n) continue;
    // Para una métrica que ya existía, lo que la IA no manda (o manda vacío) se queda como estaba.
    const prev = previas.get(p0.k);
    const p = { ...(prev ?? {}), ...Object.fromEntries(Object.entries(p0).filter(([, v]) => v != null && v !== "")) } as Metrica;
    if (prev && p0.origen === "formula" && !p0.f && prev.f) p.f = prev.f;
    let k = /^[a-z][a-z0-9_]*$/.test(p.k ?? "") ? p.k : claveDe(p.n, [...vistas]);
    while (vistas.has(k)) k += "_2";
    vistas.add(k);
    const m: Metrica = { k, n: String(p.n).slice(0, 80), g: String(p.g || "Otros").slice(0, 40), origen: p.origen, fmt: FORMATOS.has(p.fmt) ? p.fmt : "num" };
    if (p.origen === "auto") {
      if (FUENTES.some((f) => f.k === p.fuente)) m.fuente = p.fuente;
      else { m.origen = "manual"; avisos.push(`«${m.n}»: esa fuente no existe todavía, queda a mano.`); }
    } else if (p.origen === "formula") m.f = p.f ?? "";
    else m.origen = "manual";
    if (p.rel?.length) m.rel = p.rel.filter((r) => r?.k && r?.t).map((r) => ({ k: r.k, t: r.t, ...(r.modo ? { modo: r.modo } : {}) }));
    if (typeof p.obj === "number") m.obj = p.obj;
    if (p.mejor === "alto" || p.mejor === "bajo") m.mejor = p.mejor;
    if (p.ayuda) m.ayuda = p.ayuda;
    if (p.color) m.color = p.color;
    if (p.oculta) m.oculta = true;
    if (p.pide) m.pide = String(p.pide).slice(0, 80);
    if (prev?.clase) m.clase = prev.clase; // las clases van ligadas a los vídeos: no se tocan
    ms.push(m);
  }
  const ks = ms.map((m) => m.k);
  for (const m of ms) {
    if (m.origen === "formula") {
      const e = validarFormula(m.f ?? "", ks, m.k);
      if (e) { avisos.push(`«${m.n}»: fórmula no válida (${e}), queda a mano.`); m.origen = "manual"; delete m.f; }
    }
    if (m.rel) m.rel = m.rel.filter((r) => ks.includes(r.k) && r.k !== m.k);
  }
  return { ms, avisos };
}

/** La IA solo manda lo nuevo o cambiado: se junta con la lista actual (las nuevas van al final de su grupo). */
function juntar(base: Metrica[], cambiadas: Metrica[], quitar: string[]): Metrica[] {
  const fuera = new Set(quitar);
  let out = base.filter((m) => !fuera.has(m.k));
  for (const c of cambiadas) {
    if (!c?.n) continue;
    const i = out.findIndex((m) => m.k === c.k);
    const prev = i >= 0 ? out[i] : null;
    if (prev && prev.g === c.g) { out[i] = c; continue; }
    if (prev) out = out.filter((_, j) => j !== i); // cambia de grupo: se mueve al final del nuevo
    const ult = out.map((m) => m.g).lastIndexOf(c.g);
    out.splice(ult >= 0 ? ult + 1 : out.length, 0, c);
  }
  return out;
}

export function Asistente({ emb, editor, onAplicar }: { emb: Embudo; editor: boolean; onAplicar: (ms: Metrica[]) => Promise<void> }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [txt, setTxt] = useState("");
  const [pensando, setPensando] = useState(false);
  const [prop, setProp] = useState<Propuesta | null>(null);
  const [conectadas, setConectadas] = useState<Set<string>>(new Set());
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    leerConexiones(emb.empresa_id).then((cs) => setConectadas(new Set(cs.filter((c) => c.estado === "ok").map((c) => c.herramienta))), () => {});
  }, [emb.empresa_id]);
  useEffect(() => { fin.current?.scrollIntoView({ block: "nearest" }); }, [msgs, prop]);

  const enviar = async (t: string) => {
    t = t.trim();
    if (!t || pensando) return;
    const base = prop?.ms ?? emb.metricas;
    setMsgs((l) => [...l, { rol: "yo", t }]); setTxt(""); setPensando(true);
    try {
      const { data, error } = await supabase().functions.invoke("mkt-ia-embudo", {
        body: {
          embudo: emb.id, mensaje: t, historial: msgs.map(({ rol, t }) => ({ rol, t })), metricas: base,
          fuentes: FUENTES.map((f) => ({ k: f.k, t: f.t, fmt: f.fmt, listo: f.listo, conectada: f.herramienta === "calendario" || conectadas.has(f.herramienta) })),
        },
      });
      if (error) {
        let msg = error.message;
        try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
        throw new Error(msg);
      }
      const r = data as { respuesta: string; cambios: string[]; metricas: Metrica[] | null; quitar?: string[] };
      setMsgs((l) => [...l, { rol: "ia", t: r.respuesta, cambios: r.metricas ? r.cambios : undefined }]);
      if (r.metricas) {
        const { ms, avisos } = revisar(juntar(base, r.metricas, r.quitar ?? []), base);
        setProp({ ms, cambios: [...(prop?.cambios ?? []), ...r.cambios], avisos });
      }
    } catch (e) {
      setMsgs((l) => [...l, { rol: "ia", t: "No he podido responder: " + (e as Error).message }]);
    } finally { setPensando(false); }
  };

  if (!editor) return null;
  const nuevas = prop ? prop.ms.filter((m) => !emb.metricas.some((x) => x.k === m.k)).length : 0;
  const quitadas = prop ? emb.metricas.filter((m) => !prop.ms.some((x) => x.k === m.k)).length : 0;

  return (
    <section className="ia-caja">
      <h2>✨ Pídeselo a la IA</h2>
      <p className="sub">Dile con tus palabras qué quieres medir, de dónde sale cada dato o qué objetivo tiene. Ella prepara los cambios y tú decides si se aplican.</p>
      {msgs.length > 0 && (
        <div className="ia-chat">
          {msgs.map((m, i) => (
            <div key={i} className={"ia-msg " + m.rol}>
              <p>{m.t}</p>
              {m.cambios && m.cambios.length > 0 && <ul>{m.cambios.map((c, j) => <li key={j}>{c}</li>)}</ul>}
            </div>
          ))}
          {pensando && <div className="ia-msg ia"><p className="meta">Pensando… (suele tardar unos segundos)</p></div>}
          <div ref={fin} />
        </div>
      )}
      {prop && (
        <div className="ia-prop">
          <b>Cambios preparados</b>
          <span className="meta"> · {prop.ms.length} métricas{nuevas ? ` · ${nuevas} nuevas` : ""}{quitadas ? ` · ${quitadas} quitadas` : ""}</span>
          {prop.avisos.length > 0 && <ul className="err">{prop.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}
          <div className="bar" style={{ marginTop: 8 }}>
            <button className="btn primary" type="button" onClick={async () => { await onAplicar(prop.ms); setProp(null); setMsgs((l) => [...l, { rol: "ia", t: "Aplicado ✓. Ya lo tienes en la tabla." }]); }}>Aplicar</button>
            <button className="btn ghost" type="button" onClick={() => { setProp(null); setMsgs((l) => [...l, { rol: "ia", t: "Descartado: no he cambiado nada." }]); }}>Descartar</button>
          </div>
        </div>
      )}
      <form className="ia-form" onSubmit={(e) => { e.preventDefault(); void enviar(txt); }}>
        <textarea rows={2} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Ej.: añade las personas que abren el email de recordatorio; salen de GoHighLevel"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviar(txt); } }} aria-label="Mensaje para la IA" />
        <button className="btn primary" type="submit" disabled={pensando || !txt.trim()}>{pensando ? "…" : "Enviar"}</button>
      </form>
      {msgs.length === 0 && (
        <div className="chips" style={{ marginTop: 8 }}>
          {EJEMPLOS.map((e) => <button key={e} type="button" onClick={() => void enviar(e)}>{e}</button>)}
        </div>
      )}
    </section>
  );
}

