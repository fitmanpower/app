"use client";
// Librería de entrenamiento: workouts, cardio y hábitos, y plantillas. Los programas están en Programas.tsx.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fd, today } from "../../base";
import { uid } from "../../datos";
import { exCount, isEx } from "../../dominio";
import { R, useKit, type Kit } from "../../kit";
import { Pagina } from "../../Marco";
import { Fld, Icono, Sel, Tabla } from "../../ui";

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

// ===== Workouts =====
export function nuevoWorkout(k: Kit) {
  const w = { id: uid(), name: "Nuevo workout", desc: "", wtype: "standard", created: today(), items: [{ kind: "block", title: "Calentamiento" }, { ex: "b30", sets: "2", reps: "40 s", rest: "30 s", load: "" }, { kind: "block", title: "Bloque 1" }, { ex: "b10", sets: "4", reps: "8-10", rest: "90 s", load: "" }, { kind: "rest", secs: "60 s" }] };
  k.put("workouts", w, true);
  k.go(R.libreria("workouts/" + w.id));
}

export function Workouts() {
  const k = useKit();
  const ws = k.d.arr("workouts");
  return (
    <Pagina sec="libreria" sub="workouts">
      <div className="head"><h1>Workouts <sup>{ws.length}</sup></h1></div>
      <Tabla rows={ws} find={(w) => w.name + " " + (w.desc || "")} ph="Buscar por nombre o descripción…" href={(w) => R.libreria("workouts/" + w.id)}
        actions={<button className="p" onClick={() => nuevoWorkout(k)}><Icono k="plus" />Añadir workout</button>}
        empty="Crea tu primer workout para asignarlo en la planificación."
        cols={[
          { l: "Nombre", v: (w) => <b>{w.name}</b>, s: (w) => (w.name || "").toLowerCase() },
          { l: "Descripción", v: (w) => w.desc || "" },
          { l: "Tipo", v: (w) => <span className="pill">{w.wtype === "simple" ? "Sencillo" : "Normal"}</span> },
          { l: "Ejercicios", v: (w) => exCount(w.items), s: (w) => exCount(w.items) },
          { l: "Grupos", v: (w) => [...new Set((w.items || []).filter(isEx).map((i: any) => k.d.exById(i.ex)?.muscle).filter(Boolean))].join(", ") },
          { l: "Creación", v: (w) => fd(w.created), s: (w) => w.created || "" },
        ]} />
    </Pagina>
  );
}

export function VistaWorkout({ k, w }: { k: Kit; w: any }) {
  let n = 0;
  return (
    <div className="pvw">
      <h3 style={{ margin: "0 0 4px" }}>{w.name}</h3>
      {w.desc && <p className="muted" style={{ margin: "0 0 10px" }}>{w.desc}</p>}
      {w.wtype === "simple" ? <div className="card f" style={{ whiteSpace: "pre-wrap" }}>{w.text || "Sin instrucciones."}</div>
        : (w.items || []).length ? (w.items || []).map((it: any, i: number) => it.kind === "block" ? <div key={i} className="pblk">{it.title || "Bloque"}{it.desc && <small style={{ display: "block", fontWeight: 400, opacity: .8 }}>{it.desc}</small>}</div>
          : it.kind === "rest" ? <div key={i} className="prst"><span>Descansa durante {it.secs}</span><Icono k="clock" /></div>
            : <details key={i} className="pex"><summary><span className="num">{++n}</span><b>{k.d.exName(it.ex)}</b>{it.ss && <span className="pill y">Superserie</span>}<span className="sp" /><span className="muted">{it.sets} series × {it.reps}</span></summary>
              <div className="muted" style={{ padding: "6px 0 4px 40px" }}>Descanso {it.rest || "—"}{it.load ? " · Carga " + it.load + " kg" : ""}{it.note && <><br /><b>{it.note}</b></>}{k.d.exById(it.ex)?.cues && <><br />{k.d.exById(it.ex).cues}</>}</div></details>)
          : <p className="muted">Sin ejercicios.</p>}
    </div>
  );
}

// ===== Cardio y hábitos =====
function habForm(k: Kit) {
  k.form({
    titulo: "Nuevo hábito o cardio",
    cuerpo: <><Fld n="name" l="Nombre" req x={{ placeholder: "Ej.: Dar 12.000 pasos" }} /><Sel n="cat" l="Categoría" v="Cardio" opts={["Pasos", "Cardio", "Nutrición", "Descanso", "Bienestar"]} /></>,
    guardar: (f) => { k.put("exercises", { id: uid(), kind: "habito", name: f.name, cat: f.cat }); k.toast("Hábito creado"); },
  });
}

export function Habitos() {
  const k = useKit();
  const hs = k.d.allHab();
  const tareas = k.d.arr("tasks");
  const asignados = (h: any) => tareas.filter((t) => t.habId === h.id).length;
  return (
    <Pagina sec="libreria" sub="habitos">
      <div className="head"><h1>Cardio y hábitos <sup>{hs.length}</sup></h1><button className="p" onClick={() => habForm(k)}><Icono k="plus" />Crear hábito</button></div>
      <Tabla rows={hs} find={(h) => h.name + " " + (h.cat || "")} ph="Busca cardio o hábitos por nombre" per={15}
        cols={[
          { l: "Nombre", v: (h) => <b>{h.name}</b>, s: (h) => h.name },
          { l: "Categoría", v: (h) => <span className="pill">{h.cat || "—"}</span>, s: (h) => h.cat || "" },
          { l: "Creador", v: (h) => (h.base ? "Fitmanpower" : "Yo") },
          { l: "Asignados", v: asignados, s: asignados },
          { l: "", v: (h) => (h.base ? "" : <button className="s g" onClick={() => k.del("exercises", h.id, "Hábito")}>Eliminar</button>) },
        ]} />
    </Pagina>
  );
}

