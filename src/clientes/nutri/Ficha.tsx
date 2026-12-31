"use client";
// Ficha › Nutrición de una clienta, como el prototipo FITMANPOWER Nutrition: comidas y raciones, evaluación
// inicial con la calculadora, cambios de la clienta por revisar y sus menús (Menú 1 a 6), por comidas y con sus 7 opciones.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import { uid } from "../datos";
import type { Kit } from "../kit";
import type { Doc } from "../modelo";
import { Evaluacion, RellenarEvaluacion } from "./Evaluacion";
import {
  actual, clon, desbloqueado, estadoTxt, hoyISO, guardadas, meses, mesesInicio, menusDe, moverInicio, nutriDe, racDia, reescalarBorradores, siguiente, todoCuadra,
  cambiarIngrediente, cuadraPlato, platoPara, vetadosDe, vetaDe, type Nutri,
} from "./estado";
import M from "./motor";
import { EditorPlato } from "./EditorPlato";
import { ImprimirMenu } from "./Imprimir";
import { useRecetas } from "./recetario/base";
import { esSnack, hacerPlato, otraReceta, recetasPara, semanaRecetario, type Dieta, type RecetaMenu } from "./recetario/platos";
import { cantidadDe, Contador, Equivalencias, Hoja, Ingredientes } from "./piezas";
import { GRUPO, hechasSemana } from "./opciones";

type Modal =
  | { t: "ver"; d: number; m: string } | { t: "pick"; d: number; m: string } | { t: "eq"; d: number; m: string; i: number } | { t: "tpl" } | { t: "guardarTpl" }
  | { t: "regen" } | { t: "imprimir" } | { t: "edit"; d: number; m: string } | { t: "nueva"; d: number; m: string } | null;

const racTxt = (x: number) => `${M.fmt(x)} ${x === 1 ? "ración" : "raciones"}`;

/** Buscador del recetario: primero las recetas que cuadran con las raciones de esa comida. */
function ElegirReceta({ recetas, n, m, poner }: { recetas: RecetaMenu[]; n: Nutri; m: string; poner: (r: RecetaMenu) => void }) {
  const [q, setQ] = useState("");
  const [max, setMax] = useState(12);
  const { rac, excl, dieta } = n;
  const cands = useMemo(() => recetasPara(recetas, m, rac[m], { excl, dieta }), [recetas, m, rac, excl, dieta]);
  const qq = M.norm(q);
  const list = qq ? cands.filter(({ receta: r }) => M.norm(r.nombre).includes(qq) || M.norm(r.categoria).includes(qq) || r.ingredientes.some((i) => M.norm(i.alimento.nombre).includes(qq))) : cands;
  return <>
    <p className="lbl">Del recetario · {M.miles(list.length)} que puede tomar</p>
    <input className="search" type="search" placeholder="Buscar por nombre o ingrediente…" value={q} onChange={(e) => { setQ(e.target.value); setMax(12); }} />
    {list.slice(0, max).map(({ receta: r, cuadra }) => (
      <button key={r.id} className="opt" type="button" onClick={() => poner(r)}><span>{r.cuchara ? "🥣 " : ""}{r.nombre}</span><small className="muted">{cuadra ? "✓ cuadra" : "⚠ revisar"}</small></button>))}
    {list.length > max && <button className="btn full" type="button" onClick={() => setMax(max + 30)}>Ver más</button>}
  </>;
}

