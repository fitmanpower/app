"use client";
// Ventana de una llamada: la misma en Calendarios (semana, lista, pipeline) y en Prellamadas.
// Arriba lo que se rellena (estado, follow-up, cierre y alta, freno, notas, revisión) y las acciones (WhatsApp, cambiar hora o closer);
// debajo todo lo del lead: la grabación, los datos de la llamada, el formulario, el origen y su ficha del CRM con conversaciones e historial.
// Cada cambio de estado pide confirmación; los que piden datos (cerrada, reserva, follow-up, no cerrada) abren el paso guiado.
import "@/crm/crm.css";
import "@/formularios/vistas/panel.css";
import "@/closer/closer.css";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { Ficha } from "@/crm/vistas/Ficha";
import { TEMPERATURA } from "@/crm/grabaciones";
import { leerNumerosUso, type NumeroUso } from "@/crm/datos";
import ChatWhatsApp from "@/formularios/vistas/ChatWhatsApp";
import { leerConversacionesTel, tel9De, type ConvTel } from "@/formularios/datos";
import { crearOferta, guardarLlamada, leerFivo, leerOfertas, leerRepescaCfg, leerVisibles, type FivoCita, type LlamadaCloser, type Oferta, type RepescaCfg, type Resultado, type Visibles } from "@/closer/datos";
import { aDia, checksAlta, CHECKS_ALTA, CON_PASO, SIN_CIERRE, deDia, esCierre, euros, faltas, fechaCorta, FRENOS, sinConfirmar, sinResultado, type CheckAlta } from "@/closer/logica";
import { ModalResultado } from "@/closer/ModalResultado";
import { BloqueRevision, llamadaHecha } from "@/closer/Revision";
import { cambiarCita, huecosParaMover, moverCita } from "../datos";
import { supabase } from "@/lib/supabase";
import { ESTADOS_SIMPLES, estadoSimple, tipoCita, tipoInfo } from "../tipos";
import { VerGrabacion } from "./VerGrabacion";
import { ESTADOS_ELEGIBLES, estadoDe as estadoVenta, origenDe, type Agenda, type Cita, type Persona } from "../logica";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const diaTxt = (d: string | Date) => cap(new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }));
const diaCorto = (d: string | Date) => cap(new Date(d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(".", ""));
const horaTxt = (d: string | Date) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const fechaHora = (d: string | Date) => `${diaTxt(d)}, ${horaTxt(d)}`;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Color con transparencia (fondo claro del estado marcado). */
export const tinte = (hex: string, a = 0.16) => { const n = parseInt(hex.replace("#", ""), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const TIPO_HIST: Record<string, string> = { reagendada: "Cambio de hora", cancelada: "Cancelada", cambio_closer: "Cambio de closer", contactada: "Contactada por el closer" };

/** Lo importante que falta de una llamada de venta (en rojo). Las demás (contratación, equipo, clientes…) no llevan resultado: no les falta nada. */
export const faltasLlamada = (c: Pick<Cita, "estado" | "inicio" | "fin" | "agenda_id">, agendas: Agenda[], grab?: Parameters<typeof tipoCita>[2]) =>
  tipoCita(c, agendas, grab) === "leads" ? faltas(c as Parameters<typeof faltas>[0]) : [];

/** La llamada con todo: lo de Calendarios y lo del closer (las dos cosas son la misma fila de mkt_citas). */
export type Llamada = Cita & LlamadaCloser;
/** Estados que se rellenan en el paso guiado (resultado, motivo, cierre y alta). */
const RESULTADOS_PASO = [...CON_PASO, "pendiente_reagenda"];
type Pendiente = { tipo: "estado"; estado: string } | { tipo: "mover"; inicio: string; equipo_id: string; fuera: boolean; motivo: string };

async function leerLlamada(id: string): Promise<Llamada> {
  const { data, error } = await supabase().from("mkt_citas").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  const x = data as Llamada;
  return { ...x, notas_closer: Array.isArray(x.notas_closer) ? x.notas_closer : [], respuestas: Array.isArray(x.respuestas) ? x.respuestas : [], motivos: x.motivos ?? [] };
}

export function FichaCita({ cita, agendas, equipo, onCerrar, onCambio }: {
  cita: Pick<Cita, "id" | "inicio" | "fin" | "estado" | "nombre">; agendas: Agenda[]; equipo: Persona[];
  onCerrar: () => void; onCambio: (c: Llamada) => void;
}) {
  const { sesion, editor, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const inicial = cita as Partial<Llamada> & Pick<Cita, "id" | "inicio" | "fin" | "estado" | "nombre">;
  const [c, setC] = useState<Llamada>({ notas_closer: [], respuestas: [], motivos: [], ...inicial } as Llamada);
  const [listo, setListo] = useState(false);
  const [vis, setVis] = useState<Visibles | null>(null);
  const [ofertas, setOfertas] = useState<Oferta[]>([]);
  const [cfg, setCfg] = useState<RepescaCfg>({ motivos: [], tipos: [], lanzamientos: {} });
  const [fivo, setFivo] = useState<FivoCita | null>(null);
  const [grabExtra, setGrabExtra] = useState<{ activacion: { ok?: boolean; motivo?: string } | null } | null>(null);
  const [pend, setPend] = useState<Pendiente | null>(null);
  const [paso, setPaso] = useState<{ inicial: Resultado | null } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [nota, setNota] = useState("");
  const [freno, setFreno] = useState(inicial.freno ?? "");
  const [chat, setChat] = useState(false);
  const [conv, setConv] = useState<ConvTel | null>(null);
  const [numeros, setNumeros] = useState<NumeroUso[]>([]);
  // Mover: closer elegido, horas libres de ese closer, día elegido y hora (o una hora fuera de su horario).
  const [mover, setMover] = useState(false);
  const [closer, setCloser] = useState(inicial.equipo_id ?? "");
  const [huecos, setHuecos] = useState<string[] | null>(null);
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("");
  const [fuera, setFuera] = useState(false);
  const [fueraFecha, setFueraFecha] = useState(iso(new Date(inicial.inicio)));
  const [fueraHora, setFueraHora] = useState(horaTxt(inicial.inicio));
  const [motivo, setMotivo] = useState("");

  // Datos completos de la llamada, quién puede cambiarla, ofertas y grabación.
  useEffect(() => {
    leerLlamada(inicial.id).then((x) => { setC(x); setFreno(x.freno ?? ""); setListo(true); }, (e) => { aviso("No se pudo leer la llamada: " + e.message); setListo(true); });
    leerVisibles(eid).then(setVis, () => setVis({ admin: false, yo: [], ids: [] }));
    leerOfertas(eid).then(setOfertas, () => {});
    leerRepescaCfg(eid).then(setCfg, () => {});
    leerFivo([inicial.id]).then((m) => setFivo(m.get(inicial.id) ?? null), () => {});
    supabase().from("mkt_grabaciones").select("activacion").eq("cita_id", inicial.id).maybeSingle().then(({ data }) => setGrabExtra(data as typeof grabExtra), () => {});
  }, [inicial.id, eid, aviso]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !chat && !paso && !pend) onCerrar(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar, chat, paso, pend]);
  useEffect(() => {
    if (!mover || !closer) return;
    let vivo = true;
    huecosParaMover(eid, c.id, closer).then((h) => { if (vivo) { setHuecos(h); setDia(h[0] ? iso(new Date(h[0])) : ""); setHora(""); } },
      (e) => { if (vivo) { setHuecos([]); aviso("No se pudieron leer las horas libres: " + e.message); } });
    return () => { vivo = false; setHuecos(null); };
  }, [mover, closer, c.id, eid, aviso]);

  const agenda = agendas.find((a) => a.id === c.agenda_id);
  const persona = (id: string | null | undefined) => equipo.find((p) => p.id === id);
  // Solo las de venta llevan resultado, cierre, freno y revisión; el resto está pendiente o realizada.
  const tipo = tipoCita(c, agendas, fivo), venta = tipo === "leads", infoTipo = tipoInfo(tipo);
  const estadoDe = (k: string): { k: string; t: string; color: string; ayuda: string } => (venta ? estadoVenta(k) : estadoSimple(k));
  const est = estadoDe(c.estado);
  const enlace = (agenda?.enlaces ?? []).find((e) => e.slug === c.enlace);
  const closers = equipo.filter((p) => p.activo && (p.roles.includes("closer") || p.id === c.equipo_id));
  const coaches = useMemo(() => [...new Set([...equipo.filter((p) => p.roles?.includes("coach")).map((p) => p.nombre), ...(c.coach ? [c.coach] : [])])].sort(), [equipo, c.coach]);
  const porDia = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const h of huecos ?? []) { const k = iso(new Date(h)); m.set(k, [...(m.get(k) ?? []), h]); }
    return m;
  }, [huecos]);
  const gestionar = c.token && typeof window !== "undefined" ? `${window.location.origin}/c/${c.token}` : null;
  // Puede rellenarla quien edita en la empresa o el closer de la llamada (y su responsable). Mover hora o closer: quien edita.
  const puede = editor || !!vis?.admin || (!!c.equipo_id && !!vis?.ids.includes(c.equipo_id));
  const admin = !!vis?.admin;
  const nombre = c.nombre || c.email || "Sin nombre";
  const oferta = ofertas.find((o) => o.id === c.oferta_id) ?? null;
  const ch = checksAlta(c);
  const r = fivo?.resumen;
  const falta = faltasLlamada(c, agendas, fivo);

  const aplicar = (n: Llamada) => { const x = { ...c, ...n, notas_closer: Array.isArray(n.notas_closer) ? n.notas_closer : c.notas_closer }; setC(x); onCambio(x); return x; };
  const guardar = useCallback(async (cambios: Record<string, unknown>) => {
    try { aplicar(await guardarLlamada(c.id, cambios) as Llamada); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); throw e; }
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps

  const elegirEstado = (k: string) => {
    if (venta && CON_PASO.includes(k)) return setPaso({ inicial: k as Resultado });
    setPend({ tipo: "estado", estado: k });
  };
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
        // Quien edita sin ser closer de la llamada también puede: la rpc lo permite a los editores; si no, se guarda directo.
        try { await guardar({ estado: pend.estado, ...(pend.estado !== "en_fup" ? { fup_at: "" } : {}) }); }
        catch { await cambiarCita(c.id, { estado: pend.estado }); aplicar({ ...c, estado: pend.estado }); }
        aviso(`Estado: ${estadoDe(pend.estado).t}`);
      } else {
        await moverCita(eid, c.id, { inicio: pend.inicio, equipo_id: pend.equipo_id, fuera: pend.fuera, motivo: pend.motivo || undefined });
        aplicar(await leerLlamada(c.id)); setMover(false); setMotivo("");
        aviso("Llamada cambiada");
      }
      setPend(null);
    } catch (e) { aviso("No se pudo cambiar: " + (e as Error).message); }
    setGuardando(false);
  };
  const anadirNota = async () => {
    if (!nota.trim()) return;
    setGuardando(true);
    try { await guardar({ nota_nueva: nota.trim() }); setNota(""); } catch { /* ya avisado */ } finally { setGuardando(false); }
  };
  const guardarFreno = () => { if ((c.freno ?? "") !== freno) guardar({ freno }).catch(() => {}); };
  const tocarCheck = (k: CheckAlta) => {
    if (k === "pago") guardar({ pago_ok: !c.pago_ok }).catch(() => {});
    if (k === "grupo") guardar({ grupo_wa: !c.grupo_wa }).catch(() => {});
  };
  const abrirChat = () => {
    setChat(true);
    leerConversacionesTel(eid, [c.telefono]).then((m) => setConv(m.get(tel9De(c.telefono) ?? "") ?? null), () => {});
    if (!numeros.length) leerNumerosUso(eid).then(setNumeros, () => {});
  };
  const filtroNum = useMemo(() => {
    const cl = numeros.filter((n) => n.uso === "closer");
    const suyos = cl.filter((n) => n.equipo_id === c.equipo_id);
    return { solo: (suyos.length ? suyos : cl).map((n) => n.numero) };
  }, [numeros, c.equipo_id]);

  // Texto de la confirmación.
  const resumen = !pend ? null : pend.tipo === "estado" ? (
    <>¿Cambiar el estado de <b>{est.t}</b> a <b style={{ color: estadoDe(pend.estado).color }}>{estadoDe(pend.estado).t}</b>?
      {pend.estado === "cancelada" && <span className="fc-nota">Se avisará según los avisos del calendario y la llamada saldrá tachada en Google Calendar.</span>}
      {venta && pend.estado === "pendiente_reagenda" && <span className="fc-nota">Deja de ocupar la agenda y no recibe recordatorios. Cuando le pongas hora nueva (aquí o el lead con su enlace) vuelve a «Sin contactar». Mientras tanto, en las métricas cuenta como cancelada.</span>}
      {pend.estado === "no_asiste" && <span className="fc-nota">Se mandará el aviso de «No se presenta» si está activo en el calendario.</span>}</>
  ) : (
    <>¿Mover la llamada?
      <span className="fc-cambio"><s>{fechaHora(c.inicio)} · {persona(c.equipo_id)?.nombre ?? "sin closer"}</s></span>
      <span className="fc-cambio"><b>{fechaHora(pend.inicio)} · {persona(pend.equipo_id)?.nombre ?? "—"}</b></span>
      {pend.fuera && <span className="fc-nota">⚠️ Fuera del horario libre del closer: revisa que pueda.</span>}
      {pend.inicio !== new Date(c.inicio).toISOString() && <span className="fc-nota">Se avisará al lead de la nueva hora (según los avisos del calendario) y se moverá el evento de Google.</span>}
      {pend.equipo_id !== c.equipo_id && <span className="fc-nota">El evento pasa al Google Calendar del nuevo closer.</span>}</>
  );

  // La grabación: en las de venta va con lo del lead; en las demás es lo primero que se busca y va arriba.
  const grabacion = (
          <section className="vl-sec">
            <h3>🎥 Grabación de la llamada<span className="sp" />{fivo && <Link href={`/llamadas/grabacion/${fivo.id}`} target="_blank" className="btn mini">Ver vídeo y transcripción ↗</Link>}</h3>
            {!fivo ? <p className="meta">Esta llamada no tiene grabación.</p>
              : !r?.resumen ? <p className="meta">{fivo.estado === "lista" ? "La grabación está, pero aún no tiene resumen." : fivo.estado === "programada" ? "Se grabará sola." : fivo.estado === "sin_grabacion" ? "No hay grabación." : "Recogiendo la grabación…"}
                {fivo.estado === "programada" && grabExtra?.activacion?.ok === false && <span className="err"> ⚠ No se grabará: {grabExtra.activacion.motivo}</span>}</p>
              : <>
                <div className="cl-fivo-cab">
                  {r.resultado && <b>{r.resultado}</b>}
                  {r.temperatura && TEMPERATURA[r.temperatura] && <span className="cl-pill" style={{ color: TEMPERATURA[r.temperatura].c }}>{TEMPERATURA[r.temperatura].t}</span>}
                  {fivo.analisis?.max ? <span className="cl-pill">Puntuación {Math.round(fivo.analisis.total)}/{fivo.analisis.max}</span> : null}
                  {fivo.duracion_s ? <span className="cl-pill">{Math.round(fivo.duracion_s / 60)} min</span> : null}
                </div>
                <p>{r.resumen}</p>
                {!!r.objeciones?.length && <><h4>Objeciones</h4><ul>{r.objeciones.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
                {!!r.siguientes?.length && <><h4>Siguientes pasos</h4><ul>{r.siguientes.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
                {r.nota && <><h4>Feedback</h4><p>{r.nota}</p></>}
                {!!fivo.analisis?.criterios?.length && <><h4>Feedback por criterio</h4><ul>{fivo.analisis.criterios.map((k) => <li key={k.id}><b>{k.nombre}</b> {k.puntos}/{k.max}: {k.porque}</li>)}</ul></>}
              </>}
          </section>
  );

  return (
    <div className="vl-fondo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="vl" role="dialog" aria-modal="true" aria-label={"Llamada con " + nombre}>
        <header className="vl-cab">
          <div className="vl-tit">
            <i style={{ background: agenda?.color ?? "#f9b900" }} />
            <div>
              <h2 style={{ textDecoration: c.estado === "cancelada" ? "line-through" : undefined }}>{nombre}</h2>
              <p>{diaTxt(c.inicio)} · {horaTxt(c.inicio)} – {horaTxt(c.fin)}{agenda ? ` · ${agenda.nombre}` : ""}</p>
            </div>
            <button type="button" className="vl-x" aria-label="Cerrar" onClick={onCerrar}>×</button>
          </div>
          <div className="vl-acc">
            <span className="vl-estado" style={{ background: tinte(est.color), color: est.color, borderColor: est.color }}><i style={{ background: est.color }} />{est.t}</span>
            <span className="pill gc-tipo-pill" style={{ "--tc": infoTipo.color } as React.CSSProperties}>{infoTipo.i} {infoTipo.t}</span>
            {venta && sinConfirmar(c) && <span className="cl-sin-conf">Sin confirmar por el setter</span>}
            {falta.map((f) => <span key={f.k} className="cl-falta">{f.t}</span>)}
            <span className="sp" />
            <VerGrabacion g={fivo} className="btn mini primary" />
            {c.telefono && <button type="button" className="btn mini frm-wa" onClick={abrirChat}>💬 WhatsApp</button>}
            {c.meet_url && <a className="btn mini" href={c.meet_url} target="_blank" rel="noreferrer">{/zoom\.us/.test(c.meet_url) ? "Zoom ↗" : "Meet ↗"}</a>}
            {editor && !mover && <button type="button" className="btn mini" disabled={!!pend} onClick={() => { setMover(true); setCloser(c.equipo_id ?? closers[0]?.id ?? ""); }}>📅 Cambiar hora / closer</button>}
            {c.persona_id && <Link href={`/crm/persona/${c.persona_id}`} className="btn mini ghost" target="_blank">Abrir en el CRM ↗</Link>}
          </div>
        </header>

        <div className="vl-cuerpo">
          {pend && (
            <div className="fc-conf" role="alertdialog">
              <p>{resumen}</p>
              <div className="bar">
                <button type="button" className="btn primary" disabled={guardando} onClick={confirmar}>{guardando ? "Guardando…" : "Sí, cambiar"}</button>
                <button type="button" className="btn" disabled={guardando} onClick={() => setPend(null)}>No</button>
              </div>
            </div>
          )}

          {mover && (
            <section className="vl-sec">
              <h3>Cambiar fecha u hora / closer</h3>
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
            </section>
          )}

          {/* ── Lo que se rellena ── */}
          <section className="vl-sec">
            <h3>Estado de la llamada</h3>
            {!venta && puede ? (
              <div className="fc-estados">
                {ESTADOS_SIMPLES.map((e) => {
                  const on = e.k === estadoSimple(c.estado).k;
                  return (
                    <button key={e.k} type="button" className={"fc-est" + (on ? " on" : "")} disabled={on || !!pend || !listo} title={e.ayuda}
                      style={on ? { background: tinte(e.color, 0.22), borderColor: e.color, color: e.color } : undefined} onClick={() => elegirEstado(e.guarda)}>
                      <i style={{ background: e.color }} /><span style={{ textDecoration: e.k === "s_cancelada" ? "line-through" : undefined }}>{e.t}</span>{on && " ✓"}
                    </button>
                  );
                })}
              </div>
            ) : puede ? (
              <div className="fc-estados">
                {(ESTADOS_ELEGIBLES.some((x) => x.k === c.estado) ? ESTADOS_ELEGIBLES : [...ESTADOS_ELEGIBLES, est]).map((e) => {
                  const on = e.k === c.estado;
                  return (
                    <button key={e.k} type="button" className={"fc-est" + (on ? " on" : "")} disabled={(on && !CON_PASO.includes(e.k)) || !!pend || !listo} title={e.ayuda}
                      style={on ? { background: tinte(e.color, 0.22), borderColor: e.color, color: e.color } : undefined}
                      onClick={() => elegirEstado(e.k)}>
                      <i style={{ background: e.color }} /><span style={{ textDecoration: e.k === "cancelada" ? "line-through" : undefined }}>{e.t}</span>{on && " ✓"}
                    </button>
                  );
                })}
              </div>
            ) : <p className="meta">{est.t}{est.ayuda ? ` · ${est.ayuda}` : ""}</p>}
            {/* Igual que en Prellamadas: poner día de follow-up pasa la llamada a «En follow-up» (si no es ya una venta). */}
            {venta && <div className="vl-rellenar">
              {puede && <button type="button" className={"btn mini" + (sinResultado(c.estado) && new Date(c.inicio) < new Date() ? " primary" : "")} disabled={!listo || !!pend}
                onClick={() => setPaso({ inicial: sinResultado(c.estado) || !RESULTADOS_PASO.includes(c.estado) ? null : c.estado as Resultado })}>
                {sinResultado(c.estado) || !RESULTADOS_PASO.includes(c.estado) ? "📝 Rellenar resultado y datos" : "📝 Editar resultado y datos"}</button>}
              <label className="vl-fila">Día del follow-up
                <input type="date" className="cl-input" value={aDia(c.fup_at)} disabled={!puede || !listo} onChange={(e) => {
                  const v = e.target.value;
                  guardar({ fup_at: deDia(v), ...(v && !esCierre(c) && c.estado !== "en_fup" ? { estado: "en_fup" } : {}) }).catch(() => {});
                }} /></label>
            </div>}
            {venta && SIN_CIERRE.includes(c.estado) && c.resultado_motivo && <p className="cl-linea">{c.estado === "no_cerrada" ? "No compra" : "Motivo"}: <b>{c.resultado_motivo}</b>
              {puede && <button type="button" className="fc-link vl-cambiar" onClick={() => setPaso({ inicial: c.estado as Resultado })}>Cambiar</button>}</p>}
            {venta && (cfg.tipos.length > 0 || c.tipo_lead) && <label className="vl-fila">Tipo de lead
              <select className="cl-input vl-tipo" value={c.tipo_lead ?? ""} disabled={!puede} onChange={(e) => guardar({ tipo_lead: e.target.value }).catch(() => {})}>
                <option value="">— Sin tipo —</option>
                {[...cfg.tipos, ...(c.tipo_lead && !cfg.tipos.includes(c.tipo_lead) ? [c.tipo_lead] : [])].map((t) => <option key={t}>{t}</option>)}
              </select>{c.tipo_lead && cfg.lanzamientos[c.tipo_lead] && <span className="meta">→ se le repescará en <b>{cfg.lanzamientos[c.tipo_lead]}</b></span>}</label>}
          </section>

          {!venta && grabacion}

          {venta && esCierre(c) && <section className="vl-sec">
            <h3>Cierre y alta<span className="sp" />{puede && <button type="button" className="btn mini" onClick={() => setPaso({ inicial: c.estado as Resultado })}>Editar datos del cierre</button>}</h3>
            <dl className="fc-dl vl-dl3">
              <div><dt>Oferta</dt><dd>{oferta?.nombre ?? "—"}</dd></div>
              <div><dt>Pago</dt><dd>{c.pago_metodo ?? "—"}</dd></div>
              <div><dt>Contratado</dt><dd>{euros(c.contratado)}</dd></div>
              <div><dt>Recolectado</dt><dd>{euros(c.recolectado)}</dd></div>
              <div><dt>Comisión estimada</dt><dd>{euros(c.comision)}</dd></div>
              <div><dt>Inicio</dt><dd>{c.inicio_programa ? fechaCorta(c.inicio_programa) : "—"}</dd></div>
              <div><dt>Coach</dt><dd>{c.coach || "—"}</dd></div>
            </dl>
            <div className="cl-semaforo grande">{CHECKS_ALTA.map((k) => admin && (k.k === "pago" || k.k === "grupo")
              ? <button key={k.k} type="button" className={ch[k.k] ? "ok" : "no"} onClick={() => tocarCheck(k.k)} title={k.auto + ". Como admin puedes marcarlo a mano."}>{ch[k.k] ? "✓" : "○"} {k.t}</button>
              : <span key={k.k} className={ch[k.k] ? "ok" : "no"} title={k.auto}>{ch[k.k] ? "✓" : "○"} {k.t}</span>)}</div>
            {c.notas_coach && <p className="cl-nota-coach"><b>Notas para el coach:</b> {c.notas_coach}</p>}
          </section>}

          <div className={venta ? "vl-dos" : undefined}>
            {venta && <section className="vl-sec">
              <h3>Freno real</h3>
              <input className="cl-input" list="vl-frenos" value={freno} disabled={!puede} onChange={(e) => setFreno(e.target.value)} onBlur={guardarFreno} placeholder="Lo que de verdad le frena (no lo que dice)" />
              <datalist id="vl-frenos">{FRENOS.map((f) => <option key={f} value={f} />)}</datalist>
            </section>}
            <section className="vl-sec">
              <h3>Notas de la llamada</h3>
              {puede && <div className="cl-nueva-nota">
                <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Escribe una nota…" />
                <button type="button" className="btn mini primary" onClick={anadirNota} disabled={guardando || !nota.trim()}>Añadir</button>
              </div>}
              {!c.notas_closer.length ? <p className="meta">Aún no hay notas.</p> : (
                <ul className="cl-notas">{[...c.notas_closer].reverse().map((n, i) => (
                  <li key={i}><small>{fechaHora(n.t)}{n.quien ? " · " + n.quien : ""}</small><p>{n.texto}</p></li>
                ))}</ul>
              )}
            </section>
          </div>

          {venta && <BloqueRevision citaId={c.id} hecha={llamadaHecha(c.estado)} grabacionId={fivo?.id ?? null} nombre={nombre} onCambio={() => onCambio(c)} />}

          {/* ── Todo lo del lead ── */}
          <h2 className="vl-sep">Todo sobre {c.nombre || (venta ? "el lead" : "la llamada")}</h2>

          {venta && grabacion}

          <section className="vl-sec">
            <h3>Llamada y contacto</h3>
            <dl className="fc-dl vl-dl3">
              <div><dt>{venta ? "Closer" : "Quién la lleva"}</dt><dd>{persona(c.equipo_id)?.nombre ?? "—"}</dd></div>
              {venta && <div><dt>Setter</dt><dd>{c.setter || "—"}</dd></div>}
              <div><dt>Calendario</dt><dd>{agenda?.nombre ?? "—"}{enlace ? ` · ${enlace.nombre}` : ""}</dd></div>
              <div><dt>Teléfono</dt><dd>{c.telefono ? <a href={`https://wa.me/${c.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{c.telefono}</a> : "—"}</dd></div>
              <div><dt>Email</dt><dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "—"}</dd></div>
              {c.instagram && <div><dt>Instagram</dt><dd><a href={`https://instagram.com/${c.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer">@{c.instagram.replace(/^@/, "")}</a></dd></div>}
              {c.momento && <div><dt>Momento del embudo</dt><dd>📍 {c.momento}</dd></div>}
              {(c.nota_lead != null || c.nota_frase) && <div><dt>Nota de lead</dt><dd>{c.nota_lead != null && <b>{String(c.nota_lead).replace(".", ",")}/10 </b>}<span className="meta">{c.nota_frase}</span></dd></div>}
              {venta && <div><dt>Cualifica</dt><dd>{c.cualifica === false ? <span className="err">No: {c.motivos.join(" · ")}</span> : c.cualifica ? "Sí" : "—"}</dd></div>}
              {c.zona && <div><dt>Zona del lead</dt><dd>{c.zona.replace(/_/g, " ")}</dd></div>}
              {gestionar && <div><dt>Enlace del lead</dt><dd><button type="button" className="fc-link" onClick={() => { navigator.clipboard?.writeText(gestionar); aviso("Enlace copiado"); }}>Copiar enlace para cambiar o cancelar</button></dd></div>}
            </dl>
          </section>

          {c.respuestas.some((x) => x.valor && x.valor.length) && (
            <section className="vl-sec">
              <h3>📝 Formulario</h3>
              <dl className="fc-dl vl-form">{c.respuestas.filter((x) => x.valor && x.valor.length).map((x) => <div key={x.id}><dt>{x.titulo}</dt><dd>{Array.isArray(x.valor) ? x.valor.join(", ") : x.valor}</dd></div>)}</dl>
            </section>
          )}

          <div className="vl-dos">
            <section className="vl-sec">
              <h3>Origen</h3>
              {origenDe(c.atribucion ?? {}).length ? <dl className="fc-dl">{origenDe(c.atribucion ?? {}).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="meta">Sin datos de origen en el enlace.</p>}
              {c.atribucion_setter && (() => {
                const at = c.atribucion_setter!, quien = at.a ?? at.pagos?.map((p) => p.setter) ?? [];
                return <><h4>Atribución · {at.tipo === "ia" ? "🤖 IA" : at.tipo === "repartida" ? "👥 Repartida" : "🙋 Setter"}</h4>
                  <p>{quien.length ? quien.join(" · ") : "Sin atribuir (revisa el porqué)."}</p>
                  <ul className="meta">{at.porque.map((t, i) => <li key={i}>{t}</li>)}</ul></>;
              })()}
            </section>
            <section className="vl-sec">
              <h3>Historial de la llamada</h3>
              <ul className="fc-hist">
                {c.created_at && <li><b>Reservada</b> · {fechaHora(c.created_at)}</li>}
                {(c.historial ?? []).map((h, i) => (
                  <li key={i}><b>{TIPO_HIST[h.tipo] ?? h.tipo}</b> · {fechaHora(h.t)} · {h.por === "lead" ? "por el lead" : `por el equipo${h.quien ? ` (${h.quien})` : ""}`}
                    {h.antes && h.tipo !== "cancelada" && <> · antes {fechaHora(h.antes)}</>}
                    {h.closer_antes && <> · antes con {persona(h.closer_antes)?.nombre ?? "otro closer"}</>}
                    {h.motivo && <div className="meta">Motivo: {h.motivo}</div>}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {c.persona_id
            ? <div className="vl-crm"><Suspense fallback={<p className="meta">Cargando su ficha…</p>}><Ficha id={c.persona_id} incrustada /></Suspense></div>
            : listo && <p className="meta">Esta llamada no está unida a una persona del CRM: no hay más historial.</p>}
        </div>
      </div>

      {paso && <ModalResultado llamada={c} ofertas={ofertas} coaches={coaches} cfg={cfg} onCrearOferta={admin ? async (o) => { const n = await crearOferta(eid, { ...o, orden: ofertas.length }); setOfertas((x) => [...x, n]); return n; } : undefined} inicial={paso.inicial} otros={sinResultado(c.estado) || !paso.inicial}
        titulo={paso.inicial ? undefined : "¿Cómo fue la llamada?"} onCerrar={() => setPaso(null)}
        onGuardar={async (cambios) => { await guardar(cambios); setPaso(null); }} />}
      {chat && c.telefono && <ChatWhatsApp empresa={eid} telefono={c.telefono} nombre={c.nombre} conv={conv} uso="closer" filtroNum={numeros.length ? filtroNum : undefined} verSetter reunion={c} onCerrar={() => setChat(false)} />}
    </div>
  );
}
