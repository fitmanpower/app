"use client";
// Evaluación inicial de la clienta: datos calculados con la «Calculadora de Nivel 2.1», pasos 1-2-3, favoritos y
// todas sus respuestas. Y el formulario de 6 pasos para rellenarla (la clienta desde su enlace o el entrenador).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { datosIniciales } from "../altas";
import type { Kit } from "../kit";
import { cerrar, pega, SECCIONES_EV, seccionesDe, toca, vacia } from "./cuestionario";
import { conEvaluacion, type Nutri } from "./estado";
import M from "./motor";
import { Pregunta } from "./Pregunta";

const r1 = (x: number) => M.fmt(Math.round(x * 10) / 10);
/** Contestó algo que no es «No». */
const hay = (x: any) => !vacia(x) && !/^(no|nada|ninguna?)\.?$/i.test(String(x).trim());
const v = (x: any) => (Array.isArray(x) ? (x.length ? x.join(" · ") : "—") : x || "—");

export function Evaluacion({ n, guardar, aplicar, editar }: { n: Nutri; guardar: (n: Nutri) => void; aplicar: (rac: number) => void; editar: () => void }) {
  const a = n.eval!.a;
  const k: any = M.calc({ eval: n.eval, pasos: n.pasos, deficit: n.deficit });
  const fl = M.flags(a);
  const imp = [fl.atracones ? "Tiene atracones (" + (a.frecuencia || "frecuencia sin indicar") + ")" : "", hay(a.alergia) ? "Alergias o intolerancias: " + a.alergia : "", hay(a.medicacion) ? "Medicación: " + a.medicacion : "", a.tca && a.tca !== "No" ? "Trastorno alimentario: " + a.tca : "",
    hay(a.dolorDesc) ? "Dolor, lesión o prohibición médica: " + a.dolorDesc : "", hay(a.contraDesc) ? "Contraindicaciones: " + a.contraDesc : "", hay(a.extra) ? "Ejercicio extra: " + a.extra : ""].filter(Boolean);
  const secs = n.eval!.secs || seccionesDe(a);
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
          {k.rP + k.rG + k.rC !== k.rac && <p className="muted small">Cada fila se redondea a medias raciones. Manda el total, que sale de los gramos exactos.</p>}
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
        <dl className="facts"><dt>Objetivo principal</dt><dd>{v(a.objetivo)}{a.objetivoDef ? " (" + a.objetivoDef + ")" : ""}</dd>{!vacia(a.frenos) && <><dt>Qué le ha frenado</dt><dd>{v(a.frenos)}</dd></>}<dt>Cómo tratarla si no cumple</dt><dd>{v(a.trato)}</dd><dt>Menú que tiene</dt><dd>{k.sinPeso ? "—" : k.rac + " raciones"}</dd></dl>
        {imp.length > 0 && <><p className="lbl2">Puntos importantes</p><ul className="imp">{imp.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
        <h3 style={{ marginTop: 16 }}>Paso 2 · Cambios a realizar en el menú</h3>
        <dl className="facts"><dt>Nº de comidas</dt><dd>{v(a.comidas)} (horarios: {v(a.horasComida)})</dd><dt>Quitar estos alimentos</dt><dd>{v(a.noQuiere)}</dd>{a.leche && <><dt>Leche</dt><dd>{v(a.leche)}</dd></>}
          <dt>{a.platosFav ? "Incluir en el desayuno" : "Su desayuno y sus platos"}</dt><dd>{v(a.desayunoFav)}</dd>{a.platosFav && <><dt>Incluir en el menú</dt><dd>{v(a.platosFav)}</dd></>}{a.indispensable && <><dt>Añadir este alimento</dt><dd>{v(a.indispensable)}</dd></>}
          <dt>Intolerancias y medicación</dt><dd>{v(a.alergia)} · {v(a.medicacion)}</dd><dt>«Pop y no stop»</dt><dd>{v(a.popStop)}</dd></dl>
        {(n.excl || []).length > 0 && <p className="excl">🚫 El generador ya evita: <b>{n.excl!.join(", ")}</b></p>}
        <h3 style={{ marginTop: 16 }}>Paso 3 · Ejercicio</h3>
        <dl className="facts"><dt>¿Cambiar programa a gym?</dt><dd>{fl.gym ? "Sí, poner rutina para gym" : fl.rack ? "Tiene rack en casa: mira su test inicial" : "No"}</dd>
          <dt>¿Ajustar por dolores o contraindicaciones?</dt><dd>{fl.ajuste ? "Sí: " + [a.dolorDesc, a.contraDesc].filter(hay).join(" y ") : "No"}</dd></dl>
      </div>
    </div>
    {["fPdes", "fCdes", "fGdes", "fPcom", "fCcom", "fGcom"].some((x) => !vacia(a[x])) && <div className="panel"><h3>Sus alimentos favoritos</h3>
      <dl className="facts"><dt>Proteína en desayuno y snacks</dt><dd>{v(a.fPdes)}</dd><dt>Hidratos en desayuno y snacks</dt><dd>{v(a.fCdes)}</dd><dt>Grasa en desayuno y snacks</dt><dd>{v(a.fGdes)}</dd>
        <dt>Proteína en comida y cena</dt><dd>{v(a.fPcom)}</dd><dt>Hidratos en comida y cena</dt><dd>{v(a.fCcom)}</dd><dt>Grasa en comida y cena</dt><dd>{v(a.fGcom)}</dd></dl>
    </div>}
    <div className="panel"><div className="row between"><h3 style={{ margin: 0 }}>Todas sus respuestas</h3><button className="btn sm" type="button" onClick={editar}>Editar respuestas</button></div>
      {secs.map((s: any) => <details key={s.t}><summary>{s.t}</summary><dl className="facts">{s.q.map((q: any) => <FragmentoQ key={q.id} l={q.l} val={v(a[q.id])} />)}</dl></details>)}
    </div>
  </>;
}
const FragmentoQ = ({ l, val }: { l: string; val: string }) => <><dt>{l}</dt><dd>{val}</dd></>;

/** Formulario de evaluación inicial por partes, con las mismas preguntas que contesta la clienta. */
export function RellenarEvaluacion({ k, c, n, listo, alta, total, intro }: { k: Kit; c: any; n: Nutri; listo: () => void; alta?: boolean; total?: number; intro?: React.ReactNode }) {
  const [a, setA] = useState<Record<string, any>>(() => ({ ...datosDeFicha(c), ...(n.eval?.a || {}) }));
  const [paso, setPaso] = useState(0);
  const [falta, setFalta] = useState<string[]>([]);
  const s = SECCIONES_EV[paso];
  const caja = useRef<HTMLDivElement>(null);
  /* En el alta cada paso es una página: al cambiar de paso se vuelve arriba. */
  useEffect(() => { const bd = caja.current?.closest(".ph-bd"); if (bd) bd.scrollTop = 0; }, [paso]);
  const nPasos = total || SECCIONES_EV.length;
  const [tiene] = useState(() => { const d = datosDeFicha(c); return ["nombre", "email", "tel"].filter((x) => !vacia(d[x])); });
  const poner = (x: Record<string, any>) => { setA((y) => ({ ...y, ...x })); setFalta((f) => f.filter((y) => !(y in x))); };
  /* En el alta de la clienta, las preguntas obligatorias de un paso hay que contestarlas antes de seguir. */
  const pendientes = (i: number) => (alta ? SECCIONES_EV[i].preguntas.filter((q) => toca(q, a, tiene) && pega(q, a)).map((q) => q.id) : []);
  const irA = (i: number) => {
    for (let j = 0; j < Math.min(i, SECCIONES_EV.length); j++) {
      const f = pendientes(j);
      if (f.length) { setPaso(j); setFalta(f); k.toast("Contesta las preguntas marcadas con * para seguir"); return false; }
    }
    setPaso(i); setFalta([]); return true;
  };
  const guardar = () => {
    if (alta && !irA(SECCIONES_EV.length)) return;
    k.put("clients", alta ? { ...datosIniciales(c, cerrar(a)), nutri: conEvaluacion(n, a) } : { ...c, nutri: conEvaluacion(n, a) });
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
      {s.preguntas.filter((q) => toca(q, a, tiene)).map((q) => (
        <div key={q.id} className={"q" + (falta.includes(q.id) ? " falta" : "")}><b>{q.texto}{q.obligatoria ? " *" : ""}</b>
          {q.ayuda && <p className="ayuda">{q.ayuda}</p>}
          <Pregunta q={q} a={a} poner={poner} />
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
