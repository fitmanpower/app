"use client";
// Nutrición en la app de la clienta (como la app del kit FITMANPOWER Nutrition): su evaluación inicial, sus menús
// del mes (Menú 1 a 6, se desbloquea uno cada mes cuando el entrenador lo publica), cada comida con sus
// 7 opciones para elegir, cambio de ingrediente (el entrenador lo ve para aprobarlo o deshacerlo), comidas hechas, ideas de recetas con
// sus raciones y la lista de la compra de la semana.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { uid } from "../datos";
import type { Kit } from "../kit";
import type { Doc } from "../modelo";
import M from "./motor";
import { GRUPOS, listaCompra } from "./compra";
import { clon, desbloqueado, hoyISO, ingTxt, meses, menusDe, nutriDe, vetaDe, cambiarIngrediente, type Mes, type Nutri } from "./estado";
import { useRecetas } from "./recetario/base";
import { otraReceta } from "./recetario/platos";
import { Equivalencias, Hoja, Ingredientes } from "./piezas";
import { elegida, GRUPO, marcarOpcion, opcionesDe } from "./opciones";

type Vista =
  | { t: "inicio" } | { t: "menu"; mn: number } | { t: "plato"; mn: number; d: number; meal: string }
  | { t: "swap"; mn: number; d: number; meal: string; i: number } | { t: "compra" } | { t: "ideas" };

