"use client";
// Editor de workouts: tabla de bloques, ejercicios y descansos a la izquierda y librería de ejercicios a la derecha.
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useState } from "react";
import { MUS, today } from "../../base";
import { uid } from "../../datos";
import { R, useKit, type Kit } from "../../kit";
import { Pagina } from "../../Marco";
import { Icono } from "../../ui";
import { esVideo, Portada, Reproductor, tienePortada } from "../../Miniatura";
import { CalculadoraRM } from "../app/Pantallas";
import { Corazon, etiquetasDe, exForm, Figura } from "./Ejercicios";
import { VistaWorkout } from "./Entreno";

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const DESCANSOS = ["0 s", "10 s", "15 s", "20 s", "30 s", "45 s", "60 s", "75 s", "90 s", "2 min", "2 min 30 s", "3 min", "4 min", "5 min"];
const nuevoEj = (ex: string) => ({ ex, sets: "3", reps: "10-12", rest: "60 s", load: "", note: "" });

function Selector({ v, set, l }: { v: string; set: (v: string) => void; l: string }) {
  const ops = DESCANSOS.includes(v) || !v ? DESCANSOS : [v, ...DESCANSOS];
  return <select value={v || "0 s"} onChange={(e) => set(e.target.value)} aria-label={l}>{ops.map((r) => <option key={r}>{r}</option>)}</select>;
}

/** Vista rápida de un ejercicio: vídeo o imagen, instrucciones y etiquetas. */
function verEjercicio(k: Kit, e: any, anadir?: () => void) {
  k.form({
    titulo: e.name, ancho: true, ok: "Cerrar",
    cuerpo: <>
      {esVideo(e.video) ? <div className="exvid"><Reproductor url={e.video} alt={e.name} auto /></div>
        : tienePortada(e) ? <div className="exvid"><Portada imagen={e.imagen} alt={e.name} /></div> : <Figura m={e.muscle} />}
      {e.cues && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{e.cues}</p>}
      <div className="row">{etiquetasDe(e).map((t) => <span key={t} className="pill">{t}</span>)}</div>
    </>,
    extra: anadir && <button type="button" className="s" onClick={() => { anadir(); k.cerrarForm(); }}><Icono k="plus" />Añadir al workout</button>,
  });
}

function Mini({ e }: { e: any }) {
  return <span className="wmini">{e && tienePortada(e) ? <Portada url={e.video} imagen={e.imagen} alt="" /> : <Figura m={e?.muscle || "Core"} />}</span>;
}

