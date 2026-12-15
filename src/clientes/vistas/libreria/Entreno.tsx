"use client";
// Librería de entrenamiento: ejercicios, workouts (lista y editor), cardio y hábitos, programas (lista y editor) y plantillas.
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useState } from "react";
import { FIGP, fd, MUS, TT, today } from "../../base";
import { uid } from "../../datos";
import { exCount, isEx } from "../../dominio";
import { progTasks, progWeeks, ptLabel } from "../../acciones";
import { R, useKit, type Kit } from "../../kit";
import { Pagina } from "../../Marco";
import { Check, Fld, Icono, Sel, Ta, Tabla } from "../../ui";
import { Miniatura } from "../../Miniatura";

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const Figura = ({ m }: { m: string }) => (
  <div className="fig"><svg viewBox="0 0 100 70" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: FIGP[m] || FIGP.Core }} /></div>
);

// ===== Ejercicios =====
function exForm(k: Kit, e0?: any) {
  const isNew = !e0;
  // Ejercicio de la librería base: se guarda una copia propia con «of» = id base (mismo ejercicio en los workouts).
  const deBase = !!e0?.base;
  const e = deBase ? { ...(e0.own ? k.S.exercises[e0.own] : {}), id: e0.own || uid(), of: e0.id, name: e0.name, muscle: e0.muscle, equip: e0.equip, cues: e0.cues, video: e0.video }
    : e0 || { id: uid(), muscle: "Pecho", equip: "Mancuernas" };
  k.form({
    titulo: isNew ? "Crear un ejercicio" : "Editar ejercicio",
    cuerpo: <>
      <Fld n="name" l="Nombre del ejercicio" v={e.name} req x={{ placeholder: "Ej.: Remo con barra" }} />
      <div className="f2"><Sel n="muscle" l="Grupo muscular" v={e.muscle} opts={MUS} /><Fld n="equip" l="Material" v={e.equip} /></div>
      <Fld n="video" l={<>Vídeo <small>enlace de YouTube o Vimeo, opcional</small></>} v={e.video} t="url" x={{ placeholder: "https://" }} />
      <Ta n="cues" l="Instrucciones" v={e.cues} />
    </>,
    guardar: (f) => { k.put("exercises", { ...e, ...f }); k.toast("Ejercicio guardado"); },
    borrar: isNew || (deBase && !e0.own) ? null : () => k.del("exercises", e.id, deBase ? "Cambios del ejercicio" : "Ejercicio"),
  });
}

export function Ejercicios() {
  const k = useKit();
  const [m, setM] = useState("");
  const [q, setQ] = useState("");
  const todos = k.d.allEx();
  const f = todos.filter((e) => (!m || e.muscle === m) && (!q || (e.name + " " + (e.equip || "")).toLowerCase().includes(q.toLowerCase())));
  return (
    <Pagina sec="libreria" sub="ejercicios">
      <div className="head"><h1>Ejercicios <sup>{todos.length}</sup></h1><button className="p" onClick={() => exForm(k)}><Icono k="plus" />Crear un ejercicio</button></div>
      <div className="tbar"><div className="search"><Icono k="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por nombre o material…" aria-label="Buscar ejercicio" /></div></div>
      <div className="tabs">{["", ...MUS].map((x) => <button key={x} className={m === x ? "on" : ""} onClick={() => setM(x)}>{x || "Todos"}</button>)}</div>
      <div className="lib">{f.map((e) => (
        <div key={e.id} className="card">
          <Miniatura url={e.video} alt={e.name} sinVideo={<Figura m={e.muscle} />} />
          <h3>{e.name}</h3>
          <div className="row"><span className="pill">{e.muscle}</span><span className="pill">{e.equip}</span>{!e.base && <span className="pill y">Propio</span>}</div>
          <p className="muted" style={{ margin: 0 }}>{e.cues}</p>
          <div className="row" style={{ marginTop: "auto" }}>
            <button className="s" onClick={() => exForm(k, e.base ? e : k.S.exercises[e.id])}>{e.base && !e.video ? "Añadir vídeo" : "Editar"}</button>
            {!e.base && <button className="s g" onClick={() => k.del("exercises", e.id, "Ejercicio")}>Eliminar</button>}
          </div>
        </div>
      ))}</div>
      {!f.length && <p className="muted">Sin resultados.</p>}
    </Pagina>
  );
}

