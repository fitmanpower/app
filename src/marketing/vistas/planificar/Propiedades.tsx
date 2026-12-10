"use client";
// ⚙ Propiedades: pasos del proceso (solo administradores) y listas editables (ideas, estilos y CTA).
import { useState } from "react";
import { useMarketing } from "../../Contexto";
import { guardarEstados, guardarListas } from "../../datos/config";
import { ctasDe, estadoDe } from "../../logica/contenido";
import type { Listas } from "../../tipos";

export function Propiedades() {
  const { sesion, piezasListas } = useMarketing();
  return (
    <details className="props">
      <summary>⚙ Propiedades: pasos, ideas, estilos y CTA</summary>
      <h3>Pasos del proceso</h3>
      <p className="meta">El orden en que avanza cada pieza. Cambia nombres, añade o reordena pasos; si renombras uno, sus piezas se mueven solas.</p>
      <PasosCfg key={JSON.stringify(sesion.estados)} />
      <ListasCfg key={JSON.stringify(sesion.listas) + piezasListas} />
    </details>
  );
}

type Borrador = { n: string; todo: string; ayuda: string; orig: string | null };

function PasosCfg() {
  const { P, admin, lista, sesion, actualizarSesion } = useMarketing();
  const inicial = () => P.lista.map((e) => ({ n: e.n, todo: e.todo || "", ayuda: e.ayuda || "", orig: e.n }));
  const [b, setB] = useState<Borrador[]>(inicial);
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);
  const cuantas = (n: string) => lista.filter((p) => estadoDe(P, p) === n).length;

  if (!admin) return <><div className="flow">{P.pipe.join(" → ")}</div><p className="meta">Solo un administrador puede cambiar los pasos.</p></>;
  const ult = b.length - 1;
  const cambia = (i: number, c: Partial<Borrador>) => setB(b.map((x, j) => (j === i ? { ...x, ...c } : x)));
  const muevePaso = (i: number, d: number) => { const n = [...b]; [n[i], n[i + d]] = [n[i + d], n[i]]; setB(n); };
  function quita(i: number) {
    const e = b[i], n = e.orig ? cuantas(e.orig) : 0;
    if (n) { setMsg(`«${e.orig}» tiene ${n} piezas: muévelas a otro paso antes de quitarlo.`); return; }
    setB(b.filter((_, j) => j !== i));
  }
  async function guardar() {
    const L = b.map((e) => ({ ...e, n: e.n.trim(), todo: e.todo.trim() })), nombres = L.map((e) => e.n);
    if (nombres.some((n) => !n)) return setMsg("Hay un paso sin nombre.");
    if (new Set(nombres.map((n) => n.toLowerCase())).size !== nombres.length) return setMsg("Hay dos pasos con el mismo nombre.");
    if (nombres.some((n) => ["reutilizar", "descartado"].includes(n.toLowerCase()))) return setMsg("«Reutilizar» y «Descartado» ya existen aparte.");
    const ren: Record<string, string> = {};
    L.forEach((e) => { if (e.orig && e.orig !== e.n) ren[e.orig] = e.n; });
    const nuevos = L.map((e, k) => ({ n: e.n, todo: k < L.length - 1 ? e.todo : "", ayuda: e.ayuda }));
    setGuardando(true); setMsg("Guardando…");
    try { await guardarEstados(sesion.empresaId, nuevos, ren); actualizarSesion({ estados: nuevos }); setB(nuevos.map((e) => ({ ...e, orig: e.n }))); setMsg("Guardado."); }
    catch (e) { setMsg("No se pudo guardar: " + (e as Error).message); }
    setGuardando(false);
  }

  return (
    <>
      <div className="ecfg">
        {b.map((e, i) => {
          const fijo = i === ult;
          return (
            <div className="erow" key={i}>
              <span className="enum">{i + 1}</span>
              <input value={e.n} readOnly={fijo} title={fijo ? "Publicado siempre es el último paso: lo usa la conexión con Instagram" : undefined}
                aria-label={`Nombre del paso ${i + 1}`} placeholder="Nombre del paso" onChange={(ev) => cambia(i, { n: ev.target.value })} />
              <input value={e.todo} readOnly={fijo} placeholder={fijo ? "—" : "Qué toca hacer después"} aria-label="Qué toca hacer" onChange={(ev) => cambia(i, { todo: ev.target.value })} />
              <span className="eact">
                {fijo ? <span className="meta">fijo</span> : <>
                  <button type="button" className="ib" disabled={i === 0} title="Subir" onClick={() => muevePaso(i, -1)}>↑</button>
                  <button type="button" className="ib" disabled={i >= ult - 1} title="Bajar" onClick={() => muevePaso(i, 1)}>↓</button>
                  <button type="button" className="ib" title={"Quitar" + (e.orig && cuantas(e.orig) ? ` (tiene ${cuantas(e.orig)} piezas)` : "")} onClick={() => quita(i)}>✕</button>
                </>}
              </span>
            </div>
          );
        })}
      </div>
      <div className="bar">
        <button className="btn" type="button" onClick={() => setB([...b.slice(0, ult), { n: "", todo: "", ayuda: "", orig: null }, b[ult]])}>+ Añadir paso</button>
        <button className="btn primary" type="button" disabled={guardando} onClick={guardar}>Guardar pasos</button>
        <button className="btn ghost" type="button" onClick={() => { setB(inicial()); setMsg(""); }}>Descartar cambios</button>
        <span className="meta">{msg}</span>
      </div>
    </>
  );
}

