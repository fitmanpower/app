"use client";
// Librería de contenido: vídeos, documentos, formularios (lista y editor) y logros.
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useState } from "react";
import { num } from "../../base";
import { uid } from "../../datos";
import { R, useKit, type Kit } from "../../kit";
import { ACAT, ACOND, ACH_BASE, logros } from "../../logros";
import { Pagina } from "../../Marco";
import { Fld, Icono, Sel, Ta, Tabla } from "../../ui";

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const visTxt = (d: any) => (d.vis === "tags" ? "Etiquetas: " + (d.tags || []).join(", ") : "Todos mis clientes");
export const docVisible = (d: any, c: any) => d.vis !== "tags" || (d.tags || []).some((t: string) => (c.tags || []).includes(t));
const splitT = (v: any) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean);
const radio = { display: "flex", gap: 10, alignItems: "center", fontWeight: 500 } as const;

function Visibilidad({ k, d }: { k: Kit; d: any }) {
  return (
    <fieldset style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px" }}>
      <legend style={{ fontWeight: 600, fontSize: 14, padding: "0 6px" }}>Visibilidad</legend>
      <label style={radio}><input type="radio" name="vis" value="all" defaultChecked={d.vis !== "tags"} style={{ width: 20, minHeight: 20 }} />Visible para todos mis clientes</label>
      <label style={radio}><input type="radio" name="vis" value="tags" defaultChecked={d.vis === "tags"} style={{ width: 20, minHeight: 20 }} />Visible para los clientes con estas etiquetas:</label>
      <Fld n="tags" l={<>Etiquetas <small>separadas por comas</small></>} v={(d.tags || []).join(", ")} x={{ list: "fpm-tagl" }} />
      <datalist id="fpm-tagl">{k.d.tagNames().map((t) => <option key={t} value={t} />)}</datalist>
    </fieldset>
  );
}

// ===== Vídeos =====
function videoForm(k: Kit, v0?: any) {
  const isNew = !v0;
  const v = v0 || { id: uid(), vis: "all" };
  k.form({
    titulo: isNew ? "Añadir vídeo" : "Editar vídeo",
    cuerpo: <>
      <Fld n="name" l="Título" v={v.name} req />
      <Fld n="url" l={<>Enlace <small>YouTube o Vimeo</small></>} v={v.url} t="url" req x={{ placeholder: "https://" }} />
      <Fld n="cats" l={<>Categorías <small>separadas por comas</small></>} v={(v.cats || []).join(", ")} x={{ placeholder: "Ej.: movilidad, técnica" }} />
      <Visibilidad k={k} d={v} />
    </>,
    guardar: (f) => { k.put("videos", { ...v, name: f.name, url: f.url, cats: splitT(f.cats), vis: f.vis, tags: splitT(f.tags) }); k.toast("Vídeo guardado"); },
    borrar: isNew ? null : () => k.del("videos", v.id, "Vídeo"),
  });
}

