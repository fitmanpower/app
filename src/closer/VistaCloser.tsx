"use client";
// Llamadas de venta: panel de los closers con sus llamadas de venta (calendarios de leads), con el mismo diseño de tabla, filtros y panel lateral
// que Respuestas de los formularios de contratación. Cada closer ve por defecto las suyas (y las de su gente a cargo) y puede ver las de todos;
// solo cambia las que le tocan (admin: todas).
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerAgendas, leerEquipo } from "@/ventas/datos";
import { ESTADOS_CITA, ESTADOS_ELEGIBLES, POR_REAGENDAR, REAGENDABLES, ESTADOS_VISIBLES, estadoDe } from "@/ventas/logica";
import { filtroCloser } from "@/configuracion/numeros-wa";
import { leerNumerosUso, type FiltroNumeros, type NumeroUso } from "@/crm/datos";
import ChatWhatsApp from "@/formularios/vistas/ChatWhatsApp";
import { leerConversacionesTel, tel9De, type ConvTel } from "@/formularios/datos";
import { BotonWa, esperaDesde, noHaceFaltaContestar, porContestar, useUltimos } from "@/formularios/vistas/SinContestar";
import { guardarLlamada, leerFivo, leerLlamadasCloser, leerOfertas, leerRepescaCfg, leerVisibles, type RepescaCfg, type Agenda, type FivoCita, type LlamadaCloser, type Oferta, type Persona, type Resultado, type Visibles } from "./datos";
import {
  aDia, CHIPS, checksAlta, CHECKS_ALTA, CON_DIA, CON_PASO, cumpleChip, deDia, esCierre, esHoy, euros, faltaResultado, faltas, faltasCloser, fechaHora, fupAbierto, fupEstado,
  metricas, pct, PERIODOS, porCompletar, rangoPeriodo, sinConfirmar, tocaEscribir, type Chip, type CheckAlta, type Periodo,
} from "./logica";
import { ModalResultado } from "./ModalResultado";
import { ApuntarPago } from "./ApuntarPago";
import { onboardingsDeCitas, type Onboarding } from "@/productos/onboarding/datos";
import { resumenMarcha } from "@/productos/onboarding/enMarcha";
import { ProductosProvider } from "@/productos/Contexto";
import { VistaPrecios } from "@/productos/VistaPrecios";
import "@/productos/productos.css";
import { FichaCita } from "@/ventas/vistas/FichaCita";
import { EnlaceReunion } from "@/ventas/vistas/EnlaceReunion";
import { VerGrabacion } from "@/ventas/vistas/VerGrabacion";
import { Reagendar } from "@/ventas/vistas/Reagendar";
import { Repescas } from "./Repescas";
import { MisVentas } from "./MisVentas";
import { useUltimoEscrito } from "./escrito";
import { EtiquetaRevision, llamadaHecha, ModalPedirRevision, useEsRevisor } from "./Revision";
import { leerRevisiones, type Revision } from "./datos";

type Col = "lead" | "wa" | "fecha" | "estado" | "fup";
type Modal = { id: string; inicial: Resultado | null; titulo?: string; otros?: boolean; fup?: string; exigir?: boolean };
const DIAS_ATRAS = 120;
/** Nombres cortos de las pestañas (el nombre largo sale al pasar por encima). */
const CORTO: Partial<Record<Chip, string>> = { nuevas: "Nuevas", fups: "FUps" };

