"use client";
// Editor de un plato o de una receta nueva: añadir y quitar alimentos (las raciones se reparten solas para cuadrar
// con las de la comida) y, si el entrenador quiere, cambiar a mano las raciones de cada alimento.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import M from "./motor";
import type { Rac } from "./estado";
import { AlimentoPropio, Contador, Hoja } from "./piezas";
import { useBusqueda, usarAlimento } from "./recetario/base";

const TIPOS: [string, string][] = [["des", "Desayuno"], ["com", "Comida"], ["cen", "Cena"], ["snk", "Snack / merienda"]];
const REF: Record<string, Rac> = { des: { P: 0.5, C: 1.5, G: 1 }, com: { P: 1.5, C: 1, G: 1 }, cen: { P: 1.5, C: 1, G: 1 }, snk: { P: 0.5, C: 0.5, G: 0 } };

export type PlatoEditado = { name: string; time: string; items: [string, number][]; veg: string[]; steps: string[]; meal?: string; al?: unknown[] };

/**
 * `rac`: raciones de la comida de la clienta (al editar un plato de su menú). Sin `rac` (receta nueva del recetario)
 * se usan raciones de referencia del tipo de comida, que luego se ajustan a cada clienta.
 */
export function EditorPlato({ r, rac, nueva, titulo, guardar, cerrar }: {
  r?: any; rac?: Rac; nueva?: boolean; titulo: string; guardar: (p: PlatoEditado) => void; cerrar: () => void;
}) {
  const [name, setName] = useState<string>(r?.name || "");
  const [meal, setMeal] = useState<string>(r?.meal || "com");
  const [time, setTime] = useState<string>(r?.time || "15 min");
  const [items, setItems] = useState<[string, number][]>(() => (r?.items || []).map((x: any) => [x[0], x[1]]));
  const [veg, setVeg] = useState<string>((r?.veg || []).join(", "));
  const [steps, setSteps] = useState<string>((r?.steps || []).join("\n"));
  const [q, setQ] = useState("");
  const [solo, setSolo] = useState(true);
  const objetivo: Rac = rac || REF[meal];
  const tot = items.length ? M.totals(items) : { P: 0, C: 0, G: 0 };
  const cuadra = items.length > 0 && M.fits(items, objetivo);

  // Reparto proporcional por grupo (proteína, hidratos, grasa) hasta cuadrar con las raciones de la comida.
  const repartir = (xs: [string, number][]) => (xs.length ? M.scaleTo(xs, objetivo) : xs);
  const anadir = (id: string) => {
    if (items.some(([x]) => x === id)) { setQ(""); return; }
    const xs: [string, number][] = [...items, [id, M.byId(id)?.libre && M.byId(id)?.rec ? 50 : 0.5]];
    setItems(solo ? repartir(xs) : xs);
    setQ("");
  };
  const quitar = (i: number) => { const xs = items.filter((_, j) => j !== i); setItems(solo ? repartir(xs) : xs); };
  const cambiar = (i: number, v: number) => setItems(items.map((x, j) => (j === i ? [x[0], v] : x)));

  const qq = M.norm(q);
  const encontrados = qq.length < 2 ? [] : M.F.filter((f: any) => M.norm(f.n).includes(qq)).slice(0, 12);
  const deLaBase = useBusqueda(q, undefined, 20).map(usarAlimento).filter((f: any) => !encontrados.some((x: any) => M.norm(x.n) === M.norm(f.n)));
  const [nuevo, setNuevo] = useState(false);
  const ok = name.trim() && items.length > 0;
  const enviar = () => {
    if (!ok) return;
    guardar({ name: name.trim(), time: time.trim() || "15 min", items, al: M.conAl({ items }).al, meal, veg: veg.split(",").map((x) => x.trim()).filter(Boolean),
      steps: steps.split("\n").map((x) => x.trim()).filter(Boolean) });
  };

  if (nuevo) return <Hoja cerrar={cerrar}><AlimentoPropio nombre={q} volver={() => setNuevo(false)} listo={(id) => { anadir(id); setNuevo(false); }} /></Hoja>;
  return (
    <Hoja cerrar={cerrar}>
      <p className="eyebrow">{titulo}</p>
      <div className="edp">
        <label>Nombre<input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Por ejemplo: Bowl de pollo con arroz" /></label>
        {nueva && <div className="row2">
          <label>Comida<select value={meal} onChange={(e) => setMeal(e.target.value)}>{TIPOS.map(([kk, l]) => <option key={kk} value={kk}>{l}</option>)}</select></label>
          <label>Tiempo<input type="text" value={time} onChange={(e) => setTime(e.target.value)} placeholder="15 min" /></label>
        </div>}
        <p className="lbl">Ingredientes</p>
        <p className={"tot " + (cuadra ? "okc" : "bad")}>
          {(["P", "C", "G"] as const).map((x) => <span key={x}>{x} {M.fmt(tot[x])}/{M.fmt(objetivo[x])}</span>)}
          <b>{cuadra ? "✓ Cuadra" : "No cuadra todavía"}</b>
        </p>
        {items.length === 0 && <p className="muted small">Añade alimentos con el buscador.</p>}
        <ul className="edi">{items.map(([id, v], i) => {
          const f = M.byId(id);
          if (!f) return null;
          return (
            <li key={id}><span className={"dot d" + (f.m || "V")} /><span className="nm">{f.n}<small>{M.MACN[f.m] || f.m} · {M.amt(f, v)}</small></span>
              {f.libre ? <b>libre</b> : <Contador k="rac" v={v} paso={0.25} min={0.25} cambiar={(x) => cambiar(i, x)} />}
              <button type="button" className="del" onClick={() => quitar(i)} aria-label={"Quitar " + f.n}>×</button></li>);
        })}</ul>
        <input className="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="＋ Añadir alimento: busca en la base de datos…" autoComplete="off" />
        {encontrados.length + deLaBase.length > 0 && <div className="sug">{[...encontrados, ...deLaBase].map((f: any) => (
          <button key={f.id} type="button" className="opt" onClick={() => anadir(f.id)}><span>{f.n}</span><small className="muted">{M.MACN[f.m] || f.m}</small></button>))}</div>}
        {qq.length > 2 && <button type="button" className="btn sm" onClick={() => setNuevo(true)}>＋ No lo encuentro: añadir un alimento</button>}
        <div className="row">
          <label className="chk"><input type="checkbox" checked={solo} onChange={(e) => setSolo(e.target.checked)} /> Repartir raciones solas al añadir o quitar</label>
          <button type="button" className="btn sm" disabled={!items.length} onClick={() => setItems(repartir(items))}>Reajustar a {rac ? "sus raciones" : "las raciones"}</button>
        </div>
        <label>Verduras y libres (separadas por comas)<input type="text" value={veg} onChange={(e) => setVeg(e.target.value)} placeholder="calabacín, tomate, espinacas" /></label>
        <label>Preparación (un paso por línea)<textarea rows={4} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={"Cuece el arroz.\nHaz el pollo a la plancha.\nMezcla todo."} /></label>
        {!nueva && <p className="muted small">Si cambias las raciones a mano, el plato queda como lo dejes aunque no cuadre exacto.</p>}
        <div className="row"><button className="btn" type="button" onClick={cerrar}>Cancelar</button><button className="btn k" type="button" disabled={!ok} onClick={enviar}>Guardar</button></div>
      </div>
    </Hoja>
  );
}
