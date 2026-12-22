"use client";
// Acciones del módulo Clientes que crean o cambian datos: clientas, tareas, programas, medidas y check-ins.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { CADA_OPC, recordatoriosSeguimiento } from "./seguimiento";
import { useState } from "react";
import { addD, daysBetween, fd, fdy, MESL, nowStamp, num, today, TT } from "./base";
import { uid } from "./datos";
import { cardioTxt, isEx, pace, RST } from "./dominio";
import { R, type Kit } from "./kit";
import { EntrenoVista, leerResultados } from "./Entreno";
import { guardarNuevaTarea, NuevaTarea } from "./NuevaTarea";
import { Miniatura } from "./Miniatura";
import { PlanVista } from "./nutricion";
import { Check, Fld, Icono, Sel, Ta } from "./ui";

// ===== Programas =====
export function progWeeks(p: any): any[] {
  if (p.plan && p.plan.length) return p.plan;
  const off = [0, 2, 4, 1, 3, 5, 6];
  const wk = [...Array(Math.max(1, +p.weeks || 1))].map(() => ({ days: [[], [], [], [], [], [], []] as any[][] }));
  wk.forEach((w) => (p.days || []).forEach((d: any, i: number) => w.days[off[i % 7]].push({ id: uid(), type: "workout", title: d.name, items: JSON.parse(JSON.stringify(d.items || [])) })));
  return wk;
}
export const ptLabel = (k: Kit, t: any) => (t.type === "nutri" ? k.S.plans[t.planId]?.name || "Plan nutricional" : t.title || TT[t.type]?.[0]);
export const progTasks = (p: any) => progWeeks(p).reduce((a, w) => a + w.days.reduce((b: number, d: any[]) => b + d.length, 0), 0);

export function placeProgram(k: Kit, p: any, cid: string, start: string, depth = 0): number {
  const { S, put } = k;
  const W = progWeeks(p);
  let n = 0;
  let firstPlan: string | null = null;
  W.forEach((w, wi) => w.days.forEach((d: any[], di: number) => d.forEach((t: any) => {
    const date = addD(start, wi * 7 + di);
    // Se copian todos los datos de la tarea del programa (vídeo, documento, formulario, texto…).
    const o: any = { ...JSON.parse(JSON.stringify(t)), id: uid(), clientId: cid, type: t.type, date, title: ptLabel(k, t), programId: p.id, programName: p.name + " · semana " + (wi + 1) };
    if (t.type === "workout") { o.items = JSON.parse(JSON.stringify(t.items || [])); o.wtype = t.wtype || "standard"; o.text = t.text || ""; o.wid = t.wid || ""; }
    if (t.type === "habito") o.habId = t.habId;
    if (t.type === "mensaje") o.msg = t.msg;
    if (t.type === "nutri") { o.planId = t.planId; firstPlan = firstPlan || t.planId; }
    if (t.type === "cardio") { o.text = t.text || ""; o.dist = t.dist; o.mins = t.mins; }
    if (t.type === "recordatorio") { o.text = t.text || ""; o.time = t.time || ""; }
    put("tasks", o, true);
    n++;
  })));
  const end = addD(start, W.length * 7);
  const c = S.clients[cid];
  if (c) {
    const u = { ...c };
    if (firstPlan) u.nutritionId = firstPlan;
    if (p.archiveEnd && !(p.nextProgram && S.programs[p.nextProgram] && depth < 4)) u.archiveOn = end;
    if (firstPlan || u.archiveOn !== c.archiveOn) put("clients", u, true);
  }
  const nx = p.nextProgram && S.programs[p.nextProgram];
  if (nx && depth < 4) n += placeProgram(k, p.archiveEnd ? { ...nx, archiveEnd: true } : nx, cid, end, depth + 1);
  return n;
}

function InfoPrograma({ k, p0 }: { k: Kit; p0: string }) {
  const [pid, setPid] = useState(p0);
  const p = k.S.programs[pid];
  const nx = p?.nextProgram && k.S.programs[p.nextProgram];
  return (
    <>
      <Sel n="pid" l="Programa" v={pid} onChange={setPid} opts={k.d.arr("programs").map((x) => [x.id, x.name + " · " + progWeeks(x).length + " semanas"])} />
      <Fld n="start" l="Fecha de inicio (día 1)" v={addD(today(), 1)} t="date" req />
      {p && <p className="hint">{progTasks(p)} tareas en {progWeeks(p).length} semanas.{nx ? ` Al terminar empieza «${nx.name}».` : ""}{p.archiveEnd ? " El cliente se archiva al terminar." : ""}</p>}
    </>
  );
}

