"use client";
// «Cuellos de botella» de una edición del embudo: semáforo por paso frente a las ediciones anteriores,
// impacto de llevar cada paso a su objetivo y plan de acción editable.
// PanelCuellos lee y guarda en Supabase; CuellosBotella solo pinta (recibe datos y funciones de guardado).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "../../Contexto";
import {
  aEdicionCB, analizar, c1PorLead, impacto, PASOS, ticketMedio, valorPaso,
  type EdicionCB, type PasoId, type ResultadoPaso,
} from "../../embudos/cuellosBotella";
import { borrarAccion, guardarAccion, guardarObjetivo, leerAcciones, leerObjetivos, type AccionEmbudo, type EstadoAccion } from "../../embudos/datos";
import type { Edicion, Embudo } from "../../embudos/logica";
import { DIAGNOSTICO_DIC_2026, OBJETIVOS_EJEMPLO, PLAN_ENE_2027 } from "../../embudos/semillaCuellos";

// ───────────── Contenedor: datos de Supabase ─────────────
export function PanelCuellos({ emb, eds, edId, editor, onElegir }: {
  emb: Embudo; eds: Edicion[]; edId: string | null; editor: boolean; onElegir: (id: string) => void;
}) {
  const { aviso } = useMarketing();
  const [acciones, setAcciones] = useState<AccionEmbudo[] | null>(null);
  const [objetivos, setObjetivos] = useState<Partial<Record<PasoId, number>>>({});
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    Promise.all([leerAcciones(emb.id), leerObjetivos(emb.id)]).then(([a, o]) => { if (vivo) { setAcciones(a); setObjetivos(o); } },
      (e) => { if (vivo) setError(String(e.message ?? e)); });
    return () => { vivo = false; };
  }, [emb.id]);

  const ediciones = useMemo(() => eds.map((e) => aEdicionCB(e, emb.metricas)), [eds, emb.metricas]);
  // Por defecto, la última edición con fecha (la más reciente).
  const porDefecto = useMemo(() => [...ediciones].filter((e) => e.fecha_clave !== "9999-12-31").sort((a, b) => b.fecha_clave.localeCompare(a.fecha_clave))[0] ?? ediciones[0], [ediciones]);
  const edicion = ediciones.find((e) => e.id === edId) ?? porDefecto;

  const onAccion = useCallback(async (a: AccionEmbudo) => {
    try {
      const g = await guardarAccion(emb.empresa_id, emb.id, a);
      setAcciones((l) => a.id ? (l ?? []).map((x) => (x.id === a.id ? g : x)) : [...(l ?? []), g]);
    } catch (e) { aviso("No se pudo guardar la acción: " + (e as Error).message); }
  }, [emb.empresa_id, emb.id, aviso]);
  const onBorrar = useCallback(async (id: string) => {
    try { await borrarAccion(id); setAcciones((l) => (l ?? []).filter((x) => x.id !== id)); }
    catch (e) { aviso("No se pudo borrar: " + (e as Error).message); }
  }, [aviso]);
  const onObjetivo = useCallback(async (paso: PasoId, v: number | null) => {
    const antes = objetivos;
    setObjetivos((o) => { const n = { ...o }; if (v == null) delete n[paso]; else n[paso] = v; return n; });
    try { await guardarObjetivo(emb.empresa_id, emb.id, paso, v); }
    catch (e) { setObjetivos(antes); aviso("No se pudo guardar el objetivo: " + (e as Error).message); }
  }, [emb.empresa_id, emb.id, objetivos, aviso]);

  if (error) return <div className="empty">No se pudo cargar el plan de acción: {error}<br /><small>¿Está aplicada la migración de «Cuellos de botella»?</small></div>;
  if (!edicion) return <div className="empty">Aún no hay ninguna edición.</div>;
  if (!acciones) return <div className="empty">Cargando…</div>;
  return (
    <CuellosBotella edicion={edicion} ediciones={ediciones} acciones={acciones} objetivos={objetivos} editor={editor}
      onElegir={onElegir} guardarAccion={onAccion} borrarAccion={onBorrar} guardarObjetivo={onObjetivo} />
  );
}

