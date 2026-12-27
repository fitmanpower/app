"use client";
// Programas contratados por una persona y sus cobros. Los de una venta los crea la llamada al cerrarla; las renovaciones se añaden aquí.
// Apuntar un cobro pone al día lo recolectado de la llamada en la que se vendió.
import { useCallback, useEffect, useState } from "react";
import "@/closer/closer.css";
import { supabase } from "@/lib/supabase";
import { MasDatos } from "@/closer/MasDatos";
import { useMarketing } from "@/marketing/Contexto";
import { hoyLocal } from "./Contexto";
import { SoltarComprobante, VerComprobantes } from "./Comprobantes";
import { borrarCobro, borrarComprobante, crearCompra, estadoCompra, guardarCobro, leerCatalogo, leerCompras, leerComprobantes, leerEnFinanzas, subirComprobantes, type Comprobante, type EnFinanzas } from "./datos";
import { ElegirOferta, type Eleccion } from "./ElegirOferta";
import { ESTADOS as ESTADOS_CONTRATO, pendiente } from "./contratos/contrato";
import { contratosDeCompras, type ContratoFila } from "./contratos/datos";
import type { ContratoElegido } from "./contratos/AlCerrar";
import { AltaAlCerrar, MandarAlta, type Alta, type OnbElegido } from "./onboarding/AlCerrar";
import { ContratoDeCompra } from "./contratos/Enviar";
import { OnboardingDeCompra } from "./onboarding/DeCompra";
import { cuentas, euros, revisarEnFinanzas, type Catalogo, type Cobro, type Compra } from "./logica";
import { METODOS } from "./PagosMedida";
import { PagosRecibidos } from "./PagosRecibidos";
import "./productos.css";

