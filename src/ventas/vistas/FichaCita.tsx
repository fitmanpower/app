"use client";
// Ficha de una llamada (vista de calendario y lista de citas): todos los datos, el estado actual resaltado,
// cambiar el estado, la hora o el closer. Todo cambio pide confirmación antes de guardarse.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { cambiarCita, grabacionDeCita, huecosParaMover, leerCita, moverCita } from "../datos";
import { ESTADOS_ELEGIBLES, estadoDe, origenDe, type Agenda, type Cita, type Persona } from "../logica";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const diaTxt = (d: string | Date) => cap(new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }));
const diaCorto = (d: string | Date) => cap(new Date(d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(".", ""));
const horaTxt = (d: string | Date) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const fechaHora = (d: string | Date) => `${diaTxt(d)}, ${horaTxt(d)}`;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Color con transparencia (fondo claro del estado marcado). */
export const tinte = (hex: string, a = 0.16) => { const n = parseInt(hex.replace("#", ""), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const TIPO_HIST: Record<string, string> = { reagendada: "Cambio de hora", cancelada: "Cancelada", cambio_closer: "Cambio de closer" };

type Pendiente = { tipo: "estado"; estado: string } | { tipo: "mover"; inicio: string; equipo_id: string; fuera: boolean; motivo: string };

export function FichaCita({ cita: inicial, agendas, equipo, onCerrar, onCambio }: {
  cita: Cita; agendas: Agenda[]; equipo: Persona[]; onCerrar: () => void; onCambio: (c: Cita) => void;
}) {
  const { sesion, editor, aviso } = useMarketing();
  const [c, setC] = useState(inicial);
  const [pend, setPend] = useState<Pendiente | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mover, setMover] = useState(false);
  // Mover: closer elegido, horas libres de ese closer, día elegido y hora (o una hora fuera de su horario).
  const [closer, setCloser] = useState(c.equipo_id ?? "");
  const [huecos, setHuecos] = useState<string[] | null>(null);
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("");
  const [fuera, setFuera] = useState(false);
  const [fueraFecha, setFueraFecha] = useState(iso(new Date(c.inicio)));
  const [fueraHora, setFueraHora] = useState(horaTxt(c.inicio));
  const [motivo, setMotivo] = useState("");

  // Datos completos (token, historial…) por si la lista trajo menos.
  useEffect(() => { leerCita(inicial.id).then(setC, () => {}); }, [inicial.id]);
  // Grabación de la llamada (se apunta al crear la videollamada): enlace directo desde el calendario.
  const [grab, setGrab] = useState<Awaited<ReturnType<typeof grabacionDeCita>>>(null);
  useEffect(() => { grabacionDeCita(inicial.id).then(setGrab, () => {}); }, [inicial.id]);
  useEffect(() => {
    if (!mover || !closer) return;
    let vivo = true;
    huecosParaMover(sesion.empresaId, c.id, closer).then((h) => { if (vivo) { setHuecos(h); setDia(h[0] ? iso(new Date(h[0])) : ""); setHora(""); } },
      (e) => { if (vivo) { setHuecos([]); aviso("No se pudieron leer las horas libres: " + e.message); } });
    return () => { vivo = false; setHuecos(null); };
  }, [mover, closer, c.id, sesion.empresaId, aviso]);

  const agenda = agendas.find((a) => a.id === c.agenda_id);
  const persona = (id: string | null | undefined) => equipo.find((p) => p.id === id);
  const est = estadoDe(c.estado);
  const enlace = (agenda?.enlaces ?? []).find((e) => e.slug === c.enlace);
  const closers = equipo.filter((p) => p.activo && (p.roles.includes("closer") || p.id === c.equipo_id));
  const porDia = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const h of huecos ?? []) { const k = iso(new Date(h)); m.set(k, [...(m.get(k) ?? []), h]); }
    return m;
  }, [huecos]);
  const gestionar = c.token && typeof window !== "undefined" ? `${window.location.origin}/c/${c.token}` : null;

  const pedirMover = () => {
    const inicio = fuera ? new Date(`${fueraFecha}T${fueraHora}`).toISOString() : hora;
    if (!inicio || isNaN(Date.parse(inicio))) return aviso("Elige la nueva hora");
    if (inicio === new Date(c.inicio).toISOString() && closer === c.equipo_id) return aviso("Es la misma hora y el mismo closer");
    setPend({ tipo: "mover", inicio, equipo_id: closer, fuera, motivo });
  };

  const confirmar = async () => {
    if (!pend) return;
    setGuardando(true);
    try {
      if (pend.tipo === "estado") {
        await cambiarCita(c.id, { estado: pend.estado });
        const nueva = { ...c, estado: pend.estado };
        setC(nueva); onCambio(nueva);
        aviso(`Estado: ${estadoDe(pend.estado).t}`);
      } else {
        await moverCita(sesion.empresaId, c.id, { inicio: pend.inicio, equipo_id: pend.equipo_id, fuera: pend.fuera, motivo: pend.motivo || undefined });
        const nueva = await leerCita(c.id);
        setC(nueva); onCambio(nueva); setMover(false); setMotivo("");
        aviso("Llamada cambiada");
      }
      setPend(null);
    } catch (e) { aviso("No se pudo cambiar: " + (e as Error).message); }
    setGuardando(false);
  };

  // Texto de la confirmación.
  const resumen = !pend ? null : pend.tipo === "estado" ? (
    <>¿Cambiar el estado de <b>{est.t}</b> a <b style={{ color: estadoDe(pend.estado).color }}>{estadoDe(pend.estado).t}</b>?
      {pend.estado === "cancelada" && <span className="fc-nota">Se avisará según los avisos del calendario y la llamada saldrá tachada en Google Calendar.</span>}
      {pend.estado === "pendiente_reagenda" && <span className="fc-nota">Deja de ocupar la agenda y no recibe recordatorios. Cuando le pongas hora nueva (aquí o el lead con su enlace) vuelve a «Sin contactar». Mientras tanto, en las métricas cuenta como cancelada.</span>}
      {pend.estado === "no_asiste" && <span className="fc-nota">Se mandará el aviso de «No se presenta» si está activo en el calendario.</span>}</>
  ) : (
    <>¿Mover la llamada?
      <span className="fc-cambio"><s>{fechaHora(c.inicio)} · {persona(c.equipo_id)?.nombre ?? "sin closer"}</s></span>
      <span className="fc-cambio"><b>{fechaHora(pend.inicio)} · {persona(pend.equipo_id)?.nombre ?? "—"}</b></span>
      {pend.fuera && <span className="fc-nota">⚠️ Fuera del horario libre del closer: revisa que pueda.</span>}
      {pend.inicio !== new Date(c.inicio).toISOString() && <span className="fc-nota">Se avisará al lead de la nueva hora (según los avisos del calendario) y se moverá el evento de Google.</span>}
      {pend.equipo_id !== c.equipo_id && <span className="fc-nota">El evento pasa al Google Calendar del nuevo closer.</span>}</>
  );

  return (
    <div className="gc-velo" onClick={onCerrar}>
      <aside className="gc-ficha fc" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="gc-cerrar" aria-label="Cerrar" onClick={onCerrar}>×</button>
        <div className="gc-ficha-t"><i style={{ background: agenda?.color ?? "#f9b900" }} /><h3 style={{ textDecoration: c.estado === "cancelada" ? "line-through" : undefined }}>{c.nombre ?? "Sin nombre"}</h3></div>
        <p className="fc-cuando">{diaTxt(c.inicio)} · {horaTxt(c.inicio)} – {horaTxt(c.fin)}</p>
        <p className="fc-actual" style={{ background: tinte(est.color), color: est.color, borderColor: est.color }}>
          <i style={{ background: est.color }} />{est.t}{est.ayuda && <span> · {est.ayuda}</span>}
        </p>

        {pend && (
          <div className="fc-conf" role="alertdialog">
            <p>{resumen}</p>
            <div className="bar">
              <button type="button" className="btn primary" disabled={guardando} onClick={confirmar}>{guardando ? "Guardando…" : "Sí, cambiar"}</button>
              <button type="button" className="btn" disabled={guardando} onClick={() => setPend(null)}>No</button>
            </div>
          </div>
        )}

        {editor && (
          <section className="fc-sec">
            <h4>Estado</h4>
            <div className="fc-estados">
              {ESTADOS_ELEGIBLES.map((e) => {
                const on = e.k === c.estado;
                return (
                  <button key={e.k} type="button" className={"fc-est" + (on ? " on" : "")} disabled={on || !!pend} title={e.ayuda}
                    style={on ? { background: tinte(e.color, 0.22), borderColor: e.color, color: e.color } : undefined}
                    onClick={() => setPend({ tipo: "estado", estado: e.k })}>
                    <i style={{ background: e.color }} /><span style={{ textDecoration: e.k === "cancelada" ? "line-through" : undefined }}>{e.t}</span>{on && " ✓"}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {grab?.estado === "lista" && grab.resumen && !grab.resumen.error && (
          <section className="fc-sec">
            <h4>Lo que pasó en la llamada <small className="meta">(de la grabación)</small></h4>
            <dl className="fc-dl">
              {grab.resumen.resultado && <div><dt>Resultado</dt><dd><b>{grab.resumen.resultado}</b></dd></div>}
              {grab.resumen.temperatura && <div><dt>Temperatura</dt><dd>{grab.resumen.temperatura}</dd></div>}
              {grab.analisis?.max ? <div><dt>Puntuación</dt><dd>{Math.round(grab.analisis.total ?? 0)}/{grab.analisis.max}</dd></div> : null}
              {grab.duracion_s ? <div><dt>Duración</dt><dd>{Math.round(grab.duracion_s / 60)} min</dd></div> : null}
              {grab.resumen.resumen && <div><dt>Resumen</dt><dd>{grab.resumen.resumen}</dd></div>}
              {!!grab.resumen.objeciones?.length && <div><dt>Objeciones</dt><dd>{grab.resumen.objeciones.map((o) => <div key={o}>• {o}</div>)}</dd></div>}
              {!!grab.resumen.siguientes?.length && <div><dt>Siguientes pasos</dt><dd>{grab.resumen.siguientes.map((o) => <div key={o}>• {o}</div>)}</dd></div>}
            </dl>
            <Link href={`/llamadas/grabacion/${grab.id}`}>🎥 Ver vídeo, transcripción y análisis completo ›</Link>
          </section>
        )}

        <section className="fc-sec">
          <h4>Llamada</h4>
          <dl className="fc-dl">
            <div><dt>Closer</dt><dd>{persona(c.equipo_id)?.nombre ?? "—"}</dd></div>
            <div><dt>Setter</dt><dd>{c.setter || "—"}</dd></div>
            <div><dt>Calendario</dt><dd>{agenda?.nombre ?? "—"}{enlace ? ` · ${enlace.nombre}` : ""}</dd></div>
            {c.momento && <div><dt>Momento del embudo</dt><dd>📍 {c.momento}</dd></div>}
            {(c.nota_lead != null || c.nota_frase) && <div><dt>Nota de lead</dt><dd>{c.nota_lead != null && <b>{String(c.nota_lead).replace(".", ",")}/10 </b>}<span className="meta">{c.nota_frase}</span></dd></div>}
            <div><dt>Cualifica</dt><dd>{c.cualifica === false ? <span className="err">No: {c.motivos.join(" · ")}</span> : c.cualifica ? "Sí" : "—"}</dd></div>
            {c.meet_url && <div><dt>Videollamada</dt><dd><a href={c.meet_url} target="_blank" rel="noreferrer">{/zoom\.us/.test(c.meet_url) ? "Unirse con Zoom ↗" : "Unirse con Google Meet ↗"}</a></dd></div>}
            {grab && <div><dt>Grabación</dt><dd>
              <Link href={`/llamadas/grabacion/${grab.id}`}>{grab.estado === "lista" ? "🎥 Ver grabación, transcripción y análisis ›" : grab.estado === "sin_grabacion" ? "Sin grabación ›" : grab.estado === "programada" ? "Se grabará sola ›" : "Recogiendo la grabación… ›"}</Link>
              {grab.estado === "programada" && grab.activacion?.ok === false && <div className="fc-nota" style={{ color: "#d93025" }}>⚠ No se grabará: {grab.activacion.motivo}</div>}
            </dd></div>}
            {gestionar && <div><dt>Enlace del lead</dt><dd><button type="button" className="fc-link" onClick={() => { navigator.clipboard?.writeText(gestionar); aviso("Enlace copiado"); }}>Copiar enlace para cambiar o cancelar</button></dd></div>}
            {c.zona && <div><dt>Zona del lead</dt><dd>{c.zona.replace(/_/g, " ")}</dd></div>}
          </dl>
          {editor && !mover && <button type="button" className="btn" disabled={!!pend} onClick={() => { setMover(true); setCloser(c.equipo_id ?? closers[0]?.id ?? ""); }}>📅 Cambiar fecha u hora / closer</button>}
          {mover && (
            <div className="fc-mover">
              <label>Closer
                <select value={closer} onChange={(e) => setCloser(e.target.value)}>
                  {closers.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.id === c.equipo_id ? " (el actual)" : ""}</option>)}
                </select>
              </label>
              {!fuera && (huecos === null ? <p className="meta">Buscando horas libres…</p> : !huecos.length ? <p className="meta">No tiene horas libres en las próximas 2 semanas.</p> : (
                <>
                  <div className="fc-dias">
                    {[...porDia.keys()].map((k) => <button key={k} type="button" className={"fc-dia" + (k === dia ? " on" : "")} onClick={() => { setDia(k); setHora(""); }}>{diaCorto(k + "T12:00:00")}<small>{porDia.get(k)!.length}</small></button>)}
                  </div>
                  <div className="fc-horas">
                    {(porDia.get(dia) ?? []).map((h) => <button key={h} type="button" className={"fc-hora" + (h === hora ? " on" : "")} onClick={() => setHora(h)}>{horaTxt(h)}</button>)}
                  </div>
                </>
              ))}
              <label className="fc-chk"><input type="checkbox" checked={fuera} onChange={(e) => setFuera(e.target.checked)} /> Otra fecha u hora (fuera de su horario libre)</label>
              {fuera && (
                <div className="fc-fuera">
                  <input type="date" value={fueraFecha} onChange={(e) => setFueraFecha(e.target.value)} aria-label="Fecha" />
                  <input type="time" value={fueraHora} step={300} onChange={(e) => setFueraHora(e.target.value)} aria-label="Hora" />
                </div>
              )}
              <label>Motivo (opcional, sale en el aviso)
                <input type="text" value={motivo} maxLength={300} placeholder="P. ej. el lead pidió otra hora" onChange={(e) => setMotivo(e.target.value)} />
              </label>
              <div className="bar">
                <button type="button" className="btn primary" disabled={!!pend || (!fuera && !hora && closer === c.equipo_id)} onClick={() => {
                  if (fuera || hora) return pedirMover();
                  // Solo cambia el closer: misma hora (avisa si el nuevo no está libre a esa hora).
                  const misma = new Date(c.inicio).toISOString();
                  setPend({ tipo: "mover", inicio: misma, equipo_id: closer, fuera: !(huecos ?? []).includes(misma), motivo });
                }}>
                  {!fuera && !hora && closer !== c.equipo_id ? "Cambiar solo el closer" : "Revisar cambio"}
                </button>
                <button type="button" className="btn ghost" onClick={() => { setMover(false); setPend(null); }}>Cancelar</button>
              </div>
            </div>
          )}
        </section>

        <section className="fc-sec">
          <h4>Contacto</h4>
          <dl className="fc-dl">
            <div><dt>Nombre</dt><dd>{c.nombre ?? "—"}</dd></div>
            <div><dt>Teléfono</dt><dd>{c.telefono ? <a href={`https://wa.me/${c.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{c.telefono} · WhatsApp ↗</a> : "—"}</dd></div>
            <div><dt>Email</dt><dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "—"}</dd></div>
            {c.instagram && <div><dt>Instagram</dt><dd>{c.instagram}</dd></div>}
          </dl>
        </section>

        {c.respuestas.some((r) => r.valor && r.valor.length) && (
          <section className="fc-sec">
            <h4>Formulario</h4>
            <dl className="fc-dl col">{c.respuestas.filter((r) => r.valor && r.valor.length).map((r) => <div key={r.id}><dt>{r.titulo}</dt><dd>{Array.isArray(r.valor) ? r.valor.join(", ") : r.valor}</dd></div>)}</dl>
          </section>
        )}

        {c.atribucion_setter && (
          <section className="fc-sec">
            {(() => {
              const at = c.atribucion_setter!, quien = at.a ?? at.pagos?.map((p) => p.setter) ?? [];
              return <><h4>Atribución · {at.tipo === "ia" ? "🤖 IA" : at.tipo === "repartida" ? "👥 Repartida" : "🙋 Setter"}</h4>
                <p>{quien.length ? quien.join(" · ") : "Sin atribuir (revisa el porqué)."}</p></>;
            })()}
            <ul className="meta">{c.atribucion_setter.porque.map((t, i) => <li key={i}>{t}</li>)}</ul>
            <p className="meta">Reglas «{c.atribucion_setter.reglas}»{c.atribucion_setter.sin_autor ? ` · ⚠️ ${c.atribucion_setter.sin_autor} mensaje(s) enviados fuera de la app: no se sabe quién los escribió` : ""}</p>
          </section>
        )}

        <section className="fc-sec">
          <h4>Origen</h4>
          {origenDe(c.atribucion ?? {}).length ? <dl className="fc-dl">{origenDe(c.atribucion).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="meta">Sin datos de origen en el enlace.</p>}
        </section>

        <section className="fc-sec">
          <h4>Historial</h4>
          <ul className="fc-hist">
            <li><b>Reservada</b> · {fechaHora(c.created_at)}</li>
            {(c.historial ?? []).map((h, i) => (
              <li key={i}><b>{TIPO_HIST[h.tipo] ?? h.tipo}</b> · {fechaHora(h.t)} · {h.por === "lead" ? "por el lead" : `por el equipo${h.quien ? ` (${h.quien})` : ""}`}
                {h.antes && h.tipo !== "cancelada" && <> · antes {fechaHora(h.antes)}</>}
                {h.closer_antes && <> · antes con {persona(h.closer_antes)?.nombre ?? "otro closer"}</>}
                {h.motivo && <div className="meta">Motivo: {h.motivo}</div>}
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
