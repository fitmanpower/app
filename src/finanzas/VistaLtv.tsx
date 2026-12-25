"use client";
// LTV y métricas de los clientes, en total y por mes de alta, programa, closer, setter o coach.
import { useMemo, useState } from "react";
import { fmt, type Formato } from "@/marketing/embudos/logica";
import { MESES_LARGOS } from "@/metricas/logica";
import { useFinanzas } from "./Contexto";
import { agrupar, CORTES, resumen, type Corte, type Resumen } from "./logica";

const MS: { k: keyof Resumen; t: string; fmt: Formato; ayuda: string }[] = [
  { k: "ltv", t: "LTV medio", fmt: "eur", ayuda: "Lo cobrado de media por cliente, descontando devoluciones" },
  { k: "mediana", t: "LTV mediano", fmt: "eur", ayuda: "La mitad de los clientes ha pagado más que esto y la otra mitad, menos" },
  { k: "contratado", t: "Contratado por cliente", fmt: "eur", ayuda: "Suma de lo contratado en todos sus programas" },
  { k: "ticket", t: "Precio medio por programa", fmt: "eur", ayuda: "Lo contratado de media en cada alta o renovación" },
  { k: "compras", t: "Programas por cliente", fmt: "num", ayuda: "Altas más renovaciones" },
  { k: "pctRenueva", t: "% que renueva", fmt: "pct", ayuda: "De quienes hicieron el alta hace 7 meses o más, cuántos tienen alguna renovación" },
  { k: "meses", t: "Meses pagando", fmt: "num", ayuda: "Entre su primer y su último pago" },
  { k: "cobrado", t: "Cobrado", fmt: "eur", ayuda: "Total cobrado de estos clientes, descontando devoluciones" },
  { k: "previsto", t: "Previsto", fmt: "eur", ayuda: "Cuotas apuntadas en el Sheet sin recibir" },
  { k: "devuelto", t: "Devuelto", fmt: "eur", ayuda: "Total devuelto" },
];
const nombreMes = (s: string) => (/^\d{4}-\d{2}$/.test(s) ? `${MESES_LARGOS[Number(s.slice(5)) - 1]} ${s.slice(0, 4)}` : s);

export function VistaLtv() {
  const { fichas, hoy } = useFinanzas();
  const [corte, setCorte] = useState<Corte>("mes");
  const [todos, setTodos] = useState(false);
  const fs = useMemo(() => fichas.filter((f) => !f.cliente.no_cliente && (todos || f.completo)), [fichas, todos]);
  const r = useMemo(() => resumen(fs, hoy), [fs, hoy]);
  const grupos = useMemo(() => agrupar(fs, corte).map((g) => ({ ...g, r: resumen(g.fs, hoy) })), [fs, corte, hoy]);
  return (
    <>
      <div className="mt-cab">
        <h1>LTV y métricas <span className="meta">· {r.clientes} clientes</span></h1>
        <label className="mt-sel">Contar <select value={todos ? "todos" : "alta"} onChange={(e) => setTodos(e.target.value === "todos")}>
          <option value="alta">Clientes con su alta en el Sheet</option><option value="todos">Todos los que han pagado algo</option>
        </select></label>
      </div>
      <p className="mt-mirar">{todos
        ? "Incluye clientes antiguos sin su alta en el Sheet y personas que solo pagaron una reserva: el LTV sale más bajo que el real."
        : "Son los clientes de los que el Sheet tiene todos los pagos, desde enero de 2025. Los más recientes aún pueden seguir pagando y renovar."}</p>
      <div className="mt-kpis">{MS.map((m) => <div key={m.k} className="mt-kpi"><span className="mt-kpi-t">{m.t}</span><b>{fmt(r[m.k], m.fmt)}</b><span className="meta">{m.ayuda}</span></div>)}</div>
      <div className="mt-cab">
        <h2 className="mt-h2">Desglose</h2>
        <label className="mt-sel">Ver por <select value={corte} onChange={(e) => setCorte(e.target.value as Corte)}>{CORTES.map((c) => <option key={c.k} value={c.k}>{c.t}</option>)}</select></label>
      </div>
      <div className="mt-tabla-caja fin-caja">
        <table className="mt-tabla fin-tabla">
          <thead><tr><th>{CORTES.find((c) => c.k === corte)!.t}</th><th className="n">Clientes</th>{MS.map((m) => <th key={m.k} className="n" title={m.ayuda}>{m.t}</th>)}</tr></thead>
          <tbody>{grupos.map((g) => (
            <tr key={g.k}><td className="cli">{nombreMes(g.t)}</td><td className="n">{g.r.clientes}</td>{MS.map((m) => <td key={m.k} className="n">{fmt(g.r[m.k], m.fmt)}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}