const dia = (s: string | null) => (s ? new Date(s + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "");
const ESTADOS: Record<Compra["estado"], string> = { reserva: "Reserva", activa: "", devolucion: "Devolución", anulada: "Anulado" };

function NuevoPrograma({ eid, personaId, onCerrar, onHecho }: { eid: string; personaId: string; onCerrar: () => void; onHecho: (aviso?: string) => void }) {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [contrato, setContrato] = useState<ContratoElegido | null>(null);
  const [mandando, setMandando] = useState<{ compra: string; a: Alta } | null>(null);
  const [onb, setOnb] = useState<OnbElegido | null>(null);
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [e, setE] = useState<Eleccion | null>(null);
  const [fecha, setFecha] = useState(hoyLocal);
  const [inicio, setInicio] = useState("");
  const [coach, setCoach] = useState("");
  const [mas, setMas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [yendo, setYendo] = useState(false);
  useEffect(() => { leerCatalogo(eid).then(setCat, (x) => setError((x as Error).message)); }, [eid]);
  useEffect(() => { void supabase().from("mkt_personas").select("email").eq("id", personaId).maybeSingle().then(({ data }) => setEmail((data?.email as string | undefined) ?? null)); }, [personaId]);
  const guardar = async () => {
    if (!e || e.falta) return setError(e?.falta ?? "Elige el producto.");
    const conContrato = contrato && contrato.via !== "no" ? contrato : null;
    if (conContrato?.falta) return setError(conContrato.falta);
    if (onb && !onb.plantilla) return setError("Marca qué onboarding empieza.");
    setYendo(true); setError(null);
    try {
      const compra = await crearCompra(personaId, { oferta_id: e.oferta_id, forma_id: e.forma_id, forma: e.forma, cuotas: e.cuotas, pagos_medida: e.pagos_medida, contratado: e.contratado, recolectado: e.recolectado, fecha, inicio, coach });
      if (conContrato || onb) setMandando({ compra, a: { contrato: conContrato, onb } }); else onHecho();
    } catch (x) { setError((x as Error).message); setYendo(false); }
  };
  return (
    <div className="cl-modal" role="presentation" onClick={(x) => { if (x.target === x.currentTarget && !yendo && !mandando) onCerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-label="Añadir programa">
        <div className="cl-modal-cab"><h2>{mandando ? mandando.a.onb ? "Onboarding" : "Contrato" : "Añadir programa"}</h2>{!mandando && <button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button>}</div>
        {mandando ? <MandarAlta eid={eid} compra={mandando.compra} alta={mandando.a} onListo={onHecho} /> : <>
        <div className="cl-campos">
          {!cat ? <p className="cl-ancho cl-auto">Cargando productos…</p> : <ElegirOferta catalogo={cat} modo="cierre" primero="renovacion" inicial={{}} onCambio={setE} />}
          {cat && email !== undefined && <AltaAlCerrar eid={eid} producto={cat.ofertas.find((o) => o.id === e?.oferta_id)?.producto_id ?? null} email={email} onCambio={setContrato} onOnb={setOnb} />}
          <MasDatos abierto={mas} onAbrir={setMas} resumen={[fecha === hoyLocal() ? "Comprado hoy" : `Comprado el ${dia(fecha)}`, inicio ? `empieza el ${dia(inicio)}` : "sin fecha de inicio", coach.trim() ? `coach: ${coach.trim()}` : "sin coach"]}>
            <label>Fecha de compra<input type="date" value={fecha} onChange={(x) => setFecha(x.target.value)} /></label>
            <label>Empieza<input type="date" value={inicio} onChange={(x) => setInicio(x.target.value)} /></label>
            <label>Coach<input value={coach} onChange={(x) => setCoach(x.target.value)} /></label>
          </MasDatos>
        </div>
        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie"><button type="button" className="btn ghost" onClick={onCerrar} disabled={yendo}>Cancelar</button>
          <button type="button" className="btn primary" onClick={guardar} disabled={yendo || !cat}>{yendo ? "Guardando…" : "Guardar"}</button></div>
        </>}
      </div>
    </div>
  );
}

function EditarCobro({ eid, compra, x, comps, onCerrar, hacer }: { eid: string; compra: Compra; x: Partial<Cobro>; comps: Comprobante[]; onCerrar: () => void; hacer: (fn: () => Promise<unknown>, ok: string) => Promise<boolean> }) {
  const [f, setF] = useState({ concepto: x.concepto ?? "Pago", importe: x.importe != null ? String(x.importe) : "", vence: x.vence ?? hoyLocal(), cobrado: x.id ? !!x.cobrado_el : true, cobrado_el: x.cobrado_el ?? hoyLocal(), metodo: x.metodo ?? "", nota: x.nota ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [yendo, setYendo] = useState(false);
  const [archivos, setArchivos] = useState<File[]>([]);
  const ir = async (fn: () => Promise<unknown>, ok: string) => { setYendo(true); if (await hacer(fn, ok)) onCerrar(); else setYendo(false); };
  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !yendo) onCerrar(); }}>
      <form className="cl-modal-c" role="dialog" aria-label="Pago" onSubmit={(e) => {
        e.preventDefault();
        const importe = Number(f.importe.trim().replace(",", "."));
        if (!f.importe.trim() || isNaN(importe) || !importe) return setError("Pon el importe (en negativo si es una devolución).");
        void ir(async () => { const id = await guardarCobro(compra.id, x.id ?? null, { concepto: f.concepto, importe, vence: f.cobrado && !x.id ? f.cobrado_el : f.vence, cobrado_el: f.cobrado ? f.cobrado_el : "", metodo: f.metodo, nota: f.nota });
          if (archivos.length) await subirComprobantes(eid, archivos, { compra_id: compra.id, cobro_id: id }); }, "Pago guardado");
      }}>
        <div className="cl-modal-cab"><div><h2>{x.id ? "Editar pago" : "Añadir pago"}</h2><small>{compra.programa}</small></div><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        <div className="cl-campos">
          <label>Importe *<input inputMode="text" value={f.importe} autoFocus onChange={(e) => setF({ ...f, importe: e.target.value })} placeholder="€" /></label>
          <label>Concepto<input value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} /></label>
          <label className="cl-check cl-ancho"><input type="checkbox" checked={f.cobrado} onChange={(e) => setF({ ...f, cobrado: e.target.checked })} />Ya está cobrado</label>
          {f.cobrado ? <label>Cobrado el<input type="date" value={f.cobrado_el} required onChange={(e) => setF({ ...f, cobrado_el: e.target.value })} /></label>
            : <label>Vence el<input type="date" value={f.vence} required onChange={(e) => setF({ ...f, vence: e.target.value })} /></label>}
          <label>Método<input list="pr-metodos" value={f.metodo} onChange={(e) => setF({ ...f, metodo: e.target.value })} placeholder="Transferencia, Hotmart…" /></label>
          <label className="cl-ancho">Nota<input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} /></label>
          <SoltarComprobante archivos={archivos} onCambio={setArchivos} guardados={comps} />
        </div>
        <datalist id="pr-metodos">{METODOS.map((m) => <option key={m} value={m} />)}</datalist>
        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie">
          {x.id && <button type="button" className="btn ghost danger pr-izq" disabled={yendo} onClick={() => window.confirm("¿Borrar este pago?") && void ir(() => borrarCobro(x.id!), "Pago borrado")}>Borrar</button>}
          <button type="button" className="btn ghost" onClick={onCerrar} disabled={yendo}>Cancelar</button><button type="submit" className="btn primary" disabled={yendo}>Guardar</button></div>
      </form>
    </div>
  );
}