/** Librería lateral: buscar, favoritos, ordenar y añadir (clic, + o arrastrar a la tabla). */
function Libreria({ k, anadir }: { k: Kit; anadir: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [fav, setFav] = useState(false);
  const [orden, setOrden] = useState("nombre");
  const [m, setM] = useState("");
  const [ver, setVer] = useState(80);
  const todos = k.d.allEx();
  let f = todos.filter((e: any) => (!fav || e.fav) && (!m || e.muscle === m) && (!q || (e.name + " " + etiquetasDe(e).join(" ")).toLowerCase().includes(q.toLowerCase())));
  f = [...f].sort((a: any, b: any) => orden === "grupo" ? (MUS.indexOf(a.muscle) - MUS.indexOf(b.muscle)) || a.name.localeCompare(b.name)
    : orden === "video" ? Number(tienePortada(b)) - Number(tienePortada(a)) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name));
  return (
    <aside className="wlib" aria-label="Librería de ejercicios">
      <div className="wlib-cab">
        <div className="row" style={{ justifyContent: "space-between" }}><h2>Librería de ejercicios</h2><button type="button" className="s" onClick={() => exForm(k)}><Icono k="plus" />Nuevo</button></div>
        <div className="search"><Icono k="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar un ejercicio…" aria-label="Buscar un ejercicio" /></div>
        <label className="interr"><input type="checkbox" checked={fav} onChange={(e) => setFav(e.target.checked)} /><span />Mostrar solo mis favoritos</label>
        <div className="row" style={{ gap: 8 }}>
          <span className="pill">{f.length} ejercicios</span>
          <select value={m} onChange={(e) => setM(e.target.value)} aria-label="Grupo muscular"><option value="">Todos los grupos</option>{MUS.map((x) => <option key={x}>{x}</option>)}</select>
          <select value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Ordenar por"><option value="nombre">Ordenar: nombre</option><option value="grupo">Ordenar: grupo</option><option value="video">Ordenar: con vídeo primero</option></select>
        </div>
      </div>
      <div className="wlib-lista">
        {f.slice(0, ver).map((e: any) => (
          <div key={e.id} className="wlib-it" draggable onDragStart={(x) => { x.dataTransfer.setData("text/fpm-ex", e.id); x.dataTransfer.effectAllowed = "copy"; }}
            role="button" tabIndex={0} title="Pulsa o arrastra para añadir" onClick={() => anadir(e.id)} onKeyDown={(x) => { if (x.key === "Enter") anadir(e.id); }}>
            <Mini e={e} />
            <div className="grow"><b>{e.name}</b><span className="muted">{e.muscle}{e.equip ? " · " + e.equip : ""}</span>{e.fav && <Corazon on />}</div>
            <button type="button" className="g ic s" aria-label={"Ver " + e.name} onClick={(x) => { x.stopPropagation(); verEjercicio(k, e, () => anadir(e.id)); }}><Icono k="eye" /></button>
          </div>
        ))}
        {f.length > ver && <button type="button" className="s" onClick={() => setVer(ver + 80)}>Ver más ({f.length - ver})</button>}
        {!f.length && <p className="muted" style={{ padding: 12 }}>{fav ? "Aún no tienes favoritos." : "Sin resultados."}</p>}
      </div>
    </aside>
  );
}