// ───────────── Pantalla ─────────────
export interface PropsCuellos {
  edicion: EdicionCB;
  /** todas las ediciones del embudo (incluida la actual); las NO VERIFICADO no cuentan para la media */
  ediciones: EdicionCB[];
  acciones: AccionEmbudo[];
  objetivos: Partial<Record<PasoId, number>>;
  editor: boolean;
  onElegir: (id: string) => void;
  guardarAccion: (a: AccionEmbudo) => Promise<void>;
  borrarAccion: (id: string) => Promise<void>;
  guardarObjetivo: (paso: PasoId, objetivo: number | null) => Promise<void>;
}

const CLASE = { verde: "verde", amarillo: "ambar", rojo: "rojo", gris: "" } as const;
const TXT_COLOR = { verde: "Bien", amarillo: "Algo peor", rojo: "Cuello de botella", gris: "Sin dato" } as const;
const ESTADOS: Record<EstadoAccion, string> = { pendiente: "Pendiente", en_curso: "En curso", hecha: "Hecha", descartada: "Descartada" };
const nf = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 });
const fmtPaso = (id: PasoId, x: number | null) => x == null ? "—" : id === "cpm"
  ? x.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"
  : (x * 100).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " %";
const fmtN = (x: number | null | undefined) => x == null || !Number.isFinite(x) ? "—" : nf.format(Math.round(x));
const fmtRoas = (x: number | null) => x == null ? "—" : x.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "x";
const masN = (x: number | null, base: number | null) => x == null || base == null || Math.round(x) === Math.round(base) ? null : (x > base ? "+" : "") + nf.format(Math.round(x - base));