const CFG = [
  ["ideas", "Ideas ganadoras", "El mensaje del vídeo. Si renombras una, sus piezas cambian solas."],
  ["estilos", "Ganchos (formato)", "Cómo está hecho: POV, pantalla verde, pantalla dividida, vlog…"],
  ["ctas", "CTA", "Palabras clave que pides en el vídeo."],
] as const;
type Clave = (typeof CFG)[number][0];
type Item = { v: string; o: string };

function ListasCfg() {
  const { L, lista, editor, sesion, actualizarSesion } = useMarketing();
  const inicial = () => ({
    ideas: L.ideas.map((v) => ({ v, o: v })), estilos: L.estilos.map((v) => ({ v, o: v })), ctas: ctasDe(L, lista).map((v) => ({ v, o: v })),
  });
  const [b, setB] = useState<Record<Clave, Item[]>>(inicial);
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);
  const set = (k: Clave, items: Item[]) => setB({ ...b, [k]: items });

  async function guardar() {
    const out = {} as Record<Clave, string[]>, ren: Record<Clave, Record<string, string>> = { ideas: {}, estilos: {}, ctas: {} };
    for (const [k] of CFG) {
      const vistos = new Set<string>();
      out[k] = [];
      for (const x of b[k]) {
        let v = x.v.trim();
        if (k === "ctas") v = v.toUpperCase();
        if (!v || vistos.has(v)) continue;
        vistos.add(v); out[k].push(v);
        if (x.o && x.o !== v) ren[k][x.o] = v;
      }
    }
    if (!out.ideas.length) { setMsg("Deja al menos una idea."); return; }
    const nuevas: Listas = { ...sesion.listas, ...out };
    setGuardando(true); setMsg("Guardando…");
    try { await guardarListas(sesion.empresaId, nuevas, ren); actualizarSesion({ listas: nuevas }); setB({ ideas: out.ideas.map((v) => ({ v, o: v })), estilos: out.estilos.map((v) => ({ v, o: v })), ctas: out.ctas.map((v) => ({ v, o: v })) }); setMsg("Guardado."); }
    catch (e) { setMsg("No se pudo guardar: " + (e as Error).message); }
    setGuardando(false);
  }

  return (
    <>
      <div className="lcols">
        {CFG.map(([k, t, h]) => (
          <div className="lcol" key={k}>
            <h3>{t}</h3><p className="meta">{h}</p>
            {b[k].map((x, i) => (
              <div className="lrow" key={i}>
                {k === "ideas" && <i style={{ background: `var(--i${i % 10})` }} />}
                <input value={x.v} disabled={!editor} onChange={(e) => set(k, b[k].map((y, j) => (j === i ? { ...y, v: e.target.value } : y)))} />
                {editor && <button type="button" className="x" aria-label="Quitar" onClick={() => set(k, b[k].filter((_, j) => j !== i))}>✕</button>}
              </div>
            ))}
            {editor && <button type="button" className="addslot" onClick={() => set(k, [...b[k], { v: "", o: "" }])}>+ Añadir</button>}
          </div>
        ))}
      </div>
      {editor && (
        <div className="bar" style={{ marginTop: 10 }}>
          <button className="btn primary" type="button" disabled={guardando} onClick={guardar}>Guardar listas</button>
          <span className="meta" aria-live="polite">{msg}</span>
        </div>
      )}
    </>
  );
}
