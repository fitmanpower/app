"use client";
// Evaluación inicial de la clienta: datos calculados con la «Calculadora de Nivel 2.1», pasos 1-2-3, favoritos y
// todas sus respuestas. Y el formulario de 6 pasos para rellenarla (la clienta desde su enlace o el entrenador).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { today } from "../base";
import type { Kit } from "../kit";
import { conEvaluacion, SECCIONES_EV, type Nutri } from "./estado";
import M from "./motor";

const r1 = (x: number) => M.fmt(Math.round(x * 10) / 10);
const v = (x: any) => (Array.isArray(x) ? (x.length ? x.join(" · ") : "—") : x || "—");

export function Evaluacion({ n, guardar, aplicar, editar }: { n: Nutri; guardar: (n: Nutri) => void; aplicar: (rac: number) => void; editar: () => void }) {
  const a = n.eval!.a;
  const k: any = M.calc({ eval: n.eval, pasos: n.pasos, deficit: n.deficit });
  const fl = M.flags(a);
  const imp = [fl.atracones ? "Tiene atracones (" + (a.frecuencia || "frecuencia sin indicar") + ")" : "", a.alergia, a.medicacion ? "Medicación: " + a.medicacion : "",
    a.dolorDesc ? "Dolor: " + a.dolorDesc : "", a.contraDesc ? "Contraindicaciones: " + a.contraDesc : "", a.extra ? "Ejercicio extra: " + a.extra : ""].filter(Boolean);
  const secs = n.eval!.secs || SECCIONES_EV.map((s) => ({ t: s.titulo, q: s.preguntas.map((q) => ({ id: q.id, l: q.texto })) }));
  return <>
    <div className="evgrid">
      <div className="panel">
        <h3>Datos calculados</h3>
        {k.sinPeso ? <p className="muted">Faltan peso, altura o edad: elige tú las raciones.</p> : <>
          <div className="kpis"><div><b>{r1(k.imc)}</b><span>IMC · {k.clas}</span></div><div><b>{Math.round(k.graso)}%</b><span>% graso aprox.</span></div><div><b>{r1(k.pIdeal)} kg</b><span>Peso ideal (IMC 25)</span></div></div>
          <h3 style={{ marginTop: 16 }}>Requerimientos energéticos</h3>
          <div className="kpis"><div><b>{Math.round(k.tmb)}</b><span>TMB{k.usaIdeal ? " (con peso ideal)" : ""}</span></div><div><b>{M.fmt(k.fa)}</b><span>Factor de actividad</span></div><div><b>{Math.round(k.gasto)}</b><span>Gasto diario</span></div></div>
          <label className="field" style={{ marginTop: 12 }}>Pasos diarios (escríbelos tú)
            <input className="search" type="number" defaultValue={k.pasos} key={String(k.pasos)} onBlur={(e) => guardar({ ...n, pasos: parseFloat(e.target.value) || 0 })} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} /></label>
          <div className="row">
            <button className="chip" type="button" aria-pressed={k.deficit !== "alt"} onClick={() => guardar({ ...n, deficit: "std" })}>Objetivo: gasto × 0,75 − 200 · {Math.round(k.objStd)} kcal</button>
            <button className="chip" type="button" aria-pressed={k.deficit === "alt"} onClick={() => guardar({ ...n, deficit: "alt" })}>Alternativa: gasto − 700 · {Math.round(k.objAlt)} kcal</button>
          </div>
          <table className="mac"><tbody>
            <tr><th></th><th>Gramos</th><th>Raciones</th></tr>
            <tr><td>Proteína</td><td>{r1(k.protG)} g</td><td><b>{M.fmt(k.rP)}</b></td></tr>
            <tr><td>Grasa</td><td>{r1(k.grasaG)} g</td><td><b>{M.fmt(k.rG)}</b></td></tr>
            <tr><td>Hidratos</td><td>{k.hcG} g</td><td><b>{M.fmt(k.rC)}</b></td></tr>
            <tr className="tot"><td>Total</td><td>{Math.round(k.obj)} kcal</td><td><b>{k.rac} raciones</b></td></tr>
          </tbody></table>
        </>}
        <p className={"sendmode " + (fl.atracones ? "warn" : "")}>Forma de enviarlo: <b>{fl.atracones ? "SIN CANTIDADES" : "CON CANTIDADES"}</b>{fl.atracones ? " · ha marcado que tiene atracones" : ""}</p>
        <label className="chk"><input type="checkbox" checked={!!n.noQty} onChange={(e) => guardar({ ...n, noQty: e.target.checked })} /> Ocultar los gramos en su app (verá solo raciones)</label>
        <div className="row" style={{ marginTop: 10 }}>
          {k.sinPeso ? ["10", "11", "12"].map((r) => <button key={r} className="btn" type="button" onClick={() => aplicar(+r)}>Aplicar {r} raciones</button>)
            : <button className="btn k" type="button" onClick={() => aplicar(k.rac)}>Aplicar {k.rac} raciones · {a.comidas || 4} comidas</button>}
        </div>
      </div>
      <div className="panel">
        <h3>Paso 1 · Aspectos a tener en cuenta</h3>
        <dl className="facts"><dt>Objetivo principal</dt><dd>{v(a.objetivo)}{a.objetivoDef ? " (" + a.objetivoDef + ")" : ""}</dd><dt>Cómo tratarla si no cumple</dt><dd>{v(a.trato)}</dd><dt>Menú que tiene</dt><dd>{k.sinPeso ? "—" : k.rac + " raciones"}</dd></dl>
        {imp.length > 0 && <><p className="lbl2">Puntos importantes</p><ul className="imp">{imp.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
        <h3 style={{ marginTop: 16 }}>Paso 2 · Cambios a realizar en el menú</h3>
        <dl className="facts"><dt>Nº de comidas</dt><dd>{v(a.comidas)} (horarios: {v(a.horasComida)})</dd><dt>Quitar estos alimentos</dt><dd>{v(a.noQuiere)}</dd><dt>Leche</dt><dd>{v(a.leche)}</dd>
          <dt>Incluir en el desayuno</dt><dd>{v(a.desayunoFav)}</dd><dt>Incluir en el menú</dt><dd>{v(a.platosFav)}</dd><dt>Añadir este alimento</dt><dd>{v(a.indispensable)}</dd>
          <dt>Intolerancias y medicación</dt><dd>{v(a.alergia)} · {v(a.medicacion)}</dd><dt>«Pop y no stop»</dt><dd>{v(a.popStop)}</dd></dl>
        {(n.excl || []).length > 0 && <p className="excl">🚫 El generador ya evita: <b>{n.excl!.join(", ")}</b></p>}
        <h3 style={{ marginTop: 16 }}>Paso 3 · Ejercicio</h3>
        <dl className="facts"><dt>¿Cambiar programa a gym?</dt><dd>{fl.gym ? "Sí, poner rutina para gym" : fl.rack ? "Tiene rack en casa: mira su test inicial" : "No"}</dd>
          <dt>¿Ajustar por dolores o contraindicaciones?</dt><dd>{fl.ajuste ? "Sí: " + [a.dolorDesc, a.contraDesc].filter(Boolean).join(" y ") : "No"}</dd></dl>
      </div>
    </div>
    <div className="panel"><h3>Sus alimentos favoritos</h3>
      <dl className="facts"><dt>Proteína en desayuno y snacks</dt><dd>{v(a.fPdes)}</dd><dt>Hidratos en desayuno y snacks</dt><dd>{v(a.fCdes)}</dd><dt>Grasa en desayuno y snacks</dt><dd>{v(a.fGdes)}</dd>
        <dt>Proteína en comida y cena</dt><dd>{v(a.fPcom)}</dd><dt>Hidratos en comida y cena</dt><dd>{v(a.fCcom)}</dd><dt>Grasa en comida y cena</dt><dd>{v(a.fGcom)}</dd></dl>
    </div>
    <div className="panel"><div className="row between"><h3 style={{ margin: 0 }}>Todas sus respuestas</h3><button className="btn sm" type="button" onClick={editar}>Editar respuestas</button></div>
      {secs.map((s: any) => <details key={s.t}><summary>{s.t}</summary><dl className="facts">{s.q.map((q: any) => <FragmentoQ key={q.id} l={q.l} val={v(a[q.id])} />)}</dl></details>)}
    </div>
  </>;
}
const FragmentoQ = ({ l, val }: { l: string; val: string }) => <><dt>{l}</dt><dd>{val}</dd></>;

/** Alimentos de la base de datos de un grupo, para «marca los alimentos que te gustaría incluir». */
function Alimentos({ grupo, val, cambiar }: { grupo: string; val: string[]; cambiar: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const qq = M.norm(q);
  const seen = new Set<string>();
  const ops = M.F.filter((f: any) => f.db && f.m === grupo && (!qq || M.norm(f.n).includes(qq))).map((f: any) => f.n as string)
    .filter((x: string) => { const key = M.norm(x); if (seen.has(key) || val.includes(x)) return false; seen.add(key); return true; }).slice(0, 12);
  return <>
    {val.length > 0 && <div className="ops" style={{ marginBottom: 6 }}>{val.map((x) => <label key={x} onClick={() => cambiar(val.filter((y) => y !== x))}><input type="checkbox" checked readOnly />{x} ×</label>)}</div>}
    <input type="search" placeholder="Buscar alimento…" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="ops" style={{ marginTop: 6 }}>{ops.map((x: string) => <label key={x} onClick={() => cambiar([...val, x])}><input type="checkbox" checked={false} readOnly />{x}</label>)}</div>
  </>;
}

/** Formulario de evaluación inicial (6 pasos), con las mismas preguntas que la clienta. */
export function RellenarEvaluacion({ k, c, n, listo, alta, total, intro }: { k: Kit; c: any; n: Nutri; listo: () => void; alta?: boolean; total?: number; intro?: React.ReactNode }) {
  const [a, setA] = useState<Record<string, any>>(() => ({ ...datosDeFicha(c), ...(n.eval?.a || {}) }));
  const [paso, setPaso] = useState(0);
  const [falta, setFalta] = useState<string[]>([]);
  const s = SECCIONES_EV[paso];
  const caja = useRef<HTMLDivElement>(null);
  /* En el alta cada paso es una página: al cambiar de paso se vuelve arriba. */
  useEffect(() => { const bd = caja.current?.closest(".ph-bd"); if (bd) bd.scrollTop = 0; }, [paso]);
  const nPasos = total || SECCIONES_EV.length;
  const set = (id: string, val: any) => { setA((x) => ({ ...x, [id]: val })); setFalta((f) => f.filter((y) => y !== id)); };
  const vacia = (v: any) => v == null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === "");
  /* En el alta de la clienta, las preguntas obligatorias de un paso hay que contestarlas antes de seguir. */
  const pendientes = (i: number) => (alta ? SECCIONES_EV[i].preguntas.filter((q: any) => q.obligatoria && vacia(a[q.id]) && !(q.id === "peso" && a.afecta === "Sí")).map((q: any) => q.id) : []);
  const irA = (i: number) => {
    for (let j = 0; j < Math.min(i, SECCIONES_EV.length); j++) {
      const f = pendientes(j);
      if (f.length) { setPaso(j); setFalta(f); k.toast("Contesta las preguntas marcadas con * para seguir"); return false; }
    }
    setPaso(i); setFalta([]); return true;
  };
  const guardar = () => {
    if (alta && !irA(SECCIONES_EV.length)) return;
    k.put("clients", alta ? { ...datosIniciales(c, a), nutri: conEvaluacion(n, a) } : { ...c, nutri: conEvaluacion(n, a) });
    k.toast(alta ? "¡Listo! Ya estás dada de alta" : "Evaluación inicial guardada. Revisa la calculadora y aplica sus raciones.");
    listo();
  };
  return (
    <div className="panel ev-form" ref={caja}>
      {alta && <div className="alta-prog" aria-hidden="true">{Array.from({ length: nPasos }, (_, i) => <i key={i} className={i <= paso ? "on" : ""} />)}</div>}
      <p className="eyebrow">Paso {paso + 1} de {nPasos}</p>
      <h3 style={{ fontSize: 18, textTransform: "none", letterSpacing: 0 }}>{s.titulo}</h3>
      {alta && paso === 0 && intro}
      {s.intro && <p className="muted" style={{ fontSize: 13 }}>{s.intro}</p>}
      {!alta && <div className="row" style={{ margin: "0 0 14px" }}>{SECCIONES_EV.map((x, i) => <button key={x.titulo} className="chip" type="button" aria-pressed={i === paso} onClick={() => irA(i)}>{i + 1}. {x.titulo}</button>)}</div>}
      {s.preguntas.map((q: any) => (
        <div key={q.id} className={"q" + (falta.includes(q.id) ? " falta" : "")}><b>{q.texto}{q.obligatoria ? " *" : ""}</b>
          {q.ayuda && <p className="ayuda">{q.ayuda}</p>}
          {q.tipo === "radio" ? <div className="ops">{q.opciones.map((o: string) => <label key={o}><input type="radio" name={q.id} checked={a[q.id] === o} onChange={() => set(q.id, o)} />{o}</label>)}</div>
            : q.tipo === "check" ? <div className="ops">{q.opciones.map((o: string) => { const arr: string[] = a[q.id] || []; return <label key={o}><input type="checkbox" checked={arr.includes(o)} onChange={(e) => set(q.id, e.target.checked ? [...arr, o] : arr.filter((y) => y !== o))} />{o}</label>; })}</div>
              : q.tipo === "foods" ? <Alimentos grupo={q.grupo} val={a[q.id] || []} cambiar={(val) => set(q.id, val)} />
                : q.tipo === "area" ? <textarea rows={3} value={a[q.id] || ""} onChange={(e) => set(q.id, e.target.value)} />
                  : <input type={q.tipo === "number" ? "number" : q.tipo === "date" ? "date" : "text"} value={a[q.id] || ""} onChange={(e) => set(q.id, e.target.value)} />}
        </div>))}
      <div className="row" style={{ justifyContent: "space-between" }}>
        {alta && paso === 0 ? <span /> : <button className="btn" type="button" disabled={paso === 0} onClick={() => { setPaso(paso - 1); setFalta([]); }}>← Anterior</button>}
        <div className="row">
          {!alta && <button className="btn" type="button" onClick={guardar}>Guardar ahora</button>}
          {paso < SECCIONES_EV.length - 1 ? <button className="btn k" type="button" onClick={() => irA(paso + 1)}>Siguiente →</button>
            : <button className="btn k" type="button" onClick={guardar}>{alta ? (nPasos > SECCIONES_EV.length ? "Siguiente →" : "Terminar mi alta") : "Guardar evaluación"}</button>}
        </div>
      </div>
    </div>
  );
}

/** En el alta, sus datos iniciales pasan a su ficha (solo lo que aún esté vacío) y el peso, a su primera medida. */
export function datosIniciales(c: any, a: Record<string, any>) {
  const v = (x: any) => (x == null ? "" : String(x).trim());
  const num = (x: any) => { const f = parseFloat(v(x).replace(",", ".")); return Number.isFinite(f) && f > 0 ? f : null; };
  const d: any = { ...c };
  const pon = (campo: string, val: any) => { if (val != null && val !== "" && (d[campo] == null || d[campo] === "")) d[campo] = val; };
  pon("name", v(a.nombre)); pon("email", v(a.email)); pon("phone", v(a.tel));
  pon("sex", a.sexo === "Femenino" ? "m" : a.sexo === "Masculino" ? "h" : "");
  pon("birth", v(a.nac)); pon("age", num(a.edad)); pon("height", num(a.altura));
  pon("goal", v(a.objetivo)); pon("allergies", v(a.alergia));
  const peso = num(a.peso);
  if (peso && !(c.metrics || []).length) d.metrics = [{ date: today(), weight: peso }];
  return d;
}

/** Lo que el equipo ya tiene de ella (ficha de la app de equipo, que viene del CRM) sale ya rellenado en el alta. */
export function datosDeFicha(c: any): Record<string, any> {
  const d: Record<string, any> = {};
  const pon = (id: string, v: any) => { if (v != null && String(v).trim() !== "") d[id] = typeof v === "number" ? String(v) : v; };
  pon("nombre", c.name); pon("email", c.email); pon("tel", c.phone);
  pon("sexo", c.sex === "m" ? "Femenino" : c.sex === "h" ? "Masculino" : "");
  pon("nac", c.birth); pon("edad", c.age); pon("altura", c.height);
  pon("alergia", c.allergies);
  const peso = (c.metrics || []).filter((m: any) => m.weight != null).sort((x: any, y: any) => (x.date < y.date ? -1 : 1)).pop()?.weight;
  pon("peso", peso);
  const obj = SECCIONES_EV.flatMap((s) => s.preguntas).find((q: any) => q.id === "objetivo");
  if (c.goal && obj?.opciones?.includes(c.goal)) d.objetivo = c.goal;
  return d;
}