export function assignProgram(k: Kit, ids: string[], groupId?: string) {
  const ps = k.d.arr("programs");
  if (!ps.length) { k.toast("Crea antes un programa en Librería"); return; }
  k.form({
    titulo: ids.length > 1 ? `Asignar programa a ${ids.length} clientes` : "Asignar programa",
    cuerpo: <InfoPrograma k={k} p0={ps[0].id} />,
    ok: "Asignar",
    guardar: (f) => {
      const p = k.S.programs[f.pid];
      let n = 0;
      ids.forEach((cid) => { n += placeProgram(k, p, cid, f.start); });
      if (groupId) { const g = k.S.groups[groupId]; k.put("groups", { ...g, programs: [...(g.programs || []), { pid: p.id, start: f.start }] }, true); }
      k.pintar();
      k.toast(n + " tareas asignadas");
    },
  });
}

// ===== Etiquetas =====
export function runTagAuto(k: Kit, c: any, added: string[]) {
  added.forEach((n) => {
    const t = k.d.tagRec(n);
    if (!t) return;
    if (t.programId && k.S.programs[t.programId]) placeProgram(k, k.S.programs[t.programId], c.id, addD(today(), 1));
    if (t.planId && k.S.plans[t.planId]) k.put("clients", { ...(k.S.clients[c.id] || c), nutritionId: t.planId }, true);
    if (t.groupId && k.S.groups[t.groupId]) {
      const g = k.S.groups[t.groupId];
      if (!(g.members || []).includes(c.id)) k.put("groups", { ...g, members: [...(g.members || []), c.id] }, true);
    }
  });
}
export const autoTxt = (k: Kit, t: any): string[] => [
  t?.programId && k.S.programs[t.programId] && "Programa: " + k.S.programs[t.programId].name,
  t?.planId && k.S.plans[t.planId] && "Plan: " + k.S.plans[t.planId].name,
  t?.groupId && k.S.groups[t.groupId] && "Grupo: " + k.S.groups[t.groupId].name,
].filter(Boolean);

// ===== Clientas =====
export function clientForm(k: Kit, c0?: any) {
  const isNew = !c0;
  const c = c0 || { id: uid(), status: "activo", start: today(), metrics: [], checkins: [], tags: [] };
  k.form({
    titulo: isNew ? "Nuevo cliente" : "Editar cliente",
    cuerpo: (
      <>
        <div className="f2">
          <Fld n="name" l="Nombre completo" v={c.name} req />
          <Fld n="email" l="Email" v={c.email} t="email" />
          <Fld n="phone" l="Teléfono" v={c.phone} t="tel" />
          <Sel n="goal" l="Objetivo" v={c.goal || "Perder grasa"} opts={["Perder grasa", "Ganar músculo", "Rendimiento", "Salud general", "Recomposición", "Rehabilitación"]} />
          <Sel n="sex" l="Sexo" v={c.sex || ""} opts={[["", "—"], ["m", "Mujer"], ["h", "Hombre"]]} />
          <Fld n="birth" l="Fecha de nacimiento" v={c.birth} t="date" />
          <Fld n="age" l="Edad" v={c.age} t="number" x={{ min: 10, max: 100 }} />
          <Fld n="height" l="Altura (cm)" v={c.height} t="number" />
          <Fld n="start" l="Fecha de alta" v={c.start} t="date" />
          <Sel n="status" l="Estado" v={c.status || "activo"} opts={[["activo", "Activo"], ["pausado", "Pausado"], ["archivado", "Archivado"]]} />
          <Sel n="coachId" l="Profesional" v={c.coachId || ""} opts={[["", "Yo"], ...k.d.arr("team").map((t) => [t.id, t.name] as [string, string])]} />
          <Fld n="fee" l="Cuota mensual (€)" v={c.fee} t="number" x={{ min: 0, step: 0.01 }} />
          <Sel n="seguimientoCada" l="Llamada de seguimiento" v={String(c.seguimientoCada || "")} opts={CADA_OPC} />
        </div>
        <Fld n="tags" l={<>Etiquetas <small>separadas por comas</small></>} v={(c.tags || []).join(", ")} />
        <div className="f2"><Ta n="allergies" l="Alergias e intolerancias" v={c.allergies} /><Ta n="clinical" l="Lesiones y datos clínicos" v={c.clinical} /></div>
        <Ta n="notes" l="Observaciones" v={c.notes} />
      </>
    ),
    guardar: (f) => {
      if (!f.name.trim()) return false;
      const n = { ...c, ...f, name: f.name.trim(), age: num(f.age), height: num(f.height), fee: num(f.fee), tags: f.tags.split(",").map((s: string) => s.trim()).filter(Boolean) };
      if (n.birth && !n.age) n.age = Math.floor(daysBetween(n.birth, today()) / 365.25);
      k.put("clients", n);
      if (String(n.seguimientoCada || "") !== String(c.seguimientoCada || "") || (n.seguimientoCada && n.start !== c.start)) recordatoriosSeguimiento(k, n);
      const added = n.tags.filter((x: string) => !(c.tags || []).includes(x));
      if (added.length) runTagAuto(k, n, added);
      if (isNew) k.go(R.ficha(n.id));
      k.toast(added.some((x: string) => autoTxt(k, k.d.tagRec(x)).length) ? "Cliente guardado · automatizaciones de etiqueta aplicadas" : "Cliente guardado");
    },
    borrar: isNew ? null : () => { k.del("clients", c.id, "Cliente"); k.go(R.lista); },
  });
}

