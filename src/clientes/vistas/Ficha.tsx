"use client";
// Ficha de una clienta: una página por pestaña (planificación, información, nutrición, archivos, evolución, seguimiento).
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { addD, daysBetween, DL, fd, fdy, ini, MESL, mon, num, pd, today, TT, ds } from "../base";
import { siguientesDe, assignProgram, checkForm, clientForm, completeTask, delCheck, delMetric, metricForm, taskForm } from "../acciones";
import { apareceEl } from "../altas";
import { R, useKit, type Kit } from "../kit";
import { diaEn, MenuSoltar, type Modo } from "../MenuSoltar";
import { archivadoAlDuplicar, copiaTarea, duplicarPrograma, grupoPrograma, moverPrograma, porHacer } from "../mover";
import { uid } from "../datos";
import { ACAT, logros, Pregunta } from "../logros";
import { Pagina } from "../Marco";
import { duracion, fin, useProgramas } from "../programas";
import { FichaNutricion } from "../nutri/Ficha";
import { FotosProgreso } from "./FotosProgreso";
import { semanaDe, semanasLlamada } from "../seguimiento";
import { sellForm, payForm, TablaPagos, TarjetaBono } from "../negocio";
import { Icono, Pestanas, Sel, Who } from "../ui";
import { VideosCliente } from "@/pantallas/VideosCliente";
import "@/pantallas/pantallas.css";
import { ContratosPersona } from "@/productos/contratos/ContratosPersona";

export const PESTANAS: [string, string, string, string][] = [
  ["planificacion", "Planificación", "Entrenos, hábitos, métricas y mensajes en el calendario", "plan"],
  ["informacion", "Información", "Perfil, formularios, historial, plan y pagos", "info"],
  ["nutricion", "Nutrición", "Evaluación inicial, comidas y raciones, y sus menús", "food"],
  ["archivos", "Archivos", "Documentos y vídeos que ve tu cliente", "doc"],
  ["evolucion", "Evolución", "Medidas, panel de progreso, logros y cumplimiento", "chart"],
  ["seguimiento", "Seguimiento", "Check-ins y notas de cada revisión", "chat"],
];

// ===== Planificación =====
/** Lo que se está arrastrando en el calendario: una tarea o un programa entero, y el día desde el que se cogió. */
type Arrastre = { tipo: "tarea" | "programa"; id: string; desde: string };
type Soltado = { a: Arrastre; dia: string; x: number; y: number; modo: Modo };

