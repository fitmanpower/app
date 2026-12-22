"use client";
// Test A/B de una landing: versiones, reparto de visitas, empezar/pausar y resultados con la probabilidad de que
// cada versión sea mejor que la A. La versión A es la propia página.
import { useEffect, useState } from "react";
import { leerResultadosAB, type DiaAB } from "../datos";
import type { TestAB } from "../modelo";

export type Totales = { visitas: number; clics: number; conversiones: number };

/** Probabilidad (0-1) de que la tasa de b sea mayor que la de a (aproximación normal de dos proporciones). */
export function probMejor(xa: number, na: number, xb: number, nb: number): number | null {
  if (na < 1 || nb < 1) return null;
  const pa = xa / na, pb = xb / nb;
  const se = Math.sqrt((pa * (1 - pa)) / na + (pb * (1 - pb)) / nb);
  if (!se) return pb > pa ? 1 : pb < pa ? 0 : 0.5;
  const z = (pb - pa) / se;
  // Φ(z) con la aproximación de Abramowitz-Stegun (error < 1e-7).
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - q : q;
}

const pct = (x: number, n: number) => (n ? ((x / n) * 100).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " %" : "—");

export function PanelAB({ pid, ab, ver, editor, publicadas, onVer, onPesos, onActivo, onQuedarse, onBorrar, onCrear }: {
  pid: string; ab: TestAB | null; ver: string; editor: boolean;
  /** Cada versión tiene ya su copia publicada (sin cambios pendientes). */
  publicadas: boolean;
  onVer: (v: string) => void; onPesos: (p: Record<string, number>) => void; onActivo: (a: boolean) => void;
  onQuedarse: (v: string) => void; onBorrar: (v: string) => void; onCrear: () => void;
}) {
  const [dias, setDias] = useState<DiaAB[] | null>(null);
  const activo = !!ab?.activo;
  useEffect(() => {
    if (!ab?.desde) return;
    let vivo = true;
    const leer = () => leerResultadosAB(pid, ab.desde).then((d) => { if (vivo) setDias(d); }, () => { if (vivo) setDias([]); });
    leer();
    const t = activo ? setInterval(leer, 30000) : null;
    return () => { vivo = false; if (t) clearInterval(t); };
  }, [pid, ab?.desde, activo]);

  if (!ab || !ab.variantes.length) return <div className="lpe-datos lpe-ab">
    <b>🧪 Test A/B</b>
    <p className="frm-mut">Crea una segunda versión de esta página (otro titular, otro vídeo, otro botón…). La mitad de las visitas verá cada una
      y la app te dice cuál consigue más clics y registros. Cada persona ve siempre la misma versión y la página sigue cargando igual de rápido.</p>
    {editor && <button type="button" className="btn mini primary" onClick={onCrear}>＋ Crear versión B (copia de esta)</button>}
  </div>;

  const ids = ["a", ...ab.variantes.map((v) => v.id)];
  const nombre = (id: string) => id === "a" ? "Versión A (original)" : ab.variantes.find((v) => v.id === id)?.nombre ?? id.toUpperCase();
  const tot: Record<string, Totales> = Object.fromEntries(ids.map((id) => [id, { visitas: 0, clics: 0, conversiones: 0 }]));
  const filas = ab.desde ? dias : [];
  for (const d of filas ?? []) { const x = tot[d.variante]; if (x) { x.visitas += d.visitas; x.clics += d.clics; x.conversiones += d.conversiones; } }
  const conRegistros = ids.some((id) => tot[id].conversiones > 0);
  const meta = (x: Totales) => conRegistros ? x.conversiones : x.clics;
  const suma = ids.reduce((s, id) => s + Math.max(0, ab.pesos[id] ?? 0), 0) || 1;
  const pesoDe = (id: string) => Math.round(((ab.pesos[id] ?? 0) / suma) * 100);
  const ponerPeso = (id: string, v: number) => {
    // Pasos de 10 %; lo que sobra se reparte entre las demás.
    const p = Math.max(0, Math.min(100, Math.round(v / 10) * 10));
    const otros = ids.filter((x) => x !== id), resto = 100 - p;
    const base = Math.floor(resto / 10 / otros.length) * 10;
    let extra = resto - base * otros.length;
    const n: Record<string, number> = { [id]: p };
    for (const o of otros) { n[o] = base + (extra > 0 ? 10 : 0); extra -= 10; }
    onPesos(n);
  };

  return <div className="lpe-datos lpe-ab">
    <div className="lpe-fila"><b>🧪 Test A/B</b><span style={{ flex: 1 }} />
      <span className={"lpe-ab-estado" + (activo ? " on" : "")}>{activo ? "● En marcha" : "En pausa"}</span></div>
    {editor && (activo
      ? <button type="button" className="btn mini" onClick={() => onActivo(false)}>⏸ Pausar (todos ven la A)</button>
      : <button type="button" className="btn mini primary" disabled={!publicadas} onClick={() => onActivo(true)}
          title={publicadas ? "" : "Publica primero los cambios"}>▶ Empezar el test</button>)}
    {!activo && !publicadas && <small className="frm-mut">Pulsa «Publicar cambios» arriba para publicar todas las versiones y luego empieza el test.</small>}
    <table className="lpe-ab-tabla">
      <thead><tr><th>Versión</th><th title="Parte de las visitas que la ven">Reparto</th><th>Visitas</th><th title="Visitas que pulsan algún botón">Clic</th><th title="Visitas que terminan un formulario de la app dentro de la página">Registro</th></tr></thead>
      <tbody>{ids.map((id) => {
        const x = tot[id], pr = id === "a" ? null : probMejor(meta(tot.a), tot.a.visitas, meta(x), x.visitas);
        const gana = pr !== null && x.visitas >= 100 && tot.a.visitas >= 100 && pr >= 0.95;
        const pierde = pr !== null && x.visitas >= 100 && tot.a.visitas >= 100 && pr <= 0.05;
        return <tr key={id} aria-current={ver === id}>
          <td><button type="button" className="lpe-ab-ver" onClick={() => onVer(id)} title="Editar esta versión">{nombre(id)}</button>
            {pr !== null && <small className={gana ? "lpe-ab-gana" : pierde ? "lpe-ab-pierde" : "frm-mut"}>
              {gana ? "🏆 " : ""}{Math.round(pr * 100)} % de ser mejor que la A</small>}</td>
          <td><select value={pesoDe(id)} disabled={!editor} onChange={(e) => ponerPeso(id, Number(e.target.value))}>
            {Array.from({ length: 11 }, (_, i) => i * 10).map((n) => <option key={n} value={n}>{n} %</option>)}</select></td>
          <td>{x.visitas}</td><td>{pct(x.clics, x.visitas)}</td><td>{pct(x.conversiones, x.visitas)}</td>
        </tr>;
      })}</tbody>
    </table>
    <small className="frm-mut">{filas === null ? "Cargando resultados…" : ab.desde
      ? `Desde el ${new Date(ab.desde).toLocaleDateString("es-ES")}. Se compara ${conRegistros ? "el % de registro" : "el % de clic"}; la ganadora es fiable a partir de unas 100 visitas por versión y un 95 %.`
      : "Aún sin datos: empieza el test para que se repartan las visitas."}</small>
    {editor && <div className="lpe-ab-acciones">
      {ab.variantes.length < 3 && <button type="button" className="btn mini ghost" onClick={onCrear}>＋ Otra versión</button>}
      {ver !== "a" && <button type="button" className="btn mini ghost" onClick={() => onBorrar(ver)}>🗑 Borrar «{nombre(ver)}»</button>}
      <button type="button" className="btn mini" onClick={() => onQuedarse(ver)} title="Termina el test: esta versión pasa a ser la página para todos">✓ Quedarme con «{nombre(ver)}»</button>
    </div>}
  </div>;
}