// ===== Workouts =====
export function nuevoWorkout(k: Kit) {
  const w = { id: uid(), name: "Nuevo workout", desc: "", wtype: "standard", created: today(), items: [{ kind: "block", title: "Calentamiento" }, { ex: "b30", sets: "2", reps: "40 s", rest: "30 s", load: "" }, { kind: "block", title: "Bloque 1" }, { ex: "b10", sets: "4", reps: "8-10", rest: "90 s", load: "" }, { kind: "rest", secs: "60 s" }] };
  k.put("workouts", w, true);
  k.go(R.libreria("workouts/" + w.id));
}

export function Workouts() {
  const k = useKit();
  const ws = k.d.arr("workouts");
  return (
    <Pagina sec="libreria" sub="workouts">
      <div className="head"><h1>Workouts <sup>{ws.length}</sup></h1></div>
      <Tabla rows={ws} find={(w) => w.name + " " + (w.desc || "")} ph="Buscar por nombre o descripción…" href={(w) => R.libreria("workouts/" + w.id)}
        actions={<button className="p" onClick={() => nuevoWorkout(k)}><Icono k="plus" />Añadir workout</button>}
        empty="Crea tu primer workout para asignarlo en la planificación."
        cols={[
          { l: "Nombre", v: (w) => <b>{w.name}</b>, s: (w) => (w.name || "").toLowerCase() },
          { l: "Descripción", v: (w) => w.desc || "" },
          { l: "Tipo", v: (w) => <span className="pill">{w.wtype === "simple" ? "Sencillo" : "Normal"}</span> },
          { l: "Ejercicios", v: (w) => exCount(w.items), s: (w) => exCount(w.items) },
          { l: "Grupos", v: (w) => [...new Set((w.items || []).filter(isEx).map((i: any) => k.d.exById(i.ex)?.muscle).filter(Boolean))].join(", ") },
          { l: "Creación", v: (w) => fd(w.created), s: (w) => w.created || "" },
        ]} />
    </Pagina>
  );
}

const RESTS = ["15 s", "30 s", "45 s", "60 s", "90 s", "2 min", "3 min"];

