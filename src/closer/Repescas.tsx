"use client";
// Repescas: volver a escribir, meses después, a quien no cerró (p. ej. para invitarle a un lanzamiento elegido según su tipo de lead).
// Cada repesca dice a quién (estados, motivos de no cierre, tipos de lead y antigüedad de la llamada) y para qué.
// Cada closer ve sus leads y cuántos le faltan. «Escrito» sale solo cuando hay mensaje desde la app después de crear la repesca;
// el resto (interesada, no interesada, descartada) se marca a mano.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { estadoDe, VENTAS } from "@/ventas/logica";
import type { NumeroUso } from "@/crm/datos";
import ChatWhatsApp from "@/formularios/vistas/ChatWhatsApp";
import { leerConversacionesTel, tel9De, type ConvTel } from "@/formularios/datos";
import { FichaCita } from "@/ventas/vistas/FichaCita";
import {
  borrarRepesca, crearEdicionRepesca, guardarMetricasRepesca, guardarRepesca, leerEmbudosRepesca, leerLlamadasCloser, leerMarcas, leerMensajesRepesca, leerRepescas, leerUnidosRepesca, marcarRepesca,
  type Agenda, type EmbudoRep, type Unidos, type LlamadaCloser, type MarcaRepesca, type Persona, type Repesca, type RepescaCfg, type Visibles,
} from "./datos";
import { fechaCorta } from "./logica";
import { clavesRepesca } from "@/marketing/embudos/piezas";

/** Estados de la llamada que se pueden repescar. */
const ESTADOS_REPESCA = ["no_cerrada", "en_fup", "no_asiste", "realizada_no_cualifica", "pendiente_reagenda", "cancelada"];
const fechaEd = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "sin fecha");
/** Piezas «Repesca» del mapa de un embudo. */
const piezasRepesca = (e: EmbudoRep | undefined) => (e?.flujo?.pasos ?? []).filter((p) => p.tipo === "repesca");
/** «Webinar · Enero (20 ene 2027)» para una repesca asociada a un embudo. */
function lanzamientoDe(r: Repesca, embs: EmbudoRep[]): { emb: EmbudoRep; ed: EmbudoRep["ediciones"][number] | null } | null {
  const emb = embs.find((e) => e.id === r.embudo_id);
  return emb ? { emb, ed: emb.ediciones.find((d) => d.id === r.edicion_id) ?? null } : null;
}
type EstadoRep = "pendiente" | "escrito" | "te_escribio" | "ya_dentro" | MarcaRepesca["estado"];
const ESTADO_REP: Record<EstadoRep, { t: string; c: string }> = {
  pendiente: { t: "Pendiente", c: "#b42318" },
  escrito: { t: "Escrito", c: "#2563eb" },
  te_escribio: { t: "Te ha escrito", c: "#c2410c" },
  respondio: { t: "Ha respondido", c: "#7c3aed" },
  interesada: { t: "Interesada", c: "#15803d" },
  no_interesada: { t: "No interesada", c: "#6b7280" },
  se_une: { t: "Se une al lanzamiento", c: "#047857" },
  ya_dentro: { t: "Ya estaba en la comunidad", c: "#0e7490" },
  compra: { t: "Compra", c: "#15803d" },
  descartada: { t: "Descartada", c: "#6b7280" },
};
const MARCAS: MarcaRepesca["estado"][] = ["escrito", "respondio", "interesada", "no_interesada", "se_une", "compra", "descartada"];
const RESPONDE: string[] = ["respondio", "interesada", "no_interesada", "se_une", "compra"];
type Msgs = Map<string, { escrito_at: string; respuesta_at: string | null }>;
const SIN_UNIDOS: Unidos = { comunidad: false, porPersona: new Map(), porTel: new Map() };

type Lead = { l: LlamadaCloser; estado: EstadoRep; marca: MarcaRepesca | null; conv: ConvTel | null; escrito: boolean; responde: boolean; seUne: boolean; yaDentro: boolean; compra: boolean };
export type MetricasRep = { total: number; escritos: number; responden: number; seUnen: number; compran: number };
const clave = (l: LlamadaCloser) => l.persona_id || tel9De(l.telefono) || l.email || l.id;
const haceMeses = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() - n); return d; };

/** Fecha de una venta (cuando se marcó o, si no, la de la llamada). */
const ventaAt = (l: LlamadaCloser) => new Date(l.resultado_at || l.inicio).getTime();
/** Leads de una repesca: la última llamada de cada persona que cumple, sin quien ya había comprado antes de crearla. */
export function leadsDe(r: Pick<Repesca, "estados" | "motivos" | "tipos" | "meses_min"> & { created_at?: string }, ls: LlamadaCloser[]): LlamadaCloser[] {
  const desde = r.created_at ? new Date(r.created_at).getTime() : Date.now();
  const compro = new Set(ls.filter((l) => VENTAS.includes(l.estado) && ventaAt(l) < desde).map(clave));
  const ultima = new Map<string, LlamadaCloser>();
  for (const l of ls) {
    if (VENTAS.includes(l.estado) && ventaAt(l) >= desde) continue; // la compra tras la repesca no cambia su última llamada
    const k = clave(l), u = ultima.get(k); if (!u || new Date(l.inicio) > new Date(u.inicio)) ultima.set(k, l);
  }
  const limite = haceMeses(r.meses_min || 0);
  return [...ultima.values()].filter((l) => !compro.has(clave(l)) && r.estados.includes(l.estado)
    && (r.tipos.length > 0 || !/^no repescar/i.test(l.tipo_lead ?? ""))
    && (!r.motivos.length || r.motivos.includes(l.resultado_motivo ?? ""))
    && (!r.tipos.length || r.tipos.includes(l.tipo_lead ?? ""))
    && new Date(l.inicio) <= limite);
}
/** Estado de cada lead: marcas a mano, mensajes desde que se creó la repesca, entrada en la comunidad de esa edición
 *  del embudo (= se une; quien ya estaba dentro antes de la repesca no cuenta) y compras después (= compra). */
