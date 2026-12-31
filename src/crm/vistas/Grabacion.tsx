"use client";
// Página de una llamada grabada: el vídeo (sin salir de la app), la transcripción por quién habla (al pulsar una frase el vídeo salta ahí),
// el resumen con IA, la puntuación y los puntos a comprobar de su tipo, las métricas que se rellenan solas y sus etiquetas.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerEquipo } from "@/ventas/datos";
import type { Persona } from "@/ventas/logica";
import { leerPersonas } from "../datos";
import { duracion, ESTADOS_GRAB, fnGrab, guardarGrabacion, leerGrabacion, leerGrupos, leerTipos, mmss, PROVEEDOR, TEMPERATURA, type Grabacion as G, type GrupoEquipo, type TipoLlamada } from "../grabaciones";
import { fHora, nombreDe, type PersonaCrm } from "../tipos";
import { Chip } from "./Cabecera";
import { Nota } from "./VistaGrabaciones";
import { leerSistema, type CriterioSc } from "@/sistemas/datos";
import { EvaluacionScorecard } from "@/sistemas/Evaluacion";
import { FeedbackLlamada } from "@/pantallas/FeedbackLlamada";
import { BloqueRevision } from "@/closer/Revision";

type Pest = "resumen" | "analisis" | "transcripcion";