function Planificacion({ k, c }: { k: Kit; c: any }) {
  const { ui, setUi, d } = k;
  const [arr, setArr] = useState<Arrastre | null>(null);
  const [sobre, setSobre] = useState("");
  const [soltado, setSoltado] = useState<Soltado | null>(null);
  const espera = useRef(0);
  const id = c.id, base = new Date();
  base.setDate(1); base.setMonth(base.getMonth() + ui.calM);
  const y = base.getFullYear(), m = base.getMonth();
  const first = ds(base), last = ds(new Date(y, m + 1, 0));
  let ts = d.tasksOf(id);
  if (ui.calF) ts = ts.filter((t) => t.type === ui.calF);
  const inM = ts.filter((t) => t.date >= first && t.date <= last);
  const done = inM.filter((t) => t.done).length, pending = inM.filter((t) => !t.done && t.date <= today()).length;
  const coger = (tipo: Arrastre["tipo"], xid: string) => (e: React.DragEvent) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/fpm-cal", xid);
    setArr({ tipo, id: xid, desde: diaEn(e) });
  };
  // Programas con algo pendiente: se pueden mover. Los acabados, solo duplicar.
  const movibles = new Set(d.tasksOf(id).filter((t) => t.programId && porHacer(t)).map(grupoPrograma));
  const acabar = () => { setArr(null); setSobre(""); espera.current = 0; };
  const soltar = (e: React.DragEvent) => {
    const a = arr, dia = diaEn(e);
    acabar();
    if (a && a.desde && dia && dia !== a.desde) setSoltado({ a, dia, x: e.clientX, y: e.clientY, modo: a.tipo === "programa" && !movibles.has(a.id) ? "duplicar" : "mover" });
  };
  const aplicar = (modo: Modo) => {
    if (!soltado) return;
    const { a, dia } = soltado, n = daysBetween(a.desde, dia);
    setSoltado(null);
    const antes: { id: string; date: string }[] = [], ficha = k.S.clients[id], archivo = ficha?.archiveOn;
    const fechar = (xs: { id: string; date: string }[]) => xs.forEach((x) => { const t = k.S.tasks[x.id]; if (t) k.put("tasks", { ...t, date: x.date }, true); });
    const archivar = (f: any) => k.put("clients", { ...k.S.clients[id], archiveOn: f }, true);
    if (modo === "duplicar") {
      const t = k.S.tasks[a.id];
      const copias = a.tipo === "programa" ? duplicarPrograma(d.tasksOf(id), a.id, n, uid) : t ? [copiaTarea(t, uid(), addD(String(t.date), n))] : [];
      if (!copias.length) return;
      const arch = a.tipo === "programa" ? archivadoAlDuplicar(d.tasksOf(id), a.id, n, archivo as string | undefined) : null;
      copias.forEach((x) => k.put("tasks", x, true));
      if (arch) archivar(arch);
      k.pintar();
      k.toast(a.tipo === "programa" ? `Programa duplicado: ${copias.length} ${copias.length === 1 ? "tarea" : "tareas"}` : `«${t.title}» duplicada el ${fd(dia)}`, () => { copias.forEach((x) => k.del("tasks", x.id)); if (arch) { archivar(archivo); k.pintar(); } });
      return;
    }
    if (a.tipo === "tarea") {
      const t = k.S.tasks[a.id];
      if (!t) return;
      antes.push({ id: t.id, date: String(t.date) });
      fechar([{ id: t.id, date: addD(String(t.date), n) }]);
      k.pintar();
      k.toast(`«${t.title}» movida al ${fd(dia)}`, () => { fechar(antes); k.pintar(); });
      return;
    }
    const r = moverPrograma(d.tasksOf(id), a.id, n, archivo as string | undefined);
    if (!r.fechas.length) return;
    r.fechas.forEach((x) => antes.push({ id: x.id, date: String(k.S.tasks[x.id].date) }));
    fechar(r.fechas);
    if (r.archivarEl) archivar(r.archivarEl);
    // El programa que viene detrás se mueve los mismos días.
    const detras = siguientesDe(k, id).filter((x) => x.afterId === a.id);
    detras.forEach((x) => k.put("nexts", { ...x, date: addD(x.date, n) }, true));
    k.pintar();
    const dias = Math.abs(n) + (Math.abs(n) === 1 ? " día" : " días");
    k.toast(`Programa ${n > 0 ? "retrasado" : "adelantado"} ${dias}: ${r.fechas.length} ${r.fechas.length === 1 ? "tarea movida" : "tareas movidas"}`, () => { fechar(antes); if (r.archivarEl) archivar(archivo); detras.forEach((x) => k.put("nexts", x, true)); k.pintar(); });
  };
  // Con algo cogido, quedarse encima de las flechas pasa de mes.
  const pasarMes = (n: number) => ({
    onDragOver: () => {
      if (!arr) return;
      const ya = Date.now();
      if (!espera.current) espera.current = ya;
      else if (ya - espera.current > 700) { espera.current = ya; setSobre(""); setUi({ calM: ui.calM + n }); }
    },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) espera.current = 0; },
  });
  const chip = (t: any, extra?: React.CSSProperties, mover = false) => (
    <span key={t.id} className={`chip ${t.type} ${t.done ? "done" : ""} ${t.result === "missed" ? "missed" : ""} ${arr?.id === t.id ? "cogida" : ""}`} title={t.title + (t.result === "missed" ? " · no realizada" : t.done ? " · hecha" : "")} style={extra}
      draggable={mover} onDragStart={mover ? coger("tarea", t.id) : undefined} onDragEnd={mover ? acabar : undefined}
      onClick={(e) => { e.stopPropagation(); completeTask(k, t); }} role="button" tabIndex={0}>
      <Icono k={t.result === "missed" ? "x" : t.done ? "check" : TT[t.type]?.[1]} /><span className="chip-t">{t.title}</span>
    </span>
  );
  const head = <>
    <div className="row" style={{ marginBottom: 14 }}>
      <button className="ic" aria-label="Mes anterior" {...pasarMes(-1)} onClick={() => setUi({ calM: ui.calM - 1 })}><Icono k="left" /></button>
      <button className="ic" aria-label="Mes siguiente" {...pasarMes(1)} onClick={() => setUi({ calM: ui.calM + 1 })}><Icono k="right" /></button>
      <button onClick={() => setUi({ calM: 0 })}>Hoy</button>
      <div className="seg">{([["mes", "Mes"], ["lista", "Lista"]] as [string, string][]).map(([x, l]) => <button key={x} className={ui.calView === x ? "on" : ""} onClick={() => setUi({ calView: x })}>{l}</button>)}</div>
      <h2 style={{ margin: "0 10px" }}>{MESL[m][0].toUpperCase() + MESL[m].slice(1)} {y}</h2><span className="sp" />
      <select aria-label="Filtrar tareas" style={{ width: "auto", borderRadius: 999 }} value={ui.calF} onChange={(e) => setUi({ calF: e.target.value })}>
        <option value="">Todas las tareas</option>{Object.entries(TT).map(([x, [l]]) => <option key={x} value={x}>{l}</option>)}
      </select>
      <button onClick={() => assignProgram(k, [id])}><Icono k="grid" />Asignar programa</button>
      <button className="p" onClick={() => taskForm(k, id, today())}><Icono k="plus" />Tarea</button>
    </div>
    <div className="cal-res"><span><b>{done}</b> completadas</span><span className={pending ? "mal" : ""}><b>{pending}</b> sin completar hasta hoy</span><span><b>{inM.length - done - pending}</b> futuras</span></div>
    {siguientesDe(k, id).map((x) => <div key={x.id} className="cal-sig"><Icono k="grid" /><span>Después: <b>{k.S.programs[x.programId].name}</b>. {x.date < addD(today(), -7) ? `Tenía que empezar el ${fdy(x.date)}: asígnalo cuando toque.` : <>Empieza el {fdy(x.date)} y entra en su calendario el {fdy(apareceEl(x.date))}.</>}</span>
      {k.editor && <button className="s g" onClick={() => k.del("nexts", x.id, "Programa siguiente")}>Quitar</button>}</div>)}
  </>;
  if (ui.calView === "lista") {
    const ls = inM.slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    return <>{head}{ls.length ? <ul className="list">{ls.map((t) => (
      <li key={t.id}><b style={{ width: 70 }}>{fd(t.date)}</b>{chip(t, { maxWidth: "55%" })}<span className="grow muted">{t.programName || ""}</span>
        {t.done ? <span className="pill ok">Hecha{t.rpe ? " · RPE " + t.rpe : ""}</span> : <button className="s" onClick={() => completeTask(k, t)}>Abrir</button>}</li>
    ))}</ul> : <p className="muted">Sin tareas este mes.</p>}</>;
  }
  const start = mon(first);
  // Solo las semanas que tienen algún día de este mes (4, 5 o 6).
  const cells = [...Array(daysBetween(start, mon(last)) + 7)].map((_, i) => addD(start, i));
  const by: Record<string, any[]> = {};
  ts.forEach((t) => (by[t.date] = by[t.date] || []).push(t));
  // Barra gris del programa: desde su primera hasta su última tarea, cortada por semanas.
  const progs: Record<string, { a: string; b: string; prog: string; name: string }> = {};
  for (const t of d.tasksOf(id)) {
    const g = grupoPrograma(t);
    if (!t.programId || !g) continue;
    const r = progs[g] || (progs[g] = { a: t.date, b: t.date, prog: t.programId, name: k.S.programs[t.programId]?.name || String(t.programName || "Programa").replace(/ · semana \d+$/, "") });
    if (t.date < r.a) r.a = t.date;
    if (t.date > r.b) r.b = t.date;
  }
  const llam = new Set(semanasLlamada(c));
  const barras = (lunes: string) => {
    const dom = addD(lunes, 6);
    const sw = semanaDe(c, lunes);
    const extra = sw != null && llam.has(sw) ? [{ pid: "llamada", prog: "", ini0: 0, n: 7, txt: `Semana ${sw} · llamada de seguimiento`, llamada: true }] : [];
    return [...extra, ...Object.entries(progs).filter(([, r]) => r.a <= dom && r.b >= lunes).map(([pid, r]) => {
      const a = r.a > lunes ? r.a : lunes, b = r.b < dom ? r.b : dom;
      const ini0 = Math.round((pd(a).getTime() - pd(lunes).getTime()) / 864e5);
      const n = Math.round((pd(b).getTime() - pd(a).getTime()) / 864e5) + 1;
      const sem = Math.floor((pd(lunes).getTime() - pd(mon(r.a)).getTime()) / (7 * 864e5)) + 1;
      return { pid, prog: r.prog, ini0, n, txt: `${r.name} · semana ${sem}`, llamada: false };
    })];
  };
  // Días en los que caería lo que se arrastra (un programa ocupa varios; al duplicarlo cuenta también lo ya hecho).
  const act = arr ?? soltado?.a, hasta = arr ? sobre : soltado?.dia;
  const n = act?.desde && hasta ? daysBetween(act.desde, hasta) : 0;
  const delProg = act?.tipo === "programa" ? d.tasksOf(id).filter((t) => grupoPrograma(t) === act.id) : [];
  const pend = delProg.filter(porHacer), todo = !pend.length || (!arr && soltado?.modo === "duplicar");
  const dias = (todo ? delProg : pend).map((t) => String(t.date)).sort();
  const cae = (dd: string) => !!act && !!hasta && (act.tipo === "tarea" ? dd === hasta : !!dias.length && dd >= addD(dias[0], n) && dd <= addD(dias[dias.length - 1], n));
  return <>
    {head}
    <div className="cal"
      onDragOver={(e) => { if (!arr) return; const dia = diaEn(e); if (dia) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } if (dia !== sobre) setSobre(dia); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(""); }}
      onDrop={(e) => { if (!arr) return; e.preventDefault(); soltar(e); }}>
      {DL.map((x) => <div key={x} className="dh">{x}</div>)}
      {cells.map((dd, i) => {
        const l = (by[dd] || []).sort((a, b) => (a.type > b.type ? 1 : -1));
        const bs = barras(cells[i - (i % 7)]), col = i % 7;
        return (
          <div key={dd} data-dia={dd} className={`c ${cae(dd) ? "cae" : ""} ${dd.slice(0, 7) !== first.slice(0, 7) ? "out" : ""} ${dd === today() ? "td" : ""}`} onClick={() => taskForm(k, id, dd)}>
            <div className="n">{pd(dd).getDate()}</div>
            {bs.map((b) => b.ini0 === col
              ? b.llamada ? <span key={b.pid} className="cal-prog llamada" style={{ "--n": b.n } as React.CSSProperties} title={b.txt}><Icono k="video" />{b.txt}</span> : <Link key={b.pid} href={R.libreria("programas/" + b.prog)} className={`cal-prog ${arr?.id === b.pid ? "cogida" : ""}`} style={{ "--n": b.n } as React.CSSProperties} title={b.txt}
                draggable={k.editor} onDragStart={k.editor ? coger("programa", b.pid) : (e) => e.preventDefault()} onDragEnd={acabar} onClick={(e) => e.stopPropagation()}><Icono k="grid" />{b.txt}</Link>
              : <span key={b.pid} className="cal-prog-h" aria-hidden />)}
            {l.map((t) => chip(t, undefined, k.editor))}
          </div>
        );
      })}
    </div>
    <p className="note">Pulsa un día para añadir una tarea, o una tarea para completarla o editarla.{k.editor && " Arrastra una tarea o la barra gris de un programa a otro día para moverlo o duplicarlo."}</p>
    {soltado && <MenuSoltar key={soltado.dia + soltado.a.id} x={soltado.x} y={soltado.y} titulo={fd(soltado.dia)} soloDuplicar={soltado.a.tipo === "programa" && !movibles.has(soltado.a.id)}
      apuntar={(modo) => { if (modo !== soltado.modo) setSoltado({ ...soltado, modo }); }} elegir={aplicar} cerrar={() => setSoltado(null)} />}
  </>;
}

