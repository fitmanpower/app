"use client";
// Pantallas de la app de la clienta: inicio, nutrición, reservas, evolución, más, cada tarea,
// cada apartado de «Más» y los formularios. Lo que se marca aquí se guarda como si lo hiciera ella.
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useEffect, useState } from "react";
import { addD, DIA, DL, eur, fd, fdy, ini, MESL, mon, nowStamp, num, pad, pd, today, TT } from "../../base";
import { uid } from "../../datos";
import { cardioTxt, exCount, isEx, pace, parts, repsN, vOk } from "../../dominio";
import { placeProgram } from "../../acciones";
import { useKit, type Kit } from "../../kit";
import { ACAT, logros, Pregunta } from "../../logros";
import { freqTxt, vLog } from "../../negocio";
import { nut, PlanVista } from "../../nutricion";
import { Icono } from "../../ui";
import { Miniatura } from "../../Miniatura";
import { huecos } from "../Agenda";
import { docVisible } from "../libreria/Contenido";
import { listaCompra } from "../libreria/Nutricion";
import { APT, RA, Telefono, useCapa } from "./Telefono";

const firstN = (c: any) => String(c?.name || "").split(" ")[0];
const tState = (t: any) => (t.done ? (t.result === "partial" ? "Parcial" : "Completado") : t.result === "missed" ? "No realizado" : "Pendiente");
const ico16 = { width: 16, height: 16, verticalAlign: -3 } as const;

function thumb(file: File, max = 720): Promise<string | null> {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.width, im.height));
        const cv = document.createElement("canvas");
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        cv.getContext("2d")!.drawImage(im, 0, 0, cv.width, cv.height);
        res(cv.toDataURL("image/jpeg", 0.7));
      };
      im.onerror = () => res(null);
      im.src = String(r.result);
    };
    r.onerror = () => res(null);
    r.readAsDataURL(file);
  });
}

const pendientesForm = (k: Kit, c: any) => (c.formsReq || []).filter((r: any) => k.S.forms[r.formId] && !(c.forms || []).some((f: any) => f.formId === r.formId && f.date >= r.date));
function formInicial(k: Kit, c: any) {
  const cf = k.d.CFG();
  return cf.initialFormId && k.S.forms[cf.initialFormId] && !(c.forms || []).some((f: any) => f.formId === cf.initialFormId) ? cf.initialFormId : "";
}

export function TarjetaTarea({ c, t }: { c: any; t: any }) {
  return (
    <Link className={"tcard " + t.type + (t.done ? " done" : "")} href={RA.tarea(c.id, t.id)} style={{ textDecoration: "none", color: "inherit" }}>
      <span className="ti"><Icono k={TT[t.type]?.[1] || "check"} /></span>
      <span className="grow"><b style={{ display: "block" }}>{t.title}</b>
        <span className="muted" style={{ fontSize: 13 }}>{TT[t.type]?.[0] || ""}{t.type === "workout" && t.wtype !== "simple" ? " · " + exCount(t.items) + " ejercicios" : ""}{t.type === "cardio" && cardioTxt(t) ? " · " + cardioTxt(t) : ""}{t.type === "recordatorio" && t.time ? " · " + t.time : ""}</span></span>
      <span className={"pill " + (t.done ? "ok" : t.result === "missed" ? "bad" : "")}>{tState(t)}</span>
    </Link>
  );
}

function verEvento(capa: ReturnType<typeof useCapa>, g: any, e: any) {
  capa.abrir(e.title, <div className="card f">
    <span className="pill y" style={{ alignSelf: "flex-start" }}>{g.name}</span>
    <b>{DIA[pd(e.date).getDay()]} {fdy(e.date)}{e.time ? " · " + e.time : ""}</b>
    {e.place && <span><Icono k="flag" style={ico16} /> {e.place}</span>}
    <span style={{ whiteSpace: "pre-wrap" }}>{e.desc || ""}</span>
  </div>);
}

// ===== Pantallas principales =====
export function AppSeccion({ cid, sec }: { cid: string; sec: string }) {
  const k = useKit();
  const c = k.S.clients[cid];
  const s = APT.some(([x]) => x === sec) ? sec : "inicio";
  const fi = c ? formInicial(k, c) : "";
  if (c && fi) return <AppFormulario cid={cid} fid={fi} />;
  return (
    <Telefono cid={cid} sec={s} titulo={APT.find((x) => x[0] === s)![1]}>
      {c && (s === "inicio" ? <Inicio k={k} c={c} /> : s === "nutricion" ? <Nutricion k={k} c={c} /> : s === "reservas" ? <Reservas k={k} c={c} /> : s === "evolucion" ? <Evolucion k={k} c={c} /> : <Mas k={k} c={c} />)}
    </Telefono>
  );
}

function Inicio({ k, c }: { k: Kit; c: any }) {
  const capa = useCapa();
  const t0 = today();
  const wk: number = k.ui.apCid === c.id ? k.ui.apWk || 0 : 0;
  const day: string = k.ui.apCid === c.id ? k.ui.apDay || t0 : t0;
  const ws = addD(mon(t0), wk * 7);
  const days = [...Array(7)].map((_, i) => addD(ws, i));
  const ts = k.d.tasksOf(c.id);
  const cf = k.d.CFG();
  const lim = cf.viewAhead ? addD(t0, +cf.viewAhead) : null;
  const oculto = !!lim && day > lim;
  const dayT = oculto ? [] : ts.filter((t) => t.date === day);
  const rem = ts.filter((t) => t.type === "recordatorio" && t.date === t0 && !t.done);
  const evs = k.d.arr("groups").filter((g) => (g.members || []).includes(c.id)).flatMap((g) => (g.events || []).map((e: any) => ({ e, g }))).filter((x) => x.e.date === day);
  const freq = pendientesForm(k, c);
  const wkT = ts.filter((t) => t.date >= days[0] && t.date <= days[6] && t.date <= t0);
  const cmp = wkT.length ? Math.round((wkT.filter((t) => t.done).length / wkT.length) * 100) : null;
  const rp = ts.filter((t) => t.rpe && t.date >= addD(t0, -30)).map((t) => +t.rpe);
  const eff = rp.length ? (rp.reduce((a, b) => a + b, 0) / rp.length).toFixed(1).replace(".", ",") : "—";
  const pend = k.d.arr("payments").filter((p) => p.clientId === c.id && !p.paid);
  const ses = k.d.arr("sessions").filter((s) => parts(s).includes(c.id) && s.date >= t0).sort((a, b) => ((a.date + a.time) < (b.date + b.time) ? -1 : 1))[0];
  const nextP = [...new Set(ts.filter((t) => t.programName && t.date > t0).map((t) => t.programName.split(" · ")[0]))].slice(0, 2);
  const set = (o: any) => k.setUi({ apCid: c.id, apWk: wk, apDay: day, ...o });
  return (
    <>
      <div><b style={{ fontSize: 20 }}>Hola, {firstN(c)}</b><div className="muted">{DIA[pd(t0).getDay()]} {pd(t0).getDate()} de {MESL[pd(t0).getMonth()]}</div></div>
      {pend.length > 0 && <div className="card f" style={{ background: "var(--y)", borderColor: "var(--y)", color: "#121212" }}>
        <b>Tienes {pend.length === 1 ? "un pago pendiente" : pend.length + " pagos pendientes"}</b><span>{pend[0].concept} · {eur(pend[0].amount)}</span>
        <Link className="s hbtn" href={RA.mas(c.id, "tienda")} style={{ alignSelf: "flex-start", background: "#121212", color: "#fff", borderColor: "#121212" }}>Ver tienda</Link></div>}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <button className="ic s g" onClick={() => set({ apWk: wk - 1, apDay: wk - 1 ? addD(mon(t0), (wk - 1) * 7) : t0 })} aria-label="Semana anterior"><Icono k="left" /></button>
        <b>{fd(days[0])} - {fd(days[6])}</b>
        <button className="ic s g" onClick={() => set({ apWk: wk + 1, apDay: wk + 1 ? addD(mon(t0), (wk + 1) * 7) : t0 })} aria-label="Semana siguiente"><Icono k="right" /></button>
      </div>
      <div className="strip">{days.map((d) => (
        <button key={d} className={d === day ? "on" : ""} onClick={() => set({ apDay: d })} aria-label={DIA[pd(d).getDay()] + " " + pd(d).getDate()}>
          <span>{DL[(pd(d).getDay() + 6) % 7]}</span><b>{pd(d).getDate()}</b><i className={ts.some((t) => t.date === d) ? "" : "no"} /></button>
      ))}</div>
      <div className="grid g2" style={{ gap: 8 }}>
        <div className="card kpi" style={{ padding: 10 }}><b>{cmp == null ? "—" : cmp + "%"}</b><span>Cumplimiento semana</span></div>
        <div className="card kpi" style={{ padding: 10 }}><b>{eff}</b><span>Esfuerzo medio</span></div>
      </div>
      {rem.length > 0 && <Link className="card f" style={{ textAlign: "start", borderColor: "var(--ink)", textDecoration: "none", color: "inherit" }} href={RA.tarea(c.id, rem[0].id)}>
        <b><Icono k="flag" style={ico16} /> Tienes {rem.length} recordatorio{rem.length > 1 ? "s" : ""} hoy</b>
        <span className="muted">{rem.map((r) => (r.time ? r.time + " · " : "") + r.title).join(" · ")}</span></Link>}
      {freq.length > 0 && <Link className="card f" style={{ textAlign: "start", textDecoration: "none", color: "inherit" }} href={RA.form(c.id, freq[0].formId)}>
        <b><Icono k="form" style={ico16} /> Tienes {freq.length === 1 ? "un formulario" : freq.length + " formularios"} por rellenar</b>
        <span className="muted">{k.S.forms[freq[0].formId].name}</span></Link>}
      <b>{day === t0 ? "Hoy" : DIA[pd(day).getDay()] + " " + fd(day)}</b>
      {day < t0 && dayT.length > 0 && <div className="muted" style={{ fontSize: 13 }}>Resultados del día: {dayT.filter((t) => t.done).length} de {dayT.length} completadas</div>}
      {oculto ? <p className="muted" style={{ margin: 0 }}>Tu entrenador publicará pronto la planificación de este día.</p>
        : dayT.length ? dayT.map((t) => <TarjetaTarea key={t.id} c={c} t={t} />) : <p className="muted" style={{ margin: 0 }}>No hay tareas para este día. ¡Actividad libre!</p>}
      {evs.map(({ e, g }) => (
        <button key={e.id} className="tcard" onClick={() => verEvento(capa, g, e)}><span className="ti"><Icono k="cal" /></span>
          <span className="grow"><b style={{ display: "block" }}>{e.title}</b><span className="muted" style={{ fontSize: 13 }}>Evento · {g.name}{e.time ? " · " + e.time : ""}</span></span></button>
      ))}
      {ses && <><b>Próxima sesión</b><div className="ses" style={{ borderLeftColor: k.d.sesColor(ses) }}><b>{fd(ses.date)} · {ses.time} · {k.d.sesName(ses)}</b><span className="muted">{ses.mode || "Presencial"} · {ses.dur} min</span></div></>}
      {nextP.length > 0 && <><b>Próximos planes</b>{nextP.map((n) => <div key={n} className="card" style={{ padding: 10 }}><Icono k="grid" style={ico16} /> {n}</div>)}</>}
    </>
  );
}

