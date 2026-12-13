"use client";
// Librería de nutrición: planes nutricionales (lista, calculadora y editor), recetas, alimentos y agrupaciones de planes.
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useState } from "react";
import { num } from "../../base";
import { uid } from "../../datos";
import { R, useKit, type Kit } from "../../kit";
import { Pagina } from "../../Marco";
import { addM, FK, MacroBarras, MacroFila, macros, nut, PlanVista, WD, Z } from "../../nutricion";
import { Fld, Icono, Sel, Ta, Tabla } from "../../ui";

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const ACT: [number, string][] = [[1.2, "Sedentario"], [1.375, "Ligero (1-3 días/sem)"], [1.55, "Moderado (3-5 días/sem)"], [1.725, "Alto (6-7 días/sem)"], [1.9, "Muy alto"]];
const GOAL: [number, string][] = [[-0.2, "Perder grasa (-20 %)"], [-0.1, "Definir suave (-10 %)"], [0, "Mantener"], [0.1, "Ganar músculo (+10 %)"]];
const CALC0 = { sex: "h", age: 32, height: 175, weight: 78, act: 1.55, goal: -0.2, prot: 2 };

export function nuevoPlan(k: Kit, tipo: "diario" | "semanal", objetivo?: { kcal: number; p: number; c: number; f: number }) {
  const r = objetivo || macros(CALC0);
  const ml = () => ["Desayuno", "Comida", "Merienda", "Cena"].map((name) => ({ name, foods: [], recipes: [], text: "" }));
  const p = { id: uid(), name: tipo === "semanal" ? "Plan semanal" : "Plan diario", desc: "", ptype: tipo, target: { kcal: r.kcal, p: r.p, c: r.c, f: r.f }, days: tipo === "semanal" ? WD.map((name) => ({ name, meals: ml() })) : [{ name: "Día", meals: ml() }] };
  k.put("plans", p, true);
  k.go(R.libreria("nutricion/" + p.id));
}

async function copiar(k: Kit, txt: string) {
  try { await navigator.clipboard.writeText(txt); k.toast("Copiado al portapapeles"); } catch { k.toast("No se pudo copiar"); }
}

export function listaCompra(k: Kit, p: any) {
  const N = nut(k.S);
  const { alimentos, extra } = N.listaCompra(p);
  const txt = "Lista de la compra · " + p.name + "\n" + [...alimentos.map(({ f, q }) => `- ${f?.name}: ${q} ${f?.unit === "ud" ? "ud" : f?.unit || "g"}`), ...extra.map((x) => "- " + x)].join("\n");
  k.form({
    titulo: "Lista de la compra · " + p.name, ok: "Cerrar",
    cuerpo: <>
      {N.planDays(p).length > 1 && <p className="muted" style={{ margin: 0 }}>Cantidades para toda la semana.</p>}
      <ul style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.8 }}>
        {alimentos.map(({ f, q }) => <li key={f?.id}><b>{f?.name}</b> · {q} {f?.unit === "ud" ? "ud" : f?.unit || "g"}</li>)}
        {extra.map((x) => <li key={x}>{x}</li>)}
      </ul>
      {!alimentos.length && !extra.length && <p className="muted">Este plan no tiene alimentos.</p>}
    </>,
    extra: <button type="button" onClick={() => copiar(k, txt)}><Icono k="copy" />Copiar</button>,
  });
}

export function verPlan(k: Kit, p: any) {
  k.form({
    titulo: "Plan nutricional", ok: "Cerrar", ancho: true,
    cuerpo: <PlanVista p={p} S={k.S} acciones={<>
      <button type="button" className="s" onClick={() => copiar(k, nut(k.S).textoPlan(p))}><Icono k="copy" />Copiar</button>
      {k.S.plans[p.id] && <button type="button" className="s" onClick={() => { k.cerrarForm(); listaCompra(k, p); }}>Lista de la compra</button>}
      {k.S.plans[p.id] && <Link className="s hbtn" href={R.libreria("nutricion/" + p.id)} onClick={() => k.cerrarForm()}><Icono k="edit" />Editar plan</Link>}
    </>} />,
  });
}