// ===== Información =====
function fillForm(k: Kit, c: any) {
  const fs = k.d.arr("forms");
  function Cuerpo() {
    const [fid, setFid] = useState(fs[0].id);
    return <><Sel n="fid" l="Formulario" v={fid} onChange={setFid} opts={fs.map((f) => [f.id, f.name] as [string, string])} />
      <div className="f">{(k.S.forms[fid]?.questions || []).map((q: any, i: number) => <Pregunta key={fid + i} q={q} i={i} />)}</div></>;
  }
  k.form({
    titulo: "Rellenar formulario", cuerpo: <Cuerpo />,
    guardar: (f) => {
      const fm = k.S.forms[f.fid];
      k.put("clients", { ...c, forms: [...(c.forms || []), { formId: fm.id, name: fm.name, date: today(), answers: fm.questions.map((q: any, i: number) => ({ q: q.q, a: ([] as string[]).concat(f["a" + i] || "").join(", ") })) }] });
      k.toast("Respuestas guardadas");
    },
  });
}
function sendForm(k: Kit, c: any) {
  const fs = k.d.arr("forms");
  k.form({
    titulo: "Enviar formulario a su app", ok: "Enviar",
    cuerpo: <><Sel n="fid" l="Formulario" v={fs[0].id} opts={fs.map((f) => [f.id, f.name] as [string, string])} /><p className="note">Le aparecerá en Inicio y en Más › Formularios hasta que lo rellene.</p></>,
    guardar: (f) => { k.put("clients", { ...c, formsReq: [...(c.formsReq || []).filter((r: any) => r.formId !== f.fid), { formId: f.fid, date: today() }] }); k.toast("Formulario enviado a la app"); },
  });
}

