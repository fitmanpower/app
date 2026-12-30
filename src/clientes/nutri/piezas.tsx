"use client";
// Piezas de Nutrición con el aspecto del prototipo FITMANPOWER Nutrition: hoja (ventana), tarjeta de plato,
// ingredientes con ⇄, contador de raciones y la ventana de equivalencias.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import M from "./motor";
import { useClientes } from "../Contexto";
import { errorPropio, guardarPropio, useBusqueda, usarAlimento, type AlimentoBase } from "./recetario/base";
import { clasificar, type TipoAlimento, type Unidad } from "./recetario/clasificar";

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

/** Lo que se pesa de un ingrediente. En los guisos, lo de la olla entera; si es «sin cantidades», solo raciones. */
export function cantidadDe(r: any, i: number, sinCantidades?: boolean): string {
  const [id, n] = r.items[i], f = M.byId(id), olla = r.cuchara;
  if (sinCantidades) return f.libre ? (f.pizca ? "un poco" : "libre") : M.fmt(n) + " rac.";
  return M.amt(f, olla && i < olla.n ? (n / olla.factor) * olla.personas : n);
}

/** Cuánto servirse de un guiso y qué hacer con lo que sobra. */
export function Reparto({ r, sinCantidades }: { r: any; sinCantidades?: boolean }) {
  const olla = r.cuchara;
  return (
    <p className="reparto"><b>{sinCantidades || !olla.gramos ? "Sirve su parte del guiso." : `Sirve unos ${olla.gramos} g de guiso ya cocinado.`}</b>{" "}
      {!sinCantidades && olla.total ? `La olla entera pesa unos ${M.fmt(olla.total)} g: pésala vacía y llena, y remueve bien antes de servir. ` : ""}
      {sinCantidades ? "" : `Cada una de las ${olla.personas} raciones de la receta lleva ${olla.aporte}. `}Lo que sobre aguanta 3 o 4 días en la nevera o 3 meses congelado.</p>
  );
}

/** Ingredientes de un plato: grupo, raciones, medida casera y cantidad (o solo raciones si es «sin cantidades»). */
export function Ingredientes({ r, onSwap, sinCantidades }: { r: any; onSwap?: (i: number) => void; sinCantidades?: boolean }) {
  const olla = r.cuchara, n0 = olla?.n ?? 0;
  return (<>
    <ul className="ing">
      {olla && <li className="olla"><span className="dot" /><span><b>Para toda la olla ({olla.personas} raciones)</b></span><span /><span /></li>}
      {r.items.map(([id, n]: [string, number], i: number) => {
        const f = M.byId(id);
        if (!f) return null;
        return (
          <li key={i}><span className={"dot d" + (f.m || "V")} /><span>{f.n}<small className="mac">{f.pizca ? "Poca cantidad, no cuenta" : f.libre ? "Libre" : <>{M.MACN[f.m] || f.m}: {M.fmt(n)} rac.{olla && i < n0 ? " en su parte" : ""}</>}{olla && i >= n0 ? " · aparte, para completar" : ""}{f.casa ? " · " + f.casa : ""}</small></span>
            <b>{cantidadDe(r, i, sinCantidades)}</b>
            {onSwap && !f.libre ? <button className="swap" type="button" onClick={() => onSwap(i)} aria-label={"Cambiar " + f.n}>⇄</button> : <span />}
          </li>
        );
      })}
      {r.veg?.length > 0 && <li><span className="dot dV" /><span>{r.src === "auto" ? "Verduras" : "Libre"}: {r.veg.join(", ")}</span><b>libre</b><span /></li>}
    </ul>
    {olla && <Reparto r={r} sinCantidades={sinCantidades} />}
  </>);
}