function OpcionesEj({ k }: { k: Kit }) {
  const ex = k.d.allEx();
  return <>{MUS.map((m) => <optgroup key={m} label={m}>{ex.filter((e) => e.muscle === m).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>)}</>;
}

// Editor de una lista de ejercicios, bloques y descansos (workouts y tareas de programa).
export function EditorItems({ k, items, cambiar }: { k: Kit; items: any[]; cambiar: (fn: (a: any[]) => void) => void }) {
  let n = 0;
  const mv = (i: number) => <button type="button" className="g ic s" aria-label="Subir" disabled={!i} onClick={() => cambiar((a) => { [a[i - 1], a[i]] = [a[i], a[i - 1]]; })}><Icono k="left" style={{ transform: "rotate(90deg)" }} /></button>;
  const quitar = (i: number, l: string) => <button type="button" className="g ic s" aria-label={l} onClick={() => cambiar((a) => { a.splice(i, 1); })}><Icono k="trash" /></button>;
  const campo = (i: number, c: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { const v = e.target.value; cambiar((a) => { a[i][c] = v; }); };
  return (
    <>
      {items.map((it, i) => {
        if (it.kind === "block") return <div key={i} className="blk"><input value={it.title || ""} onChange={campo(i, "title")} placeholder="Nombre del bloque (calentamiento, bloque 1…)" aria-label="Nombre del bloque" />{mv(i)}{quitar(i, "Quitar bloque")}</div>;
        if (it.kind === "rest") return <div key={i} className="rst"><Icono k="clock" /><span>Descansa durante</span><select value={it.secs} onChange={campo(i, "secs")} aria-label="Tiempo de descanso">{RESTS.map((r) => <option key={r}>{r}</option>)}</select>{mv(i)}{quitar(i, "Quitar descanso")}</div>;
        n++;
        return (
          <div key={i} className="exrow">
            <span className="num">{n}</span>
            <button type="button" className={"ssb " + (it.ss ? "on" : "")} onClick={() => cambiar((a) => { a[i].ss = !a[i].ss; })} title="Superserie con el anterior" aria-label="Superserie con el anterior" aria-pressed={!!it.ss}>SS</button>
            <label className="exn">Ejercicio<select value={it.ex} onChange={campo(i, "ex")}><OpcionesEj k={k} /></select></label>
            <label>Series<input value={it.sets ?? ""} onChange={campo(i, "sets")} /></label>
            <label>Reps<input value={it.reps ?? ""} onChange={campo(i, "reps")} /></label>
            <label>Descanso<input value={it.rest ?? ""} onChange={campo(i, "rest")} /></label>
            <label>Carga<input value={it.load ?? ""} onChange={campo(i, "load")} /></label>
            {quitar(i, "Quitar ejercicio")}
          </div>
        );
      })}
      <div className="row" style={{ marginTop: 6 }}>
        <button type="button" className="s" onClick={() => cambiar((a) => { a.push({ ex: "b0", sets: "3", reps: "10-12", rest: "60 s", load: "" }); })}><Icono k="plus" />Ejercicio</button>
        <button type="button" className="s" onClick={() => cambiar((a) => { a.push({ kind: "block", title: "Bloque " + (a.filter((x) => x.kind === "block").length + 1) }); })}><Icono k="layers" />Bloque</button>
        <button type="button" className="s" onClick={() => cambiar((a) => { a.push({ kind: "rest", secs: "60 s" }); })}><Icono k="clock" />Descanso</button>
      </div>
    </>
  );
}

export function VistaWorkout({ k, w }: { k: Kit; w: any }) {
  let n = 0;
  return (
    <div className="pvw">
      <h3 style={{ margin: "0 0 4px" }}>{w.name}</h3>
      {w.desc && <p className="muted" style={{ margin: "0 0 10px" }}>{w.desc}</p>}
      {w.wtype === "simple" ? <div className="card f" style={{ whiteSpace: "pre-wrap" }}>{w.text || "Sin instrucciones."}</div>
        : (w.items || []).length ? (w.items || []).map((it: any, i: number) => it.kind === "block" ? <div key={i} className="pblk">{it.title || "Bloque"}</div>
          : it.kind === "rest" ? <div key={i} className="prst"><span>Descansa durante {it.secs}</span><Icono k="clock" /></div>
            : <details key={i} className="pex"><summary><span className="num">{++n}</span><b>{k.d.exName(it.ex)}</b>{it.ss && <span className="pill y">Superserie</span>}<span className="sp" /><span className="muted">{it.sets} series × {it.reps}</span></summary>
              <div className="muted" style={{ padding: "6px 0 4px 40px" }}>Descanso {it.rest || "—"}{it.load ? " · Carga " + it.load + " kg" : ""}{k.d.exById(it.ex)?.cues && <><br />{k.d.exById(it.ex).cues}</>}</div></details>)
          : <p className="muted">Sin ejercicios.</p>}
    </div>
  );
}

export function EditorWorkout({ id }: { id: string }) {
  const k = useKit();
  const src = k.S.workouts[id];
  const [w, setW] = useState<any>(() => (src ? { wtype: "standard", ...clon(src) } : null));
  if (!src || !w) return <Pagina sec="libreria" sub="workouts"><h1>Workout no encontrado</h1><Link href={R.libreria("workouts")}>Volver a workouts</Link></Pagina>;
  const cambiar = (fn: (x: any) => void) => setW((d: any) => { const n = clon(d); fn(n); return n; });
  const salir = () => k.go(R.libreria("workouts"));
  return (
    <Pagina sec="libreria" sub="workouts" mas={w.name || "Workout"}>
      <div className="head">
        <div className="row"><button className="ic" onClick={salir} aria-label="Volver"><Icono k="left" /></button><h1>Editar workout</h1></div>
        <div className="row">
          <button className="g" onClick={() => { k.del("workouts", id, "Workout"); salir(); }}>Eliminar</button>
          <button onClick={() => { const c = { ...clon(w), id: uid(), name: w.name + " (copia)", created: today() }; k.put("workouts", c, true); k.toast("Workout duplicado"); k.go(R.libreria("workouts/" + c.id)); }}><Icono k="copy" />Duplicar</button>
          <button onClick={() => k.form({ titulo: "Así lo verá tu cliente", cuerpo: <VistaWorkout k={k} w={w} />, ok: "Cerrar" })}><Icono k="eye" />Así lo verá tu cliente</button>
          <button onClick={salir}>Descartar</button>
          <button className="p" onClick={() => { k.put("workouts", w, true); k.toast("Workout guardado"); salir(); }}>Guardar workout</button>
        </div>
      </div>
      <div className="card f" style={{ marginBottom: 16 }}>
        <div className="seg" role="radiogroup" aria-label="Tipo de workout">
          {[["standard", "Normal", "Ejercicios por bloques con series, descansos y superseries"], ["simple", "Sencillo", "Solo un texto con las instrucciones"]].map(([kk, l, d]) =>
            <button key={kk} className={w.wtype === kk ? "on" : ""} title={d} role="radio" aria-checked={w.wtype === kk} onClick={() => cambiar((x) => { x.wtype = kk; })}>{l}</button>)}
        </div>
        <div className="f2">
          <label>Nombre<input value={w.name || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.name = v; }); }} /></label>
          <label>Descripción <small>(opcional)</small><input value={w.desc || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.desc = v; }); }} /></label>
        </div>
      </div>
      {w.wtype === "simple"
        ? <div className="card f"><label>Instrucciones del entreno<textarea value={w.text || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.text = v; }); }} style={{ minHeight: 220 }} placeholder="Ej.: 20 minutos de rodaje suave, 6 rectas de 80 m, 10 minutos de estiramientos" /></label></div>
        : <><div className="exday"><EditorItems k={k} items={w.items || []} cambiar={(fn) => cambiar((x) => { x.items = x.items || []; fn(x.items); })} /></div>
          <p className="note">Organiza el entreno en bloques (calentamiento, bloque 1, vuelta a la calma), añade descansos entre ejercicios y marca SS para unir un ejercicio en superserie con el anterior.</p></>}
    </Pagina>
  );
}

