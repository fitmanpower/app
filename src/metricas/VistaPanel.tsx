"use client";
// Panel de un área (Finanzas, Setting, Closing, Servicio): tarjetas del mes con objetivo y comparación, qué mirar,
// desglose por persona o sistema de captación y la vista anual mes a mes. Datos de mkt_metricas_mes (leídos de los Sheets).
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { puedeEditar } from "@/marketing/datos/sesion";
import { panel as infoPanel, type PanelId } from "./catalogo";
import { datosDe, guardarCfg, leerCfg, leerFilas, leerObjetivos, miNombre, type CfgPanel, type FilaMes } from "./datos";
import { PanelOkr } from "./Okr";
import { Fuente, Personalizar, Pestanas, QueMirar, SelectorFecha, TablaAnual, Tarjetas, mesTexto, ultimoMes } from "./Comunes";
import type { Objetivos } from "./logica";
import "./metricas.css";

const SIN_OBJ: Objetivos = { mes: new Map(), anio: new Map() };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function VistaPanel({ id }: { id: Exclude<PanelId, "ceo" | "marketing"> }) {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId, info = infoPanel(id);
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState<number | null>(null);
  const [filas, setFilas] = useState<FilaMes[] | null>(null);
  const [obj, setObj] = useState<Objetivos>({ mes: new Map(), anio: new Map() });
  const [cfg, setCfg] = useState<CfgPanel>({});
  const [dim, setDim] = useState("");
  const [yo, setYo] = useState<string | null | undefined>(undefined);
  const [pers, setPers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ver, setVer] = useState<"okr" | "kpi">("okr");
  // Setters y closers (no admin) solo ven sus propios números.
  const propio = sesion.rol !== "admin" && (id === "setting" || id === "closing") ? (id === "setting" ? "setter" : "closer") : null;

  const [vuelta, setVuelta] = useState(0);
  const cargar = () => setVuelta((x) => x + 1);
  useEffect(() => {
    let vivo = true;
    Promise.all([leerFilas(eid, [id], [anio - 1, anio]), leerObjetivos(eid, [anio - 1, anio]), leerCfg(eid, id)]).then(([f, o, c]) => {
      if (vivo) { setFilas(f); setObj(o); setCfg(c); setError(null); }
    }, (e) => { if (vivo) setError((e as Error).message); });
    return () => { vivo = false; };
  }, [eid, id, anio, vuelta]);
  useEffect(() => { if (propio) miNombre(eid, sesion.userId).then(setYo, () => setYo(null)); }, [eid, propio, sesion.userId]);

  // Opciones de desglose: las personas y sistemas que aparecen en el año.
  const dims = useMemo(() => {
    const s = new Set<string>();
    for (const f of filas ?? []) if (f.dim && f.anio === anio && !f.dim.startsWith("obj_")) s.add(f.dim);
    return [...s].sort((a, b) => a.localeCompare(b, "es"));
  }, [filas, anio]);
  const dimPropia = useMemo(() => {
    if (!propio || !yo) return null;
    const n = norm(yo);
    return dims.find((d) => d.startsWith(propio + ":") && (norm(d.slice(propio.length + 1)) === n || norm(d.slice(propio.length + 1)).startsWith(n) || n.startsWith(norm(d.slice(propio.length + 1))))) ?? null;
  }, [propio, yo, dims]);
  const dimVista = propio ? dimPropia ?? "__nadie" : dim;
  const datos = useMemo(() => datosDe(filas ?? [], dimVista), [filas, dimVista]);
  const mesVista = mes ?? (filas ? ultimoMes(info.defs, datos, anio) || (anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 12) : 0);
  const anios = useMemo(() => { const s = new Set<number>([hoy.getFullYear(), anio]); for (const f of filas ?? []) s.add(f.anio); return [...s].sort((a, b) => b - a); }, [filas, anio]); // eslint-disable-line react-hooks/exhaustive-deps

  const tarjetas = cfg.tarjetas?.length ? cfg.tarjetas : info.defs.filter((d) => d.tarjeta).map((d) => d.k);
  const enTabla = info.defs.map((d) => d.k).filter((k) => !(cfg.ocultas ?? []).includes(k));
  // Los objetivos son del equipo entero: al mirar una persona o un sistema no se comparan con ellos.
  const ctx = { defs: info.defs, datos, obj: dimVista ? SIN_OBJ : obj, manual: dimVista ? undefined : cfg.obj, anio, mes: mesVista };

  if (error) return <div className="empty">No se pudo cargar el panel: {error}</div>;
  const partes = id === "servicio" && (
    <div className="mt-partes" role="group" aria-label="OKR o KPI">{(["okr", "kpi"] as const).map((x) => <button key={x} type="button" aria-pressed={ver === x} onClick={() => setVer(x)}>{x.toUpperCase()}</button>)}</div>
  );
  if (partes && ver === "okr") return <section className="mt"><Pestanas /><div className="mt-cab"><h1>{info.t}</h1>{partes}</div><PanelOkr /></section>;
  return (
    <section className="mt">
      <Pestanas />
      {partes && <div className="mt-cab"><h1>{info.t}</h1>{partes}</div>}
      <div className="mt-cab">
        {partes ? <h2 className="mt-h2">{mesTexto(anio, mesVista).replace(/^./, (c) => c.toUpperCase())}</h2> : <h1>{info.t} <span className="meta">· {mesTexto(anio, mesVista)}</span></h1>}
        <SelectorFecha anios={anios} anio={anio} mes={mesVista} onAnio={(a) => { setAnio(a); setMes(null); }} onMes={setMes} />
        {info.desglose && !propio && (
          <label className="mt-sel">Ver <select value={dim} onChange={(e) => setDim(e.target.value)}>
            <option value="">Todo el equipo</option>
            {info.desglose.map((g) => {
              const xs = dims.filter((d) => d.startsWith(g.k + ":"));
              return xs.length ? <optgroup key={g.k} label={g.t}>{xs.map((d) => <option key={d} value={d}>{d.slice(g.k.length + 1)}</option>)}</optgroup> : null;
            })}
          </select></label>
        )}
        {puedeEditar(sesion) && <button type="button" className="btn ghost" onClick={() => setPers(true)}>⚙ Personalizar</button>}
      </div>
      {propio && yo !== undefined && !dimPropia && filas && (
        <div className="empty">No encuentro tus números en el Sheet con tu nombre del equipo ({yo ?? "sin nombre"}). Pide a un administrador que revise que se escribe igual.</div>
      )}
      {propio && dimPropia && <p className="meta">Estás viendo tus números: {dimPropia.slice(propio.length + 1)}.</p>}
      {!filas ? <div className="empty">Cargando…</div> : !filas.length ? (
        <div className="empty">Aún no hay datos de {anio}. Conecta Google Sheets (abajo) y en unos segundos se leen.</div>
      ) : (
        <>
          <Tarjetas ks={tarjetas} {...ctx} />
          <QueMirar ks={info.defs.map((d) => d.k)} {...ctx} />
          <h2 className="mt-h2">Año {anio} mes a mes</h2>
          <TablaAnual ks={enTabla} onMes={setMes} {...ctx} />
        </>
      )}
      <Fuente texto={info.fuente} sheets alActualizar={cargar} />
      {pers && (
        <Personalizar defs={info.defs} cfg={{ ...cfg, tarjetas, ocultas: cfg.ocultas ?? [] }} obj={obj} anio={anio} onCerrar={() => setPers(false)}
          onGuardar={async (c) => { try { const n = { ...(await leerCfg(eid, id)), ...c }; await guardarCfg(eid, id, n); setCfg(n); aviso("Panel guardado"); } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); throw e; } }} />
      )}
    </section>
  );
}