const mins = (r: any) => parseInt(r?.time) || 15;
const racs = (r: any) => M.fmt(Math.round(r.items.reduce((a: number, [id, x]: [string, number]) => a + (M.byId(id)?.libre ? 0 : x), 0) * 4) / 4);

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
  const [grupo, setGrupo] = useState("");
  const nombre = String(c.name || "").split(" ")[0];
  const abiertos = ms.filter((m) => desbloqueado(menus[m.n], m, hoy));
  const act = abiertos[abiertos.length - 1];
  // Los meses que ya pasaron sin menú en la app (empezó antes de usarla) no se enseñan.
  const visibles = ms.filter((m) => menus[m.n] || m.mes >= hoy.slice(0, 7) + "-01");
  const atras = (to: Vista = { t: "inicio" }) => <button type="button" className="mm-back" onClick={() => setV(to)} aria-label="Volver">← Volver</button>;

  const guardarNutri = (x: Nutri) => k.put("clients", { ...c, nutri: x }, true);
  const hecho = (mn: number, d: number, meal: string) => elegida(n.done, mn, hoy, meal) === d;
  const marcar = (mn: number, d: number, meal: string) => guardarNutri({ ...n, done: marcarOpcion(n.done, mn, hoy, meal, d) });
  const alMenu = (mn: number): Vista => (mn === act?.n ? { t: "inicio" } : { t: "menu", mn });

  /** Una pestaña por comida y, dentro, sus 7 opciones. Solo en el menú activo se marca lo que come hoy. */
  const porComidas = (mn: number) => {
    const mo = menus[mn], meals = ((mo.meals || n.meals) as string[]).filter((m) => opcionesDe(mo.week, m).length);
    if (!meals.length) return <p className="muted">Este menú aún no tiene platos.</p>;
    const meal = meals.includes(grupo) ? grupo : meals[0], activo = mn === act?.n;
    return <>
      <div className="mm-tabs">{meals.map((m) => (
        <button key={m} type="button" aria-pressed={meal === m} onClick={() => setGrupo(m)}>{GRUPO[m]}{activo && elegida(n.done, mn, hoy, m) !== null ? " ✓" : ""}</button>))}</div>
      <p className="muted small">Elige una opción cada día. Puedes repetir la que más te guste.{activo ? " Marca ✓ la que comas hoy." : ""}</p>
      <div className="mm-list">{opcionesDe(mo.week, meal).map((d) => { const r = mo.week[d][meal]; return (
        <div key={d} className="mm-row">
          <button type="button" className="mm-rowb" onClick={() => setV({ t: "plato", mn, d, meal })}>
            <span className="plate sm">{M.dishEmoji(r)}</span>
            <span className="txt"><small>Opción {d + 1}</small><b>{r.name}</b><span className="meta">⏱ {mins(r)} min · {racs(r)} raciones{r.mod ? " · cambiado" : ""}</span></span>
          </button>
          {activo && <button type="button" className={"mm-chk" + (hecho(mn, d, meal) ? " on" : "")} aria-pressed={hecho(mn, d, meal)} aria-label={`Hoy como la opción ${d + 1}`} onClick={() => marcar(mn, d, meal)}>✓</button>}
        </div>); })}</div>
    </>;
  };

  // ===== Plato de una comida =====
  if (v.t === "plato" || v.t === "swap") {
    const mo = menus[v.mn];
    const r = mo?.week?.[v.d]?.[v.meal];
    if (!mo || !r) return <div className="nu napp">{atras()}<p className="muted">Este plato ya no está en tu menú.</p></div>;
    if (v.t === "swap") {
      const elegir = (items: [string, number][]) => {
        const x = clon(mo);
        const prev = clon(r.items);
        const nuevo = cambiarIngrediente(r, v.i, items, vetaDe(n));
        nuevo.mod = true;
        x.week[v.d][v.meal] = M.conAl(nuevo);
        x.changes = [...(x.changes || []), { id: uid(), d: v.d, meal: v.meal, status: "pendiente", from: ingTxt(r.items[v.i][0], r.items[v.i][1]), to: items.map(([id, q]) => ingTxt(id, q)).join(" + "), prev, at: hoy }];
        k.put("menus", x, true);
        k.toast("Cambiado. Tu entrenador lo verá en tu ficha.");
        setV({ t: "plato", mn: v.mn, d: v.d, meal: v.meal });
      };
      return <div className="nu napp">{atras({ t: "plato", mn: v.mn, d: v.d, meal: v.meal })}
        <Equivalencias excl={vetaDe(n)} r={r} i={v.i} elegir={elegir} cerrar={() => setV({ t: "plato", mn: v.mn, d: v.d, meal: v.meal })} aviso="Tu entrenador verá el cambio." sinCantidades={n.noQty} /></div>;
    }
    const ok = hecho(v.mn, v.d, v.meal);
    return (
      <div className="nu napp">
        {atras(alMenu(v.mn))}
        <div className="mm-dish">
          <div className="img">{M.dishEmoji(r)}</div>
          <span className="tagp">{M.MN[v.meal]} · opción {v.d + 1}</span>
          <h3>{r.name}</h3>
          <div className="pills"><span className="pill">⏱ {mins(r)} min</span><span className="pill">{racs(r)} raciones</span>{r.mod && <span className="pill ch">Cambiado</span>}</div>
          <p className="lbl">Ingredientes</p>
          <Ingredientes r={r} sinCantidades={n.noQty} onSwap={(i) => setV({ t: "swap", mn: v.mn, d: v.d, meal: v.meal, i })} />
          <p className="muted small">Toca ⇄ para cambiar un ingrediente por otro que cuente igual.</p>
          {r.sabor && <p className="sabor">Sabor: <b>{r.sabor}</b></p>}
          <p className="lbl">Preparación</p>
          <ol className="steps">{(r.steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>
          {v.mn === act?.n && <button type="button" className={"mm-btn" + (ok ? " on" : "")} onClick={() => marcar(v.mn, v.d, v.meal)}>{ok ? "✓ Es la de hoy" : "Hoy como esta"}</button>}
        </div>
      </div>
    );
  }

  // ===== Menú de un mes =====
  if (v.t === "menu") {
    const mo = menus[v.mn];
    const m = ms[v.mn - 1];
    if (!mo || !desbloqueado(mo, m, hoy)) { return <div className="nu napp">{atras()}<p className="muted">Este menú aún no está abierto.</p></div>; }
    return (
      <div className="nu napp">
        <div className="mm-top">{atras()}<b>Menú {v.mn} · {m.nombre}</b></div>
        {porComidas(v.mn)}
      </div>
    );
  }

  // ===== Lista de la compra (semana del menú activo) =====
  if (v.t === "compra") {
    const mo = act && menus[act.n];
    const lista = listaCompra(mo?.week || [], mo?.meals || n.meals);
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
          <p className="muted small">Lo necesario para preparar todas las opciones de tu Menú {act!.n} una vez. Ve tachando lo que ya tengas.</p>
          {GRUPOS.map(([g, l]) => {
            const its = lista.filter((a) => a.g === g);
            if (!its.length) return null;
            return <div key={g} className="shop-group"><h4>{l}</h4>{its.map(({ key, ...a }) => (
              <label key={key} className={checks[key] ? "done" : ""}><input type="checkbox" checked={!!checks[key]} onChange={() => tachar(key)} /><span>{a.name}</span><span className="q">{a.q}</span></label>))}</div>;
          })}
        </>}
      </div>
    );
  }

  // ===== Ideas: recetas del equipo con sus raciones =====
  if (v.t === "ideas") return <Ideas k={k} n={n} act={act ? { mo: menus[act.n], n: act.n } : null} volver={() => setV({ t: "inicio" })} />;

  // ===== Inicio =====
  if (!act) return (
    <div className="nu napp">
      <p className="mm-hello">{n.eval ? <>¡Gracias, <b>{nombre}</b>! 💛</> : <>Hola, <b>{nombre}</b> 👋</>}</p>
      <div className="mm-wait"><span className="plate">🧑‍🍳</span><b>Tu entrenador está preparando tu menú</b>
        <p>{n.eval ? "Ha recibido tu evaluación inicial y está ajustando tus raciones y tus comidas a lo que nos has contado." : "Está ajustando tus raciones y tus comidas."} En cuanto lo publique, te aparecerá aquí.</p></div>
      <p className="mm-h2">Mientras tanto</p>
      <div className="mm-list">
        {n.meals.length > 0 && <button type="button" className="mm-row mm-rowb" onClick={() => setV({ t: "ideas" })}><span className="plate sm">🍳</span><span className="txt"><b>Mira ideas de recetas</b><span className="meta">Ideas sencillas con tus raciones</span></span><span className="chev">›</span></button>}
      </div>
    </div>
  );
  return (
    <div className="nu napp">
      <p className="mm-hello">Hola, <b>{nombre}</b> 👋</p>
      <p className="mm-sub">¿Qué te apetece hoy?</p>
      {porComidas(act.n)}
      <div className="mm-acc">
        <button type="button" onClick={() => setV({ t: "compra" })}>🛒 Lista de la compra</button>
        <button type="button" onClick={() => setV({ t: "ideas" })}>🍳 Ideas de recetas</button>
      </div>
      <div className="mm-h2 row2"><span>Tus menús</span><span className="mm-count">{abiertos.length} de {visibles.length}</span></div>
      <div className="mm-track"><div style={{ width: Math.round((abiertos.length / visibles.length) * 100) + "%" }} /></div>
      <div className="mm-menus">{visibles.map((m) => desbloqueado(menus[m.n], m, hoy)
        ? <button key={m.n} type="button" className="mm-menu" onClick={() => setV({ t: "menu", mn: m.n })}><span className="num">{m.n}</span><b>{m.nombre}</b><span>{m.n === act.n ? "Activo" : "Anterior"}</span></button>
        : <div key={m.n} className="mm-menu locked"><span className="num">🔒</span><b>{m.nombre}</b><span>{lockTxt(menus[m.n], m, hoy)}</span></div>)}</div>
    </div>
  );
}

