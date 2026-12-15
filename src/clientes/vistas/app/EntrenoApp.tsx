"use client";
// Entreno en la app de la clienta: vista previa → «¡Prepárate!» 3-2-1 → un ejercicio por pantalla
// con cronómetro y series → al finalizar, esfuerzo 0-10 y valoración en estrellas.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { nowStamp, num, pad } from "../../base";
import { isEx } from "../../dominio";
import type { Kit } from "../../kit";
import { Miniatura, Portada, tienePortada } from "../../Miniatura";
import { Icono } from "../../ui";
import { Figura } from "../libreria/Ejercicios";

type Serie = { r: string; kg: string; ok?: boolean };
type Estado = { fase: "previa" | "cuenta" | "curso" | "fin"; paso: number; inicio: number; fin?: number; series: Record<string, Serie[]> };

const nSeries = (it: any) => Math.max(1, Math.min(20, Math.round(num(it.sets) || 1)));
const repsDe = (it: any) => (String(it.reps || "").match(/\d+/) || [""])[0];
const segs = (v0: any) => { const v = String(v0 || ""); const m = v.match(/(\d+):(\d+)/); if (m) return +m[1] * 60 + +m[2]; const n = parseFloat(v.replace(",", ".")) || 0; return /min|'/.test(v) && !/''/.test(v) ? Math.round(n * 60) : Math.round(n); };
const texto = (v0: any) => { const s = segs(v0); return !s ? "" : s % 60 === 0 && s >= 120 ? s / 60 + " minutos" : s + " segundos"; };
const reloj = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); return (h ? pad(h) + ":" : "") + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60); };
const clave = (id: string) => "fpm-entreno-" + id;

function leer(id: string): Estado | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(localStorage.getItem(clave(id)) || "null"); } catch { return null; }
}

function Mini({ e, alt }: { e: any; alt: string }) {
  return e && tienePortada(e) ? <Portada url={e.video} imagen={e.imagen} alt={alt} /> : <span className="ea-fig"><Figura m={e?.muscle || "Core"} /></span>;
}