function Nutricion({ k, c }: { k: Kit; c: any }) {
  const N = nut(k.S);
  const [pday, setPday] = useState(0);
  const p = k.S.plans[c.nutritionId];
  const g = k.S.plangroups[c.planGroupId];
  if (!p) return (
    <>
      <div className="empty"><h2>Sin plan nutricional</h2><p>Tu entrenador aún no te ha asignado un plan.</p></div>
      {g && <><b>{g.name}</b>{(g.planIds || []).map((i: string) => k.S.plans[i]).filter(Boolean).map((x: any) => (
        <button key={x.id} className="tcard" onClick={() => { k.put("clients", { ...c, nutritionId: x.id }); k.toast("Plan elegido"); }}>
          <span className="ti"><Icono k="bowl" /></span><b className="grow">{x.name}</b><span className="muted">{Math.round(N.planMac(x).kcal)} kcal</span></button>
      ))}</>}
    </>
  );
  const ds = N.planDays(p);
  const di = Math.min(pday, ds.length - 1);
  const d = ds[di];
  const key = today();
  const done: string[] = (c.mealsDone || {})[key] || [];
  const m = N.planMac(p);
  const marcar = (mi: number) => {
    const kk = di + "." + mi;
    const md = { ...(c.mealsDone || {}) };
    const l: string[] = md[key] || [];
    md[key] = l.includes(kk) ? l.filter((x) => x !== kk) : [...l, kk];
    Object.keys(md).filter((x) => x < addD(today(), -30)).forEach((x) => { delete md[x]; });
    k.put("clients", { ...c, mealsDone: md });
  };
  return (
    <>
      <div className="card" style={{ padding: 12 }}><b>{p.name}</b>
        <div className="row" style={{ marginTop: 6, gap: 6 }}><span className="pill y">{Math.round(m.kcal)} kcal</span><span className="pill">P {Math.round(m.p)} g</span><span className="pill">C {Math.round(m.c)} g</span><span className="pill">G {Math.round(m.f)} g</span></div></div>
      {ds.length > 1 && <div className="tabs" style={{ margin: 0 }}>{ds.map((x: any, i: number) => <button key={i} className={i === di ? "on" : ""} onClick={() => setPday(i)}>{x.name.slice(0, 3)}</button>)}</div>}
      {d.meals.map((ml: any, mi: number) => {
        const mm = N.mealMac(ml);
        const ok = done.includes(di + "." + mi);
        return (
          <div key={mi} className="card" style={{ padding: 12 }}>
            <div className="row" style={{ flexWrap: "nowrap" }}><b className="grow">{ml.name}</b><span className="muted" style={{ fontSize: 13 }}>{Math.round(mm.kcal)} kcal</span>
              <button className={"s " + (ok ? "y" : "")} onClick={() => marcar(mi)} aria-pressed={ok}>{ok ? "Hecha" : "Marcar"}</button></div>
            <ul style={{ margin: "6px 0 0", paddingInlineStart: 18, fontSize: 14 }}>
              {(ml.foods || []).map((it: any, i: number) => { const f = N.foodById(it.fid); return <li key={i}>{it.qty} {f?.unit === "ud" ? "ud" : f?.unit || "g"} {f?.name || ""}</li>; })}
              {(ml.recipes || []).map((r: any, i: number) => <li key={"r" + i}>{k.S.recipes[r.rid]?.name || ""} ({r.rations || 1} rac.)</li>)}
            </ul>
            {ml.text && <div className="muted" style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{ml.text}</div>}
          </div>
        );
      })}
      <button onClick={() => listaCompra(k, p)}>Lista de la compra</button>
    </>
  );
}

