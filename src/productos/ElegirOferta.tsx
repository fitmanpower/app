"use client";
// Elegir oferta y forma de pago: lo contratado y lo que se cobra hoy salen solos, con el enlace o la cuenta a mano para mandárselo al cliente.
// Lo usan el cierre del closer y «Añadir programa» en la ficha del cliente.
import { useEffect, useState } from "react";
import { Cobrar, Copiar, PedirPago } from "./Cobrar";
import { hoyLocal } from "./Contexto";
import { filasDe, filasIniciales, leerFilas, PagosMedida, type FilaMedida } from "./PagosMedida";
import { euros, importes, importesMedida, opcionesCuotas, reservasDe, textoCuota, textoForma, textoPlan, textoTransferencia, vigente, type Catalogo, type Forma, type PagoMedida } from "./logica";

export type Eleccion = {
  oferta_id: string; forma_id: string; forma: string; cuotas: number | null; contratado: number | null; recolectado: number | null;
  /** Pagos acordados solo para esta venta (vacío = forma de pago del catálogo). */ pagos_medida: PagoMedida[];
  /** % de comisión de la oferta. */ pct: number | null;
  /** Qué falta por elegir (null = completo). */ falta: string | null; /** De eso, lo de la forma de pago. */ faltaForma: string | null; /** Los pagos van a medida. */ aMedida: boolean;
  /** Paso a paso: si ha pagado, o si lo cobrado ya va puesto (venta que se edita, o nada que cobrar hoy) y no se pregunta. null = sin contestar. */ pagado: "si" | "no" | "mano" | "medida" | null;
};
export type Inicial = { oferta_id?: string | null; forma_id?: string | null; cuotas?: number | null; forma?: string | null; contratado?: number | null; recolectado?: number | null; /** Reserva ya cobrada. */ reservado?: number; pagos_medida?: PagoMedida[] | null; /** Ya se sabe que ha pagado. */ pagado?: boolean };
const ICONO: Record<Forma["tipo"], string> = { unico: "💶", financiera: "🏦", cuotas: "📅", plan: "🗓️" };