/** Estrellas y escala 0-10 de la pantalla final. */
function Escala({ v, set }: { v: number; set: (n: number) => void }) {
  return <div className="ea-escala" role="radiogroup" aria-label="Esfuerzo de 0 a 10">{[...Array(11)].map((_, n) => (
    <button key={n} type="button" role="radio" aria-checked={v === n} className={v === n ? "on" : ""} onClick={() => set(n)}>{n}</button>))}</div>;
}
function Estrellas({ v, set }: { v: number; set: (n: number) => void }) {
  return <div className="ea-estrellas" role="radiogroup" aria-label="Valoración del entreno">{[1, 2, 3, 4, 5].map((n) => (
    <button key={n} type="button" role="radio" aria-checked={v === n} aria-label={n + " de 5"} className={n <= v ? "on" : ""} onClick={() => set(n)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg></button>))}</div>;
}

export function EntrenoApp({ k, c, t, volver, herramientas, noHecho }: {
  k: Kit; c: any; t: any; volver: () => void;
  herramientas: { historial: (ex: string) => void; calculadora: () => void };
  noHecho: () => void;
}) {
  const items: any[] = t.items || [];
  const pasos = items.map((it, i) => ({ it, i })).filter((p) => isEx(p.it) || p.it.kind === "rest");
  const nuevo = (): Estado => ({ fase: "previa", paso: 0, inicio: 0, series: {} });
  const [s, setS0] = useState<Estado>(() => leer(t.id) || nuevo());
  const [ahora, setAhora] = useState(() => Date.now());
  const [cuenta, setCuenta] = useState(3);
  const [descanso, setDescanso] = useState<number | null>(null);
  const [verMas, setVerMas] = useState(false);
  const [rpe, setRpe] = useState(7);
  const [val, setVal] = useState(0);
  const [nota, setNota] = useState("");
  const setS = (f: (x: Estado) => Estado) => setS0((x) => { const y = f(x); try { localStorage.setItem(clave(t.id), JSON.stringify(y)); } catch { /* sin espacio */ } return y; });

  useEffect(() => {
    if (s.fase !== "curso" && s.fase !== "cuenta" && descanso == null) return;
    const iv = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(iv);
  }, [s.fase, descanso]);
  useEffect(() => {
    if (s.fase !== "cuenta") return;
    const to = setTimeout(() => {
      if (cuenta > 1) setCuenta(cuenta - 1);
      else setS((x) => ({ ...x, fase: "curso", inicio: x.inicio || Date.now() }));
    }, 900);
    return () => clearTimeout(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.fase, cuenta]);

  const comenzar = () => { setCuenta(3); setS((x) => ({ ...x, fase: x.inicio ? "curso" : "cuenta" })); };
  const salir = () => setS((x) => ({ ...x, fase: "previa" }));
  const ir = (p: number) => { setDescanso(null); setS((x) => ({ ...x, paso: Math.max(0, Math.min(pasos.length - 1, p)) })); };
  const finalizar = () => { setDescanso(null); setS((x) => ({ ...x, fase: "fin", fin: Date.now() })); };
  const serieDe = (i: number, j: number, it: any): Serie => s.series[i]?.[j] || { r: repsDe(it), kg: it.load ? String(it.load) : "" };
  const ponSerie = (i: number, j: number, it: any, o: Partial<Serie>) => setS((x) => {
    const arr = [...Array(nSeries(it))].map((_, jj) => x.series[i]?.[jj] || { r: repsDe(it), kg: it.load ? String(it.load) : "" });
    arr[j] = { ...arr[j], ...o };
    return { ...x, series: { ...x.series, [i]: arr } };
  });
  const marcar = (i: number, j: number, it: any) => {
    const ok = !serieDe(i, j, it).ok;
    ponSerie(i, j, it, { ok });
    const d = segs(it.rest);
    if (ok && d) { setAhora(Date.now()); setDescanso(Date.now() + d * 1000); }
  };

  const guardar = () => {
    const algunaMarcada = Object.values(s.series).some((a) => a.some((x) => x.ok));
    let tot = 0, ok = 0;
    const series: (Serie[] | null)[] = [], loads: string[] = [];
    items.forEach((it, i) => {
      if (!isEx(it)) { series.push(null); loads.push(""); return; }
      const arr = [...Array(nSeries(it))].map((_, j) => {
        const x = serieDe(i, j, it); tot++;
        const hecha = algunaMarcada ? !!x.ok : true;
        if (hecha) ok++;
        return hecha ? { r: x.r, kg: x.kg } : { r: "", kg: "" };
      });
      series.push(arr);
      const mx = Math.max(0, ...arr.map((x) => num(x.kg) || 0));
      loads.push(mx ? String(mx) : "");
    });
    const ms = (s.fin || Date.now()) - (s.inicio || Date.now()), sg = Math.max(0, Math.floor(ms / 1000));
    const dur = pad(Math.floor(sg / 3600)) + ":" + pad(Math.floor((sg % 3600) / 60)) + ":" + pad(sg % 60);
    k.put("tasks", { ...t, done: true, result: ok === tot ? "completed" : "partial", doneAt: nowStamp(), rpe: String(rpe), val: val || "", dur, series, loads, note: nota, fromApp: true, seen: false });
    try { localStorage.removeItem(clave(t.id)); } catch { /* nada */ }
    k.toast(ok === tot ? "¡Entreno completado!" : "Entreno guardado como parcial");
    volver();
  };

  // ===== Vista previa =====
  const previa = (
    <div className="ea-previa">
      <div className="ea-hero">
        <h1>{t.title}</h1>
        {t.text && <p className={verMas ? "" : "corto"}>{t.text}</p>}
        {t.text && t.text.length > 90 && <button type="button" className="ea-vermas" onClick={() => setVerMas(!verMas)}>{verMas ? "Ver menos" : "Ver más"}</button>}
      </div>
      <ul className="ea-lista">
        {items.map((it, i) => {
          if (it.kind === "block") return <li key={i} className="ea-blq">{it.title || "Bloque"}</li>;
          if (it.kind === "rest") return <li key={i} className="ea-desc"><span>Descanso: {texto(it.secs) || it.secs}</span><Icono k="clock" /></li>;
          const e = k.d.exById(it.ex), nombre = k.d.exName(it.ex);
          return (
            <li key={i} className="ea-ej">
              <span className="ea-th"><Mini e={e} alt={nombre} /></span>
              <span className="ea-tx"><span className="ea-nom">{nombre}</span><small>{it.sets || 1} series | {it.reps || "—"}{/^[\d\s-]+$/.test(String(it.reps || "")) ? " reps" : ""}{it.ss ? " · superserie" : ""}</small></span>
              <button type="button" className="g ic" aria-label={"Historial de " + nombre} onClick={() => herramientas.historial(it.ex)}><Icono k="chart" /></button>
            </li>
          );
        })}
      </ul>
      <div className="ea-pie">
        <button type="button" className="p ea-comenzar" onClick={comenzar}><Icono k="play" />{s.inicio ? "Continuar entreno" : "Comenzar entreno"}</button>
        {!s.inicio && <button type="button" className="g" onClick={noHecho}>No lo he podido hacer</button>}
        {s.inicio > 0 && <button type="button" className="g" onClick={() => { try { localStorage.removeItem(clave(t.id)); } catch { /* nada */ } setS0(nuevo()); }}>Empezar de cero</button>}
      </div>
    </div>
  );
  if (s.fase === "previa" || !pasos.length) return previa;

  // ===== Cuenta atrás =====
  if (s.fase === "cuenta") return <>{previa}<div className="ea-full ea-cuenta" aria-live="assertive"><b>¡PREPÁRATE!</b><span>VAMOS A EMPEZAR</span><strong key={cuenta}>{cuenta}</strong></div></>;

  // ===== Final =====
  if (s.fase === "fin") return <>{previa}<div className="ea-full ea-fin">
    <div className="ea-top"><button type="button" className="g ic" aria-label="Volver al entreno" onClick={() => setS((x) => ({ ...x, fase: "curso", fin: undefined }))}><Icono k="left" /></button><span className="ea-tt">Entreno terminado</span><span /></div>
    <div className="ea-cuerpo">
      <div className="ea-check"><Icono k="check" /></div>
      <h2>¡Buen trabajo, {String(c.name || "").split(" ")[0]}!</h2>
      <p className="muted">Duración: <b>{reloj((s.fin || ahora) - s.inicio)}</b></p>
      <b>¿Qué esfuerzo te ha supuesto? <span className="muted">(0-10)</span></b>
      <Escala v={rpe} set={setRpe} />
      <b>¿Qué puntuación le das al entreno?</b>
      <Estrellas v={val} set={setVal} />
      <label>Comentario para tu entrenador<textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="¿Cómo te has sentido?" /></label>
    </div>
    <div className="ea-nav"><button type="button" className="p" style={{ flex: 1 }} onClick={guardar}><Icono k="check" />Guardar entreno</button></div>
  </div></>;

  // ===== En curso: un paso por pantalla =====
  const p = pasos[Math.min(s.paso, pasos.length - 1)];
  const it = p.it, ult = s.paso >= pasos.length - 1;
  const nEj = pasos.slice(0, s.paso + 1).filter((x) => isEx(x.it)).length;
  const e = isEx(it) ? k.d.exById(it.ex) : null, nombre = isEx(it) ? k.d.exName(it.ex) : "Descanso";
  const restan = descanso != null ? Math.ceil((descanso - ahora) / 1000) : 0;
  if (descanso != null && restan <= 0) setTimeout(() => setDescanso(null), 0);
  return <>{previa}<div className="ea-full">
    <div className="ea-top">
      <button type="button" className="g ic" aria-label="Pausar y volver" onClick={salir}><Icono k="left" /></button>
      <span className="ea-tt">{isEx(it) ? nEj + " - " + nombre.toUpperCase() : "DESCANSO"}</span>
      <span className="ea-reloj" aria-label="Tiempo de entreno"><Icono k="clock" />{reloj(ahora - s.inicio)}</span>
    </div>
    <div className="ea-prog" aria-hidden="true">{pasos.map((_, x) => <i key={x} className={x < s.paso ? "ok" : x === s.paso ? "act" : ""} />)}</div>
    <div className="ea-cuerpo">
      {isEx(it) ? <>
        <div className="ea-video"><Miniatura url={e?.video} alt={nombre} alto={210} sinVideo={<span className="ea-fig grande"><Figura m={e?.muscle || "Core"} /></span>} /></div>
        {it.ss && <span className="pill y" style={{ alignSelf: "flex-start" }}>Superserie</span>}
        {e?.cues && <details className="ea-instr"><summary>Instrucciones del ejercicio</summary><p>{e.cues}</p></details>}
        <div className="ea-obj">
          <span><Icono k="flag" />{it.sets || 1} series x {it.reps || "—"}{/^[\d\s-]+$/.test(String(it.reps || "")) ? " repeticiones" : ""}</span>
          {segs(it.rest) > 0 && <span><Icono k="clock" />{texto(it.rest)} de descanso</span>}
          {it.note && <span className="muted">{it.note}</span>}
        </div>
        <div className="ea-herr">
          <button type="button" className="ic" aria-label="Historial" onClick={() => herramientas.historial(it.ex)}><Icono k="chart" /></button>
          <button type="button" className="ic" aria-label="Calculadora de RM" onClick={herramientas.calculadora}><Icono k="calc" /></button>
        </div>
        <div className="ea-series">
          <div className="ea-sh"><span /><span>Repeticiones</span><span>Peso (kg)</span><span /></div>
          {[...Array(nSeries(it))].map((_, j) => {
            const x = serieDe(p.i, j, it);
            return (
              <div key={j} className={"ea-serie" + (x.ok ? " ok" : "")}>
                <b>{j + 1}º</b>
                <input inputMode="numeric" value={x.r} onChange={(ev) => ponSerie(p.i, j, it, { r: ev.target.value })} aria-label={`Repeticiones serie ${j + 1}`} />
                <input inputMode="decimal" value={x.kg} placeholder="0" onChange={(ev) => ponSerie(p.i, j, it, { kg: ev.target.value })} aria-label={`Peso serie ${j + 1}`} />
                <button type="button" className="ea-ok" aria-pressed={!!x.ok} aria-label={`Serie ${j + 1} hecha`} onClick={() => marcar(p.i, j, it)}><Icono k="check" /></button>
              </div>
            );
          })}
        </div>
        {descanso != null && restan > 0 && <div className="ea-descbar" aria-live="polite"><Icono k="clock" />Descansa <b>{reloj(restan * 1000)}</b><button type="button" className="s" onClick={() => setDescanso(null)}>Saltar</button></div>}
      </> : <DescansoPaso key={s.paso} secs={segs(it.secs) || 60} />}
    </div>
    <div className="ea-nav">
      <button type="button" disabled={s.paso === 0} onClick={() => ir(s.paso - 1)}><Icono k="left" />Anterior</button>
      {ult ? <button type="button" className="p" onClick={finalizar}><Icono k="check" />Finalizar</button>
        : <button type="button" className="p" onClick={() => ir(s.paso + 1)}>Siguiente<Icono k="left" style={{ transform: "rotate(180deg)" }} /></button>}
    </div>
  </div></>;
}

function DescansoPaso({ secs }: { secs: number }) {
  const [fin] = useState(() => Date.now() + secs * 1000);
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => { const iv = setInterval(() => setAhora(Date.now()), 250); return () => clearInterval(iv); }, []);
  const left = Math.max(0, Math.ceil((fin - ahora) / 1000));
  return <div className="ea-descanso"><span>Descansa</span><strong>{reloj(left * 1000)}</strong><span className="muted">{left ? "Pulsa «Siguiente» cuando estés lista." : "¡A por el siguiente!"}</span></div>;
}