// ===== Plantillas =====
const TPL = (() => {
  const it = (e: number, sets: string, reps: string, rest: string) => ({ ex: "b" + e, sets, reps, rest, load: "" });
  const B = (t: string) => ({ kind: "block", title: t });
  const Rs = { kind: "rest", secs: "60 s" };
  const ss = (x: any) => ({ ...x, ss: true });
  const L: [string, string, string, any[]][] = [
    ["Gimnasio", "Principiante", "Full body A", [B("Calentamiento"), it(36, "1", "8 min", ""), B("Bloque 1"), it(10, "3", "10", "90 s"), it(0, "3", "10", "90 s"), Rs, B("Bloque 2"), it(7, "3", "12", "60 s"), it(22, "3", "12", "60 s"), it(30, "3", "30 s", "30 s")]],
    ["Gimnasio", "Principiante", "Full body B", [B("Calentamiento"), it(35, "1", "6 min", ""), B("Bloque 1"), it(14, "3", "10", "90 s"), it(6, "3", "10", "90 s"), Rs, B("Bloque 2"), it(12, "3", "12", "60 s"), it(1, "3", "12", "60 s"), it(32, "3", "10", "30 s")]],
    ["Gimnasio", "Intermedio", "Empuje", [B("Calentamiento"), it(24, "2", "15", "30 s"), B("Bloque 1"), it(0, "4", "6-8", "2 min"), it(1, "3", "8-10", "90 s"), Rs, B("Bloque 2"), it(22, "3", "8-10", "90 s"), it(23, "3", "12-15", "45 s"), ss(it(28, "3", "12", "45 s"))]],
    ["Gimnasio", "Intermedio", "Tracción", [B("Calentamiento"), it(24, "2", "15", "30 s"), B("Bloque 1"), it(9, "4", "5", "2 min"), it(5, "4", "6-8", "2 min"), Rs, B("Bloque 2"), it(8, "3", "10", "60 s"), it(26, "3", "12", "45 s"), ss(it(27, "3", "12", "45 s"))]],
    ["Gimnasio", "Avanzado", "Tren inferior hipertrofia", [B("Calentamiento"), it(19, "2", "15", "30 s"), B("Bloque 1"), it(10, "5", "5", "3 min"), it(14, "4", "8", "2 min"), Rs, B("Bloque 2"), it(18, "4", "10", "90 s"), it(15, "3", "12", "60 s"), ss(it(17, "3", "15", "45 s"))]],
    ["En casa con material", "Principiante", "Full body con mancuernas", [B("Calentamiento"), it(38, "3", "40 s", "20 s"), B("Bloque 1"), it(11, "4", "12", "60 s"), it(8, "4", "12", "60 s"), Rs, B("Bloque 2"), it(13, "3", "10", "45 s"), it(39, "3", "15", "45 s")]],
    ["En casa con material", "Intermedio", "Tren superior con gomas y mancuernas", [B("Bloque 1"), it(2, "4", "12", "60 s"), it(8, "4", "12", "60 s"), Rs, B("Bloque 2"), it(23, "3", "15", "45 s"), ss(it(27, "3", "12", "45 s"))]],
    ["Sin material", "Principiante", "Full body sin material", [B("Calentamiento"), it(37, "2", "8", "30 s"), B("Bloque 1"), it(2, "4", "10", "60 s"), it(13, "4", "12", "60 s"), it(19, "4", "15", "45 s"), Rs, B("Bloque 2"), it(30, "3", "40 s", "30 s"), it(32, "3", "12", "30 s")]],
    ["Sin material", "Intermedio", "HIIT 20 minutos", [B("Bloque único · 4 rondas"), it(37, "4", "40 s", "20 s"), it(13, "4", "40 s", "20 s"), it(2, "4", "40 s", "20 s"), it(31, "4", "40 s", "20 s"), { kind: "rest", secs: "90 s" }]],
  ];
  return L.map(([place, level, name, items], i) => ({ id: "t" + i, place, level, name, items }));
})();

export function Plantillas() {
  const k = useKit();
  const lugares = [...new Set(TPL.map((t) => t.place))];
  const duplicar = (t: any) => {
    const w = { id: uid(), name: t.name, desc: t.place + " · " + t.level, wtype: "standard", created: today(), items: clon(t.items) };
    k.put("workouts", w, true);
    k.toast("Plantilla añadida a tus workouts");
    k.go(R.libreria("workouts/" + w.id));
  };
  return (
    <Pagina sec="libreria" sub="plantillas">
      <div className="head"><h1>Plantillas <sup>{TPL.length}</sup></h1></div>
      <p className="muted" style={{ marginTop: -8 }}>Rutinas listas por lugar y nivel. Duplícalas a tus workouts y adáptalas.</p>
      {lugares.map((pl) => (
        <div key={pl}><h2>{pl}</h2>
          <div className="lib" style={{ marginBottom: 18 }}>{TPL.filter((t) => t.place === pl).map((t) => (
            <div key={t.id} className="card">
              <div className="row"><span className="pill y">{t.level}</span><span className="pill">{exCount(t.items)} ejercicios</span></div>
              <h3>{t.name}</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t.items.filter(isEx).slice(0, 4).map((i: any) => k.d.exName(i.ex)).join(" · ")}</p>
              <div className="row">
                <button className="s" onClick={() => k.form({ titulo: "Plantilla", cuerpo: <VistaWorkout k={k} w={t} />, ok: "Cerrar" })}><Icono k="eye" />Ver</button>
                <button className="s p" onClick={() => duplicar(t)}><Icono k="copy" />Duplicar</button>
              </div>
            </div>
          ))}</div>
        </div>
      ))}
    </Pagina>
  );
}
