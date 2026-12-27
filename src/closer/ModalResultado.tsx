"use client";
// Paso guiado al poner cómo ha ido la llamada (es su estado), con lo mínimo:
// · Cerrada / Reserva: producto y forma de pago (lo contratado, lo cobrado y la comisión salen solos) y el coach, si no se sabe. Lo demás ya va relleno y está en «Más datos».
// · En follow-up: día y qué queda pendiente. · Pendiente de reagenda: día para volver a escribirle (cuenta como cancelada).
// · No cerrada, no cualifica, devolución: tipo de lead (para saber en qué lanzamiento repescarle) y notas.
// · No cualifica (antes o después de la llamada) y cancelada: el motivo, que queda en las notas.
import { useCallback, useEffect, useRef, useState } from "react";
import { SoltarComprobante } from "@/productos/Comprobantes";
import { leerCatalogo, leerComprobantes, subirComprobantes, type Comprobante, type PagoRecibido } from "@/productos/datos";
import { ElegirOferta, type Eleccion } from "@/productos/ElegirOferta";
import { formaDeCodigo, opcionesCuotas, type Catalogo, type Forma } from "@/productos/logica";
import type { ContratoElegido } from "@/productos/contratos/AlCerrar";
import { AltaAlCerrar, MandarAlta, type Alta, type OnbElegido } from "@/productos/onboarding/AlCerrar";
import { MasDatos } from "./MasDatos";
import { PagosRecibidos } from "@/productos/PagosRecibidos";
import { useMarketing } from "@/marketing/Contexto";
import "@/productos/productos.css";
import type { LlamadaCloser, RepescaCfg, Resultado } from "./datos";
import { aDia, CON_DIA, CON_MOTIVO, deDia, esCierre, euros, OTROS_FINALES, proximoLunes, RESULTADOS, SIN_CIERRE, TIEMPOS_EXTRA } from "./logica";

const TITULOS: Partial<Record<Resultado, string>> = {
  pendiente_reagenda: "Pendiente de reagenda", no_cualifica_pre: "No cualifica (prellamada)", cancelada: "Cancelada",
};