/** Plato completo (recetario, generador, ficha de receta). */
export function Plato({ r, onSwap }: { r: any; onSwap?: (i: number) => void }) {
  if (!r) return <p className="libre">Sin plato asignado</p>;
  return <>
    <div className="img">{M.dishEmoji(r)}</div>
    <h4>{r.name}</h4>
    <div className="pills"><span className="pill">{r.time || ""}</span>{r.src !== "recetario" && <span className="pill">Fácil</span>}{r.mod && <span className="pill ch">Cambiado</span>}</div>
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
  const [nuevo, setNuevo] = useState(false);
  const elegirOpcion = (o: any) => {
    if (modo === "split") {
      if (!p1) { setP1(o.items[0]); setQ(""); return; }
      elegir([p1, o.items[0]]);
      return;
    }
    elegir(o.items);
  };
  const lista = (os: any[], m: string) => {
    const a = os.filter((o) => !o.split), b = os.filter((o) => o.split);
    return <>
      {a.length ? <><p className="lbl">Mismo grupo</p>{a.map((o, j) => (
        <button key={j} className="opt" type="button" onClick={() => elegirOpcion(o)}><span>{o.label}{o.casa && !sinCantidades && <small className="mac">{o.casa}</small>}</span><b>{sinCantidades ? "" : o.q}</b></button>))}</>
        : <p className="sub">Sin resultados en los habituales</p>}
      <DeLaBase q={q} m={m} n={n} excl={excl} sinCantidades={sinCantidades} yaSalen={a.map((o) => o.label)} elegir={(x) => elegirOpcion({ items: [[x, n]] })} />
      {b.length > 0 && <><p className="lbl">Cambiar por dos alimentos</p>{b.map((o, j) => (
        <button key={j} className="opt" type="button" onClick={() => elegirOpcion(o)}><span>{o.label}</span><b>{sinCantidades ? "" : o.q}</b></button>))}</>}
    </>;
  };
  const buscador = (ph: string) => <input className="search" type="search" placeholder={ph} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoFocus />;
  let cuerpo: React.ReactNode;
  if (ks.length === 2 && !modo) {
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
      {buscador("Buscar alimento…")}{lista(M.eqGroup(k, n, q, excl), k)}
    </>;
  } else {
    const os = M.eqList(id, n, q, excl).filter((o: any) => modo !== "same" || !o.split);
    cuerpo = <>
      <p className="eyebrow">Cambiar ingrediente</p><h4>{f.n} · {sinCantidades ? M.fmt(n) + " rac." : M.amt(f, n)}</h4>
      <p className="sub">{M.MACN[f.m]}: {M.fmt(n)} rac. {sinCantidades ? "Cualquiera de estos cuenta igual." : "Mismo valor en raciones, gramos calculados con la base de datos."}</p>
      {buscador(`Buscar en ${M.F.filter((x: any) => x.m === f.m).length} alimentos…`)}{lista(os, f.m)}
      <button className="btn sm" type="button" onClick={() => setNuevo(true)}>＋ No lo encuentro: añadir un alimento</button>
      {aviso && <p className="sub" style={{ marginTop: 8 }}>{aviso}</p>}
    </>;
  }
  if (nuevo) cuerpo = <AlimentoPropio nombre={q} volver={() => setNuevo(false)} grupo={f.m} listo={(x) => elegir([[x, n]])} />;
  return <Hoja cerrar={cerrar}>{cuerpo}</Hoja>;
}

/** Más resultados, de la base completa (38.684 alimentos). Solo los del mismo grupo, sin lo que no puede tomar y dentro de rango. */
function DeLaBase({ q, m, n, excl, sinCantidades, yaSalen, elegir }: { q: string; m: string; n: number; excl?: string[]; sinCantidades?: boolean; yaSalen: string[]; elegir: (id: string) => void }) {
  const xs = useBusqueda(q, m as TipoAlimento, 40);
  const ya = new Set(yaSalen.map((x) => M.norm(x)));
  const os = xs.map((a) => ({ a, f: usarAlimento(a) })).filter(({ a, f }) => a.racion && !ya.has(M.norm(f.n)) && !M.excluido(f, excl) && M.fitsTope(f, n));
  if (!os.length) return null;
  return <><p className="lbl">De la base completa</p>{os.map(({ a, f }) => (
    <button key={a.id} className="opt" type="button" onClick={() => elegir(f.id)}><span>{f.n}{(a.marca || a.casera) && <small className="mac">{a.marca || a.casera}</small>}</span><b>{sinCantidades ? "" : M.amt(f, n)}</b></button>))}</>;
}

