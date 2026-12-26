"use client";
// Precios y enlaces: la lista para cobrar, dentro de Llamadas de venta (closer) y de Servicio (coach). Sale de Productos: solo lo que se puede vender hoy.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Cobrar, Copiar } from "./Cobrar";
import { useProductos } from "./Contexto";
import { euros, importes, reservasDe, textoTransferencia, vigente, type Forma, type OfertaCat } from "./logica";

function Oferta({ o, formas, incluye }: { o: OfertaCat; formas: Forma[]; incluye: string | null }) {
  const { cobro } = useProductos();
  const reservas = reservasDe(formas);
  const [r, setR] = useState(0);
  const fs = formas.filter((f) => f.reserva === r);
  return (
    <article className="pr-oferta">
      <header><h3>{o.nombre}</h3><b className="pr-precio">{euros(o.precio)}</b></header>
      {o.hasta && <p className="pr-nota">Hasta el {new Date(o.hasta + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" })}</p>}
      {incluye && <p className="pr-nota">{incluye}</p>}
      {o.notas && <p className="pr-nota">{o.notas}</p>}
      {reservas.length > 0 && <div className="cl-pagos" role="radiogroup" aria-label="Reserva previa">
        {[0, ...reservas].map((x) => <button key={x} type="button" role="radio" aria-checked={r === x} onClick={() => setR(x)}>{x ? `Ya pagó ${euros(x)}` : "Sin reserva"}</button>)}
      </div>}
      {fs.map((f, i) => {
        const hoy = f.tipo === "cuotas" ? null : importes(o.precio, f, null, r).hoy;
        return <section key={f.id} className="pr-forma"><h4>{i + 1}. {f.nombre}{hoy != null && <b> {euros(f.precio ?? hoy)}</b>}</h4><Cobrar forma={f} cobro={cobro} importe={hoy} /></section>;
      })}
      {!fs.length && <p className="pr-nota">Sin formas de pago todavía.</p>}
    </article>
  );
}

export function VistaPrecios({ inicial = "nueva" }: { inicial?: "nueva" | "renovacion" }) {
  const { productos, ofertas, formas, cobro, hoy, edita } = useProductos();
  const [publico, setPublico] = useState<"nueva" | "renovacion">(inicial);
  const [q, setQ] = useState("");
  const grupos = useMemo(() => {
    const t = q.trim().toLowerCase();
    return productos.filter((p) => p.activo).map((p) => ({ p, os: ofertas.filter((o) => o.producto_id === p.id && vigente(o, hoy) && (o.publico === publico || p.tipo === "reserva")
      && (!t || `${p.nombre} ${o.nombre} ${o.precio ?? ""}`.toLowerCase().includes(t))) })).filter((g) => g.os.length);
  }, [productos, ofertas, publico, q, hoy]);
  if (!productos.length) return <div className="empty">Aún no hay productos.{edita && <> <Link href="/productos">Crear el primero</Link></>}</div>;
  return (
    <>
      <div className="pr-filtros">
        <div className="frm-seg" role="radiogroup" aria-label="Para quién">
          <button type="button" aria-pressed={publico === "nueva"} onClick={() => setPublico("nueva")}>Ventas nuevas</button>
          <button type="button" aria-pressed={publico === "renovacion"} onClick={() => setPublico("renovacion")}>Renovaciones</button>
        </div>
        <input className="cl-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar programa o precio" aria-label="Buscar" />
        {edita && <Link href="/productos" className="btn mini">Editar productos</Link>}
      </div>
      {(cobro.cuenta || cobro.orden) && <details className="pr-banco">
        <summary>Cómo cobrar</summary>
        {cobro.orden && <p className="pr-orden">{cobro.orden}</p>}
        {cobro.cuenta && <div className="pr-via"><span>Cuenta</span><code>{cobro.cuenta}</code><span>{cobro.titular}</span><Copiar texto={textoTransferencia(cobro, null)} t="Copiar datos" />
          {(cobro.swift || cobro.banco) && <Copiar texto={[cobro.swift && `SWIFT: ${cobro.swift}`, cobro.banco && `Banco: ${cobro.banco}`].filter(Boolean).join("\n")} t="Copiar SWIFT y banco" />}</div>}
      </details>}
      <div className="pr-ofertas">{grupos.flatMap(({ p, os }) => os.map((o) => <Oferta key={o.id + publico} o={o} formas={formas.filter((f) => f.oferta_id === o.id && f.activa)} incluye={p.descripcion} />))}</div>
      {!grupos.length && <div className="empty">No hay ofertas {publico === "nueva" ? "para ventas nuevas" : "de renovación"}{q ? " con esa búsqueda" : ""}.</div>}
    </>
  );
}