export function ModalResultado({ llamada: l, coaches, inicial, titulo, otros, cfg, fupInicial, exigir, onCerrar, onGuardar }: {
  llamada: LlamadaCloser; coaches: string[]; inicial?: Resultado | null; titulo?: string; otros?: boolean;
  /** Tipos de lead configurados (repesca). */ cfg?: RepescaCfg;
  /** Día de follow-up ya elegido (al ponerlo desde la tabla). */ fupInicial?: string;
  /** Completar lo que falta (aviso del día siguiente): en un cierre pide también inicio y coach. */ exigir?: boolean;
  /** Al terminar y al cancelar. */ onCerrar: () => void; onGuardar: (cambios: Record<string, unknown>) => Promise<void>;
}) {
  const [res, setRes] = useState<Resultado | null>(inicial ?? null);
  const [fup, setFup] = useState(fupInicial || aDia(l.fup_at));
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [errorCat, setErrorCat] = useState<string | null>(null);
  const [eleccion, setEleccion] = useState<Eleccion | null>(null);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [comps, setComps] = useState<Comprobante[]>([]);
  useEffect(() => { void leerComprobantes({ citas: [l.id] }).then(setComps); }, [l.id]);
  // Si ya ha llegado su pago de Hotmart, se elige solo el producto y la forma de pago de ese enlace (si el closer no ha elegido nada).
  const pagos = useRef<PagoRecibido[]>([]);
  const [sugerida, setSugerida] = useState<Forma | null>(null);
  const elegido = useRef(!!l.oferta_id);
  const sugerir = useCallback((c: Catalogo | null) => {
    if (!c || elegido.current) return;
    const reservas = new Set(c.ofertas.filter((o) => c.productos.find((p) => p.id === o.producto_id)?.tipo === "reserva").map((o) => o.id));
    const f = pagos.current.filter((p) => p.estado === "pagado" && !p.cobro_id).map((p) => formaDeCodigo(c.formas, p.codigo)).find((x) => x && !reservas.has(x.oferta_id));
    if (f) { elegido.current = true; setSugerida(f); }
  }, []);
  useEffect(() => { leerCatalogo(l.empresa_id).then((c) => { setCatalogo(c); sugerir(c); }, (e) => setErrorCat((e as Error).message)); }, [l.empresa_id, sugerir]);
  const [extra, setExtra] = useState(l.tiempo_extra ?? "");
  const [verExtra, setVerExtra] = useState(!!l.tiempo_extra);
  const [inicio, setInicio] = useState(l.inicio_programa ?? proximoLunes());
  const [coach, setCoach] = useState(l.coach || (coaches.length === 1 ? coaches[0] : ""));
  // El coach solo se pregunta si no se sabe ya.
  const [pideCoach] = useState(!coach);
  const [mas, setMas] = useState(false);
  const [cambiaRes, setCambiaRes] = useState(false);
  const [notasCoach, setNotasCoach] = useState(l.notas_coach ?? "");
  const [nota, setNota] = useState("");
  const [tipo, setTipo] = useState(l.tipo_lead ?? "");
  const tipos = cfg?.tipos.length ? [...cfg.tipos, ...(l.tipo_lead && !cfg.tipos.includes(l.tipo_lead) ? [l.tipo_lead] : [])] : null;
  const { aviso } = useMarketing();
  const [contrato, setContrato] = useState<ContratoElegido | null>(null);
  // Venta guardada: ahora se manda su contrato, sin cerrar esta ventana hasta saber cómo ha ido.
  const [mandando, setMandando] = useState<Alta | null>(null);
  const [onb, setOnb] = useState<OnbElegido | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cierre = res === "cerrada" || res === "reserva";
  const sinCierre = !!res && SIN_CIERRE.includes(res);
  const conMotivo = !!res && CON_MOTIVO.includes(res);
  const conDia = !!res && CON_DIA.includes(res);
  // Los finales de «O bien» salen en el aviso de sin resultado o si se eligió uno de ellos; la devolución, solo si ya fue venta.
  const verOtros = otros || OTROS_FINALES.some((o) => o.k === inicial);
  const otrosVisibles = OTROS_FINALES.filter((o) => o.k !== "devolucion" || esCierre(l) || l.estado === "devolucion" || inicial === "devolucion");
  const soloUno = !!inicial && !RESULTADOS.some((r) => r.k === inicial) && !OTROS_FINALES.some((o) => o.k === inicial);

  // Si ya se ha marcado como venta en la tabla, no se vuelve a preguntar cómo ha ido.
  const verOpciones = cambiaRes || !(inicial === "cerrada" || inicial === "reserva");

  const comision = eleccion?.contratado != null && eleccion.pct != null ? Math.round(eleccion.contratado * eleccion.pct) / 100 : null;

  const guardar = async () => {
    setError(null);
    if (!res) return setError("Elige qué ha pasado en la llamada.");
    if (conDia && !fup) return setError(res === "pendiente_reagenda" ? "Pon el día para volver a escribirle y reagendar." : "Pon el día del follow-up.");
    // Si solo se completa lo que faltaba (mismo estado), no se vuelve a pedir la nota.
    const nuevo = res !== l.estado;
    if (nuevo && res === "en_fup" && !nota.trim()) return setError("Escribe qué queda pendiente para el follow-up.");
    if (nuevo && conMotivo && !nota.trim()) return setError("Escribe el motivo: queda en las notas.");
    if (sinCierre && tipos && !tipo) return setError("Elige el tipo de lead: dice en qué lanzamiento repescarle.");
    // Sin ofertas creadas (o si no cargan) no se bloquea el cierre: se guarda y la oferta se pone después.
    if (cierre && catalogo?.ofertas.length && eleccion?.falta) return setError(eleccion.falta);
    if (cierre && !catalogo && !errorCat) return setError("Espera un momento: se están cargando los productos.");
    if (cierre && exigir && !inicio) { setMas(true); return setError("Pon el lunes en que empieza."); }
    if (cierre && exigir && !coach.trim()) { if (!pideCoach) setMas(true); return setError("Pon el coach."); }
    const conContrato = res === "cerrada" && contrato && contrato.via !== "no" ? contrato : null;
    if (conContrato?.falta) return setError(conContrato.falta);
    const conOnb = res === "cerrada" ? onb : null;
    if (conOnb && !conOnb.plantilla) return setError("Marca qué onboarding empieza.");
    const n = (v: number | null) => (v == null ? "" : String(v));
    const cambios: Record<string, unknown> = { estado: res };
    cambios.fup_at = conDia ? deDia(fup) : "";
    if (cierre && eleccion && catalogo?.ofertas.length) Object.assign(cambios, {
      oferta_id: eleccion.oferta_id, forma_id: eleccion.forma_id, cuotas: n(eleccion.cuotas), pago_metodo: eleccion.forma, pagos_medida: eleccion.pagos_medida,
      contratado: n(eleccion.contratado), recolectado: n(eleccion.recolectado), comision: n(comision),
    });
    if (cierre) Object.assign(cambios, { tiempo_extra: verExtra ? extra.trim() : "", inicio_programa: inicio, coach: coach.trim(), notas_coach: notasCoach.trim() });
    const pre = conMotivo ? `${TITULOS[res] ?? (res === "realizada_no_cualifica" ? "No cualifica (tras la llamada)" : "")}: ` : res === "en_fup" ? "Follow-up: " : "";
    if (nota.trim()) cambios.nota_nueva = pre + nota.trim();
    if (conMotivo) cambios.resultado_motivo = nota.trim().slice(0, 200);
    if (tipos && tipo !== (l.tipo_lead ?? "")) cambios.tipo_lead = tipo;
    setGuardando(true);
    try {
      // Primero los comprobantes: así se unen al pago que se apunta al guardar. Si algo falla después, no se suben dos veces.
      if (cierre && archivos.length) { await subirComprobantes(l.empresa_id, archivos, { cita_id: l.id }); setArchivos([]); setComps(await leerComprobantes({ citas: [l.id] })); }
      await onGuardar(cambios);
      if (conContrato || conOnb) setMandando({ contrato: conContrato, onb: conOnb }); else onCerrar();
    } catch (e) { setError((e as Error).message); setGuardando(false); }
  };

  if (mandando) return (
    <div className="cl-modal" role="presentation"><div className="cl-modal-c" role="dialog" aria-label={mandando.onb ? "Onboarding" : "Contrato"}>
      <div className="cl-modal-cab"><div><h2>{mandando.onb ? "Onboarding" : "Contrato"}</h2><small>{l.nombre || l.email || "Sin nombre"}</small></div></div>
      <MandarAlta eid={l.empresa_id} cita={l.id} alta={mandando} onListo={(t) => { if (t) aviso(t); onCerrar(); }} />
    </div></div>
  );

  const pideNota = res !== l.estado && (res === "en_fup" || conMotivo);
  const etNota = res === "en_fup" ? "¿Qué queda pendiente?" + (pideNota ? " *" : "") : conMotivo ? "Motivo" + (pideNota ? " *" : "") : "Notas de la llamada";
  const phNota = res === "en_fup" ? "Lo que tiene que decidir o consultar, y qué le vas a contar" : conMotivo ? (res === "cancelada" ? "Por qué la cancela" : "Por qué no cualifica")
    : "Lo importante de la llamada";
  const campoNota = <label className="cl-ancho cl-nota">{etNota}<textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} placeholder={phNota} autoFocus={conMotivo} /></label>;
  const campoCoach = <label className={pideCoach ? "cl-ancho" : undefined}>Coach{exigir ? " *" : ""}<input list="cl-coaches" value={coach} onChange={(e) => setCoach(e.target.value)} /></label>;

  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-label={titulo ?? "Resultado de la llamada"}>
        <div className="cl-modal-cab">
          <div><h2>{titulo ?? (soloUno && inicial ? TITULOS[inicial] : "¿Cómo ha ido la llamada?")}</h2><small>{l.nombre || l.email || "Sin nombre"}</small></div>
          <button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        {!soloUno && !verOpciones && <p className="cl-elegido"><b>{res === "reserva" ? "💰 Reserva" : "✅ Venta cerrada"}</b><button type="button" className="fc-link" onClick={() => setCambiaRes(true)}>Cambiar resultado</button></p>}
        {!soloUno && verOpciones && <div className="cl-opciones" role="radiogroup">
          {RESULTADOS.map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={res === o.k} className={"cl-opcion r-" + o.k} onClick={() => setRes(o.k)}>
              <b>{o.t}</b><small>{o.d}</small>
            </button>
          ))}
        </div>}
        {!soloUno && verOpciones && verOtros && <div className="cl-otros" role="radiogroup" aria-label="Otros">
          <span>O bien:</span>
          {otrosVisibles.map((o) => <button key={o.k} type="button" role="radio" aria-checked={res === o.k} onClick={() => setRes(o.k)}>{o.t}</button>)}
        </div>}

        {(conDia || (sinCierre && tipos)) && <div className="cl-campos">
          {conDia && <label>{res === "pendiente_reagenda" ? "Día para volver a escribirle *" : "Día del follow-up *"}<input type="date" value={fup} onChange={(e) => setFup(e.target.value)} autoFocus={!fup} /></label>}
          {sinCierre && tipos && <label>Tipo de lead *
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">— Elige —</option>{tipos.map((t) => <option key={t}>{t}</option>)}</select></label>}
          {sinCierre && tipos && tipo && cfg?.lanzamientos[tipo] && <p className="cl-ancho cl-lanz">Se le repescará en: <b>{cfg.lanzamientos[tipo]}</b></p>}
          {res === "pendiente_reagenda" && <p className="cl-ancho cl-auto">Ese día te sale en Follow-ups para escribirle. En las métricas cuenta como cancelada hasta que se reagende, aunque le hagas recordatorios.</p>}
        </div>}

        {cierre && <div className="cl-campos">
          {!catalogo ? <p className="cl-ancho cl-auto">{errorCat ? "No se pudieron cargar los productos: " + errorCat : "Cargando productos…"}</p>
            : !catalogo.ofertas.length ? <p className="cl-ancho cl-aviso">Aún no hay productos: se crean en el apartado Productos. Puedes guardar el cierre y poner el producto después.</p>
            : <ElegirOferta key={res + (sugerida?.id ?? "")} catalogo={catalogo} modo={res === "reserva" ? "reserva" : "cierre"} primero="nueva" onCambio={(e) => { if (e.oferta_id) elegido.current = true; setEleccion(e); }} inicial={sugerida ? {
              oferta_id: sugerida.oferta_id, forma_id: sugerida.id, cuotas: opcionesCuotas(sugerida).length === 1 ? opcionesCuotas(sugerida)[0] : null, reservado: sugerida.reserva } : {
              oferta_id: l.oferta_id, forma_id: l.forma_id, cuotas: l.cuotas, forma: l.pago_metodo, pagos_medida: l.pagos_medida,
              // Lo guardado manda si la venta ya estaba cerrada; al pasar de reserva a cierre se calcula y se descuenta la reserva.
              contratado: l.estado === "cerrada" ? l.contratado : null, recolectado: l.estado === res ? l.recolectado : null,
              reservado: l.estado === "reserva" ? Number(l.recolectado) || 0 : l.pagos_medida?.length ? Math.max(0, Math.round(((Number(l.contratado) || 0) - l.pagos_medida.reduce((t, x) => t + Number(x.importe), 0)) * 100) / 100) : catalogo.formas.find((f) => f.id === l.forma_id)?.reserva ?? 0 }} />}
          {l.persona_id && <PagosRecibidos eid={l.empresa_id} personaId={l.persona_id} alCerrar onPagos={(ps) => { pagos.current = ps; sugerir(catalogo); }} />}
          {pideCoach && campoCoach}
          {res === "cerrada" && catalogo && <AltaAlCerrar eid={l.empresa_id} producto={catalogo.ofertas.find((o) => o.id === eleccion?.oferta_id)?.producto_id ?? null} email={l.email} cita={l.id} yaCerrada={l.estado === "cerrada"} onCambio={setContrato} onOnb={setOnb} />}
          {comision != null && <p className="cl-comision">Comisión estimada: <b>{euros(comision)}</b> ({eleccion?.pct} % de lo contratado)</p>}
          <MasDatos abierto={mas} onAbrir={setMas} resumen={[inicio ? `Empieza el ${new Date(inicio + "T12:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}` : "Sin fecha de inicio", !pideCoach && coach.trim() && `Coach: ${coach.trim()}`, verExtra && extra.trim() && `Extra: ${extra.trim()}`, archivos.length + comps.length ? "Con comprobante" : "Comprobante, tiempo extra y notas"]}>
            <SoltarComprobante archivos={archivos} onCambio={setArchivos} guardados={comps} />
            <div className="cl-ancho">
              {!verExtra ? <button type="button" className="fc-link" onClick={() => setVerExtra(true)}>＋ Tiempo extra de programa</button> : <>
                <span className="cl-lbl">Tiempo extra de programa</span>
                <div className="cl-pagos">
                  {TIEMPOS_EXTRA.map((t) => <button key={t} type="button" aria-pressed={extra === t} onClick={() => setExtra(t)}>{t}</button>)}
                  <input value={TIEMPOS_EXTRA.includes(extra) ? "" : extra} onChange={(e) => setExtra(e.target.value)} placeholder="Otro" className="cl-pagos-otra" />
                  <button type="button" className="fc-link" onClick={() => { setVerExtra(false); setExtra(""); }}>Quitar</button>
                </div></>}
            </div>
            <label>Empieza el lunes<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
            {!pideCoach && campoCoach}
            <label className="cl-ancho">Notas para el coach<textarea rows={2} value={notasCoach} onChange={(e) => setNotasCoach(e.target.value)} placeholder="Qué le preocupa, objetivos, horarios…" /></label>
            {campoNota}
          </MasDatos>
        </div>}
        {res && !cierre && campoNota}

        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie">
          <button type="button" className="btn ghost" onClick={onCerrar} disabled={guardando}>Cancelar</button>
          <button type="button" className="btn primary" onClick={guardar} disabled={guardando || !res}>{guardando ? "Guardando…" : "Guardar"}</button>
        </div>
        <datalist id="cl-coaches">{coaches.map((f) => <option key={f} value={f} />)}</datalist>
      </div>
    </div>
  );
}