function estadoLeads(r: Repesca, ls: LlamadaCloser[], marcas: MarcaRepesca[], msgs: Msgs, convs: Map<string, ConvTel>, unidos: Unidos = SIN_UNIDOS): Lead[] {
  const desde = new Date(r.created_at).getTime();
  const compraTras = new Set(ls.filter((l) => VENTAS.includes(l.estado) && ventaAt(l) >= desde).map(clave));
  return leadsDe(r, ls).map((l) => {
    const marca = marcas.find((m) => m.cita_id === l.id) ?? null;
    const conv = convs.get(tel9De(l.telefono) ?? "") ?? null;
    const msg = l.persona_id ? msgs.get(l.persona_id) : undefined;
    // Sin persona (o sin la función), lo último de la conversación.
    const ultTras = !msg && !!conv?.msg_at && new Date(conv.msg_at).getTime() >= desde;
    const u = (l.persona_id ? unidos.porPersona.get(l.persona_id) : undefined) ?? unidos.porTel.get(tel9De(l.telefono) ?? "");
    const compra = compraTras.has(clave(l)) || marca?.estado === "compra";
    const yaDentro = !!u?.ya_estaba;
    const seUne = (!!u && !u.ya_estaba) || marca?.estado === "se_une";
    const responde = seUne || compra || !!msg?.respuesta_at || (ultTras && conv!.msg_nos === false) || (!!marca && RESPONDE.includes(marca.estado));
    const escrito = responde || !!msg || ultTras || !!marca;
    const estado: EstadoRep = compra ? "compra" : seUne ? "se_une" : marca ? marca.estado : yaDentro ? "ya_dentro" : responde ? (msg?.respuesta_at ? "respondio" : "te_escribio") : escrito ? "escrito" : "pendiente";
    return { l, estado, marca, conv, escrito, responde, seUne, yaDentro, compra };
  });
}
export const metricas = (xs: Lead[]): MetricasRep => ({
  total: xs.length, escritos: xs.filter((x) => x.escrito).length, responden: xs.filter((x) => x.responde).length, seUnen: xs.filter((x) => x.seUne).length,
  compran: xs.filter((x) => x.compra).length,
});
const pctDe = (a: number, b: number) => (b ? Math.round((a / b) * 100) + " %" : "—");

/** Fila de métricas: repescables, escritos, responden y se unen, con su %. */
function Kpis({ m, comunidad }: { m: MetricasRep; comunidad: boolean }) {
  return (
    <div className="rp-kpis">
      <div><span>Repescables</span><b>{m.total}</b></div>
      <div><span>Les ha escrito el closer</span><b>{m.escritos}</b><small>{pctDe(m.escritos, m.total)} de los repescables</small></div>
      <div><span>Responden</span><b>{m.responden}</b><small>{pctDe(m.responden, m.escritos)} de los escritos</small></div>
      <div><span>Se unen al lanzamiento</span><b>{m.seUnen}</b><small>{pctDe(m.seUnen, m.total)} de los repescables · {pctDe(m.seUnen, m.responden)} de quien responde</small>
        <small className="rp-como">{comunidad ? "Entran en la comunidad de WhatsApp del lanzamiento (sale solo)" : "Sin comunidad en esta edición: lo marca el closer"}</small></div>
      <div><span>Compran</span><b>{m.compran}</b><small>{pctDe(m.compran, m.total)} de los repescables</small><small className="rp-como">Compras después de la repesca (o las marca el closer)</small></div>
    </div>
  );
}