// ===== Cardio y hábitos =====
function habForm(k: Kit) {
  k.form({
    titulo: "Nuevo hábito o cardio",
    cuerpo: <><Fld n="name" l="Nombre" req x={{ placeholder: "Ej.: Dar 12.000 pasos" }} /><Sel n="cat" l="Categoría" v="Cardio" opts={["Pasos", "Cardio", "Nutrición", "Descanso", "Bienestar"]} /></>,
    guardar: (f) => { k.put("exercises", { id: uid(), kind: "habito", name: f.name, cat: f.cat }); k.toast("Hábito creado"); },
  });
}

export function Habitos() {
  const k = useKit();
  const hs = k.d.allHab();
  const tareas = k.d.arr("tasks");
  const asignados = (h: any) => tareas.filter((t) => t.habId === h.id).length;
  return (
    <Pagina sec="libreria" sub="habitos">
      <div className="head"><h1>Cardio y hábitos <sup>{hs.length}</sup></h1><button className="p" onClick={() => habForm(k)}><Icono k="plus" />Crear hábito</button></div>
      <Tabla rows={hs} find={(h) => h.name + " " + (h.cat || "")} ph="Busca cardio o hábitos por nombre" per={15}
        cols={[
          { l: "Nombre", v: (h) => <b>{h.name}</b>, s: (h) => h.name },
          { l: "Categoría", v: (h) => <span className="pill">{h.cat || "—"}</span>, s: (h) => h.cat || "" },
          { l: "Creador", v: (h) => (h.base ? "Fitmanpower" : "Yo") },
          { l: "Asignados", v: asignados, s: asignados },
          { l: "", v: (h) => (h.base ? "" : <button className="s g" onClick={() => k.del("exercises", h.id, "Hábito")}>Eliminar</button>) },
        ]} />
    </Pagina>
  );
}

// ===== Programas =====
export function nuevoPrograma(k: Kit) {
  const p = { id: uid(), name: "Nuevo programa", desc: "", plan: [{ days: [[], [], [], [], [], [], []] }] };
  k.put("programs", p, true);
  k.go(R.libreria("programas/" + p.id));
}

function verPrograma(k: Kit, p: any) {
  k.form({ titulo: "Ver el programa completo · " + p.name, cuerpo: <VisorPrograma k={k} p={p} />, ok: "Cerrar", ancho: true });
}
function VisorPrograma({ k, p }: { k: Kit; p: any }) {
  const W = progWeeks(p);
  const [ws, setWs] = useState(0);
  return (
    <div>
      <label style={{ maxWidth: 220 }}>Semana<select value={ws} onChange={(e) => setWs(+e.target.value)}>{W.map((_, i) => <option key={i} value={i}>Semana {i + 1}</option>)}</select></label>
      <ol className="tl" style={{ marginTop: 14 }}>{W[ws].days.map((d: any[], di: number) => (
        <li key={di}><span className="dn">{ws * 7 + di + 1}</span><div>{d.length ? d.map((t) => (
          <div key={t.id} className="row" style={{ marginBottom: 4 }}>
            <span className={"chip " + t.type} style={{ maxWidth: "100%" }}><Icono k={TT[t.type]?.[1]} />{ptLabel(k, t)}</span>
            <span className="muted" style={{ fontSize: 13 }}>{TT[t.type]?.[0]}{t.type === "workout" ? (t.wtype === "simple" ? " · Sencillo" : " · " + exCount(t.items) + " ejercicios") : ""}</span>
          </div>)) : <span className="muted">No hay tareas para este día</span>}</div></li>
      ))}</ol>
    </div>
  );
}