function Reservas({ k, c }: { k: Kit; c: any }) {
  const capa = useCapa();
  const cf = k.d.CFG();
  const t0 = today();
  const mine = k.d.arr("sessions").filter((s) => parts(s).includes(c.id) && s.date >= t0).sort((a, b) => ((a.date + a.time) < (b.date + b.time) ? -1 : 1));
  const vs = k.d.arr("vouchers").filter((v) => v.clientId === c.id && vOk(v));
  const days = [...Array(Math.max(1, +cf.bookAhead || 7))].map((_, i) => addD(t0, i + 1));
  const [ahora] = useState(() => Date.now());
  const horas = (s: any) => (new Date(s.date + "T" + (s.time || "00:00")).getTime() - ahora) / 36e5;

  const cancelar = (s: any) => {
    if (horas(s) < (+cf.cancelHours || 0)) { k.toast(`Ya no se puede cancelar: el límite es ${cf.cancelHours} h antes`); return; }
    const v = k.S.vouchers[s.voucherIds?.[c.id]];
    const until = +cf.recoveryDays ? addD(t0, +cf.recoveryDays) : "";
    k.form({
      titulo: "¿Quieres cancelar la reserva?", ok: "Sí, cancelar",
      cuerpo: <>
        <p>{k.d.sesName(s)} · {DIA[pd(s.date).getDay()]} {fd(s.date)} a las {s.time}</p>
        {v && (cf.recovery ? <p className="note">{until ? <>Se generará un bono de recuperación válido hasta: <b>{fdy(until)}</b></> : "Se generará un bono de recuperación con validez ilimitada."}</p>
          : <p className="note">La sesión se devolverá a tu bono «{v.name}».</p>)}
      </>,
      guardar: () => {
        const p = parts(s).filter((x) => x !== c.id);
        const vi = { ...(s.voucherIds || {}) }; delete vi[c.id];
        if (p.length) k.put("sessions", { ...s, participants: p, clientId: null, voucherIds: vi }, true); else k.del("sessions", s.id);
        if (v) {
          if (cf.recovery) {
            k.put("vouchers", { ...v, log: vLog(v, "Reserva del " + fd(s.date) + " cancelada · se genera bono de recuperación") }, true);
            k.put("vouchers", { id: uid(), clientId: c.id, name: "Recuperación · " + v.name, total: 1, used: 0, date: t0, until, recovery: true, log: [{ date: nowStamp(), txt: "Generado al cancelar la reserva del " + fd(s.date) }] }, true);
          } else k.put("vouchers", { ...v, used: Math.max(0, v.used - 1), log: vLog(v, "Devuelta la sesión del " + fd(s.date) + " por cancelación") }, true);
        }
        k.pintar();
        k.toast("Reserva cancelada");
      },
    });
  };

  const reservarCon = (h: any, d: string, tm: string, v?: any) => {
    k.put("sessions", { id: uid(), date: d, time: tm, dur: h.dur || 60, mode: h.mode, stypeId: h.stypeId, note: h.title, participants: [c.id], clientId: null, done: false, voucherIds: v ? { [c.id]: v.id } : {} }, true);
    if (v) k.put("vouchers", { ...v, used: v.used + 1, log: vLog(v, "Reserva " + fd(d) + " " + tm) }, true);
    capa.cerrar();
    k.pintar();
    k.toast(`Reservado ${fd(d)} a las ${tm}` + (v ? " · 1 sesión descontada de «" + v.name + "»" : ""));
  };
  const reservar = (h: any, d: string, tm: string) => {
    if (vs.length === 1) { reservarCon(h, d, tm, vs[0]); return; }
    capa.abrir(vs.length ? "Elige tu bono" : "Sin bonos disponibles", vs.length ? <>
      <p className="muted" style={{ margin: 0 }}>Reserva del {DIA[pd(d).getDay()]} {fd(d)} a las {tm}. ¿Con qué bono la pagas?</p>
      {vs.map((v) => <button key={v.id} className="tcard" onClick={() => reservarCon(h, d, tm, v)}><span className="ti"><Icono k="ticket" /></span>
        <span className="grow"><b style={{ display: "block" }}>{v.name}</b><span className="muted" style={{ fontSize: 13 }}>Quedan {v.total - v.used} de {v.total}{v.until ? " · hasta " + fd(v.until) : ""}</span></span></button>)}
    </> : <>
      <div className="card f"><b>No tienes bonos activos</b><span className="muted">Puedes comprar uno en la tienda o reservar igualmente y pagar la sesión a tu entrenador.</span></div>
      <button className="p" onClick={() => { capa.cerrar(); k.go(RA.mas(c.id, "tienda")); }}>Ir a la tienda</button>
      <button onClick={() => reservarCon(h, d, tm)}>Reservar sin bono</button>
    </>);
  };

  const hs = k.d.arr("schedules");
  return (
    <>
      <b>Mis reservas</b>
      {mine.length ? mine.map((s) => (
        <div key={s.id} className="ses" style={{ borderLeftColor: k.d.sesColor(s) }}>
          <b>{DIA[pd(s.date).getDay()]} {fd(s.date)} · {s.time}</b>
          <span className="muted">{k.d.sesName(s)} · {s.mode || "Presencial"}{s.voucherIds?.[c.id] && k.S.vouchers[s.voucherIds[c.id]] ? " · " + k.S.vouchers[s.voucherIds[c.id]].name : ""}</span>
          {horas(s) >= (+cf.cancelHours || 0) ? <button className="s g" style={{ alignSelf: "flex-start" }} onClick={() => cancelar(s)}>Cancelar reserva</button>
            : <span className="muted" style={{ fontSize: 13 }}>Ya no se puede cancelar: el límite es {cf.cancelHours} h antes.</span>}
        </div>
      )) : <p className="muted" style={{ margin: 0 }}>No tienes sesiones reservadas.</p>}
      <div className="row"><b className="grow">Mis bonos</b><Link className="s g hbtn" href={RA.mas(c.id, "bonos")}>Historial</Link></div>
      {vs.length ? vs.map((v) => <div key={v.id} className="card" style={{ padding: 10 }}><div className="row"><b className="grow">{v.name}</b><span className="pill y">{v.total - v.used} de {v.total}</span></div>{v.until && <div className="muted" style={{ fontSize: 13 }}>Válido hasta el {fdy(v.until)}</div>}</div>)
        : <p className="muted" style={{ margin: 0 }}>No tienes bonos activos.</p>}
      <b>Reservar</b>
      <span className="muted" style={{ fontSize: 13 }}>Puedes reservar con {cf.bookAhead} días de antelación. <Link href={RA.mas(c.id, "cancelacion")}>Política de cancelación</Link></span>
      {hs.length ? hs.map((h) => {
        const conHuecos = days.map((d) => [d, huecos(k, h, d)] as [string, string[]]).filter(([, sl]) => sl.length);
        return (
          <div key={h.id} className="card" style={{ padding: 12 }}>
            <b>{h.title}</b><div className="muted" style={{ fontSize: 13 }}>{h.mode} · {h.dur} min</div>
            {conHuecos.length ? conHuecos.map(([d, sl]) => <div key={d}>
              <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600 }}>{DIA[pd(d).getDay()]} {fd(d)}</div>
              <div className="row" style={{ gap: 6 }}>{sl.slice(0, 6).map((t) => <button key={t} className="s" onClick={() => reservar(h, d, t)}>{t}</button>)}</div>
            </div>) : <p className="muted">Sin huecos en estos días.</p>}
          </div>
        );
      }) : <p className="muted" style={{ margin: 0 }}>Tu entrenador no tiene horarios de citas publicados.</p>}
    </>
  );
}

function Evolucion({ k, c }: { k: Kit; c: any }) {
  const capa = useCapa();
  const L = logros(k.d);
  const ms = (c.metrics || []).slice().sort((a: any, b: any) => (a.date < b.date ? -1 : 1));
  const l = ms[ms.length - 1], f = ms[0];
  const lista = L.achList().map((x) => ({ ...x, st: L.achState(x, c) }));
  const got = lista.filter((x) => x.st.ok);
  const W = 330, H = 110;
  const ws = ms.map((m: any) => +m.weight);
  const mn = Math.min(...ws) - 0.5, mx = Math.max(...ws) + 0.5;
  const pts = ms.map((m: any, i: number) => [(i / Math.max(1, ms.length - 1)) * (W - 20) + 10, H - 10 - ((+m.weight - mn) / (mx - mn || 1)) * (H - 20)]);
  const fotos = (c.photos || []).slice().reverse();
  const verFoto = (i: number) => capa.abrir("Foto de progreso", <VisorFotos fotos={fotos} i0={i} />);
  return (
    <>
      {ms.length ? <div className="card" style={{ padding: 12 }}>
        <div className="row"><b className="grow">Peso</b><b style={{ fontSize: 22 }}>{l.weight} kg</b></div>
        {ms.length > 1 && <>
          <span className={l.weight <= f.weight ? "muted" : ""} style={{ fontSize: 13 }}>{(l.weight - f.weight > 0 ? "+" : "") + String(Math.round((l.weight - f.weight) * 10) / 10).replace(".", ",")} kg desde {fd(f.date)}</span>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label="Evolución del peso">
            <path d={"M" + pts.map((p: number[]) => p.join(",")).join("L")} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
            {pts.map((p: number[], i: number) => <circle key={i} cx={p[0]} cy={p[1]} r={4} fill="var(--y)" stroke="var(--ink)" strokeWidth={2} />)}
          </svg></>}
      </div> : <p className="muted" style={{ margin: 0 }}>Aún no hay medidas registradas.</p>}
      {l && <div className="grid g2" style={{ gap: 8 }}>{[["% grasa", l.fat], ["Cintura", l.waist && l.waist + " cm"], ["Cadera", l.hip && l.hip + " cm"], ["Registros", ms.length]].map(([a, b]) => (
        <div key={a} className="card kpi" style={{ padding: 10 }}><b style={{ fontSize: 18 }}>{b ?? "—"}</b><span>{a}</span></div>
      ))}</div>}
      <div className="row"><b className="grow">Logros</b><Link className="s g hbtn" href={RA.mas(c.id, "logros")}>Ver todos ({got.length}/{lista.length})</Link></div>
      <div className="row" style={{ gap: 8 }}>{got.length ? got.slice(0, 6).map((x) => <span key={x.id} className="badge on" title={x.name}><Icono k={ACAT[x.cat]?.[1] || "trophy"} /></span>) : <span className="muted">Aún sin logros. ¡A por el primero!</span>}</div>
      <b>Imágenes de progreso</b>
      {fotos.length ? <div className="grid" style={{ gridTemplateColumns: "repeat(3,1fr)", gap: 6 }}>{fotos.map((ph: any, i: number) => (
        <figure key={i} style={{ margin: 0 }}>
          <button className="g" style={{ padding: 0, border: 0, minHeight: 0, width: "100%", display: "block" }} onClick={() => verFoto(i)} aria-label={"Ver foto del " + fd(ph.date) + " en grande"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ph.src} alt={"Foto de progreso del " + fd(ph.date)} style={{ width: "100%", aspectRatio: "3/4", objectFit: "cover", borderRadius: 10, display: "block" }} /></button>
          <figcaption className="muted" style={{ fontSize: 12 }}>{fd(ph.date)}</figcaption></figure>
      ))}</div> : <p className="muted" style={{ margin: 0 }}>Sin fotos todavía.</p>}
    </>
  );
}

