"use client";
// Ventanas para definir productos: el producto con su precio, otros precios (renovación, promoción…), las formas de pago y los datos para cobrar.
import { useState } from "react";
import { borrarFila, copiarFormas, guardarCobroCfg, guardarFila } from "./datos";
import { useProductos } from "./Contexto";
import { aMeses, enUnidad, euros, nombreCorto, precioBase, TIPOS_FORMA, UNIDADES, type CobroCfg, type Forma, type OfertaCat, type PagoPlan, type Producto, type Unidad } from "./logica";

const num = (s: string) => (s.trim() === "" ? null : Number(s.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")));
const txt = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));
const mal = (...vs: (number | null)[]) => vs.some((v) => v != null && (isNaN(v) || v < 0));

/** Ventana con un formulario corto. Se cierra sola al guardar. */
export function Ventana({ titulo, onCerrar, onGuardar, onBorrar, children }: {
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

/** El producto y su precio normal, en la misma ventana. */
export function EditarProducto({ p, onCerrar, onHecho }: { p: Partial<Producto>; onCerrar: () => void; /** id del producto, o null si se ha borrado. */ onHecho?: (id: string | null) => void }) {
  const { eid, hacer, productos, ofertas, formas } = useProductos();
  const suyas = ofertas.filter((o) => p.id && o.producto_id === p.id);
  const base = p.id ? precioBase({ nombre: p.nombre! }, suyas) : null;
  const [f, setF] = useState({ nombre: p.nombre ?? "", descripcion: p.descripcion ?? "", dura: txt(p.meses == null ? null : enUnidad(p.meses, p.unidad)), unidad: p.unidad ?? "meses" as Unidad, tipo: p.tipo ?? "programa", activo: p.activo ?? true,
    precio: txt(base?.precio), pct: txt(base?.comision_pct ?? 10), publico: base?.publico ?? "nueva", notas: base?.notas ?? "" });
  return (
    <Ventana titulo={p.id ? "Editar producto" : "Nuevo producto"} onCerrar={onCerrar}
      onBorrar={p.id ? async () => {
        const n = formas.filter((x) => suyas.some((o) => o.id === x.oferta_id)).length;
        const ok = window.confirm(`¿Borrar «${p.nombre}»${n ? ` y sus ${n} formas de pago` : ""}? Si ya se ha vendido, mejor quita «Se vende ahora».`)
          && await hacer(async () => { for (const o of suyas) await borrarFila("mkt_ofertas", o.id); await borrarFila("mkt_productos", p.id!); }, "Producto borrado");
        if (ok) { onCerrar(); onHecho?.(null); }
        return ok;
      } : undefined}
      onGuardar={async () => {
        const nombre = f.nombre.trim(), dura = num(f.dura), meses = dura == null ? null : aMeses(dura, f.unidad), precio = num(f.precio), pct = num(f.pct) ?? 0;
        if (!nombre) return "Pon el nombre.";
        if (productos.some((x) => x.id !== p.id && x.nombre.trim().toLowerCase() === nombre.toLowerCase())) return "Ya hay un producto con ese nombre.";
        if (mal(dura)) return "La duración tiene que ser un número.";
        if (precio == null || mal(precio, pct)) return "El precio y la comisión tienen que ser números.";
        let id = p.id ?? "";
        const ok = await hacer(async () => {
          id = await guardarFila("mkt_productos", { id: p.id, empresa_id: eid, nombre, descripcion: f.descripcion.trim() || null, meses, ...(p.unidad || f.unidad !== "meses" ? { unidad: f.unidad } : {}), tipo: f.tipo, activo: f.activo, ...(p.id ? {} : { orden: Math.max(-1, ...productos.map((x) => x.orden)) + 1 }) });
          await guardarFila("mkt_ofertas", { id: base?.id, empresa_id: eid, producto_id: id, precio, comision_pct: pct, publico: f.publico, notas: f.notas.trim() || null,
            ...(!base || base.nombre === p.nombre ? { nombre } : {}), ...(base ? {} : { orden: ofertas.length }) });
          // Los otros precios llevan delante el nombre del producto: se cambia también.
          if (p.id && nombre !== p.nombre) for (const o of suyas) if (o.id !== base?.id && nombreCorto({ nombre: p.nombre! }, o) !== o.nombre)
            await guardarFila("mkt_ofertas", { id: o.id, empresa_id: eid, nombre: `${nombre} · ${nombreCorto({ nombre: p.nombre! }, o)}` });
        }, "Producto guardado");
        if (ok) { onCerrar(); onHecho?.(id); }
        return ok ? null : "No se ha guardado.";
      }}>
      <label className="cl-ancho">Nombre *<input value={f.nombre} autoFocus onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="P. ej. Adelgaza Para Siempre 6 meses" /></label>
      <label>Precio *<input inputMode="decimal" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} placeholder="€" /></label>
      <label>Duración<span className="pr-dura"><input inputMode="decimal" value={f.dura} onChange={(e) => setF({ ...f, dura: e.target.value })} />
        <select value={f.unidad} aria-label="Unidad de la duración" onChange={(e) => setF({ ...f, unidad: e.target.value as Unidad })}>{UNIDADES.map((u) => <option key={u.k} value={u.k}>{u.varios}</option>)}</select></span></label>
      <label>% comisión del closer<input inputMode="decimal" value={f.pct} onChange={(e) => setF({ ...f, pct: e.target.value })} /></label>
      <label>Para<select value={f.publico} onChange={(e) => setF({ ...f, publico: e.target.value as OfertaCat["publico"] })}><option value="nueva">Ventas nuevas</option><option value="renovacion">Renovaciones</option></select></label>
      <label>Tipo<select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as Producto["tipo"] })}><option value="programa">Programa</option><option value="reserva">Reserva de plaza</option><option value="otro">Otro</option></select></label>
      <label className="cl-ancho">Qué incluye<textarea rows={2} value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} /></label>
      <label className="cl-ancho">Notas para quien vende<textarea rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="Cuándo ofrecerlo, condiciones…" /></label>
      <label className="cl-check cl-ancho"><input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />Se vende ahora</label>
    </Ventana>
  );
}