function Informacion({ k, c }: { k: Kit; c: any }) {
  const { S, d, ui, setUi } = k;
  const programas = useProgramas(k.empresaId).get(c.id) ?? [];
  const t = ui.ctab.info || "general";
  const id = c.id;
  let b: React.ReactNode = null;
  if (t === "general") b = (
    <div className="grid g2">
      {programas.length > 0 && <div className="card" style={{ gridColumn: "1 / -1" }}><h2>Programa</h2><ul className="list">{programas.map((p) => {
        const acaba = fin(p);
        return (
          <li key={p.id} style={{ alignItems: "flex-start" }}>
            <div className="grow"><b>{p.programa}</b>{p.estado === "devolucion" && <span className="pill bad" style={{ marginLeft: 8 }}>Devolución</span>}
              <div className="muted">{[duracion(p), p.inicio ? "empieza el " + fdy(p.inicio) : "sin fecha de inicio", acaba && `acaba el ${fdy(acaba)}${p.tiempo_extra ? " (sin el tiempo extra)" : ""}`, p.coach && "coach " + p.coach, "comprado el " + fdy(p.fecha)].filter(Boolean).join(" · ")}</div>
              {p.notas_coach && <p style={{ whiteSpace: "pre-wrap", margin: "8px 0 0" }}><b>Notas del closer</b><br />{p.notas_coach}</p>}</div>
            <Link className="s hbtn" href={"/crm/persona/" + p.persona_id}>Ver venta</Link>
          </li>);
      })}</ul></div>}
      <div className="card" style={{ gridColumn: "1 / -1" }}><h2>Contratos</h2><ContratosPersona eid={k.empresaId} cliente={c.id} nombre={c.name ?? ""} email={c.email} telefono={c.phone} planificador /></div>
      <div className="card"><h2>Datos personales</h2><table><tbody>
        {([["Email", c.email], ["Teléfono", c.phone], ["Objetivo", c.goal], ["Fecha de nacimiento", c.birth && fdy(c.birth)], ["Edad", c.age && c.age + " años"], ["Altura", c.height && c.height + " cm"],
          ["Sexo", c.sex === "m" ? "Mujer" : c.sex === "h" ? "Hombre" : ""], ["Alta", c.start && fdy(c.start)], ["Profesional", S.team[c.coachId]?.name || programas[0]?.coach || "Sin asignar"],
          ["Estado", ({ pausado: "Pausado", archivado: "Archivado" } as Record<string, string>)[c.status] || "Activo"]] as [string, any][]).map(([x, v]) => (
          <tr key={x}><td className="muted" style={{ width: "40%" }}>{x}</td><td>{v || "—"}</td></tr>))}
        <tr><td className="muted">Entrena con nosotros</td><td><label className="row" style={{ gap: 8, margin: 0, fontWeight: 500 }}><input type="checkbox" checked={!c.sinEntreno} disabled={!k.editor} style={{ width: 20, minHeight: 20 }}
          onChange={(e) => { k.put("clients", { ...c, sinEntreno: !e.target.checked }); k.toast(e.target.checked ? "Entrena con nosotros: cuenta en los OKR" : "No entrena con nosotros: no cuenta en los OKR de entrenos"); }} />{c.sinEntreno ? "No" : "Sí"}</label></td></tr>
      </tbody></table></div>
      <div className="card"><h2>Salud y observaciones</h2>
        <p><b>Alergias e intolerancias</b><br />{c.allergies || "Ninguna indicada"}</p>
        <p><b>Lesiones y datos clínicos</b><br />{c.clinical || "Ninguno indicado"}</p>
        <p style={{ whiteSpace: "pre-wrap" }}><b>Observaciones</b><br />{c.notes || "—"}</p>
        <button onClick={() => clientForm(k, c)}><Icono k="edit" />Editar datos</button></div>
    </div>
  );
  if (t === "formularios") {
    const fa = c.forms || [];
    const pend = (c.formsReq || []).filter((r: any) => S.forms[r.formId] && !fa.some((f: any) => f.formId === r.formId && f.date >= r.date));
    const hay = d.arr("forms").length > 0;
    b = <>
      {pend.length > 0 && <div className="card" style={{ marginBottom: 12 }}><b>Pendientes de rellenar en su app</b><ul className="list">{pend.map((r: any) => (
        <li key={r.formId}><b className="grow">{S.forms[r.formId].name}</b><span className="muted">Enviado el {fd(r.date)}</span>
          <button className="s g" onClick={() => { k.put("clients", { ...c, formsReq: (c.formsReq || []).filter((x: any) => x.formId !== r.formId) }); k.toast("Formulario retirado"); }}>Retirar</button></li>))}</ul></div>}
      <div className="row" style={{ marginBottom: 12 }}><span className="sp" />
        <button disabled={!hay} onClick={() => sendForm(k, c)}><Icono k="phone" />Enviar a su app</button>
        <button className="p" disabled={!hay} onClick={() => fillForm(k, c)}><Icono k="form" />Rellenar formulario</button></div>
      {!hay && <p className="muted">Crea un formulario en <Link href={R.libreria("formularios")}>Librería › Formularios</Link>.</p>}
      {fa.length ? fa.slice().reverse().map((f: any, i: number) => (
        <div key={i} className="card" style={{ marginBottom: 12 }}><div className="row" style={{ justifyContent: "space-between" }}><h3>{f.name}</h3><span className="muted">{fdy(f.date)}</span></div>
          {(f.answers || []).map((a: any, j: number) => <p key={j} style={{ margin: "8px 0" }}><b>{a.q}</b><br />{a.a || "—"}</p>)}</div>
      )) : <p className="muted">Sin formularios respondidos.</p>}
    </>;
  }
  if (t === "historial") {
    const h = d.tasksOf(id).filter((x) => x.done).sort((a, b) => ((a.doneAt || a.date) < (b.doneAt || b.date) ? 1 : -1));
    b = h.length ? <ul className="list">{h.slice(0, 60).map((x) => (
      <li key={x.id}><span className={"chip " + x.type} style={{ maxWidth: "50%" }}><Icono k={TT[x.type]?.[1]} />{x.title}</span><span className="grow muted">{x.note || ""}</span>
        {x.rpe && <span className="pill">RPE {x.rpe}</span>}<span className="muted">{x.doneAt || fd(x.date)}</span></li>))}</ul> : <p className="muted">Aún no ha completado tareas.</p>;
  }
  if (t === "plan") {
    const vs = d.arr("vouchers").filter((v) => v.clientId === id);
    const ps = d.arr("payments").filter((p) => p.clientId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
    b = <>
      <div className="row" style={{ marginBottom: 12 }}><span className="sp" />
        <button onClick={() => payForm(k, undefined, id)}><Icono k="receipt" />Nuevo comprobante</button>
        <button className="p" onClick={() => sellForm(k, id)}><Icono k="box" />Asignar producto</button></div>
      <h2>Bonos</h2>
      {vs.filter((v) => !v.archived).length ? <div className="grid g3" style={{ marginBottom: 18 }}>{vs.filter((v) => !v.archived).map((v) => <TarjetaBono key={v.id} k={k} v={v} />)}</div> : <p className="muted">Sin bonos.</p>}
      {vs.some((v) => v.archived) && <><h2>Historial de bonos</h2><div className="grid g3" style={{ marginBottom: 18 }}>{vs.filter((v) => v.archived).map((v) => <TarjetaBono key={v.id} k={k} v={v} />)}</div></>}
      <h2>Pagos</h2><TablaPagos k={k} ps={ps} conCliente={false} />
    </>;
  }
  return <>
    <Pestanas on={t} set={(x) => setUi({ ctab: { ...ui.ctab, info: x } })} tabs={[["general", "General"], ["formularios", "Formularios"], ["historial", "Historial"], ["plan", "Plan y productos"]]} />
    {b}
  </>;
}


// ===== Archivos =====
const docVisible = (x: any, c: any) => x.vis !== "tags" || (x.tags || []).some((t: string) => (c.tags || []).includes(t));
function Archivos({ k, c }: { k: Kit; c: any }) {
  const dcs = k.d.arr("docs").filter((x) => docVisible(x, c)), vs = k.d.arr("videos").filter((v) => docVisible(v, c));
  const ok = (u: string) => u && /^https:\/\//.test(u);
  return <>
    <p className="muted" style={{ marginTop: 0 }}>Lo que tu cliente ve en sus apartados de Documentos y Vídeos, según la visibilidad de cada elemento.</p>
    <h2>Documentos <sup>{dcs.length}</sup></h2>
    {dcs.length ? <ul className="list">{dcs.map((x) => <li key={x.id}><Icono k="doc" style={{ width: 22, height: 22, flex: "none" }} /><div className="grow"><b>{x.name}</b><div className="muted" style={{ fontSize: 13 }}>{x.desc || ""}</div></div>
      {ok(x.url) && <a href={x.url} target="_blank" rel="noopener noreferrer">Abrir</a>}</li>)}</ul> : <p className="muted">Ningún documento visible para este cliente.</p>}
    <h2>Vídeos <sup>{vs.length}</sup></h2>
    {vs.length ? <ul className="list">{vs.map((v) => <li key={v.id}><Icono k="video" style={{ width: 22, height: 22, flex: "none" }} /><b className="grow">{v.name}</b>
      {ok(v.url) && <a href={v.url} target="_blank" rel="noopener noreferrer">Ver</a>}</li>)}</ul> : <p className="muted">Ningún vídeo visible para este cliente.</p>}
  </>;
}

// ===== Evolución =====
function GraficaPeso({ ms }: { ms: any[] }) {
  const ref = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 220, L = 44, Rr = 14, T = 14, B = 28;
  const ws = ms.map((m) => +m.weight), mn = Math.min(...ws) - 1, mx = Math.max(...ws) + 1;
  const t0 = pd(ms[0].date).getTime(), t1 = pd(ms[ms.length - 1].date).getTime();
  const x = (dd: string) => L + ((pd(dd).getTime() - t0) / Math.max(1, t1 - t0)) * (W - L - Rr), y = (w: number) => T + ((mx - w) / (mx - mn)) * (H - T - B);
  const pts = ms.map((m) => [x(m.date), y(+m.weight)]);
  const step = Math.max(1, Math.ceil(ms.length / Math.max(2, Math.floor((W - L) / 70))));
  return (
    <svg ref={ref} className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolución del peso">
      {[mn, (mn + mx) / 2, mx].map((v) => Math.round(v * 10) / 10).map((v) => <g key={v}><line x1={L} x2={W - Rr} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--mut)">{v}</text></g>)}
      <path d={`M${pts[0][0]},${H - B}L${pts.map((p) => p.join(",")).join("L")}L${pts[pts.length - 1][0]},${H - B}Z`} fill="var(--y)" opacity=".35" />
      <path d={`M${pts.map((p) => p.join(",")).join("L")}`} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" />
      {pts.map((p, i) => <g key={i}><circle cx={p[0]} cy={p[1]} r="4.5" fill="var(--y)" stroke="var(--ink)" strokeWidth="2"><title>{fd(ms[i].date)}: {ms[i].weight} kg</title></circle>
        {(i % step === 0 || i === pts.length - 1) && <text x={p[0]} y={H - 8} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} fontSize="12" fill="var(--mut)">{fd(ms[i].date)}</text>}</g>)}
    </svg>
  );
}

function Evolucion({ k, c }: { k: Kit; c: any }) {
  const { d, ui, setUi } = k;
  const t = ui.ctab.evol || "panel";
  const id = c.id;
  const tabs = <Pestanas on={t} set={(x) => setUi({ ctab: { ...ui.ctab, evol: x } })}
    tabs={[["panel", "Panel de progreso"], ["corporal", "Evolución corporal"], ["fotos", "Imágenes de progreso"], ["cumplimiento", "Cumplimiento"], ["logros", "Logros"]]} />;
  if (t === "corporal") {
    const ms = (c.metrics || []).slice().sort((a: any, b: any) => (a.date < b.date ? -1 : 1));
    return <>{tabs}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ justifyContent: "space-between" }}><h2 style={{ margin: 0 }}>Peso corporal</h2><button className="p" onClick={() => metricForm(k, id)}><Icono k="plus" />Registrar medidas</button></div>
        {ms.filter((m: any) => m.weight != null).length > 1 ? <GraficaPeso ms={ms.filter((m: any) => m.weight != null)} /> : <p className="muted">Registra al menos dos mediciones para ver la gráfica.</p>}
      </div>
      {ms.length > 0 && <div className="scroll"><table className="stack"><thead><tr><th>Fecha</th><th>Peso (kg)</th><th>% grasa</th><th>Cintura (cm)</th><th>Cadera (cm)</th><th></th></tr></thead>
        <tbody>{ms.slice().reverse().map((m: any) => <tr key={m.date}><td>{fdy(m.date)}</td><td>{m.weight ?? "—"}</td><td>{m.fat ?? "—"}</td><td>{m.waist ?? "—"}</td><td>{m.hip ?? "—"}</td>
          <td><button className="s g" onClick={() => delMetric(k, id, m.date)}>Borrar</button></td></tr>)}</tbody></table></div>}
    </>;
  }
  if (t === "fotos") return <>{tabs}<FotosProgreso k={k} c={c} /></>;
  if (t === "cumplimiento") {
    const wk = [...Array(8)].map((_, i) => {
      const s = addD(mon(today()), -7 * (7 - i)), e = addD(s, 6);
      const ts = d.tasksOf(id).filter((x) => x.date >= s && x.date <= e && x.date <= today());
      return [s, ts.length ? Math.round((ts.filter((x) => x.done).length / ts.length) * 100) : null] as [string, number | null];
    });
    const byT = Object.keys(TT).map((x) => {
      const ts = d.tasksOf(id).filter((y) => y.type === x && y.date <= today() && y.date >= addD(today(), -30));
      return [TT[x][0], ts.length ? Math.round((ts.filter((y) => y.done).length / ts.length) * 100) : null] as [string, number | null];
    }).filter((x) => x[1] != null);
    return <>{tabs}<div className="grid g2">
      <div className="card"><h2>Por semana</h2>{wk.map(([s, v]) => <div key={s} className="bar"><span>{fd(s)}</span><div><i style={{ width: (v || 0) + "%" }} /></div><b>{v == null ? "—" : v + "%"}</b></div>)}
        <p className="note">Tareas completadas sobre las programadas hasta hoy.</p></div>
      <div className="card"><h2>Por tipo de tarea (30 días)</h2>{byT.length ? byT.map(([l, v]) => <div key={l} className="bar"><span>{l}</span><div><i style={{ width: v + "%", background: "var(--ink)" }} /></div><b>{v}%</b></div>)
        : <p className="muted">Sin tareas en los últimos 30 días.</p>}</div>
    </div></>;
  }
  if (t === "logros") {
    const Lg = logros(d);
    const L = Lg.achList().map((x) => ({ ...x, st: Lg.achState(x, c) }));
    const got = L.filter((x) => x.st.ok).length;
    return <>{tabs}
      <p className="muted" style={{ marginTop: 0 }}>{got} de {L.length} logros conseguidos.</p>
      <div className="grid g3">{L.map((x) => (
        <div key={x.id} className={"card " + (x.st.ok ? "kpi y" : "")} style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className={"badge " + (x.st.ok ? "on" : "")}><Icono k={ACAT[x.cat]?.[1] || "trophy"} /></span>
          <div className="grow"><b style={{ fontSize: 15 }}>{x.name}</b><span style={{ display: "block", fontSize: 13 }} className={x.st.ok ? "" : "muted"}>{Lg.achCond(x)}</span>
            {x.st.ok ? <span style={{ fontSize: 13, fontWeight: 700 }}>Conseguido</span> : <span className="meter" style={{ marginTop: 6 }}><i style={{ width: Math.round(x.st.p * 100) + "%" }} /></span>}</div>
        </div>))}</div>
      <p className="note">Los logros se calculan con la actividad del cliente. Créalos o edítalos en <Link href={R.libreria("logros")}>Librería › Logros</Link>.</p>
    </>;
  }
  // Panel de progreso
  const days = ({ semana: 7, mes: 30, "3m": 90, anio: 365 } as Record<string, number>)[ui.per];
  const from = addD(today(), -days + 1);
  const ws = d.tasksOf(id).filter((x) => x.type === "workout" && x.done && x.date >= from && x.date <= today());
  const rp = ws.map((x) => num(x.rpe)).filter((x) => x) as number[];
  const rpe = rp.length ? rp.reduce((a, b) => a + b, 0) / rp.length : 0;
  const vs = ws.flatMap(d.volumeOf);
  const pr = vs.reduce((a, v) => (v.kg > a.kg ? v : a), { kg: 0 } as any);
  const byM: Record<string, number> = {};
  vs.forEach((v) => (byM[v.muscle] = (byM[v.muscle] || 0) + v.vol));
  const mm = Object.entries(byM).sort((a, b) => b[1] - a[1]), mxm = Math.max(1, ...mm.map((x) => x[1]));
  const byE: Record<string, number> = {};
  vs.forEach((v) => (byE[v.ex] = (byE[v.ex] || 0) + v.vol));
  const ee = Object.entries(byE).sort((a, b) => b[1] - a[1]).slice(0, 6), mxe = Math.max(1, ...ee.map((x) => x[1]));
  return <>{tabs}
    <div className="row" style={{ marginBottom: 14 }}>
      <div className="seg">{([["semana", "Semana"], ["mes", "Mes"], ["3m", "3 meses"], ["anio", "Año"]] as [string, string][]).map(([x, l]) => <button key={x} className={ui.per === x ? "on" : ""} onClick={() => setUi({ per: x })}>{l}</button>)}</div>
      <span className="muted">{ws.length} entrenos completados en el periodo</span>
    </div>
    <div className="grid g2">
      <div className="card"><div className="who"><Icono k="fire" style={{ width: 26, height: 26 }} /><div><b>RPE medio</b><small>Intensidad media del entrenamiento en el periodo</small></div></div>
        <div className="big" style={{ marginTop: 14 }}>{rpe.toFixed(1).replace(".", ",")}<small>/ 10</small></div>
        <div className="squares">{[...Array(10)].map((_, i) => <i key={i} className={i < Math.round(rpe) ? "on" : ""} />)}</div><span className="muted">Esfuerzo percibido medio</span></div>
      <div className="card"><div className="who"><Icono k="trophy" style={{ width: 26, height: 26 }} /><div><b>Récord personal</b><small>La mayor carga registrada en el periodo</small></div></div>
        <div className="big" style={{ marginTop: 14 }}>{String(pr.kg || 0).replace(".", ",")}<small>kg</small></div><p className="muted">{pr.ex ? d.exName(pr.ex) : "Sin cargas registradas"}</p></div>
      <div className="card"><div className="who"><Icono k="dumb" style={{ width: 26, height: 26 }} /><div><b>Volumen por ejercicio</b><small>Series × repeticiones × kg en el periodo</small></div></div>
        <div style={{ marginTop: 14 }}>{ee.length ? ee.map(([e, v]) => <div key={e} className="bar" style={{ gridTemplateColumns: "minmax(0,11em) minmax(0,1fr) 80px" }}><span>{d.exName(e)}</span><div><i style={{ width: (v / mxe) * 100 + "%" }} /></div><b>{Math.round(v).toLocaleString("es-ES")} kg</b></div>)
          : <p className="muted">Sin datos de volumen.</p>}</div></div>
      <div className="card"><div className="who"><Icono k="chart" style={{ width: 26, height: 26 }} /><div><b>Volumen por grupo muscular</b><small>Total levantado por grupo en el periodo</small></div></div>
        <div style={{ marginTop: 14 }}>{mm.length ? mm.map(([x, v]) => <div key={x} className="bar" style={{ gridTemplateColumns: "minmax(0,7em) minmax(0,1fr) 80px" }}><span>{x}</span><div><i style={{ width: (v / mxm) * 100 + "%", background: "var(--ink)" }} /></div><b>{Math.round(v).toLocaleString("es-ES")} kg</b></div>)
          : <p className="muted">Sin datos de volumen.</p>}</div></div>
    </div>
  </>;
}