export function Programas() {
  const k = useKit();
  const ps = k.d.arr("programs");
  const tareas = k.d.arr("tasks");
  const clientes = (p: any) => new Set(tareas.filter((t) => t.programId === p.id).map((t) => t.clientId)).size;
  return (
    <Pagina sec="libreria" sub="programas">
      <div className="head"><h1>Programas <sup>{ps.length}</sup></h1></div>
      <Tabla rows={ps} find={(p) => p.name + " " + (p.desc || "")} ph="Buscar por nombre o descripción…" href={(p) => R.libreria("programas/" + p.id)}
        actions={<button className="p" onClick={() => nuevoPrograma(k)}><Icono k="plus" />Añadir programa</button>}
        empty="Crea un programa de varias semanas y asígnalo a tus clientes."
        cols={[
          { l: "Nombre", v: (p) => <b>{p.name}</b>, s: (p) => (p.name || "").toLowerCase() },
          { l: "Descripción", v: (p) => p.desc || p.level || "" },
          { l: "Semanas", v: (p) => progWeeks(p).length, s: (p) => progWeeks(p).length },
          { l: "Tareas", v: (p) => progTasks(p) },
          { l: "Clientes", v: clientes },
          { l: "Enlazado", v: (p) => (p.nextProgram && k.S.programs[p.nextProgram] ? <span className="pill y">{k.S.programs[p.nextProgram].name}</span> : "—") },
          { l: "", v: (p) => <div className="row">
            <button className="s" onClick={(e) => { e.stopPropagation(); verPrograma(k, p); }}><Icono k="eye" />Ver</button>
            <button className="s" onClick={(e) => { e.stopPropagation(); const c = { ...clon(p), id: uid(), name: p.name + " (copia)" }; k.put("programs", c); k.toast("Programa duplicado"); }}>Duplicar</button>
          </div> },
        ]} />
    </Pagina>
  );
}

function CamposTareaPrograma({ k, t }: { k: Kit; t: any }) {
  const [ty, setTy] = useState<string>(t.type);
  const wks = k.d.arr("workouts");
  const plans = k.d.arr("plans");
  return (
    <>
      <Sel n="type" l="Tipo de tarea" v={t.type} onChange={setTy} opts={Object.entries(TT).map(([kk, [l]]) => [kk, l] as [string, string])} />
      {ty === "workout" && (wks.length ? <Sel n="wid" l="Workout de tu librería" v={t.wid || ""} opts={[["", "Elige un workout…"], ...wks.map((w) => [w.id, w.name] as [string, string])]} /> : <p className="note">Crea primero un workout en Librería.</p>)}
      {ty === "habito" && <Sel n="habId" l="Hábito o cardio" v={t.habId || ""} opts={k.d.allHab().map((h) => [h.id, h.name] as [string, string])} />}
      {ty === "nutri" && (plans.length ? <Sel n="planId" l="Plan nutricional" v={t.planId || ""} opts={plans.map((x) => [x.id, x.name] as [string, string])} /> : <p className="note">Crea primero un plan nutricional.</p>)}
      {ty === "mensaje" && <Ta n="msg" l="Mensaje para el cliente" v={t.msg} />}
      {ty === "cardio" && <>
        <div className="f2"><Fld n="cdist" l="Distancia objetivo (km)" v={t.dist ?? ""} t="number" x={{ step: 0.1, min: 0 }} /><Fld n="cmin" l="Duración objetivo (min)" v={t.mins ?? ""} t="number" x={{ min: 0 }} /></div>
        <Ta n="ctext" l="Indicaciones" v={t.type === "cardio" ? t.text : ""} x={{ placeholder: "Ej: rodaje suave en zona 2" }} />
      </>}
      {ty === "recordatorio" && <><Fld n="rtime" l="Hora" v={t.time || "09:00"} t="time" /><Ta n="rtext" l="Descripción" v={t.type === "recordatorio" ? t.text : ""} /></>}
      <Fld n="title" l={<>Título <small>opcional</small></>} v={t.title || ""} />
    </>
  );
}

