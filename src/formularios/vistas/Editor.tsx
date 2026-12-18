"use client";
// Editor de un formulario: lista de pantallas a la izquierda, la pregunta elegida en el centro y la vista previa a la derecha.
// Se guarda solo (borrador). Lo que ve la gente no cambia hasta pulsar «Publicar».
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { llamar } from "../api";
import { contarEstados, guardarFormulario, leerCarpetas, leerFormulario, publicar, slugValido, TIPOS_FORM, type Carpeta, type Formulario, type TipoForm } from "../datos";
import { descarteDe, type EstadoDef } from "../estados";
import { criteriosDePreguntas, esPantalla, nid, nombreTipo, nuevaPregunta, TIPOS, type Accion, type Contenido, type Final, type Pregunta, type Criterio, type Recordatorio, type Regla, type Scorecard, type TipoPregunta } from "../motor";
import { Publico } from "../publico/Publico";
import { EditorRico } from "./EditorRico";
import { EditorEstados } from "./EditorEstados";
import { EditorGrupo, resumenGrupo } from "./EditorGrupo";
import { EditorPregunta } from "./EditorPregunta";
import { enlacePublico } from "./VistaFormularios";
import { leerSistemas, type Sistema } from "@/sistemas/datos";
import { useAsistente } from "@/asistente/Contexto";
import { pantallaEditor } from "./asistenteEditor";

type Sel = { t: "p"; id: string } | { t: "finales" } | { t: "reglas" } | { t: "ocultos" } | { t: "acciones" } | { t: "recordatorios" } | { t: "scorecard" } | { t: "ajustes" };

/** Avisos antes de publicar (no bloquean). */
function revisar(c: Contenido): string[] {
  const a: string[] = [];
  c.preguntas.forEach((p, i) => {
    if (!p.titulo.trim()) a.push(`La pantalla ${i + 1} no tiene título.`);
    if (p.opciones && p.opciones.some((o) => !o.t.trim() && !o.media?.url)) a.push(`«${p.titulo || i + 1}» tiene opciones vacías.`);
    if (p.tipo === "medios" && p.opciones?.some((o) => !o.media?.url)) a.push(`«${p.titulo || i + 1}» tiene opciones sin imagen o vídeo.`);
    if (p.tipo === "roleplay" && !p.cfg?.guion?.trim()) a.push(`El test con IA «${p.titulo || i + 1}» no tiene guion: se usará el lead de prueba.`);
  });
  if (!c.finales.some((f) => !f.si?.c?.length && f.min == null && f.max == null && !f.dim)) a.push("No hay ninguna pantalla final sin condiciones (de respaldo).");
  return a;
}

