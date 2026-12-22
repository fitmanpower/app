"use client";
// Segmentos: grupos que se calculan solos a partir de condiciones.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMarketing } from "@/marketing/Contexto";
import { crearCampana, nf } from "./datos";
import { borrarSegmento, guardarSegmento, leerCatalogo, leerSegmentos, verSegmento, type Segmento, type VistaSegmento } from "./datosSecuencias";
import { EditorReglas } from "./EditorReglas";
import { CATALOGO_VACIO, describir, incompleta, type Catalogo, type Reglas } from "./reglas";

const EJEMPLOS: { nombre: string; reglas: Reglas }[] = [
  { nombre: "Los que más te leen", reglas: { modo: "todas", reglas: [{ c: "clic", op: "si", dias: 30 }] } },
  { nombre: "Interesados sin llamada", reglas: { modo: "todas", reglas: [{ c: "clic", op: "si", dias: 60 }, { c: "cita", op: "no" }, { c: "clienta", op: "no" }] } },
  { nombre: "Nuevos de este mes", reglas: { modo: "todas", reglas: [{ c: "alta", op: "si", dias: 30 }] } },
  { nombre: "Clientes", reglas: { modo: "todas", reglas: [{ c: "clienta", op: "si" }] } },
  { nombre: "No abren", reglas: { modo: "todas", reglas: [{ c: "sin_abrir", op: "si", n: 5 }] } },
];

export function Segmentos() {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId, router = useRouter();
  const [lista, setLista] = useState<Segmento[] | null>(null);
  const [n, setN] = useState<Record<string, number>>({});
  const [cat, setCat] = useState<Catalogo>(CATALOGO_VACIO);
  const [ed, setEd] = useState<{ id?: string; nombre: string; reglas: Reglas } | null>(null);
  const leer = useCallback(async () => {
    try {
      const l = await leerSegmentos(eid); setLista(l);
      await Promise.all(l.map((s) => verSegmento(eid, s.reglas).then((v) => setN((x) => ({ ...x, [s.id]: v.activos })), () => undefined)));
    } catch (e) { setLista((l) => l ?? []); aviso((e as Error).message); }
  }, [eid, aviso]);
  useEffect(() => { void Promise.resolve().then(leer); void leerCatalogo(eid).then(setCat, () => undefined); }, [eid, leer]);
  if (!lista) return <p className="em-mut">Cargando…</p>;
  if (ed) return <Editor key={ed.id ?? "nuevo"} ini={ed} cat={cat} cerrar={() => setEd(null)} alGuardar={async () => { setEd(null); await leer(); aviso("Segmento guardado"); }} />;
  return <section>
    <p className="em-mut">Un segmento es un grupo que se actualiza solo: «los que hicieron clic este mes y no han reservado llamada». Úsalo en una newsletter o para empezar una secuencia.</p>
    {editor && <button type="button" className="btn primary" onClick={() => setEd({ nombre: "", reglas: { modo: "todas", reglas: [{ c: "abrio", op: "si", dias: 30 }] } })}>+ Nuevo segmento</button>}
    {!lista.length ? editor && <div className="em-caja"><h2>O empieza por uno de estos</h2><div className="em-plantillas">{EJEMPLOS.map((e) => <button key={e.nombre} type="button" onClick={() => setEd(structuredClone(e))}><b>{e.nombre}</b><span>{describir(e.reglas, cat)}</span></button>)}</div></div>
      : <div className="em-scroll"><table className="em-tabla"><thead><tr><th>Segmento</th><th>Personas</th><th /></tr></thead><tbody>{lista.map((s) => <tr key={s.id}>
        <td><b>{s.nombre}</b><small>{describir(s.reglas, cat)}</small></td><td>{n[s.id] === undefined ? "…" : nf(n[s.id])}</td>
        <td>{editor && <span className="em-acc">
          <button type="button" className="btn mini" onClick={async () => { try { router.push(`/emails/${await crearCampana(eid, { nombre: `Para ${s.nombre}`, segmento_id: s.id })}`); } catch (e) { aviso((e as Error).message); } }}>Escribirles</button>
          <button type="button" className="btn mini ghost" onClick={() => setEd(s)}>Editar</button>
          <button type="button" className="btn mini ghost" onClick={async () => { if (!window.confirm(`¿Borrar el segmento «${s.nombre}»? Los contactos no se tocan.`)) return; try { await borrarSegmento(s.id); await leer(); } catch (e) { aviso((e as Error).message); } }}>Borrar</button></span>}</td>
      </tr>)}</tbody></table></div>}
  </section>;
}

function Editor({ ini, cat, cerrar, alGuardar }: { ini: { id?: string; nombre: string; reglas: Reglas }; cat: Catalogo; cerrar: () => void; alGuardar: () => Promise<void> }) {
  const { sesion, aviso } = useMarketing();
  const [nombre, setNombre] = useState(ini.nombre);
  const [rs, setRs] = useState(ini.reglas);
  const [v, setV] = useState<VistaSegmento | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const mal = rs.reglas.some(incompleta);
  useEffect(() => {
    if (mal) return;
    let vivo = true;
    const t = setTimeout(() => verSegmento(sesion.empresaId, rs).then((x) => { if (vivo) setV(x); }, (e) => { if (vivo) aviso((e as Error).message); }), 400);
    return () => { vivo = false; clearTimeout(t); };
  }, [rs, mal, sesion.empresaId, aviso]);
  return <div className="em-caja">
    <label>Nombre del segmento<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Interesados sin llamada" autoFocus /></label>
    <EditorReglas rs={rs} cambiar={setRs} cat={cat} vacio="Sin condiciones entran todos los contactos." />
    <div className="em-kpis"><div><b>{mal || !v ? "…" : nf(v.activos)}</b><small>personas a las que se puede escribir</small></div></div>
    {!mal && v && v.ejemplos.length > 0 && <p className="em-mut">Por ejemplo: {v.ejemplos.slice(0, 5).map((x) => x.nombre || x.email).join(", ")}</p>}
    <div className="em-fila">
      <button type="button" className="btn primary" disabled={!nombre.trim() || mal || ocupado} onClick={async () => { setOcupado(true); try { await guardarSegmento(sesion.empresaId, { id: ini.id, nombre, reglas: rs }); await alGuardar(); } catch (e) { aviso((e as Error).message); setOcupado(false); } }}>Guardar segmento</button>
      <button type="button" className="btn ghost" onClick={cerrar}>Cancelar</button></div>
  </div>;
}
