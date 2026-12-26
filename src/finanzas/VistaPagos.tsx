"use client";
// Registro de pagos: las mismas columnas y en el mismo orden que la pestaña Ingresos del Sheet, más el programa al que va cada pago.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { apuntarIgual, leerEnFinanzas, type EnFinanzas } from "@/productos/datos";
import { revisarEnFinanzas } from "@/productos/logica";
import { MESES_LARGOS } from "@/metricas/logica";
import { useFinanzas } from "./Contexto";
import { enlaceFila } from "./datos";
import { dia, euros } from "./formato";
import { claveEquipo, type Pago } from "./logica";

type Col = { k: string; t: string; v: (p: Pago) => string | number | null; ver?: (p: Pago) => React.ReactNode; num?: boolean; ancho?: boolean };
const mes = (p: Pago) => (p.fecha ? Number(p.fecha.slice(5, 7)) : null);
const anio = (p: Pago) => (p.fecha ? Number(p.fecha.slice(0, 4)) : null);
const COLS: Col[] = [
  { k: "cliente", t: "Cliente", v: (p) => p.cliente },
  { k: "nombre", t: "Nombre", v: (p) => p.nombre, ancho: true },
  { k: "fecha", t: "Fecha", v: (p) => p.fecha, ver: (p) => dia(p.fecha) },
  { k: "recibido", t: "Recibido?", v: (p) => (p.recibido ? 1 : 0), ver: (p) => (p.recibido ? "✓ Sí" : "No") },
  { k: "notas", t: "Notas", v: (p) => p.notas, ancho: true },
  { k: "primer", t: "Primer pago", v: (p) => p.primer_pago, ver: (p) => ({ Yes: "Sí", No: "No" })[p.primer_pago ?? ""] ?? p.primer_pago },
  { k: "duracion", t: "Duración", v: (p) => p.duracion, num: true },
  { k: "recaudado", t: "Recaudado", v: (p) => p.recaudado, ver: (p) => euros(p.recaudado), num: true },
  { k: "contratado", t: "Contratado", v: (p) => p.contratado, ver: (p) => euros(p.contratado), num: true },
  { k: "metodo", t: "Método pago", v: (p) => p.metodo },
  { k: "tipo", t: "Tipo", v: (p) => p.tipo },
  { k: "examen", t: "Examen IVA", v: (p) => p.examen_iva },
  { k: "siniva", t: "Sin IVA", v: (p) => p.sin_iva },
  { k: "factura", t: "Factura", v: (p) => p.factura },
  { k: "setter", t: "Setter", v: (p) => p.setter },
  { k: "closer", t: "Closer", v: (p) => p.closer },
  { k: "coach", t: "Coach", v: (p) => p.coach },
  { k: "mes", t: "Mes", v: mes, num: true },
  { k: "anio", t: "Año", v: anio, num: true },
  { k: "empresa", t: "Empresa", v: (p) => p.empresa },
];
const POR_PAGINA = 200;
/** Valores distintos de una columna, juntando los que solo cambian en mayúsculas o tildes. */
const opciones = (ps: Pago[], f: (p: Pago) => string | null) => {
  const m = new Map<string, string>();
  for (const p of ps) { const v = f(p); if (v && !m.has(claveEquipo(v))) m.set(claveEquipo(v), v); }
  return [...m].sort((a, b) => a[1].localeCompare(b[1], "es"));
};
const FILTROS: { k: "tipo" | "metodo" | "empresa" | "closer" | "setter" | "coach"; t: string }[] = [
  { k: "tipo", t: "Tipo" }, { k: "metodo", t: "Método" }, { k: "empresa", t: "Empresa" }, { k: "closer", t: "Closer" }, { k: "setter", t: "Setter" }, { k: "coach", t: "Coach" },
];

