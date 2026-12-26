"use client";
// Configurar: productos, sus ofertas y las formas de pago de cada oferta, y los datos para cobrar por transferencia.
import { useState } from "react";
import { borrarFila, duplicarOferta, guardarCobroCfg, guardarFila } from "./datos";
import { useProductos } from "./Contexto";
import { escribirCuotas, euros, leerCuotas, TIPOS_FORMA, vigente, type CobroCfg, type Forma, type OfertaCat, type Producto } from "./logica";

const num = (s: string) => (s.trim() === "" ? null : Number(s.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")));
const txt = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));

/** Ventana con un formulario corto. Se cierra sola al guardar. */
function Ventana({ titulo, onCerrar, onGuardar, onBorrar, children }: {
  titulo: string; onCerrar: () => void; onGuardar: () => Promise<string | null>; onBorrar?: () => Promise<boolean>; children: React.ReactNode;
}) {
  const [yendo, setYendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !yendo) onCerrar(); }}>
      <form className="cl-modal-c" role="dialog" aria-label={titulo} onSubmit={async (e) => { e.preventDefault(); setYendo(true); setError(null); const r = await onGuardar(); setYendo(false); if (r) setError(r); }}>
        <div className="cl-modal-cab"><h2>{titulo}</h2><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        <div className="cl-campos">{children}</div>
        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie">
          {onBorrar && <button type="button" className="btn ghost danger pr-izq" disabled={yendo} onClick={async () => { setYendo(true); await onBorrar(); setYendo(false); }}>Borrar</button>}
          <button type="button" className="btn ghost" onClick={onCerrar} disabled={yendo}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={yendo}>{yendo ? "Guardando…" : "Guardar"}</button>
        </div>
      </form>
    </div>
  );
}

function EditarProducto({ p, onCerrar }: { p: Partial<Producto>; onCerrar: () => void }) {
  const { eid, hacer, productos, ofertas } = useProductos();
  const [f, setF] = useState({ nombre: p.nombre ?? "", descripcion: p.descripcion ?? "", meses: txt(p.meses), tipo: p.tipo ?? "programa", activo: p.activo ?? true });
  const conOfertas = ofertas.some((o) => o.producto_id === p.id);
  return (
    <Ventana titulo={p.id ? "Editar producto" : "Nuevo producto"} onCerrar={onCerrar}
      onBorrar={p.id && !conOfertas ? async () => { const ok = window.confirm(`¿Borrar «${p.nombre}»?`) && await hacer(() => borrarFila("mkt_productos", p.id!), "Producto borrado"); if (ok) onCerrar(); return ok; } : undefined}
      onGuardar={async () => {
        if (!f.nombre.trim()) return "Pon el nombre.";
        const meses = num(f.meses);
        if (meses != null && isNaN(meses)) return "La duración tiene que ser un número de meses.";
        const ok = await hacer(() => guardarFila("mkt_productos", { id: p.id, empresa_id: eid, nombre: f.nombre.trim(), descripcion: f.descripcion.trim() || null, meses, tipo: f.tipo, activo: f.activo, ...(p.id ? {} : { orden: productos.length }) }), "Producto guardado");
        if (ok) onCerrar();
        return ok ? null : "No se ha guardado.";
      }}>
      <label className="cl-ancho">Nombre *<input value={f.nombre} autoFocus onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="P. ej. Programa 6 meses" /></label>
      <label>Tipo<select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as Producto["tipo"] })}><option value="programa">Programa</option><option value="reserva">Reserva de plaza</option><option value="otro">Otro</option></select></label>
      <label>Duración en meses<input inputMode="decimal" value={f.meses} onChange={(e) => setF({ ...f, meses: e.target.value })} /></label>
      <label className="cl-ancho">Descripción<textarea rows={2} value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Qué incluye, para quién es" /></label>
      <label className="cl-check cl-ancho"><input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />Se vende ahora</label>
    </Ventana>
  );
}

