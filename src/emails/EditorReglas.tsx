"use client";
// Constructor de condiciones en frases: «Ha abierto algún email en los últimos 30 días». Sirve para segmentos y secuencias.
import { TIPOS, tipoDe, type Catalogo, type Regla, type Reglas } from "./reglas";

export function EditorReglas({ rs, cambiar, cat, vacio, disabled }: { rs: Reglas; cambiar: (r: Reglas) => void; cat: Catalogo; vacio?: string; disabled?: boolean }) {
  const una = (i: number, x: Partial<Regla>) => cambiar({ ...rs, reglas: rs.reglas.map((r, j) => (j === i ? { ...r, ...x } : r)) });
  const grupos = [...new Set(TIPOS.map((t) => t.g))];
  return <fieldset className="em-reglas" disabled={disabled}>
    {rs.reglas.length > 1 && <div className="em-fila"><span>Se tienen que cumplir</span><select aria-label="Cómo se combinan" value={rs.modo} onChange={(e) => cambiar({ ...rs, modo: e.target.value as Reglas["modo"] })}><option value="todas">todas</option><option value="alguna">alguna, con una basta</option></select></div>}
    {!rs.reglas.length && vacio && <p className="em-mut">{vacio}</p>}
    {rs.reglas.map((r, i) => { const t = tipoDe(r.c); return <div key={i} className="em-regla">
      <select aria-label="Condición" value={`${r.c}|${r.op}`} onChange={(e) => { const [c, op] = e.target.value.split("|"); const mismo = c === r.c; una(i, { c, op: op as Regla["op"], ...(mismo ? {} : { v: undefined, n: c === "sin_abrir" ? 5 : 1, dias: c === "alta" ? 30 : 0 }) }); }}>
        {grupos.map((g) => <optgroup key={g} label={g}>{TIPOS.filter((x) => x.g === g).flatMap((x) => [<option key={x.c + "si"} value={`${x.c}|si`}>{x.si}</option>, <option key={x.c + "no"} value={`${x.c}|no`}>{x.no}</option>])}</optgroup>)}
      </select>
      {t?.elige && <Elegir v={r.v ?? ""} ops={cat[t.elige]} vacio={t.opcional ? "en cualquier estado" : "Elige…"} cambiar={(v) => una(i, { v })} />}
      {t?.libre && <input aria-label="Valor" list={r.c === "etiqueta" ? "em-etiquetas" : undefined} placeholder={t.libre} value={r.v ?? ""} onChange={(e) => una(i, { v: e.target.value })} />}
      {t?.n && <span className="em-num"><input type="number" aria-label="Cuántos" min={1} max={1000} value={r.n ?? 1} onChange={(e) => una(i, { n: Math.max(1, Math.round(+e.target.value) || 1) })} /> {t.n}</span>}
      {t?.dias && <span className="em-num">{r.c === "alta" ? <><input type="number" aria-label="Días" min={1} max={3650} value={r.dias || 1} onChange={(e) => una(i, { dias: Math.max(1, Math.round(+e.target.value) || 1) })} /> días</>
        : <select aria-label="Desde cuándo" value={r.dias ?? 0} onChange={(e) => una(i, { dias: +e.target.value })}><option value={0}>alguna vez</option>{[1, 3, 7, 15, 30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>en los últimos {d === 1 ? "24 h" : `${d} días`}</option>)}</select>}</span>}
      <button type="button" className="btn mini ghost" aria-label="Quitar condición" onClick={() => cambiar({ ...rs, reglas: rs.reglas.filter((_, j) => j !== i) })}>✕</button>
    </div>; })}
    <datalist id="em-etiquetas">{cat.etiquetas.map((e) => <option key={e.v} value={e.v} />)}</datalist>
    <button type="button" className="btn mini" onClick={() => cambiar({ ...rs, reglas: [...rs.reglas, { c: "abrio", op: "si", dias: 30 }] })}>+ Condición</button>
  </fieldset>;
}
export function Elegir({ v, ops, vacio = "Elige…", cambiar, etiqueta = "Cuál" }: { v: string; ops: { v: string; t: string }[]; vacio?: string; cambiar: (v: string) => void; etiqueta?: string }) {
  return <select aria-label={etiqueta} value={v} onChange={(e) => cambiar(e.target.value)}><option value="">{vacio}</option>{v && !ops.some((o) => o.v === v) && <option value={v}>(ya no existe)</option>}{ops.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select>;
}