export function Videos() {
  const k = useKit();
  const vs = k.d.arr("videos");
  return (
    <Pagina sec="libreria" sub="videos">
      <div className="head"><h1>Vídeos <sup>{vs.length}</sup></h1><button className="p" onClick={() => videoForm(k)}><Icono k="plus" />Añadir vídeo</button></div>
      {vs.length ? <div className="lib">{vs.map((v) => (
        <div key={v.id} className="card">
          <div className="fig" style={{ background: "var(--blk)" }}><Icono k="video" style={{ width: 44, height: 44, color: "var(--y)" }} /></div>
          <h3>{v.name}</h3>
          <div className="row">{(v.cats || []).map((t: string) => <span key={t} className="pill">{t}</span>)}</div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>{visTxt(v)}</p>
          <div className="row">{/^https:\/\//.test(v.url || "") && <a href={v.url} target="_blank" rel="noopener noreferrer">Ver vídeo</a>}<span className="sp" /><button className="s" onClick={() => videoForm(k, v)}>Editar</button></div>
        </div>
      ))}</div> : <p className="muted">Añade vídeos de YouTube o Vimeo con etiquetas para que tus clientes los vean en su app.</p>}
    </Pagina>
  );
}

// ===== Documentos =====
function docForm(k: Kit, d0?: any) {
  const isNew = !d0;
  const d = d0 || { id: uid(), vis: "all" };
  k.form({
    titulo: isNew ? "Añadir documento" : "Editar documento",
    cuerpo: <>
      <Fld n="url" l={<>Archivo <small>enlace a tu PDF o documento compartido</small></>} v={d.url} t="url" x={{ placeholder: "https://" }} />
      <Fld n="name" l="Nombre del documento" v={d.name} req x={{ placeholder: "Ej.: Pautas de descanso y recuperación" }} />
      <Ta n="desc" l={<>Descripción <small>(opcional)</small></>} v={d.desc} />
      <Visibilidad k={k} d={d} />
    </>,
    guardar: (f) => { k.put("docs", { ...d, name: f.name, url: f.url, desc: f.desc, vis: f.vis, tags: splitT(f.tags) }); k.toast("Documento guardado"); },
    borrar: isNew ? null : () => k.del("docs", d.id, "Documento"),
  });
}

export function Documentos() {
  const k = useKit();
  const ds = k.d.arr("docs");
  return (
    <Pagina sec="libreria" sub="documentos">
      <div className="head"><h1>Documentos <sup>{ds.length}</sup></h1></div>
      <Tabla rows={ds} find={(d) => d.name + " " + (d.desc || "")} ph="Buscar documento"
        actions={<button className="p" onClick={() => docForm(k)}><Icono k="plus" />Añadir documento</button>}
        empty="Comparte guías, pautas y PDF con tus clientes."
        cols={[
          { l: "Nombre", v: (d) => <b>{d.name}</b>, s: (d) => d.name },
          { l: "Descripción", v: (d) => d.desc || "" },
          { l: "Visibilidad", v: visTxt },
          { l: "Enlace", v: (d) => (/^https:\/\//.test(d.url || "") ? <a href={d.url} target="_blank" rel="noopener noreferrer">Abrir</a> : "—") },
          { l: "", v: (d) => <button className="s" onClick={() => docForm(k, d)}>Editar</button> },
        ]} />
    </Pagina>
  );
}

// ===== Formularios =====
export const QT: Record<string, [string, string]> = {
  short: ["Respuesta corta", "edit"], long: ["Respuesta larga", "list"], single: ["Opción única", "check"], multi: ["Opción múltiple", "check"],
  number: ["Número", "ruler"], scale: ["Escala lineal (del 1 al 5)", "chart"], yesno: ["Respuesta Sí / No", "check"], file: ["Archivo / Media", "camera"],
};
const PARQ = ["¿Te ha dicho un médico que tienes un problema de corazón y que solo debes hacer actividad física recomendada por un médico?", "¿Sientes dolor en el pecho cuando haces actividad física?", "En el último mes, ¿has tenido dolor en el pecho sin hacer actividad física?", "¿Pierdes el equilibrio por mareos o has perdido alguna vez el conocimiento?", "¿Tienes algún problema en huesos o articulaciones que pueda empeorar con la actividad física?", "¿Tomas medicación para la tensión arterial o el corazón?", "¿Conoces alguna otra razón por la que no debas hacer actividad física?"];

export function Formularios() {
  const k = useKit();
  const fs = k.d.arr("forms");
  const clientes = k.d.arr("clients");
  const respuestas = (f: any) => clientes.reduce((a, c) => a + (c.forms || []).filter((x: any) => x.formId === f.id).length, 0);
  const nuevo = () => { const f = { id: uid(), name: "Nuevo formulario", kind: "Inicial", questions: [] }; k.put("forms", f, true); k.go(R.libreria("formularios/" + f.id)); };
  return (
    <Pagina sec="libreria" sub="formularios">
      <div className="head"><h1>Formularios <sup>{fs.length}</sup></h1></div>
      <Tabla rows={fs} find={(f) => f.name} ph="Buscar por nombre…" href={(f) => R.libreria("formularios/" + f.id)}
        actions={<><button className="p" onClick={nuevo}><Icono k="plus" />Añadir formulario</button>
          <button onClick={() => { k.put("forms", { id: uid(), name: "PAR-Q (aptitud para la actividad física)", kind: "Salud", questions: PARQ.map((q) => ({ q, type: "yesno" })) }); k.toast("PAR-Q añadido a tus formularios"); }}>Crear PAR-Q</button></>}
        empty="Crea un cuestionario inicial para tus nuevos clientes."
        cols={[
          { l: "Nombre", v: (f) => <b>{f.name}</b>, s: (f) => f.name },
          { l: "Tipo", v: (f) => <span className="pill">{f.kind || "Inicial"}</span> },
          { l: "Preguntas", v: (f) => (f.questions || []).length },
          { l: "Respuestas", v: respuestas },
          { l: "", v: (f) => <button className="s" onClick={(e) => { e.stopPropagation(); k.put("forms", { ...clon(f), id: uid(), name: f.name + " (copia)" }); k.toast("Formulario duplicado"); }}>Duplicar</button> },
        ]} />
    </Pagina>
  );
}

export function EditorFormulario({ id }: { id: string }) {
  const k = useKit();
  const src = k.S.forms[id];
  const [f, setF] = useState<any>(() => { if (!src) return null; const d = clon(src); d.questions = (d.questions || []).map((q: any) => ({ type: "long", ...q })); return d; });
  if (!src || !f) return <Pagina sec="libreria" sub="formularios"><h1>Formulario no encontrado</h1><Link href={R.libreria("formularios")}>Volver a formularios</Link></Pagina>;
  const cambiar = (fn: (x: any) => void) => setF((d: any) => { const n = clon(d); fn(n); return n; });
  const salir = () => k.go(R.libreria("formularios"));
  return (
    <Pagina sec="libreria" sub="formularios" mas={f.name || "Formulario"}>
      <div className="head">
        <div className="row"><button className="ic" onClick={salir} aria-label="Volver"><Icono k="left" /></button><h1>Editar formulario</h1></div>
        <div className="row">
          <button className="g" onClick={() => { k.del("forms", id, "Formulario"); salir(); }}>Eliminar</button>
          <button onClick={salir}>Cancelar</button>
          <button className="p" onClick={() => { k.put("forms", { ...f, questions: f.questions.filter((q: any) => (q.q || "").trim()) }, true); k.toast("Formulario guardado"); salir(); }}><Icono k="check" />Guardar formulario</button>
        </div>
      </div>
      <div className="card f" style={{ marginBottom: 14 }}><div className="f2">
        <label>Nombre<input value={f.name || ""} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.name = v; }); }} /></label>
        <label>Tipo<select value={f.kind || "Inicial"} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.kind = v; }); }}>{["Inicial", "Seguimiento", "Salud"].map((x) => <option key={x}>{x}</option>)}</select></label>
      </div></div>
      {f.questions.map((q: any, i: number) => (
        <div key={i} className="exday">
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="pill y">{i + 1}</span>
            <span className="pill"><Icono k={QT[q.type]?.[1]} style={{ width: 14, height: 14 }} />{QT[q.type]?.[0]}</span>
            <span className="sp" />
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 500, fontSize: 14 }}>
              <input type="checkbox" checked={!!q.req} onChange={(e) => { const v = e.target.checked; cambiar((x) => { x.questions[i].req = v; }); }} style={{ width: 18, minHeight: 18 }} />Obligatoria</label>
            <button className="s g ic" disabled={!i} onClick={() => cambiar((x) => { const a = x.questions; [a[i - 1], a[i]] = [a[i], a[i - 1]]; })} aria-label="Subir pregunta"><Icono k="left" style={{ transform: "rotate(90deg)" }} /></button>
            <button className="s g ic" onClick={() => cambiar((x) => { x.questions.splice(i, 1); })} aria-label="Quitar pregunta"><Icono k="trash" /></button>
          </div>
          <label>Pregunta<input value={q.q || ""} autoFocus={!q.q} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.questions[i].q = v; }); }} /></label>
          {(q.type === "single" || q.type === "multi") && <label>Opciones <small>una por línea</small>
            <textarea value={(q.opts || []).join("\n")} onChange={(e) => { const v = e.target.value; cambiar((x) => { x.questions[i].opts = v.split("\n"); }); }} /></label>}
        </div>
      ))}
      <div className="card f" style={{ textAlign: "center" }}>
        <b>{f.questions.length ? "Añade otra pregunta" : "Empieza por el principio"}</b>
        <span className="muted">Añade preguntas y recoge información valiosa para entender mejor a tus clientes.</span>
        <div className="qtype">{Object.entries(QT).map(([kk, [l, ic]]) => (
          <button key={kk} className="s" onClick={() => cambiar((x) => { x.questions.push({ q: "", type: kk, opts: kk === "single" || kk === "multi" ? ["Opción 1", "Opción 2"] : undefined }); })}><Icono k={ic} />{l}</button>
        ))}</div>
      </div>
    </Pagina>
  );
}

