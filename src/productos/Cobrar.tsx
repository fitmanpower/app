"use client";
// Cómo se cobra una forma de pago: datos de la transferencia y enlace, cada uno con su botón de copiar. La usan la lista de precios y el cierre del closer.
import { useEffect, useState } from "react";
import { euros, textoCuota, textoPlan, textoTransferencia, type CobroCfg, type Cuota, type Forma } from "./logica";

export function Copiar({ texto, t, grande }: { texto: string; t: string; grande?: boolean }) {
  const [estado, setEstado] = useState<"" | "ok" | "mal">("");
  useEffect(() => { if (!estado) return; const i = setTimeout(() => setEstado(""), 2500); return () => clearTimeout(i); }, [estado]);
  return (
    <button type="button" className={"btn" + (grande ? " primary" : " mini")} onClick={() => { (navigator.clipboard?.writeText(texto) ?? Promise.reject()).then(() => setEstado("ok"), () => setEstado("mal")); }}>
      {estado === "ok" ? "✓ Copiado" : estado === "mal" ? "No se pudo copiar" : t}
    </button>
  );
}

/** Aún no ha pagado: qué mandarle para que pague, un botón grande por vía. */
export function PedirPago({ forma: f, cobro, importe }: { forma: Forma; cobro: CobroCfg; importe: number | null }) {
  const dos = f.transferencia && !!f.enlace, paga = f.precio != null && f.precio !== importe ? f.precio : null;
  return (
    <div className="pr-pedir">
      {f.transferencia && <div><i aria-hidden="true">🏦</i><span><b>Transferencia</b><small>{!cobro.cuenta ? "Falta poner la cuenta en Productos." : dos ? "Ofrécele esta primero" : "Importe, cuenta y concepto"}</small></span>{cobro.cuenta && <Copiar texto={textoTransferencia(cobro, importe)} t="Copiar datos" />}</div>}
      {f.enlace && <div><i aria-hidden="true">🔗</i><span><b>Enlace de pago</b><small>{paga != null ? `Con el enlace paga ${euros(paga)}` : dos ? "Si prefiere tarjeta" : "Para pagar desde el móvil"}</small></span><Copiar texto={f.enlace} t="Copiar enlace" /></div>}
      {!f.transferencia && !f.enlace && <p className="pr-nota">Esta forma de pago no tiene enlace ni cuenta. Se ponen en Productos.</p>}
      {f.tipo === "financiera" && f.cuotas.length > 0 && <details className="pr-det"><summary>Cuotas de la financiera</summary><TablaFinanciera cuotas={f.cuotas} /></details>}
      {f.nota && <p className="pr-nota">{f.nota}</p>}
    </div>
  );
}

/** Lo que paga el cliente en cada financiera y número de cuotas. */
export function TablaFinanciera({ cuotas }: { cuotas: Cuota[] }) {
  if (!cuotas.length) return null;
  const con = [...new Set(cuotas.map((c) => c.con || "Cuota"))], ns = [...new Set(cuotas.map((c) => c.n))].sort((a, b) => a - b);
  return (
    <div className="pr-tabla-w"><table className="pr-tabla">
      <thead><tr><th>Cuotas</th>{con.map((c) => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{ns.map((n) => <tr key={n}><th>{n}</th>{con.map((c) => {
        const x = cuotas.find((y) => y.n === n && (y.con || "Cuota") === c);
        return <td key={c} className={x?.ok === false ? "no" : undefined}>{x ? <>{euros(x.cuota)}{x.ok === false ? " ✕" : ""}{x.nota && <small>{x.nota}</small>}</> : "—"}</td>;
      })}</tr>)}</tbody>
    </table></div>
  );
}

export function Cobrar({ forma: f, cobro, importe }: { forma: Forma; cobro: CobroCfg; /** Lo que se cobra hoy. */ importe: number | null }) {
  return (
    <div className="pr-cobrar">
      {f.transferencia && <div className="pr-via"><span>{f.enlace ? "1.º Transferencia" : "Transferencia"}</span>
        {cobro.cuenta ? <><code>{cobro.cuenta}</code><Copiar texto={textoTransferencia(cobro, importe)} t="Copiar datos" /></> : <small>Falta poner la cuenta en Productos.</small>}</div>}
      {f.enlace && <div className="pr-via"><span>{f.transferencia ? "2.º Enlace" : "Enlace"}{f.precio != null && f.precio !== importe ? ` · el cliente paga ${euros(f.precio)}` : ""}</span>
        <Copiar texto={f.enlace} t="Copiar enlace" /><a className="btn mini ghost" href={f.enlace} target="_blank" rel="noreferrer">Abrir ↗</a></div>}
      {f.tipo === "cuotas" && f.cuotas.some((c) => c.cuota != null) && <p className="pr-nota">{f.cuotas.filter((c) => c.cuota != null).map(textoCuota).join(" · ")}</p>}
      {f.tipo === "plan" && <p className="pr-nota">{textoPlan(f.pagos)}</p>}
      {f.tipo === "financiera" && f.cuotas.length > 0 && <details className="pr-det"><summary>Cuotas de la financiera</summary><TablaFinanciera cuotas={f.cuotas} /></details>}
      {f.nota && <p className="pr-nota">{f.nota}</p>}
    </div>
  );
}
