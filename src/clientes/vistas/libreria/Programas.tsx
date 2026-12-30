"use client";
// Programas de la librería, con la disposición y los tamaños de Harbiz (Carlos, 30-dic; medidos en sus capturas): lista con menú de tres puntos, «Ver» y «Editar».
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { addD, ini, pad, pd, today, TT } from "../../base";
import { uid } from "../../datos";
import { cardioTxt, isEx } from "../../dominio";
import { placeProgram, progTasks, progWeeks, ptLabel } from "../../acciones";
import { diaEn, MenuSoltar, type Modo } from "../../MenuSoltar";
import { llevarEnPlan, porHacer, quitarPrograma } from "../../mover";
import { NuevaTarea, plantillasTarea } from "../../NuevaTarea";
import { R, useKit, type Kit } from "../../kit";
import { Pagina } from "../../Marco";
import { Check, Fld, Icono, Sel, Ta } from "../../ui";
import { abrirEditorWorkout, datosWorkout } from "./EditorWorkout";
import { CampoFormulario, tituloFormulario } from "../../CampoFormulario";

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const diaMesAno = (s: any) => { if (!s) return "—"; const d = pd(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// ===== Menú de tres puntos =====
type Opcion = { i: string; t: string; f: () => void; mal?: boolean; raya?: boolean; no?: boolean };
type Abierto = { id: string; x: number; y: number; ops: Opcion[] };
/** Abre el menú justo debajo del botón pulsado. */
const abrirEn = (e: React.MouseEvent, id: string, ops: Opcion[]): Abierto => { const r = e.currentTarget.getBoundingClientRect(); return { id, x: r.left, y: r.bottom + 2, ops }; };
function Menu({ m, cerrar }: { m: Abierto; cerrar: () => void }) {
  const alto = m.ops.length * 34 + 16;
  const x = Math.max(8, Math.min(m.x, window.innerWidth - 178)), y = Math.max(8, Math.min(m.y, window.innerHeight - alto - 8));
  return (
    <div className="pg-fondo" onClick={cerrar} onKeyDown={(e) => { if (e.key === "Escape") cerrar(); }}>
      <div className="pg-menu" role="menu" style={{ left: x, top: y }} onClick={(e) => e.stopPropagation()}>
        {m.ops.map((o, i) => <button key={o.t} type="button" role="menuitem" autoFocus={!i} disabled={o.no} className={(o.mal ? "mal" : "") + (o.raya ? " raya" : "")} onClick={() => { cerrar(); o.f(); }}><Icono k={o.i} />{o.t}</button>)}
      </div>
    </div>
  );
}
const Puntos = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true"><circle cx="12" cy="4.5" r="2.4" /><circle cx="12" cy="12" r="2.4" /><circle cx="12" cy="19.5" r="2.4" /></svg>;

// ===== Acciones =====
/** Guarda el programa con la fecha de hoy y, si es nuevo, quién lo creó. */
const guardarPrograma = (k: Kit, p: any, creador?: string) => k.put("programs", { ...p, updated: today(), ...(creador ? { created: today(), by: creador } : {}) }, true);

export function nuevoPrograma(k: Kit, creador: string) {
  const p = { id: uid(), name: "Nuevo programa", desc: "", plan: [{ days: [[], [], [], [], [], [], []] }] };
  guardarPrograma(k, p, creador);
  k.go(R.libreria("programas/" + p.id));
}
function duplicar(k: Kit, ps: any[], creador: string) {
  ps.forEach((p) => guardarPrograma(k, { ...clon(p), id: uid(), name: p.name + " (copia)" }, creador));
  k.pintar();
  k.toast(ps.length > 1 ? `${ps.length} programas duplicados` : "Programa duplicado");
}
/** Clientas que lo tienen en su calendario; con «pendiente», solo si les queda algo por hacer o lo esperan para después. */
const clientasDe = (k: Kit, pid: string, pendiente = false) => new Set<string>([
  ...k.d.arr("tasks").filter((t) => t.programId === pid && (!pendiente || porHacer(t as any))).map((t) => t.clientId),
  ...(pendiente ? k.d.arr("nexts").filter((x) => x.programId === pid).map((x) => x.clientId) : []),
].filter((id) => k.S.clients[id]));

function eliminar(k: Kit, ps: any[], hecho?: () => void) {
  const n = new Set(ps.flatMap((p) => [...clientasDe(k, p.id)])).size;
  k.form({
    titulo: ps.length > 1 ? `¿Eliminar ${ps.length} programas?` : `¿Eliminar «${ps[0].name}»?`,
    cuerpo: <p style={{ margin: 0 }}>{n ? `${plural(n, "clienta lo tiene", "clientas lo tienen")} en su calendario. Conservarán sus tareas, pero ya no irán unidas a un programa.` : "Ninguna clienta lo tiene en su calendario."}</p>,
    ok: "Eliminar",
    guardar: () => {
      ps.forEach((p) => k.del("programs", p.id));
      k.toast(ps.length > 1 ? `${ps.length} programas eliminados` : "Programa eliminado", () => { ps.forEach((p) => k.put("programs", p, true)); k.pintar(); });
      hecho?.();
    },
  });
}

function ListaElegir({ n, filas, ph }: { n: string; filas: { id: string; t: string; s?: string }[]; ph: string }) {
  const [q, setQ] = useState("");
  const ve = (t: string) => t.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <div className="pg-elegir">
      <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder={ph} aria-label={ph} />
      <div>{filas.map((f) => <label key={f.id} hidden={!ve(f.t)}><input type="checkbox" name={n} value={f.id} /><span>{f.t}</span>{f.s && <small>{f.s}</small>}</label>)}
        {!filas.some((f) => ve(f.t)) && <p className="muted">Ningún resultado.</p>}</div>
    </div>
  );
}
const elegidos = (v: any) => ([] as string[]).concat(v || []);

function asignar(k: Kit, p: any) {
  const ya = clientasDe(k, p.id, true);
  k.form({
    titulo: `Asignar «${p.name}»`, ok: "Asignar",
    cuerpo: <><Fld n="start" l="Fecha de inicio (día 1)" v={addD(today(), 1)} t="date" req />
      <ListaElegir n="cid" ph="Buscar clienta…" filas={k.d.clientOpts().map(([id, t]) => ({ id, t, s: ya.has(id) ? "Ya lo tiene" : "" }))} /></>,
    guardar: (f) => {
      const ids = elegidos(f.cid);
      if (!ids.length) { k.toast("Elige al menos una clienta"); return false; }
      const n = ids.reduce((a, cid) => a + placeProgram(k, p, cid, f.start), 0);
      k.pintar();
      k.toast(`${plural(n, "tarea asignada", "tareas asignadas")} a ${plural(ids.length, "clienta", "clientas")}`);
    },
  });
}
function asignarGrupos(k: Kit, p: any) {
  const miembros = (g: any): string[] => (g.members || []).filter((i: string) => k.S.clients[i]);
  const gs = k.d.arr("groups").filter((g) => miembros(g).length);
  if (!gs.length) { k.toast("No hay grupos con clientas. Créalos en Clientes › Grupos"); return; }
  k.form({
    titulo: `Asignar «${p.name}» a grupos`, ok: "Asignar",
    cuerpo: <><Fld n="start" l="Fecha de inicio (día 1)" v={addD(today(), 1)} t="date" req />
      <ListaElegir n="gid" ph="Buscar grupo…" filas={gs.map((g) => ({ id: g.id, t: g.name, s: plural(miembros(g).length, "clienta", "clientas") }))} /></>,
    guardar: (f) => {
      const sel = elegidos(f.gid).map((i) => k.S.groups[i]);
      if (!sel.length) { k.toast("Elige al menos un grupo"); return false; }
      // Quien está en dos grupos lo recibe una sola vez.
      const ids = new Set(sel.flatMap(miembros));
      ids.forEach((cid) => placeProgram(k, p, cid, f.start));
      sel.forEach((g) => k.put("groups", { ...g, programs: [...((g.programs as any[]) || []), { pid: p.id, start: f.start }] }, true));
      k.pintar();
      k.toast(`Programa asignado a ${plural(ids.size, "clienta", "clientas")}`);
    },
  });
}
function desasignar(k: Kit, p: any) {
  const ids = [...clientasDe(k, p.id, true)];
  if (!ids.length) { k.toast("Ninguna clienta tiene pendiente este programa"); return; }
  k.form({
    titulo: `Desasignar «${p.name}»`, ok: "Desasignar",
    cuerpo: <><p className="muted" style={{ margin: 0 }}>Se quita de su calendario lo que tengan pendiente, y el programa enlazado que venga detrás. Lo ya hecho se conserva.</p>
      <ListaElegir n="cid" ph="Buscar clienta…" filas={ids.map((id) => ({ id, t: k.d.cname(id) })).sort((a, b) => a.t.localeCompare(b.t))} /></>,
    guardar: (f) => {
      const sel = elegidos(f.cid);
      if (!sel.length) { k.toast("Elige al menos una clienta"); return false; }
      const quitado = sel.map((cid) => ({ c: k.S.clients[cid], ...quitarPrograma(k.d.tasksOf(cid), k.d.arr("nexts").filter((x) => x.clientId === cid) as any[], p.id, k.S.clients[cid].archiveOn as string | undefined) }));
      quitado.forEach((x) => {
        x.tareas.forEach((t) => k.del("tasks", t.id));
        x.siguientes.forEach((s) => k.del("nexts", s.id));
        if (x.sinArchivar) k.put("clients", { ...x.c, archiveOn: "" }, true);
      });
      k.pintar();
      k.toast(`Programa quitado a ${plural(sel.length, "clienta", "clientas")}`, () => {
        quitado.forEach((x) => {
          x.tareas.forEach((t) => k.put("tasks", t, true));
          x.siguientes.forEach((s) => k.put("nexts", s, true));
          if (x.sinArchivar) k.put("clients", { ...k.S.clients[x.c.id], archiveOn: x.c.archiveOn }, true);
        });
        k.pintar();
      });
    },
  });
}

// ===== Ver el programa completo =====
function Contenido({ k, t }: { k: Kit; t: any }) {
  if (t.type === "workout" && t.wtype !== "simple") {
    return <ul>{(t.items || []).map((it: any, i: number) => it.kind === "block" ? <li key={i} className="blq">{it.title || "Bloque"}</li>
      : isEx(it) ? <li key={i}><span>{k.d.exName(it.ex)}</span><small>{[it.sets && it.reps ? `${it.sets} × ${it.reps}` : "", it.rest].filter(Boolean).join(" · ")}</small></li>
        : <li key={i}><small>Descanso {it.secs}</small></li>)}</ul>;
  }
  return <p>{detalle(t)}</p>;
}
const detalle = (t: any): string => [t.type === "cardio" ? cardioTxt(t) : "", t.type === "recordatorio" ? t.time : "", t.text, t.msg].filter(Boolean).join("\n");
const tieneDetalle = (t: any) => (t.type === "workout" && t.wtype !== "simple" ? !!t.items?.length : !!detalle(t));

const verPrograma = (k: Kit, p: any) => k.form({ titulo: "ver-" + p.id, propia: true, cuerpo: <VisorPrograma k={k} p={p} /> });
function VisorPrograma({ k, p }: { k: Kit; p: any }) {
  return (
    <div className="pg-ver">
      <div className="pg-ver-cab"><h2>Ver el programa completo</h2><button type="button" data-foco onClick={k.cerrarForm} aria-label="Cerrar"><Icono k="x" /></button></div>
      <div className="pg-ver-lista">{progWeeks(p).map((w, wi) => (
        <section key={wi} aria-label={`Semana ${wi + 1}`}>
          <h3>Semana {wi + 1}</h3>
          <ol>{w.days.map((d: any[], di: number) => (
            <li key={di} className={d.length ? "con" : ""}><span className="num">{wi * 7 + di + 1}</span>
              <div>{d.length ? d.map((t, i) => tieneDetalle(t)
                ? <details key={t.id || i}><summary><i className={"chip " + t.type} /><span>{ptLabel(k, t)}</span><Icono k="right" /></summary><Contenido k={k} t={t} /></details>
                : <div key={t.id || i} className="una"><i className={"chip " + t.type} /><span>{ptLabel(k, t)}</span></div>) : <em>No hay tareas para este día</em>}</div>
            </li>))}</ol>
        </section>))}</div>
    </div>
  );
}

// ===== Lista =====
/** Nombres del equipo por usuario, para la columna «Creador». */
function useNombres(empresaId: string) {
  const [m, setM] = useState<Record<string, string>>({});
  useEffect(() => {
    let vivo = true;
    void supabase().from("mkt_equipo").select("user_id,nombre").eq("empresa_id", empresaId).then(({ data }) => { if (vivo) setM(Object.fromEntries((data ?? []).filter((x) => x.user_id).map((x) => [x.user_id, x.nombre]))); });
    return () => { vivo = false; };
  }, [empresaId]);
  return m;
}

const COLUMNAS = "fpm-programas-columnas";
const DE_SERIE = ["desc", "semanas", "fecha", "auto", "creador"];
const POR = 20;

export function Programas() {
  const k = useKit(), { sesion } = useMarketing(), nombres = useNombres(k.empresaId);
  const [q, setQ] = useState(""), [pag, setPag] = useState(0);
  const [orden, setOrden] = useState<{ c: string; d: number }>({ c: "fecha", d: -1 });
  const [marcados, setMarcados] = useState<string[]>([]);
  const [menu, setMenu] = useState<Abierto | null>(null), [verCols, setVerCols] = useState(false);
  const [cols, setCols] = useState<string[]>(() => { try { const x = JSON.parse(localStorage.getItem(COLUMNAS) || ""); return Array.isArray(x) ? x : DE_SERIE; } catch { return DE_SERIE; } });
  const ps = k.d.arr("programs");
  const clientas = useMemo(() => {
    const m: Record<string, Set<string>> = {};
    for (const t of Object.values(k.S.tasks) as any[]) if (t.programId) (m[t.programId] ||= new Set()).add(t.clientId);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- «v» cambia cada vez que se guarda algo
  }, [k.S.tasks, k.v]);
  const fecha = (p: any) => p.updated || p.created || "", creador = (p: any) => nombres[p.by] || "";
  const automatico = (p: any) => !!(p.archiveEnd || (p.nextProgram && k.S.programs[p.nextProgram]));
  const enlazado = (p: any) => (k.S.programs[p.nextProgram]?.name as string) || "";
  const TODAS: { c: string; l: string; s: (p: any) => string | number; v: (p: any) => React.ReactNode }[] = [
    { c: "desc", l: "Descripción", s: (p) => (p.desc || "").toLowerCase(), v: (p) => <span className="pg-desc">{p.desc || ""}</span> },
    { c: "semanas", l: "Semanas", s: (p) => progWeeks(p).length, v: (p) => progWeeks(p).length },
    { c: "fecha", l: "Actualizado", s: fecha, v: (p) => diaMesAno(fecha(p)) },
    { c: "auto", l: "Automatizado", s: (p) => +automatico(p), v: (p) => { const si = automatico(p); return <span className={"pg-auto" + (si ? " si" : "")} role="img" aria-label={si ? "Sí" : "No"}><Icono k={si ? "check" : "x"} /></span>; } },
    { c: "creador", l: "Creador", s: (p) => creador(p).toLowerCase(), v: (p) => (creador(p) ? <span className="pg-quien"><i>{ini(creador(p))}</i><span>{creador(p)}</span></span> : "—") },
    { c: "tareas", l: "Tareas", s: progTasks, v: progTasks },
    { c: "clientas", l: "Clientas", s: (p) => clientas[p.id]?.size || 0, v: (p) => clientas[p.id]?.size || 0 },
    { c: "enlazado", l: "Enlazado", s: (p) => enlazado(p).toLowerCase(), v: (p) => enlazado(p) || "—" },
  ];
  const vis = TODAS.filter((c) => cols.includes(c.c));
  const val = orden.c === "nombre" ? (p: any) => (p.name || "").toLowerCase() : TODAS.find((c) => c.c === orden.c)!.s;
  const ql = q.trim().toLowerCase();
  const filas = ps.filter((p) => `${p.name} ${p.desc || ""}`.toLowerCase().includes(ql)).sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * orden.d; });
  const paginas = Math.max(1, Math.ceil(filas.length / POR)), pg = Math.min(pag, paginas - 1), hoja = filas.slice(pg * POR, pg * POR + POR);
  const sel = filas.filter((p) => marcados.includes(p.id)), todos = hoja.length > 0 && hoja.every((p) => marcados.includes(p.id));
  const ordenar = (c: string) => setOrden((o) => (o.c === c ? { c, d: -o.d } : { c, d: 1 }));
  const columna = (c: string) => { const n = cols.includes(c) ? cols.filter((x) => x !== c) : [...cols, c]; setCols(n); try { localStorage.setItem(COLUMNAS, JSON.stringify(n)); } catch { /* sin almacenamiento: dura hasta recargar */ } };
  const editar = (p: any) => k.go(R.libreria("programas/" + p.id));
  const opciones = (p: any): Opcion[] => [
    { i: "eye", t: "Ver", f: () => verPrograma(k, p) },
    ...(k.editor ? [
      { i: "edit", t: "Editar", f: () => editar(p) },
      { i: "copy", t: "Duplicar", f: () => duplicar(k, [p], sesion.userId) },
      { i: "asignar", t: "Asignar", f: () => asignar(k, p), raya: true },
      { i: "users", t: "Asignar grupos", f: () => asignarGrupos(k, p) },
      { i: "desasignar", t: "Desasignar", f: () => desasignar(k, p) },
      { i: "trash", t: "Eliminar", f: () => eliminar(k, [p], () => setMarcados((m) => m.filter((x) => x !== p.id))), mal: true, raya: true },
    ] : []),
  ];
  const cab = (c: string, l: string) => <th key={c} className={"c-" + c} aria-sort={orden.c === c ? (orden.d > 0 ? "ascending" : "descending") : undefined}><button onClick={() => ordenar(c)}>{l}<svg viewBox="0 0 10 16" className={orden.c === c ? (orden.d > 0 ? "sube" : "baja") : ""} aria-hidden="true"><path d="M5 1.5 9 6.5H1z" /><path d="M5 14.5 1 9.5h8z" /></svg></button></th>;
  return (
    <Pagina sec="libreria" sub="programas">
      <div className="pg">
        <div className="pg-barra">
          <div className="pg-buscar"><Icono k="search" /><input value={q} onChange={(e) => { setQ(e.target.value); setPag(0); }} placeholder="Buscar por nombre o descripción…" aria-label="Buscar por nombre o descripción" /></div>
          <div className="pg-cols">
            <button className="pg-red" onClick={() => setVerCols(!verCols)} aria-expanded={verCols} aria-label="Elegir columnas" title="Elegir columnas"><Icono k="columnas" /></button>
            {verCols && <><div className="pg-fondo" onClick={() => setVerCols(false)} /><div className="pg-cols-l" onKeyDown={(e) => { if (e.key === "Escape") setVerCols(false); }}>{TODAS.map((c) => <label key={c.c}><input type="checkbox" checked={cols.includes(c.c)} onChange={() => columna(c.c)} />{c.l}</label>)}</div></>}
          </div>
          <span className="sp" />
          {sel.length > 0 && k.editor && <div className="pg-sel"><span>{plural(sel.length, "seleccionado", "seleccionados")}</span>
            <button onClick={() => { duplicar(k, sel, sesion.userId); setMarcados([]); }}>Duplicar</button><button className="mal" onClick={() => eliminar(k, sel, () => setMarcados([]))}>Eliminar</button></div>}
          {k.editor && <button className="p pg-mas" onClick={() => nuevoPrograma(k, sesion.userId)}><i><Icono k="plus" /></i>Añadir programa</button>}
        </div>
        {filas.length ? <>
          <div className="pg-tabla"><table>
            <thead><tr><th className="c-sel"><input type="checkbox" checked={todos} onChange={() => setMarcados(todos ? [] : hoja.map((p) => p.id))} aria-label="Seleccionar todos" /></th><th className="c-op" />{cab("nombre", "Nombre")}{vis.map((c) => cab(c.c, c.l))}</tr></thead>
            <tbody>{hoja.map((p) => (
              <tr key={p.id} className={menu?.id === p.id ? "on" : ""} onClick={() => editar(p)}>
                <td className="c-sel" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={marcados.includes(p.id)} onChange={() => setMarcados((m) => (m.includes(p.id) ? m.filter((x) => x !== p.id) : [...m, p.id]))} aria-label={"Seleccionar " + p.name} /></td>
                <td className="c-op" onClick={(e) => e.stopPropagation()}><button onClick={(e) => setMenu(abrirEn(e, p.id, opciones(p)))} aria-haspopup="menu" aria-label={"Opciones de " + p.name}><Puntos /></button></td>
                <td className="c-nombre"><Link href={R.libreria("programas/" + p.id)} onClick={(e) => e.stopPropagation()}>{p.name}</Link></td>
                {vis.map((c) => <td key={c.c} className={"c-" + c.c}>{c.v(p)}</td>)}
              </tr>))}</tbody>
          </table></div>
          {paginas > 1 && <div className="pager"><span className="muted">Mostrando {pg * POR + 1}–{Math.min(filas.length, pg * POR + POR)} de {filas.length}</span>
            <div className="row"><button className="s ic" aria-label="Página anterior" disabled={!pg} onClick={() => setPag(pg - 1)}><Icono k="left" /></button><span className="muted">{pg + 1} / {paginas}</span><button className="s ic" aria-label="Página siguiente" disabled={pg >= paginas - 1} onClick={() => setPag(pg + 1)}><Icono k="right" /></button></div></div>}
        </> : <p className="muted">{ps.length ? "Ningún resultado para esa búsqueda." : "Crea un programa de varias semanas y asígnalo a tus clientes."}</p>}
      </div>
      {menu && <Menu m={menu} cerrar={() => setMenu(null)} />}
    </Pagina>
  );
}