function EditarOferta({ o, producto, onCerrar }: { o: Partial<OfertaCat>; producto: Producto; onCerrar: () => void }) {
  const { eid, hacer, ofertas, formas, productos } = useProductos();
  const [f, setF] = useState({ nombre: o.nombre ?? producto.nombre, precio: txt(o.precio), pct: txt(o.comision_pct ?? 10), publico: o.publico ?? "nueva", hasta: o.hasta ?? "", notas: o.notas ?? "", activa: o.activa ?? true, producto_id: o.producto_id ?? producto.id });
  return (
    <Ventana titulo={o.id ? "Editar oferta" : `Nueva oferta de ${producto.nombre}`} onCerrar={onCerrar}
      onBorrar={o.id ? async () => {
        const n = formas.filter((x) => x.oferta_id === o.id).length;
        const ok = window.confirm(`¿Borrar «${o.nombre}»${n ? ` y sus ${n} formas de pago` : ""}? Si ya se ha vendido, mejor desactívala: las ventas hechas se quedan sin oferta.`) && await hacer(() => borrarFila("mkt_ofertas", o.id!), "Oferta borrada");
        if (ok) onCerrar(); return ok;
      } : undefined}
      onGuardar={async () => {
        const precio = num(f.precio), pct = num(f.pct) ?? 0;
        if (!f.nombre.trim()) return "Pon el nombre.";
        if (precio == null || isNaN(precio) || isNaN(pct)) return "El precio y la comisión tienen que ser números.";
        if (ofertas.some((x) => x.id !== o.id && x.activa && x.nombre.trim().toLowerCase() === f.nombre.trim().toLowerCase())) return "Ya hay una oferta activa con ese nombre: ponle otro para distinguirlas.";
        const ok = await hacer(() => guardarFila("mkt_ofertas", { id: o.id, empresa_id: eid, producto_id: f.producto_id, nombre: f.nombre.trim(), precio, comision_pct: pct, publico: f.publico, hasta: f.hasta || null, notas: f.notas.trim() || null, activa: f.activa, ...(o.id ? {} : { orden: ofertas.length }) }), "Oferta guardada");
        if (ok) onCerrar();
        return ok ? null : "No se ha guardado.";
      }}>
      <label className="cl-ancho">Nombre (lo que elige el closer) *<input value={f.nombre} autoFocus onChange={(e) => setF({ ...f, nombre: e.target.value })} /></label>
      <label>Precio *<input inputMode="decimal" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} placeholder="€" /></label>
      <label>% comisión del closer<input inputMode="decimal" value={f.pct} onChange={(e) => setF({ ...f, pct: e.target.value })} /></label>
      <label>Para<select value={f.publico} onChange={(e) => setF({ ...f, publico: e.target.value as OfertaCat["publico"] })}><option value="nueva">Ventas nuevas</option><option value="renovacion">Renovaciones</option></select></label>
      <label>Disponible hasta<input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
      {o.id && <label className="cl-ancho">Producto<select value={f.producto_id} onChange={(e) => setF({ ...f, producto_id: e.target.value })}>{productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>}
      <label className="cl-ancho">Notas para quien vende<textarea rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="Cuándo ofrecerla, condiciones…" /></label>
      <label className="cl-check cl-ancho"><input type="checkbox" checked={f.activa} onChange={(e) => setF({ ...f, activa: e.target.checked })} />Se vende ahora</label>
    </Ventana>
  );
}

