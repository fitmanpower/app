"use client";
// Organización de clientes: grupos (lista y ficha con pestañas), etiquetas, ajustes de la app de la clienta y equipo.
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useState } from "react";
import { fd, fdy, nowStamp, num, today } from "../base";
import { uid } from "../datos";
import { assignProgram, autoTxt } from "../acciones";
import { R, useKit, type Kit } from "../kit";
import { Pagina } from "../Marco";
import { Check, Fld, Icono, Meter, Sel, Ta, Tabla, Who } from "../ui";

const caja = { border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px" } as const;
const fila = { display: "flex", gap: 10, alignItems: "center", fontWeight: 500, minHeight: 36 } as const;
export const RG = { lista: "/clientes/grupos", grupo: (id: string, p = "clientes") => `/clientes/grupos/${id}/${p}` };

// ===== Grupos =====
function grupoForm(k: Kit, g0?: any) {
  const isNew = !g0;
  const g = g0 || { id: uid(), members: [], canComment: true };
  k.form({
    titulo: isNew ? "Crear grupo" : "Editar grupo",
    cuerpo: <>
      <Fld n="name" l="Nombre del grupo" v={g.name} req x={{ placeholder: "Escribe un nombre" }} />
      <Ta n="desc" l="Descripción" v={g.desc} x={{ placeholder: "Escribe una descripción breve…" }} />
      <fieldset style={{ ...caja, maxHeight: 220, overflow: "auto" }}>
        <legend style={{ fontWeight: 600, fontSize: 14, padding: "0 6px" }}>Clientes</legend>
        {k.d.clientOpts().map(([id, n]) => <label key={id} style={fila}><input type="checkbox" name="m" value={id} defaultChecked={(g.members || []).includes(id)} style={{ width: 20, minHeight: 20 }} />{n}</label>)}
      </fieldset>
      <b style={{ fontSize: 14 }}>Permisos</b>
      <Check n="canComment" l="Los miembros pueden comentar en el grupo" v={g.canComment} />
    </>,
    guardar: (f) => { k.put("groups", { ...g, name: f.name, desc: f.desc, members: ([] as string[]).concat(f.m || []), canComment: !!f.canComment }); k.toast("Grupo guardado"); if (isNew) k.go(RG.grupo(g.id)); },
    borrar: isNew ? null : () => { k.del("groups", g.id, "Grupo"); k.go(RG.lista); },
  });
}

export function Grupos() {
  const k = useKit();
  const gs = k.d.arr("groups");
  return (
    <Pagina sec="clientes" sub="grupos">
      <div className="head"><h1>Grupos <sup>{gs.length}</sup></h1></div>
      <Tabla rows={gs} find={(g) => g.name} ph="Buscar grupo" href={(g) => RG.grupo(g.id)}
        actions={<button className="p" onClick={() => grupoForm(k)}><Icono k="plus" />Crear grupo</button>}
        empty="Crea grupos para asignar programas y planes a varios clientes a la vez."
        cols={[
          { l: "Nombre", v: (g) => <b>{g.name}</b>, s: (g) => g.name },
          { l: "Descripción", v: (g) => g.desc || "" },
          { l: "Clientes", v: (g) => (g.members || []).length, s: (g) => (g.members || []).length },
          { l: "Programas asignados", v: (g) => (g.programs || []).length },
          { l: "Publicaciones", v: (g) => (g.posts || []).length },
        ]} />
    </Pagina>
  );
}

function eventoForm(k: Kit, g: any, e0?: any) {
  const isNew = !e0;
  const x = e0 || { id: uid(), date: today(), time: "10:00" };
  k.form({
    titulo: isNew ? "Nuevo evento del grupo" : "Editar evento",
    cuerpo: <>
      <Fld n="title" l="Título" v={x.title} req x={{ placeholder: "Ej: Quedada para correr" }} />
      <div className="f2"><Fld n="date" l="Fecha" v={x.date} t="date" req /><Fld n="time" l="Hora" v={x.time} t="time" /></div>
      <Fld n="place" l="Lugar" v={x.place} />
      <Ta n="desc" l="Descripción" v={x.desc} />
    </>,
    guardar: (f) => { const ev = { ...x, title: f.title, date: f.date, time: f.time, place: f.place, desc: f.desc }; k.put("groups", { ...g, events: [...(g.events || []).filter((y: any) => y.id !== x.id), ev] }); k.toast("Evento guardado"); },
    borrar: isNew ? null : () => k.put("groups", { ...g, events: (g.events || []).filter((y: any) => y.id !== x.id) }),
  });
}

function planGrupo(k: Kit, g: any) {
  const ps = k.d.arr("plans");
  if (!ps.length) { k.toast("Crea antes un plan nutricional"); return; }
  k.form({
    titulo: "Asignar plan nutricional al grupo", ok: "Asignar",
    cuerpo: <Sel n="pid" l="Plan" v={ps[0].id} opts={ps.map((p) => [p.id, p.name] as [string, string])} />,
    guardar: (f) => { (g.members || []).forEach((cid: string) => { const c = k.S.clients[cid]; if (c) k.put("clients", { ...c, nutritionId: f.pid }, true); }); k.pintar(); k.toast("Plan asignado a " + (g.members || []).length + " clientes"); },
  });
}

const PG: [string, string][] = [["clientes", "Clientes"], ["publicaciones", "Publicaciones"], ["eventos", "Eventos"], ["programas", "Programas"]];

export function Grupo({ id, pestana }: { id: string; pestana: string }) {
  const k = useKit();
  const [post, setPost] = useState("");
  const g = k.S.groups[id];
  if (!g) return <Pagina sec="clientes" sub="grupos"><h1>Grupo no encontrado</h1><Link href={RG.lista}>Volver a grupos</Link></Pagina>;
  const t = PG.some(([x]) => x === pestana) ? pestana : "clientes";
  const ms = (g.members || []).map((i: string) => k.S.clients[i]).filter(Boolean);
  let cuerpo: React.ReactNode;
  if (t === "clientes") {
    cuerpo = ms.length ? <ul className="list">{ms.map((c: any) => (
      <li key={c.id}><Who c={c} sub={c.goal} href={R.ficha(c.id)} /><span className="grow" /><Meter v={k.d.compliance(c.id)} /><Link className="s hbtn" href={R.ficha(c.id)}>Ver ficha</Link></li>
    ))}</ul> : <p className="muted">Sin clientes. Añádelos desde Editar.</p>;
  } else if (t === "eventos") {
    const evs = (g.events || []).slice().sort((a: any, b: any) => (a.date < b.date ? -1 : 1));
    cuerpo = <>
      <div className="row" style={{ marginBottom: 12 }}><span className="muted grow">Los eventos aparecen en el calendario de la app de cada miembro.</span><button className="p" onClick={() => eventoForm(k, g)}><Icono k="plus" />Nuevo evento</button></div>
      {evs.length ? <ul className="list">{evs.map((e: any) => (
        <li key={e.id}><b style={{ width: 110, flex: "none" }}>{fd(e.date)}{e.time ? " · " + e.time : ""}</b>
          <div className="grow"><b>{e.title}</b><div className="muted" style={{ fontSize: 13 }}>{e.place || ""}{e.place && e.desc ? " · " : ""}{e.desc || ""}</div></div>
          <button className="s" onClick={() => eventoForm(k, g, e)}><Icono k="edit" />Editar</button></li>
      ))}</ul> : <p className="muted">Sin eventos. Crea quedadas, retos o sesiones especiales para el grupo.</p>}
    </>;
  } else if (t === "publicaciones") {
    cuerpo = <>
      <div className="card f" style={{ marginBottom: 12 }}>
        <label>Nueva publicación para el grupo<textarea value={post} onChange={(e) => setPost(e.target.value)} placeholder="Escribe un aviso para todos los miembros" /></label>
        <div className="row"><span className="muted grow">{g.canComment ? "Los miembros pueden comentar" : "Solo tú puedes publicar"}</span>
          <button className="p" disabled={!post.trim()} onClick={() => { k.put("groups", { ...g, posts: [...(g.posts || []), { id: uid(), date: nowStamp(), text: post.trim() }] }); setPost(""); k.toast("Publicado en el grupo"); }}>Publicar</button></div>
      </div>
      {(g.posts || []).length ? (g.posts || []).slice().reverse().map((x: any) => (
        <div key={x.id} className="card" style={{ marginBottom: 8 }}>
          <div className="muted" style={{ fontSize: 13 }}>{x.author ? k.d.cname(x.author) + (x.type === "result" ? " · resultado compartido" : " · comentario") + " · " : ""}{x.date}</div>
          <div style={{ whiteSpace: "pre-wrap" }}>{x.text}</div>
        </div>
      )) : <p className="muted">Sin publicaciones.</p>}
    </>;
  } else {
    cuerpo = (g.programs || []).length ? <ul className="list">{g.programs.map((x: any, i: number) => (
      <li key={i}><b className="grow">{k.S.programs[x.pid]?.name || "Programa eliminado"}</b><span className="muted">Desde {fdy(x.start)}</span></li>
    ))}</ul> : <p className="muted">Sin programas asignados.</p>;
  }
  return (
    <Pagina sec="clientes" sub="grupos" mas={g.name}>
      <div className="head">
        <div className="row"><button className="ic" onClick={() => k.go(RG.lista)} aria-label="Volver"><Icono k="left" /></button><div><h1>{g.name}</h1><span className="muted">{g.desc || ""}</span></div></div>
        <div className="row">
          <button onClick={() => grupoForm(k, g)}><Icono k="edit" />Editar</button>
          <button onClick={() => { if (!(g.members || []).length) { k.toast("El grupo no tiene clientes"); return; } assignProgram(k, g.members, id); }}><Icono k="grid" />Asignar programa</button>
          <button className="p" onClick={() => planGrupo(k, g)}><Icono k="bowl" />Asignar plan nutricional</button>
        </div>
      </div>
      <div className="tabs">{PG.map(([x, l]) => <Link key={x} href={RG.grupo(id, x)} className={"tabl " + (t === x ? "on" : "")} aria-current={t === x ? "page" : undefined}>{l}</Link>)}</div>
      {cuerpo}
    </Pagina>
  );
}

// ===== Etiquetas =====
function etiquetaForm(k: Kit, name?: string) {
  const t = (name && k.d.tagRec(name)) || { id: uid(), name: name || "" };
  const isNew = !name;
  k.form({
    titulo: isNew ? "Nueva etiqueta" : "Etiqueta · " + name,
    cuerpo: <>
      <Fld n="name" l="Nombre de la etiqueta" v={t.name} req />
      <h3 style={{ margin: "6px 0 0" }}>Automatizaciones</h3>
      <p className="muted" style={{ margin: 0 }}>Se aplican al añadir esta etiqueta a un cliente.</p>
      <Sel n="programId" l="Asignar programa (empieza al día siguiente)" v={t.programId || ""} opts={[["", "Ninguno"], ...k.d.arr("programs").map((x) => [x.id, x.name] as [string, string])]} />
      <Sel n="planId" l="Asignar plan nutricional" v={t.planId || ""} opts={[["", "Ninguno"], ...k.d.arr("plans").map((x) => [x.id, x.name] as [string, string])]} />
      <Sel n="groupId" l="Añadir al grupo" v={t.groupId || ""} opts={[["", "Ninguno"], ...k.d.arr("groups").map((x) => [x.id, x.name] as [string, string])]} />
    </>,
    guardar: (f) => {
      const nn = String(f.name || "").trim();
      if (!nn) return false;
      k.put("tags", { ...t, ...f, name: nn }, true);
      if (name && nn !== name) k.d.arr("clients").filter((c) => (c.tags || []).includes(name)).forEach((c) => k.put("clients", { ...c, tags: c.tags.map((x: string) => (x === name ? nn : x)) }, true));
      k.pintar();
      k.toast("Etiqueta guardada");
    },
  });
}

export function Etiquetas() {
  const k = useKit();
  const clientes = k.d.arr("clients");
  const rows = k.d.tagNames().map((n) => ({ id: n, t: n, cs: clientes.filter((c) => (c.tags || []).includes(n)), r: k.d.tagRec(n) }));
  const borrar = (n: string) => {
    const t = k.d.tagRec(n);
    if (t) k.del("tags", t.id);
    clientes.filter((c) => (c.tags || []).includes(n)).forEach((c) => k.put("clients", { ...c, tags: c.tags.filter((x: string) => x !== n) }, true));
    k.pintar();
    k.toast("Etiqueta borrada");
  };
  return (
    <Pagina sec="clientes" sub="etiquetas">
      <div className="head"><h1>Etiquetas <sup>{rows.length}</sup></h1></div>
      <Tabla rows={rows} find={(r) => r.t} ph="Buscar etiquetas"
        actions={<button className="p" onClick={() => etiquetaForm(k)}><Icono k="plus" />Añadir nueva etiqueta</button>}
        empty="Crea etiquetas para agrupar clientes y automatizar lo que reciben."
        cols={[
          { l: "Etiqueta", v: (r) => <span className="pill y">{r.t}</span>, s: (r) => r.t },
          { l: "Clientes", v: (r) => r.cs.length, s: (r) => r.cs.length },
          { l: "Automatizaciones", v: (r) => { const a = autoTxt(k, r.r); return a.length ? a.map((x) => <span key={x} className="pill" style={{ marginInlineEnd: 4 }}>{x}</span>) : <span className="muted">Ninguna</span>; } },
          { l: "", v: (r) => <div className="row">
            <button className="s" onClick={() => etiquetaForm(k, r.t)}>Detalles</button>
            <button className="s" onClick={() => assignProgram(k, r.cs.map((c) => c.id))}>Asignar programa</button>
            <button className="s g" onClick={() => borrar(r.t)}>Borrar</button>
          </div> },
        ]} />
      <p className="note">Cuando añades una etiqueta a un cliente, se le asigna lo que indiquen sus automatizaciones.</p>
    </Pagina>
  );
}

// ===== Ajustes de la app de la clienta =====
export function AjustesApp() {
  const k = useKit();
  const cf = k.d.CFG();
  const fs = k.d.arr("forms");
  const guardar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    k.put("settings", {
      ...cf, id: "app", welcome: (f.welcome || "").trim(), welcomeVideo: (f.welcomeVideo || "").trim(), altaVideo: (f.altaVideo || "").trim(), appLogo: (f.appLogo || "").trim(), altaFrase: !!f.altaFrase, altaClaves: (f.altaClaves || "").trim(), initialFormId: f.initialFormId || "",
      bookAhead: Math.max(1, num(f.bookAhead) || 7), viewAhead: Math.max(0, num(f.viewAhead) || 0), cancelHours: Math.max(0, num(f.cancelHours) ?? 24),
      recovery: !!f.recovery, recoveryDays: Math.max(0, num(f.recoveryDays) || 0),
    });
    k.toast("Ajustes guardados");
  };
  return (
    <Pagina sec="clientes" sub="ajustes-app">
      <form onSubmit={guardar}>
        <div className="head"><div><h1>App del cliente</h1><span className="muted">Lo que ven tus clientes en su app y las reglas de reserva.</span></div><Link className="s hbtn" href={R.app()}><Icono k="phone" />Abrir la app del cliente</Link></div>
        <div className="grid g2">
          <div className="card f"><h2 style={{ margin: 0 }}>Bienvenida</h2>
            <label>Mensaje de bienvenida<textarea name="welcome" defaultValue={cf.welcome} placeholder="Ej: ¡Hola! Aquí tienes tu plan. Escríbeme por la comunidad si tienes dudas." /></label>
            <label>Vídeo de bienvenida <small>(enlace https)</small><input name="welcomeVideo" type="url" defaultValue={cf.welcomeVideo} placeholder="https://" /></label>
            <label>Logo de la app <small>(enlace https; vacío = logo de FitManPower)</small><input name="appLogo" type="url" defaultValue={cf.appLogo} placeholder="https://" /></label>
            <label>Vídeo obligatorio al terminar el alta <small>(YouTube; vacío = sin vídeo)</small><input name="altaVideo" type="url" defaultValue={cf.altaVideo} placeholder="https://youtu.be/…" /></label>
            <Check n="altaFrase" l="Tras el vídeo, escribe una frase con sus palabras clave y la envía por WhatsApp a su grupo" v={cf.altaFrase} />
            <label>Palabras clave del vídeo <small>(separadas por comas; la frase debe llevarlas todas; vacío = no se comprueba)</small><input name="altaClaves" defaultValue={cf.altaClaves} placeholder="p. ej. compromiso, constancia" /></label>
            <p className="note" style={{ margin: 0 }}>Se muestra la primera vez que el cliente abre la app.</p>
            <label>Cuestionario inicial obligatorio<select name="initialFormId" defaultValue={cf.initialFormId}><option value="">Ninguno</option>{fs.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
            <p className="note" style={{ margin: 0 }}>El cliente lo rellena antes de ver su plan.</p>
          </div>
          <div className="card f"><h2 style={{ margin: 0 }}>Reservas y planificación</h2>
            <div className="f2">
              <label>Antelación para reservar (días)<input name="bookAhead" type="number" min={1} max={90} defaultValue={cf.bookAhead} /></label>
              <label>Planificación futura visible (días) <small>0 = toda</small><input name="viewAhead" type="number" min={0} max={365} defaultValue={cf.viewAhead} /></label>
            </div>
            <h3 style={{ margin: "8px 0 0" }}>Política de cancelación</h3>
            <label>Límite para cancelar (horas antes)<input name="cancelHours" type="number" min={0} max={168} defaultValue={cf.cancelHours} /></label>
            <Check n="recovery" l="Generar un bono de recuperación al cancelar" v={cf.recovery} />
            <label>Validez del bono de recuperación (días) <small>0 = ilimitada</small><input name="recoveryDays" type="number" min={0} defaultValue={cf.recoveryDays} /></label>
          </div>
        </div>
        <div className="row" style={{ marginTop: 14 }}><span className="sp" /><button className="p" type="submit">Guardar ajustes</button></div>
      </form>
    </Pagina>
  );
}

// ===== Equipo =====
function colaboradorForm(k: Kit, t0?: any) {
  const isNew = !t0;
  const t = t0 || { id: uid(), role: "Entrenador" };
  k.form({
    titulo: isNew ? "Añadir colaborador" : "Editar colaborador",
    cuerpo: <>
      <div className="f2"><Fld n="name" l="Nombre" v={t.name} req /><Fld n="email" l="Email" v={t.email} t="email" /><Sel n="role" l="Rol" v={t.role} opts={["Entrenador", "Nutricionista", "Fisioterapeuta", "Recepción"]} /></div>
      <p className="hint">Es una ficha interna para asignar clientes; tu colaborador no recibe acceso.</p>
    </>,
    guardar: (f) => { k.put("team", { ...t, ...f }); k.toast("Colaborador guardado"); },
    borrar: isNew ? null : () => k.del("team", t.id, "Colaborador"),
  });
}

export function Equipo() {
  const k = useKit();
  const rows = [{ id: "", name: "Yo", role: "Titular", me: true }, ...k.d.arr("team")] as any[];
  const clientes = k.d.arr("clients");
  const cs = (r: any) => clientes.filter((c) => (c.coachId || "") === r.id && c.status !== "archivado");
  const media = (r: any) => { const v = cs(r).map((c) => k.d.compliance(c.id)).filter((x) => x != null) as number[]; return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  return (
    <Pagina sec="equipo" sub="colaboradores">
      <div className="head"><h1>Equipo <sup>{rows.length}</sup></h1></div>
      <Tabla rows={rows.map((r) => ({ ...r, id: r.id || "yo" }))} find={(r) => r.name} ph="Buscar colaborador por nombre"
        actions={<button className="p" onClick={() => colaboradorForm(k)}><Icono k="plus" />Añadir colaborador</button>}
        cols={[
          { l: "Nombre", v: (r) => <Who c={r} sub={r.email} />, s: (r) => r.name },
          { l: "Rol", v: (r) => r.role || "Entrenador" },
          { l: "Clientes activos", v: (r) => cs(r.me ? { id: "" } : r).length, s: (r) => cs(r.me ? { id: "" } : r).length },
          { l: "Cumplimiento", v: (r) => <Meter v={media(r.me ? { id: "" } : r)} /> },
          { l: "", v: (r) => (r.me ? "" : <button className="s" onClick={() => colaboradorForm(k, k.S.team[r.id])}>Editar</button>) },
        ]} />
      <p className="note">Asigna un profesional a cada cliente desde Editar en su ficha.</p>
    </Pagina>
  );
}