export function Nutricion() {
  const k = useKit();
  const N = nut(k.S);
  const ps = k.d.arr("plans");
  const clientes = k.d.arr("clients");
  const [c, setC] = useState(CALC0);
  const r = macros(c);
  const cf = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { const v = key === "sex" ? e.target.value : +e.target.value; setC((x) => ({ ...x, [key]: v })); };
  return (
    <Pagina sec="libreria" sub="nutricion">
      <div className="head"><h1>Planes nutricionales <sup>{ps.length}</sup></h1></div>
      <Tabla rows={ps} find={(p) => p.name + " " + (p.desc || "")} ph="Buscar por nombre o descripción…" href={(p) => R.libreria("nutricion/" + p.id)}
        actions={<><button onClick={() => nuevoPlan(k, "diario")}><Icono k="plus" />Plan diario</button><button className="p" onClick={() => nuevoPlan(k, "semanal")}><Icono k="plus" />Plan semanal</button></>}
        empty="Crea un plan diario o semanal con alimentos y recetas."
        cols={[
          { l: "Nombre", v: (p) => <b>{p.name}</b>, s: (p) => p.name },
          { l: "Descripción", v: (p) => p.desc || "" },
          { l: "Tipo", v: (p) => <span className="pill">{p.ptype === "semanal" ? "Semanal" : "Diario"}</span>, s: (p) => p.ptype || "" },
          { l: "Kcal día", v: (p) => Math.round(N.planMac(p).kcal) + " kcal", s: (p) => N.planMac(p).kcal },
          { l: "Clientes", v: (p) => clientes.filter((x) => x.nutritionId === p.id).length },
          { l: "", v: (p) => <div className="row">
            <button className="s" onClick={(e) => { e.stopPropagation(); verPlan(k, p); }}><Icono k="eye" />Ver</button>
            <button className="s" onClick={(e) => { e.stopPropagation(); k.put("plans", { ...clon(p), id: uid(), name: p.name + " (copia)" }); k.toast("Plan duplicado"); }}>Duplicar</button>
          </div> },
        ]} />
      <div className="grid g2" style={{ marginTop: 18 }}>
        <div className="card f"><h2>Calculadora de macros</h2>
          <div className="f2">
            <label>Sexo<select value={c.sex} onChange={cf("sex")}><option value="h">Hombre</option><option value="m">Mujer</option></select></label>
            <label>Edad<input type="number" value={c.age} onChange={cf("age")} /></label>
            <label>Altura (cm)<input type="number" value={c.height} onChange={cf("height")} /></label>
            <label>Peso (kg)<input type="number" value={c.weight} onChange={cf("weight")} /></label>
            <label>Actividad<select value={c.act} onChange={cf("act")}>{ACT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label>Objetivo<select value={c.goal} onChange={cf("goal")}>{GOAL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label>Proteína (g/kg)<input type="number" step="0.1" value={c.prot} onChange={cf("prot")} /></label>
          </div>
        </div>
        <div className="card" style={{ background: "var(--blk)", color: "#fff", borderColor: "var(--blk)" }}>
          <h2 style={{ color: "#fff" }}>Resultado</h2>
          <div className="big" style={{ color: "var(--y)" }}>{r.kcal}<small style={{ color: "#bbb" }}>kcal/día</small></div>
          <p style={{ color: "#bbb", margin: "6px 0 14px" }}>Metabolismo basal {r.bmr} kcal · Gasto diario {r.tdee} kcal</p>
          <div style={{ ["--soft" as any]: "#2a2a2a" }}><MacroBarras r={r} /></div>
          <button className="y" style={{ marginTop: 14 }} onClick={() => nuevoPlan(k, "diario", r)}>Crear plan con este objetivo</button>
          <p className="note" style={{ color: "#999" }}>Fórmula de Mifflin-St Jeor.</p>
        </div>
      </div>
    </Pagina>
  );
}

function OpcionesAlimento({ N }: { N: ReturnType<typeof nut> }) {
  return <>{FK.filter((x) => x[0] !== "mio").map(([kk, l]) => {
    const fs = N.allFoods().filter((f) => (f.kind || "especifico") === kk);
    return fs.length ? <optgroup key={kk} label={l}>{fs.map((f) => <option key={f.id} value={f.id}>{f.name}{f.unit === "ud" ? " (ud)" : ""}</option>)}</optgroup> : null;
  })}</>;
}

export function EditorPlan({ id }: { id: string }) {
  const k = useKit();
  const N = nut(k.S);
  const src = k.S.plans[id];
  const [p, setP] = useState<any>(() => {
    if (!src) return null;
    const d = clon(src);
    d.days = N.planDays(d).map((x: any) => ({ ...x, meals: x.meals.map((m: any) => ({ foods: [], recipes: [], ...m })) }));
    if (!src.days && !d.target && src.kcal) d.target = { kcal: src.kcal, p: src.p, c: src.c, f: src.f };
    delete d.meals;
    d.ptype = d.ptype || (d.days.length > 1 ? "semanal" : "diario");
    return d;
  });
  const [dia, setDia] = useState(0);
  if (!src || !p) return <Pagina sec="libreria" sub="nutricion"><h1>Plan no encontrado</h1><Link href={R.libreria("nutricion")}>Volver a planes</Link></Pagina>;
  const cambiar = (fn: (x: any) => void) => setP((d: any) => { const n = clon(d); fn(n); return n; });
  const salir = () => k.go(R.libreria("nutricion"));
  const di = Math.min(dia, p.days.length - 1);
  const day = p.days[di];
  const recs = k.d.arr("recipes");
  const txt = (fn: (x: any, v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { const v = e.target.value; cambiar((x) => fn(x, v)); };
  return (
    <Pagina sec="libreria" sub="nutricion" mas={p.name || "Plan"}>
      <div className="head">
        <div className="row"><button className="ic" onClick={salir} aria-label="Volver"><Icono k="left" /></button><h1>Editar plan nutricional</h1></div>
        <div className="row">
          <button className="g" onClick={() => { k.del("plans", id, "Plan"); salir(); }}>Eliminar</button>
          <button onClick={() => verPlan(k, p)}><Icono k="eye" />Vista previa</button>
          <button onClick={salir}>Descartar</button>
          <button className="p" onClick={() => { const m = N.planMac(p); k.put("plans", { ...p, kcal: Math.round(m.kcal), p: Math.round(m.p), c: Math.round(m.c), f: Math.round(m.f) }, true); k.toast("Plan guardado"); salir(); }}>Guardar plan</button>
        </div>
      </div>
      <div className="card f" style={{ marginBottom: 14 }}>
        <div className="seg">{([["diario", "Plan diario"], ["semanal", "Plan semanal"]] as const).map(([kk, l]) => (
          <button key={kk} className={p.ptype === kk ? "on" : ""} onClick={() => {
            if (p.ptype === kk) return;
            cambiar((x) => { x.ptype = kk; x.days = kk === "semanal" ? WD.map((name) => ({ ...clon(x.days[0]), name })) : [{ ...x.days[0], name: "Día" }]; });
            setDia(0);
          }}>{l}</button>
        ))}</div>
        <div className="f2">
          <label>Nombre<input value={p.name || ""} onChange={txt((x, v) => { x.name = v; })} /></label>
          <label>Descripción<input value={p.desc || ""} onChange={txt((x, v) => { x.desc = v; })} /></label>
        </div>
        <div className="f2" style={{ gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
          {[["kcal", "Objetivo kcal"], ["p", "Proteínas (g)"], ["c", "Carbohidratos (g)"], ["f", "Grasas (g)"]].map(([kk, l]) => (
            <label key={kk}>{l}<input type="number" value={p.target?.[kk] ?? ""} onChange={txt((x, v) => { x.target = { ...(x.target || {}), [kk]: v === "" ? "" : +v }; })} /></label>
          ))}
        </div>
      </div>
      {p.ptype === "semanal" && <div className="tabs">{p.days.map((d: any, i: number) => <button key={i} className={i === di ? "on" : ""} onClick={() => setDia(i)}>{d.name}</button>)}</div>}
      <MacroFila m={day.meals.map(N.mealMac).reduce(addM, Z)} target={p.target} />
      {day.meals.map((m: any, mi: number) => {
        const t = N.mealMac(m);
        return (
          <div key={mi} className="exday">
            <div className="row" style={{ marginBottom: 8 }}>
              <input value={m.name || ""} onChange={txt((x, v) => { x.days[di].meals[mi].name = v; })} style={{ maxWidth: 300, fontWeight: 700 }} aria-label="Nombre de la comida" />
              <span className="sp" />
              <span className="pill">{Math.round(t.kcal)} kcal · P {Math.round(t.p)} · C {Math.round(t.c)} · G {Math.round(t.f)}</span>
              <button className="s g" onClick={() => cambiar((x) => { x.days[di].meals.splice(mi, 1); })}><Icono k="trash" />Quitar comida</button>
            </div>
            {(m.foods || []).map((it: any, fi: number) => {
              const f = N.foodById(it.fid);
              const x = N.foodMac(it);
              return (
                <div key={fi} className="row" style={{ marginBottom: 6, flexWrap: "nowrap" }}>
                  <input type="number" min={0} step="any" value={it.qty ?? ""} onChange={txt((y, v) => { y.days[di].meals[mi].foods[fi].qty = v === "" ? "" : +v; })} style={{ maxWidth: 90 }} aria-label="Cantidad" />
                  <span className="muted" style={{ width: 26 }}>{f?.unit === "ud" ? "ud" : f?.unit || "g"}</span>
                  <select value={it.fid} onChange={txt((y, v) => { y.days[di].meals[mi].foods[fi].fid = v; })} aria-label="Alimento"><OpcionesAlimento N={N} /></select>
                  <span className="muted" style={{ whiteSpace: "nowrap", width: 150, textAlign: "end" }}>{Math.round(x.kcal)} kcal · P {Math.round(x.p)}</span>
                  <button className="g ic s" onClick={() => cambiar((y) => { y.days[di].meals[mi].foods.splice(fi, 1); })} aria-label="Quitar alimento"><Icono k="trash" /></button>
                </div>
              );
            })}
            {(m.recipes || []).map((rr: any, ri: number) => (
              <div key={"r" + ri} className="row" style={{ marginBottom: 6, flexWrap: "nowrap" }}>
                <input type="number" min={0.5} step={0.5} value={rr.rations ?? 1} onChange={txt((y, v) => { y.days[di].meals[mi].recipes[ri].rations = v === "" ? "" : +v; })} style={{ maxWidth: 90 }} aria-label="Raciones" />
                <span className="muted" style={{ width: 26 }}>rac.</span>
                <b className="grow">{k.S.recipes[rr.rid]?.name || "Receta eliminada"}</b>
                <span className="muted">{Math.round(N.recMac(rr).kcal)} kcal</span>
                <button className="g ic s" onClick={() => cambiar((y) => { y.days[di].meals[mi].recipes.splice(ri, 1); })} aria-label="Quitar receta"><Icono k="trash" /></button>
              </div>
            ))}
            <div className="row">
              <button className="s" onClick={() => cambiar((y) => { y.days[di].meals[mi].foods.push({ fid: "f0", qty: 100 }); })}><Icono k="plus" />Alimento</button>
              {recs.length > 0 && <select value="" onChange={(e) => { const v = e.target.value; if (v) cambiar((y) => { y.days[di].meals[mi].recipes.push({ rid: v, rations: 1 }); }); }} style={{ width: "auto", minHeight: 34 }} aria-label="Añadir receta">
                <option value="">Añadir receta…</option>{recs.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>}
            </div>
            <label style={{ marginTop: 8 }}>Observaciones <small>(opcional)</small><input value={m.text || ""} onChange={txt((y, v) => { y.days[di].meals[mi].text = v; })} /></label>
          </div>
        );
      })}
      <div className="row">
        <button onClick={() => cambiar((x) => { const d = x.days[di]; d.meals.push({ name: "Comida " + (d.meals.length + 1), foods: [], recipes: [], text: "" }); })}><Icono k="plus" />Añadir comida</button>
        {p.ptype === "semanal" && di > 0 && <button onClick={() => cambiar((x) => { x.days[di] = { ...clon(x.days[di - 1]), name: x.days[di].name }; })}><Icono k="copy" />Copiar del día anterior</button>}
      </div>
    </Pagina>
  );
}

// ===== Recetas =====
function recetaForm(k: Kit, r0?: any) {
  const isNew = !r0;
  const r = r0 || { id: uid() };
  k.form({
    titulo: isNew ? "Nueva receta" : "Editar receta",
    cuerpo: <>
      <Fld n="name" l="Nombre" v={r.name} req />
      <div className="f2">
        <Fld n="mins" l="Tiempo (min)" v={r.mins} t="number" />
        <Fld n="kcal" l="Kcal por ración" v={r.kcal} t="number" />
        <Fld n="p" l="Proteína (g)" v={r.p} t="number" />
        <Fld n="c" l="Carbohidratos (g)" v={r.c} t="number" />
        <Fld n="f" l="Grasas (g)" v={r.f} t="number" />
        <Fld n="tags" l="Etiqueta" v={r.tags} x={{ placeholder: "Ej.: sin gluten" }} />
      </div>
      <Ta n="ingredients" l={<>Ingredientes <small>uno por línea</small></>} v={r.ingredients} />
      <Ta n="steps" l="Preparación" v={r.steps} />
    </>,
    guardar: (f) => { k.put("recipes", { ...r, ...f, mins: num(f.mins), kcal: num(f.kcal), p: num(f.p), c: num(f.c), f: num(f.f) }); k.toast("Receta guardada"); },
    borrar: isNew ? null : () => k.del("recipes", r.id, "Receta"),
  });
}

export function Recetas() {
  const k = useKit();
  const [q, setQ] = useState("");
  const rs = k.d.arr("recipes");
  const f = rs.filter((r) => !q || (r.name + " " + (r.tags || "")).toLowerCase().includes(q.toLowerCase()));
  return (
    <Pagina sec="libreria" sub="recetas">
      <div className="head"><h1>Recetas <sup>{rs.length}</sup></h1><button className="p" onClick={() => recetaForm(k)}><Icono k="plus" />Añadir receta</button></div>
      <div className="tbar"><div className="search"><Icono k="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o etiqueta…" aria-label="Buscar receta" /></div></div>
      {f.length ? <div className="lib">{f.map((r) => (
        <div key={r.id} className="card">
          <div className="fig" style={{ background: "var(--y)" }}><Icono k="food" style={{ width: 44, height: 44, color: "#121212" }} /></div>
          <h3>{r.name}</h3>
          <div className="row"><span className="pill">{r.mins || "?"} min</span><span className="pill">{r.kcal || "?"} kcal</span>{r.tags && <span className="pill">{r.tags}</span>}</div>
          <p className="muted" style={{ margin: 0 }}>P {r.p || 0} g · C {r.c || 0} g · G {r.f || 0} g</p>
          <div className="row"><button className="s" onClick={() => recetaForm(k, r)}>Ver y editar</button><button className="s g" onClick={() => k.del("recipes", r.id, "Receta")}>Eliminar</button></div>
        </div>
      ))}</div> : <p className="muted">{rs.length ? "Sin resultados." : "Añade recetas con sus ingredientes y macros para usarlas en tus planes."}</p>}
    </Pagina>
  );
}

// ===== Alimentos =====
function alimentoForm(k: Kit, f0?: any) {
  const isNew = !f0;
  const f = f0 || { id: uid(), kind: "especifico", unit: "g" };
  k.form({
    titulo: isNew ? "Crear alimento" : "Editar alimento",
    cuerpo: <>
      <Fld n="name" l="Nombre" v={f.name} req x={{ placeholder: "Ej.: Yogur proteico natural" }} />
      <div className="f2">
        <Sel n="kind" l="Tipo" v={f.kind} opts={FK.filter((x) => x[0] !== "mio")} />
        <Sel n="unit" l="Medida" v={f.unit} opts={[["g", "Gramos"], ["ml", "Mililitros"], ["ud", "Unidades"]]} />
        <Fld n="udg" l="Gramos por unidad" v={f.udg} t="number" x={{ min: 0 }} />
        <Fld n="kcal" l="Energía (kcal/100 g)" v={f.kcal} t="number" req x={{ step: "any" }} />
        <Fld n="p" l="Proteínas (g)" v={f.p} t="number" x={{ step: "any" }} />
        <Fld n="c" l="Carbohidratos (g)" v={f.c} t="number" x={{ step: "any" }} />
        <Fld n="f" l="Grasas (g)" v={f.f} t="number" x={{ step: "any" }} />
        <Fld n="fib" l="Fibra (g)" v={f.fib} t="number" x={{ step: "any" }} />
      </div>
    </>,
    guardar: (x) => { k.put("foods", { ...f, ...x, kcal: num(x.kcal) || 0, p: num(x.p) || 0, c: num(x.c) || 0, f: num(x.f) || 0, fib: num(x.fib) || 0, udg: num(x.udg) || 0 }); k.toast("Alimento guardado"); },
    borrar: isNew ? null : () => k.del("foods", f.id, "Alimento"),
  });
}

export function Alimentos() {
  const k = useKit();
  const N = nut(k.S);
  const [tipo, setTipo] = useState("generico");
  const fs = tipo === "mio" ? k.d.arr("foods") : N.allFoods().filter((f) => (f.kind || "especifico") === tipo);
  return (
    <Pagina sec="libreria" sub="alimentos">
      <div className="head"><h1>Alimentos <sup>{N.allFoods().length}</sup></h1><button className="p" onClick={() => alimentoForm(k)}><Icono k="plus" />Crear alimento</button></div>
      <div className="tabs" role="radiogroup" aria-label="Tipo de alimento">{FK.map(([v, l]) => <button key={v} className={tipo === v ? "on" : ""} role="radio" aria-checked={tipo === v} onClick={() => setTipo(v)}>{l}</button>)}</div>
      <Tabla key={tipo} rows={fs} find={(f) => f.name} ph="Busca alimentos por nombre" per={15}
        empty={tipo === "especifico" ? "Añade aquí alimentos de marca con sus valores de la etiqueta." : "Sin alimentos."}
        cols={[
          { l: "Nombre", v: (f) => <><b>{f.name}</b>{f.unit === "ud" && <span className="muted"> (1 ud = {f.udg} g)</span>}</>, s: (f) => f.name },
          { l: "Energía", v: (f) => f.kcal + " kcal", s: (f) => +f.kcal },
          { l: "Proteínas", v: (f) => f.p + " g", s: (f) => +f.p },
          { l: "Carbs", v: (f) => f.c + " g", s: (f) => +f.c },
          { l: "Grasas", v: (f) => f.f + " g", s: (f) => +f.f },
          { l: "Fibra", v: (f) => (f.fib || 0) + " g", s: (f) => +f.fib || 0 },
          { l: "Creador", v: (f) => (f.base ? "Fitmanpower" : "Yo") },
          { l: "", v: (f) => (f.base ? "" : <button className="s" onClick={() => alimentoForm(k, k.S.foods[f.id])}>Editar</button>) },
        ]} />
      <p className="note">Valores por 100 g o 100 ml.</p>
    </Pagina>
  );
}

// ===== Agrupaciones de planes =====
function agrupacionForm(k: Kit, g0?: any) {
  const isNew = !g0;
  const g = g0 || { id: uid(), planIds: [] };
  const ps = k.d.arr("plans");
  k.form({
    titulo: isNew ? "Nueva agrupación de planes" : "Editar agrupación",
    cuerpo: <>
      <Fld n="name" l="Nombre" v={g.name} req />
      <Ta n="desc" l="Descripción" v={g.desc} />
      <fieldset style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px" }}>
        <legend style={{ fontWeight: 600, fontSize: 14, padding: "0 6px" }}>Planes</legend>
        {ps.length ? ps.map((p) => <label key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 500, minHeight: 36 }}>
          <input type="checkbox" name="pl" value={p.id} defaultChecked={(g.planIds || []).includes(p.id)} style={{ width: 20, minHeight: 20 }} />{p.name}</label>)
          : <span className="muted">Aún no tienes planes.</span>}
      </fieldset>
    </>,
    guardar: (f) => { k.put("plangroups", { ...g, name: f.name, desc: f.desc, planIds: ([] as string[]).concat(f.pl || []) }); k.toast("Agrupación guardada"); },
    borrar: isNew ? null : () => k.del("plangroups", g.id, "Agrupación"),
  });
}

export function Agrupaciones() {
  const k = useKit();
  const gs = k.d.arr("plangroups");
  const clientes = k.d.arr("clients");
  return (
    <Pagina sec="libreria" sub="agrupaciones">
      <div className="head"><h1>Agrupaciones de planes <sup>{gs.length}</sup></h1></div>
      <Tabla rows={gs} find={(g) => g.name} ph="Buscar agrupación"
        actions={<button className="p" onClick={() => agrupacionForm(k)}><Icono k="plus" />Crear agrupación</button>}
        empty="Agrupa varios planes (por ejemplo, 1.500, 1.800 y 2.100 kcal) para asignarlos juntos."
        cols={[
          { l: "Nombre", v: (g) => <b>{g.name}</b>, s: (g) => g.name },
          { l: "Descripción", v: (g) => g.desc || "" },
          { l: "Planes", v: (g) => (g.planIds || []).map((i: string) => k.S.plans[i]?.name).filter(Boolean).join(", ") },
          { l: "Clientes", v: (g) => clientes.filter((c) => c.planGroupId === g.id).length },
          { l: "", v: (g) => <button className="s" onClick={() => agrupacionForm(k, g)}>Editar</button> },
        ]} />
    </Pagina>
  );
}