/** onVolver: el editor va dentro de otra pantalla (p. ej. un calendario): «Volver» cierra en vez de ir a Formularios. */
export function Editor({ id, onVolver }: { id: string; onVolver?: () => void }) {
  const { editor, aviso } = useMarketing();
  const [f, setF] = useState<Formulario | null>(null);
  const [b, setB] = useState<Contenido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<Sel | null>(null);
  const [estado, setEstado] = useState<"guardado" | "pendiente" | "guardando" | "error">("guardado");
  const [anadir, setAnadir] = useState(false);
  const [vista, setVista] = useState(true);
  const [confirmar, setConfirmar] = useState(false);
  const [slug, setSlug] = useState("");
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  const [enUso, setEnUso] = useState<Record<string, number>>({});
  const bRef = useRef<Contenido | null>(null);
  const { registrar, abrir: abrirAsistente, abierto: asisAbierto, alternar: alternarAsis } = useAsistente();
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    leerFormulario(id).then((x) => {
      if (!x) { setError("Este formulario no existe o no es de tu empresa."); return; }
      setF(x); setB(x.borrador); bRef.current = x.borrador; setSlug(x.slug);
      const p0 = x.borrador.preguntas.find((p) => !esPantalla(p)) ?? x.borrador.preguntas[0];
      if (p0) setSel({ t: "p", id: p0.id });
      if (new URLSearchParams(window.location.search).get("asistente") === "1") abrirAsistente("Quiero montar este formulario con tu ayuda.");
      leerCarpetas(x.empresa_id).then(setCarpetas, () => {});
      contarEstados(id).then(setEnUso, () => {});
    }, (e) => setError(String(e.message ?? e)));
  }, [id, abrirAsistente]);

  // Guardado automático del borrador.
  const cambiar = (nb: Contenido) => {
    setB(nb); bRef.current = nb; setEstado("pendiente");
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(async () => {
      setEstado("guardando");
      try { await guardarFormulario(id, { borrador: nb }); setEstado("guardado"); }
      catch (e) { setEstado("error"); aviso("No se pudo guardar: " + (e as Error).message); }
    }, 900);
  };
  useEffect(() => {
    const antes = (e: BeforeUnloadEvent) => { if (estado === "pendiente" || estado === "guardando") e.preventDefault(); };
    window.addEventListener("beforeunload", antes);
    return () => window.removeEventListener("beforeunload", antes);
  }, [estado]);

  const sinPublicar = useMemo(() => !!f && !!b && (!f.publicado || JSON.stringify(f.publicado) !== JSON.stringify(b)), [f, b]);
  const avisos = useMemo(() => (b ? revisar(b) : []), [b]);

  const guardarDatos = async (x: { nombre?: string; tipo?: TipoForm; slug?: string; carpeta_id?: string | null; estados?: EstadoDef[] }) => {
    if (!f) return;
    try { await guardarFormulario(id, x); setF({ ...f, ...x }); if (x.slug) aviso("Enlace cambiado"); if (x.estados) aviso("Clasificación guardada"); if (x.carpeta_id !== undefined) aviso("Carpeta cambiada"); }
    catch (e) { aviso((e as Error).message); if (x.slug) setSlug(f.slug); }
  };

  // El asistente de IA (panel global) puede cambiar todo el borrador y los datos del formulario. Nunca publica.
  useEffect(() => {
    registrar(f && b ? pantallaEditor({
      f, b: () => bRef.current ?? b, carpetas, enlace: enlacePublico(f.slug), sinPublicar, editor,
      cambiar, guardarDatos, aviso, elegir: (pid) => setSel({ t: "p", id: pid }),
    }) : null);
  });
  useEffect(() => () => registrar(null), [registrar]);

  if (error) return <div className="empty">{error}</div>;
  if (!f || !b) return <div className="empty">Cargando formulario…</div>;

  const p = sel?.t === "p" ? b.preguntas.find((x) => x.id === sel.id) : undefined;
  const idx = p ? b.preguntas.indexOf(p) : -1;
  const ponerP = (np: Pregunta) => cambiar({ ...b, preguntas: b.preguntas.map((x) => (x.id === np.id ? np : x)) });
  const insertar = (tipo: TipoPregunta) => {
    const np = nuevaPregunta(tipo);
    const pos = idx >= 0 ? idx + 1 : b.preguntas.length;
    cambiar({ ...b, preguntas: [...b.preguntas.slice(0, pos), np, ...b.preguntas.slice(pos)] });
    setSel({ t: "p", id: np.id }); setAnadir(false);
  };
  const mover = (d: number) => {
    if (idx < 0) return;
    const j = idx + d;
    if (j < 0 || j >= b.preguntas.length) return;
    const a = [...b.preguntas]; [a[idx], a[j]] = [a[j], a[idx]];
    cambiar({ ...b, preguntas: a });
  };
  const duplicarP = () => {
    if (!p) return;
    const copia: Pregunta = { ...structuredClone(p), id: nid(), titulo: p.titulo + " (copia)", opciones: p.opciones?.map((o) => ({ ...o, id: nid("o") })) };
    cambiar({ ...b, preguntas: [...b.preguntas.slice(0, idx + 1), copia, ...b.preguntas.slice(idx + 1)] });
    setSel({ t: "p", id: copia.id });
  };
  const borrarP = () => {
    if (!p) return;
    const antes = b;
    const resto = b.preguntas.filter((x) => x.id !== p.id);
    cambiar({ ...b, preguntas: resto });
    setSel(resto[Math.max(0, idx - 1)] ? { t: "p", id: resto[Math.max(0, idx - 1)].id } : null);
    aviso("Pregunta borrada", () => cambiar(antes));
  };

  const hacerPublicar = async () => {
    try {
      if (t.current) clearTimeout(t.current);
      await publicar(id, b);
      if (!f.publicado) await guardarFormulario(id, { activo: true });
      setF({ ...f, borrador: b, publicado: b, publicado_at: new Date().toISOString(), activo: f.publicado ? f.activo : true });
      setEstado("guardado"); setConfirmar(false);
      aviso(f.publicado ? "Cambios publicados" : "Publicado y con el enlace activo");
    } catch (e) { aviso("No se pudo publicar: " + (e as Error).message); }
  };
  const recalcular = async () => {
    try { const j = await llamar<{ recalculadas: number }>("recalcular", { formulario: id }, true); aviso(`Puntuación recalculada en ${j.recalculadas} respuestas`); }
    catch (e) { aviso("No se pudo recalcular: " + (e as Error).message); }
  };

  const numero = (q: Pregunta) => b.preguntas.slice(0, b.preguntas.indexOf(q) + 1).filter((x) => !esPantalla(x)).length;

  return (
    <div className={"frm-editor" + (vista && !asisAbierto ? " con-vista" : "")}>
      <div className="frm-cab">
        {onVolver ? <button type="button" className="btn ghost mini" onClick={onVolver}>← Volver al calendario</button> : <Link href="/formularios" className="btn ghost mini">← Formularios</Link>}
        <input className="frm-nombre" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} onBlur={(e) => e.target.value.trim() && guardarDatos({ nombre: e.target.value.trim() })} aria-label="Nombre del formulario" />
        <span className={"frm-guardado " + estado}>{estado === "guardado" ? "Guardado" : estado === "guardando" ? "Guardando…" : estado === "pendiente" ? "Cambios…" : "Error al guardar"}</span>
        <span className="sp" />
        <button type="button" className={"btn mini" + (asisAbierto ? " on" : "")} onClick={alternarAsis} title="El asistente puede cambiar todo el formulario: pantallas, finales, tareas, recordatorios, scorecard, ajustes… (nunca publica)">✨ Asistente</button>
        <button type="button" className={"btn mini" + (vista ? " on" : "")} onClick={() => setVista(!vista)}>Vista previa</button>
        <a className="btn mini" href={`/f/${f.slug}?prueba=1`} target="_blank" rel="noopener" title="Abre el formulario de verdad (vídeo, test con IA…) sin publicarlo. Tu respuesta queda marcada como prueba.">Probar ↗</a>
        {onVolver ? <a className="btn mini" href={`/formularios/${id}/respuestas`} target="_blank" rel="noopener">Respuestas ↗</a> : <Link className="btn mini" href={`/formularios/${id}/respuestas`}>Respuestas</Link>}
        {editor && (confirmar
          ? <span className="frm-confirmar">{avisos.length > 0 && <span className="frm-mut">{avisos.length} aviso(s) ·</span>}<button type="button" className="btn primary mini" onClick={hacerPublicar}>Sí, publicar</button><button type="button" className="btn ghost mini" onClick={() => setConfirmar(false)}>No</button></span>
          : <button type="button" className="btn primary mini" disabled={!sinPublicar} onClick={() => setConfirmar(true)}>{!f.publicado ? "Publicar" : sinPublicar ? "Publicar cambios" : "Publicado"}</button>)}
      </div>
      {confirmar && avisos.length > 0 && <ul className="frm-avisos">{avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}

      <nav className="frm-izq" aria-label="Pantallas">
        <ol>
          {b.preguntas.map((q) => {
            const ti = TIPOS.find((x) => x.k === q.tipo);
            return (
              <li key={q.id}>
                <button type="button" aria-current={sel?.t === "p" && sel.id === q.id} onClick={() => setSel({ t: "p", id: q.id })} title={nombreTipo(q.tipo)}>
                  <span className="frm-ico">{ti?.ico}</span>
                  <span className="frm-n">{esPantalla(q) ? "" : numero(q)}</span>
                  <span className="frm-t">{q.titulo || <i>{nombreTipo(q.tipo)}</i>}</span>
                  <span className="frm-marcas">{q.mostrarSi && <span title="Solo se muestra con condiciones">👁</span>}{q.saltos?.length ? <span title="Tiene saltos">↪</span> : null}
                    {q.opciones?.some((o) => o.efecto === "eliminar") || q.reglas?.some((r) => r.efecto === "eliminar") ? <span title="Puede eliminar">⛔</span> : null}
                    {q.opciones?.some((o) => o.efecto === "setteo") || q.reglas?.some((r) => r.efecto === "setteo") ? <span title="Puede pedir setteo">🟠</span> : null}
                    {q.opciones?.some((o) => o.efecto === "sumar" || o.efecto === "restar") || q.reglas?.some((r) => r.efecto === "sumar" || r.efecto === "restar") ? <span title="Puntúa">±</span> : null}
                    {q.cfg?.manual && <span title="Se puntúa a mano">✍</span>}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {editor && <button type="button" className="btn mini frm-anadir" onClick={() => setAnadir(!anadir)}>+ Añadir pregunta</button>}
        {anadir && (
          <div className="frm-tipos-fondo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setAnadir(false); }}
            onKeyDown={(e) => { if (e.key === "Escape") setAnadir(false); }}>
            <div className="frm-tipos" role="dialog" aria-modal="true" aria-label="Elige el tipo de pregunta">
              <div className="frm-tipos-cab"><h2>Añadir pregunta</h2><span className="sp" />
                <button type="button" className="btn ghost mini" autoFocus onClick={() => setAnadir(false)} aria-label="Cerrar">✕</button></div>
              <div className="frm-tipos-grupos">
                {[...new Set(TIPOS.map((x) => x.g))].map((g) => (
                  <section key={g}><span className="frm-lbl">{g}</span>
                    <div className="frm-tipos-rejilla">
                      {TIPOS.filter((x) => x.g === g).map((x) => <button key={x.k} type="button" onClick={() => insertar(x.k)}><span className="frm-ico">{x.ico}</span><span>{x.t}</span></button>)}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="frm-izq-extra">
          <button type="button" aria-current={sel?.t === "finales"} onClick={() => setSel({ t: "finales" })}>🏁 Pantallas finales ({b.finales.length})</button>
          <button type="button" aria-current={sel?.t === "reglas"} onClick={() => setSel({ t: "reglas" })}>⚖️ Reglas combinadas ({b.reglas?.length ?? 0})</button>
          <button type="button" aria-current={sel?.t === "ocultos"} onClick={() => setSel({ t: "ocultos" })}>🔗 Campos ocultos ({b.ocultos?.length ?? 0})</button>
          <button type="button" aria-current={sel?.t === "acciones"} onClick={() => setSel({ t: "acciones" })}>⚡ Tareas automáticas ({b.acciones?.length ?? 0})</button>
          <button type="button" aria-current={sel?.t === "recordatorios"} onClick={() => setSel({ t: "recordatorios" })}>⏰ A medias: recordatorios ({b.recordatorios?.length ?? 0})</button>
          <button type="button" aria-current={sel?.t === "scorecard"} onClick={() => setSel({ t: "scorecard" })}>🧠 Evaluación con IA{b.scorecard?.sistemaId ? " (Sistemas)" : b.scorecard?.criterios.length ? ` (${b.scorecard.criterios.length})` : ""}</button>
          <button type="button" aria-current={sel?.t === "ajustes"} onClick={() => setSel({ t: "ajustes" })}>⚙ Enlace y ajustes</button>
        </div>
      </nav>

      <section className="frm-centro">
        {p && (
          <>
            <div className="bar">
              <b>{esPantalla(p) ? nombreTipo(p.tipo) : `Pregunta ${numero(p)}`}</b><span className="sp" />
              <button type="button" className="btn mini" onClick={() => mover(-1)} disabled={idx === 0}>↑</button>
              <button type="button" className="btn mini" onClick={() => mover(1)} disabled={idx === b.preguntas.length - 1}>↓</button>
              <button type="button" className="btn mini" onClick={duplicarP}>Duplicar</button>
              <button type="button" className="btn mini danger" onClick={borrarP}>Borrar</button>
            </div>
            <EditorPregunta key={p.id} p={p} c={b} onCambio={ponerP} />
          </>
        )}
        {sel?.t === "finales" && <Finales c={b} cambiar={cambiar} estados={f.estados} />}
        {sel?.t === "reglas" && <ReglasGlobales c={b} cambiar={cambiar} />}
        {sel?.t === "ocultos" && <Ocultos c={b} cambiar={cambiar} />}
        {sel?.t === "acciones" && <Acciones c={b} cambiar={cambiar} estados={f.estados} />}
        {sel?.t === "recordatorios" && <Recordatorios c={b} cambiar={cambiar} />}
        {sel?.t === "scorecard" && <EditorScorecard c={b} cambiar={cambiar} tipo={f.tipo} irA={(id) => setSel({ t: "p", id })} />}
        {sel?.t === "ajustes" && (
          <div className="frm-campos">
            <h2>Enlace y ajustes</h2>
            <label>Enlace público
              <div className="frm-fila"><span className="frm-mut">{typeof window !== "undefined" ? window.location.host : ""}/f/</span>
                <input type="text" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />
                <button type="button" className="btn mini" disabled={slug === f.slug || !slugValido(slug)} onClick={() => guardarDatos({ slug })}>Cambiar</button></div>
              <small>Si ya lo has compartido, el enlace antiguo dejará de funcionar.</small></label>
            <div className="frm-fila">
              <span>Estado: {!f.publicado ? "sin publicar" : f.activo ? "activo (se puede responder)" : "desactivado (no se puede responder)"}</span>
              {f.publicado && <button type="button" className="btn mini" onClick={async () => { await guardarFormulario(id, { activo: !f.activo }); setF({ ...f, activo: !f.activo }); }}>{f.activo ? "Desactivar" : "Activar"}</button>}
              {f.publicado && <button type="button" className="btn mini" onClick={() => navigator.clipboard?.writeText(enlacePublico(f.slug)).then(() => aviso("Enlace copiado"))}>Copiar enlace</button>}
            </div>
            <div className="frm-fila">
              <label>Carpeta<select value={f.carpeta_id ?? ""} onChange={(e) => guardarDatos({ carpeta_id: e.target.value || null })}>
                <option value="">Sin carpeta</option>{carpetas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
              <label>Tipo<select value={f.tipo} onChange={(e) => guardarDatos({ tipo: e.target.value as TipoForm })}>{TIPOS_FORM.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select></label>
            </div>
            <h3>Clasificación de las respuestas</h3>
            <EditorEstados key={JSON.stringify(f.estados)} estados={f.estados} enUso={enUso} onGuardar={(estados) => guardarDatos({ estados })} />
            <h3>Diseño</h3>
            <div className="frm-disenos" role="radiogroup">
              {([["pasos", "Paso a paso", "Una pregunta por pantalla, con transiciones (tipo Typeform). Ideal para candidaturas, tests y cualificación."],
                ["simple", "Simple", "Todas las preguntas en una sola página, como el formulario de agendar llamada. Ideal para formularios internos, eventos o revisiones."]] as const).map(([k, t, d]) => (
                <button key={k} type="button" role="radio" aria-checked={(b.ajustes?.diseno ?? "pasos") === k} onClick={() => cambiar({ ...b, ajustes: { ...b.ajustes, diseno: k } })}><b>{t}</b><span>{d}</span></button>
              ))}
            </div>
            <h3>Más ajustes</h3>
            <label className="frm-check"><input type="checkbox" checked={b.ajustes?.atras !== false} onChange={(e) => cambiar({ ...b, ajustes: { ...b.ajustes, atras: e.target.checked } })} /> Dejar volver a la pregunta anterior</label>
            <label>Categorías del test <small>(separadas por comas; cada respuesta puede sumar a una y gana la que más suma: su pantalla final y su landing)</small>
              <input type="text" defaultValue={(b.ajustes?.dims ?? []).join(", ")} onBlur={(e) => cambiar({ ...b, ajustes: { ...b.ajustes, dims: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) } })} placeholder="Ej.: emocional, restrictiva, desordenada" /></label>
            <div><button type="button" className="btn mini" onClick={recalcular}>Recalcular la puntuación de todas las respuestas</button>
              <small className="frm-mut"> Usa las reglas publicadas. Útil si cambias los puntos después de recibir respuestas.</small></div>
          </div>
        )}
        {!sel && <div className="empty">Elige una pantalla a la izquierda o añade una pregunta.</div>}
      </section>

      {vista && !asisAbierto && (
        <aside className="frm-vista" aria-label="Vista previa">
          <div className="frm-movil"><Publico contenido={b} nombre={f.nombre} inicio={p?.id ?? null} /></div>
          <small className="frm-mut">Vista previa: no guarda nada; al final te dice los puntos y la pantalla final. Para grabar vídeo o hacer el test con IA, usa «Probar».</small>
        </aside>
      )}
    </div>
  );
}

function Finales({ c, cambiar, estados }: { c: Contenido; cambiar: (c: Contenido) => void; estados: EstadoDef[] }) {
  const set = (i: number, x: Partial<Final>) => cambiar({ ...c, finales: c.finales.map((f, j) => (j === i ? { ...f, ...x } : f)) });
  const dims = c.ajustes?.dims ?? [];
  return (
    <div className="frm-campos">
      <h2>Pantallas finales</h2>
      <p className="frm-mut">Se enseña la primera cuyas condiciones se cumplen (para quién, respuestas, rango de puntos o perfil). Deja una sin condiciones al final como respaldo. Un salto de la pestaña Lógica también puede llevar a una concreta.</p>
      {c.finales.map((f, i) => (
        <section key={f.id} className="frm-bloque">
          <div className="bar"><b>Final {i + 1}</b>{f.resultado === "eliminado" && <span className="frm-mut">· Descartadas</span>}{f.resultado === "pasa" && <span className="frm-mut">· Pasan el filtro</span>}{resumenGrupo(f.si, c) && <span className="frm-mut">{resumenGrupo(f.si, c)}</span>}<span className="sp" />
            <button type="button" className="btn mini" disabled={i === 0} onClick={() => { const a = [...c.finales]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; cambiar({ ...c, finales: a }); }}>↑</button>
            <button type="button" className="btn mini danger" disabled={c.finales.length <= 1} onClick={() => cambiar({ ...c, finales: c.finales.filter((_, j) => j !== i) })}>Borrar</button></div>
          <label>Título<input type="text" value={f.titulo} onChange={(e) => set(i, { titulo: e.target.value })} /></label>
          <div className="frm-ricolbl">Texto<EditorRico key={f.id} value={f.texto ?? ""} onChange={(v) => set(i, { texto: v })} /></div>
          <div className="frm-fila">
            <label>Botón <small>(texto)</small><input type="text" value={f.boton?.t ?? ""} onChange={(e) => set(i, { boton: { t: e.target.value, url: f.boton?.url ?? "" } })} placeholder="Ej.: Reserva tu llamada" /></label>
            <label className="crece">Enlace del botón<input type="url" value={f.boton?.url ?? ""} onChange={(e) => set(i, { boton: { t: f.boton?.t ?? "", url: e.target.value } })} placeholder="https://…" /></label>
          </div>
          <details className="frm-mas" open={!!f.landing}><summary>↗ Llevar a una landing al terminar {f.landing?.url ? "· activado" : ""}</summary>
            <div className="frm-fila">
              <label className="crece">Enlace de la landing<input type="url" value={f.landing?.url ?? ""} onChange={(e) => set(i, { landing: e.target.value ? { segundos: 3, ...f.landing, url: e.target.value } : null })} placeholder="https://… (por ejemplo, la VSL de este perfil)" /></label>
              <label>Cuándo<select value={f.landing?.segundos ?? 3} disabled={!f.landing?.url} onChange={(e) => f.landing && set(i, { landing: { ...f.landing, segundos: Number(e.target.value) } })}>
                <option value={0}>Al momento</option><option value={3}>A los 3 s</option><option value={5}>A los 5 s</option><option value={10}>A los 10 s</option></select></label>
            </div>
            <label className="frm-check"><input type="checkbox" disabled={!f.landing?.url} checked={!!f.landing?.datos} onChange={(e) => f.landing && set(i, { landing: { ...f.landing, datos: e.target.checked } })} /> Pasar también su nombre, email y teléfono (para rellenar el formulario de la landing)</label>
            <small className="frm-mut">El enlace lleva siempre <code>perfil</code> (el que más suma) y <code>puntos</code>, y los parámetros con los que llegó (utm, origen…). Así cada resultado puede ir a su propia VSL.</small>
          </details>
          <label>Para quién<select value={f.resultado ?? "todos"} onChange={(e) => set(i, { resultado: e.target.value === "todos" ? undefined : e.target.value as "pasa" | "eliminado" })}>
            <option value="todos">Todas las personas</option><option value="pasa">Solo las que pasan el filtro</option><option value="eliminado">Solo las descartadas</option></select>
            {f.resultado === "eliminado" && <small>Se enseña a quien quede descartado por una respuesta o regla, aunque haya otras pantallas antes.</small>}</label>
          <span className="frm-lbl">Se muestra si</span>
          <EditorGrupo g={f.si} c={c} onCambio={(g) => set(i, { si: g })} vacio="Sin condiciones de respuestas." />
          <div className="frm-fila">
            <label>Puntos desde<input type="number" value={f.min ?? ""} onChange={(e) => set(i, { min: e.target.value === "" ? null : Number(e.target.value) })} /></label>
            <label>hasta<input type="number" value={f.max ?? ""} onChange={(e) => set(i, { max: e.target.value === "" ? null : Number(e.target.value) })} /></label>
            {dims.length > 0 && <label>Perfil ganador<select value={f.dim ?? ""} onChange={(e) => set(i, { dim: e.target.value || null })}><option value="">Cualquiera</option>{dims.map((d) => <option key={d} value={d}>{d}</option>)}</select></label>}
          </div>
          <TareasDeFinal c={c} cambiar={cambiar} estados={estados} final={f} />
        </section>
      ))}
      <button type="button" className="btn mini" onClick={() => cambiar({ ...c, finales: [...c.finales, { id: nid("f"), titulo: "Nuevo final", texto: "" }] })}>+ Añadir pantalla final</button>
    </div>
  );
}

function ReglasGlobales({ c, cambiar }: { c: Contenido; cambiar: (c: Contenido) => void }) {
  const reglas = c.reglas ?? [];
  const set = (i: number, x: Partial<Regla>) => cambiar({ ...c, reglas: reglas.map((r, j) => (j === i ? { ...r, ...x } : r)) });
  const primera = c.preguntas.find((p) => !esPantalla(p));
  return (
    <div className="frm-campos">
      <h2>Reglas combinadas</h2>
      <p className="frm-mut">Puntos o eliminación según una combinación de respuestas de varias preguntas («si responde A en una y B en otra…»).</p>
      {reglas.map((r, i) => (
        <section key={r.id} className="frm-bloque">
          <EditorGrupo g={r.si} c={c} incluirPropia onCambio={(g) => set(i, { si: g ?? { modo: "todas", c: [] } })} />
          <div className="frm-fila">
            <span className="frm-cond-y">entonces</span>
            <select value={r.efecto} onChange={(e) => set(i, { efecto: e.target.value as Regla["efecto"] })}><option value="sumar">Suma puntos</option><option value="restar">Resta puntos</option><option value="eliminar">Elimina (no cualifica)</option><option value="setteo">Requiere setteo</option></select>
            {(r.efecto === "sumar" || r.efecto === "restar") && <input type="number" className="frm-num" min={0} value={r.puntos ?? 0} onChange={(e) => set(i, { puntos: Math.abs(Number(e.target.value)) })} />}
            <input type="text" value={r.motivo ?? ""} onChange={(e) => set(i, { motivo: e.target.value })} placeholder="Motivo (sale en el desglose)" />
            <button type="button" className="frm-x" onClick={() => cambiar({ ...c, reglas: reglas.filter((_, j) => j !== i) })} aria-label="Quitar">×</button>
          </div>
        </section>
      ))}
      {primera && <button type="button" className="btn mini" onClick={() => cambiar({ ...c, reglas: [...reglas, { id: nid("r"), si: { modo: "todas", c: [{ p: primera.id, op: "respondida" }] }, efecto: "sumar", puntos: 1 }] })}>+ Añadir regla</button>}
    </div>
  );
}

function Ocultos({ c, cambiar }: { c: Contenido; cambiar: (c: Contenido) => void }) {
  const os = c.ocultos ?? [];
  const set = (i: number, x: Partial<{ nombre: string; param: string }>) => cambiar({ ...c, ocultos: os.map((o, j) => (j === i ? { ...o, ...x } : o)) });
  const ejemplo = os.length ? "?" + os.map((o) => `${o.param}=…`).join("&") : "";
  return (
    <div className="frm-campos">
      <h2>Campos ocultos</h2>
      <p className="frm-mut">Se rellenan solos con lo que lleve el enlace, sin que la persona los vea. Ejemplo: <code>/f/…{ejemplo}</code>. También se guardan todos los parámetros del enlace (utm_source, utm_campaign…).</p>
      {os.map((o, i) => (
        <div key={o.id} className="frm-fila">
          <label>Nombre<input type="text" value={o.nombre} onChange={(e) => set(i, { nombre: e.target.value })} /></label>
          <label>Parámetro del enlace<input type="text" value={o.param} onChange={(e) => set(i, { param: e.target.value.replace(/[^\w-]/g, "") })} /></label>
          <button type="button" className="frm-x" onClick={() => cambiar({ ...c, ocultos: os.filter((_, j) => j !== i) })} aria-label="Quitar">×</button>
        </div>
      ))}
      <button type="button" className="btn mini" onClick={() => cambiar({ ...c, ocultos: [...os, { id: nid("h"), nombre: "", param: "" }] })}>+ Añadir campo oculto</button>
    </div>
  );
}

const VARIABLES = ["{nombre}", "{email}", "{telefono}", "{puntos}", "{resultado}", "{formulario}", "{enlace}"];

/** Tarea nueva con textos de partida. */
function nuevaAccion(tipo: Accion["tipo"], a: Accion["a"], extra: Partial<Accion> = {}): Accion {
  if (tipo === "estado") return { id: nid("a"), activa: true, tipo, a: "persona", resultado: "todos", nombre: "Cambiar estado", texto: "", ...extra };
  return {
    id: nid("a"), activa: true, tipo, a, resultado: "pasa",
    nombre: a === "equipo" ? "Aviso al equipo" : tipo === "email" ? "Email a la persona" : "WhatsApp a la persona",
    ...(tipo === "email" ? { asunto: a === "equipo" ? "Nueva respuesta: {nombre} ({puntos} puntos)" : "Hemos recibido tus respuestas" } : {}),
    texto: a === "equipo" ? "Nueva respuesta en «{formulario}» de {nombre} ({telefono}).\nPuntos: {puntos} · {resultado}\nVer: {enlace}" : "Hola {nombre}, gracias por responder. Te escribimos muy pronto.",
    ...extra,
  };
}

/** Botones para añadir tareas (en la pestaña de tareas o dentro de una pantalla final). */
function BotonesTarea({ alAnadir }: { alAnadir: (a: Accion) => void }) {
  return (
    <div className="frm-fila">
      <button type="button" className="btn mini" onClick={() => alAnadir(nuevaAccion("email", "persona"))}>+ Email a quien responde</button>
      <button type="button" className="btn mini" onClick={() => alAnadir(nuevaAccion("whatsapp", "persona"))}>+ WhatsApp a quien responde</button>
      <button type="button" className="btn mini" onClick={() => alAnadir(nuevaAccion("email", "equipo"))}>+ Aviso al equipo</button>
      <button type="button" className="btn mini" onClick={() => alAnadir(nuevaAccion("estado", "persona"))}>+ Cambiar su estado</button>
    </div>
  );
}

/** Una tarea automática. `enFinal`: está dentro de una pantalla final (ya se sabe cuándo se hace). */
function Tarea({ a, c, estados, set, borrar, enFinal }: { a: Accion; c: Contenido; estados: EstadoDef[]; set: (x: Partial<Accion>) => void; borrar: () => void; enFinal?: boolean }) {
  const icono = a.tipo === "email" ? "✉️" : a.tipo === "whatsapp" ? "💬" : "🏷️";
  return (
    <section className={"frm-bloque" + (a.activa === false ? " off" : "") + (enFinal ? " frm-tarea-final" : "")}>
      <div className="bar">
        <span>{icono}</span>
        <input type="text" className="crece" value={a.nombre ?? ""} onChange={(e) => set({ nombre: e.target.value })} placeholder="Nombre de la tarea" />
        <label className="frm-check"><input type="checkbox" checked={a.activa !== false} onChange={(e) => set({ activa: e.target.checked })} /> Activa</label>
        <button type="button" className="btn mini danger" onClick={borrar}>Borrar</button>
      </div>
      {!enFinal && a.tipo !== "estado" && (
        <div className="frm-fila">
          <label>Cuándo se hace<select value={a.cuando ?? "enviar"} onChange={(e) => set(e.target.value === "estado" ? { cuando: "estado", alEstado: a.alEstado ?? descarteDe(estados) ?? estados[0]?.k } : { cuando: undefined, alEstado: undefined })}>
            <option value="enviar">Al enviar el formulario</option><option value="estado">Cuando el equipo la pasa a un estado</option></select></label>
          {a.cuando === "estado" && <label className="crece">Al pasar a<select value={a.alEstado ?? ""} onChange={(e) => set({ alEstado: e.target.value || undefined })}>
            <option value="">Elige un estado…</option>{estados.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select></label>}
        </div>
      )}
      {a.cuando === "estado" && <small className="frm-mut">Se hace cuando alguien del equipo cambia la respuesta a ese estado en Respuestas (antes de enviarlo, la app pide confirmación). Solo una vez por persona. En el texto puedes usar {"{estado}"}.</small>}
      <div className="frm-fila">
        <label>Qué hacer<select value={a.tipo} onChange={(e) => set({ tipo: e.target.value as Accion["tipo"], ...(e.target.value === "estado" ? { a: "persona" as const } : {}) })}>
          <option value="email">Enviar email</option><option value="whatsapp">Enviar WhatsApp</option>{a.cuando !== "estado" && <option value="estado">Cambiar su estado</option>}</select></label>
        {a.tipo === "estado"
          ? <label className="crece">Pasa a<select value={a.estado ?? ""} onChange={(e) => set({ estado: e.target.value || undefined })}>
              <option value="">Elige un estado…</option>{estados.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select></label>
          : <label>A<select value={a.a} onChange={(e) => set({ a: e.target.value as Accion["a"] })}><option value="persona">Quien responde</option><option value="equipo">Alguien del equipo</option></select></label>}
        {a.tipo !== "estado" && a.a === "equipo" && <label className="crece">{a.tipo === "email" ? "Emails" : "Teléfonos"} <small>(separados por comas)</small>
          <input type="text" value={a.para ?? ""} onChange={(e) => set({ para: e.target.value })} placeholder={a.tipo === "email" ? "coach@…, setter@…" : "+34 600 000 000"} /></label>}
      </div>
      {a.tipo === "estado" && <small className="frm-mut">La respuesta entra directamente en este estado (en vez del de entrada o el de descartadas).</small>}
      {a.tipo !== "estado" && a.a === "persona" && <small className="frm-mut">Usa el {a.tipo === "email" ? "email" : "teléfono"} que ha escrito en el formulario.</small>}
      {enFinal ? (
        <details className="frm-mas"><summary>Más condiciones</summary>
          <div className="frm-fila">
            <label>Puntos desde<input type="number" value={a.min ?? ""} onChange={(e) => set({ min: e.target.value === "" ? null : Number(e.target.value) })} /></label>
            <label>hasta<input type="number" value={a.max ?? ""} onChange={(e) => set({ max: e.target.value === "" ? null : Number(e.target.value) })} /></label>
          </div>
          <EditorGrupo g={a.si} c={c} onCambio={(g) => set({ si: g })} vacio="Sin condiciones de respuestas." />
        </details>
      ) : a.cuando === "estado" ? null : (<>
        <span className="frm-lbl">Cuándo</span>
        <div className="frm-fila">
          <label>Resultado<select value={a.resultado ?? "todos"} onChange={(e) => set({ resultado: e.target.value as Accion["resultado"] })}>
            <option value="todos">Siempre</option><option value="pasa">Si no queda eliminada</option><option value="eliminado">Si queda eliminada</option></select></label>
          <label>Pantalla final<select value={a.final ?? ""} onChange={(e) => set({ final: e.target.value || null })}>
            <option value="">Cualquiera</option>{c.finales.map((f) => <option key={f.id} value={f.id}>{f.titulo}</option>)}</select></label>
          <label>Puntos desde<input type="number" value={a.min ?? ""} onChange={(e) => set({ min: e.target.value === "" ? null : Number(e.target.value) })} /></label>
          <label>hasta<input type="number" value={a.max ?? ""} onChange={(e) => set({ max: e.target.value === "" ? null : Number(e.target.value) })} /></label>
        </div>
        <EditorGrupo g={a.si} c={c} onCambio={(g) => set({ si: g })} vacio="Sin condiciones de respuestas." />
      </>)}
      {a.tipo === "email" && <label>Asunto<input type="text" value={a.asunto ?? ""} onChange={(e) => set({ asunto: e.target.value })} /></label>}
      {a.tipo !== "estado" && <>
        <label>Mensaje<textarea rows={5} value={a.texto} onChange={(e) => set({ texto: e.target.value })} /></label>
        <small className="frm-mut">Puedes usar {VARIABLES.join(" ")} y *negrita*. {"{enlace}"} lleva a esta respuesta en la app (para el equipo).</small>
      </>}
    </section>
  );
}

/** Dentro de cada pantalla final: qué se hace con quien termina en ella. */
function TareasDeFinal({ c, cambiar, estados, final }: { c: Contenido; cambiar: (c: Contenido) => void; estados: EstadoDef[]; final: Final }) {
  const as = c.acciones ?? [];
  const mias = as.filter((a) => a.final === final.id);
  const set = (id: string, x: Partial<Accion>) => cambiar({ ...c, acciones: as.map((a) => (a.id === id ? { ...a, ...x } : a)) });
  return (
    <div className="frm-tareas-final">
      <span className="frm-lbl">⚡ Qué se hace con quien termina aquí</span>
      {!mias.length && <small className="frm-mut">Nada todavía. Por ejemplo: pasarla a «Descartado», mandarle un WhatsApp o avisar al equipo.</small>}
      {mias.map((a) => <Tarea key={a.id} a={a} c={c} estados={estados} enFinal set={(x) => set(a.id, x)} borrar={() => cambiar({ ...c, acciones: as.filter((y) => y.id !== a.id) })} />)}
      <BotonesTarea alAnadir={(a) => cambiar({ ...c, acciones: [...as, { ...a, final: final.id, resultado: "todos" }] })} />
    </div>
  );
}

function Acciones({ c, cambiar, estados }: { c: Contenido; cambiar: (c: Contenido) => void; estados: EstadoDef[] }) {
  const as = c.acciones ?? [];
  const set = (i: number, x: Partial<Accion>) => cambiar({ ...c, acciones: as.map((a, j) => (j === i ? { ...a, ...x } : a)) });
  return (
    <div className="frm-campos">
      <h2>Tareas automáticas</h2>
      <p className="frm-mut">Al enviar el formulario, la app manda un email o un WhatsApp, o cambia su estado, según el resultado. También al cambiar su estado a mano (por ejemplo, un email al descartar). También se pueden poner dentro de cada pantalla final. Los emails salen del Gmail conectado en Conexiones (o de Resend) y los WhatsApp del número principal. Se guardan en cada respuesta. Funcionan con la versión publicada, así que publica después de cambiarlas.</p>
      {as.map((a, i) => <Tarea key={a.id} a={a} c={c} estados={estados} set={(x) => set(i, x)} borrar={() => cambiar({ ...c, acciones: as.filter((_, j) => j !== i) })} />)}
      <BotonesTarea alAnadir={(a) => cambiar({ ...c, acciones: [...as, a] })} />
      {descarteDe(estados) && !as.some((a) => a.cuando === "estado" && a.alEstado === descarteDe(estados)) && (
        <div className="frm-fila"><button type="button" className="btn mini" onClick={() => cambiar({ ...c, acciones: [...as, nuevaAccion("email", "persona", {
          nombre: "Aviso de descarte", cuando: "estado", alEstado: descarteDe(estados)!, resultado: "todos",
          asunto: "Tu candidatura en {formulario}",
          texto: "Hola {nombre},\n\nGracias por tu tiempo y por el interés en formar parte del equipo. Hemos revisado tu candidatura con detenimiento y, en esta ocasión, no vamos a seguir adelante con el proceso.\n\nTe deseamos lo mejor y ojalá coincidamos en el futuro.\n\nUn abrazo,\nEquipo FitManPower",
        })] })}>+ Email al descartar a alguien</button><small className="frm-mut">Se manda cuando el equipo la pasa a «{estados.find((e) => e.k === descarteDe(estados))?.t}» en Respuestas.</small></div>
      )}
    </div>
  );
}

const HORAS = [[1, "1 hora"], [3, "3 horas"], [6, "6 horas"], [12, "12 horas"], [24, "1 día"], [48, "2 días"], [72, "3 días"], [168, "1 semana"]] as const;

function Recordatorios({ c, cambiar }: { c: Contenido; cambiar: (c: Contenido) => void }) {
  const rs = c.recordatorios ?? [];
  const set = (i: number, x: Partial<Recordatorio>) => cambiar({ ...c, recordatorios: rs.map((a, j) => (j === i ? { ...a, ...x } : a)) });
  const hayEmail = c.preguntas.some((p) => p.tipo === "email" || p.cfg?.campo === "email");
  const hayTel = c.preguntas.some((p) => p.tipo === "telefono" || p.cfg?.campo === "telefono");
  const nuevo = (tipo: Recordatorio["tipo"]): Recordatorio => ({
    id: nid("rc"), activo: true, tipo, horas: rs.length ? 24 : 1, desde: new Date().toISOString(),
    nombre: tipo === "email" ? "Email para terminar" : "WhatsApp para terminar",
    ...(tipo === "email" ? { asunto: "{nombre}, te queda poco para terminar" } : {}),
    texto: "Hola {nombre}, has empezado «{formulario}» pero no lo has terminado. Puedes seguir justo por donde lo dejaste aquí:\n{enlace}",
  });
  return (
    <div className="frm-campos">
      <h2>Recordatorios a quien lo deja a medias</h2>
      <p className="frm-mut">Si alguien empieza el formulario y deja de responder, la app le manda un email o un WhatsApp pasado el tiempo que elijas, con un enlace para seguir por donde se quedó (aunque lo abra en otro móvil). Solo llega a quien ya haya escrito su email o su teléfono, así que conviene preguntarlos al principio. Cada recordatorio se manda una vez por persona, contando desde su última respuesta, y solo a quien deje de responder después de crearlo. Funcionan con la versión publicada.</p>
      {(!hayEmail || !hayTel) && <p className="frm-aviso">{!hayEmail && !hayTel ? "Este formulario no pide email ni teléfono: no hay a quién mandar los recordatorios." : !hayEmail ? "Este formulario no pide email: solo funcionarán los de WhatsApp." : "Este formulario no pide teléfono: solo funcionarán los de email."}</p>}
      {rs.map((a, i) => (
        <section key={a.id} className={"frm-bloque" + (a.activo === false ? " off" : "")}>
          <div className="bar">
            <span>{a.tipo === "email" ? "✉️" : "💬"}</span>
            <input type="text" className="crece" value={a.nombre ?? ""} onChange={(e) => set(i, { nombre: e.target.value })} placeholder="Nombre del recordatorio" />
            <label className="frm-check"><input type="checkbox" checked={a.activo !== false} onChange={(e) => set(i, { activo: e.target.checked })} /> Activo</label>
            <button type="button" className="btn mini danger" onClick={() => cambiar({ ...c, recordatorios: rs.filter((_, j) => j !== i) })}>Borrar</button>
          </div>
          <div className="frm-fila">
            <label>Enviar<select value={a.tipo} onChange={(e) => set(i, { tipo: e.target.value as Recordatorio["tipo"] })}><option value="email">Email</option><option value="whatsapp">WhatsApp</option></select></label>
            <label>Cuando lleve sin responder<select value={HORAS.some(([h]) => h === a.horas) ? a.horas : "otro"} onChange={(e) => e.target.value !== "otro" && set(i, { horas: Number(e.target.value) })}>
              {HORAS.map(([h, t]) => <option key={h} value={h}>{t}</option>)}{!HORAS.some(([h]) => h === a.horas) && <option value="otro">{a.horas} horas</option>}</select></label>
            <label>u horas exactas<input type="number" min={0.25} step={0.25} value={a.horas} onChange={(e) => set(i, { horas: Math.max(0.25, Number(e.target.value) || 1) })} /></label>
          </div>
          {a.tipo === "email" && <label>Asunto<input type="text" value={a.asunto ?? ""} onChange={(e) => set(i, { asunto: e.target.value })} /></label>}
          <label>Mensaje<textarea rows={5} value={a.texto} onChange={(e) => set(i, { texto: e.target.value })} /></label>
          <small className="frm-mut">Puedes usar {"{nombre}"} {"{formulario}"} {"{enlace}"} y *negrita*. {"{enlace}"} es el enlace para seguir por donde lo dejó: ponlo siempre.</small>
          {!a.texto.includes("{enlace}") && <small className="frm-aviso">Falta {"{enlace}"}: sin él no podrá seguir donde lo dejó.</small>}
        </section>
      ))}
      <div className="frm-fila">
        <button type="button" className="btn mini" onClick={() => cambiar({ ...c, recordatorios: [...rs, nuevo("email")] })}>+ Recordatorio por email</button>
        <button type="button" className="btn mini" onClick={() => cambiar({ ...c, recordatorios: [...rs, nuevo("whatsapp")] })}>+ Recordatorio por WhatsApp</button>
      </div>
    </div>
  );
}

/** Scorecards de partida: la de selección de setters y una general. */
const SC_SETTER: Scorecard = {
  activa: true, auto: true,
  instrucciones: "Buscamos setters para atender por mensaje privado (Instagram y WhatsApp) a personas interesadas en mejorar su salud, muchas con diabetes tipo 2. Tienen que conectar con el lead, entender su situación, llevar la conversación con preguntas y conseguir que agende una llamada, sin presionar. Trabajo en remoto en horario de España y como autónomo.",
  criterios: [
    { id: "k_escritura", nombre: "Comunicación escrita", max: 15, que: "Ortografía, claridad, tono cercano y natural por chat." },
    { id: "k_empatia", nombre: "Empatía y escucha", max: 20, que: "Entiende lo que le pasa al lead, pregunta y valida antes de proponer." },
    { id: "k_venta", nombre: "Habilidad comercial en el roleplay", max: 25, que: "Lleva la conversación, cualifica, maneja objeciones y consigue la llamada sin presionar." },
    { id: "k_experiencia", nombre: "Experiencia relevante", max: 15, que: "Setting, ventas, atención al cliente o salud/nutrición." },
    { id: "k_compromiso", nombre: "Disponibilidad y compromiso", max: 15, que: "Horas, horario, estabilidad y motivación real por el puesto." },
    { id: "k_herramientas", nombre: "Manejo de herramientas e IA", max: 10, que: "Soltura con apps, CRM, WhatsApp e IA." },
  ],
};
const SC_GENERAL: Scorecard = {
  activa: true, auto: false, instrucciones: "",
  criterios: [
    { id: "k_encaje", nombre: "Encaje con lo que buscamos", max: 40, que: "" },
    { id: "k_calidad", nombre: "Calidad de las respuestas", max: 30, que: "Claras, completas y concretas." },
    { id: "k_motivacion", nombre: "Motivación", max: 30, que: "" },
  ],
};

function EditorScorecard({ c, cambiar, tipo, irA }: { c: Contenido; cambiar: (c: Contenido) => void; tipo: TipoForm; irA?: (id: string) => void }) {
  const { sesion } = useMarketing();
  const [scs, setScs] = useState<Sistema[] | null>(null);
  useEffect(() => { leerSistemas(sesion.empresaId, "scorecard").then((l) => setScs(l.filter((x) => !x.archivado)), () => setScs([])); }, [sesion.empresaId]);
  const sc = c.scorecard;
  const set = (x: Partial<Scorecard>) => cambiar({ ...c, scorecard: { criterios: [], ...sc, ...x } });
  const ks = sc?.criterios ?? [];
  const setK = (i: number, x: Partial<Criterio>) => set({ criterios: ks.map((k, j) => (j === i ? { ...k, ...x } : k)) });
  const total = ks.reduce((s, k) => s + (Number(k.max) || 0), 0);
  const plantilla = (x: Scorecard) => cambiar({ ...c, scorecard: { ...x, criterios: x.criterios.map((k) => ({ ...k, id: nid("k") })) } });
  const sis = sc?.sistemaId ? scs?.find((x) => x.id === sc.sistemaId) ?? null : null;
  const recomendadas = (scs ?? []).filter((x) => tipo !== "contratacion" || x.usos.includes("contratacion"));
  const otras = (scs ?? []).filter((x) => !recomendadas.includes(x));
  const det = sc?.detectorIA;
  const setDet = (x: Partial<NonNullable<Scorecard["detectorIA"]>>) => set({ detectorIA: { activo: true, umbral: 70, efecto: "avisar", ...det, ...x } });
  const elegirSistema = (id: string) => {
    if (!id) { const x = { ...(sc ?? { criterios: [] }) }; delete x.sistemaId; cambiar({ ...c, scorecard: x }); return; }
    const x: Scorecard = { activa: true, auto: tipo === "contratacion", ...sc, criterios: sc?.criterios ?? [], sistemaId: id };
    delete x.fuente;
    cambiar({ ...c, scorecard: x });
  };
  // Qué puntúa la IA: las preguntas del formulario, una scorecard de Sistemas o criterios propios.
  const [quiereSistema, setQuiereSistema] = useState(false);
  const modo: "preguntas" | "sistema" | "propios" | null = sc?.fuente === "preguntas" ? "preguntas" : sc?.sistemaId || quiereSistema ? "sistema" : sc && (ks.length || sc.instrucciones) ? "propios" : null;
  // Con «Las preguntas de este formulario», la scorecard de Sistemas da el perfil ideal y qué valorar (contexto para la IA).
  const ponerContexto = (id: string) => { const x: Scorecard = { criterios: [], ...sc, fuente: "preguntas" }; if (id) x.sistemaId = id; else delete x.sistemaId; cambiar({ ...c, scorecard: x }); };
  const deFormulario = criteriosDePreguntas(c);
  // Qué competencias de la scorecard de Sistemas mide cada pregunta: arriba de cada respuesta se ve el resumen por competencia.
  const competenciasDe = (pid: string) => c.preguntas.find((p) => p.id === pid)?.cfg?.manual?.competencias ?? [];
  const ponerCompetencia = (pid: string, cid: string, si: boolean) => cambiar({
    ...c, preguntas: c.preguntas.map((p) => {
      if (p.id !== pid || !p.cfg?.manual) return p;
      const l = (p.cfg.manual.competencias ?? []).filter((x) => x !== cid);
      return { ...p, cfg: { ...p.cfg, manual: { ...p.cfg.manual, competencias: si ? [...l, cid] : l } } };
    }),
  });
  const elegirModo = (m: "preguntas" | "sistema" | "propios") => {
    setQuiereSistema(m === "sistema");
    const base: Scorecard = { activa: true, auto: tipo === "contratacion", ...sc, criterios: sc?.criterios ?? [] };
    delete base.fuente; delete base.sistemaId;
    if (m === "preguntas") {
      // En contratación se enlaza sola la scorecard de Sistemas pensada para contratar (si hay una).
      const deSistemas = sc?.sistemaId ?? (tipo === "contratacion" ? recomendadas[0]?.id : undefined);
      cambiar({ ...c, scorecard: { ...base, fuente: "preguntas", ...(deSistemas ? { sistemaId: deSistemas } : {}) } });
    }
    else if (m === "propios") { if (base.criterios.length) cambiar({ ...c, scorecard: base }); else plantilla(tipo === "contratacion" ? SC_SETTER : SC_GENERAL); }
    else cambiar({ ...c, scorecard: base });
  };
  return (
    <div className="frm-campos">
      <h2>Evaluación con IA (scorecard)</h2>
      <p className="frm-mut">Define qué valoráis y cuánto vale cada cosa. La IA lee las respuestas de cada persona (y las conversaciones del roleplay) y pone una nota a cada criterio con su porqué, un resumen y una recomendación: avanzar, con dudas o descartar. Al lado, quien revisa pone su nota y sus notas en cada criterio. Los vídeos y audios todavía no los puede ver. Es una ayuda para decidir: no cambia los puntos ni el estado.</p>

      <div className="frm-campos" style={{ gap: 6 }}>
        <b>Qué puntúa la IA</b>
        <label className="frm-check"><input type="radio" checked={modo === "preguntas"} onChange={() => elegirModo("preguntas")} /> <span><b>Las preguntas de este formulario</b> (recomendado) · las que tienen «Puntuación de la revisión». La IA y tú ponéis a cada una una nota del 1 al 10 con su porqué; su máximo es lo que pesa en el total. Puedes enlazar una scorecard de Sistemas para decirle a la IA qué buscáis.</span></label>
        <label className="frm-check"><input type="radio" checked={modo === "sistema"} onChange={() => elegirModo("sistema")} /> <span><b>Una scorecard de Sistemas</b> · criterios generales que se comparten entre formularios y llamadas.</span></label>
        <label className="frm-check"><input type="radio" checked={modo === "propios"} onChange={() => elegirModo("propios")} /> <span><b>Criterios propios</b> · una lista de criterios solo para este formulario.</span></label>
      </div>

      {modo === "sistema" && <>
      <label>Scorecard de Sistemas
        <select value={sc?.sistemaId ?? ""} onChange={(e) => elegirSistema(e.target.value)}>
          <option value="">— Elige una —</option>
          {recomendadas.length > 0 && <optgroup label={tipo === "contratacion" ? "Para contratación" : "Scorecards"}>{recomendadas.map((x) => <option key={x.id} value={x.id}>{x.titulo}</option>)}</optgroup>}
          {otras.length > 0 && <optgroup label="Otras">{otras.map((x) => <option key={x.id} value={x.id}>{x.titulo}</option>)}</optgroup>}
        </select>
      </label>
      <p className="frm-mut">Las scorecards se crean en <Link href="/sistemas">Sistemas</Link> y se pueden usar en varios formularios y en tipos de llamada. Si cambias una allí, cambia en todos.</p>
      </>}

      {modo === "preguntas" ? (
        <>
          <label className="frm-check"><input type="checkbox" checked={sc?.activa !== false} onChange={(e) => set({ activa: e.target.checked })} /> Activa</label>
          <label className="frm-check"><input type="checkbox" checked={!!sc?.auto} onChange={(e) => set({ auto: e.target.checked })} /> Evaluar sola cada respuesta nueva al recibirla (si no, con el botón «Evaluar con IA» de cada ficha). Las descartadas por los filtros no se evalúan.</label>
          <label>Scorecard de Sistemas (perfil ideal y qué valorar)
            <select value={sc?.sistemaId ?? ""} onChange={(e) => ponerContexto(e.target.value)}>
              <option value="">— Ninguna —</option>
              {recomendadas.length > 0 && <optgroup label={tipo === "contratacion" ? "Para contratación" : "Scorecards"}>{recomendadas.map((x) => <option key={x.id} value={x.id}>{x.titulo}</option>)}</optgroup>}
              {otras.length > 0 && <optgroup label="Otras">{otras.map((x) => <option key={x.id} value={x.id}>{x.titulo}</option>)}</optgroup>}
            </select>
          </label>
          {sis ? (
            <section className="frm-bloque">
              <div className="bar"><b className="crece">🎯 {sis.titulo}</b><Link className="btn mini" href={`/sistemas/${sis.id}`}>Editar en Sistemas ↗</Link></div>
              <p className="frm-mut" style={{ margin: "4px 0" }}>La IA puntúa cada pregunta con lo que dice esta scorecard: sus instrucciones y lo que valora en cada criterio.</p>
              <ul className="frm-mut" style={{ margin: 0, paddingLeft: 18 }}>
                {sis.scorecard.criterios.map((k) => <li key={k.id}><b>{k.nombre}</b>{k.que ? ` · ${k.que}` : ""}</li>)}
              </ul>
            </section>
          ) : sc?.sistemaId && scs ? <p className="frm-aviso">Esa scorecard ya no existe o está archivada. Elige otra.</p> : null}
          <label>{sis ? "Contexto extra para este formulario (opcional)" : "Qué buscáis (contexto para la IA)"}<textarea rows={3} value={sc?.instrucciones ?? ""} onChange={(e) => set({ instrucciones: e.target.value })} placeholder="Ej.: buscamos setters que conecten con el lead, pregunten antes de vender y consigan la llamada sin presionar…" /></label>
          <h3>Preguntas que se puntúan <small className="frm-mut">· total {deFormulario.reduce((s2, k) => s2 + k.max, 0)} puntos</small></h3>
          {!deFormulario.length ? (
            <p className="frm-aviso">Ninguna pregunta tiene «Puntuación de la revisión». Ábrela en cada pregunta que quieras puntuar (respuesta larga, roleplay, vídeo…) y pon su máximo y qué valorar.</p>
          ) : (
            <section className="frm-bloque">
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {deFormulario.map((k) => (
                  <li key={k.id} style={{ marginBottom: 4 }}>
                    <button type="button" className="frm-link" onClick={() => irA?.(k.id)}>{k.nombre}</button> · máx. {k.max}
                    {k.soloPersona && <span className="frm-mut"> · 🎥 la IA no ve vídeos ni audios: la nota la pones tú</span>}
                    {k.que && <div className="frm-mut">{k.que.replace(/^Puntúa la respuesta a esta pregunta del formulario\.\s*/, "")}</div>}
                    {sis && sis.scorecard.criterios.length > 0 && (
                      <div className="frm-comp">
                        <span className="frm-mut">Mide:</span>
                        {sis.scorecard.criterios.map((cr) => {
                          const on = competenciasDe(k.id).includes(cr.id);
                          return <button key={cr.id} type="button" className={"frm-comp-b" + (on ? " on" : "")} aria-pressed={on} onClick={() => ponerCompetencia(k.id, cr.id, !on)}>{cr.nombre}</button>;
                        })}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="frm-mut">Para cambiar el máximo o qué valorar, edítalo en la propia pregunta («Puntuación de la revisión»). {sis ? "Marca en cada pregunta qué competencias de la scorecard mide: arriba de cada respuesta verás la nota por competencia (la media de sus preguntas)." : ""}</p>
        </>
      ) : modo === "sistema" && !sc?.sistemaId ? null : sc?.sistemaId ? (
        <>
          <label className="frm-check"><input type="checkbox" checked={sc.activa !== false} onChange={(e) => set({ activa: e.target.checked })} /> Activa</label>
          <label className="frm-check"><input type="checkbox" checked={!!sc.auto} onChange={(e) => set({ auto: e.target.checked })} /> Evaluar sola cada respuesta nueva al recibirla (si no, con el botón «Evaluar con IA» de cada ficha). Las descartadas por los filtros no se evalúan.</label>
          {!scs ? <p className="frm-mut">Cargando…</p> : !sis ? <p className="frm-aviso">Esa scorecard ya no existe o está archivada. Elige otra.</p> : (
            <section className="frm-bloque">
              <div className="bar"><b className="crece">🎯 {sis.titulo}</b><Link className="btn mini" href={`/sistemas/${sis.id}`}>Editar en Sistemas ↗</Link></div>
              <ul className="frm-mut" style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {sis.scorecard.criterios.map((k) => <li key={k.id}><b>{k.nombre}</b> · máx. {k.max}{k.que ? ` · ${k.que}` : ""}</li>)}
              </ul>
            </section>
          )}
          <label>Contexto extra para este formulario (opcional)<textarea rows={3} value={sc.instrucciones ?? ""} onChange={(e) => set({ instrucciones: e.target.value })} placeholder="Se añade a lo que dice la scorecard de Sistemas. Ej.: este proceso es para el turno de tarde" /></label>
        </>
      ) : !sc || (!ks.length && !sc.instrucciones) ? (
        <div className="frm-fila">
          <button type="button" className="btn mini" onClick={() => plantilla(tipo === "contratacion" ? SC_SETTER : SC_GENERAL)}>+ Criterios propios{tipo === "contratacion" ? " (con la de setters)" : ""}</button>
          {tipo === "contratacion" ? <button type="button" className="btn mini" onClick={() => plantilla(SC_GENERAL)}>+ Empezar con una general</button> : <button type="button" className="btn mini" onClick={() => plantilla(SC_SETTER)}>+ Usar la de setters</button>}
        </div>
      ) : (
        <>
          <label className="frm-check"><input type="checkbox" checked={sc.activa !== false} onChange={(e) => set({ activa: e.target.checked })} /> Activa</label>
          <label className="frm-check"><input type="checkbox" checked={!!sc.auto} onChange={(e) => set({ auto: e.target.checked })} /> Evaluar sola cada respuesta nueva al recibirla (si no, con el botón «Evaluar con IA» de cada ficha). Las descartadas por los filtros no se evalúan.</label>
          <label>Qué buscáis (contexto para la IA)<textarea rows={4} value={sc.instrucciones ?? ""} onChange={(e) => set({ instrucciones: e.target.value })} placeholder="Ej.: buscamos setters que conecten con el lead, pregunten antes de vender y consigan la llamada sin presionar…" /></label>
          <h3>Criterios <small className="frm-mut">· total {total} puntos</small></h3>
          {ks.map((k, i) => (
            <section key={k.id} className="frm-bloque">
              <div className="bar">
                <input type="text" className="crece" value={k.nombre} onChange={(e) => setK(i, { nombre: e.target.value })} placeholder="Nombre del criterio" />
                <label>Máx.<input type="number" min={1} max={100} value={k.max} onChange={(e) => setK(i, { max: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} style={{ width: 70 }} /></label>
                <button type="button" className="btn mini" disabled={i === 0} onClick={() => { const l = [...ks]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; set({ criterios: l }); }} aria-label="Subir">↑</button>
                <button type="button" className="btn mini danger" onClick={() => set({ criterios: ks.filter((_, j) => j !== i) })}>Borrar</button>
              </div>
              <label>Qué se valora<textarea rows={2} value={k.que ?? ""} onChange={(e) => setK(i, { que: e.target.value })} placeholder="Qué es una nota alta y qué es una baja" /></label>
            </section>
          ))}
          <div className="frm-fila">
            <button type="button" className="btn mini" onClick={() => set({ criterios: [...ks, { id: nid("k"), nombre: "", max: 10 }] })}>+ Criterio</button>
            <button type="button" className="btn mini danger" onClick={() => { if (window.confirm("¿Quitar la scorecard de este formulario?")) { const x = { ...c }; delete x.scorecard; cambiar(x); } }}>Quitar scorecard</button>
          </div>
        </>
      )}

      {sc && (sc.sistemaId || ks.length > 0 || modo === "preguntas") && (
        <section className="frm-bloque">
          <h3 style={{ marginTop: 0 }}>🤖 Detector de IA</h3>
          <p className="frm-mut">La IA estima si la persona ha usado ChatGPT u otra IA para rellenar el formulario o el roleplay. Mira cómo está escrito y cómo se escribió: si pegó el texto en vez de teclearlo, cuántas teclas pulsó y cuánto tardó en cada pregunta (no se guarda lo que teclea, solo esas cuentas).</p>
          <label className="frm-check"><input type="checkbox" checked={!!det?.activo} onChange={(e) => setDet({ activo: e.target.checked })} /> Detectar respuestas hechas con IA</label>
          {det?.activo && (
            <div className="frm-fila">
              <label>Desde un<input type="number" min={10} max={100} step={5} value={det.umbral} onChange={(e) => setDet({ umbral: Math.max(10, Math.min(100, Number(e.target.value) || 70)) })} style={{ width: 70 }} />% de probabilidad</label>
              <label>Qué hacer
                <select value={det.efecto} onChange={(e) => setDet({ efecto: e.target.value as "avisar" | "descartar" })}>
                  <option value="avisar">Solo avisar (aviso en rojo en la ficha y en la lista)</option>
                  <option value="descartar">Recomendar descartar aunque tenga buena nota</option>
                </select>
              </label>
            </div>
          )}
          <p className="frm-mut">Las señales de escritura se recogen en las respuestas nuevas; las anteriores se juzgan solo por cómo están escritas.</p>
        </section>
      )}
      <p className="frm-mut">Los cambios de la scorecard sirven ya para el botón «Evaluar con IA» de las fichas (aunque no publiques). La evaluación automática al recibir respuestas usa la versión publicada.</p>
    </div>
  );
}