// ===== Tareas =====
function CamposTarea({ k, t, isNew }: { k: Kit; t: any; isNew: boolean }) {
  const [ty, setTy] = useState<string>(t.type);
  const wks = k.d.arr("workouts");
  const plans = k.d.arr("plans");
  return (
    <>
      <div className="f2">
        <Sel n="type" l="Tipo de tarea" v={t.type} onChange={setTy} opts={Object.entries(TT).map(([kk, [l]]) => [kk, l] as [string, string])} />
        <Fld n="date" l="Fecha" v={t.date} t="date" req />
      </div>
      {ty === "workout" && (wks.length ? <Sel n="wid" l="Workout" v={t.wid || ""} opts={[["", "Elige un workout…"], ...wks.map((w) => [w.id, w.name] as [string, string])]} />
        : <p className="note">No tienes workouts. Puedes escribir un título y añadir ejercicios después en Librería.</p>)}
      {ty === "habito" && <Sel n="habId" l="Hábito o cardio" v={t.habId || ""} opts={k.d.allHab().map((h) => [h.id, h.name] as [string, string])} />}
      {ty === "mensaje" && <Ta n="msg" l="Mensaje para el cliente" v={t.msg} />}
      {ty === "nutri" && (plans.length ? <Sel n="planId" l="Plan nutricional" v={t.planId || ""} opts={plans.map((x) => [x.id, x.name] as [string, string])} /> : <p className="note">Crea primero un plan nutricional.</p>)}
      {ty === "cardio" && <>
        <div className="f2"><Fld n="cdist" l="Distancia objetivo (km)" v={t.dist ?? ""} t="number" x={{ step: 0.1, min: 0 }} /><Fld n="cmin" l="Duración objetivo (min)" v={t.mins ?? ""} t="number" x={{ min: 0 }} /></div>
        <Ta n="ctext" l="Indicaciones" v={t.type === "cardio" ? t.text : ""} x={{ placeholder: "Ej: rodaje suave en zona 2" }} />
      </>}
      {ty === "formulario" && (k.d.arr("forms").length ? <><Sel n="formId" l="Formulario" v={t.formId || k.d.arr("forms")[0].id} opts={k.d.arr("forms").map((x) => [x.id, x.name] as [string, string])} />
        <p className="note">Le aparece en su app ese día como tarea. Para que sea semanal, elige «Cada semana» en Repetir.</p></>
        : <p className="note">Crea primero un formulario en Librería › Formularios.</p>)}
      {ty === "recordatorio" && <><Fld n="rtime" l="Hora" v={t.time || "09:00"} t="time" /><Ta n="rtext" l="Descripción" v={t.type === "recordatorio" ? t.text : ""} /></>}
      <Fld n="title" l={<>Título <small>opcional, si lo dejas vacío se usa el nombre</small></>} v={isNew ? "" : t.title} />
      {isNew && <div className="f2">
        <Sel n="rep" l="Repetir" v="no" opts={[["no", "No repetir"], ["d", "Cada día"], ["w", "Cada semana"]]} />
        <Fld n="times" l="Número de veces" v="1" t="number" x={{ min: 1, max: 60 }} />
      </div>}
    </>
  );
}