export function EditorPrograma({ id }: { id: string }) {
  const k = useKit();
  const src = k.S.programs[id];
  const [p, setP] = useState<any>(() => { if (!src) return null; const d = clon(src); d.plan = progWeeks(d); delete d.days; return d; });
  if (!src || !p) return <Pagina sec="libreria" sub="programas"><h1>Programa no encontrado</h1><Link href={R.libreria("programas")}>Volver a programas</Link></Pagina>;
  const cambiar = (fn: (x: any) => void) => setP((d: any) => { const n = clon(d); fn(n); return n; });
  const salir = () => k.go(R.libreria("programas"));
  const nx = p.nextProgram && k.S.programs[p.nextProgram];

  const tareaForm = (wi: number, di: number, ti?: number) => {
    const isNew = ti == null;
    const t = isNew ? { id: uid(), type: "workout" } : p.plan[wi].days[di][ti];
    k.form({
      titulo: isNew ? `Nueva tarea · Semana ${wi + 1}, día ${wi * 7 + di + 1}` : "Editar tarea del programa",
      cuerpo: <CamposTareaPrograma k={k} t={t} />,
      guardar: (f) => {
        const w = k.S.workouts[f.wid];
        const h = k.d.allHab().find((x) => x.id === f.habId);
        const o: any = { id: t.id, type: f.type, title: (f.title || "").trim() || (f.type === "workout" ? w?.name : f.type === "habito" ? h?.name : f.type === "nutri" ? k.S.plans[f.planId]?.name : TT[f.type][0]) || TT[f.type][0] };
        if (f.type === "workout") { o.wid = f.wid; const s = w || t; o.items = clon(s.items || []); o.wtype = s.wtype || "standard"; o.text = s.text || ""; }
        if (f.type === "habito") o.habId = f.habId;
        if (f.type === "mensaje") o.msg = f.msg;
        if (f.type === "nutri") o.planId = f.planId;
        if (f.type === "cardio") { o.text = f.ctext || ""; o.dist = f.cdist === "" ? null : +f.cdist; o.mins = f.cmin === "" ? null : +f.cmin; }
        if (f.type === "recordatorio") { o.text = f.rtext || ""; o.time = f.rtime || ""; }
        cambiar((x) => { const d = x.plan[wi].days[di]; if (isNew) d.push(o); else d[ti!] = o; });
      },
      borrar: isNew ? null : () => cambiar((x) => { x.plan[wi].days[di].splice(ti!, 1); }),
    });
  };

  const automatizaciones = () => k.form({
    titulo: "Automatizaciones",
    cuerpo: <>
      <p className="muted" style={{ margin: 0 }}>Configura las acciones automáticas cuando finalice este programa.</p>
      <div className="card f"><b>Programa enlazado</b><span className="muted">Comienza otro programa de tu elección en el calendario de tus clientes cuando finaliza el programa en curso.</span>
        <Sel n="nextProgram" l="Programa enlazado" v={p.nextProgram || ""} opts={[["", "Ninguno"], ...k.d.arr("programs").filter((x) => x.id !== p.id).map((x) => [x.id, x.name] as [string, string])]} /></div>
      <div className="card f"><b>Archivar cliente</b><span className="muted">Archiva al cliente una vez finalice el programa. Si hay un programa enlazado, se archiva al terminar el último.</span>
        <Check n="archiveEnd" l="Archivar cliente al finalizar el programa" v={p.archiveEnd} /></div>
    </>,
    ok: "Guardar configuración",
    guardar: (f) => cambiar((x) => { x.nextProgram = f.nextProgram || ""; x.archiveEnd = !!f.archiveEnd; }),
  });

  return (
    <Pagina sec="libreria" sub="programas" mas={p.name || "Programa"}>
      <div className="head">
        <div className="row"><button className="ic" onClick={salir} aria-label="Volver"><Icono k="left" /></button><h1>Editar programa</h1></div>
        <div className="row">
          <button className="g" onClick={() => { k.del("programs", id, "Programa"); salir(); }}>Eliminar</button>
          <button onClick={() => verPrograma(k, p)}><Icono k="eye" />Ver el programa completo</button>
          <button onClick={salir}>Descartar</button>
          <button className="p" onClick={() => { k.put("programs", p, true); k.toast("Programa guardado"); salir(); }}>Guardar programa</button>
        </div>
      </div>
      <div className="grid g2" style={{ marginBottom: 16, gridTemplateColumns: "minmax(0,2fr) minmax(0,1fr)" }}>
        <div className="card f"><h2 style={{ margin: 0 }}>Datos del programa</h2>
          <label>Nombre <small>(tus clientes no verán este campo)</small><input value={p.name || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.name = v; }); }} /></label>
          <label>Descripción <small>(tus clientes no verán este campo)</small><input value={p.desc || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.desc = v; }); }} /></label>
        </div>
        <div className="card f">
          <div className="row" style={{ justifyContent: "space-between" }}><h2 style={{ margin: 0 }}>Automatizaciones</h2><button className="s" onClick={automatizaciones}><Icono k="gear" />Configurar</button></div>
          <div className="row" style={{ justifyContent: "space-between" }}><div><b>Programa enlazado</b><div className="muted" style={{ fontSize: 13 }}>{nx ? "Al terminar empieza " + nx.name : "¿Quieres que al acabar este programa comience otro automáticamente?"}</div></div><span className={"pill " + (nx ? "y" : "")}>{nx ? "Activado" : "Desactivado"}</span></div>
          <div className="row" style={{ justifyContent: "space-between" }}><div><b>Archivar cliente</b><div className="muted" style={{ fontSize: 13 }}>¿Quieres archivar a tus clientes cuando terminen este programa?</div></div><span className={"pill " + (p.archiveEnd ? "y" : "")}>{p.archiveEnd ? "Activado" : "Desactivado"}</span></div>
        </div>
      </div>
      <div className="row" style={{ marginBottom: 8 }}><h2 style={{ margin: 0 }}>Contenido del programa</h2><span className="muted">El día 1 es el día en que empieza el programa al asignarlo.</span></div>
      {p.plan.map((w: any, wi: number) => (
        <div key={wi} className="exday">
          <div className="row" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Semana {wi + 1}</h3><span className="sp" />
            <button className="s g" onClick={() => cambiar((x) => { const c = clon(x.plan[wi]); c.days.forEach((d: any[]) => d.forEach((t) => { t.id = uid(); })); x.plan.splice(wi + 1, 0, c); })}><Icono k="copy" />Duplicar semana</button>
            {p.plan.length > 1 && <button className="s g" onClick={() => cambiar((x) => { x.plan.splice(wi, 1); })}><Icono k="trash" />Borrar</button>}
          </div>
          <div className="wkt">{w.days.map((d: any[], di: number) => (
            <div key={di} className="dcol"><h4>Día {wi * 7 + di + 1}</h4>
              {d.map((t, ti) => <span key={t.id || ti} className={"chip " + t.type} role="button" tabIndex={0} title={ptLabel(k, t)} onClick={() => tareaForm(wi, di, ti)} onKeyDown={(e) => { if (e.key === "Enter") tareaForm(wi, di, ti); }}><Icono k={TT[t.type]?.[1]} />{ptLabel(k, t)}</span>)}
              <button className="s g ic" style={{ alignSelf: "center", marginTop: "auto" }} onClick={() => tareaForm(wi, di)} aria-label={`Añadir tarea el día ${wi * 7 + di + 1}`}><Icono k="plus" /></button>
            </div>
          ))}</div>
        </div>
      ))}
      <button onClick={() => cambiar((x) => { x.plan.push({ days: [[], [], [], [], [], [], []] }); })}><Icono k="plus" />Añadir semana</button>
    </Pagina>
  );
}

