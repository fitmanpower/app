"use client";
// Ventana de un entreno de la clienta: resumen, bloques y ejercicios desplegables con sus series.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { num } from "./base";
import { isEx, RST } from "./dominio";
import type { Kit } from "./kit";
import { Figura } from "./vistas/libreria/Ejercicios";
import { Miniatura } from "./Miniatura";
import { Icono } from "./ui";

type Serie = { r?: string; kg?: string };

const nSeries = (it: any) => Math.max(1, Math.min(20, Math.round(num(it.sets) || 1)));
const segundos = (s?: string) => (s || "").trim().replace(/\s*(s|seg|")$/i, " segundos") || "0 segundos";
const fecha = (doneAt?: string) => (doneAt || "").slice(0, 10);

/** Resultados guardados de un ejercicio: series nuevas o, en tareas antiguas, solo la carga. */
export function seriesDe(t: any, i: number, it: any): Serie[] {
  const s = t.series?.[i];
  if (Array.isArray(s) && s.length) return s;
  const kg = t.loads?.[i] ? String(t.loads[i]) : "";
  return kg ? [...Array(nSeries(it))].map(() => ({ r: "", kg })) : [];
}

/** % de series hechas; si no hay series apuntadas, según el resultado general. */
export function cumplimiento(t: any): number {
  if (!t.done) return 0;
  let tot = 0, ok = 0, conDatos = false;
  (t.items || []).forEach((it: any, i: number) => {
    if (!isEx(it)) return;
    const s = t.series?.[i];
    tot += nSeries(it);
    if (Array.isArray(s)) { conDatos = true; ok += s.filter((x: Serie) => (num(x.r) || 0) > 0).length; }
  });
  if (conDatos && tot) return Math.round((ok / tot) * 100);
  return t.result === "partial" ? 50 : t.result === "missed" ? 0 : 100;
}

/** Lee del formulario las series, la carga máxima y el resto de resultados. */
export function leerResultados(t: any, f: Record<string, any>) {
  const series: (Serie[] | null)[] = [], loads: string[] = [];
  (t.items || []).forEach((it: any, i: number) => {
    if (!isEx(it)) { series.push(null); loads.push(""); return; }
    const s = [...Array(nSeries(it))].map((_, j) => ({ r: String(f[`r${i}_${j}`] ?? "").trim(), kg: String(f[`kg${i}_${j}`] ?? "").trim() }));
    series.push(s);
    const max = Math.max(0, ...s.map((x) => num(x.kg) || 0));
    loads.push(max ? String(max) : "");
  });
  return { series, loads };
}

function Estrellas({ v, edit }: { v: number; edit: boolean }) {
  const [n, setN] = useState(v);
  return (
    <span className="eh-estrellas" role={edit ? "radiogroup" : undefined} aria-label="Valoración">
      {edit && <input type="hidden" name="val" value={n || ""} />}
      {[1, 2, 3, 4, 5].map((x) => {
        const svg = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>;
        return edit
          ? <button key={x} type="button" role="radio" aria-checked={n === x} aria-label={x + " de 5"} className={x <= n ? "on" : ""} onClick={() => setN(n === x ? 0 : x)}>{svg}</button>
          : <span key={x} className={x <= n ? "on" : ""}>{svg}</span>;
      })}
    </span>
  );
}

function Historial({ k, t, ex }: { k: Kit; t: any; ex: string }) {
  const filas = k.d.tasksOf(t.clientId).filter((x: any) => x.done && x.type === "workout")
    .sort((a: any, b: any) => (a.date < b.date ? 1 : -1))
    .map((x: any) => {
      const i = (x.items || []).findIndex((it: any) => isEx(it) && it.ex === ex);
      if (i < 0) return null;
      const s = seriesDe(x, i, x.items[i]);
      const kg = Math.max(0, ...s.map((y) => num(y.kg) || 0));
      const reps = s.reduce((a, y) => a + (num(y.r) || 0), 0);
      return { id: x.id, date: x.date, kg, reps, n: s.length };
    }).filter(Boolean).slice(0, 6) as { id: string; date: string; kg: number; reps: number; n: number }[];
  if (!filas.length) return <p className="muted eh-hist">Aún no hay resultados de este ejercicio.</p>;
  return (
    <ul className="eh-hist">
      {filas.map((r) => <li key={r.id} className={r.id === t.id ? "act" : ""}><span>{r.date.split("-").reverse().join("/")}</span><span>{r.kg ? r.kg + " kg" : "—"}</span><span className="muted">{r.reps ? r.reps + " reps" : r.n + (r.n === 1 ? " serie" : " series")}</span></li>)}
    </ul>
  );
}

function Ejercicio({ k, t, it, i, n, edit, abierto, tocar }: { k: Kit; t: any; it: any; i: number; n: number; edit: boolean; abierto: boolean; tocar: () => void }) {
  const [hist, setHist] = useState(false);
  const e = k.d.exById(it.ex), nombre = k.d.exName(it.ex);
  const guardadas = seriesDe(t, i, it);
  const hecho = t.done && (t.series?.[i] ? guardadas.some((s) => (num(s.r) || 0) > 0) : t.result !== "missed");
  return (
    <li className={"eh-ej" + (abierto ? " abierto" : "")}>
      <div className="eh-fila">
        <button type="button" className="eh-tit" onClick={tocar} aria-expanded={abierto}>
          <span className="eh-num">{it.ss ? "SS" : n}</span>
          <span className="eh-nom">{nombre}</span>
        </button>
        {t.done && !edit && <span className={"eh-badge" + (hecho ? " ok" : "")}>{hecho ? "Completado" : "Sin hacer"}</span>}
        <button type="button" className={"g ic eh-hbtn" + (hist ? " on" : "")} aria-label={"Historial de " + nombre} onClick={() => setHist(!hist)}><Icono k="chart" /></button>
        <button type="button" className="g ic eh-chev" aria-label={abierto ? "Plegar" : "Desplegar"} onClick={tocar}><Icono k="left" /></button>
      </div>
      {hist && <Historial k={k} t={t} ex={it.ex} />}
      {abierto && (
        <div className="eh-det">
          <div className="eh-vid">
            <Miniatura url={e?.video} alt={nombre} alto={118} sinVideo={<span className="eh-fig"><Figura m={e?.muscle || "Core"} /></span>} />
          </div>
          <div className="eh-info">
            <p><b>{it.sets || 1} {nSeries(it) === 1 ? "serie" : "series"}</b> x {it.reps || "—"}{/^[\d\s-]+$/.test(String(it.reps || "")) ? " repeticiones" : ""}</p>
            {(it.rest || it.load) && <p className="muted">{[it.rest && segundos(it.rest) + " de descanso", it.load && "objetivo " + it.load + " kg"].filter(Boolean).join(" · ")}</p>}
            {it.note && <p className="muted">{it.note}</p>}
            <ol className="eh-series">
              {[...Array(nSeries(it))].map((_, j) => {
                const s = guardadas[j] || {};
                return (
                  <li key={j}>
                    <span className="eh-ord">{j + 1}º</span>
                    {edit
                      ? <>
                        <input name={`r${i}_${j}`} inputMode="numeric" defaultValue={s.r ?? ""} placeholder={(String(it.reps || "").match(/\d+/) || ["0"])[0]} aria-label={`Repeticiones serie ${j + 1} de ${nombre}`} /> reps
                        <span className="eh-x">X</span>
                        <input name={`kg${i}_${j}`} inputMode="decimal" defaultValue={s.kg ?? (t.done ? "" : it.load || "")} placeholder="0" aria-label={`Kilos serie ${j + 1} de ${nombre}`} /> kg
                      </>
                      : <><b>{s.r || 0}</b> reps <span className="eh-x">X</span> <b>{s.kg || 0}</b> kg</>}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}
    </li>
  );
}

/** Cuerpo de la ventana. edit0: se abre ya para apuntar resultados (tarea pendiente). */
export function EntrenoVista({ k, t, edit0 }: { k: Kit; t: any; edit0: boolean }) {
  const [edit, setEdit] = useState(edit0);
  const items: any[] = t.items || [];
  const [abiertos, setAbiertos] = useState<Set<number>>(() => new Set(edit0 ? items.map((_, i) => i) : []));
  const tocar = (i: number) => setAbiertos((a) => { const b = new Set(a); if (b.has(i)) b.delete(i); else b.add(i); return b; });
  const editar = () => { setEdit(true); setAbiertos(new Set(items.map((_, i) => i))); };
  const pct = cumplimiento(t);
  let n = 0;
  return (
    <div className="eh">
      <input type="hidden" name="modo" value={edit ? "editar" : "ver"} />
      <div className="eh-cab">
        <label><span>Fecha programada</span><input type="date" value={t.date} disabled readOnly /></label>
        <label><span>Fecha ejecución</span><input type="date" name="fexec" defaultValue={fecha(t.doneAt) || (edit0 ? new Date().toISOString().slice(0, 10) : "")} disabled={!edit} /></label>
        <span className="sp" />
        {!edit && <button type="button" className="p" onClick={editar}><Icono k="edit" />Editar resultados</button>}
      </div>

      <div className="eh-res">
        <div><span>Cumplimiento</span>{edit ? <select name="result" defaultValue={t.result || "completed"} aria-label="Resultado">{RST.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select> : <b>{pct} %</b>}</div>
        <div><span>Duración</span>{edit ? <input name="dur" defaultValue={t.dur || ""} placeholder="00:45:00" aria-label="Duración" /> : <b>{t.dur || "—"}</b>}</div>
        <div><span>Esfuerzo</span>{edit
          ? <select name="rpe" defaultValue={String(t.rpe || 7)} aria-label="Esfuerzo (RPE)">{[...Array(10)].map((_, x) => <option key={x} value={x + 1}>{x + 1}/10</option>)}</select>
          : <b>{t.rpe || 0}/10</b>}</div>
        <div><span>Valoración</span><Estrellas v={num(t.val) || 0} edit={edit} /></div>
      </div>

      {(edit || t.note) && (edit
        ? <label className="eh-nota"><span>Comentario</span><textarea name="note" defaultValue={t.note || ""} rows={2} placeholder="Cómo se ha sentido, molestias…" /></label>
        : <p className="eh-nota-v">{t.note}</p>)}

      {items.length ? (
        <ul className="eh-lista">
          {items.map((it, i) => it.kind === "block"
            ? <li key={i} className="eh-blq">{it.title || "Bloque"}</li>
            : it.kind === "rest"
              ? <li key={i} className="eh-desc"><Icono k="clock" />Descansa durante {segundos(it.secs)}</li>
              : <Ejercicio key={i} k={k} t={t} it={it} i={i} n={it.ss ? n : ++n} edit={edit} abierto={abiertos.has(i)} tocar={() => tocar(i)} />)}
        </ul>
      ) : <p className="muted">Este entreno no tiene ejercicios.</p>}

      {edit && t.done && <div className="row" style={{ justifyContent: "flex-end" }}><button type="submit" className="p">Guardar resultados</button></div>}
    </div>
  );
}