/** Otro precio del mismo producto: renovación, promoción con fecha… con sus propias formas de pago. */
export function EditarPrecio({ o, producto, onCerrar }: { o: Partial<OfertaCat>; producto: Producto; onCerrar: () => void }) {
  const { eid, hacer, ofertas, formas } = useProductos();
  const base = precioBase(producto, ofertas.filter((x) => x.producto_id === producto.id));
  const deBase = formas.filter((x) => x.oferta_id === base?.id);
  const [f, setF] = useState({ nombre: o.id ? nombreCorto(producto, o as OfertaCat) : "", precio: txt(o.precio), pct: txt(o.comision_pct ?? base?.comision_pct ?? 10), publico: o.publico ?? "renovacion", hasta: o.hasta ?? "", notas: o.notas ?? "", activa: o.activa ?? true, copiar: false });
  return (
    <Ventana titulo={o.id ? "Editar precio" : `Otro precio de ${producto.nombre}`} onCerrar={onCerrar}
      onBorrar={o.id ? async () => {
        const n = formas.filter((x) => x.oferta_id === o.id).length;
        const ok = window.confirm(`¿Borrar «${f.nombre}»${n ? ` y sus ${n} formas de pago` : ""}? Si ya se ha vendido, mejor quita «Se vende ahora».`) && await hacer(() => borrarFila("mkt_ofertas", o.id!), "Precio borrado");
        if (ok) onCerrar(); return ok;
      } : undefined}
      onGuardar={async () => {
        const precio = num(f.precio), pct = num(f.pct) ?? 0, corto = f.nombre.trim();
        if (!corto) return "Pon para qué es: renovación, promoción…";
        if (precio == null || mal(precio, pct)) return "El precio y la comisión tienen que ser números.";
        const nombre = o.id && nombreCorto(producto, o as OfertaCat) === o.nombre ? corto : `${producto.nombre} · ${corto}`;
        if (ofertas.some((x) => x.id !== o.id && x.nombre.trim().toLowerCase() === nombre.toLowerCase())) return "Ya hay un precio con ese nombre en este producto.";
        const ok = await hacer(async () => {
          const id = await guardarFila("mkt_ofertas", { id: o.id, empresa_id: eid, producto_id: producto.id, nombre, precio, comision_pct: pct, publico: f.publico, hasta: f.hasta || null, notas: f.notas.trim() || null, activa: f.activa, ...(o.id ? {} : { orden: ofertas.length }) });
          if (f.copiar) await copiarFormas(deBase, id);
        }, "Precio guardado");
        if (ok) onCerrar();
        return ok ? null : "No se ha guardado.";
      }}>
      <label className="cl-ancho">Para qué es *<input value={f.nombre} autoFocus onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="P. ej. Renovación anticipada" /></label>
      <label>Precio *<input inputMode="decimal" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} placeholder="€" /></label>
      <label>% comisión<input inputMode="decimal" value={f.pct} onChange={(e) => setF({ ...f, pct: e.target.value })} /></label>
      <label>Sale en<select value={f.publico} onChange={(e) => setF({ ...f, publico: e.target.value as OfertaCat["publico"] })}><option value="nueva">Ventas nuevas</option><option value="renovacion">Renovaciones</option></select></label>
      <label>Disponible hasta<input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
      <label className="cl-ancho">Notas para quien vende<textarea rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="Cuándo ofrecerlo, condiciones…" /></label>
      {!o.id && deBase.length > 0 && <label className="cl-check cl-ancho"><input type="checkbox" checked={f.copiar} onChange={(e) => setF({ ...f, copiar: e.target.checked })} />Copiar las formas de pago del precio normal (después cambias enlaces e importes)</label>}
      <label className="cl-check cl-ancho"><input type="checkbox" checked={f.activa} onChange={(e) => setF({ ...f, activa: e.target.checked })} />Se vende ahora</label>
    </Ventana>
  );
}

