"use client";
// Página de inicio del módulo Clientes: accesos rápidos, cifras, actividad, agenda de hoy y próximas tareas.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { nuevoPrograma, nuevoWorkout } from "./libreria/Entreno";
import { nuevoPlan } from "./libreria/Nutricion";
import { sessionForm } from "./Agenda";
import Link from "next/link";
import { addD, DIA, eur, fd, MESL, mon, today, TT, daysBetween } from "../base";
import { clientForm } from "../acciones";
import { parts } from "../dominio";
import { R, useKit, type Kit } from "../kit";
import { Pagina } from "../Marco";
import { Icono, Who } from "../ui";

export function Vacio({ k }: { k: Kit }) {
  return (
    <div className="empty">
      <h2>Empieza con tu primer cliente</h2>
      <p>Añade clientes, planifica sus entrenos y hábitos en el calendario y organiza tu agenda desde un solo sitio.</p>
      <div className="row" style={{ justifyContent: "center" }}><button className="p" onClick={() => clientForm(k)}><Icono k="plus" />Añadir cliente</button></div>
    </div>
  );
}

export function SesionFila({ k, s }: { k: Kit; s: any }) {
  const ps = parts(s);
  return (
    <li>
      <span className="dot" style={{ background: k.d.sesColor(s) }} /><b style={{ width: 50 }}>{s.time}</b>
      <div className="grow"><b style={{ fontWeight: 600 }}>{k.d.sesName(s)}</b>
        <div className="muted">{s.date !== today() ? fd(s.date) + " · " : ""}{ps.map(k.d.cname).join(", ") || "Sin participantes"} · {s.mode || "Presencial"}</div></div>
      {s.done ? <span className="pill ok">Hecha</span> : <button className="s" onClick={() => k.put("sessions", { ...s, done: true })}>Hecha</button>}
    </li>
  );
}