export function taskForm(k: Kit, clientId: string, date?: string, t0?: any) {
  const isNew = !t0;
  const t = t0 || { id: uid(), clientId, date: date || today(), type: "workout" };
  if (isNew) {
    k.form({
      titulo: "Añadir nueva tarea", ancho: true,
      cuerpo: <NuevaTarea k={k} cid={clientId} fecha={t.date} />,
      guardar: (f) => guardarNuevaTarea(k, clientId, f, placeProgram),
    });
    return;
  }
  k.form({
    titulo: isNew ? "Nueva tarea" : "Editar tarea",
    cuerpo: <CamposTarea k={k} t={t} isNew={isNew} />,
    guardar: (f) => {
      const n = isNew ? Math.max(1, Math.min(60, +f.times || 1)) : 1;
      const w = k.S.workouts[f.wid];
      const h = k.d.allHab().find((x) => x.id === f.habId);
      const title = (f.title || "").trim() || (f.type === "workout" ? w?.name || "Entreno" : f.type === "habito" ? h?.name || "Hábito" : f.type === "nutri" ? k.S.plans[f.planId]?.name || "Plan nutricional" : f.type === "formulario" ? k.S.forms[f.formId]?.name || "Formulario" : TT[f.type][0]);
      for (let i = 0; i < n; i++) {
        const d = f.rep === "d" ? addD(f.date, i) : f.rep === "w" ? addD(f.date, i * 7) : f.date;
        const o: any = { ...t, id: i ? uid() : t.id, type: f.type, date: d, title, wid: f.type === "workout" ? f.wid : "", habId: f.type === "habito" ? f.habId : "", msg: f.type === "mensaje" ? f.msg : "", planId: f.type === "nutri" ? f.planId : "", formId: f.type === "formulario" ? f.formId : "" };
        if (f.type === "workout" && w && (isNew || t.wid !== f.wid)) { o.items = JSON.parse(JSON.stringify(w.items || [])); o.wtype = w.wtype || "standard"; o.text = w.text || ""; }
        if (f.type === "cardio") { o.text = f.ctext || ""; o.dist = num(f.cdist); o.mins = num(f.cmin); }
        if (f.type === "recordatorio") { o.text = f.rtext || ""; o.time = f.rtime || ""; }
        k.put("tasks", o, i < n - 1);
      }
      k.toast(n > 1 ? n + " tareas creadas" : "Tarea guardada");
    },
    borrar: isNew ? null : () => k.del("tasks", t.id, "Tarea"),
  });
}

function FilasTarea({ k, t, edit }: { k: Kit; t: any; edit: boolean }) {
  let n = 0;
  return <>{(t.items || []).map((it: any, i: number) => it.kind === "block"
    ? <tr key={i}><td colSpan={5} style={{ background: "var(--blk)", color: "#fff", fontWeight: 700, borderRadius: 6 }}>{it.title || "Bloque"}</td></tr>
    : it.kind === "rest"
      ? <tr key={i}><td colSpan={5} className="muted"><Icono k="clock" style={{ width: 16, height: 16, verticalAlign: -3 }} /> Descansa durante {it.secs}</td></tr>
      : <tr key={i}>
        <td>{it.ss ? <span className="pill y">SS</span> : ++n}</td><td><b>{k.d.exName(it.ex)}</b></td><td>{it.sets} × {it.reps}</td><td>{it.rest || ""}</td>
        <td>{edit ? <input name={"load" + i} inputMode="decimal" defaultValue={num(it.load) ?? ""} aria-label={"Carga de " + k.d.exName(it.ex)} style={{ maxWidth: 110 }} /> : <b>{t.loads?.[i] || it.load || "—"}</b>}</td>
      </tr>)}</>;
}