export function VistaCloser() {
  const { sesion, aviso } = useMarketing();
  const eid = sesion.empresaId;
  const [vis, setVis] = useState<Visibles | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [equipo, setEquipo] = useState<(Persona & { responsable_id?: string | null })[]>([]);
  const [ofertas, setOfertas] = useState<Oferta[]>([]);
  const [cfg, setCfg] = useState<RepescaCfg>({ motivos: [], tipos: [], lanzamientos: {} });
  const vistaUrl = useSearchParams().get("vista");
  const [vista, setVista] = useState<"llamadas" | "ventas" | "repescas" | "precios">(vistaUrl === "repescas" || vistaUrl === "ventas" || vistaUrl === "precios" ? vistaUrl : "llamadas");
  const [numeros, setNumeros] = useState<NumeroUso[]>([]);
  const [ls, setLs] = useState<LlamadaCloser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [convs, setConvs] = useState<Map<string, ConvTel>>(new Map());
  const [fivo, setFivo] = useState<Map<string, FivoCita>>(new Map());

  const [periodo, setPeriodo] = useState<Periodo>("semana");
  const [pers, setPers] = useState(() => { const h = aDia(new Date().toISOString()); return { desde: h.slice(0, 8) + "01", hasta: h }; });
  const [chip, setChip] = useState<Chip | null>("hoy");
  const [q, setQ] = useState("");
  const [fOrigen, setFOrigen] = useState("");
  const [fEstado, setFEstado] = useState("");
  const [fCloser, setFCloser] = useState("");
  const [orden, setOrden] = useState<{ k: Col; asc: boolean } | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [ficha, setFicha] = useState<string | null>(null);
  const [enRevision, setEnRevision] = useState(false);
  const [chat, setChat] = useState<LlamadaCloser | null>(null);
  const [chatTexto, setChatTexto] = useState("");
  const [reag, setReag] = useState<{ id: string; modo: "hora" | "luego" } | null>(null);
  const [revs, setRevs] = useState<Map<string, Revision>>(new Map());
  const [pedirRev, setPedirRev] = useState<LlamadaCloser | null>(null);
  const [pago, setPago] = useState<LlamadaCloser | null>(null);
  const [onbs, setOnbs] = useState<Map<string, Onboarding>>(new Map());
  const [soloRev, setSoloRev] = useState(false);
  const [soloWa, setSoloWa] = useState(false);
  const esRevisor = useEsRevisor();

  const historico = periodo === "historico";
  const ventas = useMemo(() => agendas.filter((a) => (a.tipo ?? "leads") === "leads").map((a) => a.id), [agendas]);

  const leerBase = useCallback(() => {
    Promise.all([leerVisibles(eid), leerAgendas(eid), leerEquipo(eid), leerOfertas(eid).catch(() => []), leerNumerosUso(eid).catch(() => [])])
      .then(([v, a, e, o, n]) => { setVis(v); setAgendas(a); setEquipo(e); setOfertas(o); setNumeros(n); }, (e) => setError(String(e.message ?? e)));
    leerRepescaCfg(eid).then(setCfg, () => {});
  }, [eid]);
  useEffect(() => { leerBase(); }, [leerBase]);

  const leer = useCallback(() => {
    if (!vis) return;
    const ini = new Date(); ini.setDate(ini.getDate() - DIAS_ATRAS);
    // El mes entero entra en las métricas aunque DIAS_ATRAS sea menor.
    const mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0);
    const p = periodo === "personalizado" && pers.desde ? new Date(pers.desde + "T00:00:00").getTime() : Infinity;
    const desde = historico ? null : new Date(Math.min(ini.getTime(), mes.getTime(), p)).toISOString();
    leerLlamadasCloser(eid, ventas, desde).then(setLs, (e) => setError(String(e.message ?? e)));
  }, [eid, ventas, vis, historico, periodo === "personalizado" ? pers.desde : ""]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sin botón «Actualizar»: se vuelve a leer sola cada minuto y al volver a la pestaña.
  useEffect(() => {
    leer();
    const t = setInterval(() => { if (document.visibilityState === "visible") leer(); }, 60000);
    const alVolver = () => { if (document.visibilityState === "visible") leer(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", alVolver); };
  }, [leer]);

  // Todas las llamadas de venta; por defecto se ven las del closer (y su gente a cargo). Cambiar, solo las suyas (admin: todas).
  const mias = useMemo(() => ls ?? [], [ls]);
  const puede = (l: LlamadaCloser) => !!vis && (vis.admin || (!!l.equipo_id && vis.ids.includes(l.equipo_id)));
  const closersVisibles = useMemo(() => equipo.filter((p) => mias.some((l) => l.equipo_id === p.id) || p.roles?.includes("closer")), [equipo, mias]);
  const verCloser = closersVisibles.length > 1 || (!!vis && !vis.yo.length);
  // Al entrar, cada closer ve las suyas («Mías»); quien no es closer (p. ej. un admin), todas.
  const defCloser = vis?.yo.length ? "mias" : "";
  const puesto = useRef(false);
  useEffect(() => { if (vis && !puesto.current) { puesto.current = true; setFCloser(vis.yo.length ? "mias" : ""); } }, [vis]);
  const esDe = (l: LlamadaCloser) => fCloser === "mias" ? !!l.equipo_id && !!vis?.ids.includes(l.equipo_id) : !fCloser || l.equipo_id === fCloser;

  // Base de métricas y tabla: closer y origen elegidos.
  const base = useMemo(() => mias.filter((l) => esDe(l) && (!fOrigen || l.agenda_id === fOrigen)), [mias, fCloser, fOrigen, vis]); // eslint-disable-line react-hooks/exhaustive-deps

  // WhatsApp de cada lead (sin leer, foto, quién escribió lo último). Cada 20 s.
  const telsClave = useMemo(() => [...new Set(base.map((l) => tel9De(l.telefono)).filter(Boolean))].sort().join(","), [base]);
  const leerWa = useCallback(() => { if (telsClave) leerConversacionesTel(eid, telsClave.split(",")).then(setConvs, () => {}); }, [eid, telsClave]);
  useEffect(() => {
    leerWa();
    const t = setInterval(() => { if (document.visibilityState === "visible") leerWa(); }, 20000);
    return () => clearInterval(t);
  }, [leerWa]);
  const ultimos = useUltimos(convs);
  const waDe = (l: LlamadaCloser) => convs.get(tel9De(l.telefono) ?? "");
  // Última vez que le escribimos por WhatsApp: para la bolita roja de «toca escribir».
  const idsConv = useMemo(() => [...new Set([...convs.values()].map((w) => w.id))].sort(), [convs]);
  const escritos = useUltimoEscrito(idsConv, useMemo(() => [...convs.values()].map((w) => w.id + "@" + w.msg_at).sort().join(","), [convs]));
  const tocaDe = (l: LlamadaCloser) => {
    const w = waDe(l);
    if (!l.telefono) return null;
    const a = w ? escritos.get(w.id) ?? null : null;
    const b = w?.msg_nos && w.msg_at ? new Date(w.msg_at).getTime() : null;
    return tocaEscribir(l, a == null ? b : b == null ? a : Math.max(a, b));
  };
  const noContestar = (pid: string) => noHaceFaltaContestar(pid).then((at) => setConvs((m) => {
    const n = new Map(m);
    for (const [k, w] of n) if (w.id === pid) n.set(k, { ...w, sin_leer: 0, no_contestar_at: at });
    return n;
  }), (e) => aviso("No se pudo quitar el aviso: " + (e as Error).message));
  // Por contestar: una vez por persona (si tiene varias llamadas, la más cercana a hoy).
  const porCont = useMemo(() => {
    const m = new Map<string, LlamadaCloser>();
    const hoy = Date.now();
    for (const l of base) {
      const w = convs.get(tel9De(l.telefono) ?? "");
      if (!w || !porContestar(w)) continue;
      const ya = m.get(w.id);
      if (!ya || Math.abs(new Date(l.inicio).getTime() - hoy) < Math.abs(new Date(ya.inicio).getTime() - hoy)) m.set(w.id, l);
    }
    return [...m.values()];
  }, [base, convs]);
  const idsClave = useMemo(() => base.filter((l) => new Date(l.inicio) < new Date()).map((l) => l.id).sort().join(","), [base]);
  useEffect(() => { if (idsClave) leerFivo(idsClave.split(",")).then(setFivo, () => {}); }, [idsClave]);
  // Revisiones pedidas (la última de cada llamada). Avisa al menú para que actualice su contador.
  const leerRevs = useCallback(() => {
    if (!idsClave) return;
    leerRevisiones(idsClave.split(",")).then((rs) => {
      const m = new Map<string, Revision>();
      for (const r of rs) if (!m.has(r.cita_id)) m.set(r.cita_id, r);
      setRevs(m);
      window.dispatchEvent(new Event("fmp-revisiones"));
    }, () => {});
  }, [idsClave]);
  useEffect(() => { leerRevs(); }, [leerRevs]);

  // Cómo va el onboarding de cada venta: se relee con las llamadas.
  const ventasClave = useMemo(() => base.filter(esCierre).map((l) => l.id).sort().join(","), [base]);
  useEffect(() => { if (ventasClave) onboardingsDeCitas(eid, ventasClave.split(",")).then(setOnbs, () => {}); }, [eid, ventasClave, ls]);

  const agendaDe = useMemo(() => new Map(agendas.map((a) => [a.id, a])), [agendas]);
  const origenDe = (l: LlamadaCloser) => (l.agenda_id ? agendaDe.get(l.agenda_id)?.nombre ?? "—" : "Llamada suelta");
  const nombreCloser = (id: string | null) => equipo.find((p) => p.id === id)?.nombre ?? "Sin closer";
  const coaches = useMemo(() => [...new Set([...equipo.filter((p) => p.roles?.includes("coach")).map((p) => p.nombre), ...mias.map((l) => l.coach).filter(Boolean) as string[]])].sort(), [equipo, mias]);

  const rango = useMemo(() => rangoPeriodo(periodo, pers), [periodo, pers]);
  const m = useMemo(() => metricas(base, rango.desde, rango.hasta), [base, rango]);
  const cont = useMemo(() => ({
    fupHoy: base.filter((l) => fupAbierto(l) && fupEstado(l.fup_at) === "hoy").length,
    fupVencidos: base.filter((l) => fupAbierto(l) && fupEstado(l.fup_at) === "vencido").length,
    porRevisar: base.filter((l) => { const r = revs.get(l.id); return !!r && r.estado === "pendiente" && esRevisor(r); }).length,
    revisadas: base.filter((l) => { const r = revs.get(l.id); return !!r && r.estado === "respondida" && !r.visto_at && r.pedido_por === sesion.userId; }).length,
  }), [base, revs, esRevisor, sesion.userId]);
  // Llamadas propias de días anteriores sin resultado o con datos por rellenar: aviso que obliga a completarlas.
  const pendientes = useMemo(() => mias.filter((l) => !!l.equipo_id && !!vis?.yo.includes(l.equipo_id) && (faltaResultado(l) || porCompletar(l)))
    .sort((a, b) => new Date(a.inicio).getTime() - new Date(b.inicio).getTime()), [mias, vis]);
  const cuentasChip = useMemo(() => Object.fromEntries(CHIPS.map((c) => [c.k, base.filter((l) => cumpleChip(c.k, l)).length])) as Record<Chip, number>, [base]);
  const enPeriodo = useMemo(() => base.filter((l) => { const i = new Date(l.inicio); return i >= rango.desde && i < rango.hasta; }).length, [base, rango]);
  // Cuántas de cada pestaña piden escribir hoy (en rojo).
  const tocaChip = useMemo(() => Object.fromEntries(CHIPS.map((c) => [c.k, base.filter((l) => cumpleChip(c.k, l) && (!!tocaDe(l) || porContestar(waDe(l)))).length])) as Record<Chip, number>, [base, convs, escritos]); // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    const ahora = new Date();
    const hace = new Date(); hace.setDate(hace.getDate() - DIAS_ATRAS);
    const deRev = (x: LlamadaCloser) => { const r = revs.get(x.id); return !!r && (r.estado === "pendiente" ? esRevisor(r) : !r.visto_at && r.pedido_por === sesion.userId); };
    // «Por contestar»: de cualquier pestaña; primero quien tiene llamada hoy y luego el que más lleva esperando.
    if (soloWa) return [...porCont].sort((a, b) => (esHoy(b.inicio) ? 1 : 0) - (esHoy(a.inicio) ? 1 : 0) || esperaDesde(waDe(a)) - esperaDesde(waDe(b)));
    const l = base.filter((x) => (soloRev ? deRev(x) : cumpleChip(chip, x)) && (!fEstado || x.estado === fEstado)
      && ((chip !== null && chip !== "todas") || historico || periodo === "personalizado" || new Date(x.inicio) >= hace)
      // Personalizado: la tabla también se queda solo con las llamadas de esas fechas.
      // «Todas» y Personalizado: la tabla se queda con las llamadas del periodo elegido arriba.
      && ((periodo !== "personalizado" && chip !== "todas") || (new Date(x.inicio) >= rango.desde && new Date(x.inicio) < rango.hasta))
      && (!t || [x.nombre, x.email, x.telefono, x.instagram, x.setter, x.freno, ...x.notas_closer.map((n) => n.texto)].some((v) => String(v ?? "").toLowerCase().includes(t))));
    const val = (x: LlamadaCloser, k: Col): number | string => {
      switch (k) {
        case "lead": return (x.nombre || x.email || "").toLowerCase();
        case "wa": { const w = convs.get(tel9De(x.telefono) ?? ""); return (w?.sin_leer ?? 0) * 1e13 + (w?.msg_at ? new Date(w.msg_at).getTime() : 0); }
        case "estado": return ESTADOS_CITA.findIndex((e) => e.k === x.estado);
        case "fup": return x.fup_at ? new Date(x.fup_at).getTime() : 9e15;
        default: return new Date(x.inicio).getTime();
      }
    };
    // Orden por defecto según el filtro: follow-ups por fecha de FUp; lo que viene, de antes a después; lo pasado, lo último primero.
    const o = orden ?? (chip === "fups" ? { k: "fup" as Col, asc: true } : chip === "hoy" || chip === "manana" || chip === "futuras" ? { k: "fecha" as Col, asc: true } : { k: "fecha" as Col, asc: false });
    return [...l].sort((a, b) => {
      if (!orden && (chip === null || chip === "todas")) { // Sin filtro: primero lo que viene (más cercano), luego lo pasado (más reciente).
        const fa = new Date(a.inicio) >= ahora, fb = new Date(b.inicio) >= ahora;
        if (fa !== fb) return fa ? -1 : 1;
        const d = new Date(a.inicio).getTime() - new Date(b.inicio).getTime();
        return fa ? d : -d;
      }
      const x = val(a, o.k), y = val(b, o.k); const d = x < y ? -1 : x > y ? 1 : 0; return o.asc ? d : -d;
    });
  }, [base, chip, fEstado, q, orden, convs, historico, periodo, rango, soloRev, revs, esRevisor, sesion.userId, soloWa, porCont]); // eslint-disable-line react-hooks/exhaustive-deps

  const actualizar = (n: LlamadaCloser) => setLs((x) => x?.map((y) => (y.id === n.id ? n : y)) ?? null);
  const guardar = async (l: LlamadaCloser, cambios: Record<string, unknown>) => {
    try { actualizar(await guardarLlamada(l.id, cambios)); }
    catch (e) { aviso("No se pudo guardar: " + (e as Error).message); throw e; }
  };
  // Un solo campo (mismos estados que Calendarios). Los que piden datos (cerrada, reserva, follow-up, no cerrada) abren el paso guiado.
  const cambiarEstado = (l: LlamadaCloser, k: string) => {
    if (k === POR_REAGENDAR) return setReag({ id: l.id, modo: "luego" });
    if (CON_PASO.includes(k)) return setModal({ id: l.id, inicial: k as Resultado });
    // «No asiste» y el resto se guardan sin preguntar nada.
    guardar(l, { estado: k, ...(!CON_DIA.includes(k) ? { fup_at: "" } : {}) }).catch(() => {});
  };
  // Poner día de follow-up a una llamada que no está en follow-up abre el paso con el día ya puesto (pide qué queda pendiente).
  const cambiarFup = (l: LlamadaCloser, v: string) => {
    if (v && !esCierre(l) && !CON_DIA.includes(l.estado)) return setModal({ id: l.id, inicial: "en_fup", fup: v });
    guardar(l, { fup_at: deDia(v) }).catch(() => {});
  };
  const notaRapida = (l: LlamadaCloser, texto: string) => guardar(l, { nota_nueva: texto });
  const tocarCheck = (l: LlamadaCloser, k: CheckAlta) => {
    // Solo admin, como corrección a mano: lo normal es que se marquen solos.
    if (k === "pago") guardar(l, { pago_ok: !l.pago_ok }).catch(() => {});
    if (k === "grupo") guardar(l, { grupo_wa: !l.grupo_wa }).catch(() => {});
  };
  const filtroNumDe = (l: LlamadaCloser): FiltroNumeros => filtroCloser(numeros, l.equipo_id);

  const ordenarPor = (k: Col) => setOrden((o) => (o?.k === k ? { k, asc: !o.asc } : { k, asc: k !== "wa" }));
  const th = (k: Col, children: React.ReactNode) => (
    <th aria-sort={orden?.k === k ? (orden.asc ? "ascending" : "descending") : undefined}>
      <button type="button" className="frm-th" onClick={() => ordenarPor(k)}>{children}<span className="frm-flecha">{orden?.k === k ? (orden.asc ? "▲" : "▼") : "↕"}</span></button>
    </th>
  );

  if (error) return <div className="empty">No se pudo cargar el panel: {error}</div>;
  if (!vis || !ls) return <div className="empty">Cargando llamadas…</div>;
  const enModal = modal ? ls.find((x) => x.id === modal.id) ?? null : null;
  const enReag = reag ? ls.find((x) => x.id === reag.id) ?? null : null;
  const enFicha = ficha ? ls.find((x) => x.id === ficha) ?? null : null;
  const hayFiltros = !!(fOrigen || fEstado || fCloser !== defCloser || q);

  return (
    <>
      <div className="bar">
        <h1>Llamadas de venta</h1>
        <div className="frm-seg cl-vista" role="tablist" aria-label="Vista">
          <button type="button" role="tab" aria-selected={vista === "llamadas"} onClick={() => setVista("llamadas")}>Llamadas</button>
          <button type="button" role="tab" aria-selected={vista === "ventas"} onClick={() => setVista("ventas")}>Mis ventas</button>
          <button type="button" role="tab" aria-selected={vista === "repescas"} onClick={() => setVista("repescas")}>Repescas</button>
          <button type="button" role="tab" aria-selected={vista === "precios"} onClick={() => setVista("precios")}>Precios y enlaces</button>
        </div>
        {(vista === "llamadas" || vista === "ventas") && <div className="frm-seg" role="tablist" aria-label="Periodo">
          {PERIODOS.map((p) => <button key={p.k} type="button" role="tab" aria-selected={periodo === p.k} onClick={() => setPeriodo(p.k)}
            title={p.k === "historico" ? "Todas las llamadas, también las antiguas" : p.k === "personalizado" ? "Elige desde y hasta qué día" : undefined}>{p.t}</button>)}
          {periodo === "personalizado" && <span className="cl-pers">
            <input type="date" aria-label="Desde" value={pers.desde} onChange={(e) => setPers((x) => ({ ...x, desde: e.target.value }))} />
            <span>a</span>
            <input type="date" aria-label="Hasta" value={pers.hasta} onChange={(e) => setPers((x) => ({ ...x, hasta: e.target.value }))} />
          </span>}
        </div>}
        <span className="sp" />
        <Link href="/closer/chats" className="btn mini">Bandeja de WhatsApp</Link>
      </div>

      {vista === "ventas" ? <>
        {(vis.admin || vis.ids.length > 1) && <div className="frm-filtros frm-filtros2"><label>Closer<select value={fCloser} onChange={(e) => setFCloser(e.target.value)}>
          {vis.yo.length > 0 && <option value="mias">{vis.ids.length > 1 ? "Mías y de mi equipo" : "Mías"}</option>}
          <option value="">Todos</option>{closersVisibles.filter((p) => vis.admin || vis.ids.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label></div>}
        <MisVentas ls={vis.admin ? base : base.filter(puede)} ofertas={ofertas} desde={rango.desde} hasta={rango.hasta} nombreCloser={nombreCloser} verCloser={verCloser && fCloser !== "mias" && !equipo.some((p) => p.id === fCloser)} onAbrir={setFicha} />
      </> : vista === "precios" ? <div className="pr"><ProductosProvider><VistaPrecios /></ProductosProvider></div> : vista === "repescas" ? <Repescas eid={eid} vis={vis} agendas={agendas} ventas={ventas} equipo={equipo} cfg={cfg} numeros={numeros} /> : <>
      <div className="cl-kpis">
        <div className="cl-kpi"><span>Agendadas</span><b>{m.agendadas}</b></div>
        <div className="cl-kpi"><span>Realizadas</span><b>{m.realizadas}</b><small>{pct(m.asistencia)} asistencia · {m.vencidas} vencidas</small></div>
        <div className="cl-kpi"><span>Cerradas</span><b>{m.cerradas}</b><small>{m.completas} pagadas · {m.reservas} reservas{m.devoluciones ? ` · ${m.devoluciones} ${m.devoluciones === 1 ? "devolución" : "devoluciones"}` : ""}</small></div>
        <div className="cl-kpi"><span>% Cierre</span><b>{pct(m.cierre)}</b><small>sobre realizadas</small></div>
        <div className="cl-kpi"><span>Recolectado</span><b>{euros(m.recolectado)}</b></div>
        <div className="cl-kpi"><span>Contratado</span><b>{euros(m.contratado)}</b><small>base programa, sin financiación</small></div>
        <div className="cl-kpi"><span>Comisión estimada</span><b>{euros(m.comision)}</b></div>
      </div>

      {/* Una sola fila de pestañas cortas (en el móvil se desliza de lado): cada una con su número solo si hay algo, en color si toca actuar. */}
      <div className="frm-filtros">
        <div className="frm-seg cl-chips" role="tablist" aria-label="Qué ver">
          <button type="button" aria-pressed={soloWa} title="Leads que te han escrito y aún no les has contestado (el que más lleva esperando, primero)"
            onClick={() => { setSoloWa((x) => !x); setSoloRev(false); }}>💬 Por contestar{porCont.length > 0 && <span className="cl-badge rojo">{porCont.length}</span>}</button>
          {CHIPS.map((c) => {
            // Escribir: en rojo cuántas faltan por escribir hoy. Datos que faltan (sin resultado, pagos, alta): en rojo todas.
            const escribir = c.k === "hoy" || c.k === "nuevas" || c.k === "manana" || c.k === "futuras";
            const n = c.k === "todas" ? enPeriodo : escribir && tocaChip[c.k] > 0 ? tocaChip[c.k] : cuentasChip[c.k];
            const color = (escribir && tocaChip[c.k] > 0) || c.k === "alta" || c.k === "sin_resultado" || c.k === "pagos" ? "rojo" : "";
            return (
            <button key={c.k} type="button" aria-pressed={!soloWa && !soloRev && chip === c.k} title={c.ayuda} onClick={() => { setChip((x) => (x === c.k && !soloWa && !soloRev ? null : c.k)); setOrden(null); setSoloRev(false); setSoloWa(false); }}>
              {CORTO[c.k] ?? c.t}{c.k === "fups" ? <>{cont.fupVencidos > 0 && <span className="cl-badge rojo" title="Vencidos">{cont.fupVencidos}</span>}{cont.fupHoy > 0 && <span className="cl-badge naranja" title="Para hoy">{cont.fupHoy}</span>}{!cont.fupVencidos && !cont.fupHoy && n > 0 && <span>{n}</span>}</>
                : n > 0 && (color ? <span className={"cl-badge " + color}>{n}</span> : <span>{n}</span>)}
            </button>
            );
          })}
          {(cont.porRevisar > 0 || cont.revisadas > 0 || soloRev) && <button type="button" aria-pressed={soloRev} onClick={() => { setSoloRev((x) => !x); setSoloWa(false); }}
            title="Llamadas que te han pedido revisar y respuestas a tus revisiones que aún no has visto">
            🔎 Revisiones{cont.porRevisar + cont.revisadas > 0 && <span className="cl-badge naranja">{cont.porRevisar + cont.revisadas}</span>}</button>}
        </div>
        <input type="search" className="frm-buscar" placeholder="Buscar nombre, teléfono, nota…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="frm-filtros frm-filtros2">
        <label>Origen<select value={fOrigen} onChange={(e) => setFOrigen(e.target.value)}>
          <option value="">Todos</option>{agendas.filter((a) => ventas.includes(a.id)).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
        <label>Estado de llamada<select value={fEstado} onChange={(e) => setFEstado(e.target.value)}>
          <option value="">Todos</option>{ESTADOS_VISIBLES.map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}</select></label>
        {verCloser && <label>Closer<select value={fCloser} onChange={(e) => setFCloser(e.target.value)}>
          {vis.yo.length > 0 && <option value="mias">{vis.ids.length > 1 ? "Mías y de mi equipo" : "Mías"}</option>}
          <option value="">Todos</option>{closersVisibles.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>}
        {hayFiltros && <button type="button" className="btn mini ghost" onClick={() => { setFOrigen(""); setFEstado(""); setFCloser(defCloser); setQ(""); }}>Quitar filtros</button>}
        <span className="sp" /><span className="mut">{lista.length} {lista.length === 1 ? "llamada" : "llamadas"}</span>
      </div>

      {!lista.length ? <div className="empty">{mias.length ? "Nada con estos filtros." : vis.admin || vis.yo.length ? "Todavía no hay llamadas de venta." : "Tu usuario no está en el equipo de Calendarios: pide a un admin que te añada como closer."}</div> : (
        <div className={"frm-tabla-w" + (ficha ? " con-panel" : "")}>
          <table className="frm-tabla frm-tabla-clic cl-tabla">
            <thead><tr>
              {th("lead", "Lead")}{th("wa", "WhatsApp")}{th("fecha", "Fecha llamada")}{th("estado", "Estado de llamada")}{th("fup", "Follow-up")}
              <th>Alta</th><th>Notas / Fivo</th>
            </tr></thead>
            <tbody>
              {lista.map((l) => {
                const w = convs.get(tel9De(l.telefono) ?? "");
                const est = estadoDe(l.estado);
                const fe = fupEstado(l.fup_at);
                // Bolita roja: te ha escrito, o toca escribirle hoy (llamada nueva, follow-up, cada día hasta la llamada).
                const toca = tocaDe(l);
                // Ha escrito y tiene la llamada hoy: suele ser para cambiar la hora o avisar de que no viene.
                const urgente = porContestar(w) && esHoy(l.inicio);
                const ult = l.notas_closer[l.notas_closer.length - 1];
                const fv = fivo.get(l.id);
                const ch = checksAlta(l);
                const rv = revs.get(l.id);
                const fl = faltas(l);
                const ok = puede(l);
                return (
                  <tr key={l.id} className={(ficha === l.id ? "sel" : "") + (["cancelada", "reagendada"].includes(l.estado) ? " elim" : "") + (fl.length ? " cl-con-falta" : "") + (urgente ? " wa-urgente" : "")}
                    onClick={(e) => { if ((e.target as HTMLElement).closest("a,button,select,input,label")) return; setFicha(l.id); }}>
                    <td><button type="button" className="cl-lead" onClick={() => setFicha(l.id)}>
                      <b className="cl-lead-nombre" title="Abrir la llamada con toda la información del lead">{l.nombre || l.email || "Sin nombre"}</b>
                      <span>{[l.telefono, l.email].filter(Boolean).join(" · ")}</span>
                      <span className="cl-chips-lead"><span className="cl-origen" title={l.enlace ? "Enlace: " + l.enlace : undefined}>{origenDe(l)}</span>{l.setter && <span className="cl-setter">Setter: {l.setter}</span>}{verCloser && (!fCloser || (fCloser === "mias" && vis.ids.length > 1)) && <span className="cl-setter">Closer: {nombreCloser(l.equipo_id)}</span>}</span>
                    </button></td>
                    <td>{l.telefono ? <BotonWa w={w} ultimo={w ? ultimos.get(w.id) : undefined} nombre={l.nombre} telefono={l.telefono}
                      extraTitulo={toca ?? undefined} onAbrir={() => { setChatTexto(""); setChat(l); }} onNoContestar={noContestar} />
                      : <span className="mut">—</span>}{urgente && <small className="wa-urgente-txt">Llamada hoy</small>}</td>
                    <td className="cl-fecha"><b className={esHoy(l.inicio) ? "cl-hoy-txt" : ""}>{fechaHora(l.inicio)}</b>
                      <EnlaceReunion cita={l} />
                      {ok && REAGENDABLES.includes(l.estado) && <button type="button" className="btn mini cl-reag" onClick={() => setReag({ id: l.id, modo: "hora" })} title="Ponerle otra hora o mandarle el enlace para que elija">📅 Reagendar</button>}
                      {/* Grabación: acceso directo cuando la llamada ya se hizo (o se distingue si no hay). */}
                      {fv?.estado === "lista" ? <VerGrabacion g={fv} className="btn mini cl-grab" />
                        : fv ? <small className="cl-sin-grab" title="La grabación se está procesando">🎥 Grabación procesándose…</small>
                        : llamadaHecha(l.estado) && new Date(l.inicio) < new Date() ? <small className="cl-sin-grab" title="Esta llamada no tiene grabación">Sin grabación</small> : null}
                      {!!fl.length && <span className="cl-faltas">{fl.map((f) => <span key={f.k} className="cl-falta">{f.t}</span>)}</span>}
                      {sinConfirmar(l) && <span className="cl-sin-conf" title="El setter aún no ha confirmado esta llamada">Sin confirmar por el setter</span>}
                      {l.persona_id && <Link href={`/conversaciones?p=${l.persona_id}`} target="_blank" className="cl-mini-link" title="Conversación del setter con este lead">Conversación del setter ↗</Link>}</td>
                    <td><select className={"frm-ll-sel cl-estado-sel" + (fl.some((f) => f.k === "resultado") ? " falta" : "")} style={{ background: est.color + "22", color: est.color, borderColor: est.color + "55" }} value={l.estado} onChange={(e) => cambiarEstado(l, e.target.value)} disabled={!ok} title={ok ? est.ayuda : "Es de otro closer: solo puedes verla"}>
                      {(ESTADOS_ELEGIBLES.some((x) => x.k === l.estado) ? ESTADOS_ELEGIBLES : [...ESTADOS_ELEGIBLES, est]).map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}
                    </select>
                      {esCierre(l) && (l.contratado != null || l.recolectado != null) && <small className="cl-importe">{euros(l.recolectado)}{l.contratado != null && l.contratado !== l.recolectado ? ` de ${euros(l.contratado)}` : ""}</small>}
                      {["no_cerrada", "no_cualifica_pre", "realizada_no_cualifica", "cancelada"].includes(l.estado) && l.resultado_motivo && <small className="cl-importe">{l.resultado_motivo}</small>}
                      {l.tipo_lead && <small className="cl-importe">Tipo: {l.tipo_lead}</small>}</td>
                    <td><input type="date" className={"cl-fup" + (fupAbierto(l) && fe ? " " + fe : "") + (l.fup_at ? "" : " vacio")} value={aDia(l.fup_at)} disabled={!ok} onChange={(e) => cambiarFup(l, e.target.value)} title={fe === "vencido" ? "Follow-up vencido" : fe === "hoy" ? "Follow-up hoy" : "Fecha del follow-up"} /></td>
                    <td>{esCierre(l) ? <div className="cl-semaforo">{CHECKS_ALTA.map((c) => {
                      const t = c.t + (ch[c.k] ? ": hecho" : ": falta") + " · " + c.auto + (vis.admin && (c.k === "pago" || c.k === "grupo") ? ". Como admin puedes marcarlo a mano." : "");
                      return vis.admin && (c.k === "pago" || c.k === "grupo")
                        ? <button key={c.k} type="button" className={ch[c.k] ? "ok" : "no"} onClick={() => tocarCheck(l, c.k)} title={t}>{ch[c.k] ? "✓" : "○"} {c.t}</button>
                        : <span key={c.k} className={ch[c.k] ? "ok" : "no"} title={t}>{ch[c.k] ? "✓" : "○"} {c.t}</span>;
                    })}</div> : <span className="mut">—</span>}
                      {/* Un solo botón: lo siguiente que toca en esa venta. */}
                      {esCierre(l) && ok && (() => {
                        const o = onbs.get(l.id), m = o ? resumenMarcha(o) : null;
                        if (m?.mal) return <button type="button" className="btn mini danger cl-paga" onClick={() => setFicha(l.id)} title="Algo de su alta no ha salido solo: ábrelo para arreglarlo">⚠ Revisar alta</button>;
                        if (l.estado === "reserva") return <button type="button" className="btn mini primary cl-paga" onClick={() => setModal({ id: l.id, inicial: "cerrada", titulo: "Ha pagado: cierra la venta" })} title="Ha pagado el programa: apunta el pago y empieza su onboarding">💶 Ha pagado</button>;
                        return <>{!ch.pago && <button type="button" className="btn mini cl-paga" onClick={() => setPago(l)} title="Ha pagado otra parte">💶 Apuntar pago</button>}{m && <small className="cl-importe">Onboarding: {m.t}</small>}</>;
                      })()}</td>
                    <td className="cl-notas-celda">{(ult || fv) && <button type="button" className="frm-link cl-previa" onClick={() => setFicha(l.id)} title="Ver todas las notas y la grabación">
                      {ult ? <span>{ult.texto}</span> : fv?.resumen?.resumen ? <span>{fv.resumen.resumen}</span> : null}
                      {fv && <span className={"cl-fivo" + (fv.resumen?.resumen ? " ok" : "")} title={fv.resumen?.resumen ? "Tiene resumen de Fivo" : "Grabación sin resumen todavía"}>Fivo</span>}
                    </button>}
                      {ok && <NotaRapida key={l.notas_closer.length} onGuardar={(t) => notaRapida(l, t)} />}
                      {(rv || llamadaHecha(l.estado)) && <div className="cl-rev-celda">
                        {rv
                          ? <button type="button" className="frm-link" onClick={() => { setEnRevision(true); setFicha(l.id); }}><EtiquetaRevision r={rv} yoPido={rv.pedido_por === sesion.userId} /></button>
                          : <button type="button" className="cl-rev" onClick={() => setPedirRev(l)} title="Pide a tu head closer que escuche esta llamada">🔎 Solicitar revisión</button>}
                      </div>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      </>}

      {enModal && modal && <ModalResultado llamada={enModal} coaches={coaches} cfg={cfg} inicial={modal.inicial} titulo={modal.titulo} otros={modal.otros} fupInicial={modal.fup} exigir={modal.exigir}
        onCerrar={() => { setModal(null); leer(); }}
        onGuardar={(c) => guardar(enModal, c)} />}
      {pago && <ApuntarPago llamada={pago} onCerrar={() => setPago(null)} onGuardado={leer} />}
      {!modal && !reag && !chat && !pago && pendientes.length > 0 && <div className="cl-modal" role="presentation">
        <div className="cl-modal-c cl-oblig" role="alertdialog" aria-label="Llamadas sin resultado">
          <div className="cl-modal-cab"><div><h2>Tienes {pendientes.length === 1 ? "1 llamada" : `${pendientes.length} llamadas`} por completar</h2>
            <small>Son de días anteriores y tienen que estar en las métricas. Rellena cada una para seguir.</small></div></div>
          <ul>{pendientes.map((l) => {
            const sinRes = faltaResultado(l);
            const que = sinRes ? "Falta resultado" : faltasCloser(l).filter((f) => f.t !== "Follow-up vencido").map((f) => f.t).join(" · ");
            return (
            <li key={l.id}><span><b>{l.nombre || l.email || "Sin nombre"}</b><small>{fechaHora(l.inicio)} · {estadoDe(l.estado).t}</small><small className="cl-falta-txt">{que}</small></span>
              <button type="button" className="btn mini primary" onClick={() => setModal(sinRes ? { id: l.id, inicial: null, otros: true, titulo: "¿Cómo fue la llamada?" }
                : { id: l.id, inicial: l.estado as Resultado, otros: true, titulo: "Completa la llamada", exigir: true })}>{sinRes ? "Poner resultado" : "Rellenar"}</button></li>
            );
          })}</ul>
        </div>
      </div>}
      {enFicha && <FichaCita key={enFicha.id} cita={enFicha} agendas={agendas} equipo={equipo} pestana={enRevision ? "grabacion" : undefined} onCerrar={() => { setFicha(null); setEnRevision(false); leerRevs(); leerWa(); }}
        onCambio={(n) => actualizar(n)} />}
      {enReag && reag && <Reagendar key={enReag.id} cita={enReag} equipo={equipo} vis={vis} inicial={reag.modo} onCerrar={() => setReag(null)} onListo={actualizar}
        onChat={(t) => { setChatTexto(t); setChat(enReag); }} />}
      {chat?.telefono && <ChatWhatsApp empresa={eid} telefono={chat.telefono} nombre={chat.nombre} conv={convs.get(tel9De(chat.telefono) ?? "") ?? null}
        uso="closer" filtroNum={filtroNumDe(chat)} verSetter textoInicial={chatTexto} reunion={ls.find((l) => l.id === chat.id) ?? chat} onCerrar={() => { setChat(null); leerWa(); leer(); }} onNoContestar={noContestar} />}
      {pedirRev && <ModalPedirRevision citaId={pedirRev.id} nombre={pedirRev.nombre || pedirRev.email || "Sin nombre"} onCerrar={() => setPedirRev(null)}
        onListo={() => { setPedirRev(null); leerRevs(); aviso("Revisión pedida: le llegará a tu head closer"); }} />}
    </>
  );
}

/** Nota en la misma tabla, sin abrir la llamada: se guarda con Intro (o al salir del campo). */
function NotaRapida({ onGuardar }: { onGuardar: (t: string) => Promise<void> }) {
  const [t, setT] = useState("");
  const [g, setG] = useState(false);
  const enviar = async () => {
    const x = t.trim(); if (!x || g) return;
    setG(true);
    try { await onGuardar(x); setT(""); } catch { /* el aviso ya sale */ }
    setG(false);
  };
  return (
    <input className="cl-nota-rapida" value={t} disabled={g} placeholder="＋ Nota (Intro para guardar)" aria-label="Añadir nota"
      onChange={(e) => setT(e.target.value)} onBlur={enviar} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); enviar(); } }} />
  );
}
