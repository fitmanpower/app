"use client";
// Puestos (Configuración › Usuarios › Puestos): qué ve y qué edita cada uno, en qué trabaja y qué números de WhatsApp de la empresa usa.
// Quien tenga el puesto lo hereda todo; al cambiar el puesto, cambia para todas sus personas. Lo aplica la base de datos (20270214_mkt_puestos_permisos.sql).
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useMarketing } from "@/marketing/Contexto";
import { APARTADOS, FUNCIONES_PUESTO, GRUPOS, PUESTOS, conPermiso, permisoEn, resumenPuesto, slugPuesto, type Permiso, type Puesto } from "./permisos";
import { borrarPuesto, guardarNumerosPuesto, guardarPuesto } from "./puestos";
import "./puestos.css";

type Numero = { numero: string; nombre: string | null; telefono: string | null; equipo_id: string | null; puestos: string[] };
const EN_BLANCO: Puesto = { k: "", t: "", nivel: "lector", apartados: ["mi_agenda"], edita: [], funcion: null, revisa: false };
const OPCIONES: [Permiso, string][] = [["no", "No"], ["ver", "Ver"], ["editar", "Editar"]];

export function VistaPuestos({ puestos, usados, alCambiar }: { puestos: Puesto[]; usados: string[]; alCambiar: (p: Puesto[]) => void }) {
  const { sesion, aviso } = useMarketing(), eid = sesion.empresaId;
  const [ed, setEd] = useState<Puesto | null>(null);
  const [numeros, setNumeros] = useState<Numero[]>([]);
  const leer = useCallback(() => Promise.resolve(supabase().rpc("mkt_wa_numeros_panel", { eid })).then(({ data }) => setNumeros(((data ?? []) as Numero[]).filter((n) => !n.equipo_id)), () => {}), [eid]);
  useEffect(() => { void leer(); }, [leer]);

  const guardar = async (p: Puesto, nums: string[]) => {
    const x = await guardarPuesto(eid, { ...p, k: p.k || slugPuesto(p.t, puestos.map((y) => y.k)), orden: p.orden ?? puestos.length });
    alCambiar(p.id ? puestos.map((y) => (y.id === x.id ? x : y)) : [...puestos, x]);
    const antes = numeros.filter((n) => n.puestos.includes(x.k)).map((n) => n.numero);
    if (x.nivel !== "admin" && (antes.length !== nums.length || antes.some((n) => !nums.includes(n)))) {
      try { await guardarNumerosPuesto(eid, x.k, nums); await leer(); }
      catch (e) { setEd(null); return aviso("Puesto guardado, pero no sus números de WhatsApp: " + (e as Error).message); }
    }
    setEd(null); aviso("Puesto guardado");
  };
  const quitar = async (p: Puesto) => {
    if (!p.id || !window.confirm(`¿Borrar el puesto «${p.t}»?`)) return;
    await borrarPuesto(p.id);
    alCambiar(puestos.filter((x) => x.id !== p.id)); setEd(null); aviso("Puesto borrado");
  };
  const personas = (k: string) => usados.filter((u) => u === k).length;

  return (
    <div className="usr-sec">
      <div className="pu-cab">
        <p className="meta">Cada persona hereda todo lo de su puesto. Si cambias el puesto, cambia para todas las que lo tienen.</p>
        <button type="button" className="gl-nuevo" onClick={() => setEd(EN_BLANCO)}>+ Crear puesto</button>
      </div>
      <div className="pu-lista">
        {puestos.map((p) => {
          const r = resumenPuesto(p), n = personas(p.k);
          return (
            <button key={p.k} type="button" className="pu-fila" onClick={() => setEd(p)}>
              <b>{p.t}</b>
              <span className="pu-res">{r.edita && <span><small>Edita</small>{r.edita}</span>}{r.ve && <span><small>Ve</small>{r.ve}</span>}</span>
              <span className="pu-n">{n === 1 ? "1 persona" : n ? `${n} personas` : "Sin personas"}</span>
            </button>
          );
        })}
      </div>
      {ed && <Editar key={ed.id ?? "nuevo"} inicial={ed} puestos={puestos} numeros={numeros} personas={ed.k ? personas(ed.k) : 0} guardar={guardar} quitar={quitar} cerrar={() => setEd(null)} />}
    </div>
  );
}

