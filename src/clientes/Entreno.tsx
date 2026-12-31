"use client";
// Ventana de un entreno de la clienta: resumen, bloques y ejercicios desplegables con sus series.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { num, today } from "./base";
import { isEx, RST } from "./dominio";
import { R, type Kit } from "./kit";
import { editarEntreno } from "./vistas/libreria/EditorWorkout";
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

/** ¿Hay repeticiones apuntadas en algún ejercicio? Si no, manda el resultado general (completado, parcial…). */
const conReps = (t: any) => (t.series || []).some((s: Serie[] | null) => Array.isArray(s) && s.some((x) => (num(x.r) || 0) > 0));

/** % de series hechas; si no hay series apuntadas, según el resultado general. */
export function cumplimiento(t: any): number {
  if (!t.done) return 0;
  let tot = 0, ok = 0;
  (t.items || []).forEach((it: any, i: number) => {
    if (!isEx(it)) return;
    const s = t.series?.[i];
    tot += nSeries(it);
    if (Array.isArray(s)) { ok += s.filter((x: Serie) => (num(x.r) || 0) > 0).length; }
  });
  if (tot && conReps(t)) return Math.round((ok / tot) * 100);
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

function Ejercicio({ k, t, it, i, n, edit, oculto, abierto, tocar }: { k: Kit; t: any; it: any; i: number; n: number; edit: boolean; oculto: boolean; abierto: boolean; tocar: () => void }) {
  const [hist, setHist] = useState(false);
  const e = k.d.exById(it.ex), nombre = k.d.exName(it.ex);
  const guardadas = seriesDe(t, i, it);
  const hecho = t.done && (conReps(t) && t.series?.[i] ? guardadas.some((s) => (num(s.r) || 0) > 0) : t.result !== "missed");
  return (
    <li className={"eh-ej" + (abierto ? " abierto" : "")} hidden={oculto}>
      <div className="eh-fila">
        <button type="button" className="eh-tit" onClick={tocar} aria-expanded={abierto}>
          <span className="eh-num">{it.ss ? "SS" : n}</span>
          <span className="eh-nom">{nombre}</span>
        </button>
        <button type="button" className="g ic eh-chev" aria-label={abierto ? "Plegar" : "Desplegar"} onClick={tocar}><Icono k="left" /></button>
        {t.done && !edit && <span className={"eh-badge" + (hecho ? " ok" : "")}>{hecho ? "Completado" : "Sin hacer"}</span>}
        <button type="button" className={"g ic eh-hbtn" + (hist ? " on" : "")} aria-label={"Historial de " + nombre} onClick={() => setHist(!hist)}><Icono k="chart" /></button>
      </div>
      {hist && <Historial k={k} t={t} ex={it.ex} />}
      {/* Al apuntar resultados, los plegados siguen en el formulario: si no, guardar borraría sus series. */}
      {(abierto || edit) && (
        <div className="eh-det" hidden={!abierto}>
          <div className="eh-vid">
            {abierto && <Miniatura url={e?.video} alt={nombre} alto={118} sinVideo={<span className="eh-fig"><Figura m={e?.muscle || "Core"} /></span>} />}
          </div>
          <div className="eh-info">
            <p><b>{it.sets || 1} {nSeries(it) === 1 ? "serie" : "series"}</b> x {it.reps || "—"}{/^[\d\s-]+$/.test(String(it.reps || "")) ? " repeticiones" : ""}</p>
            {(it.rest || it.load) && <p className="muted">{[it.rest && segundos(it.rest) + " de descanso", it.load && "objetivo " + it.load + " kg"].filter(Boolean).join(" · ")}</p>}
            {it.note && <p className="muted">{it.note}</p>}
            {(edit || t.done) && <ol className="eh-series">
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
            </ol>}
          </div>
        </div>
      )}
    </li>
  );
}

/** Lista de bloques (plegables), descansos y ejercicios. */
function ListaEjercicios({ k, t, edit }: { k: Kit; t: any; edit: boolean }) {
  const items: any[] = t.items || [];
  const [abiertos, setAbiertos] = useState<Set<number>>(() => new Set());
  const [plegados, setPlegados] = useState<Set<number>>(() => new Set());
  const alternar = (f: typeof setAbiertos, i: number) => f((a) => { const b = new Set(a); if (b.has(i)) b.delete(i); else b.add(i); return b; });
  // Cada fila pertenece al último bloque que tiene encima.
  const bloqueDe = (i: number) => items.slice(0, i).map((x) => x.kind).lastIndexOf("block");
  let n = 0;
  return (
    <ul className="eh-lista">
      {items.map((it, i) => {
        if (it.kind === "block") {
          const cerrado = plegados.has(i);
          return <li key={i} className="eh-blq"><button type="button" aria-expanded={!cerrado} onClick={() => alternar(setPlegados, i)}>{it.title || "Bloque"}<Icono k="left" /></button></li>;
        }
        const oculto = plegados.has(bloqueDe(i));
        if (it.kind === "rest") return <li key={i} className="eh-desc" hidden={oculto}><Icono k="clock" />Descansa durante {segundos(it.secs)}</li>;
        return <Ejercicio key={i} k={k} t={t} it={it} i={i} n={it.ss ? n : ++n} edit={edit} oculto={oculto} abierto={abiertos.has(i)} tocar={() => alternar(setAbiertos, i)} />;
      })}
    </ul>
  );
}

function Resumen({ t, edit }: { t: any; edit: boolean }) {
  return (
    <div className="eh-res">
      <div><span>Cumplimiento</span>{edit ? <select name="result" defaultValue={t.result || "completed"} aria-label="Resultado">{RST.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select> : <b>{cumplimiento(t)} %</b>}</div>
      <div><span>Duración</span>{edit ? <input name="dur" defaultValue={t.dur || ""} placeholder="00:45:00" aria-label="Duración" /> : <b>{t.dur || "—"}</b>}</div>
      <div><span>Esfuerzo</span>{edit
        ? <select name="rpe" defaultValue={String(t.rpe || 7)} aria-label="Esfuerzo (RPE)">{[...Array(10)].map((_, x) => <option key={x} value={x + 1}>{x + 1}/10</option>)}</select>
        : <b>{t.rpe || 0}/10</b>}</div>
      <div><span>Valoración</span><Estrellas v={num(t.val) || 0} edit={edit} /></div>
    </div>
  );
}

/** Entreno ya cerrado, tal como lo ve la clienta en su app (solo lectura). */
export function EntrenoVista({ k, t }: { k: Kit; t: any }) {
  return (
    <div className="eh">
      <div className="eh-cab">
        <label><span>Fecha programada</span><input type="date" value={t.date} disabled readOnly /></label>
        <label><span>Fecha ejecución</span><input type="date" value={fecha(t.doneAt)} disabled readOnly /></label>
      </div>
      <Resumen t={t} edit={false} />
      {t.note && <p className="eh-nota-v">{t.note}</p>}
      <ListaEjercicios k={k} t={t} edit={false} />
    </div>
  );
}

type AccionesEntreno = { editarTarea: () => void; pendiente: () => void; borrar: () => void };

/** Ventana del equipo al pulsar un entreno en el calendario: primero se ve; «Completar» abre los campos de resultados. */
export function VentanaEntreno({ k, t0, acciones }: { k: Kit; t0: any; acciones: AccionesEntreno }) {
  const [t, setT] = useState(t0);
  const [edit, setEdit] = useState(false);
  const [menu, setMenu] = useState(false);
  const [instr, setInstr] = useState(false);
  const [guardada, setGuardada] = useState(false);
  const refMenu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const fuera = (e: PointerEvent) => { if (!refMenu.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("pointerdown", fuera);
    return () => document.removeEventListener("pointerdown", fuera);
  }, [menu]);
  const simple = t.wtype === "simple", no = !t.done && t.result === "missed";
  const ir = (h: string) => { k.cerrarForm(); k.go(h); };
  const editar = () => { k.cerrarForm(); editarEntreno(k, k.S.tasks[t.id] || t); };
  const cambiarFecha = (f: string) => {
    // Al teclear el año, el campo pasa por fechas a medias (0002, 0020…): solo se guarda cuando está completa.
    if (f < "2000" || f === t.date) return;
    const n = { ...(k.S.tasks[t.id] || t), date: f };
    k.put("tasks", n); setT(n); setGuardada(true);
  };
  const opcion = (icono: string, texto: string, fn: () => void) => <button type="button" role="menuitem" onClick={() => { setMenu(false); fn(); }}><Icono k={icono} />{texto}</button>;
  return (
    <div className="eh ev">
      <input type="hidden" name="modo" value={edit ? "editar" : "ver"} />
      <div className="ev-tit">
        <span className={"ev-circ" + (t.done ? " ok" : no ? " no" : "")} role="img" aria-label={t.done ? "Hecho" : no ? "No realizado" : "Pendiente"}>{(t.done || no) && <Icono k={t.done ? "check" : "x"} />}</span>
        <h2 tabIndex={-1} data-foco>{t.title}</h2>
        <button type="button" className="ev-x" aria-label="Cerrar" onClick={k.cerrarForm}><Icono k="x" /></button>
      </div>
      {t.programName && <span className="ev-prog">{t.programName}</span>}

      <div className="ev-card">
        <span className="ev-rayo"><Icono k="bolt" /></span>
        <div className="ev-fechas">
          <label><span>Fecha programada:</span><input type="date" defaultValue={t.date} disabled={!k.editor} onChange={(e) => cambiarFecha(e.target.value)} /></label>
          {(edit || t.done) && <label><span>Fecha de ejecución:</span><input type="date" name="fexec" defaultValue={fecha(t.doneAt) || today()} disabled={!edit} /></label>}
          {guardada && <span className="ev-ok" role="status">Fecha guardada</span>}
        </div>
        <div className="ev-acc">
          {k.editor && <div className="ev-menu" ref={refMenu}>
            <button type="button" className="ic" aria-label="Más opciones" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icono k="more" style={{ transform: "rotate(90deg)" }} /></button>
            {menu && <div className="ev-ops" role="menu">
              {opcion("edit", "Cambiar título o tipo", acciones.editarTarea)}
              {t.done && opcion("dumb", "Editar ejercicios", editar)}
              {(t.done || no) && opcion("repeat", "Marcar como pendiente", acciones.pendiente)}
              {opcion("trash", "Eliminar", acciones.borrar)}
            </div>}
          </div>}
          <button type="button" className="ic" aria-label="Ver como cliente" title="Ver como cliente" onClick={() => ir(`${R.app(t.clientId)}/tarea/${t.id}`)}><Icono k="eye" /></button>
          {k.editor && !edit && (t.done
            ? <button type="button" className="p" onClick={() => setEdit(true)}><Icono k="edit" />Editar resultados</button>
            : <>
              <button type="button" onClick={editar}><Icono k="edit" />Editar</button>
              <button type="button" className="p" onClick={() => setEdit(true)}><Icono k="check" />Completar</button>
            </>)}
        </div>
        {t.text && !simple && <div className="ev-instr">
          <button type="button" aria-expanded={instr} onClick={() => setInstr(!instr)}><Icono k="form" /><u>{instr ? "Ocultar instrucciones" : "Ver instrucciones"}</u></button>
          {instr && <p>{t.text}</p>}
        </div>}
      </div>

      {(edit || t.done) && <Resumen key={edit ? "e" : "v"} t={t} edit={edit} />}
      {edit ? <label className="eh-nota"><span>Comentario</span><textarea name="note" defaultValue={t.note || ""} rows={2} placeholder="Cómo se ha sentido, molestias…" /></label>
        : t.note && <p className="eh-nota-v">{t.note}</p>}

      {simple ? <p className="ev-texto">{t.text || "Sin descripción."}</p>
        : (t.items || []).length ? <ListaEjercicios k={k} t={t} edit={edit} />
          : <p className="muted">Este entreno no tiene ejercicios.</p>}

      {edit && <div className="ev-pie"><button type="button" onClick={() => setEdit(false)}>Cancelar</button><button type="submit" className="p">Guardar resultado</button></div>}
    </div>
  );
}
