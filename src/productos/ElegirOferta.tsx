"use client";
// Elegir oferta y forma de pago: lo contratado y lo que se cobra hoy salen solos, con el enlace o la cuenta a mano para mandárselo al cliente.
// Lo usan el cierre del closer y «Añadir programa» en la ficha del cliente.
import { useEffect, useState } from "react";
import { Cobrar, Copiar } from "./Cobrar";
import { hoyLocal } from "./Contexto";
import { filasDe, filasIniciales, leerFilas, PagosMedida, type FilaMedida } from "./PagosMedida";
import { euros, importes, importesMedida, opcionesCuotas, reservasDe, textoCuota, textoForma, textoTransferencia, vigente, type Catalogo, type Forma, type PagoMedida } from "./logica";

export type Eleccion = {
  oferta_id: string; forma_id: string; forma: string; cuotas: number | null; contratado: number | null; recolectado: number | null;
  /** Pagos acordados solo para esta venta (vacío = forma de pago del catálogo). */ pagos_medida: PagoMedida[];
  /** % de comisión de la oferta. */ pct: number | null;
  /** Qué falta por elegir (null = completo). */ falta: string | null;
};
export type Inicial = { oferta_id?: string | null; forma_id?: string | null; cuotas?: number | null; forma?: string | null; contratado?: number | null; recolectado?: number | null; /** Reserva ya cobrada. */ reservado?: number; pagos_medida?: PagoMedida[] | null };

