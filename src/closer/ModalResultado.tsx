"use client";
// Paso guiado al poner cómo ha ido la llamada (es su estado): Cerrada, Reserva, En follow-up (con día) o No cerrada (con motivo).
// Desde el aviso de llamadas sin resultado también: No asiste, Realizada no cualifica o Pendiente de reagenda.
// En Cerrada y Reserva se piden en el mismo paso los datos del alta: oferta, pago, inicio, coach, grupo de WhatsApp y notas para el coach.
import { useMemo, useState } from "react";
import type { LlamadaCloser, Oferta, RepescaCfg, Resultado } from "./datos";
import { aDia, deDia, esCierre, euros, FRENOS, METODOS_PAGO, MOTIVOS_NO_ENTRA, OTROS_FINALES, RESULTADOS, SIN_CIERRE } from "./logica";

export function ModalResultado({ llamada: l, ofertas, coaches, inicial, titulo, otros, cfg, onCrearOferta, onCerrar, onGuardar }: {
  llamada: LlamadaCloser; ofertas: Oferta[]; coaches: string[]; inicial?: Resultado | null; titulo?: string; otros?: boolean;
  /** Motivos de no cierre y tipos de lead configurados (repesca). */ cfg?: RepescaCfg;
  /** Solo para quien puede crear ofertas: la crea aquí mismo y la deja elegida. */ onCrearOferta?: (o: { nombre: string; precio: number | null; comision_pct: number }) => Promise<Oferta>;
  onCerrar: () => void; onGuardar: (cambios: Record<string, unknown>) => Promise<void>;
}) {
  const [res, setRes] = useState<Resultado | null>(inicial ?? null);
  const [fup, setFup] = useState(aDia(l.fup_at));
  const [freno, setFreno] = useState(l.freno ?? "");
  const [motivo, setMotivo] = useState(l.resultado_motivo ?? "");
  const [oferta, setOferta] = useState(l.oferta_id ?? "");
  const [metodo, setMetodo] = useState(l.pago_metodo ?? "");
  const [contratado, setContratado] = useState(l.contratado != null ? String(l.contratado) : "");
  const [recolectado, setRecolectado] = useState(l.recolectado != null ? String(l.recolectado) : "");
  const [inicio, setInicio] = useState(l.inicio_programa ?? "");
  const [coach, setCoach] = useState(l.coach ?? "");
  const [notasCoach, setNotasCoach] = useState(l.notas_coach ?? "");
  const [nota, setNota] = useState("");
  const [tipo, setTipo] = useState(l.tipo_lead ?? "");
  const motivos = cfg?.motivos.length ? [...cfg.motivos, ...(l.resultado_motivo && !cfg.motivos.includes(l.resultado_motivo) ? [l.resultado_motivo] : [])] : null;
  const tipos = cfg?.tipos.length ? [...cfg.tipos, ...(l.tipo_lead && !cfg.tipos.includes(l.tipo_lead) ? [l.tipo_lead] : [])] : null;
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nueva, setNueva] = useState<{ nombre: string; precio: string; pct: string } | null>(null);
  const [creando, setCreando] = useState(false);

  const activas = ofertas.filter((o) => o.activa || o.id === l.oferta_id);
  const of = ofertas.find((o) => o.id === oferta) ?? null;
  const cierre = res === "cerrada" || res === "reserva";
  const sinCierre = !!res && SIN_CIERRE.includes(res);
  // Los finales de «O bien» salen en el aviso de sin resultado o si se eligió uno de ellos; la devolución, solo si ya fue venta.
  const verOtros = otros || OTROS_FINALES.some((o) => o.k === inicial);
  const otrosVisibles = OTROS_FINALES.filter((o) => o.k !== "devolucion" || esCierre(l) || l.estado === "devolucion" || inicial === "devolucion");
  const comision = useMemo(() => {
    const c = Number(contratado.replace(",", "."));
    return of && !isNaN(c) && contratado ? Math.round(c * of.comision_pct) / 100 : null;
  }, [contratado, of]);

  const elegirOferta = (id: string, creada?: Oferta) => {
    setOferta(id);
    const o = creada ?? ofertas.find((x) => x.id === id);
    if (o?.precio != null && !contratado) setContratado(String(o.precio));
    if (o?.precio != null && res === "cerrada" && !recolectado) setRecolectado(String(o.precio));
  };
  const crear = async () => {
    if (!nueva || !onCrearOferta) return;
    const num = (s: string) => Number(s.trim().replace(",", "."));
    if (!nueva.nombre.trim()) return setError("Pon el nombre de la oferta.");
    if (isNaN(num(nueva.precio)) || isNaN(num(nueva.pct))) return setError("El precio y la comisión tienen que ser números.");
    setError(null); setCreando(true);
    try {
      const o = await onCrearOferta({ nombre: nueva.nombre.trim(), precio: nueva.precio.trim() ? num(nueva.precio) : null, comision_pct: num(nueva.pct) });
      elegirOferta(o.id, o); setNueva(null);
    } catch (e) { setError("No se pudo crear la oferta: " + (e as Error).message); }
    setCreando(false);
  };
  const elegir = (k: Resultado) => {
    setRes(k);
    if (k === "cerrada" && l.estado !== "reserva" && !recolectado && contratado) setRecolectado(contratado);
  };

  const guardar = async () => {
    setError(null);
    if (!res) return setError("Elige qué ha pasado en la llamada.");
    if (res === "en_fup" && !fup) return setError("Pon el día del follow-up.");
    if (sinCierre && !motivo.trim()) return setError(res === "no_cerrada" ? "Pon el motivo por el que no compra." : "Pon el motivo.");
    if (sinCierre && tipos && !tipo) return setError("Elige el tipo de lead: dice en qué lanzamiento repescarle.");
    // Sin ofertas creadas no se bloquea el cierre: se guarda y la oferta se pone después.
    if (cierre && !oferta && activas.length) return setError("Elige la oferta.");
    if (cierre && !metodo) return setError("Elige el método de pago.");
    const n = (s: string) => (s.trim() === "" ? "" : String(Number(s.replace(",", "."))));
    const cambios: Record<string, unknown> = { estado: res, freno };
    if (res === "en_fup") cambios.fup_at = deDia(fup);
    else cambios.fup_at = "";
    if (sinCierre) cambios.resultado_motivo = motivo.trim();
    if (cierre) Object.assign(cambios, {
      oferta_id: oferta, pago_metodo: metodo, contratado: n(contratado), recolectado: n(recolectado), comision: comision == null ? "" : String(comision),
      inicio_programa: inicio, coach: coach.trim(), notas_coach: notasCoach.trim(),
    });
    if (nota.trim()) cambios.nota_nueva = nota.trim();
    if (tipos && tipo !== (l.tipo_lead ?? "")) cambios.tipo_lead = tipo;
    setGuardando(true);
    try { await onGuardar(cambios); } catch (e) { setError((e as Error).message); setGuardando(false); }
  };

  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-label={titulo ?? "Resultado de la llamada"}>
        <div className="cl-modal-cab">
          <div><h2>{titulo ?? "¿Cómo ha ido la llamada?"}</h2><small>{l.nombre || l.email || "Sin nombre"}</small></div>
          <button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <div className="cl-opciones" role="radiogroup">
          {RESULTADOS.map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={res === o.k} className={"cl-opcion r-" + o.k} onClick={() => elegir(o.k)}>
              <b>{o.t}</b><small>{o.d}</small>
            </button>
          ))}
        </div>
        {verOtros && <div className="cl-otros" role="radiogroup" aria-label="Otros">
          <span>O bien:</span>
          {otrosVisibles.map((o) => <button key={o.k} type="button" role="radio" aria-checked={res === o.k} onClick={() => elegir(o.k)}>{o.t}</button>)}
        </div>}

        {res === "en_fup" && <div className="cl-campos">
          <label>Día del follow-up *<input type="date" value={fup} onChange={(e) => setFup(e.target.value)} autoFocus /></label>
        </div>}
        {sinCierre && <div className="cl-campos">
          <label>{res === "no_cerrada" ? "Motivo por el que no compra *" : res === "no_asiste" ? "Motivo (por qué no vino) *" : "Motivo *"}{motivos
            ? <select value={motivo} onChange={(e) => setMotivo(e.target.value)}><option value="">— Elige —</option>{motivos.map((m) => <option key={m}>{m}</option>)}</select>
            : <input list="cl-motivos" value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</label>
          {tipos && <label>Tipo de lead *
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">— Elige —</option>{tipos.map((t) => <option key={t}>{t}</option>)}</select></label>}
          {tipos && tipo && cfg?.lanzamientos[tipo] && <p className="cl-ancho cl-lanz">Se le repescará en: <b>{cfg.lanzamientos[tipo]}</b></p>}
          <label className="cl-ancho">Freno real<input list="cl-frenos" value={freno} onChange={(e) => setFreno(e.target.value)} placeholder="Lo que de verdad le frena (no lo que dice)" /></label>
        </div>}
        {cierre && <div className="cl-campos">
          <label>Oferta{activas.length ? " *" : ""}<select value={oferta} onChange={(e) => elegirOferta(e.target.value)}>
            <option value="">— Elige —</option>{activas.map((o) => <option key={o.id} value={o.id}>{o.nombre}{o.precio != null ? ` · ${euros(o.precio)}` : ""}</option>)}
          </select>{!activas.length && !onCrearOferta && <small className="cl-aviso">Aún no hay ofertas: puedes guardar el cierre y un admin la crea después.</small>}
            {onCrearOferta && !nueva && <button type="button" className="fc-link" onClick={() => setNueva({ nombre: "", precio: "", pct: "10" })}>＋ Crear oferta</button>}</label>
          <label>Método de pago *<select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
            <option value="">— Elige —</option>{METODOS_PAGO.map((m) => <option key={m}>{m}</option>)}
          </select></label>
          {nueva && <div className="cl-ancho cl-oferta-nueva">
            <label>Nombre de la oferta<input value={nueva.nombre} autoFocus onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></label>
            <label>Precio base<input inputMode="decimal" value={nueva.precio} placeholder="€" onChange={(e) => setNueva({ ...nueva, precio: e.target.value })} /></label>
            <label>% comisión<input inputMode="decimal" value={nueva.pct} onChange={(e) => setNueva({ ...nueva, pct: e.target.value })} /></label>
            <button type="button" className="btn mini primary" disabled={creando} onClick={crear}>{creando ? "Creando…" : "Crear"}</button>
            <button type="button" className="btn mini ghost" disabled={creando} onClick={() => setNueva(null)}>Cancelar</button>
          </div>}
          <label>Contratado (base programa, sin financiación)<input inputMode="decimal" value={contratado} onChange={(e) => setContratado(e.target.value)} placeholder="€" /></label>
          <label>{res === "reserva" ? "Importe de la reserva (recolectado)" : "Recolectado hoy"}<input inputMode="decimal" value={recolectado} onChange={(e) => setRecolectado(e.target.value)} placeholder="€" /></label>
          <label>Fecha de inicio del programa<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
          <label>Coach<input list="cl-coaches" value={coach} onChange={(e) => setCoach(e.target.value)} /></label>
          <p className="cl-ancho cl-auto">El pago OK y el grupo de WhatsApp no se marcan a mano: se ponen solos (pago completo y alta automática). Los ves en el semáforo de alta.</p>
          <label className="cl-ancho">Notas para el coach<textarea rows={3} value={notasCoach} onChange={(e) => setNotasCoach(e.target.value)} placeholder="Qué le preocupa, objetivos, horarios…" /></label>
          {comision != null && <p className="cl-comision">Comisión estimada: <b>{euros(comision)}</b> ({of?.comision_pct} % de lo contratado)</p>}
        </div>}
        {res && <label className="cl-ancho cl-nota">Nota de la llamada (opcional)<textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} /></label>}

        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie">
          <button type="button" className="btn ghost" onClick={onCerrar} disabled={guardando}>Cancelar</button>
          <button type="button" className="btn primary" onClick={guardar} disabled={guardando || !res}>{guardando ? "Guardando…" : "Guardar"}</button>
        </div>
        <datalist id="cl-frenos">{FRENOS.map((f) => <option key={f} value={f} />)}</datalist>
        <datalist id="cl-motivos">{MOTIVOS_NO_ENTRA.map((f) => <option key={f} value={f} />)}</datalist>
        <datalist id="cl-coaches">{coaches.map((f) => <option key={f} value={f} />)}</datalist>
      </div>
    </div>
  );
}
