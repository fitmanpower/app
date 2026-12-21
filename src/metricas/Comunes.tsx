"use client";
// Piezas comunes de los paneles de Métricas: pestañas, tarjetas del mes, tabla anual mes a mes, «qué mirar», fuente y personalizar.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { fmt } from "@/marketing/embudos/logica";
import { useMarketing } from "@/marketing/Contexto";
import { PANELES, type Def } from "./catalogo";
import { actualizarSheets, estadoSheets, type CfgPanel, type EstadoSheets } from "./datos";
import { color, columnas, hayDatos, MESES_CORTOS, MESES_LARGOS, objetivo, periodo, variacion, type Datos, type Objetivos } from "./logica";

/** Pestañas de los paneles que puede ver esta persona. */
export function Pestanas() {
  const { sesion } = useMarketing();
  const ruta = usePathname();
  const ves = PANELES.filter((p) => sesion.apartados.includes(`metricas_${p.id}`));
  return (
    <nav className="mt-tabs" aria-label="Paneles de métricas">
      {ves.map((p) => <Link key={p.id} href={p.ruta} aria-current={ruta === p.ruta ? "page" : undefined}>{p.t}</Link>)}
    </nav>
  );
}

/** Año y mes que se miran (mes 0 = el año entero). */
export function SelectorFecha({ anios, anio, mes, onAnio, onMes }: { anios: number[]; anio: number; mes: number; onAnio: (a: number) => void; onMes: (m: number) => void }) {
  return (
    <div className="mt-sel">
      <label>Año <select value={anio} onChange={(e) => onAnio(Number(e.target.value))}>{anios.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
      <label>Mes <select value={mes} onChange={(e) => onMes(Number(e.target.value))}>
        <option value={0}>Año entero</option>
        {MESES_LARGOS.map((m, i) => <option key={m} value={i + 1}>{m[0].toUpperCase() + m.slice(1)}</option>)}
      </select></label>
    </div>
  );
}

/** Último mes con datos del año (para abrir el panel en él). */
export function ultimoMes(defs: Def[], datos: Datos, anio: number) {
  for (let m = 12; m >= 1; m--) if (hayDatos(defs, datos, anio, [m])) return m;
  return 0;
}

type Ctx = { defs: Def[]; datos: Datos; obj: Objetivos; manual?: Record<string, number>; anio: number; mes: number };
/** Valor, objetivo y comparación de una métrica en el mes elegido (o el año entero). */
function lectura(c: Ctx) {
  const meses = c.mes ? [c.mes] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const ahora = periodo(c.defs, c.datos, c.anio, meses);
  const antes = c.mes
    ? periodo(c.defs, c.datos, c.mes === 1 ? c.anio - 1 : c.anio, [c.mes === 1 ? 12 : c.mes - 1])
    : periodo(c.defs, c.datos, c.anio - 1, meses);
  return { ahora, antes, n: meses.length };
}

export function Tarjetas({ ks, ...c }: Ctx & { ks: string[] }) {
  const { ahora, antes, n } = useMemo(() => lectura(c), [c]);
  const vs = c.mes ? (c.mes === 1 ? "diciembre" : MESES_LARGOS[c.mes - 2]) : String(c.anio - 1);
  return (
    <div className="mt-kpis">
      {ks.map((k) => {
        const d = c.defs.find((x) => x.k === k);
        if (!d) return null;
        const v = ahora.get(k) ?? null, o = objetivo(d, c.obj, c.manual, c.anio, n), col = color(v, o, d.mejor);
        const va = variacion(v, antes.get(k) ?? null);
        const bien = va == null || !d.mejor ? "" : (va > 0) === (d.mejor === "alto") ? "verde" : va === 0 ? "" : "rojo";
        return (
          <div key={k} className={"mt-kpi " + col} title={d.ayuda}>
            <span className="mt-kpi-t">{d.t}</span>
            <b>{fmt(v, d.fmt)}</b>
            {o != null && <span className="meta">Objetivo {fmt(o, d.fmt)}</span>}
            {va != null && <span className={"mt-var " + bien}>{va > 0 ? "▲" : va < 0 ? "▼" : "="} {Math.abs(Math.round(va * 100))} % vs {vs}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** Una frase con lo que más se aleja del objetivo (y lo que mejor va). */
export function QueMirar(c: Ctx & { ks: string[] }) {
  const { ahora, n } = useMemo(() => lectura(c), [c]);
  const xs = c.defs.filter((d) => c.ks.includes(d.k)).map((d) => {
    const v = ahora.get(d.k) ?? null, o = objetivo(d, c.obj, c.manual, c.anio, n);
    if (v == null || o == null || !d.mejor || !o) return null;
    const r = d.mejor === "alto" ? v / o : v ? o / v : 2;
    return { d, v, o, r };
  }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.r - b.r);
  if (!xs.length) return null;
  const peor = xs.filter((x) => x.r < 0.85).slice(0, 2), mejor = xs.filter((x) => x.r >= 1).slice(-1);
  return (
    <p className="mt-mirar">
      {peor.length ? <>🔴 <b>Lo que más se aleja del objetivo:</b> {peor.map((x) => `${x.d.t} ${fmt(x.v, x.d.fmt)} (objetivo ${fmt(x.o, x.d.fmt)})`).join(" · ")}. </> : <>🟢 Todo lo que tiene objetivo va bien o casi. </>}
      {mejor.length > 0 && <>🟢 <b>Mejor:</b> {mejor[0].d.t} {fmt(mejor[0].v, mejor[0].d.fmt)}.</>}
    </p>
  );
}

/** Vista anual: una fila por métrica, los 12 meses con sus trimestres, el año y el objetivo mensual. */
export function TablaAnual({ ks, compacta, onMes, ...c }: Ctx & { ks: string[]; compacta?: boolean; onMes?: (m: number) => void }) {
  const cols = useMemo(() => columnas(!compacta), [compacta]);
  const vals = useMemo(() => cols.map((col) => ({ col, v: periodo(c.defs, c.datos, c.anio, col.meses), hay: hayDatos(c.defs, c.datos, c.anio, col.meses) })), [cols, c.defs, c.datos, c.anio]);
  const filas = c.defs.filter((d) => ks.includes(d.k)).sort((a, b) => ks.indexOf(a.k) - ks.indexOf(b.k));
  const grupos = compacta ? [["", filas] as const] : [...new Set(filas.map((d) => d.g))].map((g) => [g, filas.filter((d) => d.g === g)] as const);
  return (
    <div className="mt-tabla-caja">
      <table className="mt-tabla">
        <thead>
          <tr>
            <th className="mt-nom">Métrica</th>
            {cols.map((col) => (
              <th key={col.id} className={col.tipo + (col.meses.length === 1 && col.meses[0] === c.mes ? " sel" : "")}>
                {col.tipo === "mes" && onMes ? <button type="button" onClick={() => onMes(col.meses[0])}>{col.t}</button> : col.t}
              </th>
            ))}
            {!compacta && <th className="obj">Objetivo/mes</th>}
          </tr>
        </thead>
        <tbody>
          {grupos.map(([g, ds]) => [
            g ? <tr key={"g" + g} className="mt-grupo"><td colSpan={cols.length + 2}>{g}</td></tr> : null,
            ...ds.map((d) => (
              <tr key={d.k}>
                <td className="mt-nom" title={d.ayuda}>{d.t}</td>
                {vals.map(({ col, v, hay }) => {
                  const x = hay ? v.get(d.k) ?? null : null;
                  const o = objetivo(d, c.obj, c.manual, c.anio, col.meses.length);
                  return <td key={col.id} className={col.tipo + " " + color(x, o, d.mejor) + (col.meses.length === 1 && col.meses[0] === c.mes ? " sel" : "")}>{x == null ? "" : fmt(x, d.fmt)}</td>;
                })}
                {!compacta && <td className="obj">{fmt(objetivo(d, c.obj, c.manual, c.anio, 1), d.fmt).replace("—", "")}</td>}
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}

/** De dónde sale el panel y cuándo se leyó; botón para leer los Sheets otra vez. */
export function Fuente({ texto, sheets, alActualizar }: { texto: string; sheets?: boolean; alActualizar?: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [e, setE] = useState<EstadoSheets | undefined>(undefined);
  const [hace, setHace] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!sheets) return;
    estadoSheets(sesion.empresaId).then((x) => {
      setE(x);
      setHace(x?.cfg?.leido_at ? Math.max(0, Math.round((Date.now() - new Date(x.cfg.leido_at).getTime()) / 60000)) : null);
    }, () => setE(null));
  }, [sesion.empresaId, sheets, ocupado]);
  return (
    <div className="mt-fuente meta">
      <span>Fuente: {texto}{sheets && hace != null ? ` · leído hace ${hace < 60 ? `${hace} min` : `${Math.round(hace / 60)} h`}` : ""}</span>
      {sheets && e === null && <Link className="btn" href="/configuracion/conexiones?h=sheets">🔌 Conectar Google Sheets</Link>}
      {sheets && e?.estado === "error" && <span className="mt-mal">{e.detalle}</span>}
      {sheets && e && (
        <button type="button" className="btn ghost" disabled={ocupado} onClick={async () => {
          setOcupado(true);
          try { await actualizarSheets(sesion.empresaId); aviso("Leyendo los Sheets… en unos segundos se actualiza"); setTimeout(() => { alActualizar?.(); setOcupado(false); }, 25000); }
          catch (err) { aviso("No se pudo actualizar: " + (err as Error).message); setOcupado(false); }
        }}>{ocupado ? "Leyendo…" : "↻ Actualizar"}</button>
      )}
    </div>
  );
}

/** Personalizar: qué tarjetas salen arriba (y en qué orden), qué filas tiene la tabla y objetivos propios. Se guarda para todo el equipo. */
export function Personalizar({ defs, cfg, obj, anio, onGuardar, onCerrar }: {
  defs: Def[]; cfg: Required<Pick<CfgPanel, "tarjetas" | "ocultas">> & CfgPanel; obj: Objetivos; anio: number;
  onGuardar: (c: CfgPanel) => Promise<void>; onCerrar: () => void;
}) {
  const [tar, setTar] = useState<string[]>(cfg.tarjetas);
  const [ocu, setOcu] = useState<string[]>(cfg.ocultas);
  const [ob, setOb] = useState<Record<string, string>>(Object.fromEntries(Object.entries(cfg.obj ?? {}).map(([k, v]) => [k, String(v)])));
  const [ocupado, setOcupado] = useState(false);
  const mover = (k: string, d: number) => setTar((t) => { const i = t.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= t.length) return t; const n = [...t]; [n[i], n[j]] = [n[j], n[i]]; return n; });
  return (
    <div className="con-ovl" role="dialog" aria-label="Personalizar el panel" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="con-modal mt-pers">
        <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
        <h2>Personalizar el panel</h2>
        <p className="meta">Lo ve así todo el equipo. Las cifras y fórmulas no se cambian aquí: cada métrica está definida una sola vez.</p>
        <h3>Tarjetas de arriba</h3>
        <ol className="mt-orden">
          {tar.map((k) => { const d = defs.find((x) => x.k === k); return d && (
            <li key={k}><span>{d.t}</span>
              <button type="button" className="btn ghost" onClick={() => mover(k, -1)} aria-label="Subir">↑</button>
              <button type="button" className="btn ghost" onClick={() => mover(k, 1)} aria-label="Bajar">↓</button>
              <button type="button" className="btn ghost" onClick={() => setTar(tar.filter((x) => x !== k))} aria-label="Quitar">✕</button>
            </li>); })}
        </ol>
        <h3>Todas las métricas</h3>
        <table className="mt-pers-t">
          <thead><tr><th>Métrica</th><th>Tarjeta</th><th>En la tabla</th><th>Objetivo/mes</th></tr></thead>
          <tbody>
            {defs.map((d) => {
              const del = d.obj ? obj.mes.get(`${d.obj}|${anio}`) : undefined;
              return (
                <tr key={d.k}>
                  <td>{d.t}<span className="meta"> · {d.g}</span></td>
                  <td><input type="checkbox" checked={tar.includes(d.k)} onChange={(e) => setTar(e.target.checked ? [...tar, d.k] : tar.filter((x) => x !== d.k))} /></td>
                  <td><input type="checkbox" checked={!ocu.includes(d.k)} onChange={(e) => setOcu(e.target.checked ? ocu.filter((x) => x !== d.k) : [...ocu, d.k])} /></td>
                  <td><input className="mt-obj" inputMode="decimal" value={ob[d.k] ?? ""} placeholder={del != null ? `${fmt(del, d.fmt)} (Sheet)` : "—"}
                    onChange={(e) => setOb({ ...ob, [d.k]: e.target.value })} title={d.fmt === "pct" ? "En tanto por uno: 0,45 = 45 %" : undefined} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="acciones">
          <button type="button" className="btn primary" disabled={ocupado} onClick={async () => {
            setOcupado(true);
            const o: Record<string, number> = {};
            for (const [k, v] of Object.entries(ob)) { const n = Number(v.replace(/\./g, "").replace(",", ".")); if (v.trim() && Number.isFinite(n)) o[k] = n; }
            try { await onGuardar({ tarjetas: tar, ocultas: ocu, obj: o }); onCerrar(); } finally { setOcupado(false); }
          }}>{ocupado ? "Guardando…" : "Guardar"}</button>
          <button type="button" className="btn ghost" onClick={() => { setTar(defs.filter((d) => d.tarjeta).map((d) => d.k)); setOcu([]); setOb({}); }}>Volver a lo de partida</button>
        </div>
      </div>
    </div>
  );
}

export const mesTexto = (anio: number, mes: number) => (mes ? `${MESES_LARGOS[mes - 1]} ${anio}` : `todo ${anio}`);
export { MESES_CORTOS };