export function CuellosBotella(p: PropsCuellos) {
  const [ventana, setVentana] = useState(6);
  const anteriores = useMemo(() => p.ediciones.filter((e) => e.id !== p.edicion.id), [p.ediciones, p.edicion.id]);
  const { pasos, refs } = useMemo(() => analizar(p.edicion, anteriores, { ventana, objetivos: p.objetivos }), [p.edicion, anteriores, ventana, p.objetivos]);
  const ticket = useMemo(() => ticketMedio(anteriores.filter((e) => e.fecha_clave < p.edicion.fecha_clave)), [anteriores, p.edicion.fecha_clave]);
  const im = useMemo(() => impacto(p.edicion, pasos, { ticket }), [p.edicion, pasos, ticket]);
  const arrastres = pasos.filter((r) => r.arrastreDe);
  const [cargando, setCargando] = useState(false);
  const cargarObjetivos = async () => {
    setCargando(true);
    try { for (const [k, v] of Object.entries(OBJETIVOS_EJEMPLO)) await p.guardarObjetivo(k as PasoId, v!); } finally { setCargando(false); }
  };
  const orden = useMemo(() => [...p.ediciones].sort((a, b) => b.fecha_clave.localeCompare(a.fecha_clave)), [p.ediciones]);

  return (
    <div className="cb">
      <div className="bar">
        <h2 style={{ margin: 0 }}>🚦 Cuellos de botella</h2>
        <select value={p.edicion.id} onChange={(e) => p.onElegir(e.target.value)} aria-label="Edición">
          {orden.map((e) => <option key={e.id} value={e.id}>{e.nombre}{e.noVerificado ? " (no verificado)" : ""}</option>)}
        </select>
        <span className="sp" />
        <label className="ck">Comparar con las
          <select value={ventana} onChange={(e) => setVentana(Number(e.target.value))}>{[3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          ediciones anteriores</label>
      </div>
      {p.edicion.noVerificado && <p className="cb-aviso">Esta edición tiene datos NO VERIFICADOS (solo de la hoja). Úsala con cuidado.</p>}
      <p className="sub">
        Cada paso se compara con la media y con el mejor de {refs.length ? <>las {refs.length} ediciones anteriores verificadas ({refs.join(", ")})</> : "las ediciones anteriores (aún no hay ninguna verificada)"}.
        {" "}<span className="pill good">Verde</span> igual o mejor que la media · <span className="pill warn">Ámbar</span> hasta un 10 % peor · <span className="pill bad">Rojo</span> más de un 10 % peor · gris sin dato.
      </p>

      <div className="ctw">
        <table className="emb-tab cb-tab">
          <thead><tr>
            <th className="nm">Paso</th><th>Esta edición</th><th>Media</th><th>Mejor</th><th>Objetivo</th><th>Si arreglas solo esto</th>
          </tr></thead>
          <tbody>
            {pasos.map((r) => <FilaPaso key={r.paso.id} r={r} editor={p.editor} guardarObjetivo={p.guardarObjetivo} />)}
            <tr>
              <td className="nm">Van a la Clase 1 por cada registro<small>informativo: no entra en la cadena</small></td>
              <td className="v">{fmtPaso("optin", c1PorLead(p.edicion.valores))}</td><td colSpan={4} />
            </tr>
          </tbody>
        </table>
      </div>
      {arrastres.length > 0 && <p className="meta">Edición sin cerrar: {arrastres.map((r) => r.paso.nombre.toLowerCase() + " se toma de " + r.arrastreDe).join("; ")} (en gris, sin color).</p>}
      {pasos.find((r) => r.paso.id === "cpm")?.actual == null && <p className="meta">CPM en gris: faltan las impresiones de Meta en esta edición. Se leen solas en la próxima actualización del embudo.</p>}
      <div className="bar">
        {Object.keys(p.objetivos).length === 0
          ? <span className="meta">Sin objetivos propios: se usa la media de cada paso. Escribe el tuyo en la columna «Objetivo».</span>
          : <span className="meta">Los pasos sin objetivo propio usan la media.</span>}
        {p.editor && <button className="btn" type="button" disabled={cargando} onClick={cargarObjetivos}>🎯 Cargar los objetivos del 15/12</button>}
      </div>

      <h2>🔢 Impacto con el mismo gasto ({fmtN(Number(p.edicion.valores.inversion))} €)</h2>
      <div className="ctw">
        <table className="emb-tab cb-tab">
          <thead><tr>{["Escenario", "Visitas", "Registros", "Grupo WA", "Clase 1", "Clase 2", "Clase 3", "Agendas", "Ventas", "ROAS"].map((h, i) => <th key={h} className={i === 0 ? "nm" : undefined}>{h}</th>)}</tr></thead>
          <tbody>
            <FilaEsc nombre="Ahora" o={im.base} />
            {im.porPaso.map((x) => <FilaEsc key={x.paso.id} nombre={"Arreglar: " + x.paso.nombre.toLowerCase()} sub={"+" + Math.round((x.factor - 1) * 100) + " % en ese paso"} o={x} base={im.base} />)}
            <FilaEsc nombre="✅ Arreglarlos todos" o={im.todos} base={im.base} fuerte />
          </tbody>
        </table>
      </div>
      <p className="meta">Estimaciones: cada paso se lleva a su objetivo sin tocar los demás, con el mismo gasto. ROAS = contratado ÷ inversión; ticket de la edición o, si aún no tiene ventas, la media de las anteriores ({fmtN(ticket ?? null)} €).</p>

      <PlanAccion {...p} />
    </div>
  );
}

function FilaPaso({ r, editor, guardarObjetivo }: { r: ResultadoPaso; editor: boolean; guardarObjetivo: PropsCuellos["guardarObjetivo"] }) {
  const id = r.paso.id;
  const escala = id === "cpm" ? 1 : 100;
  const aTxt = (x: number | null) => x == null ? "" : String(+(x * escala).toFixed(2)).replace(".", ",");
  const [txt, setTxt] = useState(r.objetivoManual ? aTxt(r.objetivo) : "");
  // Si el objetivo cambia desde fuera (botón «Cargar los objetivos del 15/12»), se actualiza la casilla.
  const [visto, setVisto] = useState(r.objetivoManual ? r.objetivo : null);
  const ahora = r.objetivoManual ? r.objetivo : null;
  if (ahora !== visto) { setVisto(ahora); setTxt(aTxt(ahora)); }
  const guardar = () => {
    const n = txt.trim() === "" ? null : Number(txt.replace(",", ".")) / escala;
    if (n !== null && !Number.isFinite(n)) return;
    if (n === ahora || (n != null && ahora != null && Math.abs(n - ahora) < 1e-9)) return;
    guardarObjetivo(id, n);
  };
  const gana = r.factor > 1.0001
    ? (id === "cierre" || id === "agenda" ? "×" + r.factor.toLocaleString("es-ES", { maximumFractionDigits: 2 }) + " " + (id === "cierre" ? "ventas" : "agendas") : "+" + Math.round((r.factor - 1) * 100) + " %")
    : null;
  return (
    <tr>
      <td className="nm"><span className={"cb-dot " + r.color} title={TXT_COLOR[r.color]} aria-label={TXT_COLOR[r.color]} />{r.paso.nombre}<small>{r.paso.formula}</small></td>
      <td className={"v " + CLASE[r.color]}><b>{fmtPaso(id, r.actual)}</b>{r.arrastreDe && <small>de {r.arrastreDe}</small>}</td>
      <td className="v">{fmtPaso(id, r.media)}{r.nRef > 0 && <small>{r.nRef} ediciones</small>}</td>
      <td className="v">{fmtPaso(id, r.mejorValor)}{r.mejorEdicion && <small>{r.mejorEdicion}</small>}</td>
      <td className="v">
        <span className="cb-obj">
          <input type="text" inputMode="decimal" value={txt} disabled={!editor} placeholder={fmtPaso(id, r.media).replace(/ (€|%)$/, "")}
            onChange={(e) => setTxt(e.target.value)} onBlur={guardar} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            aria-label={"Objetivo: " + r.paso.nombre} /> {id === "cpm" ? "€" : "%"}
        </span>
        <small>{r.objetivoManual ? "propio" : "media"}</small>
      </td>
      <td className="v">{gana ? <b className="cb-gana">{gana}</b> : <span className="meta">ya está bien</span>}</td>
    </tr>
  );
}

type Esc = ReturnType<typeof impacto>["base"];
function FilaEsc({ nombre, sub, o, base, fuerte }: { nombre: string; sub?: string; o: Esc; base?: Esc; fuerte?: boolean }) {
  const ks = ["visitas", "leads", "grupo", "c1", "c2", "c3", "agendas", "ventas"] as const;
  return (
    <tr className={fuerte ? "cb-todos" : undefined}>
      <td className="nm">{nombre}{sub && <small>{sub}</small>}</td>
      {ks.map((k) => {
        const d = base ? masN(o[k], base[k]) : null;
        return <td key={k} className="v">{fmtN(o[k])}{d && <small className="cb-mas">{d}</small>}</td>;
      })}
      <td className="v"><b>{fmtRoas(o.roas)}</b></td>
    </tr>
  );
}

function PlanAccion(p: PropsCuellos) {
  const [nueva, setNueva] = useState("");
  const [cargando, setCargando] = useState(false);
  const vacio = p.acciones.length === 0;
  const plantilla = (a: Partial<AccionEmbudo>): AccionEmbudo => ({
    edicion_id: p.edicion.id, accion: "", paso: null, responsable: null, fecha: null, estado: "pendiente",
    resultado: null, notas: null, orden: p.acciones.length ? Math.max(...p.acciones.map((x) => x.orden)) + 1 : 0, ...a,
  });
  const cargarPlan = async () => {
    setCargando(true);
    // El ejemplo es de diciembre de 2026: las acciones se ligan a esa edición si existe; si no, a la que se está viendo.
    const dic = p.ediciones.find((e) => /diciembre\s+2026/i.test(e.nombre)) ?? p.edicion;
    try {
      for (const [i, a] of PLAN_ENE_2027.entries()) await p.guardarAccion(plantilla({ ...a, edicion_id: dic.id, responsable: a.responsable || null, orden: i }));
    } finally { setCargando(false); }
  };
  const lista = [...p.acciones].sort((a, b) => a.orden - b.orden);
  return (
    <section>
      <h2>✏️ Plan de acción</h2>
      {vacio && (
        <div className="con-card cb-ejemplo">
          <p><b>Sugerencia: diagnóstico de Diciembre 2026 y plan para Enero 2027</b> <span className="meta">(no se guarda nada hasta que pulses el botón)</span></p>
          <ul>{DIAGNOSTICO_DIC_2026.map((t) => <li key={t}>{t}</li>)}</ul>
          <ol>{PLAN_ENE_2027.map((a) => <li key={a.accion}>{a.accion} <span className="meta">· {PASOS.find((x) => x.id === a.paso)?.nombre}</span></li>)}</ol>
          {p.editor && <div className="bar"><button className="btn primary" type="button" disabled={cargando} onClick={cargarPlan}>{cargando ? "Cargando…" : "Cargar este plan"}</button></div>}
        </div>
      )}
      {!vacio && (
        <div className="ctw">
          <table className="emb-tab cb-tab cb-plan">
            <thead><tr><th className="nm">Acción</th><th>Paso</th><th>Responsable</th><th>Fecha</th><th>Estado</th><th>¿Mejoró el paso?</th><th>Resultado y notas</th><th aria-label="Borrar" /></tr></thead>
            <tbody>{lista.map((a) => <FilaAccion key={a.id} a={a} {...p} />)}</tbody>
          </table>
        </div>
      )}
      {p.editor && (
        <form className="bar" style={{ marginTop: 10 }} onSubmit={async (e) => { e.preventDefault(); if (!nueva.trim()) return; await p.guardarAccion(plantilla({ accion: nueva.trim() })); setNueva(""); }}>
          <input type="text" value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder={`Nueva acción para ${p.edicion.nombre}…`} style={{ flex: 1 }} />
          <button className="btn" type="submit" disabled={!nueva.trim()}>+ Añadir acción</button>
        </form>
      )}
    </section>
  );
}

function FilaAccion({ a, editor, ediciones, edicion, guardarAccion, borrarAccion }: { a: AccionEmbudo } & PropsCuellos) {
  const set = (c: Partial<AccionEmbudo>) => guardarAccion({ ...a, ...c });
  const [borrar, setBorrar] = useState(false);
  const origen = ediciones.find((e) => e.id === a.edicion_id) ?? edicion;
  const despues = ediciones.filter((e) => e.fecha_clave > origen.fecha_clave).sort((x, y) => x.fecha_clave.localeCompare(y.fecha_clave))[0];
  const antes = a.paso ? valorPaso(a.paso, origen.valores) : null;
  const luego = a.paso && despues ? valorPaso(a.paso, despues.valores) : null;
  const mejoro = antes != null && luego != null ? (a.paso === "cpm" ? luego < antes : luego > antes) : null;
  const cambia = (k: keyof AccionEmbudo) => (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const v = e.target.value.trim() || null;
    if (v !== (a[k] ?? null)) set({ [k]: k === "accion" ? v ?? "" : v } as Partial<AccionEmbudo>);
  };
  return (
    <tr className={"est-" + a.estado}>
      <td className="nm"><textarea defaultValue={a.accion} disabled={!editor} rows={3} onBlur={cambia("accion")} aria-label="Acción" /><small>Detectada en {origen.nombre}</small></td>
      <td><select value={a.paso ?? ""} disabled={!editor} onChange={(e) => set({ paso: (e.target.value || null) as PasoId | null })} aria-label="Paso">
        <option value="">—</option>{PASOS.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></td>
      <td><input type="text" defaultValue={a.responsable ?? ""} disabled={!editor} placeholder="Por asignar" onBlur={cambia("responsable")} aria-label="Responsable" /></td>
      <td><input type="date" defaultValue={a.fecha ?? ""} disabled={!editor} onBlur={cambia("fecha")} aria-label="Fecha" /></td>
      <td><select value={a.estado} disabled={!editor} onChange={(e) => set({ estado: e.target.value as EstadoAccion })} aria-label="Estado">
        {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
      <td className="v">{!a.paso ? <span className="meta">—</span> : despues
        ? <>{fmtPaso(a.paso, antes)} → {fmtPaso(a.paso, luego)} {mejoro != null && <span className={"pill " + (mejoro ? "good" : "bad")}>{mejoro ? "Sí" : "No"}</span>}<small>{origen.nombre} → {despues.nombre}</small></>
        : <><span>{fmtPaso(a.paso, antes)}</span><small>se verá en la siguiente edición</small></>}</td>
      <td className="cb-res">
        <textarea defaultValue={a.resultado ?? ""} disabled={!editor} rows={2} placeholder="Resultado" onBlur={cambia("resultado")} aria-label="Resultado" />
        <textarea defaultValue={a.notas ?? ""} disabled={!editor} rows={2} placeholder="Notas" onBlur={cambia("notas")} aria-label="Notas" />
      </td>
      <td>{editor && a.id && (borrar
        ? <button className="btn danger" type="button" onClick={() => borrarAccion(a.id!)} onBlur={() => setBorrar(false)}>¿Borrar?</button>
        : <button className="btn ghost" type="button" title="Borrar acción" aria-label="Borrar acción" onClick={() => setBorrar(true)}>🗑️</button>)}</td>
    </tr>
  );
}
