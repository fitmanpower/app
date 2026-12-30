"use client";
// Panel «Añadir nueva tarea»: fecha, repetición por días de la semana y una sección desplegable por tipo
// (workout, cardio, vídeo, nutrición, documento, evolución, sesión, programa, mensaje, formulario).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { addD, mon, pd, today } from "./base";
import { uid } from "./datos";
import { R, type Kit } from "./kit";
import { Icono } from "./ui";
import { PreguntasFormulario } from "./CampoFormulario";
import { abrirEditorWorkout, datosWorkout } from "./vistas/libreria/EditorWorkout";

export const SECCIONES: [k: string, titulo: string, color: string][] = [
  ["workout", "Workout", "#f9b900"], ["cardio", "Cardio", "#e5484d"], ["video", "Vídeo", "#c8906a"], ["nutri", "Nutrición", "#5bb5a8"],
  ["documento", "Documento", "#2140a8"], ["evolucion", "Registrar evolución", "#6cc3f0"], ["sesion", "Sesión presencial / online", "#9b9be8"],
  ["programa", "Asignar programa", "#6b6b6b"], ["mensaje", "Programar mensaje", "#9b4fd1"], ["formulario", "Formulario", "#1f5a43"],
];
const DIAS = ["L", "M", "X", "J", "V", "S", "D"];

/** Fechas de la tarea según la repetición elegida (máximo 200). */
export function fechasRepeticion(f: Record<string, any>): string[] {
  const inicio = f.date || today();
  if (f.rep !== "si") return [inicio];
  const dias = ([] as string[]).concat(f.dias || []).map(Number).filter((n) => n >= 0 && n < 7);
  if (!dias.length) return [inicio];
  const cada = Math.max(1, Math.min(12, Number(f.cada) || 1));
  const hasta = f.fin === "hasta" && f.hasta ? f.hasta : addD(mon(inicio), Math.max(1, Math.min(104, Number(f.semanas) || 1)) * 7 - 1);
  const out: string[] = [];
  for (let w = mon(inicio); w <= hasta && out.length < 200; w = addD(w, 7 * cada))
    for (const d of dias.sort()) { const x = addD(w, d); if (x >= inicio && x <= hasta) out.push(x); }
  return out.length ? out : [inicio];
}

function Lista({ items, nombre = "ref", vacio, elegir }: { items: { id: string; name: string; sub?: string }[]; nombre?: string; vacio: React.ReactNode; elegir?: (id: string) => void }) {
  const [q, setQ] = useState("");
  const v = items.filter((x) => x.name.toLowerCase().includes(q.toLowerCase()));
  if (!items.length) return <p className="muted">{vacio}</p>;
  return (
    <div className="nt-lista">
      <div className="search"><Icono k="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre" aria-label="Buscar por nombre" /></div>
      <div className="nt-opts" role="radiogroup">
        {v.map((x) => <label key={x.id}><input type="radio" name={nombre} value={x.id} required onChange={elegir && (() => elegir(x.id))} /><span>{x.name}{x.sub && <small>{x.sub}</small>}</span></label>)}
        {!v.length && <p className="muted" style={{ margin: 8 }}>Sin resultados.</p>}
      </div>
    </div>
  );
}

function Seccion({ id, abierta, setAbierta, extra, children }: { id: string; abierta: string; setAbierta: (s: string) => void; extra?: React.ReactNode; children: React.ReactNode }) {
  const [, titulo, color] = SECCIONES.find((s) => s[0] === id)!;
  const on = abierta === id;
  return (
    <div className={"nt-sec" + (on ? " on" : "")}>
      <button type="button" className="nt-cab" aria-expanded={on} onClick={() => setAbierta(on ? "" : id)}>
        <i style={{ background: color }} />{titulo}<span className="sp" /><Icono k="left" className="nt-chev" />
      </button>
      {on && <div className="nt-cuerpo">{children}<div className="nt-pie">{extra}<button type="submit" className="p">Guardar</button></div></div>}
    </div>
  );
}