/** Cuotas guardadas → filas para escribir. «resto» lleva lo que no se edita aquí (primer pago, si está disponible, nota). */
const filasCuota = (cs: Forma["cuotas"] | undefined) => (cs?.length ? cs : [{ n: 0 } as Forma["cuotas"][number]]).map(({ n, cuota, con, ...resto }): FilaCuota => ({ n: n ? String(n) : "", cuota: txt(cuota), con: con ?? "", resto }));
type FilaCuota = { n: string; cuota: string; con: string; resto: Record<string, unknown> };
type FilaPago = { importe: string; cada: string; unidad: "meses" | "dias" };
/** A la vista, solo la forma de pago, el precio y el enlace (lo pidió Carlos). Lo demás, en «Más opciones»: se guarda igual aunque no se abra. */
export function EditarForma({ x, oferta, onCerrar }: { x: Partial<Forma>; oferta: OfertaCat; onCerrar: () => void }) {
  const { eid, hacer, formas } = useProductos();
  const [f, setF] = useState({ tipo: x.tipo ?? "unico", nombre: x.nombre ?? "", transferencia: x.transferencia ?? !x.id, enlace: x.enlace ?? "", precio: txt(x.precio), reserva: txt(x.reserva || null), max: txt(x.max_cuotas), nota: x.nota ?? "", activa: x.activa ?? true });
  // Lo que cobramos cada mes y los plazos de la financiera van aparte: cambiar de forma de pago no mezcla unas con otros.
  const [cuotas, setCuotas] = useState(() => filasCuota(x.tipo === "cuotas" ? x.cuotas : undefined));
  const [plazos, setPlazos] = useState(() => filasCuota(x.tipo === "financiera" ? x.cuotas : undefined));
  const [mas, setMas] = useState(false);
  const [pagos, setPagos] = useState<FilaPago[]>(() => (x.pagos?.length ? x.pagos : [{ importe: 0 }, { importe: 0, meses: 1 }]).map((p: PagoPlan) => ({ importe: p.importe ? txt(p.importe) : "", cada: String(p.dias || p.meses || 0), unidad: p.dias ? "dias" : "meses" })));
  const tipo = TIPOS_FORMA.find((t) => t.k === f.tipo)!;
  /** El cliente elige las cuotas hasta un máximo: no hay importes que escribir. */
  const elige = x.tipo === "cuotas" && !x.cuotas?.length && !!x.max_cuotas;
  /** Se cobra el precio del producto: se enseña, pero se cambia en el producto. */
  const fijo = f.tipo === "unico" || (f.tipo === "cuotas" && elige);
  const total = pagos.reduce((t, p) => t + (num(p.importe) || 0), 0), reservado = num(f.reserva) || 0;
  const poner = <T,>(xs: T[], i: number, c: Partial<T>) => xs.map((y, k) => (k === i ? { ...y, ...c } : y));
  const guardar = async () => {
    const precio = num(f.precio), reserva = num(f.reserva) ?? 0, max = num(f.max), enlace = f.enlace.trim();
    const enMas = (error: string) => { setMas(true); return error; };
    if (mal(precio)) return "El precio tiene que ser un número.";
    if (enlace && !/^https:\/\/\S+$/i.test(enlace)) return "El enlace tiene que empezar por https://";
    if (mal(reserva, max)) return enMas("La reserva y el máximo de cuotas tienen que ser números.");
    if (!enlace && !f.transferencia) return enMas("Pon el enlace o marca que se cobra por transferencia.");
    const filas = f.tipo === "cuotas" ? cuotas : f.tipo === "financiera" ? plazos : [];
    const cs = filas.filter((c) => c.n.trim() || c.cuota.trim()).map((c) => ({ ...c.resto, n: num(c.n) ?? NaN, cuota: num(c.cuota), ...(f.tipo === "financiera" && c.con.trim() ? { con: c.con.trim() } : {}) }));
    if (cs.some((c) => !Number.isInteger(c.n) || c.n < 1 || c.cuota == null || mal(c.cuota))) { if (f.tipo === "financiera" || elige) setMas(true); return "Rellena cuántos pagos son y de cuánto."; }
    if (f.tipo === "cuotas" && !cs.length && !max) return enMas("Pon cuántos pagos son y de cuánto, o el máximo que puede elegir el cliente.");
    const ps = f.tipo === "plan" ? pagos.filter((p) => p.importe.trim()).map((p) => ({ importe: num(p.importe) ?? NaN, [p.unidad]: num(p.cada) ?? 0 })) as PagoPlan[] : [];
    if (f.tipo === "plan" && (ps.length < 2 || ps.some((p) => !(p.importe > 0) || !Number.isInteger(p.meses ?? p.dias) || (p.meses ?? p.dias)! < 0))) return "Pon al menos dos pagos, cada uno con su importe y cuándo toca.";
    const dias = (p: PagoPlan) => (p.dias ?? 0) + (p.meses ?? 0) * 30;
    if (ps.some((p, i) => i > 0 && dias(p) < dias(ps[i - 1]))) return "Ordena los pagos del primero al último.";
    // Al cambiar de forma de pago, el nombre de antes («Financiera…») ya no vale, salvo que lo hayan escrito ahora.
    const cambia = !!x.id && f.tipo !== x.tipo, nombre = (cambia && f.nombre === x.nombre ? "" : f.nombre.trim()) || tipo.t;
    const pierde = [x.cuotas?.length && "sus cuotas", x.pagos?.length && "sus pagos", x.max_cuotas && "su máximo de cuotas", x.tipo === "financiera" && x.precio != null && "su precio"].filter(Boolean);
    if (cambia && !window.confirm(`«${x.nombre}» pasa a ser «${nombre}»${pierde.length ? ` y se borran ${new Intl.ListFormat("es").format(pierde as string[])}` : ""}. ¿Guardar?`)) return "No se ha cambiado nada.";
    const ok = await hacer(() => guardarFila("mkt_oferta_formas", { id: x.id, empresa_id: eid, oferta_id: oferta.id, tipo: f.tipo, nombre, transferencia: f.transferencia, enlace: enlace || null, precio: f.tipo === "financiera" ? precio : f.tipo === x.tipo ? x.precio ?? null : null, reserva,
      cuotas: cs, ...(ps.length || x.pagos?.length ? { pagos: ps } : {}), max_cuotas: f.tipo === "cuotas" ? max : null, nota: f.nota.trim() || null, activa: f.activa, ...(x.id ? {} : { orden: Math.max(-1, ...formas.filter((y) => y.oferta_id === oferta.id).map((y) => y.orden)) + 1 }) }), "Forma de pago guardada");
    if (ok) onCerrar();
    return ok ? null : "No se ha guardado.";
  };
  return (
    <Ventana titulo={x.id ? "Editar forma de pago" : "Nueva forma de pago"} onCerrar={onCerrar} onGuardar={guardar}
      onBorrar={x.id ? async () => { const ok = window.confirm(`¿Borrar «${x.nombre}»?`) && await hacer(() => borrarFila("mkt_oferta_formas", x.id!), "Forma de pago borrada"); if (ok) onCerrar(); return ok; } : undefined}>
      <div className="cl-ancho"><p className="pr-nota">{oferta.nombre}{(!fijo || reservado > 0) && ` · ${euros(oferta.precio)}`}{reservado > 0 && ` · ya pagó ${euros(reservado)} de reserva`}</p>
        <div className="cl-pagos pr-tipos" role="radiogroup" aria-label="Forma de pago">
          {TIPOS_FORMA.map((t) => <button key={t.k} type="button" role="radio" aria-checked={f.tipo === t.k} title={t.d} onClick={() => setF({ ...f, tipo: t.k })}>{t.t}</button>)}
        </div></div>
      {fijo && <div className="cl-ancho pr-fijo"><small>Precio</small><b>{euros(oferta.precio == null ? null : oferta.precio - reservado)}</b>
        {f.tipo === "cuotas" && f.max.trim() && <span className="pr-cuando">hasta en {f.max} cuotas, las elige el cliente</span>}</div>}
      {f.tipo === "financiera" && <label>Precio que paga el cliente<input inputMode="decimal" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} placeholder={txt(oferta.precio)} /></label>}
      {f.tipo === "plan" && <div className="cl-ancho pr-filas">
        {pagos.map((p, i) => <div key={i}>
          <span>{i + 1}.º</span>
          <input inputMode="decimal" value={p.importe} aria-label={`Importe del pago ${i + 1}`} placeholder="€" onChange={(e) => setPagos(poner(pagos, i, { importe: e.target.value }))} />
          {i === 0 && p.cada === "0" ? <span className="pr-cuando">al contratar</span> : <><span>después de</span>
            <input inputMode="numeric" className="corto" value={p.cada} aria-label={`Cuándo toca el pago ${i + 1}`} onChange={(e) => setPagos(poner(pagos, i, { cada: e.target.value }))} />
            <select value={p.unidad} aria-label={`Meses o días del pago ${i + 1}`} onChange={(e) => setPagos(poner(pagos, i, { unidad: e.target.value as FilaPago["unidad"] }))}><option value="meses">{p.cada === "1" ? "mes" : "meses"}</option><option value="dias">{p.cada === "1" ? "día" : "días"}</option></select></>}
          {pagos.length > 2 && i > 0 && <button type="button" className="btn mini ghost" aria-label={`Quitar el pago ${i + 1}`} onClick={() => setPagos(pagos.filter((_, k) => k !== i))}>✕</button>}
        </div>)}
        <div><button type="button" className="btn mini" onClick={() => { const u = pagos[pagos.length - 1]; setPagos([...pagos, { importe: "", cada: String((num(u.cada) || 0) + (u.unidad === "dias" ? 30 : 1)), unidad: u.unidad }]); }}>＋ Otro pago</button>
          {total > 0 && <span className="pr-cuando">Total <b>{euros(total + reservado)}</b>{reservado ? " con la reserva" : ""}{oferta.precio != null && Math.abs(total + reservado - oferta.precio) > 0.01 ? ` (el precio es ${euros(oferta.precio)})` : ""}</span>}</div>
      </div>}
      {f.tipo === "cuotas" && !elige && <FilasCuotas filas={cuotas} poner={setCuotas} />}
      <label className="cl-ancho">Enlace de pago<input type="url" value={f.enlace} onChange={(e) => setF({ ...f, enlace: e.target.value })} placeholder="https:// (Hotmart, Stripe…)" /></label>
      <details className="cl-ancho pr-mas" open={mas} onToggle={(e) => setMas(e.currentTarget.open)}><summary>Más opciones</summary><div className="cl-campos">
        {f.tipo === "financiera" && <div className="cl-ancho"><p className="pr-nota">Lo que paga el cliente cada mes a la financiera</p><FilasCuotas filas={plazos} poner={setPlazos} con /></div>}
        {f.tipo === "cuotas" && elige && <div className="cl-ancho"><p className="pr-nota">Importe de cada cuota, si lo sabes</p><FilasCuotas filas={cuotas} poner={setCuotas} /></div>}
        {f.tipo === "cuotas" && <label>Si las elige el cliente, máximo<input inputMode="numeric" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} placeholder="Vacío = las que has puesto" /></label>}
        <label>Si ya pagó reserva de<input inputMode="decimal" value={f.reserva} onChange={(e) => setF({ ...f, reserva: e.target.value })} placeholder="Vacío = sin reserva" /></label>
        <label>Nombre<input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder={tipo.t} /></label>
        <label className="cl-ancho">Nota para quien vende<input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="P. ej. Último recurso" /></label>
        <label className="cl-check cl-ancho"><input type="checkbox" checked={f.transferencia} onChange={(e) => setF({ ...f, transferencia: e.target.checked })} />También por transferencia</label>
        <label className="cl-check cl-ancho"><input type="checkbox" checked={f.activa} onChange={(e) => setF({ ...f, activa: e.target.checked })} />Se puede usar</label>
      </div></details>
    </Ventana>
  );
}

