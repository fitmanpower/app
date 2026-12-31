"use client";
// Ventana de una llamada: la misma en Calendarios (semana, lista, pipeline) y en Llamadas de venta.
// Arriba, quién es, cuándo es y lo que se hace (WhatsApp, entrar, reagendar). En «Resumen», a la izquierda lo que se rellena (estado, follow-up, notas,
// cierre) y a la derecha lo que hay que saber del lead (contacto y formulario). El resto, en pestañas: grabación, origen, compras e historial.
// Cada cambio de estado pide confirmación; los que piden datos (cerrada, reserva, follow-up, no cerrada) abren el paso guiado.
import { filtroCloser } from "@/configuracion/numeros-wa";
import "@/crm/crm.css";
import "@/formularios/vistas/panel.css";
import "@/closer/closer.css";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { Ficha, type ParteFicha } from "@/crm/vistas/Ficha";
import { TEMPERATURA } from "@/crm/grabaciones";
import { leerNumerosUso, type NumeroUso } from "@/crm/datos";
import ChatWhatsApp from "@/formularios/vistas/ChatWhatsApp";
import { leerConversacionesTel, tel9De, type ConvTel } from "@/formularios/datos";
import { guardarLlamada, leerFivo, leerOfertas, leerRepescaCfg, leerVisibles, type FivoCita, type Oferta, type RepescaCfg, type Resultado, type Visibles } from "@/closer/datos";
import { aDia, checksAlta, CHECKS_ALTA, CON_DIA, CON_MOTIVO, CON_PASO, deDia, esCierre, euros, faltas, fechaCorta, sinConfirmar, sinResultado, type CheckAlta } from "@/closer/logica";
import { ModalResultado } from "@/closer/ModalResultado";
import { ApuntarPago } from "@/closer/ApuntarPago";
import { EnMarcha } from "@/productos/onboarding/EnMarcha";
import "@/productos/productos.css";
import { BloqueRevision, llamadaHecha } from "@/closer/Revision";
import { cambiarCita } from "../datos";
import { leerLlamada, type Llamada } from "../llamada";
import { supabase } from "@/lib/supabase";
import { ESTADOS_SIMPLES, estadoSimple, tipoCita, tipoInfo } from "../tipos";
import { VerGrabacion } from "./VerGrabacion";
import { EnlaceReunion } from "./EnlaceReunion";
import { Reagendar } from "./Reagendar";
import { ESTADOS_ELEGIBLES, estadoDe as estadoVenta, HECHAS, origenDe, POR_REAGENDAR, REAGENDABLES, type Agenda, type Cita, type Persona } from "../logica";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const diaTxt = (d: string | Date) => cap(new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }));
const horaTxt = (d: string | Date) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const fechaHora = (d: string | Date) => `${diaTxt(d)}, ${horaTxt(d)}`;
/** Color con transparencia (fondo claro del estado marcado). */
export const tinte = (hex: string, a = 0.16) => { const n = parseInt(hex.replace("#", ""), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const TIPO_HIST: Record<string, string> = { reagendada: "Reagendada", cancelada: "Cancelada", cambio_closer: "Cambio de closer", contactada: "Contactada por el closer" };

/** Lo importante que falta de una llamada de venta (en rojo). Las demás (contratación, equipo, clientes…) no llevan resultado: no les falta nada. */
export const faltasLlamada = (c: Pick<Cita, "estado" | "inicio" | "fin" | "agenda_id">, agendas: Agenda[], grab?: Parameters<typeof tipoCita>[2]) =>
  tipoCita(c, agendas, grab) === "leads" ? faltas(c as Parameters<typeof faltas>[0]) : [];

/** Estados que solo se ponen cuando la llamada ya ha pasado (o tenía que haber pasado). */
const despues = (k: string) => k === "no_asiste" || HECHAS.includes(k);
type Pestana = "resumen" | "grabacion" | ParteFicha;

export function FichaCita({ cita, agendas, equipo, pestana = "resumen", reagendar = null, onCerrar, onCambio }: {
  /** Pestaña en la que se abre. */ pestana?: Pestana;
  /** Se abre con la ventana de reagendar ya delante. */ reagendar?: "hora" | "luego" | null;
  cita: Pick<Cita, "id" | "inicio" | "fin" | "estado" | "nombre">; agendas: Agenda[]; equipo: Persona[];
  onCerrar: () => void; onCambio: (c: Llamada) => void;
}) {
  const { sesion, edita, aviso } = useMarketing(), editor = edita("calendarios");
  const eid = sesion.empresaId;
  const inicial = cita as Partial<Llamada> & Pick<Cita, "id" | "inicio" | "fin" | "estado" | "nombre">;
  const [c, setC] = useState<Llamada>({ notas_closer: [], respuestas: [], motivos: [], ...inicial } as Llamada);
  const [listo, setListo] = useState(false);
  const [vis, setVis] = useState<Visibles | null>(null);
  const [ofertas, setOfertas] = useState<Oferta[]>([]);
  const [cfg, setCfg] = useState<RepescaCfg>({ motivos: [], tipos: [], lanzamientos: {} });
  const [fivo, setFivo] = useState<FivoCita | null>(null);
  const [grabExtra, setGrabExtra] = useState<{ activacion: { ok?: boolean; motivo?: string } | null } | null>(null);
  /** Estado elegido, a falta de confirmar. */ const [pend, setPend] = useState<string | null>(null);
  const [paso, setPaso] = useState<{ inicial: Resultado | null; fup?: string } | null>(null);
  const [pagando, setPagando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [nota, setNota] = useState("");
  const [chat, setChat] = useState(false);
  const [conv, setConv] = useState<ConvTel | null>(null);
  const [numeros, setNumeros] = useState<NumeroUso[]>([]);
  const [chatTexto, setChatTexto] = useState("");
  const [reag, setReag] = useState<"hora" | "luego" | null>(reagendar);
  const [tab, setTab] = useState<Pestana>(pestana);
  // La ficha del CRM se carga al entrar en una de sus pestañas y ya se queda.
  const [parte, setParte] = useState<ParteFicha | null>(null);
  const irA = (t: Pestana) => { setTab(t); if (t !== "resumen" && t !== "grabacion") setParte(t); };

  // Datos completos de la llamada, quién puede cambiarla, ofertas y grabación.
  useEffect(() => {
    leerLlamada(inicial.id).then((x) => { setC(x); setListo(true); }, (e) => { aviso("No se pudo leer la llamada: " + e.message); setListo(true); });
    leerVisibles(eid).then(setVis, () => setVis({ admin: false, yo: [], ids: [] }));
    leerOfertas(eid).then(setOfertas, () => {});
    leerRepescaCfg(eid).then(setCfg, () => {});
    leerFivo([inicial.id]).then((m) => setFivo(m.get(inicial.id) ?? null), () => {});
    supabase().from("mkt_grabaciones").select("activacion").eq("cita_id", inicial.id).maybeSingle().then(({ data }) => setGrabExtra(data as typeof grabExtra), () => {});
  }, [inicial.id, eid, aviso]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !chat && !paso && !pend && !reag && !pagando) onCerrar(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar, chat, paso, pend, reag, pagando]);
  const agenda = agendas.find((a) => a.id === c.agenda_id);
  const persona = (id: string | null | undefined) => equipo.find((p) => p.id === id);
  // Solo las de venta llevan resultado, cierre y revisión; el resto está pendiente o realizada.
  const tipo = tipoCita(c, agendas, fivo), venta = tipo === "leads", infoTipo = tipoInfo(tipo);
  const estadoDe = (k: string): { k: string; t: string; color: string; ayuda: string } => (venta ? estadoVenta(k) : estadoSimple(k));
  const est = estadoDe(c.estado);
  const enlace = (agenda?.enlaces ?? []).find((e) => e.slug === c.enlace);
  const coaches = useMemo(() => [...new Set([...equipo.filter((p) => p.roles?.includes("coach")).map((p) => p.nombre), ...(c.coach ? [c.coach] : [])])].sort(), [equipo, c.coach]);
  // Puede rellenarla quien edita en la empresa o el closer de la llamada (y su responsable). Reagendarla, los mismos.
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

  // Los pagos y el grupo los apunta la base de datos en la llamada: se vuelve a leer.
  const releer = () => { leerLlamada(c.id).then((x) => { setC(x); onCambio(x); }, () => {}); };
  const elegirEstado = (k: string) => {
    if (venta && k === POR_REAGENDAR) return setReag("luego");
    if (venta && CON_PASO.includes(k)) return setPaso({ inicial: k as Resultado });
    setPend(k);
  };
  const confirmar = async () => {
    if (!pend) return;
    setGuardando(true);
    try {
      // Quien edita sin ser closer de la llamada también puede: la rpc lo permite a los editores; si no, se guarda directo.
      try { await guardar({ estado: pend, ...(!CON_DIA.includes(pend) ? { fup_at: "" } : {}) }); }
      catch { await cambiarCita(c.id, { estado: pend }); aplicar({ ...c, estado: pend }); }
      aviso(`Estado: ${estadoDe(pend).t}`);
      setPend(null);
    } catch (e) { aviso("No se pudo cambiar: " + (e as Error).message); }
    setGuardando(false);
  };
  const anadirNota = async () => {
    if (!nota.trim()) return;
    setGuardando(true);
    try { await guardar({ nota_nueva: nota.trim() }); setNota(""); } catch { /* ya avisado */ } finally { setGuardando(false); }
  };
  const tocarCheck = (k: CheckAlta) => {
    if (k === "pago") guardar({ pago_ok: !c.pago_ok }).catch(() => {});
    if (k === "grupo") guardar({ grupo_wa: !c.grupo_wa }).catch(() => {});
  };
  const abrirChat = (texto = "") => {
    setChatTexto(texto); setChat(true);
    leerConversacionesTel(eid, [c.telefono]).then((m) => setConv(m.get(tel9De(c.telefono) ?? "") ?? null), () => {});
    if (!numeros.length) leerNumerosUso(eid).then(setNumeros, () => {});
  };
  const filtroNum = useMemo(() => filtroCloser(numeros, c.equipo_id), [numeros, c.equipo_id]);

  // La grabación: en las de venta tiene su pestaña; en las demás es lo primero que se busca y va en el resumen.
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

  // Lo que se hace con el estado: una llamada pasada sin resultado pide ponerlo; una con resultado se puede editar.
  const conResultado = !sinResultado(c.estado) && CON_PASO.includes(c.estado) && c.estado !== POR_REAGENDAR;
  const pasada = new Date(c.fin || c.inicio) < new Date();
  const hayGrab = venta && (!!fivo || HECHAS.includes(c.estado));
  const PESTANAS: [Pestana, string][] = [["resumen", "Resumen"], ...(hayGrab ? [["grabacion", "Grabación"]] as [Pestana, string][] : []),
    ["origen", "Origen"], ...(c.persona_id ? [["compras", "Compras"]] as [Pestana, string][] : []), ["historial", "Historial"]];
  const ig = c.instagram?.replace(/^@/, "");
  const origen = origenDe(c.atribucion ?? {});
  const respuestas = c.respuestas.filter((x) => x.valor && x.valor.length);

  return (
    <div className="vl-fondo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="vl" role="dialog" aria-modal="true" aria-label={"Llamada con " + nombre}>
        <header className="vl-cab">
          <div className="vl-tit">
            <i style={{ background: agenda?.color ?? "#f9b900" }} />
            <div>
              <h2 style={{ textDecoration: c.estado === "cancelada" ? "line-through" : undefined }}>{nombre}</h2>
              <p>{diaTxt(c.inicio)} · {horaTxt(c.inicio)} – {horaTxt(c.fin)}{persona(c.equipo_id) ? ` · ${persona(c.equipo_id)!.nombre}` : ""}</p>
            </div>
            <button type="button" className="vl-x" aria-label="Cerrar" onClick={onCerrar}>×</button>
          </div>
          {(!venta || sinConfirmar(c) || falta.length > 0) && <div className="vl-avisos">
            {!venta && <span className="pill gc-tipo-pill" style={{ "--tc": infoTipo.color } as React.CSSProperties}>{infoTipo.i} {infoTipo.t}</span>}
            {venta && sinConfirmar(c) && <span className="cl-sin-conf">Sin confirmar por el setter</span>}
            {falta.map((f) => <span key={f.k} className="cl-falta">{f.t}</span>)}
          </div>}
          <div className="vl-acc">
            {c.telefono ? <button type="button" className="btn frm-wa" onClick={() => abrirChat()}>💬 WhatsApp</button>
              : c.persona_id && <Link href={`/conversaciones?p=${c.persona_id}`} className="btn" target="_blank">💬 Conversación ↗</Link>}
            <EnlaceReunion cita={c} />
            {puede && listo && REAGENDABLES.includes(c.estado) && <button type="button" className="btn" onClick={() => setReag("hora")}>📅 Reagendar</button>}
            <VerGrabacion g={fivo} className="btn" />
          </div>
          <div className="vl-tabs" role="tablist" aria-label="Qué ver">
            {PESTANAS.map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => irA(k)}>{t}</button>)}
          </div>
        </header>

        <div className="vl-cuerpo">
          {pend && (
            <div className="fc-conf" role="alertdialog">
              <p>¿Cambiar el estado a <b style={{ color: estadoDe(pend).color }}>{estadoDe(pend).t}</b>?
                {pend === "cancelada" && <span className="fc-nota">Se avisará según los avisos del calendario y la llamada saldrá tachada en Google Calendar.</span>}
                {pend === "no_asiste" && <span className="fc-nota">Se mandará el aviso de «No se presenta» si está activo en el calendario.</span>}</p>
              <div className="bar">
                <button type="button" className="btn primary" disabled={guardando} onClick={confirmar}>{guardando ? "Guardando…" : "Sí, cambiar"}</button>
                <button type="button" className="btn" disabled={guardando} onClick={() => setPend(null)}>No</button>
              </div>
            </div>
          )}

          {tab === "resumen" && <div className="vl-res">
            {/* ── Lo que se rellena ── */}
            <div className="vl-col">
              <section className="vl-sec">
                <h3>La llamada</h3>
                {venta ? <div className="vl-campos">
                  <label>Estado
                    <select className="cl-input vl-est" value={c.estado} disabled={!puede || !listo || !!pend} style={{ background: tinte(est.color), borderColor: est.color, color: est.color }} onChange={(e) => elegirEstado(e.target.value)}>
                      {!ESTADOS_ELEGIBLES.some((x) => x.k === c.estado) && <option value={c.estado}>{est.t}</option>}
                      <optgroup label="Antes de la llamada">{ESTADOS_ELEGIBLES.filter((e) => !despues(e.k)).map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}</optgroup>
                      <optgroup label="Después de la llamada">{ESTADOS_ELEGIBLES.filter((e) => despues(e.k)).map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}</optgroup>
                    </select></label>
                  {/* Poner día de follow-up a una llamada que no está en follow-up abre el paso (pide qué queda). */}
                  <label>Día del follow-up
                    <input type="date" className="cl-input" value={aDia(c.fup_at)} disabled={!puede || !listo} onChange={(e) => {
                      const v = e.target.value;
                      if (v && !esCierre(c) && !CON_DIA.includes(c.estado)) return setPaso({ inicial: "en_fup", fup: v });
                      guardar({ fup_at: deDia(v) }).catch(() => {});
                    }} /></label>
                  {(HECHAS.includes(c.estado) || c.tipo_lead) && !esCierre(c) && (cfg.tipos.length > 0 || c.tipo_lead) && <label className="vl-ancho">Tipo de lead
                    <select className="cl-input" value={c.tipo_lead ?? ""} disabled={!puede} onChange={(e) => guardar({ tipo_lead: e.target.value }).catch(() => {})}>
                      <option value="">— Sin tipo —</option>
                      {[...cfg.tipos, ...(c.tipo_lead && !cfg.tipos.includes(c.tipo_lead) ? [c.tipo_lead] : [])].map((t) => <option key={t}>{t}</option>)}
                    </select>{c.tipo_lead && cfg.lanzamientos[c.tipo_lead] && <span className="meta">Se le repescará en <b>{cfg.lanzamientos[c.tipo_lead]}</b></span>}</label>}
                  {(CON_MOTIVO.includes(c.estado) || c.estado === "no_cerrada") && c.resultado_motivo && <p className="vl-ancho">Motivo: <b>{c.resultado_motivo}</b></p>}
                  {puede && !esCierre(c) && (pasada || conResultado) && <button type="button" className={"btn vl-ancho" + (conResultado ? "" : " primary")} disabled={!listo || !!pend}
                    onClick={() => setPaso({ inicial: conResultado ? c.estado as Resultado : null })}>{conResultado ? "Editar resultado" : "¿Cómo ha ido? Poner resultado"}</button>}
                </div> : puede ? <div className="fc-estados">
                  {ESTADOS_SIMPLES.map((e) => {
                    const on = e.k === estadoSimple(c.estado).k;
                    return (
                      <button key={e.k} type="button" className={"fc-est" + (on ? " on" : "")} disabled={on || !!pend || !listo} title={e.ayuda}
                        style={on ? { background: tinte(e.color, 0.22), borderColor: e.color, color: e.color } : undefined} onClick={() => elegirEstado(e.guarda)}>
                        <i style={{ background: e.color }} /><span style={{ textDecoration: e.k === "s_cancelada" ? "line-through" : undefined }}>{e.t}</span>{on && " ✓"}
                      </button>
                    );
                  })}
                </div> : <p className="meta">{est.t}{est.ayuda ? ` · ${est.ayuda}` : ""}</p>}
              </section>

              {!venta && grabacion}

              {venta && esCierre(c) && listo && !paso && c.persona_id && <section className="vl-sec">
                <h3>{c.estado === "reserva" ? "Reserva" : "Alta del cliente"}</h3>
                {puede && c.estado === "reserva" && <button type="button" className="btn primary" onClick={() => setPaso({ inicial: "cerrada" })}>💶 Ha pagado: cerrar la venta</button>}
                {puede && c.estado === "cerrada" && !ch.pago && <button type="button" className="btn" onClick={() => setPagando(true)}>💶 Apuntar un pago</button>}
                {puede && <EnMarcha key={c.estado} eid={eid} cita={c.id} reserva={c.estado === "reserva"} enlace onCambio={() => { if (!c.grupo_wa) releer(); }} />}
              </section>}

              {venta && esCierre(c) && <section className="vl-sec">
                <h3>Cierre<span className="sp" />{puede && <button type="button" className="btn mini" onClick={() => setPaso({ inicial: c.estado as Resultado })}>Editar</button>}</h3>
                <dl className="fc-dl">
                  <div><dt>Oferta</dt><dd>{oferta?.nombre ?? "—"}</dd></div>
                  <div><dt>Pago</dt><dd>{c.pago_metodo ?? "—"}</dd></div>
                  <div><dt>Contratado</dt><dd>{euros(c.contratado)}</dd></div>
                  <div><dt>Recolectado</dt><dd>{euros(c.recolectado)}</dd></div>
                  <div><dt>Comisión estimada</dt><dd>{euros(c.comision)}</dd></div>
                  {c.tiempo_extra && <div><dt>Tiempo extra</dt><dd>{c.tiempo_extra}</dd></div>}
                  <div><dt>Inicio</dt><dd>{c.inicio_programa ? fechaCorta(c.inicio_programa) : "—"}</dd></div>
                  <div><dt>Coach</dt><dd>{c.coach || "—"}</dd></div>
                </dl>
                <div className="cl-semaforo grande">{CHECKS_ALTA.map((k) => admin && (k.k === "pago" || k.k === "grupo")
                  ? <button key={k.k} type="button" className={ch[k.k] ? "ok" : "no"} onClick={() => tocarCheck(k.k)} title={k.auto + ". Como admin puedes marcarlo a mano."}>{ch[k.k] ? "✓" : "○"} {k.t}</button>
                  : <span key={k.k} className={ch[k.k] ? "ok" : "no"} title={k.auto}>{ch[k.k] ? "✓" : "○"} {k.t}</span>)}</div>
                {c.notas_coach && <p className="cl-nota-coach"><b>Notas para el coach:</b> {c.notas_coach}</p>}
              </section>}

              <section className="vl-sec">
                <h3>Notas</h3>
                {puede && <div className="cl-nueva-nota">
                  <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Escribe una nota…" />
                  <button type="button" className="btn mini primary" onClick={anadirNota} disabled={guardando || !nota.trim()}>Añadir</button>
                </div>}
                {c.freno && <p className="meta">Freno (apuntado antes): {c.freno}</p>}
                {!c.notas_closer.length ? !puede && <p className="meta">Aún no hay notas.</p> : (
                  <ul className="cl-notas">{[...c.notas_closer].reverse().map((n, i) => (
                    <li key={i}><small>{fechaHora(n.t)}{n.quien ? " · " + n.quien : ""}</small><p>{n.texto}</p></li>
                  ))}</ul>
                )}
              </section>
            </div>

            {/* ── Lo que hay que saber del lead ── */}
            <div className="vl-col">
              <section className="vl-sec">
                <h3>{venta ? "El lead" : "Contacto"}</h3>
                <dl className="vl-datos">
                  {c.telefono && <div><dt>Teléfono</dt><dd><a href={`tel:${c.telefono.replace(/[^\d+]/g, "")}`}>{c.telefono}</a></dd></div>}
                  {c.email && <div><dt>Email</dt><dd><a href={`mailto:${c.email}`}>{c.email}</a></dd></div>}
                  {ig && <div><dt>Instagram</dt><dd><a href={`https://instagram.com/${ig}`} target="_blank" rel="noreferrer">@{ig}</a></dd></div>}
                  {agenda && <div><dt>Calendario</dt><dd>{agenda.nombre}{enlace ? ` · ${enlace.nombre}` : ""}</dd></div>}
                  {venta && c.setter && <div><dt>Setter</dt><dd>{c.setter}</dd></div>}
                  {editor && <div><dt>{venta ? "Closer" : "Quién la lleva"}</dt><dd>{persona(c.equipo_id)?.nombre ?? "—"} <button type="button" className="fc-link" disabled={!listo} onClick={() => setReag("hora")}>Cambiar</button></dd></div>}
                  {c.zona && c.zona !== "Europe/Madrid" && <div><dt>Zona horaria</dt><dd>{c.zona.replace(/_/g, " ")}</dd></div>}
                  {(c.nota_lead != null || c.nota_frase) && <div><dt>Nota de lead</dt><dd>{c.nota_lead != null && <b>{String(c.nota_lead).replace(".", ",")}/10 </b>}<span className="meta">{c.nota_frase}</span></dd></div>}
                  {venta && c.cualifica === false && <div><dt>Cualifica</dt><dd><span className="err">No: {c.motivos.join(" · ")}</span></dd></div>}
                </dl>
                {c.persona_id && <Link href={`/crm/persona/${c.persona_id}`} className="vl-crm-link" target="_blank">Abrir su ficha del CRM ↗</Link>}
              </section>
              {respuestas.length > 0 && <section className="vl-sec">
                <h3>Lo que contestó en el formulario</h3>
                <dl className="vl-form">{respuestas.map((x) => <div key={x.id}><dt>{x.titulo}</dt><dd>{Array.isArray(x.valor) ? x.valor.join(", ") : x.valor}</dd></div>)}</dl>
              </section>}
            </div>
          </div>}

          {tab === "grabacion" && <>
            {grabacion}
            <BloqueRevision citaId={c.id} hecha={llamadaHecha(c.estado)} grabacionId={fivo?.id ?? null} nombre={nombre} onCambio={() => onCambio(c)} />
          </>}

          {tab === "origen" && (origen.length > 0 || c.momento || c.atribucion_setter || !c.persona_id) && <section className="vl-sec">
            <h3>Cómo reservó</h3>
            {origen.length > 0 || c.momento ? <dl className="fc-dl vl-dl3">{origen.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              {c.momento && <div><dt>Momento del embudo</dt><dd>{c.momento}</dd></div>}</dl> : <p className="meta">Sin datos de origen en el enlace.</p>}
            {c.atribucion_setter && (() => {
              const at = c.atribucion_setter!, quien = at.a ?? at.pagos?.map((p) => p.setter) ?? [];
              return <><h4>Atribución · {at.tipo === "ia" ? "🤖 IA" : at.tipo === "repartida" ? "👥 Repartida" : "🙋 Setter"}</h4>
                <p>{quien.length ? quien.join(" · ") : "Sin atribuir (revisa el porqué)."}</p>
                <ul className="meta">{at.porque.map((t, i) => <li key={i}>{t}</li>)}</ul></>;
            })()}
          </section>}

          {tab === "historial" && <section className="vl-sec">
            <h3>Cambios de esta llamada</h3>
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
          </section>}

          {parte && c.persona_id && <div className="vl-crm" hidden={tab !== parte}><Suspense fallback={<p className="meta">Cargando su ficha…</p>}><Ficha id={c.persona_id} parte={parte} /></Suspense></div>}
          {(tab === "origen" || tab === "historial") && !c.persona_id && listo && <p className="meta">Esta llamada no está unida a una persona del CRM: no hay más datos.</p>}
        </div>
      </div>

      {paso && <ModalResultado llamada={c} coaches={coaches} cfg={cfg} inicial={paso.inicial} fupInicial={paso.fup} otros={sinResultado(c.estado) || !paso.inicial}
        titulo={paso.inicial ? undefined : "¿Cómo fue la llamada?"} onCerrar={() => setPaso(null)}
        onGuardar={async (cambios) => { await guardar(cambios); }} />}
      {pagando && <ApuntarPago llamada={c} onCerrar={() => setPagando(false)} onGuardado={releer} />}
      {reag && listo && <Reagendar cita={c} equipo={equipo} vis={vis} venta={venta} inicial={reag} onCerrar={() => setReag(null)} onListo={aplicar} onChat={abrirChat} />}
      {chat && c.telefono && <ChatWhatsApp empresa={eid} telefono={c.telefono} nombre={c.nombre} conv={conv} uso="closer" filtroNum={numeros.length ? filtroNum : undefined} verSetter textoInicial={chatTexto} reunion={c} onCerrar={() => setChat(false)} />}
    </div>
  );
}