// ===== Plantillas =====
const TPL = (() => {
  const it = (e: number, sets: string, reps: string, rest: string) => ({ ex: "b" + e, sets, reps, rest, load: "" });
  const B = (t: string) => ({ kind: "block", title: t });
  const Rs = { kind: "rest", secs: "60 s" };
  const ss = (x: any) => ({ ...x, ss: true });
  const L: [string, string, string, any[]][] = [
    ["Gimnasio", "Principiante", "Full body A", [B("Calentamiento"), it(36, "1", "8 min", ""), B("Bloque 1"), it(10, "3", "10", "90 s"), it(0, "3", "10", "90 s"), Rs, B("Bloque 2"), it(7, "3", "12", "60 s"), it(22, "3", "12", "60 s"), it(30, "3", "30 s", "30 s")]],
    ["Gimnasio", "Principiante", "Full body B", [B("Calentamiento"), it(35, "1", "6 min", ""), B("Bloque 1"), it(14, "3", "10", "90 s"), it(6, "3", "10", "90 s"), Rs, B("Bloque 2"), it(12, "3", "12", "60 s"), it(1, "3", "12", "60 s"), it(32, "3", "10", "30 s")]],
    ["Gimnasio", "Intermedio", "Empuje", [B("Calentamiento"), it(24, "2", "15", "30 s"), B("Bloque 1"), it(0, "4", "6-8", "2 min"), it(1, "3", "8-10", "90 s"), Rs, B("Bloque 2"), it(22, "3", "8-10", "90 s"), it(23, "3", "12-15", "45 s"), ss(it(28, "3", "12", "45 s"))]],
    ["Gimnasio", "Intermedio", "Tracción", [B("Calentamiento"), it(24, "2", "15", "30 s"), B("Bloque 1"), it(9, "4", "5", "2 min"), it(5, "4", "6-8", "2 min"), Rs, B("Bloque 2"), it(8, "3", "10", "60 s"), it(26, "3", "12", "45 s"), ss(it(27, "3", "12", "45 s"))]],
    ["Gimnasio", "Avanzado", "Tren inferior hipertrofia", [B("Calentamiento"), it(19, "2", "15", "30 s"), B("Bloque 1"), it(10, "5", "5", "3 min"), it(14, "4", "8", "2 min"), Rs, B("Bloque 2"), it(18, "4", "10", "90 s"), it(15, "3", "12", "60 s"), ss(it(17, "3", "15", "45 s"))]],
    ["En casa con material", "Principiante", "Full body con mancuernas", [B("Calentamiento"), it(38, "3", "40 s", "20 s"), B("Bloque 1"), it(11, "4", "12", "60 s"), it(8, "4", "12", "60 s"), Rs, B("Bloque 2"), it(13, "3", "10", "45 s"), it(39, "3", "15", "45 s")]],
    ["En casa con material", "Intermedio", "Tren superior con gomas y mancuernas", [B("Bloque 1"), it(2, "4", "12", "60 s"), it(8, "4", "12", "60 s"), Rs, B("Bloque 2"), it(23, "3", "15", "45 s"), ss(it(27, "3", "12", "45 s"))]],
    ["Sin material", "Principiante", "Full body sin material", [B("Calentamiento"), it(37, "2", "8", "30 s"), B("Bloque 1"), it(2, "4", "10", "60 s"), it(13, "4", "12", "60 s"), it(19, "4", "15", "45 s"), Rs, B("Bloque 2"), it(30, "3", "40 s", "30 s"), it(32, "3", "12", "30 s")]],
    ["Sin material", "Intermedio", "HIIT 20 minutos", [B("Bloque único · 4 rondas"), it(37, "4", "40 s", "20 s"), it(13, "4", "40 s", "20 s"), it(2, "4", "40 s", "20 s"), it(31, "4", "40 s", "20 s"), { kind: "rest", secs: "90 s" }]],
  ];
  return L.map(([place, level, name, items], i) => ({ id: "t" + i, place, level, name, items }));
})();

