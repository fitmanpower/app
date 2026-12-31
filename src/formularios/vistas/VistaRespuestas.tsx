"use client";
// Respuestas de un formulario: ordenables por columna, con filtros por estado, búsqueda, cambio rápido de estado y exportación.
// Al pulsar una fila se abre la ficha en un panel lateral. En contratación salen además comentarios, WhatsApp y la llamada.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { leerLlamadasCandidatos, type LlamadaCandidato } from "./GrabacionesCandidato";
import { useMarketing } from "@/marketing/Contexto";
import {
  citaDe, ESTADOS_LLAMADA, evaluarIA, RECOMENDACION, guardarRevision, leerCitas, leerConversacionesTel, leerFormulario, leerRespuestas, reunionDe, situacionLlamada, tel9De,
  type CitaPersona, type ConvTel, type Estado, type EstadoLlamada, type Formulario, type RespuestaFila,
  trasCambiarEstado,
} from "../datos";
import { FichaRespuesta } from "./FichaRespuesta";
import ChatWhatsApp from "./ChatWhatsApp";
import { EnlaceReunion } from "@/ventas/vistas/EnlaceReunion";
import { Enlazado } from "./Enlazado";
import { NotaHumana, NotaIA, totalesPreguntas } from "./EvaluacionIA";
import { leerEvaluaciones, type EvalHumana } from "@/sistemas/datos";
import { descarteDe, verEstado, type EstadoDef } from "../estados";
import { BotonWa, esperaDesde, FiltroPorContestar, noHaceFaltaContestar, porContestar, useUltimos } from "./SinContestar";
import { esPantalla, evaluacionVigente, extrasDe, normalizar, textoValor, type Contenido, type Pregunta, type Respuestas } from "../motor";

const fecha = (d: string) => new Date(d).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-ES");
const corta = (d: string) => new Date(d).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
type Col = "n" | "persona" | "puntos" | "ia" | "estado" | "com" | "wa" | "llamada" | "lpuntos" | "fecha";
type FiltroWa = "todas" | "sin_leer" | "sin_responder" | "con" | "sin";
const FILTROS_WA: { k: FiltroWa; t: string }[] = [
  { k: "sin_leer", t: "Con mensajes sin leer" }, { k: "sin_responder", t: "Por contestar" },
  { k: "con", t: "Con conversación" }, { k: "sin", t: "Sin conversación" },
];
/** Qué pasa con su WhatsApp: sin leer, nos ha escrito lo último (falta responder), hay conversación o no. */
const cumpleWa = (k: FiltroWa, w?: ConvTel) => k === "todas" || (k === "sin_leer" ? (w?.sin_leer ?? 0) > 0
  : k === "sin_responder" ? porContestar(w) : k === "con" ? !!w?.msg_at : !w?.msg_at);

/** ¿Le falta puntuación a mano? (preguntas con «puntuar en la revisión» respondidas y sin nota). */
export const faltaRevisar = (c: Contenido, r: RespuestaFila) =>
  c.preguntas.some((p) => p.cfg?.manual && r.respuestas[p.id] != null && r.puntos_manual?.[p.id] == null);

/** Texto de una respuesta para el CSV, con su comentario y si adjuntó archivo. */
function celda(p: Pregunta, r: Respuestas) {
  const ex = extrasDe(p, r);
  let t = textoValor(p, r[p.id]);
  if (ex.comentario) t += ` (comentario: ${ex.comentario})`;
  if (ex.adjunto) t += ` [archivo adjunto: ${ex.adjunto.nombre || "sí"}]`;
  return t;
}