function VisorFotos({ fotos, i0 }: { fotos: any[]; i0: number }) {
  const [i, setI] = useState(i0);
  const ph = fotos[i];
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={ph.src} alt={"Foto de progreso del " + fd(ph.date)} style={{ width: "100%", borderRadius: 12 }} />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <button className="s" disabled={!i} onClick={() => setI(i - 1)}><Icono k="left" />Anterior</button>
        <b>{fdy(ph.date)}</b>
        <button className="s" disabled={i >= fotos.length - 1} onClick={() => setI(i + 1)}>Siguiente<Icono k="right" /></button>
      </div>
    </>
  );
}

function Mas({ k, c }: { k: Kit; c: any }) {
  const it = (a: string, ic: string, l: string, x?: React.ReactNode) => (
    <Link key={a} className="mitem" href={RA.mas(c.id, a)} style={{ textDecoration: "none", color: "inherit" }}><Icono k={ic} /><span>{l}</span><span className="sp" />{x ? <span className="pill">{x}</span> : null}<Icono k="right" /></Link>
  );
  const vis = k.d.arr("docs").filter((d) => docVisible(d, c)).length;
  const vv = k.d.arr("videos").filter((d) => docVisible(d, c)).length;
  const gr = k.d.arr("groups").filter((g) => (g.members || []).includes(c.id)).length;
  return (
    <>
      <div className="who"><span className="av y" style={{ width: 48, height: 48 }}>{ini(c.name)}</span><div><b>{c.name}</b><small>{c.email || ""}</small></div></div>
      <div>
        {it("cuenta", "users", "Mi cuenta")}
        {it("completados", "check", "Entrenamientos completados", k.d.tasksOf(c.id).filter((t) => t.done && t.type === "workout").length)}
        {it("compras", "receipt", "Productos comprados")}
        {it("tienda", "box", "Tienda", k.d.arr("products").filter((p) => p.visible !== false).length)}
        {it("videos", "video", "Vídeos", vv)}
        {it("documentos", "doc", "Documentos", vis)}
        {it("comunidad", "group", "Comunidad", gr || "")}
        {it("logros", "trophy", "Logros")}
        {it("formularios", "form", "Formularios", pendientesForm(k, c).length || "")}
        {it("bonos", "ticket", "Mis bonos", k.d.arr("vouchers").filter((v) => v.clientId === c.id && vOk(v)).length || "")}
      </div>
      <div><b className="muted" style={{ fontSize: 13 }}>Otros</b>
        {[["ayuda", "Ayuda"], ["cancelacion", "Política de cancelación"], ["privacidad", "Política de privacidad"], ["terminos", "Términos y condiciones"]].map(([a, x]) => it(a, "info", x))}
      </div>
    </>
  );
}

// ===== Apartados de «Más» =====
const TIT_MAS: Record<string, string> = { cuenta: "Mi cuenta", completados: "Entrenamientos completados", compras: "Productos comprados", tienda: "Tienda", videos: "Vídeos", documentos: "Documentos", comunidad: "Comunidad", logros: "Logros", formularios: "Formularios", bonos: "Mis bonos", ayuda: "Ayuda", privacidad: "Política de privacidad", terminos: "Términos y condiciones", cancelacion: "Política de cancelación" };

export function AppMas({ cid, apartado }: { cid: string; apartado: string }) {
  const k = useKit();
  const c = k.S.clients[cid];
  return (
    <Telefono cid={cid} sec="mas" titulo={TIT_MAS[apartado] || "Más"} atras={RA.sec(cid, "mas")}>
      {c && <ApartadoMas k={k} c={c} a={apartado} />}
    </Telefono>
  );
}

