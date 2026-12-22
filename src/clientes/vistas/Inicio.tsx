"use client";
// Página de inicio del módulo Clientes: accesos rápidos, cumplimiento medio, tareas sin completar desde hace 2 días
// y clientas a las que les falta programar la semana que viene (entreno, pasos, fotos de comida).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { nuevoPrograma, nuevoWorkout } from "./libreria/Entreno";
import { nuevoPlan } from "./libreria/Nutricion";
import { sessionForm } from "./Agenda";
import Link from "next/link";
import { addD, DIA, fd, ini, MESL, mon, today, TT, daysBetween } from "../base";
import { clientForm } from "../acciones";
import { parts } from "../dominio";
import { R, useKit, type Kit } from "../kit";
import { Pagina } from "../Marco";
import { Icono } from "../ui";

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

/** Tipos que hace la clienta en la app (los mensajes programados y recordatorios no cuentan como «sin completar»). */
const DE_CLIENTA = new Set(["workout", "cardio", "habito", "metricas", "foto", "formulario", "video", "documento"]);
/** Lo que se suele programar cada semana: entreno, pasos y fotos de comida. */
const BLOQUES: [string, (x: any) => boolean][] = [
  ["entreno", (x) => x.type === "workout" || x.type === "cardio"],
  ["pasos", (x) => /paso/i.test(x.title || "")],
  ["fotos de comida", (x) => /comida|plato/i.test(x.title || "")],
];

export default function Inicio() {
  const k = useKit();
  const { d } = k;
  const cl = d.arr("clients"), act = cl.filter((c) => c.status !== "archivado" && c.status !== "pausado");
  const t = today();
  const quick: [string, string, () => void][] = [
    ["users", "Añade un cliente", () => clientForm(k)],
    ["bolt", "Crea un workout", () => nuevoWorkout(k)],
    ["grid", "Crea un programa", () => nuevoPrograma(k)],
    ["bowl", "Crea un plan nutricional", () => nuevoPlan(k, "diario")],
    ["cal", "Agenda una sesión", () => sessionForm(k)],
  ];
  // Tareas de hace 2 días o más (hasta 2 semanas atrás) sin completar, por clienta.
  const hace2 = addD(t, -2), hace14 = addD(t, -14);
  const sinHacer = act.map((c) => ({ c, xs: d.tasksOf(c.id).filter((x: any) => !x.done && DE_CLIENTA.has(x.type) && x.date <= hace2 && x.date >= hace14)
    .sort((a: any, b: any) => (a.date < b.date ? -1 : 1)) })).filter((x) => x.xs.length).sort((a, b) => b.xs.length - a.xs.length);
  // La semana que viene: qué le falta por programar (entreno siempre; pasos y fotos de comida si los ha tenido el último mes).
  const nw = addD(mon(t), 7), nw2 = addD(nw, 7), mes = addD(mon(t), -28);
  const falta = act.map((c) => {
    const ts = d.tasksOf(c.id);
    const sig = ts.filter((x: any) => x.date >= nw && x.date < nw2), antes = ts.filter((x: any) => x.date >= mes && x.date < nw);
    const f = BLOQUES.filter(([n, es]) => !sig.some(es) && (n === "entreno" || antes.some(es))).map(([n]) => n);
    return { c, f, nada: !sig.length };
  }).filter((x) => x.f.length);
  const comp = act.map((c) => d.compliance(c.id)).filter((x) => x != null) as number[];
  const now = new Date();
  return (
    <Pagina>
      <div className="head"><div><h1>Hola de nuevo</h1>
        <p className="muted" style={{ margin: "4px 0 0" }}>{DIA[now.getDay()]} {now.getDate()} de {MESL[now.getMonth()]} · {act.length} clientes activos</p></div></div>
      {!cl.length ? <Vacio k={k} /> : <>
        <div className="quick">{quick.map(([ic, l, fn]) => <button key={l} onClick={fn}><Icono k={ic} /><span>{l}</span></button>)}</div>
        <div style={{ marginBottom: 16 }}>
          <div className="card kpi" style={{ maxWidth: 300 }}><b>{comp.length ? Math.round(comp.reduce((a, b) => a + b, 0) / comp.length) + "%" : "—"}</b><span>Cumplimiento medio (30 días)</span></div>
        </div>
        <div className="grid g2">
          <div className="card">
            <h2>Sin completar hace 2 días o más <span className="ini-n">{sinHacer.length}</span></h2>
            {sinHacer.length ? <ul className="ini-l">{sinHacer.map(({ c, xs }) => (
              <li key={c.id}><Fila c={c} href={R.ficha(c.id)}
                l1={<><b>{c.name}</b> · {xs.length === 1 ? xs[0].title : `${xs.length} tareas: ${xs.slice(0, 3).map((x: any) => x.title).join(", ")}${xs.length > 3 ? "…" : ""}`}</>}
                l2={<><Tipo t={xs[0].type} /><Cuando f={xs[0].date} /></>}
                fin={<span className="ini-dias">{daysBetween(xs[0].date, t)} días</span>} /></li>
            ))}</ul> : <p className="muted">Todas tus clientas van al día.</p>}
          </div>
          <div className="card">
            <h2>Falta programar la semana que viene <span className="ini-n">{falta.length}</span></h2>
            <p className="muted" style={{ margin: "0 0 6px" }}>Semana del {fd(nw)} al {fd(addD(nw, 6))}</p>
            {falta.length ? <ul className="ini-l">{falta.map(({ c, f, nada }) => (
              <li key={c.id}><Fila c={c} href={R.ficha(c.id, "planificacion")}
                l1={<><b>{c.name}</b> {nada ? "no tiene nada programado" : "sin " + f.join(", ")}</>}
                l2={nada ? <span>Falta: {f.join(", ")}</span> : undefined}
                fin={<span className="ini-dias n">Programar</span>} /></li>
            ))}</ul> : <p className="muted">Todas tienen la semana que viene programada.</p>}
          </div>
        </div>
      </>}
    </Pagina>
  );
}

/** Fila de la portada al estilo limpio: avatar, una línea de texto recortada y debajo etiqueta, día y hora. */
function Fila({ c, href, l1, l2, fin }: { c?: any; href: string; l1: React.ReactNode; l2?: React.ReactNode; fin?: React.ReactNode }) {
  return (
    <Link className="ini-f" href={href}>
      <span className={"av " + (c ? "y" : "")}>{ini(c?.name)}</span>
      <span className="ini-t"><span className="ini-1">{l1}</span>{l2 && <span className="ini-2">{l2}</span>}</span>
      {fin}
    </Link>
  );
}

function Tipo({ t }: { t: string }) {
  return <span className={"ini-tipo " + t}><Icono k={TT[t]?.[1]} />{TT[t]?.[0] || t}</span>;
}

/** «Hoy», «Ayer», «Mañana» o la fecha corta, y la hora si la hay. */
function Cuando({ f }: { f: string }) {
  const dia = f.slice(0, 10), hora = f.slice(11, 16), t = today();
  const txt = dia === t ? "Hoy" : dia === addD(t, -1) ? "Ayer" : dia === addD(t, 1) ? "Mañana" : fd(dia);
  return <><span><Icono k="cal" />{txt}</span>{hora && <span><Icono k="clock" />{hora}</span>}</>;
}
