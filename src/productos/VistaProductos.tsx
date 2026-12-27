"use client";
// Productos: lo que se vende, cada uno con su precio y sus formas de pago. De aquí salen los precios y enlaces de Llamadas de venta y de Servicio.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EditarCobro, EditarForma, EditarPrecio, EditarProducto } from "./Editar";
import { guardarFila } from "./datos";
import { useProductos } from "./Contexto";
import { euros, nombreCorto, precioBase, resumenForma, textoDuracion, vigente, type Forma, type OfertaCat, type Producto } from "./logica";
import { ContratosDelProducto } from "./contratos/DelProducto";
import { OnboardingDelProducto } from "./onboarding/DelProducto";
import { VistaPrecios } from "./VistaPrecios";

const duracion = (p: Producto) => (p.tipo === "reserva" ? "Reserva de plaza" : p.meses ? textoDuracion(p.meses, p.unidad) : null);

export function VistaProductos() {
  const { productos, ofertas, formas, cobro, edita } = useProductos();
  const [ab, setAb] = useState<"producto" | "cobro" | null>(null);
  const router = useRouter();
  if (!edita) return <><div className="pr-cab"><h1>Precios y enlaces</h1></div><VistaPrecios /></>;
  const ps = [...productos].sort((a, b) => Number(b.activo) - Number(a.activo));
  return (
    <>
      <div className="pr-cab"><h1>Productos</h1>
        <div className="pr-acc"><button type="button" className="btn" onClick={() => setAb("cobro")}>🏦 Datos para cobrar{cobro.cuenta ? "" : " (faltan)"}</button>
          <button type="button" className="btn primary" onClick={() => setAb("producto")}>＋ Producto</button></div></div>
      <div className="pr-lista">
        {ps.map((p) => {
          const os = ofertas.filter((o) => o.producto_id === p.id), base = precioBase(p, os), fs = formas.filter((f) => f.oferta_id === base?.id && f.activa && !f.reserva);
          return (
            <Link key={p.id} href={`/productos/${p.id}`} className={"pr-tarj" + (p.activo ? "" : " apagado")}>
              <span className="pr-tarj-cab"><b>{p.nombre}</b><b className="pr-precio">{euros(base?.precio)}</b></span>
              <small>{[duracion(p), !p.activo && "no se vende", os.length > 1 && `${os.length - 1} ${os.length === 2 ? "precio más" : "precios más"}`].filter(Boolean).join(" · ")}</small>
              <span className="pr-chips">{fs.length ? fs.map((f) => <span key={f.id} className="pr-chip">{f.nombre}</span>) : <span className="pr-chip rojo">Sin formas de pago</span>}</span>
            </Link>);
        })}
      </div>
      {!ps.length && <div className="empty">Crea el primer producto. Dentro pones sus formas de pago.</div>}
      {ab === "producto" && <EditarProducto p={{}} onCerrar={() => setAb(null)} onHecho={(id) => id && router.push(`/productos/${id}`)} />}
      {ab === "cobro" && <EditarCobro onCerrar={() => setAb(null)} />}
    </>
  );
}

/** Formas de pago de un precio, primero las normales y después las de quien ya pagó reserva. */
function Formas({ o, onAbrir }: { o: OfertaCat; onAbrir: (x: Partial<Forma>) => void }) {
  const { formas } = useProductos();
  const fs = formas.filter((f) => f.oferta_id === o.id);
  const rs = [...new Set(fs.map((f) => f.reserva))].sort((a, b) => a - b);
  return (
    <>
      {rs.map((r) => <div key={r}>
        {r > 0 && <h4 className="pr-sub">Si ya pagó la reserva de {euros(r)}</h4>}
        <ul className="pr-formas">{fs.filter((f) => f.reserva === r).map((f) => <li key={f.id} className={f.activa ? "" : "apagado"}><button type="button" onClick={() => onAbrir(f)}>
          <b>{f.nombre}</b><span>{resumenForma(f, o.precio)}</span>
          <small>{[f.transferencia && "Transferencia", f.enlace && new URL(f.enlace).host.replace(/^(www|pay)\./, ""), !f.activa && "no se usa"].filter(Boolean).join(" · ")}</small></button></li>)}</ul>
      </div>)}
      {!fs.length && <p className="pr-nota">Aún no tiene formas de pago: sin ellas el closer no tiene enlace que mandar.</p>}
      <div className="pr-acc"><button type="button" className="btn" onClick={() => onAbrir({})}>＋ Forma de pago</button></div>
    </>
  );
}

