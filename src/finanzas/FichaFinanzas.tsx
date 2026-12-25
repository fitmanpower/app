"use client";
// Un cliente: su LTV y cada programa que ha comprado con sus pagos. Aquí se corrige el programa de un pago o se unen nombres.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { useFinanzas } from "./Contexto";
import { cambiarCliente, enlaceFila, ponerPrograma, separarAlias, unirClientes } from "./datos";
import { dia, euros } from "./formato";

export function FichaFinanzas({ id }: { id: string }) {
  const { sesion } = useMarketing();
  const { fichas, alias, programas, edita, hacer } = useFinanzas();
  const router = useRouter();
  const [con, setCon] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const f = fichas.find((x) => x.cliente.id === id);
  if (!f) return <div className="empty">Este cliente ya no está en el registro (puede que se haya unido a otro). <Link href="/finanzas/clientes">Ver clientes</Link></div>;
  const suyos = alias.filter((a) => a.cliente_id === id);
  const hazlo = async (fn: () => Promise<void>, ok: string) => { setOcupado(true); await hacer(fn, ok); setOcupado(false); };
  const destino = fichas.find((x) => x.cliente.nombre === con && x.cliente.id !== id);
  const elegir = (valor: string | null, ids: string[], etiqueta: string) => (
    <select aria-label={etiqueta} value={valor ?? ""} disabled={!edita || ocupado} onChange={(e) => hazlo(() => ponerPrograma(ids, e.target.value || null), "Programa guardado")}>
      <option value="">Automático</option>{programas.map((x) => <option key={x}>{x}</option>)}
    </select>
  );
  const kpi = (t: string, v: React.ReactNode, sub?: string) => <div className="mt-kpi"><span className="mt-kpi-t">{t}</span><b>{v}</b>{sub && <span className="meta">{sub}</span>}</div>;
  return (
    <>
      <div className="mt-cab"><h1>{f.cliente.nombre}</h1><Link className="btn" href="/finanzas/clientes">← Clientes</Link></div>
      <div className="mt-kpis">
        {kpi("LTV (cobrado)", euros(f.ltv), f.devuelto ? `Ya descontados ${euros(f.devuelto)} devueltos` : undefined)}
        {kpi("Contratado", euros(f.contratado))}
        {kpi("Previsto", euros(f.previsto), "Cuotas apuntadas sin recibir")}
        {kpi("Programas", f.altas + f.renovaciones, `${f.renovaciones} ${f.renovaciones === 1 ? "renovación" : "renovaciones"}`)}
        {kpi("Pagando", `${f.meses.toFixed(0)} ${f.meses.toFixed(0) === "1" ? "mes" : "meses"}`, `${dia(f.desde)} a ${dia(f.hasta)}`)}
      </div>
      {!f.completo && !f.cliente.no_cliente && <p className="mt-mirar">Su alta no está en el Sheet, así que puede haber pagado más de lo que sale aquí.</p>}
      {f.compras.map((c) => {
        const falta = c.contratado - c.cobrado - c.previsto;
        const manual = c.pagos.every((p) => p.programa_manual === c.pagos[0].programa_manual) ? c.pagos[0].programa_manual : null;
        return (
          <section key={c.id} className="mt-area">
            <div className="mt-cab">
              <h2 className="mt-h2">{c.programa} <span className="meta">· {c.sinInicio ? "sin primer pago en el Sheet" : `desde ${dia(c.inicio)}`}{c.semanas ? ` · ${c.semanas} semanas` : ""}</span></h2>
              <label className="mt-sel">Programa {elegir(manual, c.pagos.map((p) => p.id), `Programa de los ${c.pagos.length} pagos`)}</label>
            </div>
            <p className="meta">Cobrado {euros(c.cobrado)}{c.contratado > 0 ? ` de ${euros(c.contratado)} contratados` : ""}{c.previsto ? ` · previsto ${euros(c.previsto)}` : ""}{c.contratado > 0 && falta > 2 ? ` · ${euros(falta)} sin cuota apuntada` : ""}{c.closer ? ` · closer ${c.closer}` : ""}{c.setter ? ` · setter ${c.setter}` : ""}{c.coach ? ` · coach ${c.coach}` : ""}</p>
            <div className="mt-tabla-caja">
              <table className="mt-tabla fin-tabla">
                <thead><tr><th>Fecha</th><th>Concepto</th><th>Tipo</th><th className="n">Recaudado</th><th className="n">Contratado</th><th>Recibido?</th><th>Método pago</th><th>Programa de este pago</th><th className="n">Fila</th></tr></thead>
                <tbody>{c.pagos.map((p) => (
                  <tr key={p.id} className={p.recibido ? undefined : "prev"}>
                    <td>{dia(p.fecha)}</td><td className="ancho" title={p.notas ?? p.nombre ?? ""}>{p.nombre}</td><td>{p.tipo}</td>
                    <td className={"n" + ((p.recaudado ?? 0) < 0 ? " rojo" : "")}>{euros(p.recaudado)}</td><td className="n">{euros(p.contratado)}</td><td>{p.recibido ? "✓ Sí" : "No"}</td><td>{p.metodo}</td>
                    <td>{elegir(p.programa_manual, [p.id], `Programa del pago del ${dia(p.fecha)}`)}</td>
                    <td className="n"><a href={enlaceFila(p.fila)} target="_blank" rel="noreferrer" title="Abrir esta fila en el Sheet">{p.fila}</a></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        );
      })}
      {edita && (
        <section className="mt-area">
          <h2 className="mt-h2">Nombres en el Sheet</h2>
          <ul className="fin-nombres">{suyos.map((a) => (
            <li key={a.alias}>{a.alias} {suyos.length > 1 && <button type="button" className="btn ghost" disabled={ocupado} onClick={() => hazlo(() => separarAlias(sesion.empresaId, a.alias), "Separado en otro cliente")}>Separar</button>}</li>
          ))}</ul>
          <div className="fin-filtros">
            <input list="fin-clientes" placeholder="Es la misma persona que…" aria-label="Unir con otro cliente" value={con} onChange={(e) => setCon(e.target.value)} />
            <datalist id="fin-clientes">{fichas.filter((x) => x.cliente.id !== id).map((x) => <option key={x.cliente.id} value={x.cliente.nombre} />)}</datalist>
            <button type="button" className="btn" disabled={!destino || ocupado} onClick={() => destino && hazlo(async () => { await unirClientes(id, destino.cliente.id); router.push(`/finanzas/clientes/${destino.cliente.id}`); }, `Unido a «${destino.cliente.nombre}»`)}>Unir</button>
          </div>
          <label className="fin-check"><input type="checkbox" checked={f.cliente.no_cliente} disabled={ocupado} onChange={(e) => hazlo(() => cambiarCliente(id, { no_cliente: e.target.checked }), "Guardado")} /> No es un cliente (no cuenta para el LTV)</label>
        </section>
      )}
    </>
  );
}
