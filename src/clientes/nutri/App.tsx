"use client";
// Nutrición en la app de la clienta (como la app del kit FITMANPOWER Nutrition): su evaluación inicial, sus menús
// del mes (Menú 1 a 6, se desbloquea uno cada mes cuando el entrenador lo publica), el plato de cada comida con
// cambio de ingrediente (el entrenador lo ve para aprobarlo o deshacerlo), comidas hechas, ideas de recetas con
// sus raciones y la lista de la compra de la semana.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { uid } from "../datos";
import type { Kit } from "../kit";
import type { Doc } from "../modelo";
import M from "./motor";
import { clon, desbloqueado, hoyISO, ingTxt, meses, menusDe, nutriDe, cambiarIngrediente, type Mes, type Nutri } from "./estado";
import { RellenarEvaluacion } from "./Evaluacion";
import { Equivalencias, Ingredientes } from "./piezas";

type Vista =
  | { t: "inicio" } | { t: "eval" } | { t: "menu"; mn: number } | { t: "plato"; mn: number; d: number; meal: string }
  | { t: "swap"; mn: number; d: number; meal: string; i: number } | { t: "compra" } | { t: "ideas" };

const hoyDia = () => (new Date().getDay() + 6) % 7;
const mins = (r: any) => parseInt(r?.time) || 15;
const racs = (r: any) => M.fmt(r.items.reduce((a: number, [, x]: [string, number]) => a + x, 0));
const GRUPOS: [string, string][] = [["P", "Proteínas"], ["C", "Hidratos"], ["G", "Grasas"], ["V", "Verduras y libres"]];

function lockTxt(mo: Doc | undefined, m: Mes, hoy: string) {
  if (hoy < m.mes) return "Se abre el 1 de " + m.nombre.toLowerCase();
  if (!mo || mo.status === "borrador") return "Tu entrenador lo está preparando";
  return "";
}

