"use client";
// «Pedir revisión» de una llamada hecha: el closer dice por qué quiere que se la revisen y le llega a su head closer
// (mientras no haya ese puesto, al administrador). Quien revisa contesta aquí, en la grabación o con un feedback en vídeo.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerRevisiones, pedirRevision, responderRevision, revisionVista, type Revision } from "./datos";
import { fechaHora } from "./logica";

/** Estados de Calendarios en los que la llamada ya se hizo. */
// Igual que mkt_estado_hecha en la base de datos (también follow-up, reserva y devolución).
export const ESTADOS_HECHA = ["realizada", "en_fup", "reserva", "cerrada", "no_cerrada", "devolucion", "realizada_no_cualifica"];
export const llamadaHecha = (estado: string) => ESTADOS_HECHA.includes(estado);

export function useEsRevisor() {
  const { sesion } = useMarketing();
  return (r: Revision) => r.para_user_id === sesion.userId || sesion.rol === "admin";
}

/** Ventana para pedir la revisión: el motivo es obligatorio. */
export function ModalPedirRevision({ citaId, nombre, onCerrar, onListo }: { citaId: string; nombre: string; onCerrar: () => void; onListo: (r: Revision) => void }) {
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enviar = async () => {
    if (!motivo.trim()) return;
    setEnviando(true); setError(null);
    try { onListo(await pedirRevision(citaId, motivo.trim())); } catch (e) { setError(String((e as Error).message ?? e)); setEnviando(false); }
  };
  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !enviando) onCerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-label="Solicitar revisión">
        <div className="cl-modal-cab">
          <div><h2>Solicitar revisión</h2><small>{nombre}</small></div>
          <button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <p className="mut">Le llegará a tu head closer para que la escuche y te diga qué mejorar.</p>
        <label className="cl-ancho cl-nota">¿Por qué quieres que la revisen?
          <textarea rows={4} autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej.: se me fue al hablar del precio, no supe rebatir la objeción de la pareja, quiero saber si cerré bien…" />
        </label>
        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie">
          <button type="button" className="btn ghost" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="btn primary" onClick={enviar} disabled={enviando || !motivo.trim()}>{enviando ? "Enviando…" : "Solicitar revisión"}</button>
        </div>
      </div>
    </div>
  );
}

/** Estado corto de la revisión de una llamada (para la tabla). */
export function EtiquetaRevision({ r, yoPido }: { r: Revision; yoPido: boolean }) {
  if (r.estado === "pendiente") return <span className="cl-rev pend" title={"Revisión pedida: " + r.motivo + (r.para_nombre ? " · La revisa " + r.para_nombre : "")}>🔎 Revisión pedida</span>;
  const nuevo = yoPido && !r.visto_at;
  return <span className={"cl-rev ok" + (nuevo ? " nuevo" : "")} title={"Revisada" + (r.respondido_por ? " por " + r.respondido_por : "") + (r.respuesta ? ": " + r.respuesta : "")}>✓ Revisada{nuevo && <i aria-label="sin ver" />}</span>;
}

/** Bloque con el historial de revisiones de una llamada: pedir, ver la respuesta o contestar. */
export function BloqueRevision({ citaId, hecha, grabacionId, nombre, compacto, onCambio }: {
  citaId: string; hecha: boolean; grabacionId?: string | null; nombre: string; compacto?: boolean; onCambio?: () => void;
}) {
  const { sesion, aviso } = useMarketing();
  const esRevisor = useEsRevisor();
  const [rs, setRs] = useState<Revision[] | null>(null);
  const [pedir, setPedir] = useState(false);
  const [resp, setResp] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const leer = () => leerRevisiones([citaId]).then(setRs, () => setRs([]));
  useEffect(() => { void leer(); }, [citaId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Al abrirla, la respuesta queda vista por quien la pidió.
  useEffect(() => {
    const sv = rs?.filter((r) => r.estado === "respondida" && !r.visto_at && r.pedido_por === sesion.userId) ?? [];
    if (sv.length) Promise.all(sv.map((r) => revisionVista(r.id))).then(() => onCambio?.(), () => {});
  }, [rs]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rs) return null;
  if (!rs.length && !hecha) return null;
  const abierta = rs.find((r) => r.estado === "pendiente");
  const contestar = async (r: Revision) => {
    const t = (resp[r.id] ?? "").trim();
    if (!t) return;
    setOcupado(true);
    try { await responderRevision(r.id, t); setResp((x) => ({ ...x, [r.id]: "" })); await leer(); onCambio?.(); aviso("Respuesta enviada"); }
    catch (e) { aviso(String((e as Error).message ?? e)); } finally { setOcupado(false); }
  };

  return (
    <section className={compacto ? "crm-sec" : "cl-bloque"}>
      <h2>🔎 Revisión de la llamada<span className="sp" />
        {hecha && !abierta && <button type="button" className="btn mini" onClick={() => setPedir(true)}>Solicitar revisión</button>}</h2>
      {!rs.length && <p className="mut">¿Quieres que tu head closer escuche esta llamada? Pide revisión y cuéntale por qué.</p>}
      <ul className="cl-revs">
        {rs.map((r) => (
          <li key={r.id} className={r.estado}>
            <small>{fechaHora(r.created_at)} · {r.pedido_nombre ?? "—"} pidió revisión{r.para_nombre ? " a " + r.para_nombre : ""}</small>
            <p className="cl-rev-motivo">{r.motivo}</p>
            {r.estado === "respondida" ? (
              <div className="cl-rev-resp">
                <small>{r.respondido_at ? fechaHora(r.respondido_at) : ""}{r.respondido_por ? " · " + r.respondido_por : ""}</small>
                {r.respuesta && <p>{r.respuesta}</p>}
                {r.respuesta_feedback_id && <Link href={`/llamadas/feedbacks/${r.respuesta_feedback_id}`} target="_blank">🎯 Ver feedback punto a punto ↗</Link>}
                {r.respuesta_pantalla_id && <Link href={`/grabaciones-pantalla/${r.respuesta_pantalla_id}`} target="_blank">🎬 Ver feedback en vídeo ↗</Link>}
              </div>
            ) : esRevisor(r) ? (
              <div className="cl-nueva-nota">
                <textarea rows={3} value={resp[r.id] ?? ""} onChange={(e) => setResp((x) => ({ ...x, [r.id]: e.target.value }))} placeholder="Qué ha hecho bien y qué cambiar…" />
                <button type="button" className="btn mini primary" disabled={ocupado || !(resp[r.id] ?? "").trim()} onClick={() => contestar(r)}>Responder</button>
                {grabacionId && !compacto && <small className="mut">O ábrela en <Link href={`/crm/grabacion/${grabacionId}`} target="_blank">la grabación ↗</Link> y dale feedback punto a punto: cuenta como respuesta.</small>}
              </div>
            ) : <p className="mut">Esperando a {r.para_nombre ?? "quien revisa"}.</p>}
          </li>
        ))}
      </ul>
      {pedir && <ModalPedirRevision citaId={citaId} nombre={nombre} onCerrar={() => setPedir(false)}
        onListo={async () => { setPedir(false); await leer(); onCambio?.(); aviso("Revisión pedida"); }} />}
    </section>
  );
}
