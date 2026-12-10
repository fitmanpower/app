"use client";
// Editor de métricas de un embudo: crear, ordenar, agrupar y definir cada métrica (a mano, automática o fórmula),
// su formato, objetivo, si es mejor alta o baja y los % que se enseñan debajo («% respecto al paso anterior»).
import { useMemo, useState } from "react";
import { claveDe, validarFormula, FORMATOS, FUENTES, type Formato, type Metrica, type Origen } from "../../embudos/logica";
import { aTexto, leerNumero } from "../../embudos/logica";

type Props = { inicial: Metrica[]; editor: boolean; onGuardar: (ms: Metrica[]) => Promise<void> };

export function EditorMetricas({ inicial, editor, onGuardar }: Props) {
  const [ms, setMs] = useState<Metrica[]>(inicial);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [foco, setFoco] = useState<number | null>(null);
  const [nuevas, setNuevas] = useState<Set<string>>(new Set());
  const cambiado = JSON.stringify(ms) !== JSON.stringify(inicial);
  const ks = ms.map((m) => m.k);
  const grupos = [...new Set(ms.map((m) => m.g).filter(Boolean))];

  const errores = useMemo(() => ms.map((m) => {
    if (!m.n.trim()) return "Falta el nombre";
    if (m.origen === "formula" && !m.f?.trim()) return "Escribe la fórmula";
    if (m.f?.trim()) return validarFormula(m.f, ks, m.k);
    if (m.origen === "auto" && !m.fuente) return "Elige de dónde sale";
    return null;
  }), [ms, ks]);
  const hayErrores = errores.some(Boolean);

  const cambiar = (i: number, c: Partial<Metrica>) => setMs(ms.map((m, j) => (j === i ? limpiar({ ...m, ...c }) : m)));
  const mover = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= ms.length) return; const n = [...ms]; [n[i], n[j]] = [n[j], n[i]]; setMs(n); };
  /** Una métrica nueva toma su código del nombre al salir del cuadro (las ya guardadas no cambian de código para no romper fórmulas). */
  const fijarClave = (i: number) => {
    const m = ms[i];
    if (!nuevas.has(m.k) || !m.n.trim()) return;
    const k = claveDe(m.n, ks.filter((x) => x !== m.k));
    if (k === m.k) return;
    const re = new RegExp(`\\b${m.k}\\b`, "g");
    setMs(ms.map((x, j) => (j === i ? { ...x, k } : { ...x, f: x.f?.replace(re, k), rel: x.rel?.map((r) => (r.k === m.k ? { ...r, k } : r)) })));
    const n = new Set(nuevas); n.delete(m.k); n.add(k); setNuevas(n);
  };
  const quitar = (i: number) => {
    const k = ms[i].k;
    const usan = ms.filter((m, j) => j !== i && (m.f?.match(new RegExp(`\\b${k}\\b`)) || m.rel?.some((r) => r.k === k))).map((m) => m.n);
    if (usan.length && !confirm(`«${ms[i].n}» se usa en: ${usan.join(", ")}. ¿Borrarla igualmente?`)) return;
    setMs(ms.filter((_, j) => j !== i).map((m) => ({ ...m, rel: m.rel?.filter((r) => r.k !== k) })));
  };
  const anadir = () => {
    const g = ms[ms.length - 1]?.g ?? "General";
    const k = claveDe("nueva", ks);
    setNuevas(new Set(nuevas).add(k));
    setMs([...ms, { k, n: "", g, origen: "manual", fmt: "num" }]);
    setFoco(ms.length);
  };
  const guardar = async () => {
    setGuardando(true); setFallo(null);
    try { await onGuardar(ms); } catch (e) { setFallo((e as Error).message); }
    setGuardando(false);
  };

  return (
    <>
      <p className="sub">
        Cada métrica sale de una de tres formas: <b>a mano</b> (la metes en la tabla), <b>automática</b> (la trae una conexión, p. ej. Meta Ads) o <b>fórmula</b> (se calcula con otras: escribe su código, por ejemplo <code>inversion / leads</code>; vale + − * / y paréntesis).
        En «% debajo» eliges respecto a qué métricas quieres ver el porcentaje (p. ej. entradas al WhatsApp en % de clics).
      </p>
      <datalist id="grupos-metricas">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
      <div className="met-ed">
        {ms.map((m, i) => (
          <Fila key={i} m={m} i={i} total={ms.length} otras={ms.filter((x) => x.k !== m.k)} error={errores[i]} editor={editor} foco={foco === i}
            onCambiar={(c) => cambiar(i, c)} onNombreListo={() => fijarClave(i)} onMover={(d) => mover(i, d)} onQuitar={() => quitar(i)} />
        ))}
      </div>
      {editor && (
        <div className="bar" style={{ position: "sticky", bottom: 0, background: "var(--bg)", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
          <button className="btn" type="button" onClick={anadir}>+ Métrica</button>
          <span className="sp" />
          {hayErrores && <span className="err">Corrige lo marcado en rojo para guardar</span>}
          {fallo && <span className="err">{fallo}</span>}
          {cambiado && <button className="btn ghost" type="button" onClick={() => setMs(inicial)}>Descartar cambios</button>}
          <button className="btn primary" type="button" disabled={!cambiado || hayErrores || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar métricas"}</button>
        </div>
      )}
    </>
  );
}

/** Quita campos que no aplican al origen elegido. */
function limpiar(m: Metrica): Metrica {
  const r = { ...m };
  if (r.origen !== "auto") delete r.fuente;
  if (r.origen === "manual" && !r.f) delete r.f;
  if (!r.rel?.length) delete r.rel;
  if (r.obj == null) delete r.obj;
  return r;
}

function Fila({ m, i, total, otras, error, editor, foco, onCambiar, onNombreListo, onMover, onQuitar }: {
  m: Metrica; i: number; total: number; otras: Metrica[]; error: string | null; editor: boolean; foco: boolean;
  onCambiar: (c: Partial<Metrica>) => void; onNombreListo: () => void; onMover: (d: -1 | 1) => void; onQuitar: () => void;
}) {
  const [objTxt, setObjTxt] = useState<string | null>(null);
  const dis = !editor;
  const meterEnFormula = (k: string) => onCambiar({ f: ((m.f ?? "").trim() + (m.f?.trim() ? " " : "") + k).trim() });
  return (
    <div className="met-row">
      <div className="mv">
        <button type="button" aria-label="Subir" disabled={dis || i === 0} onClick={() => onMover(-1)}>▲</button>
        <button type="button" aria-label="Bajar" disabled={dis || i === total - 1} onClick={() => onMover(1)}>▼</button>
      </div>
      <input type="text" aria-label="Nombre" placeholder="Nombre de la métrica" value={m.n} disabled={dis} autoFocus={foco}
        onChange={(e) => onCambiar({ n: e.target.value })} onBlur={onNombreListo} />
      <input type="text" aria-label="Grupo" placeholder="Grupo" list="grupos-metricas" value={m.g} disabled={dis} onChange={(e) => onCambiar({ g: e.target.value })} />
      <select aria-label="De dónde sale" value={m.origen} disabled={dis}
        onChange={(e) => { const o = e.target.value as Origen; onCambiar({ origen: o, ...(o === "auto" && !m.fuente ? { fuente: FUENTES[0].k, fmt: FUENTES[0].fmt } : {}) }); }}>
        <option value="manual">A mano</option>
        <option value="auto">Automática</option>
        <option value="formula">Fórmula</option>
      </select>
      {m.origen === "auto" ? (
        <select aria-label="Fuente" value={m.fuente ?? ""} disabled={dis} onChange={(e) => { const f = FUENTES.find((x) => x.k === e.target.value); onCambiar({ fuente: e.target.value, ...(f ? { fmt: f.fmt } : {}) }); }}>
          {FUENTES.map((f) => <option key={f.k} value={f.k}>{f.t}</option>)}
        </select>
      ) : m.origen === "formula" ? (
        <input type="text" aria-label="Fórmula" placeholder="p. ej. inversion / leads" value={m.f ?? ""} disabled={dis} onChange={(e) => onCambiar({ f: e.target.value })}
          style={{ fontFamily: "ui-monospace,monospace" }} className={error ? "mal" : ""} />
      ) : <span className="meta">Se mete en la tabla</span>}
      <select aria-label="Formato" value={m.fmt} disabled={dis} onChange={(e) => onCambiar({ fmt: e.target.value as Formato })}>
        {FORMATOS.map((f) => <option key={f.k} value={f.k}>{f.t}</option>)}
      </select>
      <button className="btn ghost danger" type="button" disabled={dis} onClick={onQuitar} aria-label={`Borrar ${m.n}`}>✕</button>
      {error && <span className="err">{error}</span>}

      <div className="ext">
        <code title="Código para usar esta métrica en fórmulas">{m.k}</code>
        {m.origen === "formula" && editor && (
          <span className="chips" aria-label="Insertar métrica en la fórmula">
            {otras.slice(0, 40).map((o) => <button key={o.k} type="button" title={o.n} onClick={() => meterEnFormula(o.k)}>{o.k}</button>)}
          </span>
        )}
        <label>Mejor
          <select value={m.mejor ?? ""} disabled={dis} onChange={(e) => onCambiar({ mejor: e.target.value as Metrica["mejor"] })}>
            <option value="">sin color</option><option value="alto">alto</option><option value="bajo">bajo</option>
          </select>
        </label>
        <label>Objetivo
          <input type="text" inputMode="decimal" style={{ width: 90 }} disabled={dis} placeholder="—"
            value={objTxt ?? aTexto(m.obj, m.fmt)} onChange={(e) => setObjTxt(e.target.value)}
            onBlur={() => { if (objTxt == null) return; const n = leerNumero(objTxt, m.fmt); if (!Number.isNaN(n)) onCambiar({ obj: n }); setObjTxt(null); }} />
        </label>
        <span>% debajo:</span>
        {m.rel?.map((r, j) => (
          <span key={r.k} className="pill">
            {otras.find((o) => o.k === r.k)?.n ?? r.k}
            <input type="text" aria-label="Texto" value={r.t} disabled={dis} style={{ width: 110, minHeight: 28, padding: "2px 6px" }}
              onChange={(e) => onCambiar({ rel: m.rel!.map((x, n) => (n === j ? { ...x, t: e.target.value } : x)) })} />
            {editor && <button type="button" className="btn ghost" style={{ minHeight: 24, padding: "0 4px" }} aria-label="Quitar" onClick={() => onCambiar({ rel: m.rel!.filter((_, n) => n !== j) })}>✕</button>}
          </span>
        ))}
        {editor && (
          <select aria-label="Añadir % respecto a" value="" onChange={(e) => { const o = otras.find((x) => x.k === e.target.value); if (o) onCambiar({ rel: [...(m.rel ?? []), { k: o.k, t: "de " + o.n.toLowerCase() }] }); }}>
            <option value="">+ añadir…</option>
            {otras.filter((o) => !m.rel?.some((r) => r.k === o.k)).map((o) => <option key={o.k} value={o.k}>{o.n || o.k}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}
