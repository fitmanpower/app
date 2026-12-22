"use client";
// Tabla de resultados de un embudo: una fila por métrica (agrupadas) y una columna por edición, con la mediana.
// En modo «Meter datos» cada celda es un cuadro: lo escrito a mano manda sobre lo automático y sobre la fórmula.
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { leerCampanasSendflow, leerConexiones } from "../../embudos/datos";
import Documento from "./Documento";
import { Analisis } from "./Analisis";
import { supabase } from "@/lib/supabase";
import { aTexto, autoManda, calcular, fmt, grupos, leerNumero, mediana, semaforo, vistasDe, FUENTES, type Edicion, type Embudo, type Metrica, type Valor, type Vista } from "../../embudos/logica";

type Props = {
  emb: Embudo; eds: Edicion[]; editor: boolean;
  onCambiar: (id: string, c: Partial<Edicion>) => Promise<void>;
  onNueva: () => Promise<string | null>;
  onBorrar: (id: string) => Promise<void>;
  onRefrescar: (id?: string) => Promise<void>;
  irAMetricas: () => void;
  /** Abre la pantalla «Cuellos de botella» de una edición. */
  onCuellos?: (edId: string) => void;
  onVistas: (vs: Vista[]) => Promise<void>;
};
type Calc = Map<string, Valor>;

const fCorta = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" }) : "sin fecha");
const HERR: Record<string, string> = { meta: "Meta Ads", ghl: "GoHighLevel", sendflow: "Sendflow", youtube: "YouTube", gemini: "IA", calendario: "Calendario de la app", contador: "Contador de la página", repesca: "Repescas de los closers" };

