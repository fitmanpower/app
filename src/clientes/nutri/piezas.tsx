"use client";
// Piezas de Nutrición con el aspecto del prototipo FITMANPOWER Nutrition: hoja (ventana), tarjeta de plato,
// ingredientes con ⇄, contador de raciones y la ventana de equivalencias.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import M from "./motor";

export function Hoja({ children, cerrar }: { children: React.ReactNode; cerrar: () => void }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [cerrar]);
  return (
    <div className="back" onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
      <div className="sheet" role="dialog" aria-modal="true">
        <button className="x" type="button" onClick={cerrar} aria-label="Cerrar">×</button>
        {children}
      </div>
    </div>
  );
}

export function Contador({ k, v, cambiar, min = 0, max = 6, paso = 0.5 }: { k: string; v: number; cambiar: (v: number) => void; min?: number; max?: number; paso?: number }) {
  return (
    <div className="st"><span className="k">{k}</span>
      <button type="button" aria-label="Menos" onClick={() => cambiar(Math.max(min, v - paso))}>−</button>
      <output>{M.fmt(v)}</output>
      <button type="button" aria-label="Más" onClick={() => cambiar(Math.min(max, v + paso))}>+</button>
    </div>
  );
}

/** Ingredientes de un plato: grupo, raciones, medida casera y cantidad (o solo raciones si es «sin cantidades»). */
export function Ingredientes({ r, onSwap, sinCantidades }: { r: any; onSwap?: (i: number) => void; sinCantidades?: boolean }) {
  return (
    <ul className="ing">
      {r.items.map(([id, n]: [string, number], i: number) => {
        const f = M.byId(id);
        if (!f) return null;
        return (
          <li key={i}><span className={"dot d" + (f.m || "V")} /><span>{f.n}<small className="mac">{f.libre ? "Verdura libre" : <>{M.MACN[f.m] || f.m}: {M.fmt(n)} rac.</>}{f.casa ? " · " + f.casa : ""}</small></span>
            <b>{f.libre && sinCantidades ? "libre" : sinCantidades ? M.fmt(n) + " rac." : M.amt(f, n)}</b>
            {onSwap && !f.libre ? <button className="swap" type="button" onClick={() => onSwap(i)} aria-label={"Cambiar " + f.n}>⇄</button> : <span />}
          </li>
        );
      })}
      {r.veg?.length > 0 && <li><span className="dot dV" /><span>{r.src === "auto" ? "Verduras" : "Libre"}: {r.veg.join(", ")}</span><b>libre</b><span /></li>}
    </ul>
  );
}