// ===== Seguimiento =====
function Seguimiento({ k, c }: { k: Kit; c: any }) {
  const ck = (c.checkins || []).slice().sort((a: any, b: any) => (a.date < b.date ? 1 : -1));
  return <>
    <VideosCliente clienteId={c.id} />
    <div className="row" style={{ marginBottom: 12 }}><p className="muted grow" style={{ margin: 0 }}>Revisiones con tu cliente: sensaciones, adherencia y ajustes.</p>
      <button className="p" onClick={() => checkForm(k, c.id)}><Icono k="plus" />Nuevo check-in</button></div>
    {ck.length ? <ul className="list">{ck.map((x: any) => (
      <li key={x.id} style={{ alignItems: "flex-start" }}>
        <div style={{ width: 80, flex: "none" }}><b>{fd(x.date)}</b><div className="muted">{pd(x.date).getFullYear()}</div></div>
        <div className="grow">{(x.energy || x.adh) && <div className="row" style={{ marginBottom: 4 }}>{x.energy && <span className="pill y">Energía {x.energy}/5</span>}{x.adh && <span className="pill">Adherencia {x.adh}%</span>}</div>}
          <div style={{ whiteSpace: "pre-wrap" }}>{x.text}</div></div>
        <button className="s g" onClick={() => delCheck(k, c.id, x.id)}>Borrar</button>
      </li>))}</ul> : <p className="muted">Sin check-ins todavía.</p>}
  </>;
}

