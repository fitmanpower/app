"use client";
// Librería de entrenamiento: ejercicios, workouts (lista y editor), cardio y hábitos, programas (lista y editor) y plantillas.
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useState } from "react";
import { fd, TT, today } from "../../base";
import { uid } from "../../datos";
import { exCount, isEx } from "../../dominio";
import { progTasks, progWeeks, ptLabel } from "../../acciones";
import { diaEn, MenuSoltar, type Modo } from "../../MenuSoltar";
import { llevarEnPlan } from "../../mover";
import { NuevaTarea, plantillasTarea } from "../../NuevaTarea";
import { R, useKit, type Kit } from "../../kit";
import { Pagina } from "../../Marco";
import { Check, Fld, Icono, Sel, Ta, Tabla } from "../../ui";
import { abrirEditorWorkout, datosWorkout } from "./EditorWorkout";
import { CampoFormulario, tituloFormulario } from "../../CampoFormulario";

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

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

export function VistaWorkout({ k, w }: { k: Kit; w: any }) {
  let n = 0;
  return (
    <div className="pvw">
      <h3 style={{ margin: "0 0 4px" }}>{w.name}</h3>
      {w.desc && <p className="muted" style={{ margin: "0 0 10px" }}>{w.desc}</p>}
      {w.wtype === "simple" ? <div className="card f" style={{ whiteSpace: "pre-wrap" }}>{w.text || "Sin instrucciones."}</div>
        : (w.items || []).length ? (w.items || []).map((it: any, i: number) => it.kind === "block" ? <div key={i} className="pblk">{it.title || "Bloque"}{it.desc && <small style={{ display: "block", fontWeight: 400, opacity: .8 }}>{it.desc}</small>}</div>
          : it.kind === "rest" ? <div key={i} className="prst"><span>Descansa durante {it.secs}</span><Icono k="clock" /></div>
            : <details key={i} className="pex"><summary><span className="num">{++n}</span><b>{k.d.exName(it.ex)}</b>{it.ss && <span className="pill y">Superserie</span>}<span className="sp" /><span className="muted">{it.sets} series × {it.reps}</span></summary>
              <div className="muted" style={{ padding: "6px 0 4px 40px" }}>Descanso {it.rest || "—"}{it.load ? " · Carga " + it.load + " kg" : ""}{it.note && <><br /><b>{it.note}</b></>}{k.d.exById(it.ex)?.cues && <><br />{k.d.exById(it.ex).cues}</>}</div></details>)
          : <p className="muted">Sin ejercicios.</p>}
    </div>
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

function CamposTareaPrograma({ k, t, editar }: { k: Kit; t: any; editar: (f: { wid: string; title: string }) => void }) {
  const [ty, setTy] = useState<string>(t.type);
  const wks = k.d.arr("workouts");
  const plans = k.d.arr("plans");
  const propio = t.type === "workout" && !t.wid && (t.items?.length || t.text);
  return (
    <>
      <Sel n="type" l="Tipo de tarea" v={t.type} onChange={setTy} opts={Object.entries(TT).map(([kk, [l]]) => [kk, l] as [string, string])} />
      {ty === "workout" && <>
        {(wks.length > 0 || propio) && <Sel n="wid" l="Workout" v={t.wid || ""} opts={[["", propio ? "Hecho solo para este programa" : "Elige un workout…"], ...wks.map((w) => [w.id, w.name] as [string, string])]} />}
        <div><button type="button" onClick={(e) => { const fd = new FormData(e.currentTarget.form!); editar({ wid: String(fd.get("wid") || ""), title: String(fd.get("title") || "").trim() }); }}><Icono k="edit" />Editar ejercicios</button></div>
      </>}
      {ty === "habito" && <Sel n="habId" l="Hábito o cardio" v={t.habId || ""} opts={k.d.allHab().map((h) => [h.id, h.name] as [string, string])} />}
      {ty === "nutri" && (plans.length ? <Sel n="planId" l="Plan nutricional" v={t.planId || ""} opts={plans.map((x) => [x.id, x.name] as [string, string])} /> : <p className="note">Crea primero un plan nutricional.</p>)}
      {ty === "formulario" && <CampoFormulario k={k} id={t.formId} />}
      {ty === "video" && <Sel n="videoId" l="Vídeo" v={k.S.videos[t.videoId] ? t.videoId : ""} req opts={[["", "Elige un vídeo…"], ...k.d.arr("videos").map((x) => [x.id, x.name] as [string, string])]} />}
      {ty === "documento" && <Sel n="docId" l="Documento" v={k.S.docs[t.docId] ? t.docId : ""} req opts={[["", "Elige un documento…"], ...k.d.arr("docs").map((x) => [x.id, x.name] as [string, string])]} />}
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
  const [p, setP] = useState<any>(() => { if (!src) return null; const d = clon(src); d.plan = progWeeks(d); delete d.days; d.plan.forEach((w: any) => w.days.forEach((x: any[]) => x.forEach((t) => { t.id ||= uid(); }))); return d; });
  // Arrastrar tareas entre días y semanas. Los días se identifican como «semana-día».
  const [cogida, setCogida] = useState<{ id: string; desde: string } | null>(null);
  const [sobre, setSobre] = useState("");
  const [soltada, setSoltada] = useState<{ id: string; dia: string; x: number; y: number } | null>(null);
  if (!src || !p) return <Pagina sec="libreria" sub="programas"><h1>Programa no encontrado</h1><Link href={R.libreria("programas")}>Volver a programas</Link></Pagina>;
  const cambiar = (fn: (x: any) => void) => setP((d: any) => { const n = clon(d); fn(n); return n; });
  const salir = () => k.go(R.libreria("programas"));
  const numDia = (dia: string) => { const [w, d] = dia.split("-").map(Number); return w * 7 + d + 1; };
  const llevar = (modo: Modo) => {
    if (!soltada) return;
    const { id: tid, dia } = soltada, [w, d] = dia.split("-").map(Number), copia = modo === "duplicar" ? uid() : undefined;
    const t0 = p.plan.flatMap((x: any) => x.days.flat()).find((t: any) => t.id === tid);
    const ow = p.plan.findIndex((x: any) => x.days.some((y: any[]) => y.includes(t0))), od = p.plan[ow]?.days.findIndex((y: any[]) => y.includes(t0));
    const oi = p.plan[ow]?.days[od]?.indexOf(t0);
    setSoltada(null);
    if (!t0) return;
    cambiar((x) => { llevarEnPlan(x.plan, tid, w, d, copia); });
    k.toast(`«${ptLabel(k, t0)}» ${copia ? "duplicada en el" : "movida al"} día ${numDia(dia)}`, () => cambiar((x) => {
      if (copia) x.plan.forEach((s: any) => { s.days = s.days.map((y: any[]) => y.filter((t) => t.id !== copia)); });
      else if (llevarEnPlan(x.plan, tid, ow, od)) { const y = x.plan[ow].days[od]; y.splice(oi, 0, y.pop()); }
    }));
  };
  const nx = p.nextProgram && k.S.programs[p.nextProgram];

  const tareaForm = (wi: number, di: number, ti?: number) => {
    const isNew = ti == null;
    if (isNew) {
      // El mismo panel que al añadir una tarea a una clienta en el planificador.
      const guardar = (f: Record<string, any>) => {
        const ps = plantillasTarea(k, f);
        if (!ps) return false;
        const dias = f.rep === "si" ? ([] as string[]).concat(f.dias || []).map(Number).filter((n) => n >= 0 && n < 7) : [di];
        const semanas = f.rep === "si" ? Math.max(1, Math.min(104, Number(f.semanas) || 1)) : 1;
        let n = 0;
        cambiar((x) => {
          for (let w = wi; w < wi + semanas; w++) {
            while (x.plan.length <= w) x.plan.push({ days: [[], [], [], [], [], [], []] });
            for (const d of (dias.length ? dias : [di]).sort()) for (const pl of ps) { x.plan[w].days[d].push({ ...clon(pl), id: uid() }); n++; }
          }
        });
        k.toast(n > 1 ? n + " tareas añadidas al programa" : "Tarea añadida al programa");
      };
      k.form({
        titulo: `Añadir nueva tarea · Semana ${wi + 1}, día ${wi * 7 + di + 1}`, ancho: true,
        cuerpo: <NuevaTarea k={k} cid="" fecha={today()} programa={{ dia: di, donde: `${p.name || "Programa"} · Semana ${wi + 1}, día ${wi * 7 + di + 1}` }} guardar={guardar} />,
        guardar,
      });
      return;
    }
    const t = p.plan[wi].days[di][ti];
    // Los ejercicios se cambian solo en este programa: la tarea deja de depender del workout de la librería.
    const editar = (f: { wid: string; title: string }) => {
      const lib = f.wid !== (t.wid || "") && k.S.workouts[f.wid];
      const s = lib || (t.type === "workout" ? t : { items: [] });
      k.cerrarForm();
      abrirEditorWorkout(k, {
        w: { name: lib && f.title === (t.title || "") ? lib.name : f.title || t.title, wtype: s.wtype || "standard", text: s.text || "", items: s.items || [] },
        titulo: "Editar workout", migas: `${p.name || "Programa"} · Semana ${wi + 1}, día ${wi * 7 + di + 1}`,
        guardarTxt: "Guardar en el programa", hecho: "Workout cambiado en el programa", recuerda: "Pulsa «Guardar programa» al terminar.",
        guardar: (w) => cambiar((x) => { const d = x.plan[wi].days[di], i = d.findIndex((y: any) => y.id === t.id); if (i >= 0) d[i] = { ...(t.type === "workout" ? d[i] : {}), id: t.id, type: "workout", wid: "", ...clon(datosWorkout(w)) }; }),
      });
    };
    k.form({
      titulo: "Editar tarea del programa",
      cuerpo: <CamposTareaPrograma k={k} t={t} editar={editar} />,
      guardar: (f) => {
        const w = k.S.workouts[f.wid];
        const h = k.d.allHab().find((x) => x.id === f.habId);
        if (f.type === "formulario" && !k.S.forms[f.formId]) { k.toast("Elige un formulario"); return false; }
        // Si no cambia el tipo se conserva lo que esta ventana no enseña (p. ej. las indicaciones de un hábito o un vídeo).
        const o: any = { ...(f.type === t.type ? t : {}), id: t.id, type: f.type, title: f.type === "formulario" ? tituloFormulario(k, f.title || "", t.formId, f.formId) : (f.title || "").trim() || (f.type === "workout" ? w?.name : f.type === "habito" ? h?.name : f.type === "nutri" ? k.S.plans[f.planId]?.name : f.type === "video" ? k.S.videos[f.videoId]?.name : f.type === "documento" ? k.S.docs[f.docId]?.name : TT[f.type][0]) || TT[f.type][0] };
        if (f.type === "workout") { o.wid = f.wid; const s = w || t; o.items = clon(s.items || []); o.wtype = s.wtype || "standard"; o.text = s.text || ""; }
        if (f.type === "habito") o.habId = f.habId;
        if (f.type === "mensaje") o.msg = f.msg;
        if (f.type === "formulario") o.formId = f.formId;
        if (f.type === "video") o.videoId = f.videoId;
        if (f.type === "documento") o.docId = f.docId;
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
      <div className="card f"><b>Programa enlazado</b><span className="muted">Comienza otro programa de tu elección cuando finaliza el programa en curso. Entra en el calendario del cliente el lunes de la semana anterior.</span>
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
      <div className="row" style={{ marginBottom: 8 }}><h2 style={{ margin: 0 }}>Contenido del programa</h2><span className="muted">El día 1 es el día en que empieza el programa al asignarlo.{k.editor && " Arrastra una tarea a otro día para moverla o duplicarla."}</span></div>
      <div className="prog-sem"
        onDragOver={(e) => { if (!cogida) return; const dia = diaEn(e); if (dia) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } if (dia !== sobre) setSobre(dia); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(""); }}
        onDrop={(e) => { if (!cogida) return; e.preventDefault(); const dia = diaEn(e); if (dia && dia !== cogida.desde) setSoltada({ id: cogida.id, dia, x: e.clientX, y: e.clientY }); setCogida(null); setSobre(""); }}>
      {p.plan.map((w: any, wi: number) => (
        <div key={wi} className="exday">
          <div className="row" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Semana {wi + 1}</h3><span className="sp" />
            <button className="s g" onClick={() => cambiar((x) => { const c = clon(x.plan[wi]); c.days.forEach((d: any[]) => d.forEach((t) => { t.id = uid(); })); x.plan.splice(wi + 1, 0, c); })}><Icono k="copy" />Duplicar semana</button>
            {p.plan.length > 1 && <button className="s g" onClick={() => cambiar((x) => { x.plan.splice(wi, 1); })}><Icono k="trash" />Borrar</button>}
          </div>
          <div className="wkt">{w.days.map((d: any[], di: number) => (
            <div key={di} data-dia={`${wi}-${di}`} className={"dcol" + ((cogida ? sobre : soltada?.dia) === `${wi}-${di}` ? " cae" : "")}><h4>Día {wi * 7 + di + 1}</h4>
              {d.map((t, ti) => <span key={t.id || ti} className={"chip " + t.type + (cogida?.id === t.id ? " cogida" : "")} role="button" tabIndex={0} title={ptLabel(k, t)}
                draggable={k.editor} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/fpm-prog", t.id); setCogida({ id: t.id, desde: `${wi}-${di}` }); }} onDragEnd={() => { setCogida(null); setSobre(""); }}
                onClick={() => tareaForm(wi, di, ti)} onKeyDown={(e) => { if (e.key === "Enter") tareaForm(wi, di, ti); }}><Icono k={TT[t.type]?.[1]} /><span className="chip-t">{ptLabel(k, t)}</span></span>)}
              <button className="s g ic" style={{ alignSelf: "center", marginTop: "auto" }} onClick={() => tareaForm(wi, di)} aria-label={`Añadir tarea el día ${wi * 7 + di + 1}`}><Icono k="plus" /></button>
            </div>
          ))}</div>
        </div>
      ))}
      </div>
      {soltada && <MenuSoltar key={soltada.dia + soltada.id} x={soltada.x} y={soltada.y} titulo={`Semana ${Math.floor((numDia(soltada.dia) - 1) / 7) + 1}, día ${numDia(soltada.dia)}`} elegir={llevar} cerrar={() => setSoltada(null)} />}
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