/** Ideas de recetas con sus raciones; puede ponerla en su menú en lugar de una de sus opciones. */
function Ideas({ k, n, act, volver }: { k: Kit; n: Nutri; act: { mo: Doc; n: number } | null; volver: () => void }) {
  const meals = n.meals.length ? n.meals : ["comida"];
  const [meal, setMeal] = useState(meals.includes("comida") ? "comida" : meals[0]);
  const [r, setR] = useState<any>(null);
  const [eq, setEq] = useState<number | null>(null);
  const [poner, setPoner] = useState(false);
  const [vistas, setVistas] = useState<string[]>([]);
  const recetas = useRecetas();
  const generar = (m = meal) => {
    const rac = n.rac[m] && n.rac[m].P + n.rac[m].C + n.rac[m].G > 0 ? n.rac[m] : { P: 1, C: 1, G: 1 };
    // Que no salga lo que ya tiene esta semana ni la idea que acaba de ver
    const semana = (act?.mo.week || []).map((day: any) => day?.[m]?.rx?.id).filter(Boolean);
    const x = (recetas?.length && otraReceta(recetas, m, rac, { excl: n.excl, dieta: n.dieta }, [...semana, ...vistas])) || M.generar(m, { ...rac }, { cuchara: false, excl: vetaDe(n) });
    if (!x) { k.toast("No encuentro ideas con tus raciones"); return; }
    setR(x); setEq(null); setPoner(false);
    if (x.rx) setVistas([...vistas, x.rx.id].slice(-30));
  };
  const ponerEn = (d: number) => {
    if (!act) return;
    const x = clon(act.mo);
    const prevDish = x.week?.[d]?.[meal] || null;
    x.week[d][meal] = M.conAl({ ...clon(r), mod: true });
    x.changes = [...(x.changes || []), { id: uid(), d, meal, status: "pendiente", from: prevDish?.name || "Sin plato", to: r.name, prevDish, at: hoyISO() }];
    k.put("menus", x, true);
    k.toast(`Ya es tu opción ${d + 1}. Tu entrenador lo verá.`);
    volver();
  };
  return (
    <div className="nu napp">
      <button type="button" className="mm-back" onClick={volver}>← Volver</button>
      <p className="mm-h2">Ideas de recetas</p>
      <p className="muted small">Recetas sencillas que cuadran con tus raciones.</p>
      <div className="row">{meals.map((m) => <button key={m} type="button" className="chip" aria-pressed={meal === m} onClick={() => { setMeal(m); setR(null); setPoner(false); }}>{M.MN[m]}</button>)}</div>
      <button type="button" className="mm-btn" disabled={!recetas} onClick={() => generar()}>{!recetas ? "Cargando recetas…" : r ? "Otra idea" : "Dame una idea"}</button>
      {r && eq !== null && <Equivalencias excl={vetaDe(n)} r={r} i={eq} sinCantidades={n.noQty} cerrar={() => setEq(null)} elegir={(items) => { setR(cambiarIngrediente(r, eq, items, vetaDe(n))); setEq(null); }} />}
      {r && poner && act && <Hoja cerrar={() => setPoner(false)}>
        <p className="eyebrow">{GRUPO[meal]}</p><h4>¿Qué opción cambias por esta receta?</h4>
        {(act.mo.week || []).map((day: any, d: number) => <button key={d} type="button" className="opt" onClick={() => ponerEn(d)}><span><small className="mac">Opción {d + 1}</small>{day?.[meal]?.name || "Sin plato"}</span><b>›</b></button>)}
      </Hoja>}
      {r && eq === null && !poner && <div className="mm-dish">
        <div className="img">{M.dishEmoji(r)}</div>
        <h3>{r.name}</h3>
        <div className="pills"><span className="pill">⏱ {mins(r)} min</span><span className="pill">{racs(r)} raciones</span></div>
        <p className="lbl">Ingredientes</p>
        <Ingredientes r={r} sinCantidades={n.noQty} onSwap={setEq} />
        {r.sabor && <p className="sabor">Sabor: <b>{r.sabor}</b></p>}
        <p className="lbl">Preparación</p>
        <ol className="steps">{(r.steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>
        {act && n.meals.includes(meal) && <button type="button" className="mm-btn" onClick={() => setPoner(true)}>Ponerla en mi menú</button>}
      </div>}
    </div>
  );
}