export default function Ficha({ id, pestana }: { id: string; pestana: string }) {
  const k = useKit();
  const c = k.S.clients[id];
  const tab = PESTANAS.some((p) => p[0] === pestana) ? pestana : "planificacion";
  const migas = <>
    <Link href={R.lista}><Icono k="users" style={{ width: 18, height: 18 }} /></Link><Link href={R.lista}>Clientes</Link><span className="sep">/</span>
    <Link href={R.lista}>Mis clientes</Link><span className="sep">/</span>
    <span className="who"><span className="av y" style={{ width: 26, height: 26, fontSize: 11 }}>{ini(c?.name)}</span><b>{c?.name || "Cliente"}</b></span>
  </>;
  const lateral = PESTANAS.map(([x, l, dd, ic]) => [R.ficha(id, x), l, dd, ic, x === tab] as [string, string, string, string, boolean]);
  if (!c) return <Pagina migas={migas}><h1>Cliente no encontrado</h1><p><Link href={R.lista}>Volver a clientes</Link></p></Pagina>;
  const [estado, cls] = k.d.planState(c);
  const Vista = { planificacion: Planificacion, informacion: Informacion, nutricion: FichaNutricion, archivos: Archivos, evolucion: Evolucion, seguimiento: Seguimiento }[tab]!;
  return (
    <Pagina migas={migas} lateral={lateral}>
      <div className="head">
        <div className="who"><span className="av y" style={{ width: 52, height: 52, fontSize: 18 }}>{ini(c.name)}</span>
          <div><h1>{c.name}</h1><div className="row" style={{ marginTop: 4 }}>{(c.tags || []).map((t: string) => <span key={t} className="pill">{t}</span>)}<span className={"pill " + cls}>{estado}</span><span className="muted">{c.goal || ""}</span></div></div></div>
        <div className="row"><Link className="s hbtn" href={R.app(id)}><Icono k="phone" />Ver como cliente</Link><button onClick={() => clientForm(k, c)}><Icono k="edit" />Editar</button></div>
      </div>
      <Vista k={k} c={c} />
    </Pagina>
  );
}
export { Who };