export function Grabacion({ id }: { id: string }) {
  const { sesion, editor, aviso } = useMarketing();
  const [g, setG] = useState<(G & { mkt_personas?: { nombre: string | null; instagram: string | null } | null }) | null | undefined>(undefined);
  const [tipos, setTipos] = useState<TipoLlamada[]>([]);
  const [eq, setEq] = useState<Persona[]>([]);
  const [grupos, setGrupos] = useState<GrupoEquipo[]>([]);
  const [video, setVideo] = useState<string | null>(null);
  const [errVideo, setErrVideo] = useState<string | null>(null);
  const [pest, setPest] = useState<Pest>("resumen");
  const [ahora, setAhora] = useState(0);
  const [buscar, setBuscar] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const seguir = useRef(true);

  const cargar = useCallback(() => {
    leerGrabacion(id).then((x) => {
      setG(x);
      if (x?.video) fnGrab<{ url: string }>("enlace_video", { empresa: x.empresa_id, id: x.id }).then((r) => setVideo(r.url), (e) => setErrVideo(e.message));
    }, (e) => { aviso(e.message); setG(null); });
  }, [id, aviso]);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    leerTipos(sesion.empresaId).then(setTipos, () => {});
    leerGrupos(sesion.empresaId).then(setGrupos, () => {});
    leerEquipo(sesion.empresaId).then(setEq, () => {});
  }, [sesion.empresaId]);

  const ir = (s: number | null | undefined) => {
    if (s == null) return;
    const v = ref.current;
    if (!v) return;
    v.currentTime = Math.max(0, s - 1);
    void v.play().catch(() => {});
    seguir.current = true;
  };

  // Criterios de la scorecard del tipo (la de Sistemas si el tipo usa una).
  const tipoG = tipos.find((t) => t.id === g?.tipo_id) ?? null;
  const [critSis, setCritSis] = useState<{ id: string; criterios: CriterioSc[] } | null>(null);
  const sid = tipoG?.scorecard_id ?? null;
  useEffect(() => { if (sid) leerSistema(sid).then((s) => setCritSis({ id: sid, criterios: s?.scorecard.criterios ?? [] }), () => {}); }, [sid]);

  const lineas = useMemo(() => g?.transcripcion ?? [], [g]);
  const activa = useMemo(() => { let i = -1; for (let k = 0; k < lineas.length && lineas[k].s <= ahora; k++) i = k; return i; }, [lineas, ahora]);
  // La transcripción acompaña al vídeo (si no se está moviendo a mano).
  useEffect(() => {
    if (pest !== "transcripcion" || !seguir.current || activa < 0 || buscar) return;
    const el = lista.current?.querySelector<HTMLElement>(`[data-i="${activa}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activa, pest, buscar]);

  if (g === undefined) return <p className="crm-vacio">Cargando…</p>;
  if (!g) return <p className="crm-vacio">No existe esta llamada. <Link href="/llamadas">Volver</Link></p>;

  const tipo = tipos.find((t) => t.id === g.tipo_id) ?? null;
  const e = ESTADOS_GRAB[g.estado];
  const r = g.resumen;
  const a = g.analisis;
  // Puntuación con la scorecard del tipo: la IA a un lado y la persona al otro.
  const crit: CriterioSc[] = sid && critSis?.id === sid && critSis.criterios.length ? critSis.criterios : tipo?.criterios.length ? tipo.criterios : a?.criterios.map((k) => ({ id: k.id, nombre: k.nombre, max: k.max })) ?? [];
  const puntuar = crit.length > 0 && (
    <EvaluacionScorecard criterios={crit} ia={a} origen="llamada" refId={g.id} empresaId={g.empresa_id} scorecardId={sid} puedeEditar={editor}
      titulo="Puntuación" sinIA={a ? "La IA no puntuó este criterio" : "Aún sin análisis de la IA"} />
  );
  const nombreEq = (pid: string) => eq.find((p) => p.id === pid)?.nombre ?? "—";
  const grupo = grupos.find((x) => x.id === g.grupo_id) ?? null;
  const con = g.es_equipo ? `Reunión de equipo${grupo ? " · " + grupo.nombre : ""}` : g.mkt_personas?.nombre ?? g.invitados?.[0]?.nombre ?? g.invitados?.[0]?.email ?? null;
  const q = buscar.trim().toLowerCase();
  const hallados = q ? lineas.map((l, i) => ({ l, i })).filter(({ l }) => l.t.toLowerCase().includes(q) || l.q.toLowerCase().includes(q)) : null;

  const buscarYa = async () => {
    setOcupado(true);
    try { const x = await fnGrab<{ estado: string }>("recoger_una", { empresa: g.empresa_id, id: g.id }); aviso(x.estado === "lista" ? "✓ Grabación recogida" : "Aún no está: " + (ESTADOS_GRAB[x.estado as keyof typeof ESTADOS_GRAB]?.t ?? x.estado)); cargar(); }
    catch (x) { aviso((x as Error).message); }
    setOcupado(false);
  };
  const automatizarYa = async () => {
    if (g.automatizaciones?.some((h) => h.cumple) && !window.confirm("Algunas ya se hicieron en esta llamada. ¿Repetirlas todas (puede duplicar notas o avisos)?")) return;
    setOcupado(true);
    try { await fnGrab("automatizar", { empresa: g.empresa_id, id: g.id, forzar: true }); aviso("✓ Automatizaciones lanzadas"); cargar(); }
    catch (x) { aviso((x as Error).message); }
    setOcupado(false);
  };
  const analizar = async () => {
    setOcupado(true);
    try { await fnGrab("analizar", { empresa: g.empresa_id, id: g.id }); aviso("✓ Analizada de nuevo"); cargar(); }
    catch (x) { aviso((x as Error).message); }
    setOcupado(false);
  };

  return (
    <div className="gr">
      <Link href="/llamadas" className="crm-volver">‹ Grabaciones</Link>
      <div className="crm-per">
        <h1>{con ?? g.titulo ?? "Llamada"}</h1>
        {tipo && <Chip t={tipo.nombre} c={tipo.color} />}
        <Chip t={e.t} c={e.c} />
        {a && <Nota total={a.total} max={a.max} />}
        <div className="crm-datos">
          <span>{fHora(g.inicio)}</span>
          {g.duracion_s && <span>{duracion(g.duracion_s)}</span>}
          <span>{PROVEEDOR[g.proveedor] ?? g.proveedor}</span>
          <span>Equipo: {(g.equipo_ids?.length ? g.equipo_ids : g.equipo_id ? [g.equipo_id] : []).map(nombreEq).join(", ") || "—"}</span>
          {g.cliente_id && <span>Clienta{g.semana ? ` · semana ${g.semana}` : ""}</span>}
          {g.persona_id && <Link href={`/crm/persona/${g.persona_id}`}>Abrir ficha del CRM ›</Link>}
          {g.cliente_id && <Link href={`/clientes/ficha/${g.cliente_id}/planificacion`}>Ficha de clienta ›</Link>}
        </div>
      </div>

      {g.estado !== "lista" && (
        <div className="crm-aviso">
          {g.estado === "programada" && (g.activacion?.ok === false
            ? <>⚠ <b>Esta llamada no se grabará sola:</b> {g.activacion.motivo}</>
            : <>Cuando acabe la llamada, la grabación y la transcripción aparecerán aquí solas (Google o Zoom tardan unos minutos en prepararlas).</>)}
          {g.estado === "esperando" && <>{g.motivo ?? "Preparando la grabación"}. Se vuelve a mirar sola cada pocos minutos.</>}
          {g.estado === "sin_grabacion" && <><b>Sin grabación:</b> {g.motivo}</>}
          {g.estado === "error" && <><b>No se pudo recoger:</b> {g.motivo}</>}
          {g.estado !== "programada" && <> <button className="btn" disabled={ocupado} onClick={buscarYa} style={{ marginLeft: 8 }}>{ocupado ? "Buscando…" : "Buscar ahora"}</button></>}
          {g.url && g.estado === "programada" && <> · <a href={g.url} target="_blank" rel="noreferrer">Enlace de la videollamada</a></>}
        </div>
      )}

      <div className="gr-cuerpo">
        <div className="gr-izq">
          {g.video ? (
            video ? (
              <video ref={ref} className={"gr-video" + (g.video.tipo === "audio" ? " gr-audio" : "")} src={video} controls preload="metadata" playsInline onTimeUpdate={(ev) => setAhora(Math.floor(ev.currentTarget.currentTime))} />
            ) : <div className="gr-video gr-sin">{errVideo ? `No se pudo abrir el vídeo: ${errVideo}` : "Cargando vídeo…"}</div>
          ) : g.estado === "lista" ? <div className="gr-video gr-sin">Esta llamada no tiene vídeo (solo transcripción).</div> : null}
          {g.video?.ver && <a className="gr-ext" href={g.video.ver} target="_blank" rel="noreferrer">Abrir el original en {g.proveedor === "zoom" ? "Zoom" : "Drive"} ↗</a>}
          {g.video?.tipo === "audio" && <p className="m">Solo audio: grabado con la extensión de Chrome.</p>}

          {(() => {
            const e = eq.find((p) => p.id === g.equipo_id);
            return <FeedbackLlamada grabacionId={g.id} equipo={e ? { id: e.id, nombre: e.nombre, email: e.email } : null}
              con={g.mkt_personas?.nombre ?? g.invitados?.[0]?.nombre ?? null} hay={g.estado === "lista"}
              sobre={g.mkt_personas?.nombre ? `llamada con ${g.mkt_personas.nombre}` : g.titulo ?? "llamada"} />;
          })()}

          {!!r?.momentos?.length && (
            <section className="crm-sec">
              <h2>📍 Momentos</h2>
              <ul className="gr-momentos">
                {r.momentos.map((m, i) => <li key={i}><button onClick={() => ir(m.s)}><b>{mmss(m.s)}</b> {m.t}</button></li>)}
              </ul>
            </section>
          )}

          <section className="crm-sec">
            <h2>🏷️ Etiquetas<span className="sp" />{editor && !editando && <button className="btn mini" onClick={() => setEditando(true)}>Cambiar</button>}</h2>
            {editando ? <Etiquetas g={g} tipos={tipos} eq={eq} grupos={grupos} onListo={async (cambia) => { setEditando(false); if (cambia) { cargar(); if (g.estado === "lista") await analizar(); } }} /> : (
              <dl className="crm-dl">
                <dt>Tipo</dt><dd>{tipo?.nombre ?? "Sin tipo"}</dd>
                <dt>Equipo</dt><dd>{(g.equipo_ids?.length ? g.equipo_ids : g.equipo_id ? [g.equipo_id] : []).map(nombreEq).join(", ") || "—"}</dd>
                <dt>Con</dt><dd>{g.es_equipo ? `Reunión interna del equipo ${grupo?.nombre ?? "(sin elegir: solo la ven admin y quienes estuvieron)"}` : g.persona_id && g.mkt_personas?.nombre ? <Link href={`/crm/persona/${g.persona_id}`}>{g.mkt_personas.nombre} · ficha completa ›</Link> : g.mkt_personas?.nombre ?? "Sin enlazar al CRM"}</dd>
                {g.cliente_id && <><dt>Semana</dt><dd>{g.semana ?? "—"}</dd></>}
                {!!g.participantes?.length && <><dt>Hablaron</dt><dd>{g.participantes.map((p) => p.nombre).join(", ")}</dd></>}
              </dl>
            )}
            {editor && g.estado === "lista" && !editando && <button className="btn mini" disabled={ocupado} onClick={analizar} style={{ marginTop: 10 }}>{ocupado ? "Analizando…" : "↻ Volver a analizar con IA"}</button>}
          </section>

          {g.cita_id && <BloqueRevision citaId={g.cita_id} hecha={false} grabacionId={g.id} compacto
            nombre={g.mkt_personas?.nombre ?? g.titulo ?? "llamada"} onCambio={() => window.dispatchEvent(new Event("fmp-revisiones"))} />}

          {(!!g.automatizaciones?.length || (editor && g.estado === "lista")) && (
            <section className="crm-sec">
              <h2>⚡ Automatizaciones<span className="sp" />{editor && g.estado === "lista" && <button className="btn mini" disabled={ocupado} onClick={automatizarYa}>{ocupado ? "…" : "Lanzar ahora"}</button>}</h2>
              {!g.automatizaciones?.length ? <p className="m">Ninguna se ha lanzado en esta llamada. Se configuran en <Link href="/llamadas/automatizaciones">Llamadas › Automatizaciones</Link>.</p> : (
                <ul className="gr-auto">
                  {g.automatizaciones.map((h) => (
                    <li key={h.id}>
                      <b>{h.cumple ? (h.ok ? "✓" : "⚠") : "–"} {h.nombre}</b>
                      {!h.cumple ? <span className="m"> · no se cumplían las condiciones</span> : h.acciones.map((x, i) => <div key={i} className="m" style={{ color: x.ok ? undefined : "#d93025" }}>{x.ok ? "· " : "✗ "}{x.detalle ?? x.tipo}</div>)}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <div className="gr-der">
          <nav className="crm-tabs gr-tabs">
            {([["resumen", "Resumen"], ["analisis", "Puntuación y métricas"], ["transcripcion", `Transcripción${lineas.length ? "" : " (vacía)"}`]] as [Pest, string][]).map(([k, t]) => (
              <button key={k} className={"crm-tab" + (pest === k ? " on" : "")} onClick={() => setPest(k)}>{t}</button>
            ))}
          </nav>

          {pest === "resumen" && (
            !r || r.error ? <p className="crm-pronto">{r?.error ? `La IA no pudo resumirla: ${r.error}` : g.estado === "lista" ? "Sin resumen (no hay transcripción)." : "El resumen aparecerá cuando se recoja la grabación."}</p> : (
              <div className="gr-res">
                {(r.resultado || r.temperatura) && <p className="gr-resultado">{r.resultado}{r.temperatura && <span style={{ color: TEMPERATURA[r.temperatura]?.c }}> · {TEMPERATURA[r.temperatura]?.t}</span>}</p>}
                {r.resumen && <p>{r.resumen}</p>}
                {r.nota && <div className="gr-nota-crm"><b>Nota para el CRM</b><p>{r.nota}</p></div>}
                <Lista t="Puntos clave" l={r.puntos} />
                <Lista t="Objeciones" l={r.objeciones} />
                <Lista t="Siguientes pasos" l={r.siguientes} />
                {Object.entries(r.informes ?? {}).map(([t, x]) => <div key={t} className="gr-nota-crm"><b>📄 {t}</b><p style={{ whiteSpace: "pre-wrap" }}>{x}</p></div>)}
                {g.resumen_modelo && <p className="m">Hecho con IA ({g.resumen_modelo}).</p>}
              </div>
            )
          )}

          {pest === "analisis" && (
            !a ? (
              <div className="gr-res">
                <p className="crm-pronto">{tipo ? "El análisis de la IA aparecerá cuando se recoja la grabación." : "Ponle un tipo de llamada (Etiquetas) para puntuarla con sus criterios."}</p>
                {puntuar}
              </div>
            ) : (
              <div className="gr-res">
                {puntuar}
                {!!a.comprobar.length && (
                  <section>
                    <h3>Puntos a comprobar ({a.comprobar.filter((c) => c.ok).length}/{a.comprobar.length})</h3>
                    <ul className="gr-check">
                      {a.comprobar.map((c) => (
                        <li key={c.id} className={c.ok ? "si" : c.ok === false ? "no" : ""}>
                          <span aria-hidden>{c.ok ? "✅" : c.ok === false ? "❌" : "❔"}</span>
                          <div><b>{c.texto}</b>{c.evidencia && <p className="m">«{c.evidencia}»</p>}</div>
                          {c.s != null && <button className="btn mini" onClick={() => ir(c.s)}>▶ {mmss(c.s)}</button>}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {tipo && !!tipo.metricas.length && (
                  <section>
                    <h3>Métricas</h3>
                    <dl className="crm-dl">
                      {tipo.metricas.map((m) => {
                        const v = a.metricas?.[m.id];
                        return <div key={m.id} style={{ display: "contents" }}><dt>{m.nombre}</dt><dd>{v === null || v === undefined ? <span className="m">—</span> : v === true ? "Sí" : v === false ? "No" : String(v)}</dd></div>;
                      })}
                    </dl>
                  </section>
                )}
              </div>
            )
          )}

          {pest === "transcripcion" && (
            !lineas.length ? <p className="crm-pronto">{g.estado === "lista" ? "Esta llamada no tiene transcripción." : "La transcripción aparecerá cuando se recoja la grabación."}</p> : (
              <>
                <input type="search" className="gr-buscar" placeholder="Buscar en la transcripción" value={buscar} onChange={(ev) => setBuscar(ev.target.value)} />
                {hallados && <p className="m">{hallados.length} {hallados.length === 1 ? "frase" : "frases"}</p>}
                <div className="gr-trans" ref={lista} onWheel={() => { seguir.current = false; }} onTouchMove={() => { seguir.current = false; }}>
                  {(hallados ?? lineas.map((l, i) => ({ l, i }))).map(({ l, i }) => (
                    <button key={i} data-i={i} className={"gr-linea" + (i === activa ? " on" : "")} onClick={() => ir(l.s)}>
                      <span className="gr-t">{mmss(l.s)}</span>
                      <span><b>{l.q}</b> {q ? marcar(l.t, q) : l.t}</span>
                    </button>
                  ))}
                </div>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function Lista({ t, l }: { t: string; l?: string[] }) {
  if (!l?.length) return null;
  return <><h3>{t}</h3><ul>{l.map((x, i) => <li key={i}>{x}</li>)}</ul></>;
}
function marcar(t: string, q: string) {
  const i = t.toLowerCase().indexOf(q);
  if (i < 0) return t;
  return <>{t.slice(0, i)}<mark>{t.slice(i, i + q.length)}</mark>{t.slice(i + q.length)}</>;
}

/** Cambiar las etiquetas: tipo, quién del equipo, con quién (lead o clienta del CRM) o reunión interna. */
function Etiquetas({ g, tipos, eq, grupos, onListo }: { g: G & { mkt_personas?: { nombre: string | null } | null }; tipos: TipoLlamada[]; eq: Persona[]; grupos: GrupoEquipo[]; onListo: (cambia: boolean) => void }) {
  const { sesion, aviso } = useMarketing();
  const [tipo, setTipo] = useState(g.tipo_id ?? "");
  const [equipo, setEquipo] = useState<string>(g.equipo_id ?? "");
  const [otros, setOtros] = useState<string[]>((g.equipo_ids ?? []).filter((x) => x !== g.equipo_id));
  const [interna, setInterna] = useState(g.es_equipo);
  const [grupo, setGrupo] = useState(g.grupo_id ?? "");
  const [persona, setPersona] = useState<{ id: string; nombre: string } | null>(g.persona_id ? { id: g.persona_id, nombre: g.mkt_personas?.nombre ?? "Persona" } : null);
  const [q, setQ] = useState("");
  const [hall, setHall] = useState<PersonaCrm[]>([]);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim().length < 2) setHall([]);
      else leerPersonas(sesion.empresaId, { q }).then((r) => setHall(r.filas.slice(0, 8)), () => {});
    }, 300);
    return () => clearTimeout(t);
  }, [q, sesion.empresaId]);
  const guardar = async () => {
    setGuardando(true);
    try {
      const ids = [...new Set([equipo, ...otros].filter(Boolean))];
      const cambiaPersona = (persona?.id ?? null) !== g.persona_id || interna !== g.es_equipo;
      await guardarGrabacion(g.id, { tipo_id: tipo || null, equipo_id: equipo || null, equipo_ids: ids, es_equipo: interna, grupo_id: interna ? grupo || null : null, persona_id: interna ? null : persona?.id ?? null,
        // Con otra persona se vuelve a mirar si es clienta y en qué semana está.
        ...(cambiaPersona ? { cliente_id: null, semana: null } : {}) });
      aviso("Etiquetas guardadas");
      onListo(true);
    } catch (e) { aviso((e as Error).message); setGuardando(false); }
  };
  return (
    <div className="gr-etq">
      <label>Tipo de llamada
        <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Sin tipo (la IA lo elige)</option>
          {tipos.filter((t) => t.activo || t.id === tipo).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
      </label>
      <label>Closer o coach
        <select value={equipo} onChange={(e) => setEquipo(e.target.value)}>
          <option value="">—</option>
          {eq.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
      </label>
      <fieldset><legend>También estuvieron</legend>
        {eq.filter((p) => p.activo && p.id !== equipo).map((p) => (
          <label key={p.id} className="gr-ck"><input type="checkbox" checked={otros.includes(p.id)} onChange={(e) => setOtros(e.target.checked ? [...otros, p.id] : otros.filter((x) => x !== p.id))} />{p.nombre}</label>
        ))}
      </fieldset>
      <label className="gr-ck"><input type="checkbox" checked={interna} onChange={(e) => setInterna(e.target.checked)} />Reunión de equipo (sin lead ni clienta)</label>
      {interna && (
        <label>Qué equipo
          <select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
            <option value="">Sin elegir (solo admin y quienes estuvieron)</option>
            {grupos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
          <small className="m" style={{ fontWeight: 500 }}>Solo la verán las personas de ese equipo, quienes estuvieron y los administradores.</small>
        </label>
      )}
      {!interna && (
        <label>Lead o clienta
          {persona ? <span className="gr-per">{persona.nombre} <button type="button" className="crm-mas" onClick={() => setPersona(null)}>cambiar</button></span> : (
            <>
              <input type="search" placeholder="Buscar en el CRM por nombre, email, @…" value={q} onChange={(e) => setQ(e.target.value)} />
              {!!hall.length && <ul className="gr-hall">{hall.map((p) => <li key={p.id}><button type="button" onClick={() => { setPersona({ id: p.id, nombre: nombreDe(p) }); setQ(""); }}>{nombreDe(p)} <span className="m">{p.email ?? (p.instagram ? "@" + p.instagram : "")}</span></button></li>)}</ul>}
            </>
          )}
        </label>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn primary" disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : g.estado === "lista" ? "Guardar y volver a analizar" : "Guardar"}</button>
        <button className="btn ghost" onClick={() => onListo(false)}>Cancelar</button>
      </div>
    </div>
  );
}
