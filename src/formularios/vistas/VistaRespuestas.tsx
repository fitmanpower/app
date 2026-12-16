"use client";
// Respuestas de un formulario: ordenadas por puntuación, con filtros por estado, búsqueda, cambio rápido de estado y exportación.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { guardarRevision, leerFormulario, leerRespuestas, type Estado, type Formulario, type RespuestaFila } from "../datos";
import { descarteDe, verEstado, type EstadoDef } from "../estados";
import { esPantalla, extrasDe, normalizar, textoValor, type Contenido, type Pregunta, type Respuestas } from "../motor";

const fecha = (d: string) => new Date(d).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-ES");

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

function csv(c: Contenido, rs: RespuestaFila[], f: Formulario) {
  const ps = c.preguntas.filter((p) => !esPantalla(p));
  const ocultos = [...new Set(rs.flatMap((r) => Object.keys(r.ocultos ?? {})))];
  const cab = ["Fecha", "Estado", "Puntos total", "Puntos automáticos", "Puntos revisión", "Eliminado por reglas", "Nombre", "Email", "Teléfono", ...ocultos, ...ps.map((p) => p.titulo || p.tipo), "Nota interna", "Ficha"];
  const esc = (v: unknown) => { const s = String(v ?? ""); return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const filas = rs.map((r) => [
    new Date(r.completada_at ?? r.created_at).toLocaleString("es-ES"), r.fase === "completa" ? verEstado(f.estados, r.estado).t : "a medias", num(r.puntos_total), num(r.puntos_auto),
    num(r.puntos_total - r.puntos_auto), r.eliminado_auto ? "sí" : "no", r.nombre, r.email, r.telefono,
    ...ocultos.map((k) => r.ocultos?.[k] ?? ""),
    ...ps.map((p) => celda(p, r.respuestas)),
    r.nota, `${window.location.origin}/formularios/${f.id}/respuestas/${r.id}`,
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

  const leer = () => Promise.all([leerFormulario(id), leerRespuestas(id)]).then(([x, r]) => { setF(x); setRs(r); }, (e) => setError(String(e.message ?? e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [id]);

  const c = useMemo(() => (f ? normalizar(f.publicado ?? f.borrador) : null), [f]);
  const lista = useMemo(() => {
    if (!rs || !c) return [];
    const t = q.trim().toLowerCase();
    return rs.filter((r) => r.fase === fase && (pruebas || !r.params?.prueba) && (estado === "todos" || r.estado === estado)
      && (!t || [r.nombre, r.email, r.telefono, r.nota, ...Object.values(r.ocultos ?? {}), ...c.preguntas.map((p) => textoValor(p, r.respuestas[p.id]))].some((x) => String(x ?? "").toLowerCase().includes(t))));
  }, [rs, c, q, estado, fase, pruebas]);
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

  const cambiarEstado = async (r: RespuestaFila, e: Estado) => {
    setRs((x) => x?.map((y) => (y.id === r.id ? { ...y, estado: e } : y)) ?? null);
    try { await guardarRevision(r.id, { estado: e }); } catch (err) { aviso("No se pudo cambiar: " + (err as Error).message); leer(); }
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
        <button type="button" className="btn mini" onClick={() => csv(c, lista, f)} disabled={!lista.length}>Exportar CSV ({lista.length})</button>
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

      {!lista.length ? <div className="empty">{rs.length ? "Nada con estos filtros." : "Todavía no hay respuestas."}</div> : (
        <div className="frm-tabla-w">
          <table className="frm-tabla">
            <thead><tr><th>#</th><th>Persona</th><th className="n">Puntos</th><th>Estado</th>{conOcultos.slice(0, 2).map((o) => <th key={o.id}>{o.nombre}</th>)}<th>Fecha</th></tr></thead>
            <tbody>
              {lista.map((r, i) => (
                <tr key={r.id} className={r.estado === descarteDe(f.estados) ? "elim" : ""}>
                  <td className="mut">{i + 1}</td>
                  <td><Link href={`/formularios/${id}/respuestas/${r.id}`} className="frm-persona"><b>{r.nombre || r.email || "Sin nombre"}</b>
                    <span>{[r.email, r.telefono].filter(Boolean).join(" · ")}</span>
                    {r.params?.prueba && <span className="pill">Prueba</span>}</Link></td>
                  <td className="n"><b>{num(r.puntos_total)}</b>{faltaRevisar(c, r) && r.fase === "completa" && <span className="frm-falta" title="Tiene preguntas para puntuar a mano">✍ por revisar</span>}</td>
                  <td>
                    {r.fase === "completa" ? (editor ? (
                      <select className={"frm-estado-sel est-" + verEstado(est, r.estado).color} value={r.estado} onChange={(e) => cambiarEstado(r, e.target.value)}>
                        {(est.some((e) => e.k === r.estado) ? est : [...est, verEstado(est, r.estado)]).map((e) => <option key={e.k} value={e.k}>{e.t}</option>)}
                      </select>) : <span className={"est est-" + verEstado(est, r.estado).color}>{verEstado(est, r.estado).t}</span>)
                      : <span className="pill">A medias</span>}
                    {r.eliminado_auto && <span className="frm-mut" title="Lo eliminó una regla"> ⛔</span>}
                  </td>
                  {conOcultos.slice(0, 2).map((o) => <td key={o.id} className="mut">{r.ocultos?.[o.nombre] || "—"}</td>)}
                  <td className="mut">{fecha(r.completada_at ?? r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