// ===== Logros =====
function CamposLogro({ k, x }: { k: Kit; x: any }) {
  const [cond, setCond] = useState<string>(x.cond);
  const [dur, setDur] = useState<string>(x.dur);
  return (
    <>
      <p className="muted" style={{ margin: 0 }}>Define el logro que verá tu cliente en la app.</p>
      <Fld n="name" l="Nombre" v={x.name} req x={{ placeholder: "Ej.: 20 entrenamientos completados" }} />
      <Ta n="desc" l="Descripción" v={x.desc} x={{ placeholder: "Describe el logro e indica qué tiene que hacer tu cliente para conseguirlo" }} />
      <Sel n="cat" l="Categoría" v={x.cat} opts={Object.entries(ACAT).map(([kk, [l]]) => [kk, l] as [string, string])} />
      <h3 style={{ margin: "6px 0 0" }}>Condiciones</h3>
      <p className="muted" style={{ margin: 0 }}>Define qué tiene que cumplir tu cliente para desbloquear este logro.</p>
      <Sel n="cond" l="Condición" v={x.cond} onChange={setCond} opts={Object.entries(ACOND).map(([kk, [l]]) => [kk, l] as [string, string])} />
      <div className="f2">
        <Fld n="goal" l="Objetivo" v={x.goal} t="number" req x={{ min: 0, step: "any" }} />
        {(cond === "weight" || cond === "reps") && <Sel n="ex" l="Ejercicio" v={x.ex || ""} opts={[["", "Cualquier ejercicio"], ...k.d.allEx().map((e) => [e.id, e.name] as [string, string])]} />}
        {cond === "bodyweight" && <Sel n="dir" l="Dirección" v={x.dir} opts={[["down", "Bajar de peso"], ["up", "Subir de peso"]]} />}
      </div>
      <h3 style={{ margin: "6px 0 0" }}>Duración</h3>
      <Sel n="dur" l="Periodo" v={x.dur} onChange={setDur} opts={[["unlimited", "Ilimitado"], ["range", "Entre dos fechas"], ["assign", "Días desde el alta del cliente"]]} />
      <div className="f2">
        {dur === "range" && <><Fld n="from" l="Desde" v={x.from} t="date" /><Fld n="to" l="Hasta" v={x.to} t="date" /></>}
        {dur === "assign" && <Fld n="days" l="Número de días" v={x.days || 30} t="number" x={{ min: 1 }} />}
      </div>
    </>
  );
}