/** modo «reserva»: solo se cobra la señal. */
export function ElegirOferta({ catalogo: c, modo, primero, inicial, limpio, ver = "todo", onProducto, onForma, onCambio }: {
  catalogo: Catalogo; modo: "cierre" | "reserva"; /** Qué ofertas salen antes. */ primero: "nueva" | "renovacion"; inicial: Inicial; /** Solo apuntar lo ya pagado: sin enlaces ni cuenta para cobrar, ni la pregunta de la reserva. */ limpio?: boolean;
  /** Paso a paso: el producto, la forma de pago, los datos para que pague y, al final, si ya ha pagado. Lo elegido no se pierde al cambiar. */ ver?: "todo" | "producto" | "forma" | "datos" | "cobro" | "nada"; /** Forma de pago elegida del todo. */ onForma?: () => void; /** Se acaba de pulsar un producto. */ onProducto?: () => void; onCambio: (e: Eleccion) => void;
}) {
  const [ofId, setOfId] = useState(inicial.oferta_id ?? "");
  const [fId, setFId] = useState(inicial.forma_id ?? "");
  const [n, setN] = useState<number | null>(inicial.cuotas ?? null);
  const [reservado, setReservado] = useState(inicial.reservado ?? 0);
  const [senal, setSenal] = useState(modo === "reserva" && inicial.recolectado != null ? String(inicial.recolectado) : "");
  const [verReserva, setVerReserva] = useState(!!inicial.reservado);
  const [porPasos] = useState(ver !== "todo");
  const [pagado, setPagado] = useState<boolean | null>(porPasos && !inicial.pagado ? null : true), [sabida, setSabida] = useState(!!inicial.reservado);
  const [medida, setMedida] = useState<FilaMedida[] | null>(modo === "cierre" && inicial.pagos_medida?.length ? filasDe(inicial.pagos_medida) : null);
  // Importes cambiados a mano. Una venta ya cerrada empieza con los suyos: puede llevar cobros apuntados después.
  const [mano, setMano] = useState<{ contratado: string; recolectado: string } | null>(modo === "cierre" && inicial.contratado != null && !inicial.pagos_medida?.length
    ? { contratado: String(inicial.contratado), recolectado: String(inicial.recolectado ?? "") } : null);
  // Paso a paso se cambian el precio y lo que paga hoy; si lo ha pagado se pregunta al final.
  const [ajuste, setAjuste] = useState<{ total: string; hoy: string } | null>(null), [medidaNueva] = useState(porPasos && !inicial.pagos_medida?.length);

  const hoy = hoyLocal();
  const of = c.ofertas.find((o) => o.id === ofId) ?? null;
  const activos = new Map(c.productos.map((p) => [p.id, p]));
  const visibles = c.ofertas.filter((o) => o.id === inicial.oferta_id || (vigente(o, hoy) && (!o.producto_id || (activos.get(o.producto_id)?.activo && activos.get(o.producto_id)?.tipo !== "reserva"))));
  const todas = c.formas.filter((f) => f.oferta_id === ofId && (f.activa || f.id === inicial.forma_id));
  const reservas = reservasDe(todas);
  // Si no hay formas de pago para esa reserva, se usan las normales (descontando la reserva del importe).
  const propias = todas.filter((f) => f.reserva === reservado);
  const formas = propias.length ? propias : todas.filter((f) => !f.reserva);
  const ponerForma = (f: Forma | null) => { setFId(f?.id ?? ""); const o = f ? opcionesCuotas(f) : []; setN(o.length === 1 ? o[0] : null); setMano(null); setAjuste(null); if (porPasos) setPagado(null); };
  /** Si solo hay una forma de pago, no se pregunta. */
  const unica = (oferta: string, r: number) => { const ts = c.formas.filter((f) => f.oferta_id === oferta && f.activa), suyas = ts.filter((f) => f.reserva === r), fs = suyas.length ? suyas : ts.filter((f) => !f.reserva); return fs.length === 1 ? fs[0] : null; };
  const forma = todas.find((f) => f.id === fId) ?? null;
  const ns = forma ? opcionesCuotas(forma) : [];
  const calc = importes(of?.precio ?? null, forma, ns.length ? n : null, reservado);
  const num = (s: string) => (s.trim() === "" ? null : Number(s.trim().replace(",", ".")));
  const tocaHoy = (f: { fecha: string }) => !!f.fecha && f.fecha <= hoy;
  const m = medida && modo === "cierre" ? leerFilas(medidaNueva ? medida.map((f) => ({ ...f, cobrado: pagado === true && tocaHoy(f) })) : medida, hoy) : null;
  const mImp = m && importesMedida(m.pagos, reservado, inicial.contratado != null && inicial.pagos_medida?.length ? { pagos: inicial.pagos_medida, recolectado: inicial.recolectado ?? null } : null);
  /** Lo que tiene que pagar hoy. */
  const importeHoy = m ? m.pagos.filter(tocaHoy).reduce((t, x) => t + x.importe, 0) : ajuste ? num(ajuste.hoy) : calc.hoy;
  const contratado = mImp ? mImp.contratado : mano ? num(mano.contratado) : ajuste ? num(ajuste.total) : calc.contratado;
  const recolectado = modo === "reserva" ? num(senal) : mImp ? mImp.recolectado : mano ? num(mano.recolectado) : pagado === false ? reservado : ajuste ? (importeHoy == null ? null : Math.round((importeHoy + reservado) * 100) / 100) : calc.recolectado;
  const señales = [...new Set([...reservas, ...c.ofertas.filter((o) => o.producto_id && activos.get(o.producto_id)?.tipo === "reserva" && vigente(o, hoy) && o.precio).map((o) => o.precio!)])].sort((a, b) => a - b);
  const formasSenal = c.formas.filter((f) => f.activa && c.ofertas.some((o) => o.id === f.oferta_id && vigente(o, hoy) && o.precio === num(senal) && o.producto_id && activos.get(o.producto_id)?.tipo === "reserva"));

  const faltaForma = !ofId ? "Elige el producto."
    : modo === "reserva" ? (num(senal) == null || isNaN(num(senal)!) ? "Pon el importe de la reserva." : null)
    : m ? m.falta
    : !forma && todas.length ? "Elige la forma de pago."
    : ns.length && !n ? "Elige en cuántas cuotas paga."
    : [contratado, recolectado].some((v) => v != null && isNaN(v)) ? "Los importes tienen que ser números."
    : contratado == null || recolectado == null ? porPasos && !mano ? "Pon el precio total y lo que paga hoy." : "Pon lo contratado y lo cobrado hoy." : null;
  const sinPregunta = !!m && (!medidaNueva || !importeHoy);
  const falta = faltaForma ?? (modo === "cierre" && !sinPregunta && !mano && pagado === null ? "Di si ya ha pagado." : null);
  const estadoPago = sinPregunta ? "medida" : mano ? "mano" : pagado === null ? null : pagado ? "si" : "no";
  const texto = m ? `A medida · ${m.pagos.length} ${m.pagos.length === 1 ? "pago" : "pagos"}` : forma ? textoForma(forma, ns.length ? n : null) : modo === "cierre" ? (inicial.forma ?? "Pago único") : "";
  useEffect(() => {
    onCambio({ oferta_id: ofId, forma_id: modo === "reserva" || m ? "" : fId, pagos_medida: m?.pagos ?? [], forma: modo === "reserva" ? "" : texto, cuotas: modo !== "cierre" ? null : m ? m.pagos.length : forma?.tipo === "plan" ? forma.pagos.length : ns.length ? n : null, contratado, recolectado, pct: of?.comision_pct ?? null, falta, faltaForma, aMedida: !!m, pagado: estadoPago });
    // Solo cuando cambia algo de lo elegido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ofId, fId, n, medida, texto, contratado, recolectado, falta, faltaForma, estadoPago, modo]);

  const grupo = (publico: "nueva" | "renovacion", t: string) => {
    const xs = visibles.filter((o) => (o.publico ?? "nueva") === publico);
    return xs.length ? <optgroup key={publico} label={t}>{xs.map((o) => <option key={o.id} value={o.id}>{o.nombre} · {euros(o.precio)}</option>)}</optgroup> : null;
  };
  const elegir = (id: string) => { setOfId(id); setMedida(null); ponerForma(modo === "cierre" ? unica(id, reservado) : null); };
  const botones = (publico: "nueva" | "renovacion") => visibles.filter((o) => (o.publico ?? "nueva") === publico).map((o) => <button key={o.id} type="button" role="radio" aria-checked={ofId === o.id} onClick={() => { if (o.id !== ofId) elegir(o.id); onProducto?.(); }}><b>{o.nombre}</b><span>{euros(o.precio)}</span></button>);
  const nuevas = botones("nueva"), renuevan = botones("renovacion"), abiertas = !nuevas.length || of?.publico === "renovacion";
  if (ver === "nada") return null;
  if (ver === "producto") return <div className="cl-ancho cl-productos" role="radiogroup" aria-label="Producto">{nuevas}{!!renuevan.length && <details open={abiertas}><summary>Renovaciones</summary><div>{renuevan}</div></details>}{of?.notas && <p className="pr-nota">{of.notas}</p>}</div>;
  const inputsMano = mano && <>
    <label>Precio total<input inputMode="decimal" value={mano.contratado} onChange={(e) => setMano({ ...mano, contratado: e.target.value })} placeholder="€" /></label>
    <label>Cobrado{reservado ? " (con la reserva)" : ""}<input inputMode="decimal" value={mano.recolectado} onChange={(e) => setMano({ ...mano, recolectado: e.target.value })} placeholder="€" /></label></>;
  const elegirReserva = <div className="cl-ancho"><span className="cl-lbl">¿Cuánto pagó de reserva?</span>
    <div className="cl-pagos" role="radiogroup" aria-label="Reserva">{[...new Set([0, ...reservas, reservado])].sort((a, b) => a - b).map((r) => <button key={r} type="button" role="radio" aria-checked={reservado === r} onClick={() => { setReservado(r); ponerForma(medida ? null : unica(ofId, r)); }}>{r ? euros(r) : "Nada"}</button>)}</div></div>;
  const transferMedida = medida?.some((f) => f.metodo === "Transferencia") && c.cobro.cuenta && <div className="cl-ancho pr-pedir"><div><i aria-hidden="true">🏦</i><span><b>Transferencia</b><small>Importe, cuenta y concepto</small></span><Copiar texto={textoTransferencia(c.cobro, m?.pagos.find((p) => p.metodo === "Transferencia")?.importe ?? null)} t="Copiar datos" /></div></div>;
  const pedir = m ? transferMedida : forma && <div className="cl-ancho"><PedirPago forma={forma} cobro={c.cobro} importe={importeHoy} /></div>;
  const tarjeta = (pie?: React.ReactNode) => <div className="cl-ancho cl-importe"><small>{ns.length || forma?.tipo === "plan" || m ? "Primer pago, hoy" : "Hoy paga"}</small><b>{euros(importeHoy)}</b>
    <span>{texto}</span>{contratado !== importeHoy && <span>Total {euros(contratado)}{reservado ? `, con ${euros(reservado)} de reserva ya pagados` : ""}</span>}{pie}</div>;
  // ───── Paso a paso: una pregunta por pantalla ─────
  if (ver === "forma" && modo === "cierre") {
    if (!of) return null;
    if (medida) return <>
      <button type="button" className="fc-link cl-ancho cl-izq" onClick={() => { setMedida(null); ponerForma(null); }}>← Elegir otra forma de pago</button>
      <PagosMedida filas={medida} onCambio={(f) => { setMedida(f); if (medidaNueva) setPagado(null); }} precio={of.precio} reservado={reservado} sinCobrado={medidaNueva} />
      <p className="cl-ancho cl-cobro">Total <b>{euros(contratado)}</b> · {medidaNueva ? "hoy paga" : "cobrado"} <b>{euros(medidaNueva ? importeHoy : recolectado)}</b>{reservado ? ` (con ${euros(reservado)} de reserva)` : ""}</p>
      {transferMedida}
    </>;
    const que = (f: Forma) => { const x = importes(of.precio, f, null, reservado).hoy, qs = f.cuotas.filter((q) => q.cuota != null).map(textoCuota), max = Math.max(0, ...opcionesCuotas(f));
      return f.tipo === "plan" ? textoPlan(f.pagos) : f.tipo === "cuotas" ? qs.join(" o ") || `Hasta ${max} cuotas` : f.tipo === "financiera" ? `Lo paga a plazos y cobramos ${euros(x)} de una vez` : `${euros(x)} de una vez`; };
    const tocar = (f: Forma) => { if (f.id !== fId) ponerForma(f); if (opcionesCuotas(f).length < 2) onForma?.(); };
    return <>
      <div className="cl-ancho cl-productos cl-formas" role="radiogroup" aria-label="Forma de pago">
        {formas.map((f) => <div key={f.id} role="presentation"><button type="button" role="radio" aria-checked={fId === f.id} onClick={() => tocar(f)}><i aria-hidden="true">{ICONO[f.tipo]}</i><span><b>{f.nombre}</b><small>{que(f)}</small></span></button>
          {fId === f.id && ns.length > 1 && <div className="cl-cuotas"><span className="cl-lbl">¿En cuántas cuotas?</span><div className="cl-pagos" role="radiogroup" aria-label="Cuotas">{ns.map((x) => { const q = f.cuotas.find((y) => y.n === x); return <button key={x} type="button" role="radio" aria-checked={n === x} onClick={() => { if (n !== x) { setN(x); setMano(null); setAjuste(null); setPagado(null); } onForma?.(); }}>{q?.cuota != null ? textoCuota(q) : x}</button>; })}</div></div>}</div>)}
        {!todas.length && <button type="button" role="radio" aria-checked={false} onClick={() => onForma?.()}><i aria-hidden="true">💶</i><span><b>Pago único</b><small>{of.precio == null ? "De una vez" : `${euros(calc.hoy)} de una vez`}</small></span></button>}
        <button type="button" role="radio" aria-checked={false} onClick={() => { setMedida(filasIniciales(hoy)); ponerForma(null); }}><i aria-hidden="true">✏️</i><span><b>A medida</b><small>Otros importes o fechas, solo para esta venta</small></span></button>
      </div>
      {sabida && reservado > 0 ? <p className="cl-ancho pr-nota">Los {euros(reservado)} de la reserva ya están descontados. <button type="button" className="fc-link" onClick={() => setSabida(false)}>Cambiar</button></p>
        : verReserva ? elegirReserva : reservas.length > 0 && <button type="button" className="fc-link cl-ancho cl-izq" onClick={() => setVerReserva(true)}>¿Ya había pagado una reserva?</button>}
    </>;
  }
  if (ver === "datos" && modo === "cierre") {
    if (!of) return null;
    // Una venta ya cerrada que se edita: sus importes, tal como están guardados.
    if (mano) return <>{inputsMano}{pedir && <details className="cl-ancho pr-det"><summary>Datos para que pague</summary>{pedir}</details>}</>;
    const sinPrecio = calc.contratado == null || calc.hoy == null, a = ajuste ?? { total: "", hoy: "" };
    return <>
      {ajuste || sinPrecio ? <>
        <label>Precio total<input inputMode="decimal" value={a.total} onChange={(e) => { setAjuste({ ...a, total: e.target.value }); setPagado(null); }} placeholder="€" /></label>
        <label>Hoy paga<input inputMode="decimal" value={a.hoy} onChange={(e) => { setAjuste({ ...a, hoy: e.target.value }); setPagado(null); }} placeholder="€" /></label>
        {!sinPrecio && <button type="button" className="fc-link cl-ancho cl-izq" onClick={() => { setAjuste(null); setPagado(null); }}>Volver al importe normal</button>}</>
        : tarjeta(<button type="button" className="fc-link" onClick={() => setAjuste({ total: String(contratado ?? ""), hoy: String(calc.hoy ?? "") })}>Cambiar importe</button>)}
      {pedir}
      <p className="cl-ancho pr-nota">Mientras paga, sigue tú con el alta. Al final confirmas si ha pagado.</p>
    </>;
  }
  if (ver === "cobro" && modo === "cierre") {
    if (!of) return null;
    return <>
      {tarjeta()}
      <div className="cl-ancho em-sino" role="radiogroup" aria-label="Ya ha pagado">
        <button type="button" role="radio" aria-checked={pagado === true} onClick={() => setPagado(true)}><b>✅ Sí</b><small>Ya ha pagado</small></button>
        <button type="button" role="radio" aria-checked={pagado === false} onClick={() => setPagado(false)}><b>⏳ Todavía no</b><small>Guardar como pendiente</small></button></div>
      {pagado === false && pedir}
    </>;
  }
  const grupos = [grupo("nueva", "Ventas nuevas"), grupo("renovacion", "Renovaciones")];
  return (
    <>
      {ver === "todo" && <label className="cl-ancho">Producto *<select value={ofId} onChange={(e) => elegir(e.target.value)}>
        <option value="">— Elige —</option>{primero === "nueva" ? grupos : grupos.reverse()}</select></label>}
      {ver === "todo" && of?.notas && <p className="cl-ancho pr-nota">{of.notas}</p>}
      {modo === "reserva" && <div className="cl-ancho">
        <span className="cl-lbl">Importe de la reserva *</span>
        <div className={"cl-pagos" + (porPasos ? " cl-senal" : "")}>{señales.map((s) => <button key={s} type="button" aria-pressed={num(senal) === s} onClick={() => setSenal(String(s))}>{euros(s)}</button>)}
          <input className="cl-pagos-otra" inputMode="decimal" value={senal} onChange={(e) => setSenal(e.target.value)} placeholder="Otro €" aria-label="Importe de la reserva" /></div>
        {!limpio && formasSenal.map((f) => (porPasos ? <PedirPago key={f.id} forma={f} cobro={c.cobro} importe={num(senal)} /> : <Cobrar key={f.id} forma={f} cobro={c.cobro} importe={num(senal)} />))}
      </div>}
      {modo === "cierre" && of && <>
        {!limpio && (reservas.length > 0 || reservado > 0) && (!verReserva ? <button type="button" className="fc-link cl-ancho cl-izq" onClick={() => setVerReserva(true)}>＋ Ya había pagado una reserva</button> : <div className="cl-ancho"><span className="cl-lbl">¿Había pagado reserva?</span>
          <div className="cl-pagos" role="radiogroup">{[...new Set([0, ...reservas, reservado])].sort((a, b) => a - b).map((r) => <button key={r} type="button" role="radio" aria-checked={reservado === r} onClick={() => { setReservado(r); ponerForma(medida ? null : unica(ofId, r)); }}>{r ? euros(r) : "No"}</button>)}</div></div>)}
        <div className="cl-ancho"><span className="cl-lbl">Forma de pago{todas.length || medida ? " *" : ""}</span>
          <div className="cl-pagos" role="radiogroup">{formas.map((f) => <button key={f.id} type="button" role="radio" aria-checked={!medida && fId === f.id} onClick={() => { setMedida(null); ponerForma(f); }}>{f.nombre}</button>)}
            <button type="button" role="radio" aria-checked={!!medida} title="Otros importes, fechas o métodos, solo para esta venta" onClick={() => { if (medida) return; setMedida(filasIniciales(hoy)); ponerForma(null); }}>＋ A medida</button></div></div>
        {medida && <PagosMedida filas={medida} onCambio={setMedida} precio={of.precio} reservado={reservado} />}
        {medida && <p className="cl-ancho cl-cobro">Contratado <b>{euros(contratado)}</b> · cobrado <b>{euros(recolectado)}</b>{reservado ? ` (con ${euros(reservado)} de reserva)` : ""}</p>}
        {!limpio && medida?.some((f) => f.metodo === "Transferencia") && c.cobro.cuenta && <div className="cl-ancho pr-cobrar"><div className="pr-via"><span>Transferencia</span><code>{c.cobro.cuenta}</code><Copiar texto={textoTransferencia(c.cobro, m?.pagos.find((p) => p.metodo === "Transferencia")?.importe ?? null)} t="Copiar datos" /></div></div>}
        {(ns.length > 1 || (ns.length === 1 && !n)) && <div className="cl-ancho"><span className="cl-lbl">¿En cuántas cuotas? *</span>
          <div className="cl-pagos" role="radiogroup">{ns.map((x) => { const q = forma!.cuotas.find((y) => y.n === x); return <button key={x} type="button" role="radio" aria-checked={n === x} onClick={() => { setN(x); setMano(null); }}>{q?.cuota != null ? textoCuota(q) : x}</button>; })}</div></div>}
        {forma && !limpio && <div className="cl-ancho"><Cobrar forma={forma} cobro={c.cobro} importe={calc.hoy} /></div>}
        {!medida && (forma || !todas.length) && (mano ? <>
          <label>Contratado<input inputMode="decimal" value={mano.contratado} onChange={(e) => setMano({ ...mano, contratado: e.target.value })} placeholder="€" /></label>
          <label>Cobrado{reservado ? " (con la reserva)" : ""}<input inputMode="decimal" value={mano.recolectado} onChange={(e) => setMano({ ...mano, recolectado: e.target.value })} placeholder="€" /></label>
        </> : contratado != null && calc.recolectado != null && <div className="cl-ancho">
          <p className="cl-cobro">Contratado <b>{euros(contratado)}</b> · hoy se cobra <b>{euros(calc.hoy)}</b>{reservado ? ` (más ${euros(reservado)} de reserva)` : ""}
            <button type="button" className="fc-link" onClick={() => setMano({ contratado: String(contratado), recolectado: String(recolectado ?? "") })}>Cambiar importes</button></p>
          {<label className="cl-check pr-check"><input type="checkbox" checked={pagado !== false} onChange={(e) => setPagado(e.target.checked)} />Ya lo ha pagado</label>}
        </div>)}
      </>}
    </>
  );
}
