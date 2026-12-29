"use client";
// Precios y enlaces: la lista para cobrar, dentro de Llamadas de venta (closer) y de Servicio (coach). Sale de Productos: solo lo que se puede vender hoy.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Copiar, TablaFinanciera } from "./Cobrar";
import { useProductos } from "./Contexto";
import { euros, importes, nombreCorto, reservasDe, textoCuota, textoPlan, textoTransferencia, vigente, type CobroCfg, type Forma, type OfertaCat, type Producto } from "./logica";

/** Una forma de pago en una línea: qué es, cuánto y los botones de copiar. La cuenta y las cuotas de la financiera, en desplegables. */
function FilaForma({ f, i, cobro, importe }: { f: Forma; i: number; cobro: CobroCfg; /** Lo que se cobra hoy. */ importe: number | null }) {
  const cuotas = f.tipo === "cuotas" ? f.cuotas.filter((c) => c.cuota != null).map(textoCuota) : [];
  const otroPrecio = f.precio != null && f.precio !== importe;
  return (
    <li className="pr-fp">
      <div className="pr-fp-que"><b>{i}. {f.nombre}</b>{f.nota && <small>{f.nota}</small>}</div>
      <div className="pr-fp-cuanto">
        {f.tipo === "cuotas" ? <>{cuotas.map((t) => <b key={t}>{t}</b>)}{!cuotas.length && !!f.max_cuotas && <b>Hasta {f.max_cuotas} cuotas</b>}{otroPrecio && <small>el cliente paga {euros(f.precio)}</small>}</>
          : <><b>{euros(f.precio ?? importe)}</b>{otroPrecio && <small>paga el cliente</small>}</>}
        {f.tipo === "plan" && <small>{textoPlan(f.pagos)}</small>}
      </div>
      <div className="pr-fp-acc">
        {f.transferencia && (cobro.cuenta ? <Copiar texto={textoTransferencia(cobro, importe)} t={f.enlace ? "1.º Copiar transferencia" : "Copiar transferencia"} /> : <small>Falta poner la cuenta en Productos.</small>)}
        {f.enlace && <span className="pr-fp-enl"><Copiar texto={f.enlace} t={f.transferencia ? "2.º Copiar enlace" : "Copiar enlace"} />
          <a className="btn mini ghost" href={f.enlace} target="_blank" rel="noreferrer">Abrir ↗</a></span>}
      </div>
      {f.transferencia && cobro.cuenta && <details className="pr-det pr-fp-mas"><summary>Ver número de cuenta</summary><p className="pr-via"><code>{cobro.cuenta}</code>{cobro.titular && <span>{cobro.titular}</span>}</p></details>}
      {f.tipo === "financiera" && f.cuotas.length > 0 && <details className="pr-det pr-fp-mas"><summary>Ver cuotas de la financiera</summary><TablaFinanciera cuotas={f.cuotas} /></details>}
    </li>
  );
}

/** Un precio: cerrado enseña nombre, nota y precio; al abrirlo, sus formas de pago. */
function Precio({ o, nombre, formas, incluye, abierto }: { o: OfertaCat; nombre: string; formas: Forma[]; incluye: string | null; abierto: boolean }) {
  const { cobro } = useProductos();
  const reservas = reservasDe(formas);
  const [r, setR] = useState(0);
  const fs = formas.filter((f) => f.reserva === r);
  return (
    <details className="pr-fila" open={abierto || undefined}>
      <summary>
        <span className="pr-fila-t"><b>{nombre}</b>
          {o.hasta && <small>Hasta el {new Date(o.hasta + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "long" })}</small>}
          {incluye && <small className="pr-corta">{incluye}</small>}
          {o.notas && <small className="pr-corta">{o.notas}</small>}</span>
        <b className="pr-precio">{euros(o.precio)}</b>
      </summary>
      <div className="pr-fila-c">
        {reservas.length > 0 && <div className="cl-pagos" role="radiogroup" aria-label="Reserva previa">
          {[0, ...reservas].map((x) => <button key={x} type="button" role="radio" aria-checked={r === x} onClick={() => setR(x)}>{x ? `Ya pagó ${euros(x)}` : "Sin reserva"}</button>)}
        </div>}
        {fs.length ? <ol className="pr-fps">{fs.map((f, i) => <FilaForma key={f.id} f={f} i={i + 1} cobro={cobro} importe={f.tipo === "cuotas" ? null : importes(o.precio, f, null, r).hoy} />)}</ol>
          : <p className="pr-nota">Sin formas de pago todavía.</p>}
      </div>
    </details>
  );
}

/** Un programa con sus precios. Si solo tiene uno, no se repite el nombre. */
function Programa({ p, os, formas, abierto }: { p: Producto; os: OfertaCat[]; formas: Forma[]; abierto: boolean }) {
  const varios = os.length > 1;
  return (
    <section className="pr-prog">
      {varios && <header><h2>{p.nombre}</h2>{p.descripcion && <p className="pr-nota">{p.descripcion}</p>}</header>}
      {os.map((o) => <Precio key={o.id} o={o} nombre={!varios ? o.nombre : o.nombre === p.nombre ? "Precio normal" : nombreCorto(p, o)} incluye={varios ? null : p.descripcion}
        formas={formas.filter((f) => f.oferta_id === o.id && f.activa)} abierto={abierto} />)}
    </section>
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
  const solo = !!q.trim() && grupos.length === 1 && grupos[0].os.length === 1;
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
      {/* Con la búsqueda en un solo precio, sale ya abierto. */}
      <div className="pr-progs">{grupos.map(({ p, os }) => <Programa key={p.id + publico + solo} p={p} os={os} formas={formas} abierto={solo} />)}</div>
      {!grupos.length && <div className="empty">No hay ofertas {publico === "nueva" ? "para ventas nuevas" : "de renovación"}{q ? " con esa búsqueda" : ""}.</div>}
    </>
  );
}