export default function Inicio() {
  const k = useKit();
  const { d, S } = k;
  const cl = d.arr("clients"), act = cl.filter((c) => c.status !== "archivado" && c.status !== "pausado");
  const t = today();
  const quick: [string, string, () => void][] = [
    ["users", "Añade un cliente", () => clientForm(k)],
    ["bolt", "Crea un workout", () => nuevoWorkout(k)],
    ["grid", "Crea un programa", () => nuevoPrograma(k)],
    ["bowl", "Crea un plan nutricional", () => nuevoPlan(k, "diario")],
    ["cal", "Agenda una sesión", () => sessionForm(k)],
  ];
  const recent = d.arr("tasks").filter((x) => x.done && x.doneAt).sort((a, b) => (a.doneAt < b.doneAt ? 1 : -1)).slice(0, 8);
  const idle = act.map((c) => ({ c, f: d.tasksOf(c.id).filter((x) => x.date >= t).length, l: d.lastTask(c.id) })).filter((x) => !x.f).sort((a, b) => (a.l < b.l ? -1 : 1)).slice(0, 8);
  const up = d.arr("tasks").filter((x) => !x.done && x.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1));
  const nw = addD(mon(t), 7), nw2 = addD(nw, 7);
  const todayS = d.arr("sessions").filter((s) => s.date === t).sort((a, b) => ((a.time || "") < (b.time || "") ? -1 : 1));
  const now = new Date();
  const pend = d.arr("payments").filter((p) => !p.paid);
  const comp = act.map((c) => d.compliance(c.id)).filter((x) => x != null) as number[];
  return (
    <Pagina>
      <div className="head"><div><h1>Hola de nuevo</h1>
        <p className="muted" style={{ margin: "4px 0 0" }}>{DIA[now.getDay()]} {now.getDate()} de {MESL[now.getMonth()]} · {todayS.length} {todayS.length === 1 ? "sesión" : "sesiones"} hoy · {act.length} clientes activos</p></div></div>
      {!cl.length ? <Vacio k={k} /> : <>
        <div className="quick">{quick.map(([ic, l, fn]) => <button key={l} onClick={fn}><Icono k={ic} /><span>{l}</span></button>)}</div>
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <div className="card kpi"><b>{act.length}</b><span>Clientes activos</span></div>
          <div className="card kpi"><b>{d.arr("tasks").filter((x) => x.done && x.doneAt && x.doneAt.slice(0, 10) >= addD(t, -6)).length}</b><span>Tareas completadas en 7 días</span></div>
          <div className="card kpi"><b>{comp.length ? Math.round(comp.reduce((a, b) => a + b, 0) / comp.length) + "%" : "—"}</b><span>Cumplimiento medio (30 días)</span></div>
          <div className={"card kpi " + (pend.length ? "y" : "")}><b>{eur(pend.reduce((a, p) => a + (+p.amount || 0), 0))}</b><span>Pendiente de cobro ({pend.length})</span></div>
        </div>
        <div className="grid g2">
          <div className="card">
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}><h2 style={{ margin: 0 }}>Actividad de tus clientes</h2></div>
            {recent.length ? <ul className="list">{recent.map((x) => (
              <li key={x.id}><Who c={S.clients[x.clientId]} href={R.ficha(x.clientId)} />
                <div className="grow"><b style={{ fontWeight: 600 }}>{x.title}</b><div className="muted">{TT[x.type]?.[0] || ""} · {fd(x.doneAt.slice(0, 10))} {x.doneAt.slice(11)}{x.rpe ? " · RPE " + x.rpe : ""}</div></div>
                <span className="pill ok"><Icono k="check" style={{ width: 14, height: 14 }} />Hecha</span></li>
            ))}</ul> : <p className="muted">Cuando tus clientes completen tareas aparecerán aquí.</p>}
          </div>
          <div className="card">
            <h2>Hoy en la agenda</h2>
            {todayS.length ? <ul className="list">{todayS.map((s) => <SesionFila key={s.id} k={k} s={s} />)}</ul> : <p className="muted">Sin sesiones hoy.</p>}
            <h2 style={{ marginTop: 18 }}>Clientes sin tareas futuras</h2>
            {idle.length ? <ul className="list">{idle.map((x) => (
              <li key={x.c.id}><Who c={x.c} /><div className="grow muted">{x.l ? "lleva sin tareas desde hace " + daysBetween(x.l, t) + " días" : "nunca ha tenido tareas"}</div>
                <Link className="s hbtn" href={R.ficha(x.c.id)}>Planificar</Link></li>
            ))}</ul> : <p className="muted">Todos tus clientes activos tienen tareas programadas.</p>}
          </div>
          <div className="card">
            <h2>Próximas tareas</h2>
            {([["Esta semana", up.filter((x) => x.date < nw)], ["La semana que viene", up.filter((x) => x.date >= nw && x.date < nw2)], ["Más adelante", up.filter((x) => x.date >= nw2)]] as [string, any[]][]).map(([l, xs]) => (
              <div key={l}>
                <h3 style={{ marginTop: 10 }}>{l} <span className="muted">({xs.length})</span></h3>
                {xs.length ? <ul className="list">{xs.slice(0, 4).map((x) => (
                  <li key={x.id}><span className={"chip " + x.type} style={{ maxWidth: "46%" }}><Icono k={TT[x.type]?.[1]} />{x.title}</span>
                    <Link className="grow muted" href={R.ficha(x.clientId)} style={{ textDecoration: "none" }}>{d.cname(x.clientId)}</Link><span className="muted">{fd(x.date)}</span></li>
                ))}</ul> : <p className="muted" style={{ margin: "4px 0" }}>Nada programado.</p>}
              </div>
            ))}
          </div>
          <div className="card">
            <h2>Cobros pendientes</h2>
            {pend.length ? <ul className="list">{pend.slice(0, 6).map((p) => (
              <li key={p.id}><Who c={S.clients[p.clientId]} sub={p.concept + " · " + fd(p.date)} /><span className="grow" /><b>{eur(p.amount)}</b>
                <button className="s" onClick={() => { k.put("payments", { ...p, paid: true }); k.toast("Marcado como cobrado", () => k.put("payments", p)); }}>Cobrado</button></li>
            ))}</ul> : <p className="muted">Todo cobrado.</p>}
          </div>
        </div>
      </>}
    </Pagina>
  );
}