/** modo «reserva»: solo se cobra la señal. */
export function ElegirOferta({ catalogo: c, modo, primero, inicial, limpio, ver = "todo", onProducto, onCambio }: {
  catalogo: Catalogo; modo: "cierre" | "reserva"; /** Qué ofertas salen antes. */ primero: "nueva" | "renovacion"; inicial: Inicial; /** Solo apuntar lo ya pagado: sin enlaces ni cuenta para cobrar, ni la pregunta de la reserva. */ limpio?: boolean;
  /** Paso a paso: solo el producto, en botones, o solo el pago. Lo elegido no se pierde al cambiar. */ ver?: "todo" | "producto" | "pago" | "nada"; /** Se acaba de pulsar un producto. */ onProducto?: () => void; onCambio: (e: Eleccion) => void;
}) {
  const [ofId, setOfId] = useState(inicial.oferta_id ?? "");
  const [fId, setFId] = useState(inicial.forma_id ?? "");
  const [n, setN] = useState<number | null>(inicial.cuotas ?? null);
  const [reservado, setReservado] = useState(inicial.reservado ?? 0);
  const [senal, setSenal] = useState(modo === "reserva" && inicial.recolectado != null ? String(inicial.recolectado) : "");
  const [verReserva, setVerReserva] = useState(!!inicial.reservado);
  const [pagado, setPagado] = useState(true), [sabida, setSabida] = useState(!!inicial.reservado);
  const [medida, setMedida] = useState<FilaMedida[] | null>(modo === "cierre" && inicial.pagos_medida?.length ? filasDe(inicial.pagos_medida) : null);
  // Importes cambiados a mano. Una venta ya cerrada empieza con los suyos: puede llevar cobros apuntados después.
  const [mano, setMano] = useState<{ contratado: string; recolectado: string } | null>(modo === "cierre" && inicial.contratado != null && !inicial.pagos_medida?.length
    ? { contratado: String(inicial.contratado), recolectado: String(inicial.recolectado ?? "") } : null);

  const hoy = hoyLocal();
  const of = c.ofertas.find((o) => o.id === ofId) ?? null;
  const activos = new Map(c.productos.map((p) => [p.id, p]));
  const visibles = c.ofertas.filter((o) => o.id === inicial.oferta_id || (vigente(o, hoy) && (!o.producto_id || (activos.get(o.producto_id)?.activo && activos.get(o.producto_id)?.tipo !== "reserva"))));
  const todas = c.formas.filter((f) => f.oferta_id === ofId && (f.activa || f.id === inicial.forma_id));
  const reservas = reservasDe(todas);
  // Si no hay formas de pago para esa reserva, se usan las normales (descontando la reserva del importe).
  const propias = todas.filter((f) => f.reserva === reservado);
  const formas = propias.length ? propias : todas.filter((f) => !f.reserva);
  const ponerForma = (f: Forma | null) => { setFId(f?.id ?? ""); const o = f ? opcionesCuotas(f) : []; setN(o.length === 1 ? o[0] : null); setMano(null); };
  /** Si solo hay una forma de pago, no se pregunta. */
  const unica = (oferta: string, r: number) => { const ts = c.formas.filter((f) => f.oferta_id === oferta && f.activa), suyas = ts.filter((f) => f.reserva === r), fs = suyas.length ? suyas : ts.filter((f) => !f.reserva); return fs.length === 1 ? fs[0] : null; };
  const forma = todas.find((f) => f.id === fId) ?? null;
  const ns = forma ? opcionesCuotas(forma) : [];
  const calc = importes(of?.precio ?? null, forma, ns.length ? n : null, reservado);
  const num = (s: string) => (s.trim() === "" ? null : Number(s.trim().replace(",", ".")));
  const m = medida && modo === "cierre" ? leerFilas(medida, hoy) : null;
  const mImp = m && importesMedida(m.pagos, reservado, inicial.contratado != null && inicial.pagos_medida?.length ? { pagos: inicial.pagos_medida, recolectado: inicial.recolectado ?? null } : null);
  const contratado = mImp ? mImp.contratado : mano ? num(mano.contratado) : calc.contratado;
  const recolectado = modo === "reserva" ? num(senal) : mImp ? mImp.recolectado : mano ? num(mano.recolectado) : pagado ? calc.recolectado : reservado;
  const señales = [...new Set([...reservas, ...c.ofertas.filter((o) => o.producto_id && activos.get(o.producto_id)?.tipo === "reserva" && vigente(o, hoy) && o.precio).map((o) => o.precio!)])].sort((a, b) => a - b);
  const formasSenal = c.formas.filter((f) => f.activa && c.ofertas.some((o) => o.id === f.oferta_id && vigente(o, hoy) && o.precio === num(senal) && o.producto_id && activos.get(o.producto_id)?.tipo === "reserva"));

  const falta = !ofId ? "Elige el producto."
    : modo === "reserva" ? (num(senal) == null || isNaN(num(senal)!) ? "Pon el importe de la reserva." : null)
    : m ? m.falta
    : !forma && todas.length ? "Elige la forma de pago."
    : ns.length && !n ? "Elige en cuántas cuotas paga."
    : [contratado, recolectado].some((v) => v != null && isNaN(v)) ? "Los importes tienen que ser números."
    : contratado == null || recolectado == null ? "Pon lo contratado y lo cobrado hoy." : null;
  const texto = m ? `A medida · ${m.pagos.length} ${m.pagos.length === 1 ? "pago" : "pagos"}` : forma ? textoForma(forma, ns.length ? n : null) : modo === "cierre" ? (inicial.forma ?? "Pago único") : "";
  useEffect(() => {
    onCambio({ oferta_id: ofId, forma_id: modo === "reserva" || m ? "" : fId, pagos_medida: m?.pagos ?? [], forma: modo === "reserva" ? "" : texto, cuotas: modo !== "cierre" ? null : m ? m.pagos.length : forma?.tipo === "plan" ? forma.pagos.length : ns.length ? n : null, contratado, recolectado, pct: of?.comision_pct ?? null, falta });
    // Solo cuando cambia algo de lo elegido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ofId, fId, n, medida, texto, contratado, recolectado, falta, modo]);

  const grupo = (publico: "nueva" | "renovacion", t: string) => {
    const xs = visibles.filter((o) => (o.publico ?? "nueva") === publico);
    return xs.length ? <optgroup key={publico} label={t}>{xs.map((o) => <option key={o.id} value={o.id}>{o.nombre} · {euros(o.precio)}</option>)}</optgroup> : null;
  };
  const elegir = (id: string) => { setOfId(id); setMedida(null); ponerForma(modo === "cierre" ? unica(id, reservado) : null); };
  const botones = (publico: "nueva" | "renovacion") => visibles.filter((o) => (o.publico ?? "nueva") === publico).map((o) => <button key={o.id} type="button" role="radio" aria-checked={ofId === o.id} onClick={() => { if (o.id !== ofId) elegir(o.id); onProducto?.(); }}><b>{o.nombre}</b><span>{euros(o.precio)}</span></button>);
  const nuevas = botones("nueva"), renuevan = botones("renovacion"), abiertas = !nuevas.length || of?.publico === "renovacion";
  if (ver === "nada") return null;
  if (ver === "producto") return <div className="cl-ancho cl-productos" role="radiogroup" aria-label="Producto">{nuevas}{!!renuevan.length && <details open={abiertas}><summary>Renovaciones</summary><div>{renuevan}</div></details>}{of?.notas && <p className="pr-nota">{of.notas}</p>}</div>;
  const grupos = [grupo("nueva", "Ventas nuevas"), grupo("renovacion", "Renovaciones")];
  return (
    <>
      {ver === "todo" && <label className="cl-ancho">Producto *<select value={ofId} onChange={(e) => elegir(e.target.value)}>
        <option value="">— Elige —</option>{primero === "nueva" ? grupos : grupos.reverse()}</select></label>}
      {ver === "todo" && of?.notas && <p className="cl-ancho pr-nota">{of.notas}</p>}
      {modo === "reserva" && <div className="cl-ancho">
        <span className="cl-lbl">Importe de la reserva *</span>
        <div className="cl-pagos">{señales.map((s) => <button key={s} type="button" aria-pressed={num(senal) === s} onClick={() => setSenal(String(s))}>{euros(s)}</button>)}
          <input className="cl-pagos-otra" inputMode="decimal" value={senal} onChange={(e) => setSenal(e.target.value)} placeholder="Otro €" aria-label="Importe de la reserva" /></div>
        {!limpio && formasSenal.map((f) => <Cobrar key={f.id} forma={f} cobro={c.cobro} importe={num(senal)} />)}
      </div>}
      {modo === "cierre" && of && <>
        {!limpio && (reservas.length > 0 || reservado > 0) && (ver === "pago" && sabida && reservado > 0 ? <p className="cl-ancho cl-cobro">Ya pagó <b>{euros(reservado)}</b> de reserva <button type="button" className="fc-link" onClick={() => setSabida(false)}>Cambiar</button></p> : !verReserva ? <button type="button" className="fc-link cl-ancho cl-izq" onClick={() => setVerReserva(true)}>＋ Ya había pagado una reserva</button> : <div className="cl-ancho"><span className="cl-lbl">¿Había pagado reserva?</span>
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
          {ver === "pago" ? <div className="cl-pagado"><span className="cl-lbl">¿Ha pagado ya {euros(calc.hoy)}?</span><div className="cl-pagos" role="radiogroup" aria-label="Ya ha pagado"><button type="button" role="radio" aria-checked={pagado} onClick={() => setPagado(true)}>Sí, ya ha pagado</button><button type="button" role="radio" aria-checked={!pagado} onClick={() => setPagado(false)}>Todavía no</button></div></div>
            : <label className="cl-check pr-check"><input type="checkbox" checked={pagado} onChange={(e) => setPagado(e.target.checked)} />Ya lo ha pagado</label>}
        </div>)}
      </>}
    </>
  );
}