export function NutricionApp({ k, c }: { k: Kit; c: any }) {
  const n = nutriDe(c);
  const ms = meses(n);
  const menus = menusDe(k.S, c.id);
  const hoy = hoyISO();
  const [v, setV] = useState<Vista>({ t: "inicio" });
  const [dia, setDia] = useState(hoyDia);
  const nombre = String(c.name || "").split(" ")[0];
  const abiertos = ms.filter((m) => desbloqueado(menus[m.n], m, hoy));
  const act = abiertos[abiertos.length - 1];
  const atras = (to: Vista = { t: "inicio" }) => <button type="button" className="mm-back" onClick={() => setV(to)} aria-label="Volver">← Volver</button>;

  const guardarNutri = (x: Nutri) => k.put("clients", { ...c, nutri: x }, true);
  const hecho = (mn: number, d: number, meal: string) => !!n.done?.[`${mn}|${d}|${meal}`];
  const marcar = (mn: number, d: number, meal: string) => {
    const done = { ...(n.done || {}) };
    const key = `${mn}|${d}|${meal}`;
    if (done[key]) delete done[key]; else done[key] = 1;
    guardarNutri({ ...n, done });
  };

  const fila = (mn: number, d: number, meal: string, r: any) => (
    <div key={meal} className="mm-row">
      <button type="button" className="mm-rowb" onClick={() => setV({ t: "plato", mn, d, meal })}>
        <span className="plate sm">{M.dishEmoji(r)}</span>
        <span className="txt"><small>{M.MN[meal]}</small><b>{r.name}</b><span className="meta">⏱ {mins(r)} min · {racs(r)} raciones{r.mod ? " · cambiado" : ""}</span></span>
      </button>
      <button type="button" className={"mm-chk" + (hecho(mn, d, meal) ? " on" : "")} aria-pressed={hecho(mn, d, meal)} aria-label={"Marcar " + M.MN[meal] + " como hecha"} onClick={() => marcar(mn, d, meal)}>✓</button>
    </div>
  );

  // ===== Evaluación inicial (la primera vez) =====
  if (v.t === "eval") return <div className="nu napp">{atras()}<RellenarEvaluacion k={k} c={c} n={n} listo={() => setV({ t: "inicio" })} /></div>;
  if (!n.eval && !n.meals.length) return (
    <div className="nu napp">
      <p className="mm-hello">Hola, <b>{nombre}</b> 👋</p>
      <div className="mm-wait"><span className="plate">📝</span><b>Antes de empezar, cuéntanos cómo comes</b>
        <p>Son 6 pasos cortos. Con tus respuestas tu entrenador ajusta tus raciones y prepara tu Menú 1.</p>
        <button type="button" className="mm-btn" onClick={() => setV({ t: "eval" })}>Rellenar mi evaluación</button></div>
    </div>
  );

  // ===== Plato de una comida =====
  if (v.t === "plato" || v.t === "swap") {
    const mo = menus[v.mn];
    const r = mo?.week?.[v.d]?.[v.meal];
    if (!mo || !r) return <div className="nu napp">{atras()}<p className="muted">Este plato ya no está en tu menú.</p></div>;
    if (v.t === "swap") {
      const elegir = (items: [string, number][]) => {
        const x = clon(mo);
        const prev = clon(r.items);
        const nuevo = cambiarIngrediente(r, v.i, items);
        nuevo.mod = true;
        x.week[v.d][v.meal] = nuevo;
        x.changes = [...(x.changes || []), { id: uid(), d: v.d, meal: v.meal, status: "pendiente", from: ingTxt(r.items[v.i][0], r.items[v.i][1]), to: items.map(([id, q]) => ingTxt(id, q)).join(" + "), prev, at: hoy }];
        k.put("menus", x, true);
        k.toast("Cambiado. Tu entrenador lo verá en tu ficha.");
        setV({ t: "plato", mn: v.mn, d: v.d, meal: v.meal });
      };
      return <div className="nu napp">{atras({ t: "plato", mn: v.mn, d: v.d, meal: v.meal })}
        <Equivalencias r={r} i={v.i} elegir={elegir} cerrar={() => setV({ t: "plato", mn: v.mn, d: v.d, meal: v.meal })} aviso="Tu entrenador verá el cambio." sinCantidades={n.noQty} /></div>;
    }
    const ok = hecho(v.mn, v.d, v.meal);
    return (
      <div className="nu napp">
        {atras({ t: "menu", mn: v.mn })}
        <div className="mm-dish">
          <div className="img">{M.dishEmoji(r)}</div>
          <span className="tagp">{M.MN[v.meal]} · {M.DAYS[v.d].toLowerCase()}</span>
          <h3>{r.name}</h3>
          <div className="pills"><span className="pill">⏱ {mins(r)} min</span><span className="pill">{racs(r)} raciones</span>{r.mod && <span className="pill ch">Cambiado</span>}</div>
          <p className="lbl">Ingredientes</p>
          <Ingredientes r={r} sinCantidades={n.noQty} onSwap={(i) => setV({ t: "swap", mn: v.mn, d: v.d, meal: v.meal, i })} />
          <p className="muted small">Toca ⇄ para cambiar un ingrediente por otro que cuente igual.</p>
          {r.sabor && <p className="sabor">Sabor: <b>{r.sabor}</b></p>}
          <p className="lbl">Preparación</p>
          <ol className="steps">{(r.steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>
          <button type="button" className={"mm-btn" + (ok ? " on" : "")} onClick={() => marcar(v.mn, v.d, v.meal)}>{ok ? "✓ Hecha" : "Marcar como hecha"}</button>
        </div>
      </div>
    );
  }

  // ===== Menú de un mes, día a día =====
  if (v.t === "menu") {
    const mo = menus[v.mn];
    const m = ms[v.mn - 1];
    if (!mo || !desbloqueado(mo, m, hoy)) { return <div className="nu napp">{atras()}<p className="muted">Este menú aún no está abierto.</p></div>; }
    return (
      <div className="nu napp">
        <div className="mm-top">{atras()}<b>Menú {v.mn} · {m.nombre}</b></div>
        <div className="mm-days">{M.DAYS.map((d: string, i: number) => (
          <button key={d} type="button" aria-pressed={dia === i} onClick={() => setDia(i)}><small>{d.slice(0, 3)}</small><b>{i + 1}</b></button>))}</div>
        <p className="mm-h2">{M.DAYS[dia]}</p>
        <div className="mm-list">{(mo.meals || n.meals).map((meal: string) => { const r = mo.week?.[dia]?.[meal]; return r ? fila(v.mn, dia, meal, r) : <div key={meal} className="mm-row empty">{M.MN[meal]}: sin plato</div>; })}</div>
      </div>
    );
  }

  // ===== Lista de la compra (semana del menú activo) =====
  if (v.t === "compra") {
    const mo = act && menus[act.n];
    // Se suma por nombre (la base tiene el mismo alimento en varias marcas): gramos o unidades de cada uno.
    const agg: Record<string, { name: string; g: string; q: string; n: number; cant: number; u: any }> = {};
    const veg = new Set<string>();
    (mo?.week || []).forEach((day: any) => (mo.meals || n.meals).forEach((meal: string) => {
      const r = day?.[meal]; if (!r) return;
      r.items.forEach(([id, q]: [string, number]) => {
        const f = M.byId(id); if (!f) return;
        const key = f.n.toLowerCase() + (f.u ? "|u" : "");
        const a = (agg[key] ||= { name: f.n, g: f.m.includes("P") ? "P" : f.m.includes("C") ? "C" : "G", q: "", n: 0, cant: 0, u: f.u ? f : null });
        a.n += q; a.cant += f.u ? f.u * q : f.g * q;
      });
      (r.veg || []).forEach((x: string) => veg.add(x));
    }));
    Object.values(agg).forEach((a) => {
      // La lista de la compra va siempre en cantidades, aunque su menú sea «sin cantidades».
      if (a.u) { const u = Math.round(a.cant * 2) / 2; a.q = M.fmt(u) + " " + (u === 1 ? a.u.one : a.u.many); }
      else a.q = Math.round(a.cant) + " g";
    });
    veg.forEach((x) => { agg["veg_" + x] = { name: x.charAt(0).toUpperCase() + x.slice(1), g: "V", q: "", n: 0, cant: 0, u: null }; });
    const checks: Record<string, boolean> = n.compra?.[act?.n || 0] || {};
    const tachar = (key: string) => {
      const cur = { ...(n.compra || {}) };
      const mine = { ...(cur[act!.n] || {}) };
      if (mine[key]) delete mine[key]; else mine[key] = true;
      cur[act!.n] = mine;
      guardarNutri({ ...n, compra: cur });
    };
    return (
      <div className="nu napp">
        {atras()}
        <p className="mm-h2">Lista de la compra</p>
        {!mo ? <p className="muted">Tu lista aparecerá cuando tengas tu menú del mes.</p> : <>
          <p className="muted small">Todo lo de tu Menú {act!.n} para la semana. Ve tachando lo que ya tengas.</p>
          {GRUPOS.map(([g, l]) => {
            const its = Object.entries(agg).filter(([, a]) => a.g === g).sort((x, y) => x[1].name.localeCompare(y[1].name, "es"));
            if (!its.length) return null;
            return <div key={g} className="shop-group"><h4>{l}</h4>{its.map(([key, a]) => (
              <label key={key} className={checks[key] ? "done" : ""}><input type="checkbox" checked={!!checks[key]} onChange={() => tachar(key)} /><span>{a.name}</span><span className="q">{a.q}</span></label>))}</div>;
          })}
        </>}
      </div>
    );
  }

  // ===== Ideas: generador con sus raciones =====
  if (v.t === "ideas") return <Ideas k={k} n={n} act={act ? { mo: menus[act.n], n: act.n } : null} volver={() => setV({ t: "inicio" })} />;

  // ===== Inicio =====
  if (!act) return (
    <div className="nu napp">
      <p className="mm-hello">{n.eval ? <>¡Gracias, <b>{nombre}</b>! 💛</> : <>Hola, <b>{nombre}</b> 👋</>}</p>
      <div className="mm-wait"><span className="plate">🧑‍🍳</span><b>Tu entrenador está preparando tu Menú 1</b>
        <p>{n.eval ? "Ha recibido tu evaluación inicial y está ajustando tus raciones y tus comidas a lo que nos has contado." : "Está ajustando tus raciones y tus comidas."} En cuanto lo publique, te aparecerá aquí.</p></div>
      <p className="mm-h2">Mientras tanto</p>
      <div className="mm-list">
        {n.meals.length > 0 && <button type="button" className="mm-row mm-rowb" onClick={() => setV({ t: "ideas" })}><span className="plate sm">🍳</span><span className="txt"><b>Prueba el generador de recetas</b><span className="meta">Ideas sencillas con tus raciones</span></span><span className="chev">›</span></button>}
        {!n.eval && <button type="button" className="mm-row mm-rowb" onClick={() => setV({ t: "eval" })}><span className="plate sm">📝</span><span className="txt"><b>Rellena tu evaluación inicial</b><span className="meta">6 pasos cortos</span></span><span className="chev">›</span></button>}
      </div>
    </div>
  );
  const mo = menus[act.n];
  const d0 = hoyDia();
  const meals: string[] = mo.meals || n.meals;
  const hero = meals.find((m) => ["comida", "merienda", "cena"].includes(m)) || meals[0];
  const rh = mo.week?.[d0]?.[hero];
  return (
    <div className="nu napp">
      <p className="mm-hello">Hola, <b>{nombre}</b> 👋</p>
      <p className="mm-sub">¿Qué toca hoy?</p>
      {rh && <button type="button" className="mm-hero" onClick={() => setV({ t: "plato", mn: act.n, d: d0, meal: hero })}>
        <span className="plate">{M.dishEmoji(rh)}</span>
        <span className="mm-hero-body"><span className="tagp">{M.MN[hero]} · hoy</span><b>{rh.name}</b><span className="meta">⏱ {mins(rh)} min · {racs(rh)} raciones</span></span>
      </button>}
      <p className="mm-h2">Hoy en tu menú</p>
      <div className="mm-list">{meals.map((m) => { const r = mo.week?.[d0]?.[m]; return r ? fila(act.n, d0, m, r) : null; })}</div>
      <div className="mm-acc">
        <button type="button" onClick={() => setV({ t: "compra" })}>🛒 Lista de la compra</button>
        <button type="button" onClick={() => setV({ t: "ideas" })}>🍳 Ideas de recetas</button>
      </div>
      <div className="mm-h2 row2"><span>Tus menús</span><span className="mm-count">{abiertos.length} de {ms.length}</span></div>
      <div className="mm-track"><div style={{ width: Math.round((abiertos.length / ms.length) * 100) + "%" }} /></div>
      <div className="mm-menus">{ms.map((m) => desbloqueado(menus[m.n], m, hoy)
        ? <button key={m.n} type="button" className="mm-menu" onClick={() => { setDia(m.n === act.n ? d0 : 0); setV({ t: "menu", mn: m.n }); }}><span className="num">{m.n}</span><b>{m.nombre}</b><span>{m.n === act.n ? "Activo" : "Anterior"}</span></button>
        : <div key={m.n} className="mm-menu locked"><span className="num">🔒</span><b>{m.nombre}</b><span>{lockTxt(menus[m.n], m, hoy)}</span></div>)}</div>
    </div>
  );
}

/** Ideas de recetas con sus raciones; puede guardarla para hoy en lugar del plato de su menú. */
function Ideas({ k, n, act, volver }: { k: Kit; n: Nutri; act: { mo: Doc; n: number } | null; volver: () => void }) {
  const meals = n.meals.length ? n.meals : ["comida"];
  const [meal, setMeal] = useState(meals.includes("comida") ? "comida" : meals[0]);
  const [r, setR] = useState<any>(null);
  const [eq, setEq] = useState<number | null>(null);
  const generar = (m = meal) => {
    const rac = n.rac[m] && n.rac[m].P + n.rac[m].C + n.rac[m].G > 0 ? n.rac[m] : { P: 1, C: 1, G: 1 };
    const x = M.generar(m, { ...rac }, { cuchara: false, excl: n.excl || [] });
    if (!x) { k.toast("No encuentro ideas con tus raciones"); return; }
    setR(x); setEq(null);
  };
  const usarHoy = () => {
    if (!act) return;
    const d = hoyDia();
    const x = clon(act.mo);
    const prevDish = x.week?.[d]?.[meal] || null;
    if (!x.week?.[d]) { k.toast("Tu menú no tiene este día"); return; }
    x.week[d][meal] = { ...clon(r), mod: true };
    x.changes = [...(x.changes || []), { id: uid(), d, meal, status: "pendiente", from: prevDish?.name || "Sin plato", to: r.name, prevDish, at: hoyISO() }];
    k.put("menus", x, true);
    k.toast("Puesto para hoy. Tu entrenador lo verá.");
    volver();
  };
  return (
    <div className="nu napp">
      <button type="button" className="mm-back" onClick={volver}>← Volver</button>
      <p className="mm-h2">Ideas de recetas</p>
      <p className="muted small">Recetas sencillas que cuadran con tus raciones.</p>
      <div className="row">{meals.map((m) => <button key={m} type="button" className="chip" aria-pressed={meal === m} onClick={() => { setMeal(m); setR(null); }}>{M.MN[m]}</button>)}</div>
      <button type="button" className="mm-btn" onClick={() => generar()}>{r ? "Otra idea" : "Dame una idea"}</button>
      {r && eq !== null && <Equivalencias r={r} i={eq} sinCantidades={n.noQty} cerrar={() => setEq(null)} elegir={(items) => { setR(cambiarIngrediente(r, eq, items)); setEq(null); }} />}
      {r && eq === null && <div className="mm-dish">
        <div className="img">{M.dishEmoji(r)}</div>
        <h3>{r.name}</h3>
        <div className="pills"><span className="pill">⏱ {mins(r)} min</span><span className="pill">{racs(r)} raciones</span></div>
        <p className="lbl">Ingredientes</p>
        <Ingredientes r={r} sinCantidades={n.noQty} onSwap={setEq} />
        {r.sabor && <p className="sabor">Sabor: <b>{r.sabor}</b></p>}
        <p className="lbl">Preparación</p>
        <ol className="steps">{(r.steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>
        {act && n.meals.includes(meal) && <button type="button" className="mm-btn" onClick={usarHoy}>Usar hoy en mi {M.MN[meal].toLowerCase()}</button>}
      </div>}
    </div>
  );
}