type Abierto = { t: "producto" } | { t: "precio"; x: Partial<OfertaCat> } | { t: "forma"; x: Partial<Forma>; o: OfertaCat } | null;
export function VistaProducto({ id }: { id: string }) {
  const { productos, ofertas, hoy, edita, hacer } = useProductos();
  const [ab, setAb] = useState<Abierto>(null);
  const router = useRouter();
  const i = productos.findIndex((p) => p.id === id), p = productos[i];
  const volver = <Link href="/productos" className="pr-volver">‹ Productos</Link>;
  if (!edita) return <VistaPrecios />;
  if (!p) return <>{volver}<div className="empty">Ese producto ya no existe.</div></>;
  const os = ofertas.filter((o) => o.producto_id === p.id), base = precioBase(p, os), otros = os.filter((o) => o.id !== base?.id);
  const cerrar = () => setAb(null);
  const mover = (d: number) => hacer(async () => {
    const xs = [...productos]; const [x] = xs.splice(i, 1); xs.splice(i + d, 0, x);
    await Promise.all(xs.map((q, k) => (q.orden === k ? null : guardarFila("mkt_productos", { id: q.id, empresa_id: q.empresa_id, orden: k }))));
  });
  return (
    <>
      {volver}
      <div className="pr-cab"><div><h1>{p.nombre}</h1><p className="pr-nota">{[duracion(p), base && `${String(base.comision_pct).replace(".", ",")} % de comisión`, base?.publico === "renovacion" && "renovaciones", !p.activo && "no se vende ahora"].filter(Boolean).join(" · ")}</p></div>
        <div className="pr-acc"><button type="button" className="btn ghost mini" disabled={i === 0} aria-label="Subir en la lista" title="Subir en la lista" onClick={() => mover(-1)}>↑</button>
          <button type="button" className="btn ghost mini" disabled={i === productos.length - 1} aria-label="Bajar en la lista" title="Bajar en la lista" onClick={() => mover(1)}>↓</button>
          <button type="button" className="btn" onClick={() => setAb({ t: "producto" })}>Editar producto</button></div></div>
      {p.descripcion && <p className="pr-orden">{p.descripcion}</p>}
      {base ? <section className="pr-caja"><header><h2>Formas de pago</h2><b className="pr-precio">{euros(base.precio)}</b></header>
        {base.notas && <p className="pr-nota">{base.notas}</p>}<Formas o={base} onAbrir={(x) => setAb({ t: "forma", x, o: base })} /></section>
        : <div className="empty">Ponle precio en «Editar producto» para añadir sus formas de pago.</div>}
      {p.tipo !== "reserva" && <><ContratosDelProducto producto={p.id} /><OnboardingDelProducto producto={p.id} /></>}
      {base && <div className="pr-cab"><h2>Otros precios</h2><button type="button" className="btn" onClick={() => setAb({ t: "precio", x: {} })}>＋ Otro precio</button></div>}
      {base && !otros.length && <p className="pr-nota">Para el mismo producto a otro precio: renovaciones, promociones…</p>}
      {otros.map((o) => (
        <details key={o.id} className={"pr-caja" + (vigente(o, hoy) ? "" : " apagado")}>
          <summary><b>{nombreCorto(p, o)}</b><b>{euros(o.precio)}</b><span className="pr-chip">{o.publico === "nueva" ? "Ventas nuevas" : "Renovaciones"}</span>{!vigente(o, hoy) && <span className="pr-chip">{o.activa ? "Caducado" : "No se vende"}</span>}</summary>
          {o.notas && <p className="pr-nota">{o.notas}</p>}
          <Formas o={o} onAbrir={(x) => setAb({ t: "forma", x, o })} />
          <button type="button" className="btn mini ghost" onClick={() => setAb({ t: "precio", x: o })}>Editar este precio</button>
        </details>))}
      {ab?.t === "producto" && <EditarProducto p={p} onCerrar={cerrar} onHecho={(x) => { if (!x) router.push("/productos"); }} />}
      {ab?.t === "precio" && <EditarPrecio o={ab.x} producto={p} onCerrar={cerrar} />}
      {ab?.t === "forma" && <EditarForma x={ab.x} oferta={ab.o} onCerrar={cerrar} />}
    </>
  );
}