function EditarForma({ x, oferta, onCerrar }: { x: Partial<Forma>; oferta: OfertaCat; onCerrar: () => void }) {
  const { eid, hacer, formas } = useProductos();
  const [f, setF] = useState({ tipo: x.tipo ?? "unico", nombre: x.nombre ?? "Pago único", transferencia: x.transferencia ?? !x.id, enlace: x.enlace ?? "", precio: txt(x.precio), reserva: txt(x.reserva || null),
    cuotas: escribirCuotas(x.cuotas ?? []), max: txt(x.max_cuotas), nota: x.nota ?? "", activa: x.activa ?? true });
  const conFinanciera = f.tipo === "financiera" && (x.cuotas ?? []).some((c) => c.con);
  return (
    <Ventana titulo={x.id ? "Editar forma de pago" : `Nueva forma de pago de ${oferta.nombre}`} onCerrar={onCerrar}
      onBorrar={x.id ? async () => { const ok = window.confirm(`¿Borrar «${x.nombre}»?`) && await hacer(() => borrarFila("mkt_oferta_formas", x.id!), "Forma de pago borrada"); if (ok) onCerrar(); return ok; } : undefined}
      onGuardar={async () => {
        const precio = num(f.precio), reserva = num(f.reserva) ?? 0, max = num(f.max), enlace = f.enlace.trim();
        if (!f.nombre.trim()) return "Pon el nombre.";
        if ([precio, reserva, max].some((v) => v != null && isNaN(v))) return "Los importes tienen que ser números.";
        if (enlace && !/^https:\/\/\S+$/i.test(enlace)) return "El enlace tiene que empezar por https://";
        if (!enlace && !f.transferencia) return "Pon el enlace o marca que se cobra por transferencia.";
        const cuotas = f.tipo === "unico" ? [] : conFinanciera ? x.cuotas! : leerCuotas(f.cuotas);
        if (!cuotas) return "Escribe las cuotas así: 3x400; 6x250. Con una entrada distinta: 6x700+300.";
        if (f.tipo === "cuotas" && !cuotas.length && !max) return "Pon las cuotas o el máximo que puede elegir el cliente.";
        const ok = await hacer(() => guardarFila("mkt_oferta_formas", { id: x.id, empresa_id: eid, oferta_id: oferta.id, tipo: f.tipo, nombre: f.nombre.trim(), transferencia: f.transferencia, enlace: enlace || null, precio, reserva,
          cuotas, max_cuotas: f.tipo === "cuotas" ? max : null, nota: f.nota.trim() || null, activa: f.activa, ...(x.id ? {} : { orden: formas.filter((y) => y.oferta_id === oferta.id).length }) }), "Forma de pago guardada");
        if (ok) onCerrar();
        return ok ? null : "No se ha guardado.";
      }}>
      <div className="cl-ancho cl-pagos" role="radiogroup" aria-label="Tipo">
        {TIPOS_FORMA.map((t) => <button key={t.k} type="button" role="radio" aria-checked={f.tipo === t.k} title={t.d} onClick={() => setF({ ...f, tipo: t.k, nombre: TIPOS_FORMA.some((y) => y.t === f.nombre) || !f.nombre ? t.t : f.nombre, transferencia: t.k === "unico" ? f.transferencia : false })}>{t.t}</button>)}
      </div>
      <p className="cl-ancho cl-auto">{TIPOS_FORMA.find((t) => t.k === f.tipo)!.d}.</p>
      <label>Nombre *<input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></label>
      <label>Con reserva previa de<input inputMode="decimal" value={f.reserva} onChange={(e) => setF({ ...f, reserva: e.target.value })} placeholder="Vacío = sin reserva" /></label>
      <label className="cl-ancho">Enlace de pago (Hotmart, Stripe…)<input type="url" value={f.enlace} onChange={(e) => setF({ ...f, enlace: e.target.value })} placeholder="https://" /></label>
      <label className="cl-check cl-ancho"><input type="checkbox" checked={f.transferencia} onChange={(e) => setF({ ...f, transferencia: e.target.checked })} />Intentar primero por transferencia</label>
      {f.tipo === "financiera" && <label>Total que paga el cliente en el enlace<input inputMode="decimal" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} placeholder={txt(oferta.precio)} /></label>}
      {f.tipo === "cuotas" && <><label>Cuotas<input value={f.cuotas} onChange={(e) => setF({ ...f, cuotas: e.target.value })} placeholder="3x400; 6x250" /></label>
        <label>Máximo de cuotas<input inputMode="numeric" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} placeholder="Si las elige el cliente" /></label></>}
      <label className="cl-ancho">Nota<input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="P. ej. Último recurso" /></label>
      <label className="cl-check cl-ancho"><input type="checkbox" checked={f.activa} onChange={(e) => setF({ ...f, activa: e.target.checked })} />Se puede usar</label>
    </Ventana>
  );
}

function EditarCobro({ onCerrar }: { onCerrar: () => void }) {
  const { cobro, eid, hacer } = useProductos();
  const [f, setF] = useState<CobroCfg>(cobro);
  const campo = (k: keyof CobroCfg, t: string, ph?: string) => <label>{t}<input value={f[k] ?? ""} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <Ventana titulo="Datos para cobrar" onCerrar={onCerrar} onGuardar={async () => {
      const ok = await hacer(() => guardarCobroCfg(eid, Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v?.trim()]).filter(([, v]) => v))), "Datos guardados");
      if (ok) onCerrar();
      return ok ? null : "No se ha guardado.";
    }}>
      {campo("titular", "Beneficiario")}{campo("cuenta", "Cuenta (IBAN)")}{campo("swift", "SWIFT")}{campo("banco", "Banco y dirección")}{campo("concepto", "Concepto", "Nombre y apellidos del cliente")}
      <label className="cl-ancho">En qué orden ofrecer las formas de pago<textarea rows={4} value={f.orden ?? ""} onChange={(e) => setF({ ...f, orden: e.target.value })} /></label>
    </Ventana>
  );
}

