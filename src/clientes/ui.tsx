"use client";
// Piezas de interfaz comunes del módulo Clientes: iconos, campos de formulario, tabla con búsqueda y orden.
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ini, P } from "./base";

export function Icono({ k, style, className }: { k?: string; style?: React.CSSProperties; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={style} className={className} dangerouslySetInnerHTML={{ __html: (k && P[k]) || "" }} />
  );
}

export function Who({ c, sub, href }: { c?: any; sub?: React.ReactNode; href?: string }) {
  const cuerpo = (
    <div className="who">
      <span className={"av " + (c ? "y" : "")}>{ini(c?.name)}</span>
      <div><b>{c?.name || "—"}</b>{sub ? <small>{sub}</small> : null}</div>
    </div>
  );
  return href ? <Link href={href} style={{ textDecoration: "none" }}>{cuerpo}</Link> : cuerpo;
}

export const Meter = ({ v }: { v: number | null }) =>
  v == null ? <span className="muted">—</span> : <><span className="meter"><i style={{ width: v + "%" }} /></span><b>{v}%</b></>;

export const Pill = ({ k, children, style }: { k?: string; children: React.ReactNode; style?: React.CSSProperties }) =>
  <span className={"pill " + (k || "")} style={style}>{children}</span>;

type Opcion = string | number | [string | number, string];
const parOpcion = (o: Opcion): [string, string] => (Array.isArray(o) ? [String(o[0]), o[1]] : [String(o), String(o)]);

type Base = { n: string; l: React.ReactNode; v?: any; req?: boolean; x?: Record<string, any> };
export const Fld = ({ n, l, v, t = "text", req, x }: Base & { t?: string }) => (
  <label>{l}<input id={"f-" + n} name={n} type={t} defaultValue={v ?? ""} required={req} {...x} /></label>
);
export const Sel = ({ n, l, v, opts, req, x, onChange }: Base & { opts: Opcion[]; onChange?: (v: string) => void }) => (
  <label>{l}
    <select id={"f-" + n} name={n} defaultValue={v == null ? undefined : String(v)} required={req} onChange={onChange && ((e) => onChange(e.target.value))} {...x}>
      {opts.map((o) => { const [val, lab] = parOpcion(o); return <option key={val} value={val}>{lab}</option>; })}
    </select>
  </label>
);
export const Ta = ({ n, l, v, req, x }: Base) => (
  <label>{l}<textarea id={"f-" + n} name={n} defaultValue={v || ""} required={req} {...x} /></label>
);
export const Check = ({ n, l, v, value = "1" }: { n: string; l: React.ReactNode; v?: boolean; value?: string }) => (
  <label style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 500 }}>
    <input type="checkbox" name={n} value={value} defaultChecked={!!v} style={{ width: 20, minHeight: 20 }} />{l}
  </label>
);

export type Columna<T> = { l: React.ReactNode; v: (r: T) => React.ReactNode; s?: (r: T) => any };
export function Tabla<T extends { id: string }>({ cols, rows, find, ph, href, actions, empty, per = 10 }: {
  cols: Columna<T>[]; rows: T[]; find?: (r: T) => string; ph?: string; href?: (r: T) => string; actions?: React.ReactNode; empty?: string; per?: number;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [s, setS] = useState<number | null>(null);
  const [d, setD] = useState(1);
  const [p, setP] = useState(0);
  let rs = rows;
  if (q && find) { const ql = q.toLowerCase(); rs = rs.filter((r) => find(r).toLowerCase().includes(ql)); }
  if (s != null) { const c = cols[s]; rs = rs.slice().sort((a, b) => { const x = c.s!(a), y = c.s!(b); return (x > y ? 1 : x < y ? -1 : 0) * d; }); }
  const pages = Math.max(1, Math.ceil(rs.length / per));
  const pg = Math.min(p, pages - 1);
  const vis = rs.slice(pg * per, pg * per + per);
  return (
    <>
      <div className="tbar">
        {find && <div className="search"><Icono k="search" /><input value={q} onChange={(e) => { setQ(e.target.value); setP(0); }} placeholder={ph || "Buscar…"} aria-label={ph || "Buscar"} /></div>}
        <span className="sp" />{actions}
      </div>
      {rs.length ? (
        <>
          <div className="scroll"><table className="stack">
            <thead><tr>{cols.map((c, i) => <th key={i}>{c.s ? <button onClick={() => { if (s === i) setD(-d); else { setS(i); setD(1); } }}>{c.l}{s === i ? (d > 0 ? " ↑" : " ↓") : ""}</button> : c.l}</th>)}</tr></thead>
            <tbody>{vis.map((r) => (
              <tr key={r.id} className={href ? "click" : ""} onClick={href ? () => router.push(href(r)) : undefined}>
                {cols.map((c, i) => <td key={i} data-l={typeof c.l === "string" ? c.l : ""}>{c.v(r)}</td>)}
              </tr>
            ))}</tbody>
          </table></div>
          <div className="pager">
            <span className="muted">Mostrando {pg * per + 1}–{Math.min(rs.length, pg * per + per)} de {rs.length}</span>
            {pages > 1 && <div className="row">
              <button className="s ic" aria-label="Página anterior" disabled={!pg} onClick={() => setP(pg - 1)}><Icono k="left" /></button>
              <span className="muted">{pg + 1} / {pages}</span>
              <button className="s ic" aria-label="Página siguiente" disabled={pg >= pages - 1} onClick={() => setP(pg + 1)}><Icono k="right" /></button>
            </div>}
          </div>
        </>
      ) : <p className="muted">{rows.length ? "Ningún resultado para esa búsqueda." : empty || "Todavía no hay nada aquí."}</p>}
    </>
  );
}

export function Pestanas({ tabs, on, set }: { tabs: [string, React.ReactNode][]; on: string; set: (k: string) => void }) {
  return <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={on === k ? "on" : ""} onClick={() => set(k)}>{l}</button>)}</div>;
}
