"use client";
// Ficha de una respuesta: puntuación y desglose, estado, nota interna, puntuación a mano (vídeo, test con IA…),
// todas las respuestas con sus vídeos/audios y la conversación completa de cada intento del test con IA.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import {
  borrarRespuesta, citaDe, ESTADOS_LLAMADA, guardarRevision, leerArchivos, leerCitas, leerFormulario, leerIntentos, leerRespuesta, leerUnida, reunionDe, situacionLlamada, urlArchivo,
  type Archivo, type CitaPersona, type Estado, type EstadoLlamada, type Formulario, type Intento, type Llamada, type RespuestaFila,
  trasCambiarEstado,
} from "../datos";
import { esPantalla, extrasDe, normalizar, respondida, textoValor, type Pregunta } from "../motor";
import { descarteDe, verEstado } from "../estados";
import { EnlaceReunion } from "@/ventas/vistas/EnlaceReunion";
import ChatWhatsApp from "./ChatWhatsApp";
import { aDiez, BloqueIA, dePuntos, totalesPreguntas } from "./EvaluacionIA";
import { guardarEvaluacion, leerEvaluacion, type EvalHumana } from "@/sistemas/datos";
import { supabase } from "@/lib/supabase";
import { Enlazado, EnlacesDe } from "./Enlazado";
import { Rico } from "../rico";
import { GrabacionesCandidato } from "./GrabacionesCandidato";

const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-ES");
const fecha = (d: string) => new Date(d).toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const EF: Record<string, { s: string; cls: string }> = { sumar: { s: "+", cls: "good" }, restar: { s: "−", cls: "bad" }, eliminar: { s: "⛔", cls: "elim" }, setteo: { s: "🟠 Requiere setteo", cls: "elim" } };

function Medio({ a }: { a: Archivo }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { urlArchivo(a.ruta).then(setUrl); }, [a.ruta]);
  if (!url) return <span className="frm-mut">Cargando {a.tipo}…</span>;
  return (
    <div className="frm-medio-r">
      {a.tipo === "video" ? <video src={url} controls playsInline preload="metadata" /> : a.tipo === "audio" ? <audio src={url} controls preload="metadata" /> : null}
      <span className="frm-mut">{a.grabado ? "Grabado en el formulario" : "Archivo subido"}{a.segundos ? ` · ${Math.round(a.segundos)} s` : ""}{a.bytes ? ` · ${(a.bytes / 1048576).toFixed(1)} MB` : ""} · <a href={url} target="_blank" rel="noopener" download={a.nombre ?? undefined}>Descargar</a></span>
    </div>
  );
}

/** Nota de una pregunta del 1 al 10: la de la IA con su porqué y la tuya con tus notas. Se pone mientras se lee la respuesta. */
function NotaPregunta({ max, ia, puntos, nota, editor, soloPersona, onPuntos, onNota }: {
  max: number; ia?: { puntos: number; porque?: string } | null; puntos: number | null | undefined; nota: string; editor: boolean; soloPersona?: boolean;
  onPuntos: (v: number | null) => void; onNota: (t: string) => void;
}) {
  const [t, setT] = useState(nota);
  const mia = puntos == null ? null : aDiez(puntos, max);
  const suya = ia ? aDiez(ia.puntos, max) : null;
  const lejos = mia != null && suya != null && Math.abs(mia - suya) >= 3;
  return (
    <div className="frm-nota10">
      <div className="frm-nota10-ia">
        <b>🧠 IA</b>{" "}
        {suya != null ? <><span className="frm-nota10-v">{num(suya)}</span><small>/10</small>{ia?.porque && <p>{ia.porque}</p>}</>
          : <small className="frm-mut">{soloPersona ? "La IA no ve vídeos ni audios: aquí solo cuenta tu nota." : "Sin nota de la IA todavía."}</small>}
      </div>
      <div className="frm-nota10-tu">
        <b>👤 Tú</b>
        <div className="frm-nota10-btns" role="group" aria-label="Tu nota del 1 al 10">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" disabled={!editor} aria-pressed={mia === n} className={mia === n ? "on" : ""}
              onClick={() => onPuntos(mia === n ? null : dePuntos(n, max))}>{n}</button>
          ))}
          {lejos && <span className="sis-ev-dif" title="Tu nota y la de la IA se separan mucho">≠ IA</span>}
        </div>
        <textarea rows={2} disabled={!editor} value={t} onChange={(e) => setT(e.target.value)} onBlur={() => t !== nota && onNota(t)}
          placeholder={editor ? "Tus notas sobre esta respuesta (por qué esta nota)" : ""} />
        <small className="frm-mut">Pesa {num(max)} puntos en el total{mia != null ? ` · suma ${num(puntos!)}` : ""}</small>
      </div>
    </div>
  );
}