/** Lo que hay puesto en el panel, tal como lo recibe «guardar». */
function leerPanel(form: HTMLFormElement) {
  const fd = new FormData(form), f: Record<string, any> = {};
  for (const a of new Set(fd.keys())) { const v = fd.getAll(a); f[a] = v.length > 1 ? v : v[0]; }
  return f;
}

/** programa: dentro del editor de programas (sin fecha; se repite por días de la semana y semanas del programa).
 *  guardar: lo mismo que hace el botón Guardar del panel; lo usa también el editor de workouts al terminar. */
export function NuevaTarea({ k, cid, fecha, programa, guardar }: { k: Kit; cid: string; fecha: string; programa?: { dia: number; donde: string }; guardar: (f: Record<string, any>) => unknown }) {
  const [abierta, setAbierta] = useState("");
  const [rep, setRep] = useState(false);
  const [date, setDate] = useState(fecha);
  const [dias, setDias] = useState<number[]>(() => [programa ? programa.dia : (pd(fecha).getDay() + 6) % 7]);
  const [fin, setFin] = useState("durante");
  const [form, setForm] = useState("");
  const ir = (h: string) => { k.cerrarForm(); k.go(h); };
  const nuevo = (h: string) => <button type="button" className="s" onClick={() => ir(h)}><Icono k="plus" />Nuevo</button>;
  const sp = (id: string, ch: React.ReactNode, extra?: React.ReactNode) => <Seccion id={id} abierta={abierta} setAbierta={setAbierta} extra={extra}>{ch}</Seccion>;
  // El editor se abre encima de la página. Lo que salga es solo de este programa o de esta clienta, con las fechas ya elegidas en el panel.
  const editor = (form: HTMLFormElement, w: any, titulo: string) => {
    const f = leerPanel(form), nombre = String(k.S.clients[cid]?.name || "tu cliente");
    k.cerrarForm();
    abrirEditorWorkout(k, {
      w, titulo, migas: programa ? programa.donde : nombre,
      guardarTxt: programa ? "Guardar en el programa" : "Guardar en su planificación",
      hecho: programa ? "Workout añadido al programa" : "Workout añadido a la planificación de " + nombre.split(" ")[0],
      recuerda: programa && "Pulsa «Guardar programa» al terminar.",
      guardar: (x) => { guardar({ ...f, sec: "workout", propio: x }); },
    });
  };
  const modificar = (e: React.MouseEvent<HTMLButtonElement>) => {
    const form = e.currentTarget.form!, w = k.S.workouts[String(leerPanel(form).ref)];
    if (!w) { k.toast("Elige primero un workout"); return; }
    editor(form, w, "Modificar y añadir");
  };

  return (
    <div className="nt">
      <input type="hidden" name="sec" value={abierta} />
      {!programa && <label className="nt-fecha">Fecha<input type="date" name="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>}
      <div className="nt-rep">
        <span>¿Quieres repetir esta tarea?</span>
        <label><input type="radio" name="rep" value="si" checked={rep} onChange={() => setRep(true)} />Sí</label>
        <label><input type="radio" name="rep" value="no" checked={!rep} onChange={() => setRep(false)} />No</label>
      </div>
      {rep && <div className="nt-repcfg">
        <span className="muted">Repetir los días:</span>
        <div className="nt-dias">{DIAS.map((d, i) => (
          <label key={i} className={dias.includes(i) ? "on" : ""}><input type="checkbox" name="dias" value={i} checked={dias.includes(i)} onChange={() => setDias(dias.includes(i) ? dias.filter((x) => x !== i) : [...dias, i])} />{d}</label>))}</div>
        {programa ? <label className="nt-num">Durante<input type="number" name="semanas" min={1} max={104} defaultValue={1} />semanas del programa (desde esta)</label> : <>
        <label className="nt-num">Cada cuántas semanas<input type="number" name="cada" min={1} max={12} defaultValue={1} /></label>
        <div className="nt-fin">
          <label><input type="radio" name="fin" value="durante" checked={fin === "durante"} onChange={() => setFin("durante")} />Durante<input type="number" name="semanas" min={1} max={104} defaultValue={4} disabled={fin !== "durante"} />semanas</label>
          <label><input type="radio" name="fin" value="hasta" checked={fin === "hasta"} onChange={() => setFin("hasta")} />Hasta el día<input type="date" name="hasta" min={date} disabled={fin !== "hasta"} /></label>
        </div></>}
      </div>}

      <div className="nt-secs">
        {sp("workout", <>
          <div className="nt-fila"><b>Selecciona el workout</b><button type="button" className="s" onClick={(e) => editor(e.currentTarget.form!, { name: "", items: [] }, "Nuevo workout")}><Icono k="plus" />Nuevo</button></div>
          <Lista items={k.d.arr("workouts").map((w) => ({ id: w.id, name: w.name, sub: (w.items || []).length ? (w.items || []).filter((x: any) => !x.kind || x.kind === "ex").length + " ejercicios" : "" }))} vacio="Aún no tienes workouts en la librería. Pulsa «Nuevo» para crear uno." />
        </>, <button type="button" onClick={modificar}><Icono k="edit" />Modificar y añadir</button>)}
        {sp("cardio", <div className="nt-2">
          <div><div className="nt-fila"><b>Selecciona un cardio</b>{nuevo(R.libreria("habitos"))}</div>
            <Lista items={[{ id: "__libre", name: "Cardio libre (distancia y tiempo)" }, ...k.d.allHab().map((h) => ({ id: h.id, name: h.name }))]} vacio="" /></div>
          <label>Objetivo<textarea name="obj" rows={5} placeholder="Indicaciones para tu cliente: distancia, tiempo, intensidad…" /></label>
        </div>)}
        {sp("video", <div className="nt-2">
          <div><div className="nt-fila"><b>Selecciona un vídeo</b>{nuevo(R.libreria("videos"))}</div>
            <Lista items={k.d.arr("videos").map((v) => ({ id: v.id, name: v.name }))} vacio="Sube vídeos en Librería › Vídeos." /></div>
          <label>Descripción de la tarea<textarea name="obj" rows={5} placeholder="Instrucciones o comentarios para tu cliente" /></label>
        </div>)}
        {sp("nutri", <>
          <div className="nt-fila"><b>Selecciona un plan nutricional</b>{nuevo(R.libreria("nutricion"))}</div>
          <Lista items={k.d.arr("plans").map((p) => ({ id: p.id, name: p.name }))} vacio="Crea primero un plan nutricional." />
        </>)}
        {sp("documento", <>
          <div className="nt-fila"><b>Selecciona un documento</b>{nuevo(R.libreria("documentos"))}</div>
          <Lista items={k.d.arr("docs").map((d) => ({ id: d.id, name: d.name }))} vacio="Sube documentos en Librería › Documentos." />
        </>)}
        {sp("evolucion", <div className="nt-checks">
          <label><input type="checkbox" name="medidas" defaultChecked />Registrar medidas</label>
          <label><input type="checkbox" name="fotos" defaultChecked />Añadir fotos</label>
        </div>)}
        {!programa && sp("sesion", <div className="nt-fila"><span className="muted">Las sesiones presenciales u online se reservan en la agenda, con su hora y tipo de sesión.</span>
          <button type="button" onClick={() => ir(R.agenda("sesiones"))}><Icono k="cal" />Ir a la agenda</button></div>)}
        {!programa && sp("programa", <Lista items={k.d.arr("programs").map((p) => ({ id: p.id, name: p.name, sub: p.weeks ? p.weeks + " semanas" : "" }))} vacio="Crea antes un programa en Librería." />)}
        {sp("mensaje", <>
          <label className="nt-num">Hora<input type="time" name="hora" defaultValue="09:00" /></label>
          <label>Mensaje para tu cliente<textarea name="msg" rows={3} required /></label>
        </>)}
        {sp("formulario", <>
          <div className="nt-fila"><b>Selecciona un formulario</b><button type="button" className="s" onClick={() => ir(R.libreria("formularios"))}>Ir a Formularios</button></div>
          <Lista items={k.d.arr("forms").map((f) => ({ id: f.id, name: f.name }))} vacio="Crea un formulario en Librería › Formularios." elegir={setForm} />
          <PreguntasFormulario key={form} fm={k.S.forms[form]} />
        </>)}
      </div>
    </div>
  );
}

/** Guarda lo elegido en el panel. Devuelve false si falta algo (el panel no se cierra). */
export function guardarNuevaTarea(k: Kit, clientId: string, f: Record<string, any>, placeProgram: (k: Kit, p: any, cid: string, start: string) => number): boolean | void {
  const sec = f.sec;
  if (!sec) { k.toast("Despliega el tipo de tarea que quieres añadir"); return false; }
  if (sec === "sesion") return;
  const fechas = fechasRepeticion(f);
  if (sec === "programa") {
    const p = k.S.programs[f.ref];
    if (!p) { k.toast("Elige un programa"); return false; }
    const n = fechas.slice(0, 1).reduce((a, d) => a + placeProgram(k, p, clientId, d), 0);
    k.pintar(); k.toast(n + " tareas asignadas");
    return;
  }
  const plantillas = plantillasTarea(k, f, { clientId });
  if (!plantillas) return false;
  const tot = fechas.length * plantillas.length;
  let n = 0;
  for (const d of fechas) for (const p of plantillas) { n++; k.put("tasks", { ...JSON.parse(JSON.stringify(p)), id: uid(), date: d }, n < tot); }
  k.toast(tot > 1 ? tot + " tareas creadas" : "Tarea guardada");
}

/** Tareas que salen de lo elegido en el panel (sin fecha). false si falta algo. Lo usan el planificador y los programas. */
export function plantillasTarea(k: Kit, f: Record<string, any>, comun: Record<string, any> = {}): any[] | false {
  const sec = f.sec;
  if (!sec) { k.toast("Despliega el tipo de tarea que quieres añadir"); return false; }
  const base = (type: string, title: string, o: Record<string, any> = {}) => ({ ...comun, type, title, ...o });
  let plantillas: any[] = [];
  if (sec === "workout") {
    // f.propio: hecho en el editor solo para este programa o esta clienta, sin enlace con la librería.
    const w = f.propio || k.S.workouts[f.ref];
    if (!w) { k.toast("Elige un workout"); return false; }
    plantillas = [{ ...comun, type: "workout", wid: f.propio ? "" : w.id, ...datosWorkout(w) }];
  } else if (sec === "cardio") {
    if (f.ref === "__libre") plantillas = [base("cardio", "Cardio", { text: f.obj || "" })];
    else { const h = k.d.allHab().find((x) => x.id === f.ref); if (!h) { k.toast("Elige un cardio"); return false; } plantillas = [base("habito", h.name, { habId: h.id, text: f.obj || "" })]; }
  } else if (sec === "video") {
    const v = k.S.videos[f.ref]; if (!v) { k.toast("Elige un vídeo"); return false; }
    plantillas = [base("video", v.name, { videoId: v.id, text: f.obj || "" })];
  } else if (sec === "nutri") {
    const p = k.S.plans[f.ref]; if (!p) { k.toast("Elige un plan"); return false; }
    plantillas = [base("nutri", p.name, { planId: p.id })];
  } else if (sec === "documento") {
    const d = k.S.docs[f.ref]; if (!d) { k.toast("Elige un documento"); return false; }
    plantillas = [base("documento", d.name, { docId: d.id })];
  } else if (sec === "evolucion") {
    if (f.medidas) plantillas.push(base("metricas", "Métricas"));
    if (f.fotos) plantillas.push(base("foto", "Foto de progreso"));
    if (!plantillas.length) { k.toast("Marca medidas, fotos o ambas"); return false; }
  } else if (sec === "mensaje") {
    plantillas = [base("mensaje", "Mensaje programado", { msg: f.msg || "", time: f.hora || "" })];
  } else if (sec === "formulario") {
    const fm = k.S.forms[f.ref]; if (!fm) { k.toast("Elige un formulario"); return false; }
    plantillas = [base("formulario", fm.name, { formId: fm.id })];
  }
  return plantillas;
}
