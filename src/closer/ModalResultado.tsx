"use client";
// Paso guiado al poner cómo ha ido la llamada (es su estado), con lo mínimo:
// · Cerrada / Reserva: programa, forma de pago (lo que se cobra hoy sale solo) y, si hace falta, tiempo extra de programa; inicio y coach.
// · En follow-up: día y qué queda pendiente. · Pendiente de reagenda: día para volver a escribirle (cuenta como cancelada).
// · No cerrada, no cualifica, devolución: tipo de lead (para saber en qué lanzamiento repescarle) y notas.
// · No cualifica (antes o después de la llamada) y cancelada: el motivo, que queda en las notas.
import { useMemo, useState } from "react";
import type { LlamadaCloser, Oferta, RepescaCfg, Resultado } from "./datos";
import { aDia, CON_DIA, CON_MOTIVO, deDia, esCierre, euros, FORMAS_PAGO, OTROS_FINALES, proximoLunes, RESULTADOS, SIN_CIERRE, TIEMPOS_EXTRA } from "./logica";

const TITULOS: Partial<Record<Resultado, string>> = {
  pendiente_reagenda: "Pendiente de reagenda", no_cualifica_pre: "No cualifica (prellamada)", cancelada: "Cancelada",
};

export function ModalResultado({ llamada: l, ofertas, coaches, inicial, titulo, otros, cfg, fupInicial, exigir, onCrearOferta, onCerrar, onGuardar }: {
  llamada: LlamadaCloser; ofertas: Oferta[]; coaches: string[]; inicial?: Resultado | null; titulo?: string; otros?: boolean;
  /** Tipos de lead configurados (repesca). */ cfg?: RepescaCfg;
  /** Día de follow-up ya elegido (al ponerlo desde la tabla). */ fupInicial?: string;
  /** Completar lo que falta (aviso del día siguiente): en un cierre pide también inicio y coach. */ exigir?: boolean;
  /** Solo para quien puede crear programas: lo crea aquí mismo y lo deja elegido. */ onCrearOferta?: (o: { nombre: string; precio: number | null; comision_pct: number }) => Promise<Oferta>;
  onCerrar: () => void; onGuardar: (cambios: Record<string, unknown>) => Promise<void>;
}) {
  const [res, setRes] = useState<Resultado | null>(inicial ?? null);
  const [fup, setFup] = useState(fupInicial || aDia(l.fup_at));
  const [oferta, setOferta] = useState(l.oferta_id ?? "");
  const [forma, setForma] = useState(FORMAS_PAGO.some((f) => f.k === l.pago_metodo) ? l.pago_metodo! : l.pago_metodo ? "otra" : "");
  const [formaOtra, setFormaOtra] = useState(FORMAS_PAGO.some((f) => f.k === l.pago_metodo) ? "" : l.pago_metodo ?? "");
  const [importes, setImportes] = useState(false);
  const [contratado, setContratado] = useState(l.contratado != null ? String(l.contratado) : "");
  const [recolectado, setRecolectado] = useState(l.recolectado != null ? String(l.recolectado) : "");
  const [extra, setExtra] = useState(l.tiempo_extra ?? "");
  const [verExtra, setVerExtra] = useState(!!l.tiempo_extra);
  const [inicio, setInicio] = useState(l.inicio_programa ?? proximoLunes());
  const [coach, setCoach] = useState(l.coach ?? "");
  const [notasCoach, setNotasCoach] = useState(l.notas_coach ?? "");
  const [nota, setNota] = useState("");
  const [tipo, setTipo] = useState(l.tipo_lead ?? "");
  const tipos = cfg?.tipos.length ? [...cfg.tipos, ...(l.tipo_lead && !cfg.tipos.includes(l.tipo_lead) ? [l.tipo_lead] : [])] : null;
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nueva, setNueva] = useState<{ nombre: string; precio: string; pct: string } | null>(null);
  const [creando, setCreando] = useState(false);

  const activas = ofertas.filter((o) => o.activa || o.id === l.oferta_id);
  const of = ofertas.find((o) => o.id === oferta) ?? null;
  const cierre = res === "cerrada" || res === "reserva";
  const sinCierre = !!res && SIN_CIERRE.includes(res);
  const conMotivo = !!res && CON_MOTIVO.includes(res);
  const conDia = !!res && CON_DIA.includes(res);
  // Los finales de «O bien» salen en el aviso de sin resultado o si se eligió uno de ellos; la devolución, solo si ya fue venta.
  const verOtros = otros || OTROS_FINALES.some((o) => o.k === inicial);
  const otrosVisibles = OTROS_FINALES.filter((o) => o.k !== "devolucion" || esCierre(l) || l.estado === "devolucion" || inicial === "devolucion");
  const soloUno = !!inicial && !RESULTADOS.some((r) => r.k === inicial) && !OTROS_FINALES.some((o) => o.k === inicial);

  const num = (s: string) => Number(s.trim().replace(",", "."));
  const plazos = FORMAS_PAGO.find((f) => f.k === forma)?.plazos ?? 1;
  // Lo que se cobra hoy sale del precio del programa y la forma de pago (se puede cambiar a mano).
  const precio = of?.precio ?? null;
  const contratadoAuto = precio;
  const recolectadoAuto = res === "reserva" ? null : precio != null ? Math.round((precio / plazos) * 100) / 100 : null;
  const contratadoFinal = importes || contratadoAuto == null ? contratado : String(contratadoAuto);
  const recolectadoFinal = importes || recolectadoAuto == null || res === "reserva" ? recolectado : String(recolectadoAuto);
  const comision = useMemo(() => {
    const c = num(contratadoFinal);
    return of && !isNaN(c) && contratadoFinal ? Math.round(c * of.comision_pct) / 100 : null;
  }, [contratadoFinal, of]);

  const crear = async () => {
    if (!nueva || !onCrearOferta) return;
    if (!nueva.nombre.trim()) return setError("Pon el nombre del programa.");
    if (isNaN(num(nueva.precio)) || isNaN(num(nueva.pct))) return setError("El precio y la comisión tienen que ser números.");
    setError(null); setCreando(true);
    try {
      const o = await onCrearOferta({ nombre: nueva.nombre.trim(), precio: nueva.precio.trim() ? num(nueva.precio) : null, comision_pct: num(nueva.pct) });
      setOferta(o.id); setNueva(null);
    } catch (e) { setError("No se pudo crear el programa: " + (e as Error).message); }
    setCreando(false);
  };

  const guardar = async () => {
    setError(null);
    if (!res) return setError("Elige qué ha pasado en la llamada.");
    if (conDia && !fup) return setError(res === "pendiente_reagenda" ? "Pon el día para volver a escribirle y reagendar." : "Pon el día del follow-up.");
    // Si solo se completa lo que faltaba (mismo estado), no se vuelve a pedir la nota.
    const nuevo = res !== l.estado;
    if (nuevo && res === "en_fup" && !nota.trim()) return setError("Escribe qué queda pendiente para el follow-up.");
    if (nuevo && conMotivo && !nota.trim()) return setError("Escribe el motivo: queda en las notas.");
    if (sinCierre && tipos && !tipo) return setError("Elige el tipo de lead: dice en qué lanzamiento repescarle.");
    // Sin programas creados no se bloquea el cierre: se guarda y el programa se pone después.
    if (cierre && !oferta && activas.length) return setError("Elige el programa.");
    if (res === "cerrada" && !forma) return setError("Elige la forma de pago.");
    if (res === "cerrada" && forma === "otra" && !formaOtra.trim()) return setError("Escribe la forma de pago.");
    if (res === "reserva" && !recolectado.trim()) return setError("Pon el importe de la reserva.");
    if (cierre && exigir && !inicio) return setError("Pon el lunes en que empieza.");
    if (cierre && exigir && !coach.trim()) return setError("Pon el coach.");
    const n = (s: string) => (s.trim() === "" ? "" : String(num(s)));
    const cambios: Record<string, unknown> = { estado: res };
    cambios.fup_at = conDia ? deDia(fup) : "";
    if (cierre) Object.assign(cambios, {
      oferta_id: oferta, pago_metodo: forma === "otra" ? formaOtra.trim() : forma, contratado: n(contratadoFinal), recolectado: n(recolectadoFinal),
      comision: comision == null ? "" : String(comision), tiempo_extra: verExtra ? extra.trim() : "",
      inicio_programa: inicio, coach: coach.trim(), notas_coach: notasCoach.trim(),
    });
    const pre = conMotivo ? `${TITULOS[res] ?? (res === "realizada_no_cualifica" ? "No cualifica (tras la llamada)" : "")}: ` : res === "en_fup" ? "Follow-up: " : "";
    if (nota.trim()) cambios.nota_nueva = pre + nota.trim();
    if (conMotivo) cambios.resultado_motivo = nota.trim().slice(0, 200);
    if (tipos && tipo !== (l.tipo_lead ?? "")) cambios.tipo_lead = tipo;
    setGuardando(true);
    try { await onGuardar(cambios); } catch (e) { setError((e as Error).message); setGuardando(false); }
  };

  const pideNota = res !== l.estado && (res === "en_fup" || conMotivo);
  const etNota = res === "en_fup" ? "¿Qué queda pendiente?" + (pideNota ? " *" : "") : conMotivo ? "Motivo" + (pideNota ? " *" : "") : "Notas de la llamada";
  const phNota = res === "en_fup" ? "Lo que tiene que decidir o consultar, y qué le vas a contar" : conMotivo ? (res === "cancelada" ? "Por qué la cancela" : "Por qué no cualifica")
    : "Lo importante de la llamada";

  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-label={titulo ?? "Resultado de la llamada"}>
        <div className="cl-modal-cab">
          <div><h2>{titulo ?? (soloUno && inicial ? TITULOS[inicial] : "¿Cómo ha ido la llamada?")}</h2><small>{l.nombre || l.email || "Sin nombre"}</small></div>
          <button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        {!soloUno && <div className="cl-opciones" role="radiogroup">
          {RESULTADOS.map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={res === o.k} className={"cl-opcion r-" + o.k} onClick={() => setRes(o.k)}>
              <b>{o.t}</b><small>{o.d}</small>
            </button>
          ))}
        </div>}
        {!soloUno && verOtros && <div className="cl-otros" role="radiogroup" aria-label="Otros">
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
          <label className="cl-ancho">Programa{activas.length ? " *" : ""}<select value={oferta} onChange={(e) => setOferta(e.target.value)} autoFocus>
            <option value="">— Elige —</option>{activas.map((o) => <option key={o.id} value={o.id}>{o.nombre}{o.precio != null ? ` · ${euros(o.precio)}` : ""}</option>)}
          </select>{!activas.length && !onCrearOferta && <small className="cl-aviso">Aún no hay programas: puedes guardar el cierre y un admin lo crea después.</small>}
            {onCrearOferta && !nueva && <button type="button" className="fc-link" onClick={() => setNueva({ nombre: "", precio: "", pct: "10" })}>＋ Crear programa</button>}</label>
          {nueva && <div className="cl-ancho cl-oferta-nueva">
            <label>Nombre del programa<input value={nueva.nombre} autoFocus onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></label>
            <label>Precio<input inputMode="decimal" value={nueva.precio} placeholder="€" onChange={(e) => setNueva({ ...nueva, precio: e.target.value })} /></label>
            <label>% comisión<input inputMode="decimal" value={nueva.pct} onChange={(e) => setNueva({ ...nueva, pct: e.target.value })} /></label>
            <button type="button" className="btn mini primary" disabled={creando} onClick={crear}>{creando ? "Creando…" : "Crear"}</button>
            <button type="button" className="btn mini ghost" disabled={creando} onClick={() => setNueva(null)}>Cancelar</button>
          </div>}
          {res === "reserva" && <label>Importe de la reserva *<input inputMode="decimal" value={recolectado} onChange={(e) => setRecolectado(e.target.value)} placeholder="€" /></label>}
          <div className="cl-ancho">
            <span className="cl-lbl">{res === "reserva" ? "Forma de pago del resto" : "Forma de pago *"}</span>
            <div className="cl-pagos" role="radiogroup">
              {FORMAS_PAGO.map((f) => <button key={f.k} type="button" role="radio" aria-checked={forma === f.k} onClick={() => setForma(f.k)}>{f.t}</button>)}
              <button type="button" role="radio" aria-checked={forma === "otra"} onClick={() => setForma("otra")}>Otra</button>
            </div>
            {forma === "otra" && <input className="cl-pagos-otra" value={formaOtra} onChange={(e) => setFormaOtra(e.target.value)} placeholder="P. ej. 4 plazos de 400 €" autoFocus />}
          </div>
          {res === "cerrada" && precio != null && !importes && <p className="cl-ancho cl-cobro">
            Contratado <b>{euros(contratadoAuto)}</b> · hoy se cobra <b>{euros(recolectadoAuto)}</b>{plazos > 1 ? ` (1 de ${plazos} plazos)` : ""}
            <button type="button" className="fc-link" onClick={() => { setImportes(true); setContratado(String(contratadoAuto ?? "")); setRecolectado(String(recolectadoAuto ?? "")); }}>Cambiar importes</button></p>}
          {(importes || precio == null) && res === "cerrada" && <>
            <label>Contratado<input inputMode="decimal" value={contratado} onChange={(e) => setContratado(e.target.value)} placeholder="€" /></label>
            <label>Cobrado hoy<input inputMode="decimal" value={recolectado} onChange={(e) => setRecolectado(e.target.value)} placeholder="€" /></label>
          </>}
          {res === "reserva" && precio != null && <p className="cl-ancho cl-cobro">Contratado <b>{euros(contratadoAuto)}</b>
            {!importes && <button type="button" className="fc-link" onClick={() => { setImportes(true); setContratado(String(contratadoAuto ?? "")); }}>Cambiar</button>}</p>}
          {res === "reserva" && (importes || precio == null) && <label>Contratado<input inputMode="decimal" value={contratado} onChange={(e) => setContratado(e.target.value)} placeholder="€" /></label>}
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
          <label>Coach{exigir ? " *" : ""}<input list="cl-coaches" value={coach} onChange={(e) => setCoach(e.target.value)} /></label>
          <label className="cl-ancho">Notas para el coach<textarea rows={2} value={notasCoach} onChange={(e) => setNotasCoach(e.target.value)} placeholder="Qué le preocupa, objetivos, horarios…" /></label>
          {comision != null && <p className="cl-comision">Comisión estimada: <b>{euros(comision)}</b> ({of?.comision_pct} % de lo contratado)</p>}
        </div>}
        {res && <label className="cl-ancho cl-nota">{etNota}<textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} placeholder={phNota} autoFocus={conMotivo} /></label>}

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