export function FichaNutricion({ k, c }: { k: Kit; c: any }) {
  const n = nutriDe(c);
  const ms = meses(n);
  const menus = menusDe(k.S, c.id);
  const hayMenus = Object.keys(menus).length > 0;
  const [sel, setSel] = useState<number>(() => (hayMenus ? siguiente(ms).n : actual(ms).n));
  const [tab, setTab] = useState<"menus" | "eval" | "rellenar">(() => (n.eval && !n.meals.length ? "eval" : "menus"));
  const [editRac, setEditRac] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [nombreTpl, setNombreTpl] = useState("");
  const nombre = (c.name || "").split(" ")[0] || "la clienta";
  const mes = ms[sel - 1];
  const mo = menus[sel];
  const dr = racDia(n);
  // Con qué empezar: lo que dice su calculadora. Sin evaluación (o sin peso, altura o edad), 11 raciones.
  const calc: any = n.eval ? M.calc({ eval: n.eval, pasos: n.pasos, deficit: n.deficit }) : null;
  const racIni: number = calc && !calc.sinPeso ? calc.rac : 11, comIni = n.eval?.a.comidas || "4";
  const lib = guardadas(k.S);
  const recetas = useRecetas();
  const op = { excl: n.excl, dieta: n.dieta }, veta = vetaDe(n);

  const guardarN = (nn: Nutri, msg?: string) => { k.put("clients", { ...c, nutri: nn }); if (msg) k.toast(msg); };
  const putMenu = (d: Doc) => k.put("menus", { ...d, week: M.semanaConAl(d.week) });
  const conInicio = (nn: Nutri) => (nn.inicio ? nn : { ...nn, inicio: ms[0].mes });
  const ctx = { meals: n.meals, rac: n.rac, excl: veta };
  const cerrar = () => setModal(null);
  /** Un plato de vuestro recetario para esa comida; el generador solo entra si ninguna receta le vale. */
  const platoNuevo = (m: string, evitar: string[] = [], cuchara = false) => {
    const rs = cuchara ? recetas?.filter((x) => x.cuchara) : recetas, { P, C, G } = n.rac[m];
    return (rs?.length && P + C + G > 0 && otraReceta(rs, m, n.rac[m], op, evitar)) || M.generar(m, n.rac[m], { excl: veta, ...(cuchara ? { cuchara } : {}) });
  };
  const usadasEn = (week: any[], m: string): string[] => week.map((day) => day[m]?.rx?.id).filter(Boolean);
  const cambiarInicio = (inicio: string) => {
    const x = moverInicio(n, menus, inicio);
    if (!x) return;
    guardarN(x.nutri);
    if (x.menu) putMenu(x.menu);
    const s2 = x.menu ? x.menu.n : actual(meses(x.nutri)).n;
    setSel(s2);
    k.toast(x.menu && x.salto ? `Guardado. El menú que ya tenía sigue en su mes y ahora es el Menú ${s2}` : "Guardado");
  };

  const setPlato = (d: number, m: string, r: any) => {
    if (!mo) return;
    const week = clon(mo.week);
    week[d][m] = r;
    putMenu({ ...mo, week });
  };

  // ===== Comidas y raciones =====
  const toggleComida = (m: string) => {
    const meals = [...n.meals];
    const i = meals.indexOf(m);
    if (i >= 0) { if (meals.length <= 2) { k.toast("Mínimo 2 comidas al día"); return; } meals.splice(i, 1); }
    else {
      meals.push(m);
      meals.sort((a, b) => M.ALLM.indexOf(a) - M.ALLM.indexOf(b));
      Object.values(menus).forEach((x) => {
        if (x.status !== "borrador") return;
        const week = clon(x.week);
        week.forEach((day: any) => { if (!day[m]) day[m] = platoNuevo(m, usadasEn(week, m)); });
        putMenu({ ...x, week, meals });
      });
    }
    guardarN({ ...n, meals });
  };
  const cambiarRac = (m: string, key: "P" | "C" | "G", v: number) => {
    const nn = { ...n, rac: { ...n.rac, [m]: { ...n.rac[m], [key]: v } } };
    guardarN(nn);
    reescalarBorradores(menus, nn, putMenu, m);
  };
  const preset = (p: string) => {
    const nn = { ...n, rac: { ...clon(n.rac), ...M.repartir(n.meals, +p) } };
    guardarN(nn, `Raciones de ${p} aplicadas. Revisa cada comida si hace falta.`);
    reescalarBorradores(menus, nn, putMenu);
  };
  const aplicarEval = (racN: number) => {
    const x: any = { meals: [...n.meals], rac: clon(n.rac), eval: n.eval || { a: {} } };
    M.applyEval(x, racN);
    const nn = conInicio({ ...n, meals: x.meals, rac: x.rac });
    guardarN(nn, `Aplicadas ${M.fmt(racN)} raciones y ${x.meals.length} comidas. Ya puedes crear su Menú 1.`);
    reescalarBorradores(menus, nn, putMenu);
    setTab("menus");
  };

  const cambiarDieta = (dieta: Dieta) => guardarN({ ...n, dieta }, "Dieta guardada. Las recetas nuevas ya la respetan; revisa los platos que ya tenía.");

  // ===== Crear y editar el menú =====
  const crear = (how: "plantilla" | "hoja" | "copy", tpl?: Doc) => {
    let week: any[];
    if (how === "copy" || tpl) {
      week = clon(tpl ? tpl.week : menus[sel - 1].week);
      M.registrarDe(week);
      week.forEach((day: any) => {
        n.meals.forEach((m) => { if (day[m]) day[m] = M.aRaciones(day[m], n.rac[m], veta, m, n.dieta); else day[m] = platoNuevo(m, usadasEn(week, m)); });
        Object.keys(day).forEach((m) => { if (!n.meals.includes(m)) delete day[m]; });
      });
    } else if (how === "hoja" && recetas?.length) week = semanaRecetario(recetas, n);
    else week = M.semana(ctx, how);
    const cambiados = tpl || how === "copy" ? vetadosDe(week, n).length : 0;
    if (cambiados) M.semanaSinVetados(week, n.meals, n.rac, veta);
    if (!n.inicio) guardarN(conInicio(n));
    putMenu({ id: uid(), clientId: c.id, n: sel, mes: mes.mes, status: "borrador", meals: n.meals, week, changes: [] });
    cerrar();
    k.toast((tpl ? `Menú creado desde «${tpl.name}», ajustado a sus raciones` : "Menú creado. Revísalo y publícalo.") + (cambiados ? `. ${cambiados === 1 ? "1 plato cambiado" : cambiados + " platos cambiados"} por lo que no puede o no quiere comer` : ""));
  };
  const vetados = mo ? vetadosDe(mo.week, n) : [];
  const quitarVetados = () => {
    const week = clon(mo.week);
    M.semanaSinVetados(week, n.meals, n.rac, veta);
    putMenu({ ...mo, week });
    const quedan = vetadosDe(week, n).length;
    k.toast(quedan ? `Quedan ${quedan} platos por cambiar a mano` : `Hecho: ${vetados.length === 1 ? "1 plato cambiado" : vetados.length + " platos cambiados"}`);
  };
  const plantillas = Object.values(k.S.mplantillas || {});
  const publicar = () => {
    putMenu({ ...mo, status: "publicado" });
    k.toast(new Date().toISOString().slice(0, 10) >= mes.mes ? "Publicado: ya lo tiene en su app" : `Programado: se desbloquea el 1 de ${mes.nombre.toLowerCase()}`);
  };
  const guardarPlantilla = () => {
    const name = nombreTpl.trim();
    if (!name) return;
    k.put("mplantillas", { id: uid(), name, meals: n.meals, week: M.semanaConAl(clon(mo.week)) });
    cerrar();
    setNombreTpl("");
    k.toast(`Plantilla «${name}» guardada para todo el equipo`);
  };

  // ===== Cambios de la clienta =====
  const pendientes = Object.values(menus).flatMap((x) => (x.changes || []).filter((ch: any) => ch.status === "pendiente").map((ch: any) => ({ ch, mo: x })));
  const resolver = (mo2: Doc, id: string, ok: boolean) => {
    const x = clon(mo2);
    const ch = x.changes.find((y: any) => y.id === id);
    if (!ch) return;
    if (ok) { ch.status = "ok"; k.toast("Cambio aprobado"); }
    else {
      if (ch.prevDish) x.week[ch.d][ch.meal] = ch.prevDish;
      else { const r = x.week[ch.d][ch.meal]; r.items = ch.prev; r.mod = false; }
      ch.status = "deshecho";
      k.toast("Cambio deshecho");
    }
    putMenu(x);
  };

  /** Mueve las cantidades (o añade lo que falte) para que el plato llegue a sus raciones. */
  const ajustarPlato = (d: number, m: string) => {
    const r = mo.week[d][m];
    if (r.rx) {
      const y = M.aRaciones(r, n.rac[m], veta, m, n.dieta);
      setPlato(d, m, y);
      if (!cuadraPlato(y, n.rac[m])) k.toast("Esta receta no llega a sus raciones: complétala con «Editar» o pulsa «Otra receta»");
      return;
    }
    const x = M.ajustar(r.items, n.rac[m], veta);
    const name = x.added.length ? r.name + " con " + x.added.map((f: any) => f.t).join(" y ") : r.name;
    setPlato(d, m, { ...r, name, items: x.items });
    if (!M.fits(x.items, n.rac[m])) k.toast("No cuadra del todo: retócalo con «Editar» o pulsa «Otra receta»");
    else if (x.added.length) k.toast("Ajustado: añadido " + x.added.map((f: any) => f.t).join(" y "));
  };
  const otra = (d: number, m: string) => {
    const x = platoNuevo(m, usadasEn(mo.week, m));
    if (x) setPlato(d, m, x); else k.toast("No encuentro otra receta con esas raciones");
  };
  /** Lo que pide esa comida: en los snacks, el total de raciones. */
  const pide = (m: string) => esSnack(m) ? racTxt(n.rac[m].P + n.rac[m].C + n.rac[m].G) : (["P", "C", "G"] as const).filter((key) => n.rac[m][key]).map((key) => M.fmt(n.rac[m][key]) + key).join(" · ");
  const avisosDe = (d: number, m: string) => {
    const r = mo.week[d]?.[m], lleva = vetados.find((x) => x.d === d && x.m === m);
    return { ok: !!r && cuadraPlato(r, n.rac[m]), lleva };
  };

  // Cumplimiento: comidas de esta semana marcadas como hechas en su app.
  const act = [...ms].reverse().find((x) => desbloqueado(menus[x.n], x));
  const hechas = act ? hechasSemana(n.done, act.n, hoyISO()) : 0;

  const cab = (
    <div className="pagehead">
      <div>
        <p className="muted" style={{ margin: 0 }}>{n.meals.length ? n.meals.map((m) => M.MN[m]).join(" · ") + ` — ${M.fmt(dr.P + dr.C + dr.G)} raciones al día: ${M.fmt(dr.P)}P · ${M.fmt(dr.C)}C · ${M.fmt(dr.G)}G` : "Sin comidas ni raciones todavía"}</p>
        {n.noQty && <p className="adh" style={{ color: "#8a5a00" }}>Menú SIN CANTIDADES: en su app no ve gramos</p>}
        {act && <p className="adh"><b>{hechas} de {7 * n.meals.length}</b> comidas de esta semana marcadas como hechas</p>}
      </div>
      <button className="btn" type="button" onClick={() => setEditRac(!editRac)}>Comidas y raciones</button>
    </div>
  );

  const panelRac = editRac && (
    <div className="panel">
      <h3>Comidas al día</h3>
      <div className="row">{M.ALLM.map((m: string) => <button key={m} className="chip" type="button" aria-pressed={n.meals.includes(m)} onClick={() => toggleComida(m)}>{M.MN[m]}</button>)}</div>
      <h3 style={{ marginTop: 14 }}>Raciones de cada comida</h3>
      <div className="racs">{n.meals.map((m) => (
        <div key={m} className="rac"><b>{M.MN[m]}</b>{(["P", "C", "G"] as const).map((key) => <Contador key={key} k={key} v={n.rac[m][key]} cambiar={(v) => cambiarRac(m, key, v)} />)}</div>))}
      </div>
      <h3 style={{ marginTop: 14 }}>Dieta</h3>
      <div className="row">{([["todo", "De todo"], ["vegetariana", "Vegetariana"], ["vegana", "Vegana"]] as [Dieta, string][]).map(([v, l]) => <button key={v} className="chip" type="button" aria-pressed={n.dieta === v} onClick={() => cambiarDieta(v)}>{l}</button>)}</div>
      <p className="muted small">Las raciones mandan: los platos de los menús en borrador se ajustan solos.</p>
      <h3 style={{ marginTop: 14 }}>Raciones en un clic</h3>
      <div className="row">{Object.keys(M.PRESETS).map((p) => <button key={p} className="chip" type="button" onClick={() => preset(p)}>{p} raciones</button>)}</div>
    </div>
  );

  const pestanas = (
    <div className="ftabs">
      <button type="button" aria-pressed={tab === "menus"} onClick={() => setTab("menus")}>Menús</button>
      <button type="button" aria-pressed={tab !== "menus"} onClick={() => setTab(n.eval ? "eval" : "rellenar")}>Evaluación inicial</button>
    </div>
  );

  let cuerpo: React.ReactNode;
  if (tab === "rellenar") {
    cuerpo = <RellenarEvaluacion k={k} c={c} n={n} listo={() => setTab("eval")} />;
  } else if (tab === "eval" && n.eval) {
    cuerpo = <Evaluacion n={n} guardar={(nn) => guardarN(nn)} aplicar={aplicarEval} editar={() => setTab("rellenar")} />;
  } else if (!n.meals.length) {
    cuerpo = (
      <div className="wizard"><h3>Primero, sus comidas y raciones</h3>
        <p className="muted">{n.eval ? "Abre «Evaluación inicial» y aplica las raciones sugeridas, o pulsa «Comidas y raciones»." : "Rellena su evaluación inicial (la calculadora te dará sus raciones) o pulsa «Comidas y raciones»."}</p>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn k" type="button" onClick={() => setTab(n.eval ? "eval" : "rellenar")}>{n.eval ? "Ver evaluación inicial" : "Rellenar evaluación inicial"}</button>
          <button className="btn" type="button" onClick={() => { aplicarEval(racIni); setEditRac(true); }}>Empezar con {M.fmt(racIni)} raciones · {comIni} comidas</button>
        </div>
      </div>
    );
  } else {
    const prev = menus[sel - 1];
    cuerpo = <>
      {pendientes.length > 0 && (
        <div className="panel alert"><h3>Cambios de {nombre} por revisar</h3>
          {pendientes.map(({ ch, mo: x }) => (
            <div key={ch.id} className="chg">
              <span>Menú {x.n}, {M.MN[ch.meal].toLowerCase()}, opción {ch.d + 1}: <span className="muted">{ch.from}</span> → <b>{ch.to}</b></span>
              <span className="row"><button className="btn sm" type="button" onClick={() => resolver(x, ch.id, true)}>Aprobar</button><button className="btn sm" type="button" onClick={() => resolver(x, ch.id, false)}>Deshacer</button></span>
            </div>))}
        </div>)}
      <label className="mesini"><span>El Menú 1 es el de</span>
        <select value={ms[0].mes} disabled={Object.keys(menus).length > 1} onChange={(e) => cambiarInicio(e.target.value)}>
          {mesesInicio(n).map((x) => <option key={x.mes} value={x.mes} disabled={!moverInicio(n, menus, x.mes)}>{x.txt}</option>)}
        </select>
        {!hayMenus && <span className="muted">Si ya lleva unos meses, elige el mes en que empezó.</span>}
      </label>
      <div className="mtabs">{ms.map((x) => (
        <button key={x.n} type="button" className="mtab" aria-pressed={sel === x.n} onClick={() => { setSel(x.n); }}>
          <b>Menú {x.n}</b><span>{x.nombre} · {estadoTxt(menus, ms, x.n)}</span></button>))}
      </div>
      {!mo ? (
        <div className="wizard">
          <h3>Crea el Menú {sel} ({mes.nombre.toLowerCase()})</h3>
          <p className="muted">Se hace con las raciones de {nombre}. Después puedes cambiar cualquier plato.</p>
          <div className="opts3">
            <button className="bigopt" type="button" onClick={() => (plantillas.length ? setModal({ t: "tpl" }) : crear("plantilla"))}><span className="ico">📋</span><b>Desde una plantilla</b><span>Plantilla FITMANPOWER, adaptada a sus raciones.</span></button>
            <button className="bigopt" type="button" disabled={!recetas} onClick={() => crear("hoja")}><span className="ico">📗</span><b>Con vuestro recetario</b><span>{!recetas ? "Cargando las recetas…" : recetas.length ? `Las que mejor encajan de vuestras ${M.miles(recetas.length)} recetas, ajustadas a sus raciones.` : "Las recetas de vuestra hoja, con cantidades según sus raciones."}</span></button>
            {prev && <button className="bigopt" type="button" onClick={() => crear("copy")}><span className="ico">↺</span><b>Copiar Menú {sel - 1}</b><span>El mismo menú, ajustado a sus raciones actuales.</span></button>}
          </div>
        </div>
      ) : <>
        <div className="toolbar">
          <div className="row">{n.meals.map((m) => <button key={m} className="chip" type="button" onClick={() => document.getElementById("grupo-" + m)?.scrollIntoView({ behavior: "smooth", block: "start" })}>{GRUPO[m]}</button>)}</div>
          <div className="row">
            {todoCuadra(mo.week, n) ? <span className="quality ok">✓ Todo cuadra con sus raciones</span> : <span className="quality bad">⚠ Hay platos que revisar</span>}
            <button className="btn" type="button" onClick={() => setModal({ t: "regen" })}>✨ Regenerar semana</button>
            <button className="btn" type="button" onClick={() => setModal({ t: "guardarTpl" })}>Guardar como plantilla</button>
            <button className="btn" type="button" onClick={() => setModal({ t: "imprimir" })}>Imprimir</button>
            {mo.status === "borrador"
              ? <button className="btn k" type="button" onClick={publicar}>{new Date().toISOString().slice(0, 10) >= mes.mes ? "Publicar" : "Programar para el 1 de " + mes.nombre.toLowerCase()}</button>
              : <><span className="pill pub">{estadoTxt(menus, ms, sel)}</span><button className="btn sm" type="button" onClick={() => { putMenu({ ...mo, status: "borrador" }); k.toast("Vuelve a borrador: su app no lo verá hasta que lo publiques"); }}>Pasar a borrador</button></>}
          </div>
        </div>
        {vetados.length > 0 && (
          <div className="vetos"><span><b>{vetados.length === 1 ? "1 plato lleva" : vetados.length + " platos llevan"} algo que {nombre} no puede o no quiere comer</b>: {[...new Set(vetados.flatMap((x) => x.txt))].join(", ")}.</span>
            <button className="btn sm k" type="button" onClick={quitarVetados}>Cambiarlos solos</button></div>)}
        {n.meals.map((m) => (
          <section key={m} id={"grupo-" + m} className="grupo">
            <header><h3>{GRUPO[m]}</h3><span className="muted">{pide(m)} por opción</span></header>
            <div className="dishes">{mo.week.map((day: any, d: number) => {
              const r = day[m], { ok, lleva } = avisosDe(d, m);
              return (
                <article key={d} className={"dish" + (r?.mod ? " ch" : "")}>
                  <div className="dh"><span>Opción {d + 1}</span>{r && <span className={"ok " + (ok ? "" : "bad")}>{ok ? "✓ cuadra" : "⚠ revisar"}</span>}</div>
                  {r ? (
                    <button className="db ver" type="button" onClick={() => setModal({ t: "ver", d, m })}>
                      <h4>{M.dishEmoji(r)} {r.name}</h4>
                      {lleva && <span className="veto">⚠ Lleva {lleva.txt.join(", ")}</span>}
                      <span className="resumen">{r.items.map(([id]: [string, number], i: number) => { const f = M.byId(id); return f && !f.libre ? <span key={i}>{f.n} <b>{cantidadDe(r, i)}</b></span> : null; })}</span>
                    </button>) : <div className="db"><p className="muted">Sin plato</p></div>}
                  <div className="df">
                    {r && <button className="btn sm" type="button" onClick={() => setModal({ t: "ver", d, m })}>Ver y editar</button>}
                    <button className="btn sm" type="button" onClick={() => setModal({ t: "pick", d, m })}>Cambiar plato</button>
                  </div>
                </article>);
            })}</div>
          </section>))}
      </>}
    </>;
  }

  // ===== Ventanas =====
  let ventana: React.ReactNode = null;
  if (modal?.t === "ver" && mo?.week[modal.d]?.[modal.m]) {
    const { d, m } = modal, r = mo.week[d][m], { ok, lleva } = avisosDe(d, m);
    ventana = (
      <Hoja cerrar={cerrar}>
        <p className="eyebrow">{M.MN[m]} · Opción {d + 1}</p><h4>{M.dishEmoji(r)} {r.name}</h4>
        <p className={"fit" + (ok ? "" : " bad")}>{ok ? "✓ Cuadra con sus raciones" : "⚠ Revisar"}: {pide(m)}</p>
        {lleva ? <p className="veto">⚠ Lleva {lleva.txt.join(", ")}</p> : r.adaptado && <p className="adap">Adaptado: {r.adaptado.join("; ")}</p>}
        {!ok && r.revisar?.map((t: string) => <p key={t} className="revisar">⚠ {t}</p>)}
        {r.tipoAdaptado && <p className="adap">Tipo de ración adaptado a su dieta, con el mismo total.</p>}
        <Ingredientes r={r} onSwap={(i) => setModal({ t: "eq", d, m, i })} />
        <details><summary>Preparación</summary><ol className="steps">{(r.steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ol></details>
        <div className="row" style={{ marginTop: 12 }}>
          {!ok && <button className="btn sm k" type="button" onClick={() => ajustarPlato(d, m)}>Ajustar</button>}
          <button className="btn sm" type="button" onClick={() => setModal({ t: "edit", d, m })}>✎ Editar</button>
          <button className="btn sm" type="button" onClick={() => otra(d, m)}>📗 Otra receta</button>
          <button className="btn sm" type="button" onClick={() => setModal({ t: "pick", d, m })}>Cambiar plato</button>
        </div>
      </Hoja>);
  } else if (modal?.t === "pick") {
    const { d, m } = modal;
    const list = M.libAll(lib).filter((r: any) => r.meal === M.MK[m]);
    const gen = (cuchara?: boolean) => { const x = platoNuevo(m, usadasEn(mo?.week || [], m), cuchara); if (x) setPlato(d, m, x); else k.toast("No encuentro platos con esas raciones"); cerrar(); };
    ventana = (
      <Hoja cerrar={cerrar}>
        <p className="eyebrow">{M.MN[m]} · Opción {d + 1}</p><h4>Elige el plato</h4>
        <button className="opt gen" type="button" onClick={() => gen()}><span>📗 Elegir una receta por mí</span><b>→</b></button>
        {["comida", "cena"].includes(m) && <button className="opt gen" type="button" onClick={() => gen(true)}><span>🥣 Elegir un plato de cuchara</span><b>→</b></button>}
        <button className="opt gen" type="button" onClick={() => setModal({ t: "nueva", d, m })}><span>✎ Crear una receta a mano</span><b>→</b></button>
        {recetas && recetas.length > 0 && <ElegirReceta recetas={recetas} n={n} m={m} poner={(r) => { setPlato(d, m, hacerPlato(r, m, n.rac[m], op)); cerrar(); }} />}
        <p className="lbl">{recetas?.length ? "Las de siempre" : "Del recetario"}</p>
        {list.map((r: any) => (
          <button key={r.key} className="opt" type="button" onClick={() => { const x0 = M.fromLib(r.key, m, n.rac[m], lib), x = platoPara(x0, m, n, mo?.week[d]); setPlato(d, m, x); if (x !== x0 && x?.adaptado) k.toast("Adaptado a lo que no come: " + x.adaptado.join("; ")); cerrar(); }}>
            <span>{M.dishEmoji(r)} {r.name}</span><small className="muted">{r.src}</small></button>))}
      </Hoja>);
  } else if (modal?.t === "eq" && mo) {
    const { d, m, i } = modal;
    ventana = <Equivalencias excl={veta} r={mo.week[d][m]} i={i} cerrar={() => setModal({ t: "ver", d, m })} elegir={(items) => { setPlato(d, m, cambiarIngrediente(mo.week[d][m], i, items, veta)); setModal({ t: "ver", d, m }); }} />;
  } else if (modal?.t === "edit" && mo) {
    const { d, m } = modal;
    const r0 = mo.week[d][m];
    ventana = <EditorPlato r={r0} rac={n.rac[m]} titulo={`Editar plato · ${M.MN[m]} · Opción ${d + 1}`} cerrar={cerrar}
      guardar={(p) => { const x = { ...r0, name: p.name, items: p.items, veg: p.veg, steps: p.steps.length ? p.steps : r0.steps, manual: true };
        // Con las cantidades puestas a mano deja de ser la receta del recetario: ya no se vuelve a adaptar sola.
        if (JSON.stringify(p.items) !== JSON.stringify(r0.items.map((y: any) => [y[0], y[1]]))) { delete x.rx; delete x.cuchara; delete x.revisar; }
        setPlato(d, m, x); cerrar(); k.toast("Plato guardado"); }} />;
  } else if (modal?.t === "nueva" && mo) {
    const { d, m } = modal;
    ventana = <EditorPlato r={{ meal: M.MK[m] }} rac={n.rac[m]} nueva titulo={`Receta nueva · ${M.MN[m]} · Opción ${d + 1}`} cerrar={cerrar}
      guardar={(p) => {
        k.put("recipes", { id: uid(), name: p.name, mins: parseInt(p.time) || null, steps: p.steps.join("\n"), nutri: { meal: p.meal, time: p.time, al: p.al, items: p.items, veg: p.veg, steps: p.steps, manual: true } }, true);
        setPlato(d, m, { name: p.name, time: p.time, items: p.items, veg: p.veg, steps: p.steps, sabor: "", src: "manual", manual: true, mod: false });
        cerrar(); k.toast("Receta creada, puesta en su menú y guardada en el recetario");
      }} />;
  } else if (modal?.t === "tpl") {
    ventana = (
      <Hoja cerrar={cerrar}>
        <p className="eyebrow">Crear desde plantilla</p><h4>Elige la plantilla</h4>
        <button className="opt" type="button" onClick={() => crear("plantilla")}><span>📋 Plantilla FITMANPOWER</span><small className="muted">Base del equipo</small></button>
        {plantillas.map((tp) => <button key={tp.id} className="opt" type="button" onClick={() => crear("plantilla", tp)}><span>📋 {tp.name}</span><small className="muted">{(tp.meals || []).length} comidas · guardada por el equipo</small></button>)}
      </Hoja>);
  } else if (modal?.t === "guardarTpl") {
    ventana = (
      <Hoja cerrar={cerrar}>
        <p className="eyebrow">Guardar como plantilla</p><h4>Nombre de la plantilla</h4>
        <form onSubmit={(e) => { e.preventDefault(); guardarPlantilla(); }}>
          <input className="search" type="text" value={nombreTpl} onChange={(e) => setNombreTpl(e.target.value)} placeholder="Por ejemplo: «Semana rápida 11 raciones»" autoFocus />
          <button className="btn k full" type="submit" disabled={!nombreTpl.trim()}>Guardar para todo el equipo</button>
        </form>
      </Hoja>);
  } else if (modal?.t === "imprimir" && mo) {
    ventana = <ImprimirMenu nombre={c.name || ""} titulo={`Menú ${sel} · ${mes.nombre} ${mes.anio}`} week={mo.week} meals={mo.meals || n.meals} sinCantidades={n.noQty}
      avisos={[
        mo.status === "borrador" && "este menú sigue en borrador",
        vetados.length > 0 && `lleva algo que ${nombre} no puede o no quiere comer (${[...new Set(vetados.flatMap((x) => x.txt))].join(", ")})`,
        !todoCuadra(mo.week, n) && "hay platos que no cuadran con sus raciones",
      ].filter((x): x is string => !!x)} cerrar={cerrar} />;
  } else if (modal?.t === "regen") {
    ventana = (
      <Hoja cerrar={cerrar}>
        <p className="eyebrow">Menú {sel}</p><h4>¿Generar una semana nueva?</h4>
        <p className="sub">Se reemplazan todos los platos de este menú por otros de vuestro recetario.</p>
        <div className="row"><button className="btn" type="button" onClick={cerrar}>Cancelar</button>
          <button className="btn k" type="button" disabled={!recetas} onClick={() => { putMenu({ ...mo, week: recetas?.length ? semanaRecetario(recetas, n) : M.semana(ctx, "hoja") }); cerrar(); }}>✨ Generar semana nueva</button></div>
      </Hoja>);
  }

  return (
    <div className="nu">
      {cab}{panelRac}{(n.eval || tab === "rellenar") && pestanas}{cuerpo}{ventana}
    </div>
  );
}
