"use client";
// Paso guiado al poner cómo ha ido la llamada (es su estado), con lo mínimo:
// · Cerrada / Reserva: una pregunta por paso (producto, pago y alta). Lo contratado, lo cobrado y la comisión salen solos; lo demás ya va relleno y está en «Más datos».
//   Al guardar una venta empieza su onboarding; en una reserva se pregunta si se crea ya el grupo. Y se ve en directo cómo va (EnMarcha).
// · En follow-up: día y qué queda pendiente. · Pendiente de reagenda: día para volver a escribirle (cuenta como cancelada).
// · No cerrada, no cualifica, devolución: tipo de lead (para saber en qué lanzamiento repescarle) y notas.
// · No cualifica (antes o después de la llamada) y cancelada: el motivo, que queda en las notas.
import { useCallback, useEffect, useRef, useState } from "react";
import { SoltarComprobante } from "@/productos/Comprobantes";
import { leerCatalogo, leerComprobantes, subirComprobantes, type Comprobante, type PagoRecibido } from "@/productos/datos";
import { ElegirOferta, type Eleccion } from "@/productos/ElegirOferta";
import { formaDeCodigo, opcionesCuotas, type Catalogo, type Forma } from "@/productos/logica";
import type { ContratoElegido } from "@/productos/contratos/AlCerrar";
import { AltaAlCerrar, GrupoAlReservar, MandarAlta, type Alta, type GrupoReserva, type OnbElegido } from "@/productos/onboarding/AlCerrar";
import { MasDatos } from "./MasDatos";
import { PagosRecibidos } from "@/productos/PagosRecibidos";
import { useMarketing } from "@/marketing/Contexto";
import "@/productos/productos.css";
import type { LlamadaCloser, RepescaCfg, Resultado } from "./datos";
import { aDia, CON_DIA, CON_MOTIVO, deDia, esCierre, euros, OTROS_FINALES, PASOS_CIERRE, pasoInicial, proximoLunes, type PasoCierre, RESULTADOS, SIN_CIERRE, TIEMPOS_EXTRA } from "./logica";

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
  const [paso, setPaso] = useState<PasoCierre>(() => pasoInicial(l, inicial, exigir));
  /** El pago va en dos pantallas: cómo lo paga y si ya ha pagado. */
  const [parte, setParte] = useState<"forma" | "cobro">("forma");
  const [grupo, setGrupo] = useState<GrupoReserva>({ plantilla: null, falta: null });
  const [resto, setResto] = useState(inicial === "reserva" || l.estado === "reserva" ? aDia(l.fup_at) : "");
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

  // En una venta se va paso a paso; en lo demás, todo está en el primero.
  const enPaso: PasoCierre = cierre ? paso : "resultado", verOpciones = enPaso === "resultado";
  const sinCatalogo = !catalogo?.ofertas.length;
  const producto = catalogo?.ofertas.find((o) => o.id === eleccion?.oferta_id)?.producto_id ?? null;
  /** Lo que impide salir de cada paso. */
  const faltaEn = (p: PasoCierre): string | null => p === "resultado" ? null : !catalogo && !errorCat ? "Espera un momento: se están cargando los productos."
    : p === "producto" ? (!sinCatalogo && !eleccion?.oferta_id ? "Elige el producto." : null)
    // Sin ofertas creadas (o si no cargan) no se bloquea el cierre: se guarda y la oferta se pone después.
    : p === "pago" ? (!sinCatalogo ? eleccion?.falta ?? null : null) : null;
  const irA = (p: PasoCierre) => {
    setError(null);
    for (const x of PASOS_CIERRE) { if (x.k === p) break; const f = faltaEn(x.k); if (f) { if (x.k === "pago") setParte(eleccion?.faltaForma ? "forma" : "cobro"); setPaso(x.k); return setError(f); } }
    setPaso(p);
  };
  const siguiente = PASOS_CIERRE[PASOS_CIERRE.findIndex((x) => x.k === enPaso) + 1]?.k ?? null, anterior = PASOS_CIERRE[PASOS_CIERRE.findIndex((x) => x.k === enPaso) - 1]?.k ?? null;

  // Dentro del pago, con una venta: primero la forma y luego el cobro. A medida ya dice qué está cobrado.
  const dosPartes = enPaso === "pago" && res === "cerrada" && !sinCatalogo && eleccion?.pagado !== "medida", enCobro = dosPartes && parte === "cobro";
  /** Basta con tocar una opción: «Siguiente» sobra hasta que haya algo elegido. */
  const porTocar = !sinCatalogo && ((enPaso === "producto" && !eleccion?.oferta_id) || (dosPartes && (enCobro ? !eleccion?.pagado : !!eleccion?.faltaForma)));
  const avanzar = () => { if (dosPartes && !enCobro) { if (eleccion?.faltaForma) return setError(eleccion.faltaForma); setError(null); return setParte("cobro"); } irA(siguiente!); };
  const volver = () => { setError(null); if (enCobro) return setParte("forma"); setPaso(anterior!); };

  /** Ha pagado algo más que la reserva. */
  const pagaAhora = eleccion?.recolectado == null || eleccion.recolectado > (l.estado === "reserva" ? Number(l.recolectado) || 0 : 0);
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
    if (cierre) for (const p of ["producto", "pago"] as const) { const f = faltaEn(p); if (f) { if (p === "pago") setParte(eleccion?.faltaForma ? "forma" : "cobro"); setPaso(p); return setError(f); } }
    if (cierre && exigir && !inicio) { setMas(true); return setError("Pon el lunes en que empieza."); }
    if (cierre && exigir && !coach.trim()) { if (!pideCoach) setMas(true); return setError("Pon el coach."); }
    const conContrato = res === "cerrada" && contrato && contrato.via !== "no" ? contrato : null;
    if (conContrato?.falta) return setError(conContrato.falta);
    const conOnb = res === "cerrada" ? onb : null;
    if (conOnb && !conOnb.plantilla) return setError("Marca qué onboarding empieza.");
    if (res === "reserva" && grupo.falta) return setError(grupo.falta);
    const conGrupo = res === "reserva" ? grupo.plantilla : null;
    const n = (v: number | null) => (v == null ? "" : String(v));
    const cambios: Record<string, unknown> = { estado: res };
    cambios.fup_at = conDia ? deDia(fup) : res === "reserva" ? deDia(resto) : "";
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
      if (conContrato || conOnb || conGrupo) setMandando({ contrato: conContrato, onb: conOnb, reserva: conGrupo }); else onCerrar();
    } catch (e) { setError((e as Error).message); setGuardando(false); }
  };

  if (mandando) return (
    <div className="cl-modal" role="presentation"><div className="cl-modal-c" role="dialog" aria-label={mandando.contrato && !mandando.onb ? "Contrato" : "En marcha"}>
      <div className="cl-modal-cab"><div><h2>{mandando.contrato && !mandando.onb ? "Contrato" : "En marcha"}</h2><small>{l.nombre || l.email || "Sin nombre"}</small></div></div>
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
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !guardando && enPaso === "resultado") onCerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-label={titulo ?? "Resultado de la llamada"}>
        <div className="cl-modal-cab">
          {cierre && !verOpciones ? <div><h2>{l.nombre || l.email || "Sin nombre"}</h2><small>{(enPaso !== "producto" && catalogo?.ofertas.find((o) => o.id === eleccion?.oferta_id)?.nombre) || (res === "reserva" ? "Reserva" : "Venta cerrada")}</small></div>
            : <div><h2>{titulo ?? (soloUno && inicial ? TITULOS[inicial] : "¿Cómo ha ido la llamada?")}</h2><small>{l.nombre || l.email || "Sin nombre"}</small></div>}
          <button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        {cierre && <ol className="cl-pasos" aria-label="Pasos">{PASOS_CIERRE.map((p, i) => { const va = PASOS_CIERRE.findIndex((x) => x.k === enPaso); return <li key={p.k} className={i < va ? "si" : ""}><button type="button" aria-current={p.k === enPaso ? "step" : undefined} onClick={() => irA(p.k)}><i aria-hidden="true">{i < va ? "✓" : i + 1}</i>{p.t}</button></li>; })}</ol>}
        {!soloUno && verOpciones && <div className="cl-opciones" role="radiogroup">
          {RESULTADOS.map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={res === o.k} className={"cl-opcion r-" + o.k} onClick={() => { setRes(o.k); setError(null); if (o.k === "cerrada" || o.k === "reserva") setPaso(l.estado === "reserva" && o.k === "cerrada" && l.oferta_id ? "pago" : "producto"); }}>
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

        {cierre && <>
          {enPaso === "producto" && <p className="cl-pregunta">{res === "reserva" ? "¿Qué producto ha reservado?" : "¿Qué producto ha comprado?"}</p>}
          {enPaso === "pago" && <p className="cl-pregunta">{res === "reserva" ? "¿Cuánto ha pagado de reserva?" : enCobro ? (eleccion?.pagado === "mano" ? "¿Cuánto ha pagado?" : "¿Ha pagado ya?") : eleccion?.pagado === "medida" ? "Pagos a medida" : "¿Cómo lo paga?"}</p>}
          {/* Todo sigue montado aunque no toque: al volver atrás no se pierde nada de lo elegido. */}
          <div className="cl-campos" hidden={enPaso !== "producto" && enPaso !== "pago"}>
            {!catalogo ? <p className="cl-ancho cl-auto">{errorCat ? "No se pudieron cargar los productos: " + errorCat : "Cargando productos…"}</p>
              : sinCatalogo ? <p className="cl-ancho cl-aviso">Aún no hay productos: se crean en el apartado Productos. Puedes guardar el cierre y poner el producto después.</p>
              : <ElegirOferta key={res + (sugerida?.id ?? "")} catalogo={catalogo} modo={res === "reserva" ? "reserva" : "cierre"} primero="nueva" ver={enPaso === "producto" ? "producto" : enPaso !== "pago" ? "nada" : enCobro ? "cobro" : "forma"}
                onProducto={() => { setError(null); setParte("forma"); setPaso("pago"); }} onForma={() => { setError(null); setParte("cobro"); }} onCambio={(e) => { if (e.oferta_id) elegido.current = true; setEleccion(e); setError(null); }} inicial={sugerida ? {
                oferta_id: sugerida.oferta_id, forma_id: sugerida.id, cuotas: opcionesCuotas(sugerida).length === 1 ? opcionesCuotas(sugerida)[0] : null, reservado: sugerida.reserva, pagado: true } : {
                oferta_id: l.oferta_id, forma_id: l.forma_id, cuotas: l.cuotas, forma: l.pago_metodo, pagos_medida: l.pagos_medida,
                // Lo guardado manda si la venta ya estaba cerrada; al pasar de reserva a cierre se calcula y se descuenta la reserva.
                contratado: l.estado === "cerrada" ? l.contratado : null, recolectado: l.estado === res ? l.recolectado : null,
                reservado: l.estado === "reserva" ? Number(l.recolectado) || 0 : l.pagos_medida?.length ? Math.max(0, Math.round(((Number(l.contratado) || 0) - l.pagos_medida.reduce((t, x) => t + Number(x.importe), 0)) * 100) / 100) : catalogo.formas.find((f) => f.id === l.forma_id)?.reserva ?? 0 }} />}
          </div>
          <div className="cl-campos" hidden={enPaso !== "pago" || (dosPartes && (!enCobro || !eleccion?.pagado || eleccion.pagado === "no"))}>
            {l.persona_id && <PagosRecibidos eid={l.empresa_id} personaId={l.persona_id} alCerrar onPagos={(ps) => { pagos.current = ps; sugerir(catalogo); }} />}
            {res === "reserva" && <label className="cl-ancho">¿Qué día paga el resto? (opcional)<input type="date" value={resto} onChange={(e) => setResto(e.target.value)} /><small>Ese día te sale en Follow-ups.</small></label>}
            <SoltarComprobante archivos={archivos} onCambio={setArchivos} guardados={comps} />
          </div>
          <div className="cl-campos" hidden={enPaso !== "alta"}>
            {pideCoach && campoCoach}
            {res === "reserva" && <GrupoAlReservar eid={l.empresa_id} producto={producto} telefono={l.telefono} yaTiene={!!l.grupo_wa} onCambio={(g) => { setGrupo(g); setError(null); }} />}
            {res === "cerrada" && catalogo && <AltaAlCerrar eid={l.empresa_id} producto={producto} email={l.email} cita={l.id} yaCerrada={l.estado === "cerrada"} pagado={pagaAhora} onCambio={setContrato} onOnb={setOnb} />}
            {comision != null && <p className="cl-comision">Comisión estimada: <b>{euros(comision)}</b> ({eleccion?.pct} % de lo contratado)</p>}
            <MasDatos abierto={mas} onAbrir={setMas} resumen={[inicio ? `Empieza el ${new Date(inicio + "T12:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}` : "Sin fecha de inicio", !pideCoach && coach.trim() && `Coach: ${coach.trim()}`, verExtra && extra.trim() ? `Extra: ${extra.trim()}` : "Tiempo extra y notas"]}>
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
          </div>
        </>}
        {res && !cierre && campoNota}

        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie">
          {cierre && anterior ? <button type="button" className="btn ghost pr-izq" onClick={volver} disabled={guardando}>← Atrás</button> : <button type="button" className="btn ghost" onClick={onCerrar} disabled={guardando}>Cancelar</button>}
          {cierre && siguiente ? !porTocar && <button type="button" className="btn primary" onClick={avanzar}>Siguiente</button>
            : <button type="button" className="btn primary" onClick={guardar} disabled={guardando || !res}>{guardando ? "Guardando…" : !cierre || l.estado === res ? "Guardar" : res === "reserva" ? "Guardar reserva" : onb ? "Guardar y empezar onboarding" : "Guardar venta"}</button>}
        </div>
        <datalist id="cl-coaches">{coaches.map((f) => <option key={f} value={f} />)}</datalist>
      </div>
    </div>
  );
}