export function Repescas({ eid, vis, agendas, ventas, equipo, cfg, numeros }: {
  eid: string; vis: Visibles; agendas: Agenda[]; ventas: string[]; equipo: Persona[]; cfg: RepescaCfg; numeros: NumeroUso[];
}) {
  const { editor, aviso } = useMarketing();
  const puedeCrear = true; // la crea el closer (borrar, solo admin o editor)
  const puedeBorrar = editor || vis.admin;
  const [reps, setReps] = useState<Repesca[] | null>(null);
  const [ls, setLs] = useState<LlamadaCloser[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [marcas, setMarcas] = useState<MarcaRepesca[]>([]);
  const [msgs, setMsgs] = useState<Msgs>(new Map());
  const [unidos, setUnidos] = useState<Unidos>(SIN_UNIDOS);
  const [todas, setTodas] = useState<Map<string, MetricasRep>>(new Map());
  const [convs, setConvs] = useState<Map<string, ConvTel>>(new Map());
  const [editando, setEditando] = useState<Partial<Repesca> | null>(null);
  const [filtro, setFiltro] = useState<"pendientes" | "hechos" | "todos">("pendientes");
  const [fCloser, setFCloser] = useState("");
  const [ficha, setFicha] = useState<LlamadaCloser | null>(null);
  const [chat, setChat] = useState<LlamadaCloser | null>(null);
  const [embs, setEmbs] = useState<EmbudoRep[]>([]);
  useEffect(() => { leerEmbudosRepesca(eid).then(setEmbs, () => {}); }, [eid]);

  const leer = useCallback(() => {
    leerRepescas(eid).then((r) => { setReps(r); setSel((s) => s ?? r.find((x) => x.activa)?.id ?? r[0]?.id ?? null); }, () => setReps([]));
    leerLlamadasCloser(eid, ventas, null).then((x) => setLs(vis.admin ? x : x.filter((l) => l.equipo_id && vis.ids.includes(l.equipo_id))), (e) => aviso(e.message));
  }, [eid, ventas, vis, aviso]);
  useEffect(() => { leer(); }, [leer]);

  const rep = reps?.find((r) => r.id === sel) ?? null;
  const candidatos = useMemo(() => (rep && ls ? leadsDe(rep, ls) : []), [rep, ls]);
  const telsClave = useMemo(() => [...new Set(candidatos.map((l) => tel9De(l.telefono)).filter(Boolean))].sort().join(","), [candidatos]);
  const [convsDe, setConvsDe] = useState("");
  const leerConvs = useCallback(() => { if (telsClave) leerConversacionesTel(eid, telsClave.split(",")).then((x) => { setConvs(x); setConvsDe(telsClave); }, () => {}); }, [eid, telsClave]);
  useEffect(() => { leerConvs(); }, [leerConvs]);
  // Para guardar las métricas solo con todo cargado de esa repesca (marcas, mensajes y conversaciones).
  const [listos, setListos] = useState({ marcas: "", msgs: "" });
  const leerMs = useCallback(() => { if (sel) leerMarcas(sel).then((x) => { setMarcas(x); setListos((l) => ({ ...l, marcas: sel })); }, () => setMarcas([])); }, [sel]);
  useEffect(() => { leerMs(); }, [leerMs]);

  const personasClave = useMemo(() => [...new Set(candidatos.map((l) => l.persona_id).filter(Boolean))].sort().join(","), [candidatos]);
  const leerMsgs = useCallback(() => { leerMensajesRepesca(sel ?? "", sel && personasClave ? personasClave.split(",") : []).then((x) => { setMsgs(x); setListos((l) => ({ ...l, msgs: sel + "|" + personasClave })); }, () => {}); }, [sel, personasClave]);
  useEffect(() => { leerMsgs(); }, [leerMsgs]);
  // Quién ha entrado en la comunidad de la edición del embudo.
  const unidosClave = (rep?.id ?? "") + "|" + (rep?.edicion_id ?? "") + "|" + personasClave + "|" + telsClave;
  const [unidosDe, setUnidosDe] = useState("");
  const leerUnidos = useCallback(() => {
    if (!rep) return;
    leerUnidosRepesca(rep, personasClave ? personasClave.split(",") : [], telsClave ? telsClave.split(",") : [])
      .then((u) => { setUnidos(u); setUnidosDe(unidosClave); }, () => setUnidosDe(unidosClave));
  }, [unidosClave]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { leerUnidos(); }, [leerUnidos]);
  const leads: Lead[] = useMemo(() => (rep && ls ? estadoLeads(rep, ls, marcas, msgs, convs, unidosDe === unidosClave ? unidos : SIN_UNIDOS) : []), [rep, ls, marcas, msgs, convs, unidos, unidosDe, unidosClave]);
  const m = useMemo(() => metricas(leads), [leads]);
  // Las métricas se guardan en la repesca y se suman en la edición del embudo (pieza Repesca de su mapa).
  const guardarMt = useCallback((r: Repesca, v: MetricasRep) => {
    const nv = { total: v.total, escritos: v.escritos, responden: v.responden, se_unen: v.seUnen, compran: v.compran };
    const a = r.metricas;
    if (a && a.total === nv.total && a.escritos === nv.escritos && a.responden === nv.responden && a.se_unen === nv.se_unen && a.compran === nv.compran) return;
    const emb = embs.find((e) => e.id === r.embudo_id);
    const claves = emb?.flujo && r.paso_id ? clavesRepesca(emb.flujo, r.paso_id) : {};
    if (r.embudo_id && !emb) return; // aún cargando los embudos
    r.metricas = nv;
    guardarMetricasRepesca(r.id, nv, claves).catch(() => { r.metricas = a; });
  }, [embs]);
  const cargada = !!rep && listos.marcas === rep.id && listos.msgs === rep.id + "|" + personasClave && (!telsClave || convsDe === telsClave) && unidosDe === unidosClave;
  useEffect(() => { if (rep && ls && cargada && leads.length + (rep.metricas?.total ?? 0) > 0) guardarMt(rep, m); }, [rep, ls, cargada, leads, m, guardarMt]);
  // Métricas de todas las repescas para compararlas.
  useEffect(() => {
    if (!reps?.length || !ls) return;
    let vivo = true;
    Promise.all(reps.map(async (r) => {
      const cand = leadsDe(r, ls);
      const ps = [...new Set(cand.map((l) => l.persona_id).filter((x): x is string => !!x))];
      const ts = [...new Set(cand.map((l) => tel9De(l.telefono)).filter((x): x is string => !!x))];
      const [mk, ms, un] = await Promise.all([leerMarcas(r.id).catch(() => []), leerMensajesRepesca(r.id, ps), leerUnidosRepesca(r, ps, ts).catch(() => SIN_UNIDOS)]);
      return [r.id, metricas(estadoLeads(r, ls, mk, ms, new Map(), un))] as const;
    })).then((xs) => {
      if (!vivo) return;
      setTodas(new Map(xs));
      for (const [id, v] of xs) { const r = reps.find((x) => x.id === id); if (r && id !== sel && v.total && !r.metricas) guardarMt(r, v); } // la seleccionada (con sus conversaciones) manda
    }, () => {});
    return () => { vivo = false; };
  }, [reps, ls, marcas]); // eslint-disable-line react-hooks/exhaustive-deps
  const nombreCloser = (id: string | null) => equipo.find((p) => p.id === id)?.nombre ?? "Sin closer";
  const porCloser = useMemo(() => {
    const g = new Map<string, Lead[]>();
    for (const x of leads) { const k = x.l.equipo_id ?? ""; g.set(k, [...(g.get(k) ?? []), x]); }
    return [...g.entries()].map(([k, xs]) => [k, metricas(xs)] as const).sort((a, b) => nombreCloser(a[0]).localeCompare(nombreCloser(b[0])));
  }, [leads]); // eslint-disable-line react-hooks/exhaustive-deps
  const hechos = m.escritos;
  const lista = leads.filter((x) => (!fCloser || x.l.equipo_id === fCloser) && (filtro === "todos" || (filtro === "pendientes" ? !x.escrito : x.escrito)))
    .sort((a, b) => new Date(a.l.inicio).getTime() - new Date(b.l.inicio).getTime());

  const marcar = async (x: Lead, e: EstadoRep) => {
    if (!rep) return;
    try { await marcarRepesca(rep.id, x.l.id, e === "pendiente" || e === "te_escribio" || e === "ya_dentro" ? "" : e); leerMs(); leerMsgs(); }
    catch (err) { aviso("No se pudo marcar: " + (err as Error).message); }
  };
  const filtroNum = (l: LlamadaCloser) => {
    const cl = numeros.filter((n) => n.uso === "closer");
    const suyos = cl.filter((n) => n.equipo_id === l.equipo_id);
    return { solo: (suyos.length ? suyos : cl).map((n) => n.numero) };
  };
  const copiar = (t: string) => { navigator.clipboard?.writeText(t); aviso("Mensaje copiado"); };

  if (!reps || !ls) return <div className="empty">Cargando repescas…</div>;
  return (
    <div className="rp">
      <div className="rp-lista">
        {reps.map((r) => {
          const mt = r.id === sel ? m : todas.get(r.id);
          const n = mt?.total ?? leadsDe(r, ls).length;
          const h = mt ? mt.escritos : null;
          return (
            <button key={r.id} type="button" className={"rp-card" + (r.id === sel ? " on" : "") + (r.activa ? "" : " archivada")} onClick={() => { setSel(r.id); setFiltro("pendientes"); }}>
              <b>{r.nombre}</b>
              {(() => { const l = lanzamientoDe(r, embs); return l ? <small className="rp-lanz">🎯 {r.nombre.startsWith(l.emb.nombre) ? "" : `${l.emb.nombre} · `}{l.ed ? fechaEd(l.ed.fecha_clave) : "sin edición"}</small> : r.objetivo ? <small>{r.objetivo}</small> : null; })()}
              <span className="rp-num">{h != null ? `${h} de ${n} escritos` : `${n} ${n === 1 ? "lead" : "leads"}`}{mt && mt.seUnen > 0 && ` · ${mt.seUnen} se unen`}{mt && mt.compran > 0 && ` · ${mt.compran} compran`}{!r.activa && " · archivada"}</span>
              {h != null && n > 0 && <span className="rp-barra"><i style={{ width: `${Math.round((h / n) * 100)}%` }} /></span>}
            </button>
          );
        })}
        {puedeCrear && <button type="button" className="rp-card rp-nueva" onClick={() => setEditando({ estados: ["no_cerrada"], motivos: [], tipos: [], meses_min: 3, activa: true })}>+ Nueva repesca</button>}
      </div>

      {reps.length > 1 && <details className="rp-comparar">
        <summary>Comparar todas las repescas</summary>
        <div className="rp-scroll"><table className="frm-tabla">
          <thead><tr><th>Repesca</th><th>Embudo y fecha</th><th className="n">Repescables</th><th className="n">Escritos</th><th className="n">Responden</th><th className="n">Se unen</th><th className="n">Compran</th></tr></thead>
          <tbody>{reps.map((r) => { const v = r.id === sel ? m : todas.get(r.id); return (
            <tr key={r.id} className={r.id === sel ? "sel" : ""} onClick={() => setSel(r.id)}>
              <td><b>{r.nombre}</b>{r.tipos.length ? <small className="mut"> · {r.tipos.join(", ")}</small> : null}</td><td>{(() => { const l = lanzamientoDe(r, embs); return l ? `${l.emb.nombre}${l.ed ? ` · ${fechaEd(l.ed.fecha_clave)}` : ""}` : `desde ${fechaCorta(r.created_at)}`; })()}</td>
              {v ? <><td className="n">{v.total}</td><td className="n">{v.escritos} <small>{pctDe(v.escritos, v.total)}</small></td>
                <td className="n">{v.responden} <small>{pctDe(v.responden, v.escritos)}</small></td><td className="n">{v.seUnen} <small>{pctDe(v.seUnen, v.total)}</small></td><td className="n">{v.compran} <small>{pctDe(v.compran, v.total)}</small></td></>
                : <td colSpan={5} className="mut">Calculando…</td>}
            </tr>); })}</tbody>
        </table></div>
      </details>}

      {!reps.length ? <div className="empty">Aún no hay repescas. {puedeCrear ? "Crea una: eliges a quién (motivo de no cierre, tipo de lead y hace cuánto fue la llamada) y para qué." : "Las crea un admin."}</div>
        : rep && <>
          <div className="rp-cab">
            <div>
              <h2>{rep.nombre}</h2>
              {(() => { const l = lanzamientoDe(rep, embs); return l ? <p className="rp-lanz">🎯 Embudo <a href={`/marketing/embudos/${l.emb.id}`}>{l.emb.nombre}</a>{l.ed ? <> · edición <b>{l.ed.nombre}</b> ({fechaEd(l.ed.fecha_clave)})</> : null}{rep.paso_id && piezasRepesca(l.emb).some((p) => p.id === rep.paso_id) ? " · las métricas salen también en el embudo" : null}</p> : null; })()}
              <p className="mut">{[rep.objetivo, `${rep.estados.map((e) => estadoDe(e).t).join(", ")}`, rep.motivos.length ? "Motivo: " + rep.motivos.join(", ") : null,
                rep.tipos.length ? "Tipo: " + rep.tipos.join(", ") : null, rep.meses_min ? `llamada hace más de ${rep.meses_min} ${rep.meses_min === 1 ? "mes" : "meses"}` : null].filter(Boolean).join(" · ")}</p>
            </div>
            <span className="sp" />
            {puedeCrear && <button type="button" className="btn mini" onClick={() => setEditando(rep)}>Editar</button>}
          </div>
          {rep.mensaje && <div className="rp-msg"><p>{rep.mensaje}</p><button type="button" className="btn mini" onClick={() => copiar(rep.mensaje!)}>Copiar mensaje</button></div>}
          <Kpis m={m} comunidad={unidos.comunidad && unidosDe === unidosClave} />
          <div className="rp-progreso">
            <div className="rp-total"><b>{hechos}</b> de <b>{leads.length}</b> escritos{leads.length > hechos ? <> · <span className="rp-faltan">faltan {leads.length - hechos}</span></> : leads.length ? " · ✓ todos" : ""}
              {leads.length > 0 && <span className="rp-barra grande"><i style={{ width: `${Math.round((hechos / leads.length) * 100)}%` }} /></span>}</div>
            {porCloser.length > 0 && <div className="rp-scroll"><table className="frm-tabla rp-tabla-closers">
              <thead><tr><th>Closer</th><th className="n">Repescables</th><th className="n">Escritos</th><th className="n">Responden</th><th className="n">Se unen</th><th className="n">Compran</th><th /></tr></thead>
              <tbody>{porCloser.map(([k, v]) => (
                <tr key={k} className={fCloser === k ? "sel" : ""}>
                  <td>{nombreCloser(k || null)}</td><td className="n">{v.total}</td>
                  <td className={"n" + (v.escritos < v.total ? " rp-rojo" : " rp-verde")}>{v.escritos} <small>{pctDe(v.escritos, v.total)}</small></td>
                  <td className="n">{v.responden} <small>{pctDe(v.responden, v.escritos)}</small></td>
                  <td className="n">{v.seUnen} <small>{pctDe(v.seUnen, v.total)}</small></td>
                  <td className="n">{v.compran} <small>{pctDe(v.compran, v.total)}</small></td>
                  <td><button type="button" className="btn mini ghost" onClick={() => setFCloser((x) => (x === k ? "" : k))}>{fCloser === k ? "Ver todos" : "Ver sus leads"}</button></td>
                </tr>
              ))}</tbody>
            </table></div>}
          </div>
          <div className="frm-filtros">
            <div className="frm-seg">
              {(["pendientes", "hechos", "todos"] as const).map((f) => <button key={f} type="button" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
                {f === "pendientes" ? "Sin escribir" : f === "hechos" ? "Escritos" : "Todos"}<span>{f === "pendientes" ? leads.length - hechos : f === "hechos" ? hechos : leads.length}</span></button>)}
            </div>
          </div>
          {!lista.length ? <div className="empty">{filtro === "pendientes" && leads.length ? "¡No falta nadie por escribir!" : "No hay leads que cumplan esta repesca."}</div> : (
            <div className="frm-tabla-w">
              <table className="frm-tabla cl-tabla rp-tabla">
                <thead><tr><th>Lead</th><th>Tipo de lead</th><th>Motivo</th><th>Última llamada</th><th>WhatsApp</th><th>Repesca</th></tr></thead>
                <tbody>{lista.map((x) => {
                  const e = ESTADO_REP[x.estado];
                  return (
                    <tr key={x.l.id} className={x.estado === "pendiente" ? "cl-con-falta" : ""}>
                      <td><button type="button" className="cl-lead" onClick={() => setFicha(x.l)}><b className="cl-lead-nombre">{x.l.nombre || x.l.email || "Sin nombre"}</b><span>{x.l.telefono}</span></button></td>
                      <td>{x.l.tipo_lead ? <>{x.l.tipo_lead}{cfg.lanzamientos[x.l.tipo_lead] && <small className="mut rp-por">→ {cfg.lanzamientos[x.l.tipo_lead]}</small>}</> : <span className="mut">—</span>}</td>
                      <td>{x.l.resultado_motivo || <span className="mut">{estadoDe(x.l.estado).t}</span>}</td>
                      <td>{fechaCorta(x.l.inicio)} {new Date(x.l.inicio).getFullYear() !== new Date().getFullYear() ? new Date(x.l.inicio).getFullYear() : ""}<small className="mut"> · {nombreCloser(x.l.equipo_id)}</small></td>
                      <td>{x.l.telefono ? <button type="button" className="btn mini frm-wa" onClick={() => { if (rep.mensaje) copiar(rep.mensaje.replace(/\{nombre\}/gi, (x.l.nombre ?? "").split(" ")[0])); setChat(x.l); }}>💬 WhatsApp</button> : <span className="mut">—</span>}</td>
                      <td><select className="frm-ll-sel rp-sel" style={{ color: e.c, borderColor: e.c + "66", background: e.c + "14" }} value={x.marca ? x.marca.estado : x.estado} onChange={(ev) => marcar(x, ev.target.value as EstadoRep)}>
                        {!x.marca && <option value={x.estado}>{e.t}{x.estado !== "pendiente" ? " (automático)" : ""}</option>}
                        {x.marca && <option value="pendiente">Quitar marca</option>}
                        {MARCAS.map((k) => <option key={k} value={k}>{ESTADO_REP[k].t}</option>)}
                      </select>{x.marca?.por_nombre && <small className="mut rp-por">{x.marca.por_nombre}</small>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </>}

      {editando && <EditarRepesca eid={eid} r={editando} cfg={cfg} ls={ls} embs={embs} puedeBorrar={puedeBorrar} onEmbs={setEmbs} onCerrar={() => setEditando(null)}
        onGuardada={(r) => { setEditando(null); setSel(r?.id ?? null); leer(); }} />}
      {ficha && <FichaCita key={ficha.id} cita={ficha} agendas={agendas} equipo={equipo} onCerrar={() => { setFicha(null); leer(); leerConvs(); }} onCambio={() => {}} />}
      {chat?.telefono && <ChatWhatsApp empresa={eid} telefono={chat.telefono} nombre={chat.nombre} conv={convs.get(tel9De(chat.telefono) ?? "") ?? null}
        uso="closer" filtroNum={filtroNum(chat)} verSetter onCerrar={() => { setChat(null); leerConvs(); }} />}
    </div>
  );
}

function EditarRepesca({ eid, r, cfg, ls, embs, puedeBorrar, onEmbs, onCerrar, onGuardada }: {
  eid: string; r: Partial<Repesca>; cfg: RepescaCfg; ls: LlamadaCloser[]; embs: EmbudoRep[]; puedeBorrar: boolean; onEmbs: (e: EmbudoRep[]) => void;
  onCerrar: () => void; onGuardada: (r: Repesca | null) => void;
}) {
  const [sinEmbudo, setSinEmbudo] = useState(!!r.id && !r.embudo_id);
  const [nuevaEd, setNuevaEd] = useState<{ nombre: string; fecha: string } | null>(null);
  const embsOrden = [...embs].sort((a, b) => Number(piezasRepesca(b).length > 0) - Number(piezasRepesca(a).length > 0));
  const emb = embs.find((e) => e.id === r.embudo_id) ?? null;
  const [x, setX] = useState<Partial<Repesca>>(r);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const embSel = embs.find((e) => e.id === x.embudo_id) ?? emb;
  const piezas = piezasRepesca(embSel ?? undefined);
  const edSel = embSel?.ediciones.find((d) => d.id === x.edicion_id) ?? null;
  /** Al elegir embudo: su pieza Repesca (si tiene) pone el tipo de lead. */
  const elegirEmbudo = (id: string) => {
    const e = embs.find((z) => z.id === id);
    const pz = piezasRepesca(e)[0];
    const tiposPz = typeof pz?.cfg.tipos === "string" && pz.cfg.tipos ? pz.cfg.tipos.split("|") : null;
    setX((y) => ({ ...y, embudo_id: id || null, edicion_id: e?.ediciones[0]?.id ?? null, paso_id: pz?.id ?? null, ...(tiposPz ? { tipos: tiposPz } : {}),
      estados: y.estados?.length ? y.estados : ["no_cerrada", "en_fup", "no_asiste", "realizada_no_cualifica"] }));
  };
  const crearEd = async () => {
    if (!embSel || !nuevaEd?.nombre.trim()) return setError("Ponle nombre a la edición (p. ej. «Febrero»).");
    try {
      const d = await crearEdicionRepesca(eid, embSel.id, nuevaEd.nombre.trim(), nuevaEd.fecha);
      onEmbs(embs.map((e) => (e.id === embSel.id ? { ...e, ediciones: [d, ...e.ediciones] } : e)));
      setX((y) => ({ ...y, edicion_id: d.id })); setNuevaEd(null); setError(null);
    } catch (e) { setError("No se pudo crear la edición: " + (e as Error).message); }
  };
  const usados = (k: "resultado_motivo" | "tipo_lead") => [...new Set(ls.map((l) => l[k]).filter((v): v is string => !!v))];
  const motivos = [...new Set([...cfg.motivos, ...usados("resultado_motivo")])];
  const tipos = [...new Set([...cfg.tipos, ...usados("tipo_lead")])];
  const n = leadsDe({ estados: x.estados ?? [], motivos: x.motivos ?? [], tipos: x.tipos ?? [], meses_min: x.meses_min ?? 0 }, ls).length;
  const alternar = (k: "estados" | "motivos" | "tipos", v: string) => setX((y) => ({ ...y, [k]: (y[k] ?? []).includes(v) ? (y[k] ?? []).filter((z) => z !== v) : [...(y[k] ?? []), v] }));
  const guardar = async () => {
    setError(null);
    const nombreAuto = embSel && !sinEmbudo ? `${embSel.nombre}${edSel ? " · " + edSel.nombre : ""}` : null;
    if (!sinEmbudo && !embSel) return setError("Elige el embudo del lanzamiento al que vas a invitarles.");
    if (!sinEmbudo && !edSel) return setError("Elige la edición (fecha) del lanzamiento.");
    const nombre = (nombreAuto ?? x.nombre ?? "").trim();
    if (!nombre) return setError("Ponle un nombre (p. ej. «Lanzamiento febrero»).");
    if (!x.estados?.length) return setError("Elige al menos un estado de llamada.");
    setGuardando(true);
    try {
      const lanz = sinEmbudo ? { embudo_id: null, edicion_id: null, paso_id: null } : { embudo_id: embSel!.id, edicion_id: edSel!.id, paso_id: x.paso_id ?? piezas[0]?.id ?? null };
      // Al cambiar de embudo o edición, las métricas se vuelven a sumar en la nueva.
      const cambia = lanz.edicion_id !== (r.edicion_id ?? null) || lanz.paso_id !== (r.paso_id ?? null);
      onGuardada(await guardarRepesca({ id: x.id, empresa_id: eid, nombre, ...lanz, ...(cambia ? { metricas: null } : {}), objetivo: x.objetivo?.trim() || null, mensaje: x.mensaje?.trim() || null,
        estados: x.estados, motivos: x.motivos ?? [], tipos: x.tipos ?? [], meses_min: Math.max(0, Number(x.meses_min) || 0), activa: x.activa ?? true }));
    } catch (e) { setError((e as Error).message); setGuardando(false); }
  };
  const chips = (k: "estados" | "motivos" | "tipos", opciones: string[], txt: (v: string) => string = (v) => v) => (
    <div className="rp-chips">{opciones.map((v) => <button key={v} type="button" aria-pressed={(x[k] ?? []).includes(v)} onClick={() => alternar(k, v)}>{txt(v)}</button>)}
      {!opciones.length && <span className="mut">Aún no hay ninguno (se configuran en «Ofertas y equipo»).</span>}</div>
  );
  return (
    <div className="cl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
      <div className="cl-modal-c" role="dialog" aria-label="Repesca">
        <div className="cl-modal-cab"><h2>{x.id ? "Editar repesca" : "Nueva repesca"}</h2><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕</button></div>
        {!x.id && sinEmbudo && cfg.tipos.some((t) => cfg.lanzamientos[t]) && <div className="rp-desde">
          <span>Por tipo de lead:</span>
          {cfg.tipos.filter((t) => cfg.lanzamientos[t] && !/^no repescar/i.test(t)).map((t) => <button key={t} type="button" onClick={() => setX({ ...x, nombre: cfg.lanzamientos[t], objetivo: `Repescar a «${t}»`, tipos: [t],
            estados: ["no_cerrada", "en_fup", "no_asiste", "realizada_no_cualifica"] })}>{cfg.lanzamientos[t]}<small>{t}</small></button>)}
        </div>}
        <div className="cl-campos">
          {!sinEmbudo ? <>
            <label>Embudo del lanzamiento *
              <select value={x.embudo_id ?? ""} onChange={(e) => elegirEmbudo(e.target.value)} autoFocus>
                <option value="">Elige…</option>
                {embsOrden.map((e) => <option key={e.id} value={e.id}>{e.nombre}{piezasRepesca(e).length ? " 🎣" : ""}</option>)}
              </select>
            </label>
            <label>Edición (fecha) *
              {nuevaEd ? <span className="rp-nueva-ed">
                <input value={nuevaEd.nombre} onChange={(e) => setNuevaEd({ ...nuevaEd, nombre: e.target.value })} placeholder="Febrero" />
                <input type="date" value={nuevaEd.fecha} onChange={(e) => setNuevaEd({ ...nuevaEd, fecha: e.target.value })} />
                <button type="button" className="btn mini primary" onClick={crearEd}>Crear</button><button type="button" className="btn mini ghost" onClick={() => setNuevaEd(null)}>✕</button>
              </span> : <select value={x.edicion_id ?? ""} disabled={!embSel} onChange={(e) => (e.target.value === "+" ? setNuevaEd({ nombre: "", fecha: "" }) : setX({ ...x, edicion_id: e.target.value || null }))}>
                <option value="">{embSel ? "Elige…" : "Primero el embudo"}</option>
                {embSel?.ediciones.map((d) => <option key={d.id} value={d.id}>{d.nombre} · {fechaEd(d.fecha_clave)}</option>)}
                {embSel && <option value="+">+ Nueva edición…</option>}
              </select>}
            </label>
            {piezas.length > 1 && <label className="cl-ancho">Pieza de repesca del mapa
              <select value={x.paso_id ?? ""} onChange={(e) => setX({ ...x, paso_id: e.target.value })}>{piezas.map((p) => <option key={p.id} value={p.id}>{p.t}</option>)}</select></label>}
            {embSel && !piezas.length && <p className="cl-ancho mut rp-aviso">Este embudo aún no tiene la pieza 🎣 Repesca en su mapa. La repesca funciona igual; para ver sus métricas dentro del embudo, añade la pieza en <a href={`/marketing/embudos/${embSel.id}`}>el mapa</a>.</p>}
            <button type="button" className="btn mini ghost cl-ancho rp-sin" onClick={() => setSinEmbudo(true)}>No es de ningún embudo (ponerle nombre)</button>
          </> : <>
            <label className="cl-ancho">Nombre *<input value={x.nombre ?? ""} onChange={(e) => setX({ ...x, nombre: e.target.value })} placeholder="Lanzamiento febrero" autoFocus /></label>
            {embs.length > 0 && <button type="button" className="btn mini ghost cl-ancho rp-sin" onClick={() => setSinEmbudo(false)}>Elegir embudo y fecha</button>}
          </>}
          <label className="cl-ancho">Para qué<input value={x.objetivo ?? ""} onChange={(e) => setX({ ...x, objetivo: e.target.value })} placeholder="Invitarlas al lanzamiento del programa de diabetes" /></label>
          <label className="cl-ancho">Mensaje para escribirles (opcional)<textarea rows={3} value={x.mensaje ?? ""} onChange={(e) => setX({ ...x, mensaje: e.target.value })} placeholder="Hola {nombre}, ¿te acuerdas de que hablamos hace unos meses?…" />
            <small className="mut">Se copia al abrir el WhatsApp de cada lead. {"{nombre}"} se cambia por su nombre.</small></label>
        </div>
        <h3 className="rp-h">Llamadas que acabaron en</h3>{chips("estados", ESTADOS_REPESCA, (v) => estadoDe(v).t)}
        <h3 className="rp-h">Motivo de no cierre <small className="mut">(ninguno = todos)</small></h3>{chips("motivos", motivos)}
        <h3 className="rp-h">Tipo de lead <small className="mut">(ninguno = todos)</small></h3>{chips("tipos", tipos)}
        <label className="rp-meses">Llamada hace al menos <input type="number" min={0} max={36} value={x.meses_min ?? 0} onChange={(e) => setX({ ...x, meses_min: Number(e.target.value) })} /> meses</label>
        {x.id && <label className="rp-meses"><input type="checkbox" checked={x.activa ?? true} onChange={(e) => setX({ ...x, activa: e.target.checked })} /> Activa (si no, queda archivada)</label>}
        <p className="rp-preview">Ahora mismo entran <b>{n}</b> {n === 1 ? "lead" : "leads"} (sin contar a quien ya compró).</p>
        {error && <p className="cl-error">{error}</p>}
        <div className="cl-modal-pie">
          {x.id && puedeBorrar && <button type="button" className="btn ghost danger" disabled={guardando} onClick={async () => {
            if (!window.confirm(`¿Borrar la repesca «${x.nombre}»? Se pierden las marcas a mano.`)) return;
            try { await borrarRepesca(x.id!); onGuardada(null); } catch (e) { setError((e as Error).message); }
          }}>Borrar</button>}
          <span className="sp" />
          <button type="button" className="btn ghost" onClick={onCerrar} disabled={guardando}>Cancelar</button>
          <button type="button" className="btn primary" onClick={guardar} disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        </div>
      </div>
    </div>
  );
}