function Tabla({ k, items, cambiar }: { k: Kit; items: any[]; cambiar: (fn: (a: any[]) => void) => void }) {
  const [arr, setArr] = useState<number | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);
  const campo = (i: number, c: string) => (v: string) => cambiar((a) => { a[i][c] = v; });
  const ev = (i: number, c: string) => (e: React.ChangeEvent<HTMLInputElement>) => campo(i, c)(e.target.value);
  const mover = (i: number, d: number) => cambiar((a) => { const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; });
  const soltar = (i: number) => (x: React.DragEvent) => {
    x.preventDefault(); setSobre(null);
    const ex = x.dataTransfer.getData("text/fpm-ex");
    if (ex) cambiar((a) => { a.splice(i, 0, nuevoEj(ex)); });
    else if (arr != null && arr !== i) cambiar((a) => { const [it] = a.splice(arr, 1); a.splice(arr < i ? i - 1 : i, 0, it); });
    setArr(null);
  };
  const acciones = (i: number, l: string) => <span className="wacc">
    <button type="button" className="g ic s" aria-label="Subir" disabled={!i} onClick={() => mover(i, -1)}><Icono k="left" style={{ transform: "rotate(90deg)" }} /></button>
    <button type="button" className="g ic s" aria-label="Bajar" disabled={i === items.length - 1} onClick={() => mover(i, 1)}><Icono k="left" style={{ transform: "rotate(-90deg)" }} /></button>
    <button type="button" className="g ic s" aria-label={l} onClick={() => cambiar((a) => { a.splice(i, 1); })}><Icono k="trash" /></button>
  </span>;
  const fila = (i: number, cls: string, hijo: React.ReactNode) => (
    <div key={i} className={"wfila " + cls + (sobre === i ? " sobre" : "")} draggable onDragStart={(x) => { setArr(i); x.dataTransfer.effectAllowed = "move"; x.dataTransfer.setData("text/plain", String(i)); }}
      onDragOver={(x) => { x.preventDefault(); setSobre(i); }} onDragLeave={() => setSobre((s) => (s === i ? null : s))} onDrop={soltar(i)} onDragEnd={() => { setArr(null); setSobre(null); }}>
      <span className="wasa" aria-hidden="true">⋮⋮</span>{hijo}
    </div>
  );
  let n = 0;
  return (
    <div className="wtabla">
      <div className="wcab" aria-hidden="true"><span /><span>Ejercicio</span><span>Series</span><span>Objetivo</span><span>Descanso</span><span>Carga</span><span>Instrucciones adicionales</span><span /></div>
      {items.map((it, i) => {
        if (it.kind === "block") return fila(i, "wblk", <>
          <span className="wico"><Icono k="layers" /></span>
          <input className="wtit" value={it.title || ""} onChange={ev(i, "title")} placeholder="Nombre del bloque" aria-label="Nombre del bloque" />
          <input className="wdesc" value={it.desc || ""} onChange={ev(i, "desc")} placeholder="Escribe una descripción para este bloque…" aria-label="Descripción del bloque" />
          {acciones(i, "Quitar bloque")}</>);
        if (it.kind === "rest") return fila(i, "wrst", <>
          <span className="wico"><Icono k="clock" /></span>
          <span className="wdl">Descanso</span>
          <Selector v={it.secs} set={campo(i, "secs")} l="Tiempo de descanso" />
          <span className="grow" />
          {acciones(i, "Quitar descanso")}</>);
        n++;
        const e = k.d.exById(it.ex);
        return fila(i, "wex", <>
          <button type="button" className="wej wc-e" onClick={() => e && verEjercicio(k, e)} title="Ver ejercicio">
            <Mini e={e} /><span><small>{n}{it.ss ? " · superserie" : ""}</small>{k.d.exName(it.ex)}</span>
          </button>
          <label className="wc wc-s"><small>Series</small><input value={it.sets ?? ""} onChange={ev(i, "sets")} inputMode="numeric" /></label>
          <label className="wc wc-r"><small>Objetivo</small><input value={it.reps ?? ""} onChange={ev(i, "reps")} placeholder="10-12 reps" /></label>
          <label className="wc wc-d"><small>Descanso</small><Selector v={it.rest} set={campo(i, "rest")} l="Descanso entre series" /></label>
          <label className="wc wc-c"><small>Carga (kg)</small><input value={it.load ?? ""} onChange={ev(i, "load")} placeholder="kg" /></label>
          <label className="wc wc-n"><small>Instrucciones adicionales</small><input value={it.note ?? ""} onChange={ev(i, "note")} placeholder="No hay instrucciones" /></label>
          <span className="wacc wc-a">
            <button type="button" className={"ssb " + (it.ss ? "on" : "")} onClick={() => cambiar((a) => { a[i].ss = !a[i].ss; })} title="Superserie con el anterior" aria-label="Superserie con el anterior" aria-pressed={!!it.ss}>SS</button>
            {acciones(i, "Quitar ejercicio")}
          </span></>);
      })}
      <div className={"wfin" + (sobre === items.length ? " sobre" : "")} onDragOver={(x) => { x.preventDefault(); setSobre(items.length); }} onDragLeave={() => setSobre(null)} onDrop={soltar(items.length)}>
        {items.length ? "Arrastra aquí ejercicios de la librería o pulsa uno para añadirlo al final" : "Pulsa o arrastra ejercicios de la librería de la derecha para empezar"}
      </div>
    </div>
  );
}