// ===== Editor =====
function CamposTareaPrograma({ k, t }: { k: Kit; t: any }) {
  const [ty, setTy] = useState<string>(t.type);
  const wks = k.d.arr("workouts");
  const plans = k.d.arr("plans");
  return (
    <>
      <Sel n="type" l="Tipo de tarea" v={t.type} onChange={setTy} opts={Object.entries(TT).map(([kk, [l]]) => [kk, l] as [string, string])} />
      {ty === "workout" && (wks.length ? <Sel n="wid" l="Workout de tu librería" v={t.wid || ""} opts={[["", "Elige un workout…"], ...wks.map((w) => [w.id, w.name] as [string, string])]} /> : <p className="note">Crea primero un workout en Librería.</p>)}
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
  const [inicial] = useState(() => JSON.stringify(p));
  const cambiado = useMemo(() => JSON.stringify(p) !== inicial, [p, inicial]);
  const [menu, setMenu] = useState<Abierto | null>(null), [ayuda, setAyuda] = useState(false);
  // Arrastrar tareas entre días y semanas. Los días se identifican como «semana-día».
  const [cogida, setCogida] = useState<{ id: string; desde: string } | null>(null);
  const [sobre, setSobre] = useState("");
  const [soltada, setSoltada] = useState<{ id: string; dia: string; x: number; y: number } | null>(null);
  if (!src || !p) return <Pagina sec="libreria" sub="programas"><h1>Programa no encontrado</h1><Link href={R.libreria("programas")}>Volver a programas</Link></Pagina>;
  const salir = () => k.go(R.libreria("programas"));
  const guardarTodo = () => {
    if (!(p.name || "").trim()) { k.toast("Ponle un nombre al programa"); return false; }
    guardarPrograma(k, { ...p, name: p.name.trim() }); k.toast("Programa guardado"); salir();
  };
  const atras = () => {
    if (!cambiado || !k.editor) { salir(); return; }
    k.form({ titulo: "Hay cambios sin guardar", cuerpo: <p style={{ margin: 0 }}>Si sales ahora, se pierden los cambios de este programa.</p>, ok: "Guardar y salir", guardar: guardarTodo, extra: <button type="button" className="g" onClick={() => { k.cerrarForm(); salir(); }}>Salir sin guardar</button> });
  };
  const cambiar = (fn: (x: any) => void) => setP((d: any) => { const n = clon(d); fn(n); return n; });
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
  // Las semanas se cambian de sitio, se duplican y se borran; todo se puede deshacer antes de guardar.
  const moverSemana = (wi: number, a: number) => cambiar((x) => { x.plan.splice(a, 0, ...x.plan.splice(wi, 1)); });
  const duplicarSemana = (wi: number) => cambiar((x) => { const c = clon(x.plan[wi]); c.days.forEach((d: any[]) => d.forEach((t) => { t.id = uid(); })); x.plan.splice(wi + 1, 0, c); });
  const borrarSemana = (wi: number) => { const w = p.plan[wi]; cambiar((x) => { x.plan.splice(wi, 1); }); k.toast(`Semana ${wi + 1} borrada`, () => cambiar((x) => { x.plan.splice(wi, 0, clon(w)); })); };
  const quitarTarea = (wi: number, di: number, t: any) => {
    const ti = p.plan[wi].days[di].findIndex((y: any) => y.id === t.id);
    cambiar((x) => { x.plan[wi].days[di].splice(ti, 1); });
    k.toast(`«${ptLabel(k, t)}» quitada del programa`, () => cambiar((x) => { x.plan[wi]?.days[di].splice(ti, 0, clon(t)); }));
  };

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
    // Un workout se abre directamente en su editor. Lo que se cambie es solo de este programa: deja de depender del de la librería.
    if (t.type === "workout") {
      const enDia = (fn: (d: any[], i: number) => void) => cambiar((x) => { const d = x.plan[wi].days[di], i = d.findIndex((y: any) => y.id === t.id); if (i >= 0) fn(d, i); });
      abrirEditorWorkout(k, {
        w: { name: t.title, wtype: t.wtype || "standard", text: t.text || "", items: t.items || [] },
        titulo: "Editar workout", migas: `${p.name || "Programa"} · Semana ${wi + 1}, día ${wi * 7 + di + 1}`,
        guardarTxt: "Guardar en el programa", hecho: "Workout cambiado en el programa", recuerda: "Pulsa «Guardar programa» al terminar.",
        guardar: (w) => enDia((d, i) => { d[i] = { ...d[i], wid: "", ...clon(datosWorkout(w)) }; }),
        borrar: () => { enDia((d, i) => d.splice(i, 1)); k.toast("Workout quitado del programa"); },
      });
      return;
    }
    k.form({
      titulo: "Editar tarea del programa",
      cuerpo: <CamposTareaPrograma k={k} t={t} />,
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

  const estado = (si: boolean) => <span className={"pg-estado" + (si ? " si" : "")}>{si ? "Activado" : "Desactivado"}</span>;
  return (
    <Pagina sec="libreria" sub="programas" mas={p.name || "Programa"}>
      <div className="pg pg-ed">
        <div className="pg-cab"><button className="pg-pill" onClick={atras}><Icono k="left" />Atrás</button><h1>Editar programa</h1></div>
        <div className="pg-dos">
          <section>
            <div className="pg-tit"><Icono k="form" /><h2>Datos del programa</h2></div>
            <div className="pg-card pg-datos">
              <label><span>Nombre <b>*</b></span><input value={p.name || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.name = v; }); }} /></label>
              <label><span>Descripción</span><textarea rows={1} value={p.desc || ""} placeholder="Escribe aquí la descripción (tus clientes no verán este campo)" onChange={(e) => { const v = e.target.value; cambiar((x) => { x.desc = v; }); }} /></label>
            </div>
          </section>
          <section>
            <div className="pg-tit"><Icono k="gear" /><h2>Automatizaciones</h2><span className="sp" /><button className="pg-pill" onClick={automatizaciones}><Icono k="gear" />Configurar</button></div>
            <div className="pg-card pg-auto-c"><div><Icono k="link" /><span>Programa enlazado</span><span className="sp" />{estado(!!nx)}</div><p>{nx ? `Al terminar empieza «${nx.name}».` : "¿Quieres que al finalizar este programa comience otro automáticamente?"}</p></div>
            <div className="pg-card pg-auto-c"><div><Icono k="candado" /><span>Archivar cliente</span><span className="sp" />{estado(!!p.archiveEnd)}</div><p>¿Quieres archivar a tus clientes cuando terminen este programa?</p></div>
          </section>
        </div>
        <div className="pg-tit"><Icono k="plan" /><h2>Contenido del programa</h2><button className="pg-ayuda" onClick={() => setAyuda(!ayuda)} aria-expanded={ayuda} aria-label="Ayuda">?</button></div>
        {ayuda && <p className="pg-nota">El día 1 es el día en que empieza el programa al asignarlo.{k.editor && " Pulsa una tarea para editarla, o arrástrala a otro día para moverla o duplicarla."}</p>}
        <div className="pg-card pg-semanas"
          onDragOver={(e) => { if (!cogida) return; const dia = diaEn(e); if (dia) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } if (dia !== sobre) setSobre(dia); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(""); }}
          onDrop={(e) => { if (!cogida) return; e.preventDefault(); const dia = diaEn(e); if (dia && dia !== cogida.desde) setSoltada({ id: cogida.id, dia, x: e.clientX, y: e.clientY }); setCogida(null); setSobre(""); }}>
          {p.plan.map((w: any, wi: number) => (
            <section key={wi} className="pg-semana">
              <div className="pg-sem-cab"><h3>Semana {wi + 1}</h3><span className="sp" />
                {p.plan.length > 1 && <button onClick={(e) => setMenu(abrirEn(e, "s" + wi, [{ i: "subir", t: "Mover arriba", f: () => moverSemana(wi, wi - 1), no: !wi }, { i: "bajar", t: "Mover abajo", f: () => moverSemana(wi, wi + 1), no: wi === p.plan.length - 1 }]))} title="Cambiar de sitio" aria-label={`Cambiar de sitio la semana ${wi + 1}`}><Icono k="ordenar" /></button>}
                <button onClick={() => duplicarSemana(wi)} title="Duplicar semana" aria-label={`Duplicar la semana ${wi + 1}`}><Icono k="copy" /></button>
                {p.plan.length > 1 && <button onClick={() => borrarSemana(wi)} title="Borrar semana" aria-label={`Borrar la semana ${wi + 1}`}><Icono k="trash" /></button>}
              </div>
              {/* Los días con tareas se reparten el ancho; los vacíos solo ocupan lo justo. */}
              <div className="pg-dias" style={{ "--dias": w.days.map((d: any[]) => (d.length || !w.days.some((y: any[]) => y.length) ? "minmax(0,1fr)" : "62px")).join(" ") } as React.CSSProperties}>{w.days.map((d: any[], di: number) => (
                <div key={di} data-dia={`${wi}-${di}`} className={"pg-dia" + ((cogida ? sobre : soltada?.dia) === `${wi}-${di}` ? " cae" : "")}><h4>Día {wi * 7 + di + 1}</h4>
                  {d.map((t, ti) => <div key={t.id || ti} className={"chip " + t.type + (cogida?.id === t.id ? " cogida" : "")} title={ptLabel(k, t)}
                    draggable={k.editor} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/fpm-prog", t.id); setCogida({ id: t.id, desde: `${wi}-${di}` }); }} onDragEnd={() => { setCogida(null); setSobre(""); }} onClick={() => tareaForm(wi, di, ti)}>
                    <span className="chip-t" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") tareaForm(wi, di, ti); }}>{ptLabel(k, t)}</span>
                    <button onClick={(e) => { e.stopPropagation(); setMenu(abrirEn(e, t.id, [{ i: "edit", t: "Editar", f: () => tareaForm(wi, di, ti) }, { i: "copy", t: "Duplicar", f: () => cambiar((x) => { x.plan[wi].days[di].splice(ti + 1, 0, { ...clon(t), id: uid() }); }) }, { i: "trash", t: "Eliminar", f: () => quitarTarea(wi, di, t), mal: true, raya: true }])); }} aria-haspopup="menu" aria-label={"Opciones de " + ptLabel(k, t)}><Icono k="puntos" /></button></div>)}
                  <button className="pg-red mas" onClick={() => tareaForm(wi, di)} aria-label={`Añadir tarea el día ${wi * 7 + di + 1}`}><Icono k="plus" /></button>
                </div>
              ))}</div>
            </section>
          ))}
          <button className="pg-pill pg-mas-sem" onClick={() => cambiar((x) => { x.plan.push({ days: [[], [], [], [], [], [], []] }); })}><Icono k="plus" />Añadir semana</button>
        </div>
        {k.editor && <div className="pg-pie"><button className="p" disabled={!cambiado} onClick={guardarTodo}>Guardar programa</button></div>}
      </div>
      {menu && <Menu m={menu} cerrar={() => setMenu(null)} />}
      {soltada && <MenuSoltar key={soltada.dia + soltada.id} x={soltada.x} y={soltada.y} titulo={`Semana ${Math.floor((numDia(soltada.dia) - 1) / 7) + 1}, día ${numDia(soltada.dia)}`} elegir={llevar} cerrar={() => setSoltada(null)} />}
    </Pagina>
  );
}