const numero = (t: string) => (t.trim() ? Number(t.replace(",", ".")) : 0);

/**
 * Alimento que no está en la base, con los datos de su etiqueta. Se clasifica con el criterio oficial: la verdura es
 * siempre libre. `grupo`: si se añade para cambiar un ingrediente, solo sirve si cuenta en el mismo grupo.
 */
export function AlimentoPropio({ nombre = "", grupo, listo, volver }: { nombre?: string; grupo?: string; listo: (id: string, a: AlimentoBase) => void; volver: () => void }) {
  const { empresaId } = useClientes();
  const [nom, setNom] = useState(nombre);
  const [unidad, setUnidad] = useState<Unidad>("g");
  const [verdura, setVerdura] = useState<boolean | null>(null);
  const [mac, setMac] = useState({ proteinas: "", hidratos: "", grasas: "" });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const datos = { nombre: nom, unidad, esVerdura: !!verdura, proteinas: numero(mac.proteinas), hidratos: numero(mac.hidratos), grasas: numero(mac.grasas) };
  const c = verdura === null || errorPropio(datos) ? null : clasificar(datos, unidad);
  const guardar = async () => {
    const e = verdura === null ? "Di si es una verdura u hortaliza." : errorPropio(datos);
    if (e) { setError(e); return; }
    setGuardando(true); setError("");
    try {
      const a = await guardarPropio(empresaId, datos), f = usarAlimento(a);
      if (grupo && f.m !== grupo) { setError(`Guardado en la base, pero no sirve para este cambio: cuenta como ${(M.MACN[f.m] || f.m).toLowerCase()} y aquí hace falta ${(M.MACN[grupo] || grupo).toLowerCase()}.`); setGuardando(false); return; }
      listo(f.id, a);
    } catch { setError("No se ha podido guardar. Prueba otra vez."); setGuardando(false); }
  };
  return (
    <div className="edp">
      <p className="eyebrow">Alimento nuevo</p>
      <label>Nombre<input type="text" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Por ejemplo: Pan de semillas (marca)" /></label>
      <p className="lbl">¿Es una verdura u hortaliza?</p>
      <div className="row">{([[true, "Sí"], [false, "No"]] as const).map(([v, l]) => <button key={l} type="button" className="chip" aria-pressed={verdura === v} onClick={() => setVerdura(v)}>{l}</button>)}</div>
      <p className="muted small">La patata, el boniato, el maíz, el aguacate, las aceitunas y las legumbres no cuentan como verdura.</p>
      <p className="lbl">Lo que pone la etiqueta</p>
      <div className="row">{([["g", "Por 100 g"], ["ml", "Por 100 ml"], ["ud", "Por unidad"]] as const).map(([v, l]) => <button key={v} type="button" className="chip" aria-pressed={unidad === v} onClick={() => setUnidad(v)}>{l}</button>)}</div>
      <div className="tres">{([["proteinas", "Proteínas"], ["hidratos", "Hidratos"], ["grasas", "Grasas"]] as const).map(([key, l]) => (
        <label key={key}>{l} (g)<input type="text" inputMode="decimal" value={mac[key]} onChange={(e) => setMac({ ...mac, [key]: e.target.value.replace(/[^\d.,]/g, "") })} /></label>))}</div>
      {c && <p className="sub">{c.tipo === "V" ? "Es libre: no gasta raciones." : `Cuenta como ${(M.MACN[c.tipo] || c.tipo).toLowerCase()}. 1 ración = ${M.fmt(c.racion!)} ${unidad === "ud" ? "ud" : unidad}.`}</p>}
      {error && <p className="veto" role="alert">{error}</p>}
      <div className="row"><button className="btn" type="button" onClick={volver}>Volver</button><button className="btn k" type="button" disabled={guardando} onClick={guardar}>Guardar alimento</button></div>
    </div>
  );
}
