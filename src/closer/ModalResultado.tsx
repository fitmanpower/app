"use client";
// Flujo guiado al marcar una llamada como Realizada (o al cambiar su resultado): Cerrada, Reserva, En FUp (con fecha) o No entra (con motivo).
// En Cerrada y Reserva se piden en el mismo paso los datos del alta: oferta, pago, inicio, coach, grupo de WhatsApp y notas para el coach.
import { useMemo, useState } from "react";
import type { LlamadaCloser, Oferta, Resultado } from "./datos";
import { aLocal, deLocal, euros, FRENOS, METODOS_PAGO, MOTIVOS_NO_ENTRA } from "./logica";

const OPCIONES: { k: Exclude<Resultado, "sin_cerrar">; t: string; d: string }[] = [
  { k: "cerrada", t: "Cerrada", d: "Pagado el programa completo" },
  { k: "reserva", t: "Reserva", d: "Ha dejado una reserva" },
  { k: "en_fup", t: "En FUp", d: "Hay que volver a hablar" },
  { k: "no_entra", t: "No entra", d: "No compra" },
];

export function ModalResultado({ llamada: l, ofertas, coaches, inicial, titulo, onCerrar, onGuardar }: {
  llamada: LlamadaCloser; ofertas: Oferta[]; coaches: string[]; inicial?: Resultado | null; titulo?: string;
  onCerrar: () => void; onGuardar: (cambios: Record<string, unknown>) => Promise<void>;
}) {
  const [res, setRes] = useState<Resultado | null>(inicial && inicial !== "sin_cerrar" ? inicial : null);
  const [fup, setFup] = useState(aLocal(l.fup_at));
  const [freno, setFreno] = useState(l.freno ?? "");
  const [motivo, setMotivo] = useState(l.resultado_motivo ?? "");
  const [oferta, setOferta] = useState(l.oferta_id ?? "");
  const [metodo, setMetodo] = useState(l.pago_metodo ?? "");
  const [contratado, setContratado] = useState(l.contratado != null ? String(l.contratado) : "");
  const [recolectado, setRecolectado] = useState(l.recolectado != null ? String(l.recolectado) : "");
  const [inicio, setInicio] = useState(l.inicio_programa ?? "");
  const [coach, setCoach] = useState(l.coach ?? "");
  const [pagoOk, setPagoOk] = useState(l.pago_ok);
  const [grupo, setGrupo] = useState(l.grupo_wa);
  const [notasCoach, setNotasCoach] = useState(l.notas_coach ?? "");
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activas = ofertas.filter((o) => o.activa || o.id === l.oferta_id);
  const of = ofertas.find((o) => o.id === oferta) ?? null;
  const cierre = res === "cerrada" || res === "reserva";
  const comision = useMemo(() => {
    const c = Number(contratado.replace(",", "."));
    return of && !isNaN(c) && contratado ? Math.round(c * of.comision_pct) / 100 : null;
  }, [contratado, of]);

  const elegirOferta = (id: string) => {
    setOferta(id);
    const o = ofertas.find((x) => x.id === id);
    if (o?.precio != null && !contratado) setContratado(String(o.precio));
    if (o?.precio != null && res === "cerrada" && !recolectado) setRecolectado(String(o.precio));
  };
  const elegir = (k: Resultado) => {
    setRes(k);
    if (k === "cerrada" && !l.resultado) { setPagoOk(true); if (!recolectado && contratado) setRecolectado(contratado); }
  };

  const guardar = async () => {
    setError(null);
    if (!res) return setError("Elige qué ha pasado en la llamada.");
    if (res === "en_fup" && !fup) return setError("Pon la fecha del follow-up.");
    if (res === "no_entra" && !motivo.trim()) return setError("Pon el motivo por el que no entra.");
    if (cierre && !oferta) return setError("Elige la oferta.");
    if (cierre && !metodo) return setError("Elige el método de pago.");
    const n = (s: string) => (s.trim() === "" ? "" : String(Number(s.replace(",", "."))));
    const cambios: Record<string, unknown> = { resultado: res, freno };
    if (res === "en_fup") cambios.fup_at = deLocal(fup);
    else cambios.fup_at = "";
    if (res === "no_entra") cambios.resultado_motivo = motivo.trim();
    if (cierre) Object.assign(cambios, {
      oferta_id: oferta, pago_metodo: metodo, contratado: n(contratado), recolectado: n(recolectado), comision: comision == null ? "" : String(comision),
      inicio_programa: inicio, coach: coach.trim(), pago_ok: pagoOk, grupo_wa: grupo, notas_coach: notasCoach.trim(),
    });
    if (nota.trim()) cambios.nota_nueva = nota.trim();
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
          {OPCIONES.map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={res === o.k} className={"cl-opcion r-" + o.k} onClick={() => elegir(o.k)}>
              <b>{o.t}</b><small>{o.d}</small>
            </button>
          ))}
        </div>

        {res === "en_fup" && <div className="cl-campos">
          <label>Fecha del follow-up *<input type="datetime-local" value={fup} onChange={(e) => setFup(e.target.value)} autoFocus /></label>
          <label>Freno real<input list="cl-frenos" value={freno} onChange={(e) => setFreno(e.target.value)} placeholder="Dinero, pareja, tiempo…" /></label>
        </div>}
        {res === "no_entra" && <div className="cl-campos">
          <label>Motivo *<input list="cl-motivos" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus /></label>
          <label>Freno real<input list="cl-frenos" value={freno} onChange={(e) => setFreno(e.target.value)} /></label>
        </div>}
        {cierre && <div className="cl-campos">
          <label>Oferta *<select value={oferta} onChange={(e) => elegirOferta(e.target.value)}>
            <option value="">— Elige —</option>{activas.map((o) => <option key={o.id} value={o.id}>{o.nombre}{o.precio != null ? ` · ${euros(o.precio)}` : ""}</option>)}
          </select>{!activas.length && <small className="cl-aviso">Aún no hay ofertas: un admin las crea en «Ofertas» arriba del panel.</small>}</label>
          <label>Método de pago *<select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
            <option value="">— Elige —</option>{METODOS_PAGO.map((m) => <option key={m}>{m}</option>)}
          </select></label>
          <label>Contratado (base programa, sin financiación)<input inputMode="decimal" value={contratado} onChange={(e) => setContratado(e.target.value)} placeholder="€" /></label>
          <label>{res === "reserva" ? "Importe de la reserva (recolectado)" : "Recolectado hoy"}<input inputMode="decimal" value={recolectado} onChange={(e) => setRecolectado(e.target.value)} placeholder="€" /></label>
          <label>Fecha de inicio del programa<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
          <label>Coach<input list="cl-coaches" value={coach} onChange={(e) => setCoach(e.target.value)} /></label>
          <label className="cl-check"><input type="checkbox" checked={pagoOk} onChange={(e) => setPagoOk(e.target.checked)} /> Pago confirmado</label>
          <label className="cl-check"><input type="checkbox" checked={grupo} onChange={(e) => setGrupo(e.target.checked)} /> Grupo WA creado</label>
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