type Abierto = { t: "producto"; x: Partial<Producto> } | { t: "oferta"; x: Partial<OfertaCat>; p: Producto } | { t: "forma"; x: Partial<Forma>; o: OfertaCat } | { t: "cobro" } | null;
export function VistaCatalogo() {
  const { productos, ofertas, formas, cobro, hoy, edita, hacer } = useProductos();
  const [ab, setAb] = useState<Abierto>(null);
  if (!edita) return <div className="empty">Solo quien puede editar cambia los productos.</div>;
  const cerrar = () => setAb(null);
  const sueltas = ofertas.filter((o) => !o.producto_id);
  const mover = (i: number, d: number) => hacer(async () => {
    const xs = [...productos]; const [x] = xs.splice(i, 1); xs.splice(i + d, 0, x);
    await Promise.all(xs.map((p, k) => (p.orden === k ? null : guardarFila("mkt_productos", { id: p.id, empresa_id: p.empresa_id, orden: k }))));
  });
  return (
    <>
      <div className="pr-filtros">
        <button type="button" className="btn primary" onClick={() => setAb({ t: "producto", x: {} })}>＋ Producto</button>
        <button type="button" className="btn" onClick={() => setAb({ t: "cobro" })}>🏦 Datos para cobrar{cobro.cuenta ? "" : " (faltan)"}</button>
      </div>
      {productos.map((p, i) => {
        const os = ofertas.filter((o) => o.producto_id === p.id);
        return (
          <details key={p.id} className={"pr-prod" + (p.activo ? "" : " apagado")}>
            <summary><b>{p.nombre}</b><span>{[p.tipo === "reserva" ? "Reserva" : p.meses ? `${txt(p.meses)} ${p.meses === 1 ? "mes" : "meses"}` : null, `${os.length} ${os.length === 1 ? "oferta" : "ofertas"}`, p.activo ? null : "no se vende"].filter(Boolean).join(" · ")}</span></summary>
            <div className="pr-acc">
              <button type="button" className="btn mini" onClick={() => setAb({ t: "producto", x: p })}>Editar producto</button>
              <button type="button" className="btn mini" onClick={() => setAb({ t: "oferta", x: {}, p })}>＋ Oferta</button>
              <button type="button" className="btn mini ghost" disabled={i === 0} aria-label={`Subir ${p.nombre}`} onClick={() => mover(i, -1)}>↑</button>
              <button type="button" className="btn mini ghost" disabled={i === productos.length - 1} aria-label={`Bajar ${p.nombre}`} onClick={() => mover(i, 1)}>↓</button>
            </div>
            {os.map((o) => {
              const fs = formas.filter((f) => f.oferta_id === o.id);
              return (
                <section key={o.id} className={"pr-of" + (vigente(o, hoy) ? "" : " apagado")}>
                  <header><b>{o.nombre}</b><b>{euros(o.precio)}</b><span className="pr-chip">{o.publico === "nueva" ? "Ventas nuevas" : "Renovaciones"}</span>
                    {!vigente(o, hoy) && <span className="pr-chip">{o.activa ? "Caducada" : "No se vende"}</span>}<span className="pr-nota">{txt(o.comision_pct)} % comisión</span></header>
                  <ul>{fs.map((f) => <li key={f.id} className={f.activa ? "" : "apagado"}><button type="button" onClick={() => setAb({ t: "forma", x: f, o })}>
                    <b>{f.nombre}</b>{f.reserva > 0 && <span className="pr-chip">con reserva de {euros(f.reserva)}</span>}
                    <small>{[f.transferencia && "transferencia", f.enlace && new URL(f.enlace).host.replace(/^www\./, ""), f.tipo === "cuotas" && (escribirCuotas(f.cuotas) || `hasta ${f.max_cuotas} cuotas`)].filter(Boolean).join(" · ")}</small></button></li>)}</ul>
                  <div className="pr-acc">
                    <button type="button" className="btn mini" onClick={() => setAb({ t: "oferta", x: o, p })}>Editar oferta</button>
                    <button type="button" className="btn mini" onClick={() => setAb({ t: "forma", x: {}, o })}>＋ Forma de pago</button>
                    <button type="button" className="btn mini ghost" onClick={() => hacer(() => duplicarOferta(o, fs), "Copiada: ponle nombre y precio, y actívala")}>Duplicar</button>
                  </div>
                </section>
              );
            })}
            {!os.length && <p className="pr-nota">Añade una oferta con su precio.</p>}
          </details>
        );
      })}
      {!productos.length && <div className="empty">Crea el primer producto; dentro irán sus ofertas y sus formas de pago.</div>}
      {sueltas.length > 0 && productos.length > 0 && <section className="pr-of"><header><b>Ofertas sin producto</b></header>
        <ul>{sueltas.map((o) => <li key={o.id}><button type="button" onClick={() => setAb({ t: "oferta", x: o, p: productos[0] })}><b>{o.nombre}</b><small>{euros(o.precio)} · elige su producto</small></button></li>)}</ul></section>}
      {ab?.t === "producto" && <EditarProducto p={ab.x} onCerrar={cerrar} />}
      {ab?.t === "oferta" && <EditarOferta o={ab.x} producto={ab.p} onCerrar={cerrar} />}
      {ab?.t === "forma" && <EditarForma x={ab.x} oferta={ab.o} onCerrar={cerrar} />}
      {ab?.t === "cobro" && <EditarCobro onCerrar={cerrar} />}
    </>
  );
}