type Props = {
  id: string; rid: string;
  /** Abierta en el panel lateral de la lista de respuestas (más estrecha, con botón de cerrar). */
  lateral?: boolean; onCerrar?: () => void;
  /** Avisa a la lista de cada cambio (null = borrada). */
  onCambio?: (r: RespuestaFila | null) => void;
};

/** Situación, fecha, comentarios y puntos de la llamada (entrevista). */
function BloqueLlamada({ r, cita, reunion, editor, guardar }: { r: RespuestaFila; cita: CitaPersona | null; reunion: CitaPersona | null; editor: boolean; guardar: (x: { llamada: Llamada }) => void }) {
  const l = r.llamada ?? {};
  const sit = situacionLlamada(r, cita);
  const [nota, setNota] = useState(l.nota ?? "");
  const poner = (x: Partial<Llamada>) => guardar({ llamada: { ...l, ...x } });
  const local = (d: string | null) => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
  return (
    <div className="frm-llamada">
      <h2>📞 Llamada</h2>
      <div className="frm-seg">
        {ESTADOS_LLAMADA.map((e) => (
          <button key={e.k} type="button" disabled={!editor} aria-pressed={sit.estado === e.k} className={sit.estado === e.k ? "ll-" + e.color : ""}
            onClick={() => poner({ estado: e.k as EstadoLlamada })}>{e.t}</button>
        ))}
      </div>
      {cita && <p className="frm-mut">{sit.deCalendario ? "Según Calendarios: " : "En Calendarios: "}cita el {new Date(cita.inicio).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{l.estado ? <> · <button type="button" className="frm-link" disabled={!editor} onClick={() => poner({ estado: null })}>usar la de Calendarios</button></> : null}</p>}
      {reunion && <div><EnlaceReunion cita={reunion} /></div>}
      <div className="frm-fila">
        <label>Fecha y hora<input type="datetime-local" disabled={!editor} value={local(l.fecha ?? (sit.deCalendario ? sit.fecha : null))}
          onChange={(e) => poner({ fecha: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>
        <label>Puntos de la llamada<input type="number" disabled={!editor} defaultValue={l.puntos ?? ""} key={r.id + ":lp"}
          onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== (l.puntos ?? null)) poner({ puntos: v }); }} placeholder="Ej.: 8" /></label>
      </div>
      <label className="frm-nota">Comentarios de la llamada
        <textarea rows={3} disabled={!editor} value={nota} onChange={(e) => setNota(e.target.value)} onBlur={() => nota !== (l.nota ?? "") && poner({ nota })} placeholder="Cómo fue la llamada, puntos fuertes y débiles…" /></label>
      <EnlacesDe texto={nota} />
    </div>
  );
}

export function FichaRespuesta({ id, rid, lateral, onCerrar, onCambio }: Props) {
  const { editor, aviso } = useMarketing();
  const router = useRouter();
  const [f, setF] = useState<Formulario | null>(null);
  const [r, setR] = useState<RespuestaFila | null>(null);
  const [arch, setArch] = useState<Archivo[]>([]);
  const [ints, setInts] = useState<Intento[]>([]);
  const [unida, setUnida] = useState<Awaited<ReturnType<typeof leerUnida>>>(null);
  useEffect(() => { let vivo = true; leerUnida(rid).then((x) => vivo && setUnida(x), () => vivo && setUnida(null)); return () => { vivo = false; }; }, [rid]);
  const [error, setError] = useState<string | null>(null);
  const [chat, setChat] = useState(false);
  const [nota, setNota] = useState("");
  const [borrar, setBorrar] = useState(false);
  const [citas, setCitas] = useState<CitaPersona[]>([]);
  // Tu evaluación de esta respuesta (las notas de texto de cada pregunta), guardada con la respuesta a la que pertenece.
  const [hum, setHum] = useState<{ rid: string; e: EvalHumana | null } | null>(null);
  useEffect(() => { leerEvaluacion("formulario", rid).then((e) => setHum({ rid, e }), () => setHum({ rid, e: null })); }, [rid]);
  const humana = hum?.rid === rid ? hum.e : null;
  const setHumana = (e: EvalHumana) => setHum({ rid: e.ref_id, e });

  useEffect(() => {
    Promise.all([leerFormulario(id), leerRespuesta(rid), leerArchivos(rid), leerIntentos(rid)]).then(([a, b, c, d]) => {
      if (!a || !b) { setError("No se encuentra esta respuesta."); return; }
      setF(a); setR(b); setArch(c); setInts(d); setNota(b.nota ?? ""); setBorrar(false);
      if (a.tipo === "contratacion") leerCitas(a.empresa_id).then(setCitas, () => setCitas([]));
    }, (e) => setError(String(e.message ?? e)));
  }, [id, rid]);

  const c = useMemo(() => (f && r ? normalizar(r.params?.prueba ? f.borrador : (f.publicado ?? f.borrador)) : null), [f, r]);
  if (error) return <div className="empty">{error}</div>;
  if (!f || !r || !c) return <div className="empty">Cargando…</div>;

  const guardar = async (x: Partial<Pick<RespuestaFila, "estado" | "nota" | "puntos_manual" | "llamada">>) => {
    const antes = r;
    const manual = x.puntos_manual ?? r.puntos_manual;
    const sumaManual = Object.values(manual ?? {}).reduce((s, n) => s + (Number(n) || 0), 0);
    const nuevo = { ...r, ...x, puntos_total: r.puntos_auto + sumaManual };
    setR(nuevo); onCambio?.(nuevo);
    try { await guardarRevision(r.id, x); } catch (e) { setR(antes); onCambio?.(antes); aviso("No se pudo guardar: " + (e as Error).message); return; }
    if (x.estado && x.estado !== antes.estado) {
      try {
        const o = await trasCambiarEstado(f, r, x.estado);
        if (o) {
          const conAvisos = { ...nuevo, avisos: [...(nuevo.avisos ?? []), ...o.avisos] };
          setR(conAvisos); onCambio?.(conAvisos);
          aviso(o.enviadas ? `Enviado (${o.enviadas}).` : "No se pudo enviar: " + (o.avisos.find((a) => a.error)?.error ?? "revisa Conexiones"));
        }
      } catch (e) { aviso("No se pudo enviar el aviso: " + (e as Error).message); }
    }
  };
  const quitar = async () => {
    await borrarRespuesta(r.id);
    if (lateral) { onCambio?.(null); onCerrar?.(); } else router.push(`/formularios/${id}/respuestas`);
  };
  const ponerManual = (p: Pregunta, v: string) => {
    const m = { ...(r.puntos_manual ?? {}) };
    if (v === "") delete m[p.id];
    else m[p.id] = Math.max(-1000, Math.min(Number(v), p.cfg?.manual?.max ?? 1000));
    guardar({ puntos_manual: m });
  };
  /** Tus notas por pregunta (texto) se guardan en la evaluación de la persona; los puntos, en la «Puntuación de la revisión». */
  const guardarNotaPregunta = async (pid: string, texto: string) => {
    const criterios = { ...(humana?.criterios ?? {}) };
    const t = texto.trim();
    if (t) criterios[pid] = { ...(criterios[pid] ?? { puntos: null }), nota: t };
    else if (criterios[pid]) criterios[pid] = { puntos: criterios[pid].puntos };
    try {
      const { data } = await supabase().auth.getUser();
      const g = await guardarEvaluacion({
        empresa_id: f.empresa_id, scorecard_id: scorecard?.sistemaId ?? null, origen: "formulario", ref_id: r.id, periodo: "",
        criterios, nota: humana?.nota ?? null, total: humana?.total ?? null, max: humana?.max ?? null,
        evaluador: data.user?.user_metadata?.full_name ?? data.user?.email ?? null,
      });
      setHumana(g);
    } catch (e) { aviso("No se pudo guardar la nota: " + (e as Error).message); }
  };
  const ponerNota10 = (pid: string, v: number | null) => {
    const m = { ...(r.puntos_manual ?? {}) };
    if (v == null) delete m[pid]; else m[pid] = v;
    guardar({ puntos_manual: m });
  };
  const manuales = c.preguntas.filter((p) => p.cfg?.manual && respondida(r.respuestas[p.id]));
  const sumaManual = Object.values(r.puntos_manual ?? {}).reduce((s, n) => s + (Number(n) || 0), 0);
  // La evaluación (qué se puntúa y qué competencia mide cada pregunta) se lee del borrador, igual que la hace la IA.
  const cEval = normalizar(f.borrador);
  const scorecard = cEval.scorecard ?? null;
  const porPreguntas = scorecard?.fuente === "preguntas";

  return (
    <div className={"frm-ficha" + (lateral ? " frm-ficha-lat" : "")}>
      <div className="bar">
        {lateral
          ? <><button type="button" className="btn ghost mini" onClick={onCerrar} aria-label="Cerrar">✕ Cerrar</button>
              <Link href={`/formularios/${id}/respuestas/${r.id}`} className="btn ghost mini">Abrir en grande ↗</Link></>
          : <Link href={`/formularios/${id}/respuestas`} className="btn ghost mini">← Respuestas de {f.nombre}</Link>}
        <span className="sp" />
        {editor && (borrar
          ? <><span className="frm-mut">¿Borrar esta respuesta?</span><button type="button" className="btn mini danger" onClick={quitar}>Sí, borrar</button><button type="button" className="btn mini ghost" onClick={() => setBorrar(false)}>No</button></>
          : <button type="button" className="btn mini ghost" onClick={() => setBorrar(true)}>Borrar</button>)}
      </div>

      <div className="frm-ficha-cab">
        <div>
          <h1>{r.nombre || r.email || "Sin nombre"}</h1>
          <p className="sub">{[r.email, r.telefono].filter(Boolean).join(" · ")}</p>
          {r.telefono && <button type="button" className="btn mini frm-wa" onClick={() => setChat(true)}>💬 Hablar por WhatsApp</button>}
          {chat && r.telefono && f && <ChatWhatsApp uso={f.tipo === "contratacion" ? "contratacion" : "setting"} empresa={f.empresa_id} telefono={r.telefono} nombre={r.nombre} reunion={reunionDe(citas, r)} onCerrar={() => setChat(false)} />}
          <p className="frm-mut">{r.fase === "completa" ? `Enviado el ${fecha(r.completada_at ?? r.created_at)}` : `A medias · empezó el ${fecha(r.created_at)}`}{r.params?.prueba ? " · PRUEBA" : ""}</p>
        </div>
        {porPreguntas ? (() => {
          const t = totalesPreguntas(cEval, r);
          return (
            <div className="frm-totales">
              <div className="frm-total"><b>{num(t.tu)}</b><span>👤 Tú</span><small>{num(r.puntos_auto)} automáticos + {num(sumaManual)} de tus notas</small></div>
              <div className="frm-total ia"><b>{t.ia != null ? num(t.ia) : "—"}</b><span>🧠 IA</span><small>{t.ia != null ? `${num(r.puntos_auto)} automáticos + ${num(t.ia - r.puntos_auto)} de sus notas` : "Sin evaluar"}</small></div>
            </div>
          );
        })() : <div className="frm-total"><b>{num(r.puntos_total)}</b><span>puntos</span><small>{num(r.puntos_auto)} automáticos{manuales.length ? ` + ${num(sumaManual)} de la revisión` : ""}</small></div>}
      </div>

      {r.fase === "completa" && (
        <BloqueIA ia={r.ia} respuesta={r.id} empresa={f.empresa_id} editor={editor} scorecard={scorecard}
          contenido={cEval} humana={porPreguntas ? humana : undefined} manual={r.puntos_manual}
          onCambio={(ia) => { const x = { ...r, ia }; setR(x); onCambio?.(x); }} />
      )}

      {r.fase === "completa" && (
        <div className="frm-revision">
          <div className="frm-seg">
            {(f.estados.some((e) => e.k === r.estado) ? f.estados : [...f.estados, verEstado(f.estados, r.estado)]).map((e) => (
              <button key={e.k} type="button" aria-pressed={r.estado === e.k} disabled={!editor} className={r.estado === e.k ? "est-" + e.color : ""} onClick={() => guardar({ estado: e.k as Estado })}>{e.t}</button>
            ))}
          </div>
          {r.eliminado_auto && <p className="frm-aviso-elim">⛔ Las reglas del formulario lo marcaron como eliminado{descarteDe(f.estados) && r.estado !== descarteDe(f.estados) ? " (cambiado a mano)" : ""}.</p>}
          <label className="frm-nota">Comentarios del formulario <small>(solo los ve el equipo)</small>
            <textarea rows={3} value={nota} disabled={!editor} onChange={(e) => setNota(e.target.value)} onBlur={() => nota !== r.nota && guardar({ nota })} placeholder="Ej.: buena energía en el vídeo, flojo cerrando la llamada…" /></label>
          <EnlacesDe texto={nota} />
        </div>
      )}
      {r.fase === "completa" && f.tipo === "contratacion" && <BloqueLlamada key={r.id + ":llamada"} r={r} cita={citaDe(citas, r)} reunion={reunionDe(citas, r)} editor={editor} guardar={guardar} />}
      {r.fase === "completa" && f.tipo === "contratacion" && <GrabacionesCandidato key={r.id + ":grab"} respuestaId={r.id} citaId={citaDe(citas, r)?.id ?? null} editor={editor}
        onEvaluada={(e) => guardar({ llamada: { ...(r.llamada ?? {}), puntos: e.total, ...(e.nota ? { nota: e.nota } : {}) } })} />}

      <div className="frm-ficha-cols" key={r.id}>
        <section>
          <h2>Respuestas</h2>
          {c.preguntas.filter((p) => !esPantalla(p)).map((p) => {
            // Lo que vio antes de responder: pantallas de información justo anteriores, la descripción y, en el test con IA, instrucciones y guion.
            const pos = c.preguntas.indexOf(p);
            const previas: typeof c.preguntas = [];
            for (let j = pos - 1; j >= 0 && esPantalla(c.preguntas[j]); j--) previas.unshift(c.preguntas[j]);
            const desc = [
              ...previas.filter((q) => q.titulo || q.ayuda).map((q) => ({ k: q.id, t: q.titulo, x: q.ayuda ?? "" })),
              ...(p.ayuda ? [{ k: "ayuda", t: "", x: p.ayuda }] : []),
              ...(p.cfg?.instrucciones ? [{ k: "ins", t: "Instrucciones", x: p.cfg.instrucciones }] : []),
              ...(p.cfg?.guion ? [{ k: "guion", t: "Guion del lead (no lo ve la persona)", x: p.cfg.guion }] : []),
            ];
            const v = r.respuestas[p.id];
            const misArch = arch.filter((a) => a.pregunta_id === p.id && v && typeof v === "object" && "archivo" in v && a.id === v.archivo);
            const ex = extrasDe(p, r.respuestas);
            const adj = ex.adjunto ? arch.filter((a) => a.id === ex.adjunto!.archivo) : [];
            const misInts = ints.filter((x) => x.pregunta_id === p.id);
            const lineas = r.desglose?.filter((l) => l.p === p.id) ?? [];
            return (
              <article key={p.id} id={"preg-" + p.id} className={"frm-resp" + (respondida(v) || adj.length ? "" : " vacia")}>
                <h3>{p.titulo || p.tipo}</h3>
                {desc.length > 0 && (
                  <details className="frm-desc">
                    <summary>Ver descripción</summary>
                    {desc.map((d) => <div key={d.k}>{d.t && <b>{d.t}</b>}{d.x && <Rico texto={d.x} />}</div>)}
                  </details>
                )}
                {p.tipo === "roleplay" && f?.borrador.ajustes?.unirA && (unida
                  ? <p className="frm-mut">🔗 Sumado a su solicitud: <a href={`/formularios/${unida.formulario_id}/respuestas/${unida.id}`}>{unida.nombre || "ver solicitud"}</a></p>
                  : <p className="frm-mut">No hay ninguna solicitud con este email o teléfono: el test se queda solo aquí.</p>)}
                {p.tipo === "roleplay" ? (
                  misInts.length ? misInts.map((it) => (
                    <details key={it.id} className="frm-chat" open={misInts.length === 1}>
                      <summary>Intento {it.n}{it.origen_id ? " (repetido en el formulario del test)" : ` de ${p.cfg?.intentos ?? 2}`} · {it.mensajes.filter((m) => m.rol === "setter").length} mensajes suyos{it.terminado ? ` · terminó ${it.motivo_fin === "lead" ? "el lead" : it.motivo_fin === "limite" ? "por límite" : "la persona"}` : " · sin terminar"}</summary>
                      <div className="frm-chat-m">{it.mensajes.map((m, i) => <div key={i} className={"ff-burbuja " + m.rol}><small>{m.rol === "lead" ? "Lead (IA)" : "Candidata/o"}</small>{m.t}</div>)}</div>
                    </details>
                  )) : <p className="frm-mut">No hizo el test.</p>
                ) : misArch.length ? misArch.map((a) => <Medio key={a.id} a={a} />)
                  : p.tipo === "medios" && respondida(v) ? (
                    <div className="frm-medios-r">{(Array.isArray(v) ? v : [String(v)]).map((oid) => { const o = p.opciones?.find((x) => x.id === oid); return o ? <figure key={oid}>{o.media?.tipo === "video" ? <video src={o.media.url} muted /> : o.media?.url ? <img src={o.media.url} alt="" /> : null}<figcaption>{o.t}</figcaption></figure> : null; })}</div>
                  ) : <p className="pre"><Enlazado texto={textoValor(p, v)} /></p>}
                {ex.comentario && <p className="pre frm-com"><b>Comentario:</b> <Enlazado texto={ex.comentario} /></p>}
                {adj.map((a) => <Medio key={a.id} a={a} />)}
                {lineas.map((l, i) => <span key={i} className={"frm-linea " + EF[l.efecto].cls}>{EF[l.efecto].s}{l.efecto === "sumar" || l.efecto === "restar" ? num(l.puntos) : ""} {l.detalle !== textoValor(p, v) ? l.detalle : ""}</span>)}
                {p.cfg?.manual && porPreguntas && (respondida(v) || misInts.length > 0) && (
                  <NotaPregunta key={hum?.rid === rid ? "h" : "0"} max={p.cfg.manual.max} ia={r.ia?.criterios.find((k) => k.id === p.id) ?? null} puntos={r.puntos_manual?.[p.id]}
                    nota={humana?.criterios?.[p.id]?.nota ?? ""} editor={editor} soloPersona={p.tipo === "video" || p.tipo === "audio"}
                    onPuntos={(x) => ponerNota10(p.id, x)} onNota={(x) => guardarNotaPregunta(p.id, x)} />
                )}
                {p.cfg?.manual?.criterios && porPreguntas && (respondida(v) || misInts.length > 0) && <small className="frm-mut">Qué valorar: {p.cfg.manual.criterios}</small>}
                {p.cfg?.manual && !porPreguntas && respondida(v) && (
                  <div className="frm-manual">
                    <label>Puntuación de la revisión <input type="number" min={0} max={p.cfg.manual.max} disabled={!editor} defaultValue={r.puntos_manual?.[p.id] ?? ""} onBlur={(e) => ponerManual(p, e.target.value)} /> / {p.cfg.manual.max}</label>
                    {p.cfg.manual.criterios && <small className="frm-mut">Qué valorar: {p.cfg.manual.criterios}</small>}
                  </div>
                )}
              </article>
            );
          })}
        </section>
        <aside>
          <h2>Puntuación</h2>
          {!r.desglose?.length && !manuales.length ? <p className="frm-mut">Ninguna respuesta suma, resta ni elimina.</p> : (
            <ul className="frm-desglose">
              {r.desglose?.map((l, i) => <li key={i} className={EF[l.efecto].cls}><span className="v">{EF[l.efecto].s}{l.efecto === "sumar" || l.efecto === "restar" ? num(l.puntos) : ""}</span><span><b>{l.titulo}</b> {l.detalle}{l.dim ? ` · ${l.dim}` : ""}</span></li>)}
              {manuales.map((p) => <li key={p.id} className={r.puntos_manual?.[p.id] != null ? "good" : "pend"}><span className="v">{r.puntos_manual?.[p.id] != null ? `+${num(r.puntos_manual[p.id])}` : "?"}</span><span><b>{p.titulo}</b> revisión</span></li>)}
              <li className="tot"><span className="v">{num(r.puntos_total)}</span><span>Total</span></li>
            </ul>
          )}
          {Object.keys(r.dims ?? {}).length > 0 && <><h3>Perfiles</h3><ul className="frm-desglose">{Object.entries(r.dims).sort((a, b) => b[1] - a[1]).map(([k, v]) => <li key={k}><span className="v">{num(v)}</span><span>{k}</span></li>)}</ul></>}
          {r.final_id && <p className="frm-mut">Pantalla final: «{c.finales.find((x) => x.id === r.final_id)?.titulo ?? r.final_id}»</p>}
          {!!r.avisos?.some((x) => !x.saltado) && (<>
            <h2>Tareas automáticas y recordatorios</h2>
            <ul className="frm-avisos">
              {r.avisos.filter((x) => !x.saltado).map((x, i) => (
                <li key={i} className={x.ok ? "ok" : "ko"}>
                  <span>{x.tipo === "email" ? "✉️" : "💬"}</span>
                  <span><b>{x.recordatorio ? "⏰ " : ""}{x.nombre || (x.recordatorio ? "Recordatorio" : x.tipo === "email" ? "Email" : "WhatsApp")}</b> → {x.para ?? "—"}<br />
                    <small>{x.ok ? "Enviado" : x.error ?? "No enviado"} · {new Date(x.at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}</small></span>
                </li>
              ))}
            </ul>
          </>)}
          <h2>Origen</h2>
          {Object.keys(r.ocultos ?? {}).length || Object.keys(r.params ?? {}).length ? (
            <dl className="frm-dl">
              {Object.entries(r.ocultos ?? {}).map(([k, v]) => <div key={"o" + k}><dt>{k}</dt><dd>{v || "—"}</dd></div>)}
              {Object.entries(r.params ?? {}).filter(([k]) => k !== "prueba" && !c.ocultos?.some((o) => o.param === k)).map(([k, v]) => <div key={"p" + k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          ) : <p className="frm-mut">Sin datos de origen en el enlace.</p>}
        </aside>
      </div>
    </div>
  );
}