export function Plantillas() {
  const k = useKit();
  const lugares = [...new Set(TPL.map((t) => t.place))];
  const duplicar = (t: any) => {
    const w = { id: uid(), name: t.name, desc: t.place + " · " + t.level, wtype: "standard", created: today(), items: clon(t.items) };
    k.put("workouts", w, true);
    k.toast("Plantilla añadida a tus workouts");
    k.go(R.libreria("workouts/" + w.id));
  };
  return (
    <Pagina sec="libreria" sub="plantillas">
      <div className="head"><h1>Plantillas <sup>{TPL.length}</sup></h1></div>
      <p className="muted" style={{ marginTop: -8 }}>Rutinas listas por lugar y nivel. Duplícalas a tus workouts y adáptalas.</p>
      {lugares.map((pl) => (
        <div key={pl}><h2>{pl}</h2>
          <div className="lib" style={{ marginBottom: 18 }}>{TPL.filter((t) => t.place === pl).map((t) => (
            <div key={t.id} className="card">
              <div className="row"><span className="pill y">{t.level}</span><span className="pill">{exCount(t.items)} ejercicios</span></div>
              <h3>{t.name}</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t.items.filter(isEx).slice(0, 4).map((i: any) => k.d.exName(i.ex)).join(" · ")}</p>
              <div className="row">
                <button className="s" onClick={() => k.form({ titulo: "Plantilla", cuerpo: <VistaWorkout k={k} w={t} />, ok: "Cerrar" })}><Icono k="eye" />Ver</button>
                <button className="s p" onClick={() => duplicar(t)}><Icono k="copy" />Duplicar</button>
              </div>
            </div>
          ))}</div>
        </div>
      ))}
    </Pagina>
  );
}