function csv(c: Contenido, rs: RespuestaFila[], f: Formulario, sit: Map<string, ReturnType<typeof situacionLlamada>>) {
  const con = f.tipo === "contratacion";
  const ps = c.preguntas.filter((p) => !esPantalla(p));
  const ocultos = [...new Set(rs.flatMap((r) => Object.keys(r.ocultos ?? {})))];
  const cab = ["Fecha", "Estado", "Puntos total", "Puntos automáticos", "Puntos revisión", "Eliminado por reglas", "Nombre", "Email", "Teléfono", ...ocultos, ...ps.map((p) => p.titulo || p.tipo), "Comentarios", "Nota IA", "Recomendación IA", "Resumen IA", "Líneas rojas", ...(con ? ["Llamada", "Fecha llamada", "Puntos llamada", "Comentarios llamada"] : []), "Ficha"];
  const esc = (v: unknown) => { const s = String(v ?? ""); return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const filas = rs.map((r) => [
    new Date(r.completada_at ?? r.created_at).toLocaleString("es-ES"), r.fase === "completa" ? verEstado(f.estados, r.estado).t : "a medias", num(r.puntos_total), num(r.puntos_auto),
    num(r.puntos_total - r.puntos_auto), r.eliminado_auto ? "sí" : "no", r.nombre, r.email, r.telefono,
    ...ocultos.map((k) => r.ocultos?.[k] ?? ""),
    ...ps.map((p) => celda(p, r.respuestas)),
    r.nota, r.ia ? `${num(r.ia.total)}/${r.ia.max}` : "", r.ia ? RECOMENDACION[r.ia.recomendacion].t : "", r.ia?.resumen ?? "", (r.ia?.lineasRojas ?? []).map((x) => `${x.gravedad === "grave" ? "GRAVE: " : ""}${x.que}`).join(" | "),
    ...(con ? [ESTADOS_LLAMADA.find((e) => e.k === sit.get(r.id)?.estado)?.t ?? "", sit.get(r.id)?.fecha ? new Date(sit.get(r.id)!.fecha!).toLocaleString("es-ES") : "", r.llamada?.puntos ?? "", r.llamada?.nota ?? ""] : []),
    `${window.location.origin}/formularios/${f.id}/respuestas/${r.id}`,
  ].map(esc).join(";"));
  // Punto y coma + BOM: Excel en español lo abre bien con tildes.
  const blob = new Blob(["﻿" + [cab.map(esc).join(";"), ...filas].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `respuestas-${f.slug}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
}

export function VistaRespuestas({ id }: { id: string }) {
  const { editor, aviso } = useMarketing();
  const [f, setF] = useState<Formulario | null>(null);
  const [rs, setRs] = useState<RespuestaFila[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [estado, setEstado] = useState<Estado | "todos">("todos");
  const [fase, setFase] = useState<"completa" | "en_curso">("completa");
  const [q, setQ] = useState("");
  const [pruebas, setPruebas] = useState(false);
  const [orden, setOrden] = useState<{ k: Col; asc: boolean }>({ k: "puntos", asc: false });
  const [fLlamada, setFLlamada] = useState<EstadoLlamada | "todas">("todas");
  const [fCom, setFCom] = useState<"todas" | "con" | "sin">("todas");
  const [minPuntos, setMinPuntos] = useState("");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [citas, setCitas] = useState<CitaPersona[]>([]);
  const [chat, setChat] = useState<{ rid: string; telefono: string; nombre: string | null } | null>(null);
  const [fWa, setFWa] = useState<FiltroWa>("todas");
  const [fIA, setFIA] = useState<"todas" | "avanzar" | "dudas" | "descartar" | "sin" | "ia_detectada" | "rojas" | "graves" | "cortada">("todas");
  const [evaluando, setEvaluando] = useState<{ hechas: number; total: number } | null>(null);
  const [convs, setConvs] = useState<Map<string, ConvTel>>(new Map());
  const waDe = (r: RespuestaFila) => convs.get(tel9De(r.telefono) ?? "");
  const ultimos = useUltimos(convs);
  const noContestar = (pid: string) => noHaceFaltaContestar(pid).then((at) => setConvs((m) => {
    const n = new Map(m);
    for (const [k, w] of n) if (w.id === pid) n.set(k, { ...w, sin_leer: 0, no_contestar_at: at });
    return n;
  }), (e) => aviso("No se pudo quitar el aviso: " + (e as Error).message));

  const leer = () => Promise.all([leerFormulario(id), leerRespuestas(id)]).then(([x, r]) => {
    setF(x); setRs(r);
    if (x?.tipo === "contratacion") leerCitas(x.empresa_id).then(setCitas, () => setCitas([]));
  }, (e) => setError(String(e.message ?? e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [id]);

  // WhatsApp de las personas de este formulario (por su teléfono): sin leer, foto y si falta responder. Se refresca cada 20 s.
  const eid = f?.tipo === "contratacion" ? f.empresa_id : null;
  const telsClave = useMemo(() => [...new Set((rs ?? []).map((r) => tel9De(r.telefono)).filter(Boolean))].sort().join(","), [rs]);
  const leerWa = useCallback(() => {
    if (!eid || !telsClave) return;
    leerConversacionesTel(eid, telsClave.split(",")).then(setConvs, () => {});
  }, [eid, telsClave]);
  useEffect(() => {
    leerWa();
    const t = setInterval(() => { if (document.visibilityState === "visible") leerWa(); }, 20000);
    return () => clearInterval(t);
  }, [leerWa]);

  const c = useMemo(() => (f ? normalizar(f.publicado ?? f.borrador) : null), [f]);
  const contratacion = f?.tipo === "contratacion";
  const scb = useMemo(() => (f ? normalizar(f.borrador).scorecard ?? null : null), [f]);
  const porPreguntas = scb?.fuente === "preguntas";
  const cb = useMemo(() => (f ? normalizar(f.borrador) : null), [f]);
  /** Sin evaluación, o hecha con criterios que ya no se usan (sin nota en las preguntas). */
  const sinEvaluar = (r: RespuestaFila) => !(cb && evaluacionVigente(cb, r.ia));
  const hayScorecard = !!(scb && (scb.criterios.length || scb.sistemaId || porPreguntas));
  // Si la IA puntúa las preguntas del formulario, solo hay dos notas: la tuya (columna Puntos) y la de la IA.
  const humanaDe = (r: RespuestaFila): EvalHumana | undefined => humanas[r.id];
  const umbralIA = scb?.detectorIA?.umbral ?? 70;
  const conIA = hayScorecard || (rs ?? []).some((r) => r.ia);
  // Evaluaciones de las personas (al lado de la IA), por respuesta.
  const [humanas, setHumanas] = useState<Record<string, EvalHumana>>({});
  const idsClave = useMemo(() => (conIA ? (rs ?? []).filter((r) => r.fase === "completa").map((r) => r.id).join(",") : ""), [rs, conIA]);
  useEffect(() => { if (idsClave) leerEvaluaciones("formulario", idsClave.split(",")).then(setHumanas, () => {}); }, [idsClave, abierta]);
  const sit = useMemo(() => new Map((rs ?? []).map((r) => [r.id, situacionLlamada(r, citaDe(citas, r))])), [rs, citas]);
  const reuniones = useMemo(() => new Map((rs ?? []).map((r) => [r.id, reunionDe(citas, r)])), [rs, citas]);
  // Llamada grabada de cada candidato: nota de la IA con la scorecard, tu evaluación y el resumen (columnas de la llamada).
  const [grabs, setGrabs] = useState<Map<string, LlamadaCandidato>>(new Map());
  const idsLlamada = useMemo(() => (f?.tipo === "contratacion" ? (rs ?? []).filter((r) => r.fase === "completa").map((r) => r.id).join(",") : ""), [rs, f?.tipo]);
  useEffect(() => {
    if (!idsLlamada) return;
    const ids = new Set(idsLlamada.split(","));
    leerLlamadasCandidatos((rs ?? []).filter((r) => ids.has(r.id)), citas).then(setGrabs, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsLlamada, citas, abierta]);
  const lista = useMemo(() => {
    if (!rs || !c) return [];
    const t = q.trim().toLowerCase();
    const min = minPuntos.trim() === "" ? null : Number(minPuntos);
    const l = rs.filter((r) => r.fase === fase && (pruebas || !r.params?.prueba) && (estado === "todos" || r.estado === estado)
      && (!contratacion || fLlamada === "todas" || sit.get(r.id)?.estado === fLlamada)
      && (fCom === "todas" || (fCom === "con") === !!r.nota?.trim())
      && (!contratacion || cumpleWa(fWa, convs.get(tel9De(r.telefono) ?? "")))
      && (min == null || isNaN(min) || r.puntos_total >= min)
      && (fIA === "todas" || (fIA === "sin" ? !(cb && evaluacionVigente(cb, r.ia)) : fIA === "ia_detectada" ? (r.ia?.iaGenerada?.prob ?? 0) >= umbralIA : fIA === "rojas" ? !!r.ia?.lineasRojas?.length : fIA === "graves" ? !!r.ia?.lineasRojas?.some((x) => x.gravedad === "grave") : fIA === "cortada" ? !!r.ia?.pruebaCortada : r.ia?.recomendacion === fIA))
      && (!t || [r.nombre, r.email, r.telefono, r.nota, r.llamada?.nota, ...Object.values(r.ocultos ?? {}), ...c.preguntas.map((p) => textoValor(p, r.respuestas[p.id]))].some((x) => String(x ?? "").toLowerCase().includes(t))));
    const posEstado = (k: string) => { const i = (f?.estados ?? []).findIndex((e) => e.k === k); return i < 0 ? 99 : i; };
    const posLlamada = (k?: string) => ESTADOS_LLAMADA.findIndex((e) => e.k === k);
    const val = (r: RespuestaFila): number | string => {
      switch (orden.k) {
        case "persona": return (r.nombre || r.email || "").toLowerCase();
        case "puntos": return r.puntos_total;
        case "ia": return !r.ia ? -1e9 : porPreguntas ? (totalesPreguntas(cb!, r).ia ?? -1e9) : (r.ia.max ? r.ia.total / r.ia.max : 0);
        case "estado": return posEstado(r.estado);
        case "com": return (r.nota ?? "").trim() ? 1 : 0;
        case "wa": { const w = convs.get(tel9De(r.telefono) ?? ""); return (w?.sin_leer ?? 0) * 1e13 + (w?.msg_at ? new Date(w.msg_at).getTime() : 0); }
        case "llamada": { const x = sit.get(r.id); return posLlamada(x?.estado) * 1e13 + (x?.fecha ? new Date(x.fecha).getTime() : 0); }
        case "lpuntos": { const a = grabs.get(r.id)?.grab.analisis; return r.llamada?.puntos ?? (a?.max ? a.total : -1e9); }
        default: return new Date(r.completada_at ?? r.created_at).getTime();
      }
    };
    // «Por contestar»: primero quien tiene la llamada hoy y luego el que más lleva esperando.
    if (fWa === "sin_responder") {
      const hoy = (r: RespuestaFila) => { const x = sit.get(r.id); return x?.fecha && new Date(x.fecha).toDateString() === new Date().toDateString() ? 1 : 0; };
      return [...l].sort((a, b) => hoy(b) - hoy(a) || esperaDesde(waDe(a)) - esperaDesde(waDe(b)));
    }
    return [...l].sort((a, b) => { const x = val(a), y = val(b); const d = x < y ? -1 : x > y ? 1 : 0; return orden.asc ? d : -d; });
  }, [rs, c, f, q, estado, fase, pruebas, fLlamada, fCom, fWa, fIA, convs, minPuntos, orden, sit, contratacion, umbralIA, cb, porPreguntas, grabs]); // eslint-disable-line react-hooks/exhaustive-deps
  const cuentasWa = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of rs ?? []) if (r.fase === fase && (pruebas || !r.params?.prueba)) for (const x of FILTROS_WA) if (cumpleWa(x.k, convs.get(tel9De(r.telefono) ?? ""))) m[x.k] = (m[x.k] ?? 0) + 1;
    return m;
  }, [rs, convs, fase, pruebas]);
  const cuentasLlamada = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of rs ?? []) if (r.fase === "completa" && (pruebas || !r.params?.prueba)) { const k = sit.get(r.id)?.estado ?? "sin_agendar"; m[k] = (m[k] ?? 0) + 1; }
    return m;
  }, [rs, sit, pruebas]);
  const cuentas = useMemo(() => {
    const m: Record<string, number> = { todos: 0 };
    for (const r of rs ?? []) if (r.fase === "completa" && (pruebas || !r.params?.prueba)) { m.todos++; m[r.estado] = (m[r.estado] ?? 0) + 1; }
    return m;
  }, [rs, pruebas]);
  const est: EstadoDef[] = useMemo(() => {
    if (!f) return [];
    // Estados que ya no están en la clasificación pero tienen respuestas: también salen, para no perderlas de vista.
    const extra = Object.keys(cuentas).filter((k) => k !== "todos" && !f.estados.some((e) => e.k === k)).map((k) => verEstado(f.estados, k));
    return [...f.estados, ...extra];
  }, [f, cuentas]);

  const actualizar = (rid: string, nuevo: RespuestaFila | null) => setRs((x) => (nuevo ? x?.map((y) => (y.id === rid ? nuevo : y)) : x?.filter((y) => y.id !== rid)) ?? null);
  const ordenarPor = (k: Col) => setOrden((o) => (o.k === k ? { k, asc: !o.asc } : { k, asc: k === "persona" || k === "estado" || k === "llamada" }));
  const th = (k: Col, children: React.ReactNode, className?: string) => (
    <th key={k} className={className} aria-sort={orden.k === k ? (orden.asc ? "ascending" : "descending") : undefined}>
      <button type="button" className="frm-th" onClick={() => ordenarPor(k)}>{children}<span className="frm-flecha">{orden.k === k ? (orden.asc ? "▲" : "▼") : "↕"}</span></button>
    </th>
  );

  /** Situación de la llamada a un clic: «» = volver a la de Calendarios. */
  const cambiarLlamada = async (r: RespuestaFila, e: EstadoLlamada | "") => {
    const ll = { ...(r.llamada ?? {}) };
    if (e) ll.estado = e; else delete ll.estado;
    setRs((x) => x?.map((y) => (y.id === r.id ? { ...y, llamada: ll } : y)) ?? null);
    try { await guardarRevision(r.id, { llamada: ll }); } catch (err) { aviso("No se pudo cambiar: " + (err as Error).message); leer(); }
  };

  /** Evalúa con IA las respuestas de la lista (las que faltan o se evaluaron con otros criterios y, con «todas», también las ya evaluadas: p. ej. tras cambiar la scorecard). De 3 en 3. */
  const evaluarLista = async (todas: boolean) => {
    const cola = lista.filter((r) => r.fase === "completa" && (todas || sinEvaluar(r)));
    if (!cola.length || !window.confirm(`¿${todas ? "Volver a evaluar" : "Evaluar"} con IA ${cola.length} ${cola.length === 1 ? "respuesta" : "respuestas"} de la lista? Tarda unos segundos cada una.`)) return;
    setEvaluando({ hechas: 0, total: cola.length });
    let ok = 0, hechas = 0, err = "", parar = false;
    const sig = [...cola];
    const trabajador = async () => {
      for (let r = sig.shift(); r && !parar; r = sig.shift()) {
        try { const ia = await evaluarIA(r.id); ok++; const id = r.id; setRs((l) => (l ?? []).map((x) => (x.id === id ? { ...x, ia } : x))); }
        catch (e) { err = (e as Error).message; if (/límite|limite|quota/i.test(err)) parar = true; }
        setEvaluando({ hechas: ++hechas, total: cola.length });
      }
    };
    await Promise.all([trabajador(), trabajador(), trabajador()]);
    setEvaluando(null);
    aviso(`Evaluadas ${ok} de ${cola.length}.` + (err ? " Último error: " + err : ""));
  };
  const cambiarEstado = async (r: RespuestaFila, e: Estado) => {
    setRs((x) => x?.map((y) => (y.id === r.id ? { ...y, estado: e } : y)) ?? null);
    try { await guardarRevision(r.id, { estado: e }); } catch (err) { aviso("No se pudo cambiar: " + (err as Error).message); leer(); return; }
    if (!f) return;
    try {
      const o = await trasCambiarEstado(f, r, e);
      if (o) {
        setRs((x) => x?.map((y) => (y.id === r.id ? { ...y, avisos: [...(y.avisos ?? []), ...o.avisos] } : y)) ?? null);
        aviso(o.enviadas ? `Enviado (${o.enviadas}).` : "No se pudo enviar: " + (o.avisos.find((a) => a.error)?.error ?? "revisa Conexiones"));
      }
    } catch (err) { aviso("No se pudo enviar el aviso: " + (err as Error).message); }
  };

  if (error) return <div className="empty">No se pudieron cargar las respuestas: {error}</div>;
  if (!f || !rs || !c) return <div className="empty">Cargando respuestas…</div>;
  const enCurso = rs.filter((r) => r.fase === "en_curso" && (pruebas || !r.params?.prueba)).length;
  const conOcultos = c.ocultos?.length ? c.ocultos : [];

  return (
    <>
      <div className="bar">
        <Link href="/formularios" className="btn ghost mini">← Formularios</Link>
        <h1>{f.nombre}</h1><span className="sp" />
        <Link href={`/formularios/${id}`} className="btn mini">Editar</Link>
        <button type="button" className="btn mini" onClick={() => leer()}>Actualizar</button>
        <button type="button" className="btn mini" onClick={() => csv(c, lista, f, sit)} disabled={!lista.length}>Exportar CSV ({lista.length})</button>
      </div>
      <div className="frm-filtros">
        <div className="frm-seg" role="tablist">
          {([{ k: "todos", t: "Todas" }, ...est] as { k: Estado | "todos"; t: string }[]).map((e) => (
            <button key={e.k} type="button" role="tab" aria-selected={fase === "completa" && estado === e.k} onClick={() => { setFase("completa"); setEstado(e.k); }}>{e.t} <span>{cuentas[e.k] ?? 0}</span></button>
          ))}
          <button type="button" role="tab" aria-selected={fase === "en_curso"} onClick={() => setFase("en_curso")}>A medias <span>{enCurso}</span></button>
        </div>
        <input type="search" className="frm-buscar" placeholder="Buscar nombre, email, respuesta…" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="frm-check"><input type="checkbox" checked={pruebas} onChange={(e) => setPruebas(e.target.checked)} /> Ver pruebas</label>
      </div>
      <div className="frm-filtros frm-filtros2">
        {contratacion && <FiltroPorContestar n={cuentasWa.sin_responder ?? 0} activo={fWa === "sin_responder"} onClick={() => setFWa((x) => (x === "sin_responder" ? "todas" : "sin_responder"))} />}
        {contratacion && <label>Llamada<select value={fLlamada} onChange={(e) => setFLlamada(e.target.value as EstadoLlamada | "todas")}>
          <option value="todas">Todas</option>{ESTADOS_LLAMADA.map((e) => <option key={e.k} value={e.k}>{e.t} ({cuentasLlamada[e.k] ?? 0})</option>)}</select></label>}
        {contratacion && <label>WhatsApp<select value={fWa} onChange={(e) => setFWa(e.target.value as FiltroWa)}>
          <option value="todas">Todas</option>{FILTROS_WA.map((x) => <option key={x.k} value={x.k}>{x.t} ({cuentasWa[x.k] ?? 0})</option>)}</select></label>}
        <label>Comentarios<select value={fCom} onChange={(e) => setFCom(e.target.value as "todas" | "con" | "sin")}>
          <option value="todas">Todas</option><option value="con">Con comentarios</option><option value="sin">Sin comentarios</option></select></label>
        {conIA && <label>IA<select value={fIA} onChange={(e) => setFIA(e.target.value as typeof fIA)}>
          <option value="todas">Todas</option>{(["avanzar", "dudas", "descartar"] as const).map((k) => <option key={k} value={k}>{RECOMENDACION[k].t}</option>)}<option value="sin">Sin evaluar</option><option value="ia_detectada">🤖 Parece hecho con IA</option><option value="rojas">🚩 Con líneas rojas</option><option value="graves">🚩 Con alguna grave</option><option value="cortada">⚠️ Prueba cortada</option></select></label>}
        {editor && hayScorecard && fase === "completa" && (evaluando
          ? <button type="button" className="btn mini" disabled>{`Evaluando ${evaluando.hechas}/${evaluando.total}…`}</button>
          : <>
            {lista.some(sinEvaluar) && <button type="button" className="btn mini" onClick={() => evaluarLista(false)}>{`🧠 Evaluar con IA (${lista.filter(sinEvaluar).length} sin evaluar)`}</button>}
            <button type="button" className="btn mini ghost" disabled={!lista.length} onClick={() => evaluarLista(true)} title="Vuelve a evaluar todas las de la lista (p. ej. después de cambiar la scorecard o activar el detector de IA)">{`🧠 Evaluar todas (${lista.length})`}</button>
          </>)}
        <label>Puntos desde<input type="number" value={minPuntos} onChange={(e) => setMinPuntos(e.target.value)} placeholder="—" /></label>
        {(fLlamada !== "todas" || fCom !== "todas" || fWa !== "todas" || fIA !== "todas" || minPuntos) && <button type="button" className="btn mini ghost" onClick={() => { setFLlamada("todas"); setFCom("todas"); setFWa("todas"); setFIA("todas"); setMinPuntos(""); }}>Quitar filtros</button>}
      </div>

      {!lista.length ? <div className="empty">{rs.length ? "Nada con estos filtros." : "Todavía no hay respuestas."}</div> : (
        <div className={"frm-tabla-w" + (abierta ? " con-panel" : "")}>
          <table className="frm-tabla frm-tabla-clic">
            <thead><tr>
              <th>#</th>{th("persona", "Persona")}{th("puntos", porPreguntas ? "👤 Tú" : "Puntos", "n")}{conIA && th("ia", porPreguntas ? "🧠 IA" : "IA", "n")}{conIA && !porPreguntas && <th className="n" title="Nota de quien revisa (scorecard)">Persona</th>}{th("estado", "Estado")}
              {contratacion && th("com", "Comentarios")}
              {contratacion && th("wa", "WhatsApp")}
              {contratacion && th("llamada", "Llamada")}
              {contratacion && th("lpuntos", "Pts. llamada", "n")}
              {contratacion && <th>Comentarios llamada</th>}
              {!contratacion && conOcultos.slice(0, 2).map((o) => <th key={o.id}>{o.nombre}</th>)}
              {th("fecha", "Fecha")}
            </tr></thead>
            <tbody>
              {lista.map((r, i) => {
                const s = sit.get(r.id);
                const ll = ESTADOS_LLAMADA.find((e) => e.k === s?.estado);
                const urgente = porContestar(waDe(r)) && !!s?.fecha && s.estado !== "sin_agendar" && new Date(s.fecha).toDateString() === new Date().toDateString();
                return (
                <tr key={r.id} className={(r.estado === descarteDe(f.estados) ? "elim" : "") + (abierta === r.id ? " sel" : "") + (urgente ? " wa-urgente" : "")}
                  onClick={(e) => { if ((e.target as HTMLElement).closest("a,button,select,input,label")) return; setAbierta(r.id); }}>
                  <td className="mut">{i + 1}</td>
                  <td><Link href={`/formularios/${id}/respuestas/${r.id}`} className="frm-persona" onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); setAbierta(r.id); } }}><b>{r.nombre || r.email || "Sin nombre"}</b>
                    <span>{[r.email, r.telefono].filter(Boolean).join(" · ")}</span>
                    {r.params?.prueba && <span className="pill">Prueba</span>}</Link></td>
                  <td className="n"><b>{num(r.puntos_total)}</b>{faltaRevisar(c, r) && r.fase === "completa" && <span className="frm-falta" title="Tiene preguntas para puntuar a mano">✍ por revisar</span>}</td>
                  {conIA && <td className="n"><NotaIA ia={r.ia} umbral={umbralIA} puntos={porPreguntas && cb ? totalesPreguntas(cb, r).ia : undefined} /></td>}
                  {conIA && !porPreguntas && <td className="n"><NotaHumana e={humanaDe(r)} /></td>}
                  <td>
                    {r.fase === "completa" ? (editor ? (
                      <select className={"frm-estado-sel est-" + verEstado(est, r.estado).color} value={r.estado} onChange={(e) => cambiarEstado(r, e.target.value)}>
                        {(est.some((e) => e.k === r.estado) ? est : [...est, verEstado(est, r.estado)]).map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}
                      </select>) : <span className={"est est-" + verEstado(est, r.estado).color}>{verEstado(est, r.estado).t}</span>)
                      : <span className="pill">A medias</span>}
                    {r.eliminado_auto && <span className="frm-mut" title="Lo eliminó una regla"> ⛔</span>}
                  </td>
                  {contratacion && <td className="frm-celda-txt" title={r.nota || ""}>{r.nota?.trim() ? <Enlazado texto={r.nota} /> : <span className="mut">—</span>}</td>}
                  {contratacion && <td>{r.telefono ? (() => {
                    const w = waDe(r);
                    return <BotonWa w={w} ultimo={w ? ultimos.get(w.id) : undefined} nombre={r.nombre} telefono={r.telefono}
                      onAbrir={() => setChat({ rid: r.id, telefono: r.telefono!, nombre: r.nombre })} onNoContestar={noContestar} />;
                  })() : <span className="mut">—</span>}{urgente && <small className="wa-urgente-txt">Llamada hoy</small>}</td>}
                  {contratacion && <td>{r.fase === "completa" && ll ? <>{editor
                    ? <select className={"frm-ll-sel ll-" + ll.color} value={r.llamada?.estado ?? s!.estado} onChange={(e) => cambiarLlamada(r, e.target.value as EstadoLlamada | "")} title={s?.deCalendario ? "Viene de Calendarios: cámbialo si quieres ponerlo a mano" : "Situación de la llamada"}>
                        {r.llamada?.estado && <option value="">↺ Según Calendarios</option>}
                        {ESTADOS_LLAMADA.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}
                      </select>
                    : <span className={"est ll-" + ll.color}>{ll.t}</span>}{s?.fecha && s.estado !== "sin_agendar" && <small className="frm-ll-fecha">{corta(s.fecha)}{s.deCalendario ? " · Calendarios" : ""}</small>}<EnlaceReunion cita={reuniones.get(r.id)} /></> : <span className="mut">—</span>}</td>}
                  {contratacion && (() => {
                    const gl = grabs.get(r.id), a = gl?.grab.analisis, h = gl?.humana;
                    const tu = r.llamada?.puntos ?? h?.total ?? null;
                    return <td className="n">
                      {tu != null ? <div title="Tu nota"><b>{num(tu)}</b>{h?.max ? <small className="mut">/{num(h.max)}</small> : null}</div> : null}
                      {a?.max ? <div className="mut" title="Nota de la IA con la scorecard">🧠 {num(a.total)}/{num(a.max)}</div> : null}
                      {tu == null && !a?.max && <span className="mut">—</span>}
                    </td>;
                  })()}
                  {contratacion && (() => {
                    const gl = grabs.get(r.id);
                    const t = r.llamada?.nota?.trim() || gl?.humana?.nota?.trim() || "";
                    const ia = gl?.grab.resumen?.resumen?.trim() || "";
                    return <td className="frm-celda-txt" title={t || ia}>{t ? <Enlazado texto={t} /> : ia ? <span className="mut">🧠 {ia}</span> : <span className="mut">—</span>}</td>;
                  })()}
                  {!contratacion && conOcultos.slice(0, 2).map((o) => <td key={o.id} className="mut">{r.ocultos?.[o.nombre] || "—"}</td>)}
                  <td className="mut">{fecha(r.completada_at ?? r.created_at)}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {abierta && (
        <div className="frm-panel-fondo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setAbierta(null); }}
          onKeyDown={(e) => { if (e.key === "Escape") setAbierta(null); }}>
          <aside className="frm-panel-lat" role="dialog" aria-label="Respuesta">
            <FichaRespuesta id={id} rid={abierta} lateral onCerrar={() => setAbierta(null)} onCambio={(n) => actualizar(abierta, n)} />
          </aside>
        </div>
      )}
      {chat && f && <ChatWhatsApp uso={contratacion ? "contratacion" : "setting"} empresa={f.empresa_id} telefono={chat.telefono} nombre={chat.nombre} conv={convs.get(tel9De(chat.telefono) ?? "") ?? null}
        reunion={reuniones.get(chat.rid)} onCerrar={() => { setChat(null); leerWa(); leerCitas(f.empresa_id).then(setCitas, () => {}); }} onNoContestar={noContestar} />}
    </>
  );
}