/** Pagos cobrados en la app que no cuadran con el Sheet: faltan, están dos veces o hay una fila que podría ser la suya. */
function PorRevisar({ hoy }: { hoy: string }) {
  const { sesion: { empresaId: eid }, aviso } = useMarketing();
  const { edita } = useFinanzas();
  const [xs, setXs] = useState<EnFinanzas[]>([]);
  useEffect(() => { void leerEnFinanzas(eid).then((r) => setXs(r.filter((x) => revisarEnFinanzas(x, hoy)))); }, [eid, hoy]);
  if (!xs.length) return null;
  const fila = (n: number | null) => <a href={enlaceFila(n ?? undefined)} target="_blank" rel="noreferrer">fila {n}</a>;
  const apuntar = (x: EnFinanzas) => void apuntarIgual(x.cobro_id).then(() => { setXs((v) => v.filter((y) => y !== x)); aviso("La app lo apuntará en unos minutos"); }, (e) => aviso("No se pudo: " + (e as Error).message));
  return (
    <details className="fin-revisar" open>
      <summary>{xs.length === 1 ? "1 pago de la app no cuadra con el Sheet" : `${xs.length} pagos de la app no cuadran con el Sheet`}</summary>
      <ul>{xs.map((x) => (
        <li key={x.cobro_id}><Link href={`/crm/persona/${x.persona_id}`}>{x.persona}</Link> · {euros(Number(x.importe))} · {x.concepto} · {dia(x.cobrado_el)}.{" "}
          {x.estado === "doble" ? <>Está dos veces en el Sheet: una es la {fila(x.fila)}. Sobra la otra.</>
            : x.estado === "duda" ? <>¿Es la {fila(x.fila)}? Si lo es, pon su nombre completo en el Sheet. {edita && <button type="button" className="btn mini" onClick={() => apuntar(x)}>No es esa, apuntarlo</button>}</>
              : x.estado === "apuntado" ? "La app lo apuntó, pero su fila ya no está o ha cambiado de importe." : "No está en el Sheet."}</li>))}</ul>
    </details>
  );
}