export function completeTask(k: Kit, t: any) {
  const w = t.type === "workout", simple = w && t.wtype === "simple";
  const extra = t.type === "cardio"
    ? <div className="card f">{t.text && <span style={{ whiteSpace: "pre-wrap" }}>{t.text}</span>}<span>Objetivo: <b>{cardioTxt(t) || "libre"}</b></span>
      {t.res && <span>Resultado: <b>{cardioTxt(t.res)}</b>{t.res.dist && t.res.mins ? " · ritmo " + pace(t.res) + " /km" : ""}</span>}</div>
    : t.type === "recordatorio" ? <div className="card f"><b>{t.time || ""}</b><span style={{ whiteSpace: "pre-wrap" }}>{t.text || ""}</span></div>
      : t.type === "nutri" && k.S.plans[t.planId] ? <PlanVista p={k.S.plans[t.planId]} S={k.S} />
        : t.type === "mensaje" ? <div className="card f" style={{ whiteSpace: "pre-wrap" }}>{t.msg || ""}</div>
          : t.type === "video" ? <div className="card f">{k.S.videos[t.videoId] ? <Miniatura url={k.S.videos[t.videoId].url} alt={t.title} alto={200} sinVideo={<a href={k.S.videos[t.videoId].url} target="_blank" rel="noopener noreferrer">Abrir vídeo</a>} /> : <span className="muted">Vídeo no disponible.</span>}{t.text && <span style={{ whiteSpace: "pre-wrap" }}>{t.text}</span>}</div>
          : t.type === "documento" ? <div className="card f">{k.S.docs[t.docId]?.url ? <a href={k.S.docs[t.docId].url} target="_blank" rel="noopener noreferrer"><Icono k="doc" />Abrir {k.S.docs[t.docId].name}</a> : <span className="muted">Documento no disponible.</span>}</div>
          : t.type === "formulario" ? <div className="card f"><b>{k.S.forms[t.formId]?.name || "Formulario"}</b>{t.answers?.length
            ? t.answers.map((a: any, i: number) => <p key={i} style={{ margin: "6px 0" }}><b>{a.q}</b><br />{a.a || "—"}</p>)
            : <span className="muted">{t.done ? "Sin respuestas guardadas." : "Aún no lo ha rellenado."}</span>}</div>
          : simple ? <div className="card f" style={{ whiteSpace: "pre-wrap" }}>{t.text || ""}</div> : null;
  const editar = <button type="button" onClick={() => { k.cerrarForm(); setTimeout(() => taskForm(k, t.clientId, t.date, t), 0); }}><Icono k="edit" />Editar tarea</button>;
  // Entreno con ejercicios: ventana propia con resumen, bloques y series (como la ve la clienta al hacerlo).
  if (w && !simple && (t.items || []).length) {
    const guardar = (f: Record<string, any>) => {
      if (f.modo !== "editar") return;
      const { series, loads } = leerResultados(t, f);
      const hora = (t.doneAt || nowStamp()).slice(11) || "00:00";
      const done = f.result !== "missed";
      k.put("tasks", { ...t, done, result: f.result, doneAt: done ? (f.fexec || today()) + " " + hora : "", rpe: done ? f.rpe : "", loads, series, dur: (f.dur || "").trim(), val: num(f.val) || "", note: f.note });
      k.toast(done ? "Resultados guardados" : "Marcada como no realizada");
    };
    k.form({
      titulo: (t.done ? "✓ " : "") + t.title,
      cuerpo: <EntrenoVista key={t.id + (t.done ? "h" : "p")} k={k} t={t} edit0={!t.done} />,
      ancho: true,
      ok: t.done ? "Cerrar" : "Guardar resultado",
      extra: <>{editar}<button type="button" onClick={() => { k.cerrarForm(); k.go(R.ficha(t.clientId, "workout") + "/" + t.id); }}><Icono k="dumb" />Editar ejercicios</button>{t.done && <button type="button" className="g" onClick={() => { k.cerrarForm(); k.put("tasks", { ...t, done: false, doneAt: "", rpe: "", result: "" }); k.toast("Marcada como pendiente"); }}>Marcar como pendiente</button>}</>,
      borrar: t.done ? null : () => k.del("tasks", t.id, "Tarea"),
      guardar,
    });
    return;
  }
  const tbl = (edit: boolean) => w && !simple ? ((t.items || []).length
    ? <div className="scroll"><table><thead><tr><th></th><th>Ejercicio</th><th>Series × reps</th><th>Descanso</th><th>{edit ? "Carga real (kg)" : "Carga"}</th></tr></thead><tbody><FilasTarea k={k} t={t} edit={edit} /></tbody></table></div>
    : <p className="muted">Este entreno no tiene ejercicios.</p>) : null;
  if (t.done) {
    const r = RST.find((x) => x[0] === (t.result || "completed"))!;
    k.form({
      titulo: "Tarea completada",
      cuerpo: <>
        <p><b>{t.title}</b> · {fdy(t.date)}</p>
        <div className="row"><span className={"pill " + r[2]}>{r[1]}</span><span className="muted">{t.doneAt || ""}{t.rpe ? " · RPE " + t.rpe : ""}</span></div>
        {t.note && <p style={{ whiteSpace: "pre-wrap" }}>{t.note}</p>}
        {extra}{tbl(false)}
      </>,
      ok: "Marcar como pendiente", extra: editar,
      guardar: () => { k.put("tasks", { ...t, done: false, doneAt: "", rpe: "", result: "" }); k.toast("Marcada como pendiente"); },
    });
    return;
  }
  k.form({
    titulo: t.title,
    cuerpo: <>
      <p className="muted" style={{ margin: 0 }}>{TT[t.type]?.[0]} · {fdy(t.date)}{t.programName ? " · " + t.programName : ""}</p>
      {extra}{tbl(true)}
      {w && <div className="f2">
        <Sel n="result" l="Resultado" v="completed" opts={RST.map(([a, b]) => [a, b] as [string, string])} />
        <Sel n="rpe" l="Esfuerzo percibido (RPE 1-10)" v="7" opts={["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]} />
      </div>}
      <Ta n="note" l={<>Comentario <small>opcional</small></>} v={t.note} />
    </>,
    ok: "Guardar resultado", extra: editar,
    borrar: () => k.del("tasks", t.id, "Tarea"),
    guardar: (f) => {
      const loads = w ? (t.items || []).map((_: any, i: number) => f["load" + i] || "") : [];
      k.put("tasks", { ...t, done: f.result !== "missed", result: w ? f.result : "completed", doneAt: nowStamp(), rpe: w && f.result !== "missed" ? f.rpe : "", loads, note: f.note });
      k.toast(f.result === "missed" ? "Marcada como no realizada" : "Tarea completada");
    },
  });
}

// ===== Medidas y check-ins =====
export function metricForm(k: Kit, id: string) {
  const c = k.S.clients[id], l = (c.metrics || []).slice(-1)[0] || {};
  k.form({
    titulo: "Registrar medidas",
    cuerpo: <div className="f2">
      <Fld n="date" l="Fecha" v={today()} t="date" req />
      <Fld n="weight" l="Peso (kg)" v={l.weight} t="number" req x={{ step: 0.1 }} />
      <Fld n="fat" l="% grasa" v={l.fat} t="number" x={{ step: 0.1 }} />
      <Fld n="waist" l="Cintura (cm)" v={l.waist} t="number" x={{ step: 0.5 }} />
      <Fld n="hip" l="Cadera (cm)" v={l.hip} t="number" x={{ step: 0.5 }} />
    </div>,
    guardar: (f) => {
      const m = { date: f.date, weight: num(f.weight), fat: num(f.fat), waist: num(f.waist), hip: num(f.hip) };
      k.put("clients", { ...c, metrics: [...(c.metrics || []).filter((x: any) => x.date !== m.date), m] });
      k.toast("Medidas guardadas");
    },
  });
}
export function delMetric(k: Kit, id: string, date: string) {
  const c = k.S.clients[id];
  k.put("clients", { ...c, metrics: (c.metrics || []).filter((m: any) => m.date !== date) });
  k.toast("Medición eliminada", () => k.put("clients", c));
}
export function checkForm(k: Kit, id: string) {
  const c = k.S.clients[id];
  k.form({
    titulo: "Nuevo check-in",
    cuerpo: <>
      <div className="f2">
        <Fld n="date" l="Fecha" v={today()} t="date" />
        <Sel n="energy" l="Energía (1-5)" v="4" opts={["1", "2", "3", "4", "5"]} />
        <Fld n="adh" l="Adherencia al plan (%)" v="90" t="number" x={{ min: 0, max: 100 }} />
      </div>
      <Ta n="text" l="Comentarios y ajustes" req />
    </>,
    guardar: (f) => { k.put("clients", { ...c, checkins: [...(c.checkins || []), { id: uid(), ...f }] }); k.toast("Check-in guardado"); },
  });
}
export function delCheck(k: Kit, id: string, cid: string) {
  const c = k.S.clients[id];
  k.put("clients", { ...c, checkins: (c.checkins || []).filter((x: any) => x.id !== cid) });
  k.toast("Check-in eliminado", () => k.put("clients", c));
}

export const mesTitulo = (m: number, y: number) => MESL[m][0].toUpperCase() + MESL[m].slice(1) + " " + y;
export { Check, fd, isEx };