/** «leads / visitas_landing» → «Registros ÷ Visitas a la página». */
function formulaLegible(f: string, ms: Metrica[]) {
  const nombre = new Map(ms.map((m) => [m.k, m.n]));
  return f.replace(/[a-z_][a-z0-9_]*/gi, (k) => nombre.get(k) ?? k).replace(/\//g, "÷").replace(/\*/g, "×");
}
/** Herramientas que se conectan en Configuración → Conexiones (el calendario será de la propia app). */
const CONECTABLES = new Set(["meta", "ghl", "sendflow", "youtube", "gemini"]);
const herramientaDe = (m: Metrica) => (m.origen === "auto" ? FUENTES.find((x) => x.k === m.fuente)?.herramienta : undefined);

function origenTxt(m: Metrica, ms: Metrica[]) {
  if (m.origen === "formula" && m.f) return formulaLegible(m.f, ms);
  if (m.origen === "auto") {
    const f = FUENTES.find((x) => x.k === m.fuente);
    if (!f) return m.fuente ?? "";
    const h = HERR[f.herramienta] ?? f.herramienta;
    return f.listo ? `⚡ ${h}` : `⏳ ${h} (aún sin conectar: mientras, a mano)`;
  }
  return m.pide ? `⏳ ${m.pide} (conexión pendiente: mientras, a mano)` : "a mano";
}
/** Valor por el que se colorea: el número, o el % respecto a rel[0] si la métrica se juzga por %. */
function valorColor(m: Metrica, c: Calc): number | null {
  const v = c.get(m.k)?.v ?? null;
  if (m.color !== "pct" || !m.rel?.length) return v;
  const base = c.get(m.rel[0].k)?.v;
  return v != null && base ? v / base : null;
}
const videoId = (s: string) => s.match(/(?:v=|youtu\.be\/|live\/|video\/|shorts\/)([A-Za-z0-9_-]{11})/)?.[1] ?? (/^[A-Za-z0-9_-]{11}$/.test(s.trim()) ? s.trim() : null);
const urlStudio = (id: string) => `https://studio.youtube.com/video/${id}/analytics/tab-overview/period-default`;

export function TablaEmbudo({ emb, eds, editor, onCambiar, onNueva, onBorrar, onRefrescar, irAMetricas, onCuellos, onVistas }: Props) {
  const [plegados, setPlegados] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("fmpPlegados:" + emb.id) ?? "[]")); } catch { return new Set(); }
  });
  const plegar = (g: string | null, todos?: string[]) => {
    const n = todos ? new Set(g === null ? todos : []) : new Set(plegados);
    if (!todos && g) { if (n.has(g)) n.delete(g); else n.add(g); }
    setPlegados(n);
    try { localStorage.setItem("fmpPlegados:" + emb.id, JSON.stringify([...n])); } catch { /* sin almacenamiento */ }
  };
  const [abierta, setAbierta] = useState<string | null>(null);
  const ms = emb.metricas;
  const calc = useMemo(() => new Map(eds.map((e) => [e.id, calcular(ms, e)])), [eds, ms]);
  // Edición anterior de cada una (por fecha), para la flecha de subida o bajada.
  const previa = useMemo(() => {
    const orden = [...eds].sort((a, b) => (a.fecha_clave ?? "").localeCompare(b.fecha_clave ?? ""));
    return new Map(orden.map((e, i) => [e.id, i > 0 ? calc.get(orden[i - 1].id) ?? null : null]));
  }, [eds, calc]);
  const usaAuto = ms.some((m) => m.origen === "auto");
  // Vistas: cada una esconde unas filas. La elegida se recuerda en este navegador.
  const vistas = vistasDe(ms, emb.cfg?.vistas);
  const [vistaId, setVistaId] = useState<string>(() => { try { return localStorage.getItem("fmpVista:" + emb.id) ?? ""; } catch { return ""; } });
  const vista = vistas.find((v) => v.id === vistaId) ?? vistas[0];
  const elegirVista = (id: string) => { setVistaId(id); try { localStorage.setItem("fmpVista:" + emb.id, id); } catch { /* sin almacenamiento */ } };
  const [nuevaVista, setNuevaVista] = useState<string | null>(null);
  const [verOcultas, setVerOcultas] = useState(false);
  // Herramientas ya conectadas: a las que falten se les pone un botón «Conectar» en su fila.
  const [conectadas, setConectadas] = useState<Set<string> | null>(null);
  useEffect(() => {
    leerConexiones(emb.empresa_id).then((cs) => setConectadas(new Set(cs.filter((c) => c.estado === "ok").map((c) => c.herramienta))), () => setConectadas(null));
  }, [emb.empresa_id]);
  // Textos de ayuda pequeños: ocultos por defecto; el botón ℹ los muestra (se recuerda en este navegador).
  const [ayuda, setAyuda] = useState<boolean>(() => { try { return localStorage.getItem("fmpAyuda") === "1"; } catch { return false; } });
  const cambiarAyuda = () => { setAyuda(!ayuda); try { localStorage.setItem("fmpAyuda", ayuda ? "0" : "1"); } catch { /* sin almacenamiento */ } };
  const cambiarVista = (v: Vista) => onVistas(vistas.map((x) => (x.id === v.id ? v : x)));
  const ocultar = (k: string) => cambiarVista({ ...vista, ocultas: [...new Set([...vista.ocultas, k])] });
  const mostrar = (k: string) => cambiarVista({ ...vista, ocultas: vista.ocultas.filter((x) => x !== k) });
  const crearVista = async (nombre: string) => {
    const v: Vista = { id: "v" + crypto.randomUUID().slice(0, 8), nombre, ocultas: [...vista.ocultas] };
    await onVistas([...vistas, v]); elegirVista(v.id); setNuevaVista(null);
  };
  const borrarVista = async () => { await onVistas(vistas.filter((x) => x.id !== vista.id)); elegirVista(vistas[0].id === vista.id ? vistas[1]?.id ?? "" : vistas[0].id); };
  const ocultasDeVista = ms.filter((m) => !m.oculta && vista.ocultas.includes(m.k));
  const visibles = ms.filter((m) => !m.oculta && !vista.ocultas.includes(m.k));
  const porClave = useMemo(() => new Map(ms.map((m) => [m.k, m])), [ms]);
  const nombresGrupos = grupos(visibles).map((g) => g.g);

  if (!ms.length) return (
    <div className="empty">
      Este embudo todavía no tiene pasos.{" "}
      {editor && <button className="btn primary" type="button" onClick={irAMetricas}>Elegir pasos</button>}
    </div>
  );

  const colorDe = (m: Metrica, salvo?: string) => eds.filter((e) => e.id !== salvo).map((e) => valorColor(m, calc.get(e.id)!)).filter((v): v is number => v != null);
  const edAbierta = eds.find((e) => e.id === abierta) ?? null;

  return (
    <div className={ayuda ? "" : "sin-ayuda"}>
      <div className="bar">
        {editor && <button className="btn primary" type="button" onClick={async () => { const id = await onNueva(); if (id) setAbierta(id); }}>+ {emb.edicion_nombre}</button>}
        <button className="btn ghost" type="button" onClick={() => plegar(null, nombresGrupos)}>▸ Plegar todo</button>
        <button className="btn ghost" type="button" onClick={() => plegar("", [])}>▾ Desplegar todo</button>
        {editor && usaAuto && <button className="btn" type="button" onClick={() => onRefrescar()} title="Pide ahora los datos a Meta Ads y Sendflow">↻ Actualizar ahora</button>}
        {usaAuto && <Actualizado eds={eds} />}
        <span className="sp" />
        <button className="btn ghost" type="button" aria-pressed={ayuda} onClick={cambiarAyuda} title="Mostrar u ocultar las explicaciones pequeñas">ℹ {ayuda ? "Ocultar explicaciones" : "Ver explicaciones"}</button>
      </div>
      <div className="bar vistas">
        <span className="meta">Vista:</span>
        <div className="seg" role="group" aria-label="Vistas">
          {vistas.map((v) => <button key={v.id} type="button" aria-pressed={v.id === vista.id} onClick={() => elegirVista(v.id)}>{v.nombre}</button>)}
        </div>
        {editor && (nuevaVista == null
          ? <button className="btn ghost" type="button" onClick={() => setNuevaVista("")}>+ Nueva vista</button>
          : <form className="formrow" style={{ margin: 0 }} onSubmit={(e) => { e.preventDefault(); if (nuevaVista.trim()) crearVista(nuevaVista.trim()); }}>
              <input type="text" autoFocus value={nuevaVista} onChange={(e) => setNuevaVista(e.target.value)} placeholder="Nombre de la vista" aria-label="Nombre de la vista" />
              <button className="btn primary" type="submit" disabled={!nuevaVista.trim()}>Crear</button>
              <button className="btn ghost" type="button" onClick={() => setNuevaVista(null)}>Cancelar</button>
            </form>)}
        {ocultasDeVista.length > 0 && <button className="btn ghost" type="button" aria-expanded={verOcultas} onClick={() => setVerOcultas(!verOcultas)}>👁 {ocultasDeVista.length} filas ocultas {verOcultas ? "▴" : "▾"}</button>}
        {editor && vistas.length > 1 && <button className="btn ghost danger" type="button" onClick={borrarVista}>Borrar vista «{vista.nombre}»</button>}
      </div>
      {verOcultas && ocultasDeVista.length > 0 && (
        <div className="chips" style={{ margin: "0 0 10px" }}>
          {ocultasDeVista.map((m) => <button key={m.k} type="button" disabled={!editor} onClick={() => mostrar(m.k)} title="Volver a mostrar">＋ {m.n}</button>)}
        </div>
      )}
      <div className="leyenda">
        {editor && <span>✎ Pulsa una cifra para escribirla o ponerle una nota 📝</span>}
        <span>⚡ sale solo · ⏳ saldrá solo cuando conectes la herramienta</span>
        <span>Colores: frente al objetivo, o si no hay, frente a la mediana de las otras ediciones.</span>
        <span>Pulsa el nombre de una edición para cambiar fechas o vídeos de las clases; pulsa la fila 📄 para abrir su documento.</span>
      </div>

      {edAbierta && <PanelEdicion key={edAbierta.id} ed={edAbierta} emb={emb} editor={editor} onCambiar={onCambiar} onBorrar={async () => { await onBorrar(edAbierta.id); setAbierta(null); }}
        onRefrescar={() => onRefrescar(edAbierta.id)} onCerrar={() => setAbierta(null)} onCuellos={onCuellos ? () => onCuellos(edAbierta.id) : undefined} />}

      {!eds.length ? <div className="empty">Aún no hay ninguna edición. Pulsa «+ {emb.edicion_nombre}» para crear la primera.</div> : (
        <div className="ctw">
          <table className="emb-tab">
            <thead>
              <tr>
                <th className="nm">Métrica</th>
                {eds.map((e) => (
                  <th key={e.id}>
                    <button type="button" onClick={() => setAbierta(abierta === e.id ? null : e.id)} title={`${fCorta(e.fecha_clave)} · pulsa para editar la edición`}>{e.nombre}</button>
                    <small className="ex">{fCorta(e.fecha_clave)}</small>
                    {e.auto_error && <small className="err" title={e.auto_error}>⚠ conexión</small>}
                  </th>
                ))}
                {eds.length > 1 && <th>Mediana<small className="ex">de todas</small></th>}
              </tr>
            </thead>
            <tbody>
              <FilaNotas eds={eds} editor={editor} extra={eds.length > 1} onCambiar={onCambiar} />
              {grupos(visibles).map((g) => (
                <Fragment key={g.g}>
                  <tr className="grp" onClick={() => plegar(g.g)}>
                    <td className="nm"><button type="button" aria-expanded={!plegados.has(g.g)}>{plegados.has(g.g) ? "▸" : "▾"} {g.g}</button></td>
                    <td colSpan={eds.length + (eds.length > 1 ? 1 : 0)}>{plegados.has(g.g) ? <span className="meta">{g.ms.length} {g.ms.length === 1 ? "dato" : "datos"}</span> : null}</td>
                  </tr>
                  {!plegados.has(g.g) && g.ms.map((m) => {
                    const med = mediana(eds.map((e) => calc.get(e.id)!.get(m.k)?.v).filter((v): v is number => v != null));
                    const medPct = m.color === "pct" ? mediana(colorDe(m)) : null;
                    const objTxt = m.obj != null ? (m.color === "pct" ? `objetivo ${fmt(m.obj, "pct")} ${m.rel?.[0]?.t ?? ""}` : `objetivo ${fmt(m.obj, m.fmt)}`) : "";
                    return (
                      <tr key={m.k}>
                        <td className="nm">
                          {editor && <button type="button" className="ocultar" onClick={() => ocultar(m.k)} title={`Ocultar en la vista «${vista.nombre}»`} aria-label={`Ocultar ${m.n}`}>✕</button>}
                          <span title={[m.ayuda, origenTxt(m, ms), objTxt].filter(Boolean).join(" · ")}>{m.n}</span>
                          {(() => {
                            const h = herramientaDe(m);
                            if (!h || !conectadas || !CONECTABLES.has(h) || conectadas.has(h)) return null;
                            return <Link className="conectar" href={`/configuracion/conexiones?h=${h}`} title={`Conecta ${HERR[h] ?? h} para que este dato salga solo`}>🔌 Conectar {HERR[h] ?? h}</Link>;
                          })()}
                          {m.ayuda && <small className="ayuda">{m.ayuda}</small>}
                          <small className="ex">{origenTxt(m, ms)}{objTxt ? ` · ${objTxt}` : ""}</small>
                        </td>
                        {eds.map((e) => (
                          <Celda key={e.id} m={m} ms={porClave} ed={e} val={calc.get(e.id)!} otras={colorDe(m, e.id)} otrasCalc={eds.filter((x) => x.id !== e.id).map((x) => calc.get(x.id)!)} previa={previa.get(e.id) ?? null} editor={editor} onCambiar={onCambiar} />
                        ))}
                        {eds.length > 1 && <td className="v med"><b>{fmt(med, m.fmt)}</b>{medPct != null && <small>{fmt(medPct, "pct")} {m.rel?.[0]?.t}</small>}</td>}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Una celda: se ve el dato con sus % debajo; si puedes editar, al pulsarla se escribe ahí mismo. */
/** Valor de un % de debajo (submétrica) en una edición: este ÷ otra, o el % de otra métrica («valor»). */
function valorRel(m: Metrica, x: NonNullable<Metrica["rel"]>[number], c: Calc): number | null {
  if (x.modo === "valor") return c.get(x.k)?.v ?? null;
  const v = c.get(m.k)?.v, base = c.get(x.k)?.v;
  return v != null && base ? v / base : null;
}
/** Flecha frente a la edición anterior: verde si mejora, roja si empeora (según «mejor»: alto o bajo). */
function Flecha({ v, antes, mejor }: { v: number | null; antes: number | null | undefined; mejor?: string }) {
  if (v == null || antes == null || !Number.isFinite(antes) || antes === 0) return null;
  const d = v / antes - 1;
  if (Math.abs(d) < 0.01) return <span className="fl igual" title="Igual que la edición anterior">=</span>;
  const sube = d > 0, bien = mejor === "bajo" ? !sube : mejor === "alto" ? sube : null;
  return <span className={"fl " + (bien == null ? "" : bien ? "bien" : "mal")} title={`${sube ? "Sube" : "Baja"} un ${fmt(Math.abs(d), "pct")} frente a la edición anterior`}>{sube ? "▲" : "▼"}</span>;
}

function Celda({ m, ms, ed, val, otras, otrasCalc, previa, editor, onCambiar }: { m: Metrica; ms: Map<string, Metrica>; ed: Edicion; val: Calc; otras: number[]; otrasCalc: Calc[]; previa: Calc | null; editor: boolean; onCambiar: Props["onCambiar"] }) {
  const r = val.get(m.k) ?? { v: null, de: null };
  const [editando, setEditando] = useState(false);
  const [ana, setAna] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abrirAna = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setAna(true), 350); };
  const cerrarAna = () => { if (timer.current) clearTimeout(timer.current); setAna(false); };
  // Qué se escribe al pulsar: el propio dato (si no es un cálculo) y, en una clase, sus duraciones (para el % medio visto).
  const bloqueado = autoManda(m) && typeof ed.valores_auto?.[m.k] === "number";
  const campos = [
    ...(m.origen !== "formula" && !bloqueado ? [m] : []),
    ...(m.clase && m.k.startsWith("asis_") ? [ms.get(`durmed_${m.clase}`), ms.get(`dur_${m.clase}`)].filter((x): x is Metrica => !!x) : []),
  ];
  const editable = editor && campos.length > 0;
  const nota = ed.cfg?.notas?.[m.k];
  // Aviso si GHL y el píxel de Meta se diferencian más de un 10 %.
  const pixel = m.k === "leads" ? val.get("registros_meta")?.v : null;
  const dif = pixel != null && r.v ? Math.abs(pixel - r.v) / r.v : 0;

  if (editando) {
    return (
      <td className="v editando" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEditando(false); }}>
        {campos.map((c, i) => <Campo key={c.k} m={c} ed={ed} val={val} etiqueta={campos.length > 1} foco={i === 0} onCambiar={onCambiar} onSalir={() => setEditando(false)} />)}
        <NotaCelda k={m.k} ed={ed} onCambiar={onCambiar} />
      </td>
    );
  }

  const color = semaforo(valorColor(m, val), m.color === "pct" ? { ...m, fmt: "pct" } : m, otras);
  const marca = r.de === "auto" ? "⚡" : r.de === "manual" && m.origen !== "manual" ? "✎" : "";
  const vid = m.clase && m.k.startsWith("asis_") ? ed.cfg?.videos?.[m.clase] : undefined;
  return (
    <td className={"v " + (m.color === "pct" ? "" : color) + (editable ? " ed" : "")} tabIndex={editable ? 0 : undefined} onMouseLeave={cerrarAna}
      onClick={(e) => { if (editable && !(e.target as HTMLElement).closest("a")) setEditando(true); }}
      onKeyDown={(e) => { if (editable && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setEditando(true); } }}
      title={editable ? "Pulsa para escribir" : undefined}>
      {r.v != null && <button type="button" className="ana-btn" aria-label="¿Por qué este número?" title="¿Por qué este número?" onClick={(e) => { e.stopPropagation(); setAna(!ana); }}>🔍</button>}
      {ana && r.v != null && <Analisis m={m} ms={ms} val={val} otras={otrasCalc} />}
      <b onMouseEnter={r.v != null ? abrirAna : undefined} title={m.origen === "formula" && m.f ? `${m.n} = ${m.f.replace(/[a-z][a-z0-9_]*/g, (k) => `${ms.get(k)?.n ?? k} (${fmt(val.get(k)?.v ?? null, ms.get(k)?.fmt ?? "num")})`).replace(/\//g, "÷").replace(/\*/g, "×")}` : undefined}>{fmt(r.v, m.fmt)}</b>{m.color !== "pct" && <Flecha v={r.v} antes={previa?.get(m.k)?.v} mejor={m.mejor} />}{marca && <i title={r.de === "auto" ? (bloqueado ? "Dato automático de GoHighLevel (no se puede cambiar a mano)" : "Dato automático") : "Metido a mano (sustituye al automático)"}>{marca}</i>}
      {dif > 0.1 && <i className="aviso" title={`GoHighLevel (${fmt(r.v, "num")}) y el píxel de Meta (${fmt(pixel, "num")}) se diferencian un ${fmt(dif, "pct")}`}>⚠</i>}
      {nota && <i className="nota" title={nota} aria-label={"Nota: " + nota}>📝</i>}
      {r.v != null && m.rel?.map((x, i) => {
        // Al pasar el ratón por un %, se ve de dónde sale: nombres y números de la cuenta.
        const nom = (k: string) => ms.get(k)?.n ?? k;
        const num = (k: string, f: Metrica["fmt"] = ms.get(k)?.fmt ?? "num") => fmt(val.get(k)?.v ?? null, f);
        // Color de la submétrica: frente a la mediana de las demás ediciones (o su objetivo si es el % principal). Flecha: frente a la anterior.
        const mejor = x.modo === "valor" ? ms.get(x.k)?.mejor ?? "alto" : m.mejor ?? "alto";
        const rv = valorRel(m, x, val);
        const col = i === 0 && m.color === "pct" ? color
          : semaforo(rv, { ...m, mejor: mejor as Metrica["mejor"], obj: undefined, fmt: "pct" }, otrasCalc.map((c) => valorRel(m, x, c)).filter((n): n is number => n != null));
        const fl = <Flecha v={rv} antes={previa ? valorRel(m, x, previa) : null} mejor={mejor} />;
        if (x.modo === "valor") {
          const o = val.get(x.k)?.v;
          const om = ms.get(x.k);
          const partes = om?.f ? om.f.split(/\s*\/\s*/) : [];
          const tip = partes.length === 2
            ? `${nom(x.k)} = ${nom(partes[0])} ÷ ${nom(partes[1])} = ${num(partes[0])} ÷ ${num(partes[1])}`
            : om?.f ? `${nom(x.k)} = ${om.f}` : nom(x.k);
          return o == null ? null : <small key={x.k} className={"sm " + col} title={tip}>{fmt(o, "pct")} {x.t}{fl}</small>;
        }
        const base = val.get(x.k)?.v;
        if (!base) return null;
        if (x.modo === "caida") {
          const d = r.v! / base - 1;
          const tip = `(${m.n} ÷ ${nom(x.k)}) − 1 = (${fmt(r.v, m.fmt)} ÷ ${num(x.k)}) − 1`;
          return <small key={x.k} className={"sm " + col} title={tip}>{d > 0 ? "+" : ""}{fmt(d, "pct")} {x.t}{fl}</small>;
        }
        const tip = `${m.n} ÷ ${nom(x.k)} = ${fmt(r.v, m.fmt)} ÷ ${num(x.k)}`;
        const pct = <>{fmt(r.v! / base, "pct")} {x.t}</>;
        return i === 0 && m.color === "pct" ? <small key={x.k} className={"pc " + color} title={tip}><b>{pct}</b>{fl}</small> : <small key={x.k} className={"sm " + col} title={tip}>{pct}{fl}</small>;
      })}
      {vid && <a className="vid" href={urlStudio(vid)} target="_blank" rel="noopener noreferrer" title="Abrir en YouTube Studio">▶ YouTube Studio</a>}
    </td>
  );
}

/** Nota de una celda («cambiamos el anuncio el día 3»…). Se ve como 📝 y al pasar el ratón. */
function NotaCelda({ k, ed, onCambiar }: { k: string; ed: Edicion; onCambiar: Props["onCambiar"] }) {
  const antes = ed.cfg?.notas?.[k] ?? "";
  const [t, setT] = useState(antes);
  const guardar = () => {
    if (t.trim() === antes) return;
    const notas = { ...(ed.cfg?.notas ?? {}) };
    if (t.trim()) notas[k] = t.trim(); else delete notas[k];
    onCambiar(ed.id, { cfg: { ...ed.cfg, notas } });
  };
  return (
    <label className="campo">
      <span>📝 Nota</span>
      <textarea rows={2} value={t} onChange={(e) => setT(e.target.value)} onBlur={guardar} placeholder="Qué cambió…" />
    </label>
  );
}

/** Documento de cada edición, en la propia tabla: la celda enseña el principio y al pulsarla se abre entero. */
function FilaNotas({ eds, editor, extra, onCambiar }: { eds: Edicion[]; editor: boolean; extra: boolean; onCambiar: Props["onCambiar"] }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const ed = eds.find((e) => e.id === abierta);
  return (
    <tr className="notas">
      <td className="nm">📄 Documento<small className="ex">qué cambió, aprendizajes, ideas…</small></td>
      {eds.map((e) => (
        <td key={e.id} className="v nt ed" tabIndex={0} onClick={() => setAbierta(e.id)}
          onKeyDown={(ev) => { if (ev.key === "Enter") setAbierta(e.id); }} title="Pulsa para abrir el documento">
          {e.notas ? <span>{e.notas}</span> : <span className="meta">{editor ? "+ escribir" : ""}</span>}
        </td>
      ))}
      {extra && <td className="v med" />}
      {ed && <td style={{ display: "contents" }}><Documento ed={ed} editor={editor} onCambiar={onCambiar} onCerrar={() => setAbierta(null)} /></td>}
    </tr>
  );
}

/** Cuadro para escribir un dato. Vacío = usar el automático o el cálculo; lo escrito manda. Se guarda al salir o con Intro. */
function Campo({ m, ed, val, etiqueta, foco, onCambiar, onSalir }: { m: Metrica; ed: Edicion; val: Calc; etiqueta: boolean; foco: boolean; onCambiar: Props["onCambiar"]; onSalir: () => void }) {
  const manual = ed.valores?.[m.k];
  const r = val.get(m.k);
  const [txt, setTxt] = useState<string>(aTexto(manual, m.fmt));
  const mal = Number.isNaN(leerNumero(txt, m.fmt));
  const guardar = () => {
    const n = leerNumero(txt, m.fmt);
    if (Number.isNaN(n) || n === (manual ?? null)) return;
    const v = { ...(ed.valores ?? {}) };
    if (n == null) delete v[m.k]; else v[m.k] = n;
    onCambiar(ed.id, { valores: v });
  };
  const ph = r?.de && r.de !== "manual" ? aTexto(r.v, m.fmt) : m.fmt === "tiempo" ? "h:mm:ss" : "";
  const nombre = m.n.replace(/ · clase \d+$/, "");
  return (
    <label className="campo">
      {etiqueta && <span>{nombre}</span>}
      <span className="fila">
        <input type="text" inputMode="decimal" aria-label={`${m.n} · ${ed.nombre}`} autoFocus={foco} className={mal ? "mal" : ""}
          value={txt} placeholder={ph} onChange={(e) => setTxt(e.target.value)} onBlur={guardar}
          onKeyDown={(e) => { if (e.key === "Enter") { guardar(); onSalir(); } if (e.key === "Escape") onSalir(); }} />
        {m.fmt === "pct" && <i>%</i>}{m.fmt === "eur" && <i>€</i>}
      </span>
    </label>
  );
}

function PanelEdicion({ ed, emb, editor, onCambiar, onBorrar, onRefrescar, onCerrar, onCuellos }: {
  ed: Edicion; emb: Embudo; editor: boolean; onCambiar: Props["onCambiar"]; onBorrar: () => Promise<void>; onRefrescar: () => void; onCerrar: () => void; onCuellos?: () => void;
}) {
  const clases = [...new Set(emb.metricas.filter((m) => m.clase).map((m) => m.clase!))];
  const nombreClase = (c: string) => emb.metricas.find((m) => m.k === `asis_${c}`)?.n.replace(/^Asistencia /, "") ?? c;
  const [f, setF] = useState({ nombre: ed.nombre, inicio: ed.inicio ?? "", fin: ed.fin ?? "", fecha_clave: ed.fecha_clave ?? "", filtro: ed.cfg?.meta?.filtro ?? "",
    inicio_hora: ed.inicio_hora?.slice(0, 5) ?? "", fin_hora: ed.fin_hora?.slice(0, 5) ?? "" });
  const [videos, setVideos] = useState<Record<string, string>>(ed.cfg?.videos ?? {});
  const [seguro, setSeguro] = useState(false);
  const [doc, setDoc] = useState(false);
  const [sf, setSf] = useState(ed.cfg?.sendflow ?? "");
  // Fechas de la clase 1 y de la de venta (solo día). Antes se guardaba también la hora: se ignora.
  const [horas, setHoras] = useState<{ c1?: string; venta?: string }>({ c1: ed.cfg?.clases?.c1?.slice(0, 10), venta: ed.cfg?.clases?.venta?.slice(0, 10) });
  /** Regla de captación: los 10 días antes de la clase 1 (del día −10 a la víspera). */
  const ponerC1 = (c1: string) => {
    setHoras({ ...horas, c1: c1 || undefined });
    if (/^\d{4}-\d{2}-\d{2}$/.test(c1)) setF({ ...f, inicio: sumarDias(c1, -10), fin: sumarDias(c1, -1) });
  };
  const usaCortes = emb.metricas.some((m) => m.fuente === "sendflow.salidas_c1" || m.fuente === "sendflow.salidas_venta");
  const [camps, setCamps] = useState<{ id: string; name: string; archived?: boolean }[]>([]);
  const usaSf = emb.metricas.some((m) => m.origen === "auto" && m.fuente?.startsWith("sendflow."));
  useEffect(() => { if (usaSf) leerCampanasSendflow(emb.empresa_id).then(setCamps).catch(() => {}); }, [usaSf, emb.empresa_id]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const usaMeta = emb.metricas.some((m) => m.origen === "auto" && m.fuente?.startsWith("meta."));
  const vidsLimpios = Object.fromEntries(Object.entries(videos).map(([k, v]) => [k, videoId(v) ?? ""]).filter(([, v]) => v));
  const malos = Object.entries(videos).filter(([, v]) => v.trim() && !videoId(v)).map(([k]) => k);
  return (
    <section className="con-card" style={{ margin: "10px 0" }}>
      <h3>{ed.nombre}<button className="btn ghost" type="button" onClick={onCerrar}>Cerrar</button></h3>
      {usaCortes && (
        <div className="formrow">
          <label>Clase 1 (la inaugural no cuenta)<input type="date" value={horas.c1 ?? ""} disabled={!editor} onChange={(e) => ponerC1(e.target.value)} /></label>
          <label>Clase de venta<input type="date" value={horas.venta ?? ""} disabled={!editor} onChange={(e) => setHoras({ ...horas, venta: e.target.value || undefined })} /></label>
          <p className="meta" style={{ flexBasis: "100%", margin: 0 }}>Al poner la clase 1, la captación pasa a ser los 10 días anteriores (puedes cambiarla). Las salidas del grupo se cuentan hasta la víspera de cada clase; sin clase 1, esa fila queda vacía.</p>
        </div>
      )}
      <div className="formrow">
        <label>Nombre<input type="text" value={f.nombre} onChange={set("nombre")} disabled={!editor} /></label>
        <label>Empieza la captación<span className="fh"><input type="date" value={f.inicio} onChange={set("inicio")} disabled={!editor} /><input type="time" value={f.inicio_hora} onChange={set("inicio_hora")} disabled={!editor} aria-label="Hora de inicio" /></span></label>
        <label>Termina la captación<span className="fh"><input type="date" value={f.fin} onChange={set("fin")} disabled={!editor} /><input type="time" value={f.fin_hora} onChange={set("fin_hora")} disabled={!editor} aria-label="Hora de fin" /></span></label>
        <label>{emb.fecha_clave_nombre}<input type="date" value={f.fecha_clave} onChange={set("fecha_clave")} disabled={!editor} /></label>
      </div>
      {clases.length > 0 && (
        <>
          <p className="meta" style={{ margin: 0 }}>Vídeo de YouTube de cada clase (enlace del directo). Con él, la tabla enlaza a YouTube Studio y la app lee sola el pico de espectadores, la duración media vista y la duración del directo (lo que escribas a mano en la celda manda).</p>
          <div className="formrow">
            {clases.map((c) => (
              <label key={c} style={{ flex: "1 1 220px" }}>{nombreClase(c)}
                <input type="url" value={videos[c] ?? ""} placeholder="https://youtube.com/live/…" disabled={!editor} className={malos.includes(c) ? "mal" : ""}
                  onChange={(e) => setVideos({ ...videos, [c]: e.target.value })} />
              </label>
            ))}
          </div>
        </>
      )}
      {usaMeta && (
        <div className="formrow">
          <label style={{ flex: 1 }}>Campañas de Meta de esta edición: el nombre contiene
            <input type="text" value={f.filtro} onChange={set("filtro")} disabled={!editor} placeholder={`Vacío = el del embudo (${emb.cfg?.meta?.filtro || "toda la cuenta"})`} />
          </label>
        </div>
      )}
      {usaSf && camps.length > 0 && (
        <div className="formrow">
          <label style={{ flex: 1 }}>Campaña de Sendflow (grupos de WhatsApp) de esta edición
            <select value={sf} onChange={(e) => setSf(e.target.value)} disabled={!editor}>
              <option value="">Automática (la del mes de la edición)</option>
              {camps.filter((c) => !c.archived || c.id === sf).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
      )}
      <p className="meta" style={{ margin: 0 }}>Horas en hora de Madrid. Solo cuentan los registros dentro de esa ventana; sin hora = el día entero.</p>
      <PorDias ed={ed} />
      <div className="bar"><button className="btn" type="button" onClick={() => setDoc(true)}>📄 Abrir documento de la edición</button>
        {onCuellos && <button className="btn" type="button" onClick={onCuellos}>🚦 Cuellos de botella y plan de acción</button>}</div>
      {doc && <Documento ed={ed} editor={editor} onCambiar={onCambiar} onCerrar={() => setDoc(false)} />}
      {ed.auto_error && <p className="err">⚠ {ed.auto_error}</p>}
      {ed.auto_at && !ed.auto_error && <p className="meta">Datos automáticos leídos el {new Date(ed.auto_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}.</p>}
      {editor && (
        <div className="bar">
          <button className="btn primary" type="button" disabled={malos.length > 0} onClick={() => onCambiar(ed.id, {
            nombre: f.nombre.trim() || ed.nombre, inicio: f.inicio || null, fin: f.fin || null, fecha_clave: f.fecha_clave || null,
            inicio_hora: f.inicio_hora || null, fin_hora: f.fin_hora || null,
            cfg: { ...ed.cfg, videos: vidsLimpios, meta: { ...(ed.cfg?.meta ?? {}), filtro: f.filtro.trim() || undefined }, sendflow: sf || undefined, clases: horas.c1 || horas.venta ? { c1: horas.c1 || undefined, venta: horas.venta || undefined } : undefined },
          }).then(onCerrar)}>Guardar</button>
          {malos.length > 0 && <span className="err">Algún enlace de YouTube no es válido</span>}
          {(usaMeta || usaSf) && <button className="btn" type="button" onClick={onRefrescar}>↻ Leer datos ahora</button>}
          <span className="sp" />
          {!seguro ? <button className="btn danger" type="button" onClick={() => setSeguro(true)}>Borrar</button>
            : <button className="btn danger" type="button" onClick={onBorrar}>Sí, borrar {ed.nombre}</button>}
        </div>
      )}
    </section>
  );
}

/** Cuándo se leyeron por última vez los datos automáticos (⚡) y cuándo toca la próxima lectura (cada hora, al minuto 17). */
function Actualizado({ eds }: { eds: Edicion[] }) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 60e3); return () => clearInterval(t); }, []);
  const ult = Math.max(0, ...eds.map((e) => (e.auto_at ? Date.parse(e.auto_at) : 0)));
  if (!ult) return <span className="meta">⚡ Datos automáticos: aún no se han leído</span>;
  const min = Math.max(0, Math.round((ahora - ult) / 60e3));
  const hace = min < 1 ? "ahora mismo" : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `el ${new Date(ult).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}`;
  const prox = new Date(ahora); prox.setMinutes(17, 0, 0); if (prox.getTime() <= ahora) prox.setHours(prox.getHours() + 1);
  const errores = eds.filter((e) => e.auto_error).length;
  return (
    <span className="meta" title={`Última lectura: ${new Date(ult).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}. Se actualizan solos cada hora (al minuto 17).`}>
      {min > 360 && <b className="err">⚠ Dato con más de 6 h · </b>}⚡ Actualizado {hace} · próxima a las {prox.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}{errores ? ` · ⚠ ${errores} con error de conexión` : ""}
    </span>
  );
}

/** Día a día de la edición (hora de Madrid): personas nuevas en GHL, acumulado, registros del píxel y gasto de Meta. */
function PorDias({ ed }: { ed: Edicion }) {
  const [filas, setFilas] = useState<{ dia: string; nuevos: number; acumulado: number; registros_pixel: number | null; gasto: number | null }[] | null>(null);
  const [ver, setVer] = useState(false);
  useEffect(() => {
    if (!ver) return;
    let vivo = true;
    supabase().rpc("mkt_edicion_diario", { p_edicion: ed.id }).then(({ data }) => { if (vivo) setFilas(data ?? []); });
    return () => { vivo = false; };
  }, [ver, ed.id]);
  if (!ver) return <div className="bar"><button className="btn" type="button" onClick={() => setVer(true)}>📅 Ver día a día</button></div>;
  if (!filas) return <p className="meta">Cargando…</p>;
  const tot = filas.reduce((a, f) => ({ n: a.n + f.nuevos, p: a.p + Number(f.registros_pixel ?? 0), g: a.g + Number(f.gasto ?? 0) }), { n: 0, p: 0, g: 0 });
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="tbl-dias">
        <thead><tr><th>Día</th><th>Nuevos (GHL)</th><th>Acumulado</th><th>Píxel Meta</th><th>Gasto</th><th>CPL</th></tr></thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.dia}>
              <td>{new Date(f.dia + "T12:00:00").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })}</td>
              <td>{fmt(f.nuevos, "num")}</td><td>{fmt(f.acumulado, "num")}</td>
              <td>{f.registros_pixel == null ? "—" : fmt(Number(f.registros_pixel), "num")}</td>
              <td>{f.gasto == null ? "—" : fmt(Number(f.gasto), "eur")}</td>
              <td>{f.gasto != null && f.nuevos ? fmt(Number(f.gasto) / f.nuevos, "eur") : "—"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td>Total</td><td>{fmt(tot.n, "num")}</td><td /><td>{fmt(tot.p, "num")}</td><td>{fmt(tot.g, "eur")}</td><td>{tot.n ? fmt(tot.g / tot.n, "eur") : "—"}</td></tr></tfoot>
      </table>
      <p className="meta">Nuevos = personas que se registran por primera vez en esta edición ese día. Píxel y gasto de Meta van por el día de la cuenta publicitaria; el primer y el último día pueden incluir horas fuera de la ventana.</p>
    </div>
  );
}

/** «YYYY-MM-DD» + n días (sin zonas horarias). */
function sumarDias(d: string, n: number) {
  const t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
