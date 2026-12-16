"use client";
// Ficha de una respuesta: puntuación y desglose, estado, nota interna, puntuación a mano (vídeo, test con IA…),
// todas las respuestas con sus vídeos/audios y la conversación completa de cada intento del test con IA.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import {
  borrarRespuesta, guardarRevision, leerArchivos, leerFormulario, leerIntentos, leerRespuesta, urlArchivo,
  type Archivo, type Estado, type Formulario, type Intento, type RespuestaFila,
} from "../datos";
import { esPantalla, extrasDe, normalizar, respondida, textoValor, type Pregunta } from "../motor";
import { descarteDe, verEstado } from "../estados";

const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-ES");
const fecha = (d: string) => new Date(d).toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const EF: Record<string, { s: string; cls: string }> = { sumar: { s: "+", cls: "good" }, restar: { s: "−", cls: "bad" }, eliminar: { s: "⛔", cls: "elim" } };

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

export function FichaRespuesta({ id, rid }: { id: string; rid: string }) {
  const { editor, aviso } = useMarketing();
  const router = useRouter();
  const [f, setF] = useState<Formulario | null>(null);
  const [r, setR] = useState<RespuestaFila | null>(null);
  const [arch, setArch] = useState<Archivo[]>([]);
  const [ints, setInts] = useState<Intento[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [borrar, setBorrar] = useState(false);

  useEffect(() => {
    Promise.all([leerFormulario(id), leerRespuesta(rid), leerArchivos(rid), leerIntentos(rid)]).then(([a, b, c, d]) => {
      if (!a || !b) { setError("No se encuentra esta respuesta."); return; }
      setF(a); setR(b); setArch(c); setInts(d); setNota(b.nota ?? "");
    }, (e) => setError(String(e.message ?? e)));
  }, [id, rid]);

  const c = useMemo(() => (f && r ? normalizar(r.params?.prueba ? f.borrador : (f.publicado ?? f.borrador)) : null), [f, r]);
  if (error) return <div className="empty">{error}</div>;
  if (!f || !r || !c) return <div className="empty">Cargando…</div>;

  const guardar = async (x: Partial<Pick<RespuestaFila, "estado" | "nota" | "puntos_manual">>) => {
    const antes = r;
    const manual = x.puntos_manual ?? r.puntos_manual;
    const sumaManual = Object.values(manual ?? {}).reduce((s, n) => s + (Number(n) || 0), 0);
    setR({ ...r, ...x, puntos_total: r.puntos_auto + sumaManual });
    try { await guardarRevision(r.id, x); } catch (e) { setR(antes); aviso("No se pudo guardar: " + (e as Error).message); }
  };
  const ponerManual = (p: Pregunta, v: string) => {
    const m = { ...(r.puntos_manual ?? {}) };
    if (v === "") delete m[p.id];
    else m[p.id] = Math.max(-1000, Math.min(Number(v), p.cfg?.manual?.max ?? 1000));
    guardar({ puntos_manual: m });
  };
  const manuales = c.preguntas.filter((p) => p.cfg?.manual && respondida(r.respuestas[p.id]));
  const sumaManual = Object.values(r.puntos_manual ?? {}).reduce((s, n) => s + (Number(n) || 0), 0);

  return (
    <div className="frm-ficha">
      <div className="bar">
        <Link href={`/formularios/${id}/respuestas`} className="btn ghost mini">← Respuestas de {f.nombre}</Link><span className="sp" />
        {editor && (borrar
          ? <><span className="frm-mut">¿Borrar esta respuesta?</span><button type="button" className="btn mini danger" onClick={async () => { await borrarRespuesta(r.id); router.push(`/formularios/${id}/respuestas`); }}>Sí, borrar</button><button type="button" className="btn mini ghost" onClick={() => setBorrar(false)}>No</button></>
          : <button type="button" className="btn mini ghost" onClick={() => setBorrar(true)}>Borrar</button>)}
      </div>

      <div className="frm-ficha-cab">
        <div>
          <h1>{r.nombre || r.email || "Sin nombre"}</h1>
          <p className="sub">{[r.email, r.telefono].filter(Boolean).join(" · ")}{r.telefono && <> · <a href={`https://wa.me/${r.telefono.replace(/[^\d]/g, "")}`} target="_blank" rel="noopener">WhatsApp</a></>}</p>
          <p className="frm-mut">{r.fase === "completa" ? `Enviado el ${fecha(r.completada_at ?? r.created_at)}` : `A medias · empezó el ${fecha(r.created_at)}`}{r.params?.prueba ? " · PRUEBA" : ""}</p>
        </div>
        <div className="frm-total"><b>{num(r.puntos_total)}</b><span>puntos</span><small>{num(r.puntos_auto)} automáticos{manuales.length ? ` + ${num(sumaManual)} de la revisión` : ""}</small></div>
      </div>

      {r.fase === "completa" && (
        <div className="frm-revision">
          <div className="frm-seg">
            {(f.estados.some((e) => e.k === r.estado) ? f.estados : [...f.estados, verEstado(f.estados, r.estado)]).map((e) => (
              <button key={e.k} type="button" aria-pressed={r.estado === e.k} disabled={!editor} className={r.estado === e.k ? "est-" + e.color : ""} onClick={() => guardar({ estado: e.k as Estado })}>{e.t}</button>
            ))}
          </div>
          {r.eliminado_auto && <p className="frm-aviso-elim">⛔ Las reglas del formulario lo marcaron como eliminado{descarteDe(f.estados) && r.estado !== descarteDe(f.estados) ? " (cambiado a mano)" : ""}.</p>}
          <label className="frm-nota">Nota interna <small>(solo la ve el equipo)</small>
            <textarea rows={3} value={nota} disabled={!editor} onChange={(e) => setNota(e.target.value)} onBlur={() => nota !== r.nota && guardar({ nota })} placeholder="Ej.: buena energía en el vídeo, flojo cerrando la llamada…" /></label>
        </div>
      )}

      <div className="frm-ficha-cols">
        <section>
          <h2>Respuestas</h2>
          {c.preguntas.filter((p) => !esPantalla(p)).map((p) => {
            const v = r.respuestas[p.id];
            const misArch = arch.filter((a) => a.pregunta_id === p.id && v && typeof v === "object" && "archivo" in v && a.id === v.archivo);
            const ex = extrasDe(p, r.respuestas);
            const adj = ex.adjunto ? arch.filter((a) => a.id === ex.adjunto!.archivo) : [];
            const misInts = ints.filter((x) => x.pregunta_id === p.id);
            const lineas = r.desglose?.filter((l) => l.p === p.id) ?? [];
            return (
              <article key={p.id} className={"frm-resp" + (respondida(v) || adj.length ? "" : " vacia")}>
                <h3>{p.titulo || p.tipo}</h3>
                {p.tipo === "roleplay" ? (
                  misInts.length ? misInts.map((it) => (
                    <details key={it.id} className="frm-chat" open={misInts.length === 1}>
                      <summary>Intento {it.n} de {p.cfg?.intentos ?? 2} · {it.mensajes.filter((m) => m.rol === "setter").length} mensajes suyos{it.terminado ? ` · terminó ${it.motivo_fin === "lead" ? "el lead" : it.motivo_fin === "limite" ? "por límite" : "la persona"}` : " · sin terminar"}</summary>
                      <div className="frm-chat-m">{it.mensajes.map((m, i) => <div key={i} className={"ff-burbuja " + m.rol}><small>{m.rol === "lead" ? "Lead (IA)" : "Candidata/o"}</small>{m.t}</div>)}</div>
                    </details>
                  )) : <p className="frm-mut">No hizo el test.</p>
                ) : misArch.length ? misArch.map((a) => <Medio key={a.id} a={a} />)
                  : p.tipo === "medios" && respondida(v) ? (
                    <div className="frm-medios-r">{(Array.isArray(v) ? v : [String(v)]).map((oid) => { const o = p.opciones?.find((x) => x.id === oid); return o ? <figure key={oid}>{o.media?.tipo === "video" ? <video src={o.media.url} muted /> : o.media?.url ? <img src={o.media.url} alt="" /> : null}<figcaption>{o.t}</figcaption></figure> : null; })}</div>
                  ) : <p className="pre">{textoValor(p, v)}</p>}
                {ex.comentario && <p className="pre frm-com"><b>Comentario:</b> {ex.comentario}</p>}
                {adj.map((a) => <Medio key={a.id} a={a} />)}
                {lineas.map((l, i) => <span key={i} className={"frm-linea " + EF[l.efecto].cls}>{EF[l.efecto].s}{l.efecto !== "eliminar" ? num(l.puntos) : ""} {l.detalle !== textoValor(p, v) ? l.detalle : ""}</span>)}
                {p.cfg?.manual && respondida(v) && (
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
              {r.desglose?.map((l, i) => <li key={i} className={EF[l.efecto].cls}><span className="v">{EF[l.efecto].s}{l.efecto !== "eliminar" ? num(l.puntos) : ""}</span><span><b>{l.titulo}</b> {l.detalle}{l.dim ? ` · ${l.dim}` : ""}</span></li>)}
              {manuales.map((p) => <li key={p.id} className={r.puntos_manual?.[p.id] != null ? "good" : "pend"}><span className="v">{r.puntos_manual?.[p.id] != null ? `+${num(r.puntos_manual[p.id])}` : "?"}</span><span><b>{p.titulo}</b> revisión</span></li>)}
              <li className="tot"><span className="v">{num(r.puntos_total)}</span><span>Total</span></li>
            </ul>
          )}
          {Object.keys(r.dims ?? {}).length > 0 && <><h3>Perfiles</h3><ul className="frm-desglose">{Object.entries(r.dims).sort((a, b) => b[1] - a[1]).map(([k, v]) => <li key={k}><span className="v">{num(v)}</span><span>{k}</span></li>)}</ul></>}
          {r.final_id && <p className="frm-mut">Pantalla final: «{c.finales.find((x) => x.id === r.final_id)?.titulo ?? r.final_id}»</p>}
          {!!r.avisos?.length && (<>
            <h2>Tareas automáticas</h2>
            <ul className="frm-avisos">
              {r.avisos.map((x, i) => (
                <li key={i} className={x.ok ? "ok" : "ko"}>
                  <span>{x.tipo === "email" ? "✉️" : "💬"}</span>
                  <span><b>{x.nombre || (x.tipo === "email" ? "Email" : "WhatsApp")}</b> → {x.para ?? "—"}<br />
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