/** «3 pagos de 299 €», una fila por opción. En la financiera, además, con quién. */
function FilasCuotas({ filas, poner, con }: { filas: FilaCuota[]; poner: (xs: FilaCuota[]) => void; con?: boolean }) {
  const cambia = (i: number, c: Partial<FilaCuota>) => poner(filas.map((y, k) => (k === i ? { ...y, ...c } : y)));
  return (
    <div className="cl-ancho pr-filas">
      {filas.map((c, i) => <div key={i}>
        <input inputMode="numeric" className="corto" value={c.n} aria-label="Número de pagos" placeholder="3" onChange={(e) => cambia(i, { n: e.target.value })} /><span>{c.resto.primera != null ? `pagos: ${euros(Number(c.resto.primera))} el primero y luego` : "pagos de"}</span>
        <input inputMode="decimal" value={c.cuota} aria-label="Importe de cada pago" placeholder="€" onChange={(e) => cambia(i, { cuota: e.target.value })} />
        {con && <input value={c.con} aria-label="Con quién" placeholder="Klarna, SeQura…" onChange={(e) => cambia(i, { con: e.target.value })} />}
        {filas.length > 1 && <button type="button" className="btn mini ghost" aria-label="Quitar esta opción" onClick={() => poner(filas.filter((_, k) => k !== i))}>✕</button>}
      </div>)}
      <div><button type="button" className="btn mini ghost" onClick={() => poner([...filas, { n: "", cuota: "", con: filas[filas.length - 1]?.con ?? "", resto: {} }])}>＋ Otra opción</button></div>
    </div>
  );
}

export function EditarCobro({ onCerrar }: { onCerrar: () => void }) {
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
