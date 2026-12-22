"use client";
// Ficha lateral de una llamada: datos del lead, resultado y alta, historial de notas con fecha, freno real y el resumen de la grabación (Fivo).
import Link from "next/link";
import { useState } from "react";
import { TEMPERATURA } from "@/crm/grabaciones";
import type { FivoCita, LlamadaCloser, Oferta } from "./datos";
import { estadoDe } from "@/ventas/logica";
import { BloqueRevision, llamadaHecha } from "./Revision";
import { checksAlta, CHECKS_ALTA, esCierre, euros, fechaCorta, fechaHora, FRENOS, resultadoDe } from "./logica";

export function FichaLlamada({ l, origen, closer, oferta, fivo, onRevision, onCerrar, onGuardar, onEditarResultado, onWhatsApp }: {
  l: LlamadaCloser; origen: string; closer: string; oferta: Oferta | null; fivo: FivoCita | null; onRevision?: () => void;
  onCerrar: () => void; onGuardar: (cambios: Record<string, unknown>) => Promise<void>; onEditarResultado: () => void; onWhatsApp: () => void;
}) {
  const [nota, setNota] = useState("");
  const [freno, setFreno] = useState(l.freno ?? "");
  const [guardando, setGuardando] = useState(false);
  const est = estadoDe(l.estado);
  const res = resultadoDe(l.resultado);
  const ch = checksAlta(l);
  const r = fivo?.resumen;

  const anadir = async () => {
    if (!nota.trim()) return;
    setGuardando(true);
    try { await onGuardar({ nota_nueva: nota.trim() }); setNota(""); } finally { setGuardando(false); }
  };
  const guardarFreno = () => { if ((l.freno ?? "") !== freno) onGuardar({ freno }); };

  return (
    <div className="frm-panel-fondo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onCerrar(); }}>
      <aside className="frm-panel-lat cl-ficha" role="dialog" aria-label="Llamada">
        <div className="bar">
          <h1>{l.persona_id ? <Link href={`/crm/persona/${l.persona_id}`} target="_blank" className="cl-lead-nombre" title="Ficha completa">{l.nombre || l.email || "Sin nombre"}</Link> : l.nombre || l.email || "Sin nombre"}</h1><span className="sp" />
          {l.telefono && <button type="button" className="btn mini frm-wa" onClick={onWhatsApp}>WhatsApp</button>}
          {l.persona_id && <Link href={`/crm/persona/${l.persona_id}`} className="btn mini" target="_blank">Ficha completa ↗</Link>}
          <button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <p className="cl-sub">{[l.telefono, l.email, l.instagram && "@" + l.instagram.replace(/^@/, "")].filter(Boolean).join(" · ")}</p>
        <div className="cl-datos">
          <div><span>Llamada</span><b>{fechaHora(l.inicio)}</b>{l.meet_url && <a href={l.meet_url} target="_blank" rel="noopener noreferrer">Abrir videollamada ↗</a>}</div>
          <div><span>Origen</span><b>{origen}</b></div>
          <div><span>Setter</span><b>{l.setter || "—"}</b>{l.persona_id && <Link href={`/conversaciones?p=${l.persona_id}`} target="_blank">Conversación del setter ↗</Link>}</div>
          <div><span>Closer</span><b>{closer}</b></div>
          <div><span>Estado</span><b className="cl-pill" style={{ background: est.color + "22", color: est.color }}>{est.t}</b></div>
          <div><span>Resultado</span><b>{res ? <span className={"cl-pill r-" + res.k}>{res.t}</span> : "—"}</b>
            <button type="button" className="frm-link" onClick={onEditarResultado}>{res ? "Cambiar" : "Poner resultado"}</button></div>
        </div>

        {l.resultado === "en_fup" && l.fup_at && <p className="cl-linea">Follow-up: <b>{fechaHora(l.fup_at)}</b></p>}
        {l.resultado === "no_entra" && l.resultado_motivo && <p className="cl-linea">No entra: <b>{l.resultado_motivo}</b></p>}
        {esCierre(l) && <section className="cl-bloque">
          <h2>Cierre y alta</h2>
          <div className="cl-datos">
            <div><span>Oferta</span><b>{oferta?.nombre ?? "—"}</b></div>
            <div><span>Pago</span><b>{l.pago_metodo ?? "—"}</b></div>
            <div><span>Contratado</span><b>{euros(l.contratado)}</b></div>
            <div><span>Recolectado</span><b>{euros(l.recolectado)}</b></div>
            <div><span>Comisión estimada</span><b>{euros(l.comision)}</b></div>
            <div><span>Inicio</span><b>{l.inicio_programa ? fechaCorta(l.inicio_programa) : "—"}</b></div>
            <div><span>Coach</span><b>{l.coach || "—"}</b></div>
          </div>
          <div className="cl-semaforo grande">{CHECKS_ALTA.map((c) => <span key={c.k} className={ch[c.k] ? "ok" : "no"} title={c.auto}>{ch[c.k] ? "✓" : "○"} {c.t}</span>)}</div>
          {l.notas_coach && <p className="cl-nota-coach"><b>Notas para el coach:</b> {l.notas_coach}</p>}
          <small className="mut">El semáforo se marca solo: pago completo, fecha de inicio, coach y grupo creado por el alta automática.</small>
          <button type="button" className="btn mini" onClick={onEditarResultado}>Editar datos del cierre</button>
        </section>}

        <BloqueRevision citaId={l.id} hecha={llamadaHecha(l.estado)} grabacionId={fivo?.id ?? null} nombre={l.nombre || l.email || "Sin nombre"} onCambio={onRevision} />

        <section className="cl-bloque">
          <h2>Freno real</h2>
          <input className="cl-input" list="cl-frenos-f" value={freno} onChange={(e) => setFreno(e.target.value)} onBlur={guardarFreno} placeholder="Lo que de verdad le frena (no lo que dice)" />
          <datalist id="cl-frenos-f">{FRENOS.map((f) => <option key={f} value={f} />)}</datalist>
        </section>

        <section className="cl-bloque">
          <h2>Notas</h2>
          <div className="cl-nueva-nota">
            <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Escribe una nota…" />
            <button type="button" className="btn mini primary" onClick={anadir} disabled={guardando || !nota.trim()}>Añadir</button>
          </div>
          {!l.notas_closer.length ? <p className="mut">Aún no hay notas.</p> : (
            <ul className="cl-notas">{[...l.notas_closer].reverse().map((n, i) => (
              <li key={i}><small>{fechaHora(n.t)}{n.quien ? " · " + n.quien : ""}</small><p>{n.texto}</p></li>
            ))}</ul>
          )}
        </section>

        <section className="cl-bloque">
          <h2>Fivo · resumen de la llamada</h2>
          {!fivo ? <p className="mut">Esta llamada no tiene grabación.</p>
            : !r?.resumen ? <p className="mut">{fivo.estado === "lista" ? "La grabación está, pero aún no tiene resumen." : "La grabación aún no está lista."} <Link href={`/crm/grabacion/${fivo.id}`} target="_blank">Abrir ↗</Link></p>
            : <>
              <div className="cl-fivo-cab">
                {r.temperatura && TEMPERATURA[r.temperatura] && <span className="cl-pill" style={{ color: TEMPERATURA[r.temperatura].c }}>{TEMPERATURA[r.temperatura].t}</span>}
                {fivo.analisis && <span className="cl-pill">Puntuación {fivo.analisis.total}/{fivo.analisis.max}</span>}
                <span className="sp" /><Link href={`/crm/grabacion/${fivo.id}`} target="_blank" className="btn mini">Ver grabación ↗</Link>
              </div>
              <p>{r.resumen}</p>
              {!!r.objeciones?.length && <><h3>Objeciones</h3><ul>{r.objeciones.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {!!r.siguientes?.length && <><h3>Siguientes pasos</h3><ul>{r.siguientes.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {r.nota && <><h3>Feedback</h3><p>{r.nota}</p></>}
              {!!fivo.analisis?.criterios?.length && <><h3>Feedback por criterio</h3><ul>{fivo.analisis.criterios.map((c) => <li key={c.id}><b>{c.nombre}</b> {c.puntos}/{c.max}: {c.porque}</li>)}</ul></>}
            </>}
        </section>
      </aside>
    </div>
  );
}