function Editar({ inicial, puestos, numeros, personas, guardar, quitar, cerrar }: {
  inicial: Puesto; puestos: Puesto[]; numeros: Numero[]; personas: number; guardar: (p: Puesto, nums: string[]) => Promise<void>; quitar: (p: Puesto) => Promise<void>; cerrar: () => void;
}) {
  const nuevo = !inicial.k, esAdmin = inicial.k === "admin";
  const numerosDe = (k: string) => numeros.filter((n) => k && n.puestos.includes(k)).map((n) => n.numero);
  const [p, setP] = useState(inicial);
  const [desde, setDesde] = useState("");
  const [nums, setNums] = useState(() => numerosDe(inicial.k));
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const caja = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = caja.current; if (d && !d.open) d.showModal(); }, []);

  const admin = p.nivel === "admin", serie = PUESTOS.find((x) => x.k === inicial.k);
  /** Copia los permisos de otro puesto, sin su nombre. */
  const copiar = (o: Puesto, k: string) => { setDesde(k); setP({ ...p, nivel: o.nivel, apartados: o.apartados, edita: o.edita, funcion: o.funcion, revisa: false }); setNums(numerosDe(k)); };
  const hacer = async (f: () => Promise<void>) => { setOcupado(true); setError(""); try { await f(); } catch (e) { setError((e as Error).message); setOcupado(false); } };

  return (
    <dialog ref={caja} className="pu-ed" aria-label={nuevo ? "Nuevo puesto" : inicial.t} onClose={cerrar} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <form onSubmit={(e) => { e.preventDefault(); if (!ocupado && p.t.trim()) void hacer(() => guardar(p, nums)); }}>
        <header><h2>{nuevo ? "Nuevo puesto" : inicial.t}</h2>
          {personas > 0 && <p className="meta">Los cambios se aplican a {personas === 1 ? "la persona que lo tiene" : `las ${personas} personas que lo tienen`}.</p>}</header>
        <label className="pu-campo">Nombre<input value={p.t} maxLength={60} onChange={(e) => setP({ ...p, t: e.target.value })} placeholder="Por ejemplo: Setter junior" /></label>
        {nuevo && <fieldset><legend>Partir de</legend>
          <div className="pu-chips">
            <button type="button" className={desde ? "" : "on"} onClick={() => copiar(EN_BLANCO, "")}>En blanco</button>
            {puestos.filter((x) => x.k !== "admin").map((x) => <button key={x.k} type="button" className={desde === x.k ? "on" : ""} onClick={() => copiar(x, x.k)}>{x.t}</button>)}
          </div></fieldset>}

        {esAdmin ? <p className="meta">El administrador ve y cambia todo, también usuarios, conexiones y números de WhatsApp. No se puede limitar.</p> : <>
          <fieldset><legend>Trabaja como</legend>
            <div className="pu-chips">
              {FUNCIONES_PUESTO.map((f) => <button key={f.k} type="button" className={p.funcion === f.k ? "on" : ""} onClick={() => setP({ ...p, funcion: f.k })}>{f.t}</button>)}
              <button type="button" className={p.funcion ? "" : "on"} onClick={() => setP({ ...p, funcion: null })}>Otra cosa</button>
            </div>
            <p className="meta">{FUNCIONES_PUESTO.find((f) => f.k === p.funcion)?.d ?? "No sale en las listas de setters, closers ni coaches."}</p>
            {p.funcion === "closer" && <label className="pu-ck"><input type="checkbox" checked={p.revisa} onChange={(e) => setP({ ...p, revisa: e.target.checked })} />Le llegan las llamadas que los closers mandan a revisar</label>}
          </fieldset>

          <fieldset><legend>Permisos</legend>
            <label className="pu-ck"><input type="checkbox" checked={admin} onChange={(e) => setP(e.target.checked ? { ...p, nivel: "admin" } : { ...p, nivel: p.edita.length ? "editor" : "lector" })} />Es administrador: ve y cambia todo, también usuarios y conexiones</label>
            {!admin && <div className="pu-grupos">{GRUPOS.map((g) => {
              const as = APARTADOS.filter((a) => a.g === g), n = as.filter((a) => permisoEn(p, a.k) !== "no").length;
              return (
                <details key={g} open={permisosAbiertos(inicial, g)}>
                  <summary>{g}<small>{n ? `${n} de ${as.length}` : "Ninguno"}</small></summary>
                  {as.map((a) => {
                    const v = permisoEn(p, a.k), ops: [Permiso, string][] = a.uso ? [["no", "No"], ["ver", "Sí"]] : OPCIONES;
                    return (
                      <div key={a.k} className="pu-ap"><span id={`pu-${a.k}`}>{a.t}</span>
                        <span className="pu-seg" role="radiogroup" aria-labelledby={`pu-${a.k}`}>{ops.map(([k, t]) => {
                          const on = v === k || (!!a.uso && k === "ver" && v === "editar");
                          return <label key={k} className={on ? "on" : ""}><input type="radio" name={`pu-${a.k}`} checked={on} onChange={() => setP(conPermiso(p, a.k, k))} />{t}</label>;
                        })}</span></div>
                    );
                  })}
                </details>
              );
            })}</div>}
          </fieldset>

          {!admin && numeros.length > 0 && <fieldset><legend>Números de WhatsApp de la empresa</legend>
            <p className="meta">Lee sus chats y escribe desde ellos, en los apartados que tenga arriba. El suyo personal lo conecta cada uno en Mi agenda.</p>
            {numeros.map((n) => <label key={n.numero} className="pu-ck"><input type="checkbox" checked={nums.includes(n.numero)}
              onChange={(e) => setNums(e.target.checked ? [...nums, n.numero] : nums.filter((x) => x !== n.numero))} />{[n.nombre, n.telefono].filter(Boolean).join(" · ") || "Número sin nombre"}</label>)}
          </fieldset>}
        </>}

        {error && <p className="con-mal" role="alert">{error}</p>}
        <footer>
          {inicial.id && !esAdmin && <button type="button" className="btn ghost" disabled={ocupado || personas > 0} title={personas ? "Cambia antes el puesto de sus personas" : undefined} onClick={() => void hacer(async () => { await quitar(inicial); setOcupado(false); })}>Borrar</button>}
          {serie && !esAdmin && <button type="button" className="btn ghost" onClick={() => setP({ ...serie, id: p.id, orden: p.orden, t: p.t })}>Volver a lo preconfigurado</button>}
          <span />
          <button type="button" className="btn" onClick={() => caja.current?.close()}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={ocupado || !p.t.trim()}>{ocupado ? "Guardando…" : "Guardar"}</button>
        </footer>
      </form>
    </dialog>
  );
}
/** Al abrir, desplegados los grupos en los que ya puede algo (en uno nuevo, el primero). */
const permisosAbiertos = (p: Puesto, g: string) => APARTADOS.some((a) => a.g === g && permisoEn(p, a.k) === "editar") || (!p.k && g === GRUPOS[0]);
