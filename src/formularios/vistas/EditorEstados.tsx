"use client";
// Editor de la clasificación de respuestas de un formulario: nombres, colores, orden, estado inicial y de descarte.
import { useState } from "react";
import { claveEstado, COLORES, PRESETS, type Color, type EstadoDef } from "../estados";
import { TIPOS_FORM } from "../datos";

export function EditorEstados({ estados, enUso, onGuardar }: {
  estados: EstadoDef[];
  /** Cuántas respuestas hay en cada estado (para no borrar uno con respuestas sin avisar). */
  enUso: Record<string, number>;
  onGuardar: (l: EstadoDef[]) => Promise<void>;
}) {
  const [l, setL] = useState<EstadoDef[]>(estados);
  const [guardando, setGuardando] = useState(false);
  const cambiado = JSON.stringify(l) !== JSON.stringify(estados);

  const poner = (i: number, x: Partial<EstadoDef>) => setL((a) => a.map((y, j) => (j === i ? { ...y, ...x } : y)));
  const rol = (i: number, r: EstadoDef["rol"] | "") => setL((a) => a.map((y, j) => {
    if (j === i) { const z = { ...y }; if (r) z.rol = r; else delete z.rol; return z; }
    if (r && y.rol === r) { const z = { ...y }; delete z.rol; return z; } // solo uno inicial y uno de descarte
    return y;
  }));
  const mover = (i: number, d: number) => setL((a) => { const b = [...a]; const j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; });
  const quitar = (i: number) => {
    const x = l[i];
    if (l.length <= 1) return;
    if (enUso[x.k] && !window.confirm(`Hay ${enUso[x.k]} respuestas en «${x.t}». Si lo quitas, seguirán guardadas con ese estado (saldrá en gris) hasta que las cambies. ¿Quitarlo?`)) return;
    setL((a) => a.filter((_, j) => j !== i));
  };
  const anadir = () => setL((a) => [...a, { k: claveEstado("Nuevo estado", a.map((x) => x.k)), t: "Nuevo estado", color: "azul" }]);
  const plantilla = (tipo: string) => {
    if (!window.confirm("Se cambia la lista por la de esa plantilla. Las respuestas no se tocan. ¿Seguir?")) return;
    setL((PRESETS[tipo] ?? PRESETS.otro).map((x) => ({ ...x })));
  };
  const guardar = async () => {
    const limpia = l.map((x) => ({ ...x, t: x.t.trim() || x.k }));
    if (!limpia.some((x) => x.rol === "inicial")) limpia[0] = { ...limpia[0], rol: "inicial" };
    setGuardando(true);
    try { await onGuardar(limpia); setL(limpia); } finally { setGuardando(false); }
  };

  return (
    <div className="frm-estados-ed">
      <small className="frm-mut">Así se clasifican las respuestas de este formulario. Las nuevas entran en el estado «inicial»; las que eliminan las reglas van al de «descarte» (si no hay, se quedan en el inicial marcadas con ⛔).</small>
      {l.map((x, i) => (
        <div key={x.k} className="frm-estado-fila">
          <span className={"est est-" + x.color}>{x.t || "—"}</span>
          <input type="text" value={x.t} aria-label="Nombre" onChange={(e) => poner(i, { t: e.target.value.slice(0, 40) })} />
          <select value={x.color} aria-label="Color" onChange={(e) => poner(i, { color: e.target.value as Color })}>{COLORES.map((c) => <option key={c.k} value={c.k}>{c.t}</option>)}</select>
          <select value={x.rol ?? ""} aria-label="Papel" onChange={(e) => rol(i, e.target.value as EstadoDef["rol"] | "")}>
            <option value="">Normal</option><option value="inicial">Inicial (entran aquí)</option><option value="descarte">Descarte (reglas)</option>
          </select>
          <button type="button" className="btn mini" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir">↑</button>
          <button type="button" className="btn mini" onClick={() => mover(i, 1)} disabled={i === l.length - 1} aria-label="Bajar">↓</button>
          <button type="button" className="btn mini danger" onClick={() => quitar(i)} disabled={l.length <= 1} aria-label="Quitar">✕</button>
        </div>
      ))}
      <div className="frm-fila">
        <button type="button" className="btn mini" onClick={anadir}>+ Añadir estado</button>
        <select defaultValue="" onChange={(e) => { if (e.target.value) plantilla(e.target.value); e.target.value = ""; }} aria-label="Usar plantilla">
          <option value="">Usar la de…</option>{TIPOS_FORM.map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}
        </select>
        <span className="sp" />
        {cambiado && <button type="button" className="btn mini ghost" onClick={() => setL(estados)}>Deshacer</button>}
        <button type="button" className="btn mini primary" disabled={!cambiado || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar clasificación"}</button>
      </div>
    </div>
  );
}