/** Plato completo (recetario, generador, ficha de receta). */
export function Plato({ r, onSwap }: { r: any; onSwap?: (i: number) => void }) {
  if (!r) return <p className="libre">Sin plato asignado</p>;
  return <>
    <div className="img">{M.dishEmoji(r)}</div>
    <h4>{r.name}</h4>
    <div className="pills"><span className="pill">{r.time || ""}</span><span className="pill">Fácil</span>{r.mod && <span className="pill ch">Cambiado</span>}</div>
    <p className="lbl">Ingredientes</p>
    <Ingredientes r={r} onSwap={onSwap} />
    {r.sabor && <p className="sabor">Sabor: <b>{r.sabor}</b></p>}
    <p className="lbl">Preparación</p>
    <ol className="steps">{(r.steps || []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>
  </>;
}

const GRN: Record<string, string> = { P: "proteína", C: "hidratos", G: "grasa" };

/**
 * Cambiar un ingrediente por otro equivalente (toda la base de datos, mismo grupo, gramos calculados y dentro de
 * rango). Si cuenta en dos grupos, primero se elige el modo: «otro que cuente igual» o «uno de cada grupo».
 */
export function Equivalencias({ r, i, elegir, cerrar, aviso, sinCantidades, excl }: { excl?: string[]; r: any; i: number; elegir: (items: [string, number][]) => void; cerrar: () => void; aviso?: string; sinCantidades?: boolean }) {
  const [id, n] = r.items[i];
  const f = M.byId(id);
  const [modo, setModo] = useState<null | "same" | "split">(null);
  const [q, setQ] = useState("");
  const [p1, setP1] = useState<[string, number] | null>(null);
  const ks = [...f.m];
  const elegirOpcion = (o: any) => {
    if (modo === "split") {
      if (!p1) { setP1(o.items[0]); setQ(""); return; }
      elegir([p1, o.items[0]]);
      return;
    }
    elegir(o.items);
  };
  const lista = (os: any[]) => {
    const a = os.filter((o) => !o.split), b = os.filter((o) => o.split);
    return <>
      {a.length ? <><p className="lbl">Mismo grupo</p>{a.map((o, j) => (
        <button key={j} className="opt" type="button" onClick={() => elegirOpcion(o)}><span>{o.label}{o.casa && !sinCantidades && <small className="mac">{o.casa}</small>}</span><b>{sinCantidades ? "" : o.q}</b></button>))}</>
        : <p className="sub">Sin resultados</p>}
      {b.length > 0 && <><p className="lbl">Cambiar por dos alimentos</p>{b.map((o, j) => (
        <button key={j} className="opt" type="button" onClick={() => elegirOpcion(o)}><span>{o.label}</span><b>{sinCantidades ? "" : o.q}</b></button>))}</>}
    </>;
  };
  const buscador = (ph: string) => <input className="search" type="search" placeholder={ph} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoFocus />;
  let cuerpo: React.ReactNode;
  if (ks.length > 1 && !modo) {
    cuerpo = <>
      <p className="eyebrow">Cambiar ingrediente</p><h4>{f.n} · {sinCantidades ? M.fmt(n) + " rac." : M.amt(f, n)}</h4>
      <p className="sub">Cuenta como {ks.map((k) => GRN[k]).join(" + ")}. ¿Por qué lo cambias?</p>
      <button className="opt" type="button" onClick={() => setModo("same")}><span>Otro alimento que cuente igual ({ks.map((k) => GRN[k]).join(" + ")})</span><b>›</b></button>
      <button className="opt" type="button" onClick={() => setModo("split")}><span>Un alimento de {GRN[ks[0]]} y otro de {GRN[ks[1]]}</span><b>›</b></button>
    </>;
  } else if (modo === "split") {
    const k = p1 ? ks[1] : ks[0];
    cuerpo = <>
      <p className="eyebrow">Paso {p1 ? 2 : 1} de 2</p><h4>{p1 ? "Completa con " + GRN[k] : "Elige un alimento de " + GRN[k]}</h4>
      <p className="sub">{p1 ? "Ya tienes " + M.byId(p1[0]).n.toLowerCase() + ". " : ""}Faltan {M.fmt(n)} rac. de {GRN[k]}.</p>
      {buscador("Buscar alimento…")}{lista(M.eqGroup(k, n, q, excl))}
    </>;
  } else {
    const os = M.eqList(id, n, q, excl).filter((o: any) => modo !== "same" || !o.split);
    cuerpo = <>
      <p className="eyebrow">Cambiar ingrediente</p><h4>{f.n} · {sinCantidades ? M.fmt(n) + " rac." : M.amt(f, n)}</h4>
      <p className="sub">{M.MACN[f.m]}: {M.fmt(n)} rac. {sinCantidades ? "Cualquiera de estos cuenta igual." : "Mismo valor en raciones, gramos calculados con la base de datos."}</p>
      {buscador(`Buscar en ${M.F.filter((x: any) => x.m === f.m).length} alimentos…`)}{lista(os)}
      {aviso && <p className="sub" style={{ marginTop: 8 }}>{aviso}</p>}
    </>;
  }
  return <Hoja cerrar={cerrar}>{cuerpo}</Hoja>;
}