function Cuenta({ k, c }: { k: Kit; c: any }) {
  const guardar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd0 = new FormData(e.currentTarget);
    const file = fd0.get("avatar") as File | null;
    const av = file && file.size ? await thumb(file, 240) : c.avatar;
    const em = String(fd0.get("email") || "").trim();
    if (em && !/^\S+@\S+\.\S+$/.test(em)) { k.toast("Revisa el email"); return; }
    k.put("clients", { ...c, email: em, phone: String(fd0.get("phone") || "").trim(), address: String(fd0.get("address") || "").trim(), notif: fd0.get("notif"), avatar: av || "" });
    k.toast("Perfil actualizado");
  };
  return (
    <form onSubmit={guardar} className="f" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {c.avatar ? <img src={c.avatar} alt="" style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover" }} /> : <span className="av y" style={{ width: 64, height: 64 }}>{ini(c.name)}</span>}
        <label className="grow">Foto de perfil<input type="file" name="avatar" accept="image/*" /></label>
      </div>
      <div className="card f">
        <label>Nombre<input value={c.name} disabled /></label>
        <label>Email<input name="email" type="email" defaultValue={c.email || ""} /></label>
        <label>Teléfono<input name="phone" type="tel" defaultValue={c.phone || ""} /></label>
        <label>Dirección<input name="address" defaultValue={c.address || ""} /></label>
        <label>Recibir notificaciones<select name="notif" defaultValue={c.notif || "all"}>{[["all", "Por email y en el móvil"], ["email", "Solo por email"], ["mobile", "Solo en el móvil"], ["none", "No recibir"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      <p className="muted" style={{ margin: 0 }}>Estado: {({ pausado: "Pausado", archivado: "Archivado" } as Record<string, string>)[c.status] || "Activo"} · {k.d.tasksOf(c.id).filter((t) => t.done).length} tareas completadas</p>
      <button className="p" type="submit">Guardar cambios</button>
    </form>
  );
}

function Comunidad({ k, c }: { k: Kit; c: any }) {
  const capa = useCapa();
  const [txt, setTxt] = useState<Record<string, string>>({});
  const gs = k.d.arr("groups").filter((g) => (g.members || []).includes(c.id));
  if (!gs.length) return <p className="muted">No perteneces a ningún grupo.</p>;
  return <>{gs.map((g) => (
    <div key={g.id} className="card f"><b>{g.name}</b>
      {(g.events || []).filter((e: any) => e.date >= today()).sort((a: any, b: any) => (a.date < b.date ? -1 : 1)).slice(0, 3).map((e: any) => (
        <button key={e.id} className="tcard" onClick={() => verEvento(capa, g, e)}><span className="ti"><Icono k="cal" /></span>
          <span className="grow"><b style={{ display: "block" }}>{e.title}</b><span className="muted" style={{ fontSize: 13 }}>{fd(e.date)}{e.time ? " · " + e.time : ""}</span></span></button>
      ))}
      {(g.posts || []).slice(-6).reverse().map((x: any) => (
        <div key={x.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 6 }}>
          <div className="muted" style={{ fontSize: 12 }}>{x.author ? k.d.cname(x.author) : "Tu entrenador"} · {x.date}</div>
          <div style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>{x.text}</div>
        </div>
      ))}
      {g.canComment ? <div className="row" style={{ flexWrap: "nowrap" }}>
        <input value={txt[g.id] || ""} onChange={(e) => { const v = e.target.value; setTxt((o) => ({ ...o, [g.id]: v })); }} placeholder="Escribe un comentario" aria-label={"Comentario en " + g.name} />
        <button className="s p" onClick={() => { const t = (txt[g.id] || "").trim(); if (!t) return; k.put("groups", { ...g, posts: [...(g.posts || []), { id: uid(), date: nowStamp(), text: t, author: c.id, seen: false }] }); setTxt((o) => ({ ...o, [g.id]: "" })); k.toast("Comentario publicado"); }}>Enviar</button>
      </div> : <span className="muted" style={{ fontSize: 13 }}>Solo tu entrenador puede publicar.</span>}
    </div>
  ))}</>;
}

function ApartadoMas({ k, c, a }: { k: Kit; c: any; a: string }) {
  const cf = k.d.CFG();
  if (a === "cuenta") return <Cuenta k={k} c={c} />;
  if (a === "comunidad") return <Comunidad k={k} c={c} />;
  if (a === "formularios") {
    const pend = pendientesForm(k, c);
    return <>
      <b>Por rellenar</b>
      {pend.length ? pend.map((r: any) => (
        <Link key={r.formId} className="tcard" href={RA.form(c.id, r.formId)} style={{ textDecoration: "none", color: "inherit" }}><span className="ti"><Icono k="form" /></span>
          <span className="grow"><b style={{ display: "block" }}>{k.S.forms[r.formId].name}</b><span className="muted" style={{ fontSize: 13 }}>Enviado el {fd(r.date)}</span></span><span className="pill y">Pendiente</span></Link>
      )) : <p className="muted" style={{ margin: 0 }}>No tienes formularios pendientes.</p>}
      <b>Rellenados</b>
      {(c.forms || []).length ? (c.forms || []).slice().reverse().map((f: any, i: number) => (
        <details key={i} className="card" style={{ padding: 10 }}><summary style={{ cursor: "pointer" }}><b>{f.name}</b> <span className="muted" style={{ fontSize: 13 }}>{fd(f.date)}</span></summary>
          {(f.answers || []).map((x: any, j: number) => <p key={j} style={{ margin: "8px 0 0", fontSize: 14 }}><b>{x.q}</b><br />{x.a || "—"}</p>)}</details>
      )) : <p className="muted" style={{ margin: 0 }}>Aún no has rellenado ninguno.</p>}
    </>;
  }
  if (a === "bonos") {
    const all = k.d.arr("vouchers").filter((v) => v.clientId === c.id);
    const tarjeta = (v: any) => (
      <div key={v.id} className="card f" style={{ padding: 12 }}>
        <div className="row"><b className="grow">{v.name}</b><span className={"pill " + (vOk(v) ? "y" : "")}>{v.total - v.used} de {v.total}</span></div>
        <span className="muted" style={{ fontSize: 13 }}>Desde {fd(v.date)}{v.until ? " · válido hasta " + fdy(v.until) : ""}{v.recovery ? " · bono de recuperación" : ""}{v.archived ? " · en el historial" : v.until && v.until < today() ? " · caducado" : v.used >= v.total ? " · agotado" : ""}</span>
        {(v.log || []).length > 0 && <details><summary className="muted" style={{ cursor: "pointer", fontSize: 13 }}>Movimientos ({v.log.length})</summary>
          <ul style={{ margin: "6px 0 0", paddingInlineStart: 18, fontSize: 13 }}>{v.log.slice().reverse().map((l: any, i: number) => <li key={i}>{l.date} · {l.txt}</li>)}</ul></details>}
      </div>
    );
    const act = all.filter(vOk), hist = all.filter((v) => !vOk(v));
    return <><b>Activos</b>{act.length ? act.map(tarjeta) : <p className="muted" style={{ margin: 0 }}>No tienes bonos activos.</p>}<b>Historial de bonos</b>{hist.length ? hist.map(tarjeta) : <p className="muted" style={{ margin: 0 }}>Sin bonos en el historial.</p>}</>;
  }
  if (a === "cancelacion") return <div className="card f"><b>Cancelación de reservas</b>
    <span>Puedes cancelar una reserva hasta <b>{cf.cancelHours} horas</b> antes de su inicio. Después ya no se puede cancelar desde la app.</span>
    <span>{cf.recovery ? (+cf.recoveryDays ? `Al cancelar se generará un bono de recuperación válido durante ${cf.recoveryDays} días.` : "Al cancelar se generará un bono de recuperación con validez ilimitada.") : "Al cancelar a tiempo, la sesión se devuelve a tu bono."}</span></div>;
  if (a === "ayuda") return <div className="card f"><b>¿Necesitas ayuda?</b><span>Escribe a tu entrenador desde la comunidad o en el comentario de cualquier tarea. Para problemas con pagos o reservas, contacta directamente con tu entrenador.</span></div>;
  if (a === "privacidad" || a === "terminos") return <div className="card f"><span className="muted">Tu entrenador publicará aquí {a === "privacidad" ? "su política de privacidad" : "los términos y condiciones del servicio"}.</span></div>;
  if (a === "completados") { const h = k.d.tasksOf(c.id).filter((t) => t.done && t.type === "workout").sort((x, y) => (x.date < y.date ? 1 : -1)); return h.length ? <>{h.map((t) => <TarjetaTarea key={t.id} c={c} t={t} />)}</> : <p className="muted">Aún no has completado entrenamientos.</p>; }
  if (a === "compras") {
    const ps = k.d.arr("payments").filter((p) => p.clientId === c.id).sort((x, y) => (x.date < y.date ? 1 : -1));
    return ps.length ? <>{ps.map((p) => <div key={p.id} className="card" style={{ padding: 10 }}><div className="row"><b className="grow">{p.concept}</b><b>{eur(p.amount)}</b></div><div className="row"><span className="muted grow" style={{ fontSize: 13 }}>{fdy(p.date)}</span><span className={"pill " + (p.paid ? "ok" : "y")}>{p.paid ? "Pagado" : "Pendiente"}</span></div></div>)}</> : <p className="muted">Sin compras.</p>;
  }
  if (a === "tienda") {
    const comprar = (p: any) => {
      const sub = p.kind === "suscripcion";
      k.put("payments", { id: uid(), clientId: c.id, productId: p.id, concept: p.name + (sub && p.setup ? " + alta" : ""), amount: (+p.price || 0) + (sub ? +p.setup || 0 : 0), date: sub && p.trial ? addD(today(), +p.trial) : today(), paid: false, method: "Tarjeta" }, true);
      if (sub) k.put("clients", { ...c, subId: p.id, subStart: today(), fee: c.fee || p.price }, true);
      if (p.sessions) k.put("vouchers", { id: uid(), clientId: c.id, productId: p.id, name: p.name, total: p.sessions, used: 0, date: today() }, true);
      if (p.programId && k.S.programs[p.programId]) placeProgram(k, k.S.programs[p.programId], c.id, addD(today(), 1));
      k.pintar();
      k.toast("Compra registrada · pago pendiente");
    };
    return <>
      {k.d.arr("products").filter((p) => p.visible !== false).map((p) => (
        <div key={p.id} className="card f"><b>{p.name}</b><span className="muted" style={{ fontSize: 13 }}>{p.desc || ""}</span>
          <div className="row"><b className="grow" style={{ fontSize: 20 }}>{eur(p.price)}{p.kind === "suscripcion" && <small className="muted" style={{ fontSize: 13 }}> / {freqTxt(p).replace("Cada ", "").toLowerCase()}</small>}</b>{p.sessions ? <span className="pill y">{p.sessions} sesiones</span> : null}</div>
          {p.trial ? <span className="muted" style={{ fontSize: 13 }}>{p.trial} días de prueba</span> : null}
          <button className="p" onClick={() => comprar(p)}>{p.kind === "suscripcion" ? "Suscribirme" : "Comprar"}</button></div>
      ))}
      <p className="note">El pago con tarjeta necesita la pasarela de pagos; aquí la compra queda como pago pendiente para tu entrenador.</p>
    </>;
  }
  if (a === "videos") {
    const vs = k.d.arr("videos").filter((v) => docVisible(v, c));
    return vs.length ? <>{vs.map((v) => <div key={v.id} className="card f"><b>{v.name}</b><div className="row">{(v.cats || []).map((t: string) => <span key={t} className="pill">{t}</span>)}</div>
      <Miniatura url={v.url} alt={v.name} sinVideo={null} alto={170} /></div>)}</> : <p className="muted">No hay vídeos que mostrar.</p>;
  }
  if (a === "documentos") {
    const ds = k.d.arr("docs").filter((d) => docVisible(d, c));
    return ds.length ? <>{ds.map((d) => <div key={d.id} className="card f"><b>{d.name}</b><span className="muted" style={{ fontSize: 13 }}>{d.desc || ""}</span>{/^https:\/\//.test(d.url || "") && <a href={d.url} target="_blank" rel="noopener noreferrer">Abrir documento</a>}</div>)}</> : <p className="muted">No hay documentos.</p>;
  }
  if (a === "logros") {
    const L = logros(k.d);
    return <>{L.achList().map((x) => { const st = L.achState(x, c); return (
      <div key={x.id} className="row" style={{ flexWrap: "nowrap" }}><span className={"badge " + (st.ok ? "on" : "")}><Icono k={ACAT[x.cat]?.[1] || "trophy"} /></span>
        <div className="grow"><b>{x.name}</b><div className="muted" style={{ fontSize: 13 }}>{L.achCond(x)}</div>{!st.ok && <span className="meter"><i style={{ width: Math.round(st.p * 100) + "%" }} /></span>}</div></div>
    ); })}</>;
  }
  return <p className="muted">Apartado no encontrado.</p>;
}

// ===== Formulario =====
export function AppFormulario({ cid, fid }: { cid: string; fid: string }) {
  const k = useKit();
  const c = k.S.clients[cid];
  const fm = k.S.forms[fid];
  const inicial = c && k.d.CFG().initialFormId === fid && !(c.forms || []).some((f: any) => f.formId === fid);
  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd0 = new FormData(e.currentTarget);
    const answers = (fm.questions || []).map((q: any, i: number) => ({ q: q.q, a: fd0.getAll("a" + i).map(String).join(", ") }));
    k.put("clients", { ...c, forms: [...(c.forms || []), { formId: fm.id, name: fm.name, date: today(), answers }] });
    k.toast("Respuestas enviadas a tu entrenador");
    k.go(RA.sec(cid, "inicio"));
  };
  return (
    <Telefono cid={cid} titulo="Formulario" atras={inicial ? undefined : RA.mas(cid, "formularios")}>
      {!fm ? <p className="muted">Formulario no disponible.</p> : <>
        {inicial && <div className="card f" style={{ background: "var(--y)", borderColor: "var(--y)", color: "#121212" }}><b>Antes de empezar</b><span>Tu entrenador necesita estos datos para preparar tu plan.</span></div>}
        <form onSubmit={enviar} className="f" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <b style={{ fontSize: 18 }}>{fm.name}</b>
          {(fm.questions || []).map((q: any, i: number) => <Pregunta key={i} q={q} i={i} />)}
          <button className="p" type="submit">Enviar respuestas</button>
        </form>
      </>}
    </Telefono>
  );
}

// ===== Herramientas =====
type Reloj = { run: boolean; t: number; left: number; ph: string; r: number; started: boolean; fin: boolean };
const mmss = (s: number) => pad(Math.floor(Math.max(0, s) / 60)) + ":" + pad(Math.max(0, s) % 60);
function tic(s: Reloj, modo: string, cfg: { work: number; rest: number; rounds: number }): Reloj {
  if (modo === "crono") return { ...s, t: s.t + 1 };
  if (modo === "timer") { const left = s.left - 1; return left <= 0 ? { ...s, left: 0, run: false, fin: true } : { ...s, left }; }
  let { left, ph, r } = s;
  left--;
  if (left <= 0) {
    if (ph === "ready" || ph === "rest") { if (ph === "rest") r++; if (r > cfg.rounds) return { ...s, left: 0, run: false, fin: true }; ph = "work"; left = cfg.work; }
    else { ph = cfg.rest ? "rest" : "work"; if (!cfg.rest) r++; if (r > cfg.rounds) return { ...s, left: 0, run: false, fin: true }; left = cfg.rest || cfg.work; }
  }
  return { ...s, left, ph, r };
}

function Crono({ modo0 = "crono", preset, auto }: { modo0?: string; preset?: number; auto?: boolean }) {
  const [modo, setModo] = useState(modo0);
  const [cfg, setCfg] = useState({ left: preset || 60, work: 40, rest: 20, rounds: 6 });
  const nuevo = (m: string, left: number, run = false): Reloj => ({ run, t: 0, left, ph: "ready", r: 1, started: run, fin: false });
  const [s, setS] = useState<Reloj>(() => nuevo(modo0, preset || 60, !!auto));
  useEffect(() => {
    if (!s.run) return;
    const iv = setInterval(() => setS((x) => tic(x, modo, cfg)), 1000);
    return () => clearInterval(iv);
  }, [s.run, modo, cfg]);
  const iniciar = () => {
    if (s.run) { setS({ ...s, run: false }); return; }
    if (!s.started) {
      if (modo === "timer") { setS({ ...s, left: Math.max(1, cfg.left), started: true, run: true }); return; }
      if (modo === "int") { setS({ ...s, left: 5, ph: "ready", r: 1, started: true, run: true }); return; }
    }
    if (modo === "timer" && s.left <= 0) return;
    setS({ ...s, run: true, started: true });
  };
  const fase = s.fin ? "¡Finalizado!" : modo === "crono" ? "Tiempo" : modo === "timer" ? "Temporizador" : (s.ph === "work" ? "Trabajo" : s.ph === "rest" ? "Descanso" : "Prepárate") + (s.ph !== "ready" ? ` · ronda ${s.r} de ${cfg.rounds}` : "");
  const fondo = s.fin ? "var(--y)" : modo === "int" && s.ph === "work" ? "#121212" : modo === "int" && s.ph === "rest" ? "var(--y)" : "var(--soft)";
  const num0 = (v: string, min: number) => Math.max(min, Number(v) || 0);
  return (
    <>
      <div className="seg" role="tablist">{[["crono", "Cronómetro"], ["timer", "Temporizador"], ["int", "Intervalos"]].map(([kk, l]) => (
        <button key={kk} className={modo === kk ? "on" : ""} onClick={() => { setModo(kk); setS(nuevo(kk, cfg.left)); }}>{l}</button>))}</div>
      {modo === "timer" && <label>Tiempo (segundos)<input type="number" min={5} value={cfg.left} onChange={(e) => { const v = num0(e.target.value, 1); setCfg({ ...cfg, left: v }); if (!s.started) setS({ ...s, left: v }); }} /></label>}
      {modo === "int" && <div className="f2">
        <label>Trabajo (s)<input type="number" min={5} value={cfg.work} onChange={(e) => setCfg({ ...cfg, work: num0(e.target.value, 1) })} /></label>
        <label>Descanso (s)<input type="number" min={0} value={cfg.rest} onChange={(e) => setCfg({ ...cfg, rest: num0(e.target.value, 0) })} /></label>
        <label>Rondas<input type="number" min={1} value={cfg.rounds} onChange={(e) => setCfg({ ...cfg, rounds: num0(e.target.value, 1) })} /></label>
      </div>}
      <div className="phase" style={{ background: fondo, color: fondo === "#121212" ? "#fff" : "#121212" }}>{fase}</div>
      <div className="clock" aria-live="polite">{mmss(modo === "crono" ? s.t : s.left)}</div>
      <div className="row" style={{ justifyContent: "center" }}>
        <button className="p" onClick={iniciar}>{s.run ? "Pausar" : <><Icono k="play" />{s.started && !s.fin ? "Reanudar" : "Iniciar"}</>}</button>
        <button onClick={() => setS(nuevo(modo, cfg.left))}>Reiniciar</button>
      </div>
    </>
  );
}

export function CalculadoraRM() {
  const [w, setW] = useState("");
  const [r, setR] = useState("");
  const pw = num(w), pr = num(r);
  const ok = pw && pr && pr >= 1 && pr <= 12;
  const rm = ok ? pw! / (1.0278 - 0.0278 * pr!) : 0;
  const f = (x: number) => (Math.round(x * 2) / 2).toLocaleString("es-ES");
  return (
    <>
      <p className="muted" style={{ margin: 0 }}>Calcula el peso máximo orientativo que puedes levantar por repetición.</p>
      <div className="f2"><label>Peso (kg)<input type="number" step="0.5" min={0} value={w} onChange={(e) => setW(e.target.value)} /></label><label>Repeticiones<input type="number" min={1} max={12} value={r} onChange={(e) => setR(e.target.value)} /></label></div>
      {ok ? <>
        <div className="card kpi" style={{ padding: 12, textAlign: "center" }}><b style={{ fontSize: 30 }}>{f(rm)} kg</b><span>1RM estimado</span></div>
        <table><thead><tr><th>%</th><th>Peso</th><th>Reps aprox.</th></tr></thead>
          <tbody>{[[100, 1], [95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [65, 15], [60, 20]].map(([p, n]) => <tr key={p}><td>{p}%</td><td><b>{f((rm * p) / 100)} kg</b></td><td>{n}</td></tr>)}</tbody></table>
      </> : <p className="muted">Introduce un peso y entre 1 y 12 repeticiones.</p>}
      <p className="note">Fórmula de Brzycki: peso / (1,0278 − 0,0278 × repeticiones). Orientativa hasta 10-12 repeticiones.</p>
    </>
  );
}

function Historial({ k, c, ex }: { k: Kit; c: any; ex: string }) {
  const rows = k.d.tasksOf(c.id).filter((t) => t.done && t.type === "workout").sort((a, b) => (a.date < b.date ? -1 : 1)).map((t) => {
    let kg = 0, reps = 0;
    (t.items || []).forEach((it: any, i: number) => { if (isEx(it) && it.ex === ex) { kg = Math.max(kg, num(t.loads?.[i]) ?? num(it.load) ?? 0); reps += (num(it.sets) || 0) * repsN(it.reps); } });
    return { d: t.date, kg, reps };
  }).filter((x) => x.reps);
  const mx = Math.max(1, ...rows.map((r) => r.kg));
  if (!rows.length) return <p className="muted">Aún no hay registros de este ejercicio.</p>;
  return (
    <>
      <div className="grid g2" style={{ gap: 8 }}><div className="card kpi" style={{ padding: 10 }}><b>{String(mx).replace(".", ",")} kg</b><span>Peso máximo</span></div><div className="card kpi" style={{ padding: 10 }}><b>{rows.length}</b><span>Sesiones</span></div></div>
      {rows.slice(-10).reverse().map((r, i) => <div key={i} className="bar" style={{ gridTemplateColumns: "52px minmax(0,1fr) 90px" }}><span>{fd(r.d)}</span><div><i style={{ width: (r.kg / mx) * 100 + "%" }} /></div><b>{String(r.kg).replace(".", ",")} kg · {r.reps}</b></div>)}
    </>
  );
}

const secsOf = (v0: any) => { const v = String(v0 || ""); const m = v.match(/(\d+):(\d+)/); if (m) return +m[1] * 60 + +m[2]; const n = parseFloat(v.replace(",", ".")) || 60; return /min|'/.test(v) ? Math.round(n * 60) : Math.round(n); };

// ===== Tarea =====
export function AppTarea({ cid, tid }: { cid: string; tid: string }) {
  const k = useKit();
  const c = k.S.clients[cid];
  const t = k.S.tasks[tid];
  return (
    <Telefono cid={cid} sec="inicio" titulo={t?.title || "Tarea"} atras={RA.sec(cid, "inicio")}>
      {c && (t ? <Tarea key={t.id + (t.done ? "1" : "0") + (t.result || "")} k={k} c={c} t={t} /> : <p className="muted">Tarea no encontrada.</p>)}
    </Telefono>
  );
}

function Esfuerzo({ v, set }: { v: number; set: (n: number) => void }) {
  return <div className="rpe" role="radiogroup" aria-label="Esfuerzo del 1 al 10">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
    <label key={n}><input type="radio" name="aprpe" value={n} checked={n === v} onChange={() => set(n)} /><span>{n}</span></label>))}</div>;
}

function Tarea({ k, c, t }: { k: Kit; c: any; t: any }) {
  const capa = useCapa();
  const [sets, setSets] = useState<Record<string, { kg?: string; reps?: string; ok?: boolean }>>({});
  const [rpe, setRpe] = useState(7);
  const [note, setNote] = useState("");
  const [share, setShare] = useState(false);
  const [med, setMed] = useState<Record<string, string>>(() => { const l = (c.metrics || []).slice(-1)[0] || {}; return { weight: l.weight ?? "", fat: l.fat ?? "", waist: l.waist ?? "", hip: l.hip ?? "" }; });
  const [car, setCar] = useState({ dist: t.dist ?? "", mins: t.mins ?? "" });
  const [fotos, setFotos] = useState<File[]>([]);
  const grp = k.d.arr("groups").filter((g) => (g.members || []).includes(c.id));
  const volver = () => k.go(RA.sec(c.id, "inicio"));
  const compartir = (text: string) => grp.forEach((g) => k.put("groups", { ...g, posts: [...(g.posts || []), { id: uid(), date: nowStamp(), text, author: c.id, type: "result" }] }, true));
  const resultadosGrupo = () => {
    const mem = [...new Set(grp.flatMap((g) => g.members || []))];
    const rows = k.d.arr("tasks").filter((x) => mem.includes(x.clientId) && x.done && x.type === "workout" && ((x.wid && x.wid === t.wid) || x.title === t.title))
      .map((x) => ({ x, vol: (x.items || []).reduce((a: number, it: any, i: number) => a + (isEx(it) ? (num(x.loads?.[i]) || 0) * (num(it.sets) || 0) * repsN(it.reps) : 0), 0) }))
      .sort((a, b) => b.vol - a.vol);
    capa.abrir("Resultados del grupo", <>
      <p className="muted" style={{ margin: 0 }}>{t.title} · volumen total (series × reps × kg)</p>
      {rows.length ? rows.map((r, i) => (
        <div key={r.x.id} className="row" style={{ flexWrap: "nowrap", borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
          <b style={{ width: 24 }}>{i + 1}</b><span className={"av " + (r.x.clientId === c.id ? "y" : "")} style={{ width: 30, height: 30, fontSize: 11 }}>{ini(k.d.cname(r.x.clientId))}</span>
          <span className="grow"><b style={{ display: "block" }}>{r.x.clientId === c.id ? "Tú" : firstN(k.S.clients[r.x.clientId])}</b><span className="muted" style={{ fontSize: 12 }}>{fd(r.x.date)}{r.x.rpe ? " · RPE " + r.x.rpe : ""}</span></span>
          <b>{Math.round(r.vol).toLocaleString("es-ES")} kg</b></div>
      )) : <p className="muted">Aún no hay resultados.</p>}
    </>);
  };
  const head = <div className="muted">{TT[t.type]?.[0]} · {DIA[pd(t.date).getDay()]} {fd(t.date)}{t.programName ? " · " + t.programName : ""}</div>;
  const shareChk = grp.length > 0 && (t.type === "workout" || t.type === "cardio") && <label style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 500 }}><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} style={{ width: 20, minHeight: 20 }} />Compartir el resultado con mi grupo</label>;
  const grpBtn = grp.length > 0 && t.type === "workout" && <button className="s" onClick={resultadosGrupo}><Icono k="group" />Resultados del grupo</button>;
  const herramientas = <button className="s" onClick={() => capa.abrir("Cronómetro", <Crono />)}><Icono k="clock" />Cronómetro</button>;

  if (t.done || t.result === "missed") {
    let n = 0;
    return <>
      {head}
      <div className="card f">
        <span className={"pill " + (t.done ? "ok" : "bad")} style={{ alignSelf: "flex-start" }}>{tState(t)}</span>
        {t.res && <span>Resultado: <b>{cardioTxt(t.res)}</b>{t.res.dist && t.res.mins ? " · ritmo " + pace(t.res) + " /km" : ""}</span>}
        {t.rpe && <span>Esfuerzo: <b>{t.rpe}/10</b></span>}
        {t.note && <span style={{ whiteSpace: "pre-wrap" }}>{t.note}</span>}
      </div>
      {t.type === "workout" && t.wtype !== "simple" && <div className="scroll"><table><tbody>{(t.items || []).map((it: any, i: number) => it.kind === "block"
        ? <tr key={i}><td colSpan={4} style={{ background: "var(--blk)", color: "#fff", fontWeight: 700 }}>{it.title || "Bloque"}</td></tr>
        : it.kind === "rest" ? <tr key={i}><td colSpan={4} className="muted">Descansa durante {it.secs}</td></tr>
          : <tr key={i}><td>{++n}</td><td><b>{k.d.exName(it.ex)}</b></td><td>{it.sets} × {it.reps}</td><td><b>{t.loads?.[i] || it.load || "—"}</b></td></tr>)}</tbody></table></div>}
      <div className="row">{grpBtn}<button onClick={() => { k.put("tasks", { ...t, done: false, doneAt: "", rpe: "", result: "" }); k.toast("Tarea pendiente de nuevo"); }}>Volver a pendiente</button></div>
    </>;
  }

  if (t.type === "workout" && t.wtype !== "simple") {
    let n = 0;
    const terminar = () => {
      const loads: string[] = [];
      let tot = 0, ok = 0;
      (t.items || []).forEach((it: any, i: number) => {
        if (!isEx(it)) { loads[i] = ""; return; }
        const ns = Math.max(1, Math.min(12, num(it.sets) || 1));
        let mx: number | null = null;
        for (let si = 0; si < ns; si++) { tot++; const x = sets[i + "." + si] || {}; if (x.ok) ok++; const kg = num(x.kg ?? it.load); if (kg != null && (mx == null || kg > mx)) mx = kg; }
        loads[i] = mx == null ? "" : String(mx);
      });
      const res = ok === 0 || ok === tot ? "completed" : "partial";
      if (share) compartir(`${firstN(c)} ha completado «${t.title}»${res === "partial" ? " (parcial)" : ""} · RPE ${rpe}${note ? "\n" + note : ""}`);
      k.put("tasks", { ...t, done: true, result: res, doneAt: nowStamp(), rpe: String(rpe), loads, sets, note, fromApp: true, seen: false });
      k.toast(res === "partial" ? "Entreno guardado como parcial" : "¡Entreno completado!");
      volver();
    };
    return <>
      {head}
      <div className="row">{herramientas}<button className="s" onClick={() => capa.abrir("Calculadora de RM", <CalculadoraRM />)}><Icono k="calc" />Calculadora RM</button>{grpBtn}</div>
      {(t.items || []).map((it: any, i: number) => {
        if (it.kind === "block") return <div key={i} className="pblk" style={{ background: "#121212", color: "#fff", fontWeight: 700, borderRadius: 10, padding: "8px 12px" }}>{it.title || "Bloque"}{it.desc && <small style={{ display: "block", fontWeight: 400, opacity: .8 }}>{it.desc}</small>}</div>;
        if (it.kind === "rest") return <button key={i} className="rst" style={{ justifyContent: "flex-start", width: "100%", minHeight: 44 }} onClick={() => capa.abrir("Cronómetro", <Crono modo0="timer" preset={secsOf(it.secs)} auto />)}><Icono k="clock" /><span style={{ textAlign: "start" }}>Descansa durante {it.secs}</span><Icono k="play" /></button>;
        n++;
        const e = k.d.exById(it.ex);
        const ns = Math.max(1, Math.min(12, num(it.sets) || 1));
        return (
          <div key={i} className="card" style={{ padding: 12 }}>
            <div className="row" style={{ flexWrap: "nowrap" }}><span className="num" style={{ display: "inline-grid", placeItems: "center", width: 28, height: 28, borderRadius: 8, background: "var(--soft)", fontWeight: 700, fontSize: 13, flex: "none" }}>{n}</span><b className="grow">{k.d.exName(it.ex)}</b>{it.ss && <span className="pill y">Superserie</span>}</div>
            {e?.video && <div style={{ marginTop: 8 }}><Miniatura url={e.video} alt={k.d.exName(it.ex)} sinVideo={null} alto={150} /></div>}
            <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{it.sets} series × {it.reps}{it.rest ? " · " + it.rest + " de descanso" : ""}</div>
            {it.note && <div style={{ fontSize: 13, marginTop: 4, fontWeight: 600 }}>{it.note}</div>}
            {e?.cues && <details style={{ fontSize: 13 }}><summary className="muted" style={{ cursor: "pointer" }}>Instrucciones</summary>{e.cues}</details>}
            <div className="setrow muted" style={{ fontSize: 12, fontWeight: 600 }}><span>Serie</span><span>Kg</span><span>Reps</span><span /></div>
            {[...Array(ns)].map((_, si) => {
              const key = i + "." + si;
              const v = sets[key] || {};
              const pon = (o: any) => setSets((x) => ({ ...x, [key]: { ...(x[key] || {}), ...o } }));
              return (
                <div key={si} className="setrow"><b style={{ textAlign: "center" }}>{si + 1}</b>
                  <input inputMode="decimal" value={v.kg ?? String(num(it.load) ?? "")} onChange={(e2) => pon({ kg: e2.target.value })} aria-label={"Kilos serie " + (si + 1)} />
                  <input inputMode="numeric" value={v.reps ?? (String(it.reps).match(/\d+/)?.[0] || "")} onChange={(e2) => pon({ reps: e2.target.value })} aria-label={"Repeticiones serie " + (si + 1)} />
                  <button className={"ok " + (v.ok ? "on" : "")} onClick={() => pon({ ok: !v.ok })} aria-label={"Serie " + (si + 1) + " hecha"} aria-pressed={!!v.ok}><Icono k="check" /></button></div>
              );
            })}
            <div className="row" style={{ marginTop: 8 }}>
              <span className="sp" /><button className="s g" onClick={() => capa.abrir(k.d.exName(it.ex), <Historial k={k} c={c} ex={it.ex} />)}><Icono k="chart" />Historial</button></div>
          </div>
        );
      })}
      <div className="card f"><b>¿Qué esfuerzo te ha supuesto?</b><Esfuerzo v={rpe} set={setRpe} />
        <label>Comentario para tu entrenador<textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="¿Cómo te has sentido?" /></label>{shareChk}</div>
      <button className="p" onClick={terminar}><Icono k="check" />Guardar entrenamiento</button>
      <button className="g" onClick={() => { k.put("tasks", { ...t, done: false, result: "missed", doneAt: nowStamp(), rpe: "", note }); k.toast("Marcado como no realizado"); volver(); }}>No lo he podido hacer</button>
    </>;
  }

  const completar = async () => {
    if (t.type === "metricas") {
      const m = { date: today(), weight: num(med.weight), fat: num(med.fat), waist: num(med.waist), hip: num(med.hip) };
      if (m.weight == null && m.fat == null && m.waist == null) { k.toast("Escribe al menos una medida"); return; }
      k.put("clients", { ...c, metrics: [...(c.metrics || []).filter((x: any) => x.date !== m.date), m] }, true);
    }
    if (t.type === "foto") {
      if (!fotos.length) { k.toast("Elige al menos una foto"); return; }
      const th = (await Promise.all(fotos.slice(0, 3).map((f) => thumb(f)))).filter(Boolean) as string[];
      k.put("clients", { ...c, photos: [...(c.photos || []), ...th.map((src) => ({ date: today(), src }))].slice(-12) }, true);
    }
    const o: any = { ...t, done: true, result: "completed", doneAt: nowStamp(), note, fromApp: true, seen: false };
    if (t.type === "cardio") {
      const r = { dist: num(car.dist), mins: num(car.mins) };
      if (r.dist == null && r.mins == null) { k.toast("Escribe la distancia o el tiempo"); return; }
      o.res = r; o.rpe = String(rpe);
      if (share) compartir(`${firstN(c)} ha completado el cardio «${t.title}»: ${cardioTxt(r)}${r.dist && r.mins ? " · ritmo " + pace(r) + " /km" : ""}`);
    }
    k.put("tasks", o);
    k.toast(t.type === "mensaje" ? "Mensaje leído" : t.type === "cardio" ? "Cardio guardado con éxito" : "Tarea completada");
    volver();
  };
  const medida = (kk: string, l: string, step: string) => <label key={kk}>{l}<input type="number" step={step} value={med[kk]} onChange={(e) => { const v = e.target.value; setMed((x) => ({ ...x, [kk]: v })); }} /></label>;
  return <>
    {head}
    {t.type === "workout" && <><div className="card f" style={{ whiteSpace: "pre-wrap" }}>{t.text || "Sigue las indicaciones de tu entrenador."}</div><div className="row">{herramientas}</div></>}
    {t.type === "habito" && <div className="card f"><b>{t.title}</b><span className="muted">Marca el hábito cuando lo hayas cumplido.</span></div>}
    {t.type === "recordatorio" && <div className="card f"><b style={{ fontSize: 20 }}>{t.time || ""}</b><span style={{ whiteSpace: "pre-wrap" }}>{t.text || t.title}</span></div>}
    {t.type === "cardio" && <>
      <div className="card f">{t.text && <span style={{ whiteSpace: "pre-wrap" }}>{t.text}</span>}{cardioTxt(t) && <span>Objetivo: <b>{cardioTxt(t)}</b></span>}</div>
      <div className="row">{herramientas}</div>
      <div className="card f"><b>Tu resultado</b>
        <div className="f2">
          <label>Distancia recorrida (km)<input type="number" step="0.01" min={0} inputMode="decimal" value={car.dist} onChange={(e) => { const v = e.target.value; setCar((x) => ({ ...x, dist: v })); }} /></label>
          <label>Tiempo (min)<input type="number" min={0} inputMode="numeric" value={car.mins} onChange={(e) => { const v = e.target.value; setCar((x) => ({ ...x, mins: v })); }} /></label>
        </div>
        <b>¿Qué esfuerzo te ha supuesto?</b><Esfuerzo v={rpe} set={setRpe} />{shareChk}</div>
    </>}
    {t.type === "mensaje" && <div className="card f" style={{ whiteSpace: "pre-wrap" }}>{t.msg || ""}</div>}
    {t.type === "nutri" && (k.S.plans[t.planId] ? <PlanVista p={k.S.plans[t.planId]} S={k.S} /> : <p className="muted">Plan no disponible.</p>)}
    {t.type === "metricas" && <div className="card f"><b>Registra tus métricas de hoy</b><div className="f2">{medida("weight", "Peso (kg)", "0.1")}{medida("fat", "% grasa", "0.1")}{medida("waist", "Cintura (cm)", "0.5")}{medida("hip", "Cadera (cm)", "0.5")}</div></div>}
    {t.type === "foto" && <div className="card f"><b>Fotos de progreso</b><span className="muted">Frente, perfil y espalda, con la misma luz cada vez.</span><input type="file" accept="image/*" multiple onChange={(e) => setFotos([...(e.target.files || [])])} /></div>}
    <label>Comentario <small>(opcional)</small><textarea value={note} onChange={(e) => setNote(e.target.value)} /></label>
    <button className="p" onClick={completar}><Icono k="check" />{t.type === "mensaje" ? "Marcar como leído" : t.type === "recordatorio" ? "Entendido" : t.type === "cardio" ? "He completado el cardio" : "Completar"}</button>
  </>;
}