function logroForm(k: Kit, x0?: any) {
  const isNew = !x0 || x0.base;
  const x = x0 ? { ...x0 } : { cat: "custom", cond: "workouts", goal: 10, dur: "unlimited", dir: "down" };
  if (isNew) { x.id = uid(); delete x.base; if (x.cat !== "custom") x.cat = "custom"; }
  k.form({
    titulo: isNew ? "Añadir nuevo logro" : "Editar logro",
    cuerpo: <CamposLogro k={k} x={x} />,
    ok: isNew ? "Crear logro" : "Guardar",
    guardar: (f) => { k.put("achievements", { ...x, ...f, goal: num(f.goal) || 1, days: num(f.days) }); k.toast("Logro guardado"); },
    borrar: isNew ? null : () => k.del("achievements", x.id, "Logro"),
  });
}

export function Logros() {
  const k = useKit();
  const L = logros(k.d);
  const [q, setQ] = useState("");
  const todos = L.achList();
  const lista = todos.filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()));
  const clientes = k.d.arr("clients");
  return (
    <Pagina sec="libreria" sub="logros">
      <div className="head">
        <div><h1>Logros <sup>{todos.length}</sup></h1><p className="muted" style={{ margin: "4px 0 0" }}>Crea logros personalizados para tus clientes y motívalos a seguir avanzando hacia sus metas.</p></div>
        <button className="p" onClick={() => logroForm(k)}><Icono k="plus" />Añadir logro</button>
      </div>
      <div className="tbar"><div className="search"><Icono k="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre…" aria-label="Buscar logro" /></div></div>
      {Object.entries(ACAT).map(([cat, [l, ic]]) => {
        const xs = lista.filter((x) => x.cat === cat);
        return (
          <div key={cat} className="card" style={{ marginBottom: 14 }}>
            <div className="row" style={{ marginBottom: 10 }}><Icono k={ic} style={{ width: 20, height: 20 }} /><h2 style={{ margin: 0 }}>{l}</h2><span className="pill">{xs.length}</span></div>
            {xs.length ? <div className="grid g3">{xs.map((x) => (
              <div key={x.id} className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
                <span className="badge on"><Icono k={ic} /></span>
                <div className="grow"><b>{x.name}</b>
                  <div className="muted" style={{ fontSize: 13 }}>{L.achCond(x)}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{clientes.filter((c) => L.achState(x, c).ok).length} clientes lo han conseguido</div></div>
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  {x.base ? <button className="s g" onClick={() => logroForm(k, { ...ACH_BASE.find((b) => b.id === x.id), name: x.name + " (copia)" })} aria-label="Duplicar"><Icono k="copy" /></button>
                    : <button className="s g" onClick={() => logroForm(k, k.S.achievements[x.id])}>Editar</button>}
                </div>
              </div>
            ))}</div> : <p className="muted" style={{ margin: 0 }}>Aún no hay logros en esta categoría.</p>}
          </div>
        );
      })}
    </Pagina>
  );
}