/** Si el pago cobrado ya está apuntado en el Sheet de Finanzas. */
function EnSheet({ x, hoy }: { x?: EnFinanzas; hoy: string }) {
  if (x && (x.estado === "ok" || x.estado === "doble")) return <span className="pr-chip verde" title={`Fila ${x.fila} del Sheet de Finanzas, con fecha ${dia(x.fecha_hoja)}`}>✓ En Finanzas</span>;
  if (x && revisarEnFinanzas(x, hoy)) return <span className="pr-chip rojo" title={x.estado === "duda" ? `Se parece a la fila ${x.fila} del Sheet de Finanzas. Se decide en Finanzas.` : "Cobrado hace más de 3 días y no se encuentra en el Sheet de Finanzas"}>{x.estado === "duda" ? "¿En Finanzas?" : "No está en Finanzas"}</span>;
  return <span className="pr-chip verde">✓</span>;
}

export function ProgramasPersona({ personaId, eid }: { personaId: string; eid: string }) {
  const { aviso } = useMarketing();
  const [d, setD] = useState<{ compras: Compra[]; cobros: Cobro[]; comps: Comprobante[]; fin: EnFinanzas[]; contratos: ContratoFila[] | null } | null>(null);
  const [ab, setAb] = useState<{ t: "programa" } | { t: "cobro"; c: Compra; x: Partial<Cobro> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hoy = hoyLocal();
  const leer = useCallback(() => leerCompras(personaId).then(async (x) => ({ ...x, comps: await leerComprobantes({ citas: x.compras.flatMap((c) => c.cita_id ?? []), compras: x.compras.map((c) => c.id) }), fin: x.cobros.some((k) => k.cobrado_el) ? await leerEnFinanzas(eid, personaId) : [],
    contratos: await contratosDeCompras(x.compras.map((c) => c.id)).catch(() => null) /* mientras se publica, la tabla puede no estar */ }))
   
    .then((x) => { setD(x); setError(null); }, (e) => setError((e as Error).message)), [personaId, eid]);
  useEffect(() => { void leer(); window.addEventListener("fmp-compras", leer); return () => window.removeEventListener("fmp-compras", leer); }, [leer]);
  const hacer = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); await leer(); aviso(ok); return true; } catch (e) { aviso("No se pudo guardar: " + (e as Error).message); return false; }
  };
  return (
    <section className="crm-sec">
      <h2>💳 Programas y pagos<span className="sp" /><button type="button" className="btn mini" onClick={() => setAb({ t: "programa" })}>＋ Programa</button></h2>
      <PagosRecibidos eid={eid} personaId={personaId} compras={d?.compras} onPagos={() => void leer()} onCambio={() => void leer()} />
      {error ? <p className="crm-pronto">No se pudieron cargar: {error}</p> : !d ? <p className="crm-pronto">Cargando…</p> : !d.compras.length ? <p className="crm-pronto">Sin programas. Al cerrar una venta aparece aquí solo; las renovaciones se añaden con «＋ Programa».</p> : d.compras.map((c) => {
        const cs = d.cobros.filter((x) => x.compra_id === c.id).sort((a, b) => (a.cobrado_el ?? a.vence).localeCompare(b.cobrado_el ?? b.vence) || Number(b.concepto === "Reserva") - Number(a.concepto === "Reserva") || a.concepto.localeCompare(b.concepto, "es"));
        const k = cuentas(c, cs, hoy);
        const suyos = d.comps.filter((x) => x.compra_id === c.id || (c.cita_id && x.cita_id === c.cita_id)), sueltos = suyos.filter((x) => !cs.some((y) => y.id === x.cobro_id));
        const quitar = (x: Comprobante) => void hacer(() => borrarComprobante(x), "Comprobante borrado");
        const suyosCt = d.contratos?.filter((x) => x.compra_id === c.id) ?? [], ct = suyosCt.find((x) => pendiente(x.estado) || x.estado === "firmado") ?? suyosCt[0];
        return (
          <div key={c.id} className={"pr-compra" + (c.estado === "anulada" ? " apagado" : "")}>
            <header><b>{c.programa}</b>{ESTADOS[c.estado] && <span className="pr-chip">{ESTADOS[c.estado]}</span>}{k.vencido > 0 && <span className="pr-chip rojo">{euros(k.vencido)} vencidos</span>}{c.estado === "activa" && k.falta === 0 && <span className="pr-chip verde">Pagado</span>}</header>
            <p className="pr-nota">{[c.forma, `comprado el ${dia(c.fecha)}`, c.inicio && `empieza el ${dia(c.inicio)}`, c.tiempo_extra, c.coach && `coach ${c.coach}`].filter(Boolean).join(" · ")}</p>
            <div className="pr-cifras"><span>Contratado <b>{euros(c.contratado)}</b></span><span>Cobrado <b>{euros(k.cobrado)}</b></span><span>Falta <b>{euros(k.falta)}</b></span></div>
            <ul className="pr-cobros">{cs.map((x) => (
              <li key={x.id}>
                <b>{euros(x.importe)}</b><span>{x.concepto}</span><small>{x.cobrado_el ? `cobrado el ${dia(x.cobrado_el)}${x.origen === "hotmart" ? " · Hotmart" : x.metodo ? " · " + x.metodo : ""}` : `vence el ${dia(x.vence)}${x.metodo ? " · " + x.metodo : ""}`}{x.nota ? " · " + x.nota : ""}</small><VerComprobantes xs={suyos.filter((y) => y.cobro_id === x.id)} onBorrar={quitar} /><span className="sp" />
                {x.cobrado_el ? <EnSheet x={d.fin.find((y) => y.cobro_id === x.id)} hoy={hoy} /> : <button type="button" className="btn mini" onClick={() => void hacer(() => guardarCobro(c.id, x.id, { cobrado_el: hoy }), `Cobrados ${euros(x.importe)}`)}>Marcar cobrado</button>}
                <button type="button" className="btn mini ghost" onClick={() => setAb({ t: "cobro", c, x })}>Editar</button>
              </li>))}</ul>
            <VerComprobantes xs={sueltos} onBorrar={quitar} />
            <div className="pr-acc">
              <button type="button" className="btn mini" onClick={() => setAb({ t: "cobro", c, x: {} })}>＋ Pago</button>
              {d.contratos && <ContratoDeCompra eid={eid} compraId={c.id} activa={c.estado === "activa"} onCambio={() => void leer()}
                contrato={ct ? { id: ct.id, ...ESTADOS_CONTRATO[ct.estado], vivo: pendiente(ct.estado) || ct.estado === "firmado" } : null} />}
              {d.contratos && <OnboardingDeCompra eid={eid} compraId={c.id} activa={c.estado === "activa"} />}
              {!c.cita_id && c.estado === "activa" && <button type="button" className="btn mini ghost" onClick={() => window.confirm("¿Marcar como devolución? Se quitan los pagos pendientes.") && void hacer(() => estadoCompra(c.id, "devolucion"), "Marcado como devolución")}>Devolución</button>}
              {!c.cita_id && c.estado === "devolucion" && <button type="button" className="btn mini ghost" onClick={() => void hacer(() => estadoCompra(c.id, "activa"), "Programa activo otra vez")}>Volver a activar</button>}
              {!c.cita_id && <button type="button" className="btn mini ghost danger" onClick={() => window.confirm(`¿Borrar «${c.programa}» y todos sus pagos?`) && void hacer(() => estadoCompra(c.id, "borrar"), "Programa borrado")}>Borrar</button>}
            </div>
          </div>
        );
      })}
      {ab?.t === "programa" && <NuevoPrograma eid={eid} personaId={personaId} onCerrar={() => setAb(null)} onHecho={(t) => { setAb(null); void leer(); aviso(t ?? "Programa añadido"); }} />}
      {ab?.t === "cobro" && <EditarCobro eid={eid} compra={ab.c} x={ab.x} comps={d?.comps.filter((y) => ab.x.id && y.cobro_id === ab.x.id) ?? []} hacer={hacer} onCerrar={() => setAb(null)} />}
    </section>
  );
}
