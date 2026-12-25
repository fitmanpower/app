"use client";
// Clientes con su LTV, y aviso de nombres que parecen la misma persona (dos fichas para una clienta bajan el LTV).
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFinanzas } from "./Contexto";
import { cambiarCliente, unirClientes } from "./datos";
import { dia, euros } from "./formato";
import { claveEquipo, posiblesDuplicados, type Ficha } from "./logica";

const COLS: { k: string; t: string; v: (f: Ficha) => number | string }[] = [
  { k: "ltv", t: "LTV (cobrado)", v: (f) => f.ltv },
  { k: "contratado", t: "Contratado", v: (f) => f.contratado },
  { k: "previsto", t: "Previsto", v: (f) => f.previsto },
  { k: "programas", t: "Programas", v: (f) => f.altas + f.renovaciones },
  { k: "renovaciones", t: "Renovaciones", v: (f) => f.renovaciones },
  { k: "desde", t: "Primer pago", v: (f) => f.desde ?? "" },
  { k: "hasta", t: "Último pago", v: (f) => f.hasta ?? "" },
];

export function VistaClientes() {
  const { fichas, clientes, edita, hacer } = useFinanzas();
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState({ k: "ltv", asc: false });
  const [n, setN] = useState(200);
  const [ocupado, setOcupado] = useState(false);
  const [verDup, setVerDup] = useState(false);
  const por = useMemo(() => new Map(fichas.map((f) => [f.cliente.id, f])), [fichas]);
  const dups = useMemo(() => posiblesDuplicados(clientes.filter((c) => por.has(c.id))), [clientes, por]);
  const lista = useMemo(() => {
    const ws = claveEquipo(q).split(" ").filter(Boolean);
    const v = COLS.find((c) => c.k === orden.k)?.v ?? ((f: Ficha) => f.cliente.nombre);
    return fichas.filter((f) => ws.every((w) => claveEquipo(f.cliente.nombre).includes(w))).sort((a, b) => {
      const x = v(a), y = v(b), r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "es");
      return orden.asc ? r : -r;
    });
  }, [fichas, q, orden]);
  const hazlo = async (fn: () => Promise<void>, ok: string) => { setOcupado(true); await hacer(fn, ok); setOcupado(false); };
  const cab = (k: string, t: string, num = true) => (
    <th key={k} className={num ? "n" : undefined} aria-sort={orden.k === k ? (orden.asc ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => setOrden((o) => ({ k, asc: o.k === k ? !o.asc : !num }))}>{t}{orden.k === k ? (orden.asc ? " ▲" : " ▼") : ""}</button>
    </th>
  );
  return (
    <>
      <div className="mt-cab"><h1>Clientes <span className="meta">· {lista.length}</span></h1></div>
      {dups.length > 0 && (
        <section className="fin-dup">
          <button type="button" className="btn ghost" aria-expanded={verDup} onClick={() => setVerDup(!verDup)}>{verDup ? "▾" : "▸"} {dups.length} {dups.length === 1 ? "pareja de nombres parece" : "parejas de nombres parecen"} la misma persona</button>
          {verDup && <ul>{dups.map(([a, b]) => (
            <li key={a.id + b.id}>
              <span><Link href={`/finanzas/clientes/${a.id}`}>{a.nombre}</Link> <span className="meta">{euros(por.get(a.id)?.ltv)}</span> y <Link href={`/finanzas/clientes/${b.id}`}>{b.nombre}</Link> <span className="meta">{euros(por.get(b.id)?.ltv)}</span></span>
              {edita && <span className="fin-acc">
                <button type="button" className="btn primary" disabled={ocupado} onClick={() => hazlo(() => unirClientes(a.id, b.id), `Unidas en «${b.nombre}»`)}>Unir</button>
                <button type="button" className="btn" disabled={ocupado} onClick={() => hazlo(() => cambiarCliente(a.id, { distintos: [...a.distintos, b.id] }), "Anotado: son personas distintas")}>Son distintas</button>
              </span>}
            </li>
          ))}</ul>}
        </section>
      )}
      <div className="fin-filtros"><input type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" value={q} onChange={(e) => { setQ(e.target.value); setN(200); }} /></div>
      <div className="mt-tabla-caja fin-caja">
        <table className="mt-tabla fin-tabla">
          <thead><tr>{cab("cliente", "Cliente", false)}{COLS.map((c) => cab(c.k, c.t))}<th>Último programa</th></tr></thead>
          <tbody>{lista.slice(0, n).map((f) => (
            <tr key={f.cliente.id}>
              <td className="cli"><Link href={`/finanzas/clientes/${f.cliente.id}`}>{f.cliente.nombre}</Link>{f.cliente.no_cliente && <span className="meta"> · no es cliente</span>}</td>
              <td className="n"><b>{euros(f.ltv)}</b></td><td className="n">{euros(f.contratado)}</td><td className="n">{euros(f.previsto)}</td>
              <td className="n">{f.altas + f.renovaciones}</td><td className="n">{f.renovaciones}</td><td className="n">{dia(f.desde)}</td><td className="n">{dia(f.hasta)}</td>
              <td>{(f.compras.findLast((c) => c.familia !== "otro") ?? f.compras.at(-1))?.programa}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {lista.length > n && <button type="button" className="btn" onClick={() => setN(n + 200)}>Ver más ({lista.length - n} clientes)</button>}
    </>
  );
}
