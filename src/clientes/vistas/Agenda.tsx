"use client";
// Agenda: calendario (mes, semana, día y lista), sesiones agendadas, horario de citas y tipos de sesión.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { coaches } from "../coaches";
import { addD, DIA, DL, ds, eur, fd, fdy, MESL, mon, num, pad, pd, SCOL, today } from "../base";
import { uid } from "../datos";
import { parts, vOk } from "../dominio";
import { useKit, type Kit } from "../kit";
import { Pagina } from "../Marco";
import { vLog } from "../negocio";
import { WD } from "../nutricion";
import { Fld, Icono, Sel, Ta, Tabla } from "../ui";

const caja = { border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px" } as const;
const fila = { display: "flex", gap: 10, alignItems: "center", fontWeight: 500, minHeight: 36 } as const;
const textoSobre = (c: string) => (["#ffd400", "#b89b6a"].includes(c) ? "#121212" : "#fff");

// ===== Sesiones =====
export function sessionForm(k: Kit, s0?: any, preClient?: string, preDate?: string, pre?: any) {
  if (!k.d.arr("clients").length) { k.toast("Primero añade un cliente"); return; }
  const isNew = !s0;
  const st0 = k.d.arr("stypes")[0];
  const s = s0 || { id: uid(), participants: preClient ? [preClient] : [], date: preDate || today(), time: "10:00", dur: st0?.dur || 60, mode: "Presencial", stypeId: st0?.id || "", ...(pre || {}) };
  const ps = parts(s);
  k.form({
    titulo: isNew ? "Nueva sesión" : "Editar sesión",
    cuerpo: <>
      <div className="f2">
        <Sel n="stypeId" l="Tipo de sesión" v={s.stypeId} opts={[["", "Sin tipo"], ...k.d.arr("stypes").map((t) => [t.id, t.name] as [string, string])]} />
        <Sel n="mode" l="Modo" v={s.mode || "Presencial"} opts={["Presencial", "Online"]} />
        <Fld n="date" l="Fecha" v={s.date} t="date" req />
        <Fld n="time" l="Hora" v={s.time} t="time" req />
        <Fld n="dur" l="Duración (min)" v={s.dur} t="number" x={{ min: 5 }} />
        <Sel n="done" l="Estado" v={s.done ? "1" : ""} opts={[["", "Programada"], ["1", "Realizada"]]} />
      </div>
      <fieldset style={{ ...caja, maxHeight: 200, overflow: "auto" }}>
        <legend style={{ fontWeight: 600, fontSize: 14, padding: "0 6px" }}>Participantes</legend>
        {k.d.clientOpts().map(([id, n]: [string, string]) => <label key={id} style={fila}><input type="checkbox" name="p" value={id} defaultChecked={ps.includes(id)} style={{ width: 20, minHeight: 20 }} />{n}</label>)}
      </fieldset>
      {isNew && <>
        <label style={fila}><input type="checkbox" name="voucher" value="1" style={{ width: 20, minHeight: 20 }} />Descontar una sesión del bono de cada participante</label>
        <div className="f2"><Fld n="rep" l="Repetir semanalmente (nº de semanas)" v="1" t="number" x={{ min: 1, max: 26 }} /></div>
      </>}
      <Fld n="note" l="Nota" v={s.note || ""} />
    </>,
    guardar: (f) => {
      const p = ([] as string[]).concat(f.p || []);
      const n = Math.max(1, Math.min(26, +f.rep || 1));
      for (let i = 0; i < n; i++) k.put("sessions", { ...s, stypeId: f.stypeId, mode: f.mode, time: f.time, note: f.note, id: i ? uid() : s.id, date: addD(f.date, i * 7), dur: num(f.dur) || 60, done: !!f.done, participants: p, clientId: null }, i < n - 1);
      if (f.voucher) {
        let used = 0;
        p.forEach((cid) => { const v = k.d.arr("vouchers").find((x) => x.clientId === cid && vOk(x)); if (v) { k.put("vouchers", { ...v, used: v.used + 1, log: vLog(v, "Sesión del " + fd(f.date)) }, true); used++; } });
        k.pintar();
        k.toast(used ? `Sesión guardada · ${used} bonos descontados` : "Sesión guardada · ningún participante tenía bono");
      } else k.toast(n > 1 ? n + " sesiones creadas" : "Sesión guardada");
    },
    borrar: isNew ? null : () => k.del("sessions", s.id, "Sesión"),
  });
}

function TarjetaSesion({ k, s }: { k: Kit; s: any }) {
  const ps = parts(s);
  const cap = k.d.stOf(s)?.capacity || s.capacity;
  return (
    <div className={"ses " + (s.done ? "done" : "")} style={{ borderLeftColor: k.d.sesColor(s) }} tabIndex={0} role="button"
      onClick={() => sessionForm(k, s)} onKeyDown={(e) => { if (e.key === "Enter") sessionForm(k, s); }}>
      <b>{s.time} · {k.d.sesName(s)}</b>
      <span className="muted">{ps.length === 1 ? k.d.cname(ps[0]) : ps.length + " participantes"}{cap ? " · " + ps.length + "/" + cap : ""} · {s.mode || "Presencial"}</span>
    </div>
  );
}

export function Calendario() {
  const k = useKit();
  const v: string = k.ui.agv || "semana";
  const off: number = k.ui.agw || 0;
  const filtro: string = k.ui.agf || "";
  const t = today();
  const ss = k.d.arr("sessions").filter((s) => !filtro || s.stypeId === filtro);
  const orden = (l: any[]) => l.sort((a, b) => ((a.time || "") < (b.time || "") ? -1 : 1));
  const clientes = k.d.arr("clients");
  const cumple = (d: string) => clientes.filter((c) => c.birth && c.birth.slice(5) === d.slice(5)).map((c) => <span key={c.id} className="pill y" style={{ whiteSpace: "normal" }}>Cumpleaños de {c.name}</span>);
  let titulo = "";
  let cuerpo: React.ReactNode = null;
  if (v === "mes") {
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + off);
    const first = ds(base);
    const start = mon(first);
    const cells = [...Array(42)].map((_, i) => addD(start, i));
    titulo = MESL[base.getMonth()][0].toUpperCase() + MESL[base.getMonth()].slice(1) + " " + base.getFullYear();
    cuerpo = <div className="cal">{DL.map((d) => <div key={d} className="dh">{d}</div>)}{cells.map((d) => {
      const l = orden(ss.filter((s) => s.date === d));
      return (
        <div key={d} className={"c " + (d.slice(0, 7) !== first.slice(0, 7) ? "out " : "") + (d === t ? "td" : "")}>
          <div className="n">{pd(d).getDate()}</div>
          {l.slice(0, 3).map((s) => <span key={s.id} className="chip" style={{ background: k.d.sesColor(s), color: textoSobre(k.d.sesColor(s)) }} role="button" tabIndex={0} onClick={() => sessionForm(k, s)}>{s.time} {k.d.sesName(s)}</span>)}
          {l.length > 3 && <span className="muted" style={{ fontSize: 12 }}>+{l.length - 3} más</span>}
        </div>
      );
    })}</div>;
  } else if (v === "dia") {
    const d = addD(t, off);
    titulo = DIA[pd(d).getDay()] + " " + fdy(d);
    const l = orden(ss.filter((s) => s.date === d));
    cuerpo = <>{cumple(d)}<div className="grid" style={{ gap: 8 }}>{l.length ? l.map((s) => <TarjetaSesion key={s.id} k={k} s={s} />) : <p className="muted">Sin sesiones este día.</p>}</div></>;
  } else if (v === "lista") {
    const from = addD(t, off * 30), to = addD(from, 29);
    titulo = `Del ${fd(from)} al ${fd(to)}`;
    const l = ss.filter((s) => s.date >= from && s.date <= to).sort((a, b) => ((a.date + a.time) < (b.date + b.time) ? -1 : 1));
    const g: Record<string, any[]> = {};
    l.forEach((s) => { (g[s.date] = g[s.date] || []).push(s); });
    cuerpo = Object.keys(g).length ? Object.entries(g).map(([d, xs]) => <div key={d}><h3 style={{ margin: "14px 0 6px" }}>{DIA[pd(d).getDay()]} {fdy(d)}</h3>{xs.map((s) => <TarjetaSesion key={s.id} k={k} s={s} />)}</div>) : <p className="muted">Sin sesiones en este periodo.</p>;
  } else {
    const ws = addD(mon(t), off * 7);
    const days = [...Array(7)].map((_, i) => addD(ws, i));
    titulo = `Semana del ${fd(days[0])} al ${fd(days[6])}`;
    cuerpo = <div className="week">{days.map((d) => (
      <div key={d} className={"day " + (d === t ? "td" : "")}>
        <h3><span>{DIA[pd(d).getDay()]} {pd(d).getDate()}</span><button className="s g ic" style={{ minHeight: 30, width: 30 }} onClick={() => sessionForm(k, undefined, undefined, d)} aria-label={"Añadir sesión el " + fd(d)}><Icono k="plus" /></button></h3>
        {cumple(d)}
        {orden(ss.filter((s) => s.date === d)).map((s) => <TarjetaSesion key={s.id} k={k} s={s} />)}
      </div>
    ))}</div>;
  }
  return (
    <Pagina sec="agenda" sub="calendario">
      <div className="head">
        <div><h1>Agenda</h1><p className="muted" style={{ margin: "4px 0 0" }}>{titulo}</p></div>
        <div className="row">
          <button className="ic" onClick={() => k.setUi({ agw: off - 1 })} aria-label="Anterior"><Icono k="left" /></button>
          <button onClick={() => k.setUi({ agw: 0 })}>Hoy</button>
          <button className="ic" onClick={() => k.setUi({ agw: off + 1 })} aria-label="Siguiente"><Icono k="right" /></button>
          <select value={v} onChange={(e) => k.setUi({ agv: e.target.value, agw: 0 })} aria-label="Vista" style={{ width: "auto", borderRadius: 999 }}>
            {[["mes", "Mes"], ["semana", "Semana"], ["dia", "Día"], ["lista", "Lista"]].map(([kk, l]) => <option key={kk} value={kk}>{l}</option>)}
          </select>
          <select value={filtro} onChange={(e) => k.setUi({ agf: e.target.value })} aria-label="Filtrar por tipo de sesión" style={{ width: "auto", borderRadius: 999 }}>
            <option value="">Todos los tipos</option>{k.d.arr("stypes").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <button className="p" onClick={() => sessionForm(k)}><Icono k="plus" />Crear</button>
        </div>
      </div>
      {cuerpo}
    </Pagina>
  );
}

export function Sesiones() {
  const k = useKit();
  const ss = k.d.arr("sessions").sort((a, b) => (a.date < b.date ? 1 : -1));
  const t = today();
  return (
    <Pagina sec="agenda" sub="sesiones">
      <div className="head"><h1>Sesiones agendadas <sup>{ss.length}</sup></h1></div>
      <Tabla rows={ss} find={(s) => k.d.sesName(s) + " " + parts(s).map(k.d.cname).join(" ")} ph="Buscar por cliente o tipo…"
        actions={<button className="p" onClick={() => sessionForm(k)}><Icono k="plus" />Crear</button>}
        empty="Todavía no hay sesiones."
        cols={[
          { l: "Fecha", v: (s) => <><b>{fd(s.date)}</b> {s.time}</>, s: (s) => s.date + " " + s.time },
          { l: "Tipo", v: (s) => <span className="row"><span className="dot" style={{ background: k.d.sesColor(s) }} />{k.d.sesName(s)}</span>, s: (s) => k.d.sesName(s) },
          { l: "Participantes", v: (s) => parts(s).map(k.d.cname).join(", ") || "—" },
          { l: "Modo", v: (s) => s.mode || "Presencial" },
          { l: "Duración", v: (s) => s.dur + " min" },
          { l: "Estado", v: (s) => (s.done ? <span className="pill ok">Realizada</span> : s.date < t ? <span className="pill bad">Sin cerrar</span> : <span className="pill">Programada</span>), s: (s) => (s.done ? 2 : s.date < t ? 0 : 1) },
          { l: "", v: (s) => <button className="s" onClick={() => sessionForm(k, s)}>Abrir</button> },
        ]} />
    </Pagina>
  );
}

// ===== Horario de citas =====
const toM = (t: string) => { const [a, b] = (t || "0:0").split(":").map(Number); return a * 60 + b; };
export function huecos(k: Kit, h: any, d: string) {
  const wd = (pd(d).getDay() + 6) % 7;
  const dur = +h.dur || 60;
  const out: string[] = [];
  (h.hours?.[wd] || []).forEach(([a, b]: [string, string]) => {
    let m = toM(a);
    const fin = toM(b);
    while (m + dur <= fin) { out.push(pad(Math.floor(m / 60)) + ":" + pad(m % 60)); m += dur; }
  });
  const ses = k.d.arr("sessions");
  return out.filter((t) => !ses.some((s) => s.date === d && Math.abs(toM(s.time) - toM(t)) < Math.max(+s.dur || 60, dur) && (!h.org || s.org === h.org || !s.org)));
}

function horarioForm(k: Kit, h0?: any) {
  const isNew = !h0;
  const h = h0 || { id: uid(), mode: "Presencial", dur: 60, stypeId: k.d.arr("stypes")[0]?.id || "", hours: { 0: [["09:00", "13:00"]], 1: [["09:00", "13:00"]], 2: [["09:00", "13:00"]], 3: [["09:00", "13:00"]], 4: [["09:00", "13:00"]] } };
  const hv = (i: number) => (h.hours?.[i] || []).map(([a, b]: [string, string]) => a + "-" + b).join(", ");
  k.form({
    titulo: isNew ? "Crear horario de citas" : "Editar horario de citas",
    cuerpo: <>
      <Fld n="title" l="Título" v={h.title} req x={{ placeholder: "Ej.: Valoración inicial" }} />
      <div className="f2">
        <Sel n="mode" l="Modo" v={h.mode} opts={["Presencial", "Online"]} />
        <Sel n="org" l="Organizador" v={h.org || ""} opts={[["", "Yo"], ...coaches(k.d.arr("team"), h.org)]} />
        <Sel n="stypeId" l="Tipo de sesión" v={h.stypeId} opts={[["", "Sin tipo"], ...k.d.arr("stypes").map((t) => [t.id, t.name] as [string, string])]} />
        <Fld n="dur" l="Duración de cada cita (min)" v={h.dur} t="number" x={{ min: 10, step: 5 }} />
      </div>
      <Ta n="desc" l="Descripción" v={h.desc} />
      <h3 style={{ margin: "6px 0 0" }}>Horas disponibles</h3>
      <p className="muted" style={{ margin: 0 }}>Franjas como 09:00-13:00, 16:00-20:00. Déjalo vacío si no trabajas ese día.</p>
      <div className="f2">{WD.map((d, i) => <Fld key={d} n={"h" + i} l={d} v={hv(i)} x={{ placeholder: "09:00-13:00" }} />)}</div>
    </>,
    guardar: (f) => {
      const hours: Record<number, [string, string][]> = {};
      for (let i = 0; i < 7; i++) {
        const r = String(f["h" + i] || "").split(",").map((x) => x.trim().match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/)).filter(Boolean).map((m) => [m![1].padStart(5, "0"), m![2].padStart(5, "0")] as [string, string]);
        if (r.length) hours[i] = r;
      }
      k.put("schedules", { ...h, title: f.title, mode: f.mode, org: f.org, stypeId: f.stypeId, dur: num(f.dur) || 60, desc: f.desc, hours });
      k.toast("Horario guardado");
    },
    borrar: isNew ? null : () => k.del("schedules", h.id, "Horario"),
  });
}

