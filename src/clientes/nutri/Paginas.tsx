"use client";
// Apartado Nutrición (FITMANPOWER Nutrition), como el prototipo: Clientas, Recetario, Generador, Alimentos y
// Plantillas de menú. Cada una es una página propia en /clientes/nutricion/…
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useState } from "react";
import { coaches } from "../coaches";
import { uid } from "../datos";
import { R, useKit } from "../kit";
import { Pagina } from "../Marco";
import { cambiarIngrediente, clon, estadoTxt, guardadas, meses, menusDe, nutriDe, vetaDe, platoPara, racDia, siguiente } from "./estado";
import { GRUPO, opcionesDe } from "./opciones";
import M from "./motor";
import { EditorPlato, type PlatoEditado } from "./EditorPlato";
import { AlimentoPropio, Contador, Equivalencias, Hoja, Plato } from "./piezas";
import { useBusqueda, usarAlimento, useRecetas } from "./recetario/base";
import { platoBase } from "./recetario/platos";

const fichaNutri = (id: string) => R.ficha(id, "nutricion");

// ===== Clientas =====
export function Clientas() {
  const k = useKit();
  const { d } = k;
  const equipo = d.arr("team");
  const lista = d.arr("clients").filter((c: any) => !c.status || c.status === "activo").sort((a: any, b: any) => String(a.name).localeCompare(String(b.name), "es"));
  const pend = (c: any) => Object.values(menusDe(k.S, c.id)).reduce((a, mo: any) => a + (mo.changes || []).filter((x: any) => x.status === "pendiente").length, 0);
  return (
    <Pagina sec="nutricion" sub="clientas">
      <div className="nu">
        <div className="pagehead"><div><h2>Clientas</h2>
          <p className="muted">Sus comidas y raciones, su evaluación inicial y sus menús. Cada mes se desbloquea un menú nuevo (Menú 1 a 6) si está publicado o programado.</p></div></div>
        <div className="cards">
          {!lista.length && <p className="muted">Todavía no hay clientas. Comparte tu enlace de evaluación para empezar.</p>}
          {lista.map((c: any) => {
            const n = nutriDe(c), ms = meses(n), menus = menusDe(k.S, c.id), nm = siguiente(ms), p = pend(c);
            const opciones = coaches(equipo, c.coachId);
            const coach = opciones.length > 0 && (
              <label className="coachsel">Entrenador
                <select value={c.coachId || ""} onChange={(e) => { k.put("clients", { ...c, coachId: e.target.value || null }); k.toast(e.target.value ? `${c.name} asignada` : `${c.name} queda sin asignar`); }}>
                  <option value="">Sin asignar</option>{opciones.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                </select></label>);
            if (!n.meals.length && !Object.keys(menus).length) {
              return (
                <article key={c.id} className="ccard new"><div className="row between"><h3>{c.name}</h3><span className={"pill " + (n.eval ? "pub" : "")}>Nueva</span></div>
                  <p className="muted">{n.eval ? "Evaluación inicial recibida" : "Esperando su evaluación inicial"}</p>{coach}
                  <p className={"state " + (n.eval ? "todo" : "")}>● {n.eval ? "Revisa su evaluación y crea su Menú 1" : "Rellena su evaluación o pon sus raciones"}</p>
                  <Link className={"btn full " + (n.eval ? "y" : "")} style={{ display: "block", textAlign: "center" }} href={fichaNutri(c.id)}>{n.eval ? "Revisar evaluación" : "Empezar"}</Link>
                </article>);
            }
            const dr = racDia(n), tot = dr.P + dr.C + dr.G;
            const ready = menus[nm.n] && menus[nm.n].status !== "borrador";
            return (
              <article key={c.id} className="ccard"><div className="row between"><h3>{c.name}</h3>{p > 0 && <span className="badge" title="Cambios por revisar">{p}</span>}</div>
                <p className="muted">{n.meals.length} comidas al día · {M.fmt(tot)} raciones</p>{coach}
                <p className={"state " + (ready ? "ok" : "todo")}>{ready ? "✓" : "●"} Menú {nm.n}: {estadoTxt(menus, ms, nm.n)}</p>
                <Link className={"btn full " + (ready ? "" : "y")} style={{ display: "block", textAlign: "center" }} href={fichaNutri(c.id)}>
                  {ready ? "Ver menús" : menus[nm.n] ? "Terminar Menú " + nm.n : "Crear Menú " + nm.n}</Link>
              </article>);
          })}
        </div>
      </div>
    </Pagina>
  );
}

// ===== Recetario =====
export function Recetario() {
  const k = useKit();
  const [q, setQ] = useState("");
  const [f, setF] = useState("todas");
  const [ver, setVer] = useState<any>(null);
  const [editar, setEditar] = useState<any>(null);
  const lib = guardadas(k.S);
  const recetas = useRecetas();
  const [max, setMax] = useState(60);
  const guardarReceta = (p: PlatoEditado) => {
    const id = editar?.id || uid();
    k.put("recipes", { ...(editar?.id ? k.S.recipes[editar.id] : {}), id, name: p.name, mins: parseInt(p.time) || null, steps: p.steps.join("\n"), nutri: { meal: p.meal, time: p.time, items: p.items, veg: p.veg, steps: p.steps, manual: true, al: p.al } });
    setEditar(null); setVer(null);
    k.toast("Receta guardada en el recetario");
  };
  const qq = M.norm(q);
  const TIPO: Record<string, string> = { desayuno: "des", comida: "com", cena: "cen", snack: "snk" };
  const nuevas = (recetas || []).map((r) => ({ key: "rec|" + r.id, receta: r, name: r.nombre, meal: TIPO[r.comida], time: (r.minutos || 15) + " min", src: r.cuchara ? "🥣 De cuchara" : r.categoria || "Recetario", items: r.ingredientes.map((i) => [i.alimento.id, 1]) }));
  const list = [...M.libAll(lib), ...nuevas].filter((r: any) => (f === "todas" || (f === "cuch" ? r.receta?.cuchara : r.meal === f)) && (!qq || M.norm(r.name).includes(qq) || r.items.some(([id]: any) => M.norm(M.byId(id)?.n || "").includes(qq))));
  return (
    <Pagina sec="nutricion" sub="recetario">
      <div className="nu">
        <div className="pagehead"><div><h2>Recetario</h2><p className="muted">Vuestras recetas (de la hoja del equipo), las plantillas, las guardadas desde el generador y las que creáis a mano. En cada menú, las cantidades se calculan con las raciones de la clienta.</p></div>
          <button className="btn k" type="button" onClick={() => setEditar({})}>＋ Nueva receta</button></div>
        <div className="toolbar">
          <input className="search" type="search" placeholder="Buscar receta o ingrediente…" value={q} onChange={(e) => { setQ(e.target.value); setMax(60); }} />
          <div className="row">{[["todas", "Todas"], ["des", "Desayunos"], ["com", "Comidas"], ["cen", "Cenas"], ["snk", "Snacks"], ["cuch", "De cuchara"]].map(([key, l]) => <button key={key} className="chip" type="button" aria-pressed={f === key} onClick={() => { setF(key); setMax(60); }}>{l}</button>)}</div>
        </div>
        <p className="muted small">{M.miles(list.length)} recetas{recetas ? "" : " · cargando el resto…"}</p>
        <div className="cards rec" style={{ marginTop: 8 }}>{list.slice(0, max).map((r: any) => (
          <button key={r.key} className="rcard" type="button" onClick={() => setVer(r)}><span className="img sm">{M.dishEmoji(r)}</span><b>{r.name}</b>
            <span className="muted small">{M.MKN[r.meal]} · {r.time}</span><span className="pill">{r.src}</span></button>))}
        </div>
        {list.length > max && <button className="btn full" type="button" onClick={() => setMax(max + 120)}>Ver más ({M.miles(list.length - max)})</button>}
        {ver && (
          <Hoja cerrar={() => setVer(null)}>
            <p className="eyebrow">{ver.src} · {M.MKN[ver.meal]}</p>
            <Plato r={ver.receta ? platoBase(ver.receta) : { name: ver.name, time: ver.time, items: ver.items, veg: ver.veg, steps: ver.steps, sabor: ver.sabor || "", src: "plantilla" }} />
            <p className="sub" style={{ marginTop: 10 }}>Cantidades de referencia: en cada menú se ajustan a las raciones de la clienta.</p>
            {ver.key.startsWith("lib|") && <div className="row"><button className="btn sm" type="button" onClick={() => setEditar(ver)}>✎ Editar</button><button className="btn sm" type="button" onClick={() => { k.del("recipes", ver.id, "Receta"); setVer(null); }}>Quitar del recetario</button></div>}
          </Hoja>)}
        {editar && <EditorPlato r={editar.id ? editar : undefined} nueva titulo={editar.id ? "Editar receta" : "Receta nueva"} cerrar={() => setEditar(null)} guardar={guardarReceta} />}
      </div>
    </Pagina>
  );
}

// ===== Generador =====
export function Generador() {
  const k = useKit();
  const { d } = k;
  const conRac = d.arr("clients").filter((c: any) => nutriDe(c).meals.length);
  const [meal, setMeal] = useState("comida");
  const [who, setWho] = useState<string>(conRac[0]?.id || "__man");
  const racDe = (w: string, m: string) => { const c = k.S.clients[w]; return c ? { ...(nutriDe(c).rac[m] || { P: 1, C: 1, G: 1 }) } : null; };
  const [rac, setRac] = useState<any>(() => racDe(who, meal) || { P: 1.5, C: 1, G: 1 });
  const [cuch, setCuch] = useState(false);
  const [r, setR] = useState<any>(null);
  const [eq, setEq] = useState<number | null>(null);
  const [elegir, setElegir] = useState(false);
  const cli = k.S.clients[who];
  const generar = () => {
    if (rac.P + rac.C + rac.G === 0) { k.toast("Pon al menos una ración"); return; }
    const x = M.generar(meal, { ...rac }, { cuchara: cuch && ["comida", "cena"].includes(meal), excl: cli ? vetaDe(nutriDe(cli)) : [] });
    if (!x) { k.toast("No encuentro recetas con esas raciones"); return; }
    setR(x);
  };
  const guardar = () => {
    k.put("recipes", { id: uid(), name: r.name, mins: parseInt(r.time) || null, steps: r.steps.join("\n"), nutri: { meal: M.MK[meal], time: r.time, items: r.items, al: M.conAl(r).al, veg: r.veg, sabor: r.sabor, steps: r.steps } });
    k.toast("Guardada en el recetario");
  };
  const anadir = () => {
    const n = nutriDe(cli);
    if (!n.meals.includes(meal)) { k.toast(`${cli.name.split(" ")[0]} no tiene ${M.MN[meal].toLowerCase()} en su plan`); return; }
    const ms = meses(n), nm = siguiente(ms), mo = menusDe(k.S, cli.id)[nm.n];
    if (!mo) { k.toast(`Primero crea su Menú ${nm.n} (${nm.nombre.toLowerCase()})`); return; }
    setElegir(true);
  };
  const ponerOpcion = (i: number) => {
    const n = nutriDe(cli), nm = siguiente(meses(n)), mo = menusDe(k.S, cli.id)[nm.n];
    const week = clon(mo.week);
    week[i][meal] = platoPara(clon({ ...r, items: M.scaleTo(r.items, n.rac[meal]) }), meal, n, week[i]);
    k.put("menus", { ...mo, week: M.semanaConAl(week) });
    setElegir(false);
    k.toast(`Añadido al menú de ${cli.name.split(" ")[0]}: ${M.MN[meal].toLowerCase()}, opción ${i + 1}`);
  };
  return (
    <Pagina sec="nutricion" sub="generador">
      <div className="nu">
        <div className="pagehead"><div><h2>Generador de recetas</h2><p className="muted">El mismo de la app de las clientas: platos ricos y fáciles que cuadran con las raciones.</p></div></div>
        <div className="gen">
          <div className="panel">
            <h3>1. ¿Para qué comida?</h3>
            <div className="row">{M.ALLM.map((m: string) => <button key={m} className="chip" type="button" aria-pressed={meal === m} onClick={() => { setMeal(m); setR(null); const x = racDe(who, m); if (x) setRac(x); }}>{M.MN[m]}</button>)}</div>
            <h3 style={{ marginTop: 14 }}>2. Raciones</h3>
            <label className="field">Usar las de
              <select value={who} onChange={(e) => { setWho(e.target.value); const x = racDe(e.target.value, meal); if (x) setRac(x); }}>
                {conRac.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="__man">Raciones a mano</option>
              </select></label>
            <div className="row">{(["P", "C", "G"] as const).map((key) => <div key={key} className="gst"><Contador k={key} v={rac[key]} cambiar={(v) => { setWho("__man"); setRac({ ...rac, [key]: v }); }} /></div>)}</div>
            {["comida", "cena"].includes(meal) && <button className="chip" type="button" aria-pressed={cuch} style={{ marginTop: 12 }} onClick={() => setCuch(!cuch)}>🥣 Solo platos de cuchara</button>}
            <button className="btn y full" type="button" onClick={generar}>✨ Generar receta</button>
          </div>
          <div>
            {r ? (
              <div className="panel dishbig">
                <Plato r={r} onSwap={setEq} />
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="btn" type="button" onClick={generar}>Otra</button>
                  <button className="btn" type="button" onClick={guardar}>Guardar en el recetario</button>
                  {cli && <button className="btn k" type="button" onClick={anadir}>Añadir al menú de {cli.name.split(" ")[0]}</button>}
                </div>
              </div>) : <div className="panel empty"><p className="muted">Elige la comida y las raciones y pulsa «Generar receta».</p></div>}
          </div>
        </div>
        {eq !== null && r && <Equivalencias excl={cli ? vetaDe(nutriDe(cli)) : []} r={r} i={eq} cerrar={() => setEq(null)} elegir={(items) => { setR(cambiarIngrediente(r, eq, items, cli ? vetaDe(nutriDe(cli)) : [])); setEq(null); }} />}
        {elegir && cli && (() => {
          const n = nutriDe(cli), nm = siguiente(meses(n)), mo = menusDe(k.S, cli.id)[nm.n];
          return (
            <Hoja cerrar={() => setElegir(false)}>
              <p className="eyebrow">Añadir a {cli.name} · Menú {nm.n} ({nm.nombre})</p><h4>¿Qué opción de {GRUPO[meal].toLowerCase()} cambias?</h4>
              {mo.week.map((day: any, i: number) => <button key={i} className="opt" type="button" onClick={() => ponerOpcion(i)}><span><small className="mac">Opción {i + 1}</small>{day?.[meal]?.name || "Sin plato"}</span></button>)}
            </Hoja>);
        })()}
      </div>
    </Pagina>
  );
}

// ===== Alimentos =====
export function Alimentos() {
  const [q, setQ] = useState("");
  const [t, setT] = useState("todos");
  const [nMax, setN] = useState(60);
  const qq = M.norm(q);
  const all = M.F.filter((f: any) => f.db && (t === "todos" || f.m === (t === "V" ? "" : t)) && (!qq || M.norm(f.n).includes(qq)));
  const base = useBusqueda(q, t === "todos" ? undefined : (t as "P"), 100).filter((a) => !all.some((f: any) => M.norm(f.n) === M.norm(a.nombre)));
  const [nuevo, setNuevo] = useState(false);
  const list = all.slice(0, nMax);
  return (
    <Pagina sec="nutricion" sub="alimentos">
      <div className="nu">
        <div className="pagehead"><div><h2>Base de datos de alimentos</h2><p className="muted">{M.F.filter((f: any) => f.db).length} alimentos con su ración y medida casera (hoja «BBDD alimentos y recetas» del equipo). Es la que usan las equivalencias. Al buscar salen también los de la base completa: genéricos y de supermercado.</p></div>
          <button className="btn k" type="button" onClick={() => setNuevo(true)}>＋ Añadir alimento</button></div>
        {nuevo && <Hoja cerrar={() => setNuevo(false)}><AlimentoPropio nombre={q} volver={() => setNuevo(false)} listo={(_, a) => { setNuevo(false); setQ(a.nombre); }} /></Hoja>}
        <div className="toolbar">
          <input className="search" type="search" placeholder="Buscar alimento o marca…" value={q} onChange={(e) => { setQ(e.target.value); setN(60); }} />
          <div className="row">{[["todos", "Todos"], ["P", "Proteína"], ["C", "Hidrato"], ["G", "Grasa"], ["PG", "P+G"], ["PC", "P+C"], ["CG", "C+G"], ["V", "Libre"]].map(([key, l]) => <button key={key} className="chip" type="button" aria-pressed={t === key} onClick={() => { setT(key); setN(60); }}>{l}</button>)}</div>
        </div>
        <div className="tablewrap"><table className="ftab"><thead><tr><th>Alimento</th><th>Grupo</th><th>1 ración</th><th>Medida casera</th><th>P / C / G por 100 g</th></tr></thead>
          <tbody>{list.map((f: any) => (
            <tr key={f.id}><td><span className={"dot d" + (f.m || "V")} /> {f.n}</td><td>{M.MACN[f.m] || f.m}</td><td><b>{f.libre ? "libre" : M.amt(f, 1)}</b></td><td>{f.casa || "—"}</td><td>{f.per.map(M.fmt).join(" / ")}</td></tr>))}
            {base.map((a) => { const f = usarAlimento(a); return (
              <tr key={a.id}><td><span className={"dot d" + (f.m || "V")} /> {f.n}{a.marca ? <small className="muted"> · {a.marca}</small> : null}</td><td>{M.MACN[f.m] || f.m}</td><td><b>{f.libre ? "libre" : M.amt(f, 1)}</b></td><td>{a.casera.toLowerCase() || "—"}</td><td>{[a.proteinas, a.hidratos, a.grasas].map((x) => (x == null ? "—" : M.fmt(Number(x)))).join(" / ")}{a.unidad === "ud" ? " (1 ud)" : ""}</td></tr>); })}</tbody>
        </table></div>
        {all.length > list.length && <button className="btn full" type="button" onClick={() => setN(nMax + 100)}>Ver más ({all.length - list.length})</button>}
      </div>
    </Pagina>
  );
}

// ===== Plantillas de menú =====
export function Plantillas() {
  const k = useKit();
  const tpls = k.d.arr("mplantillas");
  const [ver, setVer] = useState<any>(null);
  const [meal, setMeal] = useState("");
  return (
    <Pagina sec="nutricion" sub="plantillas">
      <div className="nu">
        <div className="pagehead"><div><h2>Plantillas de menú</h2><p className="muted">Semanas guardadas por el equipo desde el menú de una clienta («Guardar como plantilla»). Al crear un menú desde una plantilla, los platos se ajustan a las raciones de cada clienta.</p></div></div>
        <div className="panel">
          <div className="tplrow" style={{ borderTop: 0 }}><span><b>📋 Plantilla FITMANPOWER</b><br /><small className="muted">Base del equipo · 7 desayunos, comidas, cenas y snacks</small></span></div>
          {tpls.map((tp: any) => (
            <div key={tp.id} className="tplrow"><span><b>📋 {tp.name}</b><br /><small className="muted">{(tp.meals || []).map((m: string) => M.MN[m]).join(" · ")}</small></span>
              <span className="row"><button className="btn sm" type="button" onClick={() => { setVer(tp); setMeal((tp.meals || [])[0] || ""); }}>Ver</button>
                <button className="btn sm" type="button" onClick={() => k.del("mplantillas", tp.id, "Plantilla")}>Eliminar</button></span>
            </div>))}
          {!tpls.length && <p className="muted small">Aún no habéis guardado ninguna. Abre el menú de una clienta y pulsa «Guardar como plantilla».</p>}
        </div>
        {ver && (
          <Hoja cerrar={() => setVer(null)}>
            <p className="eyebrow">Plantilla</p><h4>{ver.name}</h4>
            <div className="row" style={{ margin: "8px 0" }}>{(ver.meals || []).map((m: string) => <button key={m} className="chip" type="button" aria-pressed={meal === m} onClick={() => setMeal(m)}>{GRUPO[m]}</button>)}</div>
            {opcionesDe(ver.week, meal).map((d) => { const r = ver.week[d][meal]; return <div key={d} className="opt"><span>{M.dishEmoji(r)} {r.name}</span><small className="muted">Opción {d + 1}</small></div>; })}
          </Hoja>)}
      </div>
    </Pagina>
  );
}