export function VistaPagos() {
  const { pagos, compraDe, clientes, hoy } = useFinanzas();
  const [q, setQ] = useState("");
  const [a, setA] = useState(Number(hoy.slice(0, 4)));
  const [m, setM] = useState(0);
  const [estado, setEstado] = useState<"" | "si" | "no" | "vencido">("");
  const [fs, setFs] = useState<Record<string, string>>({});
  const [orden, setOrden] = useState<{ k: string; asc: boolean }>({ k: "fecha", asc: false });
  const [n, setN] = useState(POR_PAGINA);

  const anios = useMemo(() => [...new Set(pagos.map(anio))].filter((x): x is number => !!x).sort((x, y) => y - x), [pagos]);
  const ops = useMemo(() => Object.fromEntries(FILTROS.map((f) => [f.k, opciones(pagos, (p) => p[f.k])])), [pagos]);
  const nombres = useMemo(() => new Map(clientes.map((c) => [c.id, c.nombre])), [clientes]);
  const vencido = (p: Pago) => !p.recibido && !!p.fecha && p.fecha < hoy;

  const lista = useMemo(() => {
    const ws = claveEquipo(q).split(" ").filter(Boolean);
    const xs = pagos.filter((p) => (!a || anio(p) === a) && (!m || mes(p) === m)
      && (!estado || (estado === "si" ? p.recibido : estado === "no" ? !p.recibido : !p.recibido && !!p.fecha && p.fecha < hoy))
      && FILTROS.every((f) => !fs[f.k] || claveEquipo(p[f.k]) === fs[f.k])
      && (!ws.length || ((t) => ws.every((w) => t.includes(w)))(claveEquipo([p.cliente, nombres.get(p.cliente_id ?? ""), p.nombre, p.notas, p.factura, compraDe.get(p.id)?.programa].join(" ")))));
    const col = COLS.find((c) => c.k === orden.k);
    const val = (p: Pago) => (orden.k === "fila" ? p.fila : orden.k === "programa" ? compraDe.get(p.id)?.programa ?? null : col?.v(p) ?? null);
    return xs.sort((x, y) => {
      const u = val(x), v = val(y);
      if (u == null || v == null) return u == null && v == null ? y.fila - x.fila : u == null ? 1 : -1; // lo vacío, siempre al final
      const r = typeof u === "number" && typeof v === "number" ? u - v : String(u).localeCompare(String(v), "es");
      return (orden.asc ? r : -r) || y.fila - x.fila;
    });
  }, [pagos, a, m, estado, fs, q, orden, hoy, nombres, compraDe]);

  const tot = useMemo(() => lista.reduce((s, p) => {
    const v = p.recaudado ?? 0;
    s.rec += v; s.con += p.contratado ?? 0;
    if (p.recibido) s.si += v; else { s.no += v; if (p.fecha && p.fecha < hoy) { s.venc += v; s.nVenc++; } }
    return s;
  }, { rec: 0, con: 0, si: 0, no: 0, venc: 0, nVenc: 0 }), [lista, hoy]);
  const cambia = <T,>(f: (v: T) => void) => (v: T) => { f(v); setN(POR_PAGINA); };
  const cab = (k: string, t: string, num?: boolean) => (
    <th key={k} className={num ? "n" : undefined} aria-sort={orden.k === k ? (orden.asc ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => setOrden((o) => ({ k, asc: o.k === k ? !o.asc : k !== "fecha" && !num }))}>{t}{orden.k === k ? (orden.asc ? " ▲" : " ▼") : ""}</button>
    </th>
  );

  return (
    <>
      <div className="mt-cab"><h1>Registro de pagos <span className="meta">· {lista.length.toLocaleString("es-ES")} pagos</span></h1><a className="btn" href={enlaceFila()} target="_blank" rel="noreferrer">Abrir el Sheet ↗</a></div>
      <PorRevisar hoy={hoy} />
      <div className="fin-filtros">
        <input type="search" placeholder="Buscar cliente, concepto o nota" aria-label="Buscar" value={q} onChange={(e) => cambia(setQ)(e.target.value)} />
        <select aria-label="Año" value={a} onChange={(e) => cambia(setA)(Number(e.target.value))}><option value={0}>Todos los años</option>{anios.map((x) => <option key={x}>{x}</option>)}</select>
        <select aria-label="Mes" value={m} onChange={(e) => cambia(setM)(Number(e.target.value))}><option value={0}>Todos los meses</option>{MESES_LARGOS.map((t, i) => <option key={t} value={i + 1}>{t}</option>)}</select>
        <select aria-label="Cobro" value={estado} onChange={(e) => cambia(setEstado)(e.target.value as typeof estado)}>
          <option value="">Recibidos y previstos</option><option value="si">Recibidos</option><option value="no">Sin recibir</option><option value="vencido">Sin recibir y con fecha pasada</option>
        </select>
        {FILTROS.map((f) => (
          <select key={f.k} aria-label={f.t} value={fs[f.k] ?? ""} onChange={(e) => cambia((v: string) => setFs((x) => ({ ...x, [f.k]: v })))(e.target.value)}>
            <option value="">{f.t}: todos</option>{ops[f.k].map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        ))}
      </div>
      <div className="mt-kpis">
        <div className="mt-kpi"><span className="mt-kpi-t">Recaudado (como en el Sheet)</span><b>{euros(tot.rec)}</b><span className="meta">Recibido más previsto</span></div>
        <div className="mt-kpi verde"><span className="mt-kpi-t">Recibido</span><b>{euros(tot.si)}</b></div>
        <div className="mt-kpi"><span className="mt-kpi-t">Sin recibir</span><b>{euros(tot.no)}</b></div>
        <div className={"mt-kpi" + (tot.nVenc ? " rojo" : "")}><span className="mt-kpi-t">Con la fecha pasada</span><b>{euros(tot.venc)}</b><span className="meta">{tot.nVenc} {tot.nVenc === 1 ? "pago" : "pagos"} sin recibir</span></div>
        <div className="mt-kpi"><span className="mt-kpi-t">Contratado</span><b>{euros(tot.con)}</b></div>
      </div>
      <div className="mt-tabla-caja fin-caja">
        <table className="mt-tabla fin-tabla">
          <thead><tr>{cab("fila", "Fila", true)}{COLS.map((c) => cab(c.k, c.t, c.num))}{cab("programa", "Programa (app)")}</tr></thead>
          <tbody>
            {lista.slice(0, n).map((p) => (
              <tr key={p.id} className={vencido(p) ? "venc" : p.recibido ? undefined : "prev"}>
                <td className="n"><a href={enlaceFila(p.fila)} target="_blank" rel="noreferrer" title="Abrir esta fila en el Sheet">{p.fila}</a></td>
                {COLS.map((c) => (
                  <td key={c.k} className={[c.num && "n", c.ancho && "ancho", c.k === "cliente" && "cli", c.k === "recaudado" && (p.recaudado ?? 0) < 0 && "rojo"].filter(Boolean).join(" ") || undefined} title={c.ancho ? String(c.v(p) ?? "") : undefined}>
                    {c.k === "cliente" && p.cliente_id ? <Link href={`/finanzas/clientes/${p.cliente_id}`}>{p.cliente}</Link> : c.ver ? c.ver(p) : c.v(p)}
                  </td>
                ))}
                <td>{compraDe.get(p.id)?.programa}{p.programa_manual ? <span title="Puesto a mano"> ✎</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!lista.length && <div className="empty">Ningún pago con estos filtros.</div>}
      {lista.length > n && <button type="button" className="btn" onClick={() => setN(n + POR_PAGINA)}>Ver más ({lista.length - n} pagos)</button>}
    </>
  );
}