export function Horarios() {
  const k = useKit();
  const hs = k.d.arr("schedules");
  const dias = [...Array(7)].map((_, i) => addD(today(), i + 1));
  return (
    <Pagina sec="agenda" sub="horarios">
      <div className="head">
        <div><h1>Horario de citas <sup>{hs.length}</sup></h1><p className="muted" style={{ margin: "4px 0 0" }}>Define tus horas disponibles y reserva huecos para tus clientes en un clic.</p></div>
        <button className="p" onClick={() => horarioForm(k)}><Icono k="plus" />Crear horario</button>
      </div>
      {hs.length ? hs.map((h) => {
        const st = k.d.stOf(h);
        return (
          <div key={h.id} className="card" style={{ marginBottom: 14 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div><h2 style={{ margin: 0 }}>{h.title}</h2>
                <div className="row" style={{ marginTop: 4 }}>
                  <span className="pill">{h.mode}</span><span className="pill">{h.dur} min</span>
                  {st && <span className="pill"><span className="dot" style={{ background: st.color }} />{st.name}</span>}
                  <span className="muted">Organiza: {h.org ? k.S.team[h.org]?.name || "—" : "Yo"}</span>
                </div></div>
              <button className="s" onClick={() => horarioForm(k, h)}>Editar</button>
            </div>
            {h.desc && <p className="muted">{h.desc}</p>}
            <h3>Próximos huecos libres</h3>
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,130px),1fr))", gap: 8 }}>
              {dias.map((d) => {
                const sl = huecos(k, h, d);
                return (
                  <div key={d} className="dcol" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 8 }}>
                    <b style={{ fontSize: 13 }}>{DIA[pd(d).getDay()]} {fd(d)}</b>
                    {sl.length ? sl.slice(0, 6).map((t) => <button key={t} className="s" style={{ marginTop: 4, width: "100%" }} onClick={() => sessionForm(k, undefined, undefined, d, { time: t, dur: h.dur, mode: h.mode, stypeId: h.stypeId, org: h.org, note: h.title })}>{t}</button>)
                      : <div className="muted" style={{ fontSize: 13 }}>Sin huecos</div>}
                    {sl.length > 6 && <div className="muted" style={{ fontSize: 12 }}>+{sl.length - 6} más</div>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      }) : <div className="empty"><h2>Sin horarios</h2><p>Crea un horario con tus horas disponibles cada día de la semana.</p></div>}
    </Pagina>
  );
}

// ===== Tipos de sesión =====
function CamposTipo({ t }: { t: any }) {
  const [nombre, setNombre] = useState<string>(t.name || "");
  const [color, setColor] = useState<string>(t.color);
  const [cap, setCap] = useState<string>(String(t.capacity || 1));
  const n = nombre || "Título de la sesión";
  return (
    <>
      <p className="muted" style={{ margin: 0 }}>Personaliza y ordena tus sesiones, horarios y bonos.</p>
      <label>Nombre del tipo de sesión <small>visible para tus clientes</small>
        <input id="f-name" name="name" type="text" required defaultValue={t.name || ""} placeholder="Ej.: Entrenamiento personal" onChange={(e) => setNombre(e.target.value)} /></label>
      <div><b style={{ fontSize: 14 }}>Color</b>
        <div className="colors" style={{ marginTop: 8 }}>{SCOL.map((c) => (
          <label key={c}><input type="radio" name="color" value={c} defaultChecked={c === t.color} aria-label={"Color " + c} onChange={() => setColor(c)} /><span style={{ background: c }} /></label>
        ))}</div></div>
      <div className="f2">
        <label>Plazas<input name="capacity" type="number" min={1} max={200} defaultValue={t.capacity} onChange={(e) => setCap(e.target.value)} /></label>
        <Fld n="dur" l="Duración (min)" v={t.dur} t="number" x={{ min: 5 }} />
        <Fld n="price" l="Precio por sesión (€)" v={t.price} t="number" x={{ min: 0, step: 0.01 }} />
      </div>
      <div><b style={{ fontSize: 14 }}>Vista previa</b>
        <div className="prev" style={{ marginTop: 6 }}>
          <div className="row"><span className="dot" style={{ background: color, width: 14, height: 14 }} /><b>{n}</b></div>
          <div className="row" style={{ marginTop: 6 }}><span className="pill" style={{ background: color, borderColor: color, color: textoSobre(color) }}>{n}</span><span className="pill k">Presencial</span><span className="pill">Recurrente</span></div>
          <p className="muted" style={{ margin: "6px 0 0" }}>10:00 - 11:00 · 0/{cap || 1} plazas</p>
        </div></div>
    </>
  );
}

function tipoForm(k: Kit, t0?: any) {
  const isNew = !t0;
  const t = t0 || { id: uid(), color: SCOL[0], capacity: 1, dur: 60 };
  k.form({
    titulo: isNew ? "Nuevo tipo de sesión" : "Editar tipo de sesión",
    cuerpo: <CamposTipo t={t} />,
    guardar: (f) => { k.put("stypes", { ...t, ...f, capacity: num(f.capacity) || 1, dur: num(f.dur) || 60, price: num(f.price) }); k.toast("Tipo de sesión guardado"); },
    borrar: isNew ? null : () => k.del("stypes", t.id, "Tipo de sesión"),
  });
}

export function Tipos() {
  const k = useKit();
  const ts = k.d.arr("stypes");
  const ses = k.d.arr("sessions");
  return (
    <Pagina sec="agenda" sub="tipos">
      <div className="head"><h1>Tipos de sesión <sup>{ts.length}</sup></h1></div>
      <p className="muted" style={{ marginTop: -8 }}>Los tipos de sesión ordenan tus sesiones y bonos: cada uno con su color, plazas y precio.</p>
      <Tabla rows={ts} find={(s) => s.name} ph="Buscar tipo de sesión"
        actions={<button className="p" onClick={() => tipoForm(k)}><Icono k="plus" />Crear tipo de sesión</button>}
        empty="Crea tu primer tipo de sesión: entrenamiento personal, grupal, online…"
        cols={[
          { l: "Nombre", v: (s) => <b>{s.name}</b>, s: (s) => s.name },
          { l: "Color", v: (s) => <span className="dot" style={{ background: s.color, width: 22, height: 22 }} /> },
          { l: "Plazas", v: (s) => s.capacity || 1 },
          { l: "Duración", v: (s) => (s.dur || 60) + " min" },
          { l: "Precio", v: (s) => (s.price ? eur(s.price) : "—") },
          { l: "Sesiones", v: (s) => ses.filter((x) => x.stypeId === s.id).length },
          { l: "", v: (s) => <div className="row"><button className="s" onClick={() => tipoForm(k, s)}>Editar</button><button className="s g" onClick={() => k.del("stypes", s.id, "Tipo de sesión")}>Eliminar</button></div> },
        ]} />
    </Pagina>
  );
}