export function EditorWorkout({ id }: { id: string }) {
  const k = useKit();
  const src = k.S.workouts[id];
  const [w, setW] = useState<any>(() => (src ? { wtype: "standard", ...clon(src) } : null));
  const [menu, setMenu] = useState(false);
  const [nombre, setNombre] = useState(false);
  if (!src || !w) return <Pagina sec="libreria" sub="workouts"><h1>Workout no encontrado</h1><Link href={R.libreria("workouts")}>Volver a workouts</Link></Pagina>;
  const cambiar = (fn: (x: any) => void) => setW((d: any) => { const n = clon(d); fn(n); return n; });
  const items = (fn: (a: any[]) => void) => cambiar((x) => { x.items = x.items || []; fn(x.items); });
  const salir = () => k.go(R.libreria("workouts"));
  const its = w.items || [];
  const nEj = its.filter((x: any) => !x.kind).length;
  const anadir = (o: any) => { items((a) => { a.push(o); }); setMenu(false); };
  return (
    <Pagina sec="libreria" sub="workouts" mas={w.name || "Workout"}>
      <div className="weditor">
        <div className="wprin">
          <div className="head">
            <div className="row" style={{ flexWrap: "nowrap", minWidth: 0 }}>
              <button className="ic" onClick={salir} aria-label="Volver"><Icono k="left" /></button>
              <h1 style={{ whiteSpace: "nowrap" }}>Editar workout</h1>
              <div className="seg" role="radiogroup" aria-label="Tipo de workout">
                {[["standard", "Normal"], ["simple", "Sencillo"]].map(([kk, l]) =>
                  <button key={kk} className={w.wtype === kk ? "on" : ""} role="radio" aria-checked={w.wtype === kk} onClick={() => cambiar((x) => { x.wtype = kk; })}>{l}</button>)}
              </div>
            </div>
            <div className="row">
              <button className="g" onClick={() => { k.del("workouts", id, "Workout"); salir(); }}>Eliminar</button>
              <button onClick={() => { const c = { ...clon(w), id: uid(), name: w.name + " (copia)", created: today() }; k.put("workouts", c, true); k.toast("Workout duplicado"); k.go(R.libreria("workouts/" + c.id)); }}><Icono k="copy" />Duplicar</button>
              <button onClick={() => k.form({ titulo: "Así lo verá tu cliente", cuerpo: <VistaWorkout k={k} w={w} />, ok: "Cerrar" })}><Icono k="eye" />Vista del cliente</button>
            </div>
          </div>
          <div className="wnombre">
            {nombre
              ? <input autoFocus value={w.name || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.name = v; }); }} onBlur={() => setNombre(false)} onKeyDown={(e) => { if (e.key === "Enter") setNombre(false); }} aria-label="Nombre del workout" />
              : <h2>{w.name || "Sin nombre"}</h2>}
            <button className="ic" onClick={() => setNombre(!nombre)} aria-label="Cambiar nombre"><Icono k="edit" /></button>
            <input className="grow" value={w.desc || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.desc = v; }); }} placeholder="Descripción (opcional)" aria-label="Descripción del workout" />
          </div>
          {w.wtype === "simple"
            ? <div className="card f"><label>Instrucciones del entreno<textarea value={w.text || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.text = v; }); }} style={{ minHeight: 260 }} placeholder="Ej.: 20 minutos de rodaje suave, 6 rectas de 80 m, 10 minutos de estiramientos" /></label></div>
            : <>
              <div className="wbarra">
                <span className="muted">{its.length} elementos · {nEj} ejercicios</span>
                <span className="sp" />
                <button onClick={() => k.form({ titulo: "Calculadora de RM", cuerpo: <CalculadoraRM />, ok: "Cerrar" })}><Icono k="calc" />Calcular RM</button>
                <div className="wmenu">
                  <button onClick={() => setMenu(!menu)} aria-expanded={menu}><Icono k="plus" />Añadir ▾</button>
                  {menu && <div className="wmenu-lista" role="menu">
                    <button role="menuitem" onClick={() => anadir({ kind: "block", title: "Bloque " + (its.filter((x: any) => x.kind === "block").length + 1), desc: "" })}><Icono k="layers" />Bloque</button>
                    <button role="menuitem" onClick={() => anadir({ kind: "rest", secs: "60 s" })}><Icono k="clock" />Descanso</button>
                    <button role="menuitem" onClick={() => { setMenu(false); exForm(k); }}><Icono k="dumb" />Ejercicio nuevo en la librería</button>
                  </div>}
                </div>
              </div>
              <Tabla k={k} items={its} cambiar={items} />
            </>}
          <div className="wpie">
            <button onClick={salir}>Cancelar</button>
            <button className="p" onClick={() => { k.put("workouts", w, true); k.toast("Workout guardado"); salir(); }}>Guardar workout</button>
          </div>
        </div>
        {w.wtype !== "simple" && <Libreria k={k} anadir={(ex) => items((a) => { a.push(nuevoEj(ex)); })} />}
      </div>
    </Pagina>
  );
}
