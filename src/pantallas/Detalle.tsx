"use client";
// Página de una grabación de pantalla: el vídeo, capítulos, resumen, transcripción (al pulsar una frase el vídeo salta ahí),
// edición (título, descripción, resumen, transcripción, recortes del vídeo), comentarios con el segundo, compartir y crear el SOP.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { leerCarpetas, type Carpeta } from "@/sistemas/datos";
import {
  borrarComentario, borrarPantalla, comentar, enlacesVideo, fnPan, guardarPantalla, leerComentarios, leerPantalla, marcarVista, mmss, duracionTxt, posters, subirMiniatura, TIPOS_PANTALLA, yo,
  type Comentario, type Linea, type Pantalla, type Recorte, type ResumenPantalla,
} from "./datos";
import { Reproductor, videoEntero, type ControlVideo } from "./Reproductor";
import { Reacciones } from "./Reacciones";
import { crearSop } from "./sop";
import { EnviarClienta } from "./EnviarClienta";
import { canalTxt, codigoInsertar, enlacePublico, leerCarpetasPan, rutaCarpeta, type CarpetaPan } from "./datos";

type Pest = "resumen" | "transcripcion" | "editar" | "comentarios";

export function DetallePantalla({ id }: { id: string }) {
  const { sesion, admin, aviso } = useMarketing();
  const router = useRouter();
  const params = useSearchParams();
  const [p, setP] = useState<Pantalla | null | undefined>(undefined);
  const [partes, setPartes] = useState<string[] | null>(null);
  const [coms, setComs] = useState<Comentario[]>([]);
  const [reaccionando, setReaccionando] = useState(false);
  const [poster, setPoster] = useState<string | null>(null);
  const [pest, setPest] = useState<Pest>("resumen");
  const [ahora, setAhora] = useState(0);
  const [miEmail, setMiEmail] = useState("");
  const [enviar, setEnviar] = useState(false);
  const [carpetas, setCarpetas] = useState<CarpetaPan[]>([]);
  useEffect(() => { leerCarpetasPan(sesion.empresaId).then(setCarpetas, () => {}); }, [sesion.empresaId]);
  const ctl = useRef<ControlVideo>(null);
  const vistaHecha = useRef(false);

  const cargar = useCallback(async () => {
    try {
      const x = await leerPantalla(id);
      setP(x);
      if (x && !vistaHecha.current) { vistaHecha.current = true; void marcarVista(id); }
      return x;
    } catch (e) { aviso((e as Error).message); setP(null); return null; }
  }, [id, aviso]);
  useEffect(() => { const t = setTimeout(() => { void cargar(); }, 0); return () => clearTimeout(t); }, [cargar]);
  useEffect(() => { void yo(sesion.empresaId).then((y) => setMiEmail(y.email)); }, [sesion.empresaId]);
  // Comentarios y reacciones (también los de quien lo ve por el enlace).
  const cargarComs = useCallback(() => { leerComentarios(id).then(setComs, () => {}); }, [id]);
  useEffect(() => { const t = setTimeout(cargarComs, 0); return () => clearTimeout(t); }, [cargarComs]);

  // Enlaces del vídeo cuando ya está subido entero (y la miniatura).
  const nPartes = p?.video?.partes ?? 0, listo = !!p && p.estado !== "grabando";
  useEffect(() => {
    if (!p || !listo) return;
    enlacesVideo(p).then(setPartes, (e) => { aviso((e as Error).message); setPartes([]); });
    posters([p]).then((m) => setPoster(m[p.id] ?? null), () => {});
  }, [p?.id, nPartes, listo]); // eslint-disable-line react-hooks/exhaustive-deps -- solo al cambiar el vídeo

  // Mientras la IA trabaja, se mira cada 5 s.
  useEffect(() => {
    if (p?.estado !== "procesando" && p?.estado !== "grabando") return;
    const i = setInterval(() => { void cargar(); }, 5000);
    return () => clearInterval(i);
  }, [p?.estado, cargar]);

  // ?t=segundos (enlaces de los pasos del SOP).
  const tInicial = Number(params.get("t") ?? "");
  const listoVideo = useCallback(() => { if (tInicial > 0) ctl.current?.ir(tInicial, false); }, [tInicial]);
  const onTiempo = useCallback((s: number) => setAhora(s), []);

  // Grabación sin miniatura (p. ej. no se pudo sacar mientras se grababa): la saca quien la grabó al abrirla, del segundo 1 del vídeo.
  const sinMini = !!p && !p.poster && p.user_id === sesion.userId && !!partes?.length;
  useEffect(() => {
    if (!sinMini || !p) return;
    let vivo = true;
    const t = setTimeout(async () => {
      const src = ctl.current?.video()?.src;
      if (!src || !vivo) return;
      const v = document.createElement("video");
      v.muted = true; v.preload = "auto"; v.src = src;
      await new Promise((r) => { v.onloadeddata = r; v.onerror = r; });
      v.currentTime = Math.min(1, (v.duration || 2) / 2);
      await new Promise((r) => { v.onseeked = r; setTimeout(r, 3000); });
      const ruta = vivo ? await subirMiniatura(p, v, v.videoWidth, v.videoHeight).catch(() => null) : null;
      if (ruta && vivo) setP((x) => (x ? { ...x, poster: ruta } : x));
    }, 2500);
    return () => { vivo = false; clearTimeout(t); };
  }, [sinMini, p]);

  if (p === undefined) return <div className="pan-pag"><p className="m">Cargando…</p></div>;
  if (p === null) return <div className="pan-pag"><p>Esta grabación no existe o no tienes acceso.</p><Link href="/grabaciones-pantalla" className="btn">← Grabaciones de pantalla</Link></div>;

  const mia = p.user_id === sesion.userId || admin;
  const paraMi = !!p.para_email && p.para_email === miEmail && p.user_id !== sesion.userId;
  const guardar = async (c: Parameters<typeof guardarPantalla>[1], msg?: string) => {
    const antes = p;
    setP({ ...p, ...c } as Pantalla);
    try { await guardarPantalla(p.id, c); if (msg) aviso(msg); } catch (e) { setP(antes); aviso((e as Error).message); }
  };
  const ir = (s: number) => { ctl.current?.ir(s); };
  const r = p.resumen;

  return (
    <div className="pan-pag pan-det">
      <div className="pan-cab">
        <Link href="/grabaciones-pantalla" className="btn ghost mini">← Grabaciones</Link>
        <span className="pan-chip">{TIPOS_PANTALLA[p.tipo].ico} {TIPOS_PANTALLA[p.tipo].t}</span>
        {p.estado === "procesando" && <span className="pan-chip am"><span className="pan-cargando" aria-hidden /> {p.motivo ?? "La IA la está transcribiendo"}</span>}
        {p.estado === "grabando" && <span className="pan-chip am">⏺ Grabándose</span>}
        {p.estado === "error" && <span className="pan-chip rj">⚠️ {p.motivo ?? "Error"}</span>}
        {p.estado === "lista" && p.motivo && <span className="pan-chip gris" title={p.motivo}>{/límite|quota|cupo/i.test(p.motivo) ? "⏳ La IA de Google ha agotado su cupo: la transcripción y el resumen se harán solos cuando vuelva" : p.motivo.slice(0, 80)}</span>}
        {mia && p.estado !== "grabando" && !p.transcripcion?.length && (p.audio?.partes ?? 0) > 0 && (
          <button className="btn mini" title="Volver a pedir a la IA la transcripción y el resumen" onClick={async () => {
            setP({ ...p, estado: "procesando", motivo: "Transcribiendo" });
            try { await fnPan("procesar", { empresa: p.empresa_id, id: p.id }); } catch (e) { aviso((e as Error).message); }
            void cargar();
          }}>🔄 Transcribir de nuevo</button>
        )}
        <span className="sp" />
        {p.tipo !== "feedback" && <button className="btn mini primary" title="Copia el enlace para que lo vea cualquiera, sin entrar en la app" onClick={async () => {
          const u = enlacePublico(p);
          if (!p.publico) { if (!mia) { aviso("Solo quien la grabó puede activar el enlace público"); return; } await guardar({ publico: true }); }
          try { await navigator.clipboard.writeText(u); aviso("Enlace copiado: lo puede ver cualquiera que lo tenga"); } catch { window.prompt("Copia el enlace:", u); }
        }}>🔗 Copiar enlace</button>}
        {p.tipo !== "feedback" && <button className="btn mini" title="Código para meter el vídeo en una web, una landing externa o Notion. En nuestras Landings basta con elegirla en el bloque Vídeo." onClick={async () => {
          if (!p.publico) { if (!mia) { aviso("Solo quien la grabó puede activar el enlace público"); return; } await guardar({ publico: true }); }
          const c = codigoInsertar(p);
          try { await navigator.clipboard.writeText(c); aviso("Código copiado: pégalo en la página donde quieras el vídeo"); } catch { window.prompt("Copia el código:", c); }
        }}>&lt;/&gt; Insertar</button>}
        {!!partes?.length && <button className="btn mini" title="Descargar el vídeo (MP4, o WebM en las grabaciones antiguas)" onClick={async () => {
          aviso("Preparando la descarga…");
          try {
            const u = await videoEntero(partes, p.video?.mime, p.duracion_s);
            const a = document.createElement("a");
            a.href = u; a.download = `${(p.titulo || "grabacion").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80)}.${String(p.video?.mime ?? "").includes("mp4") ? "mp4" : "webm"}`;
            document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 2000);
          } catch (e) { aviso("No se pudo descargar: " + (e as Error).message); }
        }}>⬇ Descargar</button>}
        {mia && p.tipo !== "feedback" && <button className="btn mini" onClick={() => setEnviar(true)}>📤 Enviar a clienta</button>}
        {mia && (
          <select className="pan-sel-carpeta" value={p.carpeta_pan_id ?? ""} aria-label="Carpeta" title="Carpeta"
            onChange={(e) => guardar({ carpeta_pan_id: e.target.value || null }, e.target.value ? `Movida a «${rutaCarpeta(carpetas, e.target.value)}»` : "Sacada de la carpeta")}>
            <option value="">📁 Sin carpeta</option>
            {carpetas.map((c) => <option key={c.id} value={c.id}>📁 {rutaCarpeta(carpetas, c.id)}</option>)}
          </select>
        )}
        {mia && <Compartir p={p} guardar={guardar} />}
        {mia && <button className="btn mini ghost danger" onClick={async () => {
          if (!window.confirm("¿Borrar esta grabación? Se borra el vídeo para siempre.")) return;
          try { await borrarPantalla(p); aviso("Grabación borrada"); router.push("/grabaciones-pantalla"); } catch (e) { aviso((e as Error).message); }
        }}>🗑 Borrar</button>}
      </div>

      <Titulo p={p} mia={mia} guardar={guardar} />
      <p className="m pan-meta">{p.autor_nombre ?? "—"} · {new Date(p.created_at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {duracionTxt(p.duracion_s)} · 👁 {p.vistas}</p>

      {p.tipo === "feedback" && (
        <div className={"pan-feed" + (paraMi && !p.visto_at ? " nuevo" : "")}>
          💬 Feedback {p.para_nombre ? <>para <b>{p.para_nombre}</b></> : null}
          {p.grabacion_id && <> sobre <Link href={`/llamadas/grabacion/${p.grabacion_id}`}>esta llamada grabada</Link></>}
          {p.para_email && <span className="m"> · {p.visto_at ? `Visto el ${new Date(p.visto_at).toLocaleDateString("es-ES")}` : "Aún sin ver"}{p.avisado_at ? " · email enviado" : ""}</span>}
        </div>
      )}

      {!!p.enviada?.length && (
        <div className="pan-feed">📤 Enviada a {p.enviada.map((e, i) => <span key={i}>{i ? ", " : ""}<b>{e.nombre}</b> <span className="m">({canalTxt(e.canal)} · {new Date(e.at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · {e.por})</span></span>)}
          {p.coach_nombre && <span className="m"> · coach: {p.coach_nombre}</span>}</div>
      )}
      {enviar && <EnviarClienta p={p} onCerrar={() => setEnviar(false)} onListo={(c) => { setEnviar(false); setP({ ...p, ...c } as Pantalla); }} />}

      <div className="pan-cols">
        <div className="pan-izq">
          <Reproductor ref={ctl} partes={partes} mime={p.video?.mime} duracion={p.duracion_s} recortes={p.recortes} poster={poster} onTiempo={onTiempo} onListo={listoVideo} />
          <Reacciones lista={coms} duracion={p.duracion_s} ir={ir} enviando={reaccionando} onEmoji={async (emoji) => {
            setReaccionando(true);
            try {
              const y = await yo(sesion.empresaId);
              await comentar({ pantalla_id: p.id, empresa_id: p.empresa_id, nombre: y.nombre, s: Math.round(ctl.current?.ahora() ?? 0), texto: "", emoji });
              cargarComs();
            } catch (e) { aviso((e as Error).message); } finally { setReaccionando(false); }
          }} />
          {!!r?.capitulos?.length && (
            <ul className="pan-caps">
              {r.capitulos.map((c, i) => {
                const sig = r.capitulos![i + 1]?.s ?? Infinity;
                return <li key={i}><button className={ahora >= c.s && ahora < sig ? "on" : ""} onClick={() => ir(c.s)}><b>{mmss(c.s)}</b> {c.t}</button></li>;
              })}
            </ul>
          )}
          <Descripcion p={p} mia={mia} guardar={guardar} />
          <Sop p={p} ctl={ctl} onHecho={(sid) => setP({ ...p, sistema_id: sid })} />
        </div>

        <div className="pan-der">
          <nav className="crm-tabs gr-tabs">
            {([["resumen", "Resumen"], ["transcripcion", "Transcripción"], ...(mia ? [["editar", "✂️ Recortar"]] : []), ["comentarios", `Comentarios${coms.length ? ` (${coms.length})` : ""}`]] as [Pest, string][]).map(([k, t]) => (
              <button key={k} className={"crm-tab" + (pest === k ? " on" : "")} onClick={() => setPest(k)}>{t}</button>
            ))}
          </nav>
          {pest === "resumen" && <Resumen p={p} mia={mia} guardar={guardar} onRehecho={(x) => setP({ ...p, resumen: x })} />}
          {pest === "transcripcion" && <Transcripcion p={p} mia={mia} ahora={ahora} ir={ir} guardar={guardar} />}
          {pest === "editar" && mia && <Recortes p={p} ctl={ctl} ahora={ahora} guardar={guardar} />}
          {pest === "comentarios" && <Comentarios p={p} ctl={ctl} ir={ir} cs={coms} cargar={cargarComs} />}
        </div>
      </div>
    </div>
  );
}

type Guardar = (c: Parameters<typeof guardarPantalla>[1], msg?: string) => Promise<void>;

function Titulo({ p, mia, guardar }: { p: Pantalla; mia: boolean; guardar: Guardar }) {
  const [t, setT] = useState(p.titulo);
  const [editando, setEditando] = useState(false);
  if (!mia || !editando) return <h1 className="pan-titulo" onClick={() => mia && (setT(p.titulo), setEditando(true))} title={mia ? "Pulsa para cambiar el título" : undefined}>{p.titulo || "Sin título"}{mia && <span className="pan-lapiz" aria-hidden> ✎</span>}</h1>;
  const ok = () => { setEditando(false); if (t.trim() && t !== p.titulo) void guardar({ titulo: t.trim() }); };
  return <input className="pan-titulo-in" autoFocus value={t} onChange={(e) => setT(e.target.value)} onBlur={ok} onKeyDown={(e) => { if (e.key === "Enter") ok(); if (e.key === "Escape") setEditando(false); }} maxLength={140} />;
}

function Descripcion({ p, mia, guardar }: { p: Pantalla; mia: boolean; guardar: Guardar }) {
  const [t, setT] = useState(p.descripcion ?? "");
  const [editando, setEditando] = useState(false);
  if (!editando) return (p.descripcion || mia) ? (
    <div className="pan-desc">
      {p.descripcion ? <p style={{ whiteSpace: "pre-wrap" }}>{p.descripcion}</p> : <p className="m">Sin descripción.</p>}
      {mia && <button className="btn mini ghost" onClick={() => { setT(p.descripcion ?? ""); setEditando(true); }}>✎ {p.descripcion ? "Cambiar" : "Añadir"} descripción</button>}
    </div>
  ) : null;
  return (
    <div className="pan-desc">
      <textarea rows={4} value={t} onChange={(e) => setT(e.target.value)} autoFocus placeholder="Contexto, enlaces, lo que haga falta…" />
      <div className="pan-acc"><button className="btn mini primary" onClick={() => { setEditando(false); void guardar({ descripcion: t.trim() || null }, "Descripción guardada"); }}>Guardar</button>
        <button className="btn mini ghost" onClick={() => setEditando(false)}>Cancelar</button></div>
    </div>
  );
}

/** Quién la ve y enlace público. */
function Compartir({ p, guardar }: { p: Pantalla; guardar: Guardar }) {
  const [abierto, setAbierto] = useState(false);
  const enlace = typeof window !== "undefined" ? `${window.location.origin}/v/${p.token}` : "";
  return (
    <div className="pan-comp">
      <button className="btn mini" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>🔗 Compartir</button>
      {abierto && (
        <div className="pan-comp-caja">
          {p.tipo !== "feedback" && (
            <label className="pan-ck"><input type="radio" checked={p.compartir === "empresa"} onChange={() => guardar({ compartir: "empresa" }, "La ve todo el equipo")} /> Todo el equipo</label>
          )}
          <label className="pan-ck"><input type="radio" checked={p.compartir === "privado" || p.tipo === "feedback"} disabled={p.tipo === "feedback"} onChange={() => guardar({ compartir: "privado" }, "Solo tú (y los administradores)")} />
            Solo yo{p.para_nombre ? ` y ${p.para_nombre}` : ""} (y administradores)</label>
          <hr />
          <label className="pan-ck"><input type="checkbox" checked={p.publico} onChange={(e) => guardar({ publico: e.target.checked }, e.target.checked ? "Enlace público activado" : "Enlace público desactivado")} />
            Enlace público (cualquiera con el enlace, sin entrar en la app)</label>
          {p.publico && (
            <div className="pan-enlace">
              <input readOnly value={enlace} onFocus={(e) => e.currentTarget.select()} />
              <button className="btn mini" onClick={() => { void navigator.clipboard.writeText(enlace); }}>Copiar</button>
            </div>
          )}
          <p className="m" style={{ marginTop: 8 }}>Para un SOP o un documento de Sistemas no hace falta el enlace público: pega <code>/grabaciones-pantalla/{p.id.slice(0, 8)}…</code> o crea el SOP desde aquí.</p>
        </div>
      )}
    </div>
  );
}

function Lista({ t, l }: { t: string; l?: string[] }) {
  if (!l?.length) return null;
  return <><h3>{t}</h3><ul>{l.map((x, i) => <li key={i}>{x}</li>)}</ul></>;
}
const aLineas = (s: string) => s.split("\n").map((x) => x.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);

function Resumen({ p, mia, guardar, onRehecho }: { p: Pantalla; mia: boolean; guardar: Guardar; onRehecho: (r: ResumenPantalla) => void }) {
  const r = p.resumen;
  const [ed, setEd] = useState<Record<string, string> | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const { aviso } = useMarketing();
  const rehacer = async () => {
    setOcupado(true);
    try { const x = await fnPan<{ resumen: ResumenPantalla }>("resumir", { empresa: p.empresa_id, id: p.id }); onRehecho(x.resumen); aviso("Resumen rehecho"); }
    catch (e) { aviso((e as Error).message); } finally { setOcupado(false); }
  };
  if (ed) {
    const campos: [string, string][] = [["resumen", "Resumen"], ["puntos", "Ideas clave (una por línea)"], ["tareas", "Tareas (una por línea)"],
      ...(p.tipo === "feedback" ? [["bien", "Lo que hizo bien (una por línea)"], ["mejorar", "Lo que tiene que mejorar (una por línea)"]] as [string, string][] : [])];
    return (
      <div className="pan-res">
        {campos.map(([k, t]) => <label key={k} className="pan-campo">{t}<textarea rows={k === "resumen" ? 4 : 5} value={ed[k] ?? ""} onChange={(e) => setEd({ ...ed, [k]: e.target.value })} /></label>)}
        <div className="pan-acc">
          <button className="btn mini primary" onClick={() => {
            const n: ResumenPantalla = { ...(r ?? {}), resumen: ed.resumen.trim(), puntos: aLineas(ed.puntos), tareas: aLineas(ed.tareas),
              ...(p.tipo === "feedback" ? { bien: aLineas(ed.bien), mejorar: aLineas(ed.mejorar) } : {}) };
            setEd(null); void guardar({ resumen: n }, "Resumen guardado");
          }}>Guardar</button>
          <button className="btn mini ghost" onClick={() => setEd(null)}>Cancelar</button>
        </div>
      </div>
    );
  }
  return (
    <div className="pan-res">
      {!r ? <p className="crm-pronto">{p.estado === "lista" ? (p.transcripcion.length ? "Sin resumen todavía." : "Sin resumen: no hay nada dicho en la grabación.") : "El resumen aparecerá en cuanto la IA termine (suele tardar menos de un minuto)."}</p> : (
        <>
          {r.resumen && <p>{r.resumen}</p>}
          <Lista t="✅ Lo que hizo bien" l={r.bien} />
          <Lista t="🎯 Lo que tiene que mejorar" l={r.mejorar} />
          <Lista t="Ideas clave" l={r.puntos} />
          <Lista t="Tareas" l={r.tareas} />
          {p.resumen_modelo && <p className="m">Hecho con IA ({p.resumen_modelo}).</p>}
        </>
      )}
      {mia && (
        <div className="pan-acc">
          <button className="btn mini" onClick={() => setEd({ resumen: r?.resumen ?? "", puntos: (r?.puntos ?? []).join("\n"), tareas: (r?.tareas ?? []).join("\n"), bien: (r?.bien ?? []).join("\n"), mejorar: (r?.mejorar ?? []).join("\n") })}>✎ Editar</button>
          {!!p.transcripcion.length && <button className="btn mini" disabled={ocupado} onClick={rehacer}>{ocupado ? "Rehaciendo…" : "↻ Rehacer con IA"}</button>}
        </div>
      )}
    </div>
  );
}

function Transcripcion({ p, mia, ahora, ir, guardar }: { p: Pantalla; mia: boolean; ahora: number; ir: (s: number) => void; guardar: Guardar }) {
  const [q, setQ] = useState("");
  const [ed, setEd] = useState<Linea[] | null>(null);
  const lineas = p.transcripcion;
  const activa = useMemo(() => { let k = -1; lineas.forEach((l, i) => { if (l.s <= ahora + 0.3) k = i; }); return k; }, [lineas, ahora]);
  if (ed) return (
    <div className="pan-trans-ed">
      <p className="m">Cambia el texto de cada frase. Después puedes rehacer el resumen con IA en la pestaña Resumen.</p>
      {ed.map((l, i) => (
        <div key={i} className="pan-ed-linea">
          <span className="gr-t">{mmss(l.s)}</span>
          <textarea rows={2} value={l.t} onChange={(e) => setEd(ed.map((x, j) => (j === i ? { ...x, t: e.target.value } : x)))} />
        </div>
      ))}
      <div className="pan-acc pegado">
        <button className="btn mini primary" onClick={() => { const n = ed.map((l) => ({ ...l, t: l.t.trim() })).filter((l) => l.t); setEd(null); void guardar({ transcripcion: n }, "Transcripción guardada"); }}>Guardar</button>
        <button className="btn mini ghost" onClick={() => setEd(null)}>Cancelar</button>
      </div>
    </div>
  );
  if (!lineas.length) return <p className="crm-pronto">{p.estado === "lista" ? "No hay transcripción (no se dijo nada o se grabó sin micrófono)." : "La transcripción aparecerá en cuanto la IA termine."}</p>;
  const ql = q.trim().toLowerCase();
  const vis = lineas.map((l, i) => ({ l, i })).filter(({ l }) => !ql || l.t.toLowerCase().includes(ql));
  return (
    <>
      <div className="pan-fila">
        <input type="search" className="gr-buscar" placeholder="Buscar en la transcripción" value={q} onChange={(e) => setQ(e.target.value)} />
        {mia && <button className="btn mini" onClick={() => setEd(lineas.map((l) => ({ ...l })))}>✎ Editar</button>}
        <button className="btn mini ghost" title="Copiar el texto entero" onClick={() => { void navigator.clipboard.writeText(lineas.map((l) => l.t).join("\n")); }}>Copiar</button>
      </div>
      <div className="gr-trans">
        {vis.map(({ l, i }) => (
          <button key={i} className={"gr-linea" + (i === activa ? " on" : "")} onClick={() => ir(l.s)}>
            <span className="gr-t">{mmss(l.s)}</span><span>{l.t}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** Recortar sin tocar el archivo: trozos que se saltan al verlo (principio, final o en medio). */
function Recortes({ p, ctl, ahora, guardar }: { p: Pantalla; ctl: React.RefObject<ControlVideo | null>; ahora: number; guardar: Guardar }) {
  const [marca, setMarca] = useState<number | null>(null);
  const dur = p.duracion_s ?? (ctl.current?.video()?.duration || 0);
  const rs = [...p.recortes].sort((a, b) => a.a - b.a);
  const poner = (n: Recorte[], msg: string) => {
    // Juntar los que se pisan.
    const o = [...n].filter((x) => x.b - x.a > 0.2).sort((a, b) => a.a - b.a);
    const j: Recorte[] = [];
    for (const x of o) { const u = j[j.length - 1]; if (u && x.a <= u.b) u.b = Math.max(u.b, x.b); else j.push({ a: Math.round(x.a * 10) / 10, b: Math.round(x.b * 10) / 10 }); }
    void guardar({ recortes: j }, msg);
  };
  const t = ctl.current?.ahora() ?? ahora;
  return (
    <div className="pan-recortes">
      <p className="m">Pon el vídeo en el punto que quieras y pulsa. Los trozos quitados no se borran: al verlo se saltan, y puedes devolverlos cuando quieras.</p>
      <div className="pan-barra-rec" aria-hidden>
        {dur > 0 && rs.map((r, i) => <span key={i} className="quitado" style={{ left: `${(r.a / dur) * 100}%`, width: `${((r.b - r.a) / dur) * 100}%` }} />)}
        {dur > 0 && <span className="cursor" style={{ left: `${Math.min(100, (t / dur) * 100)}%` }} />}
        {dur > 0 && marca != null && <span className="marca" style={{ left: `${(marca / dur) * 100}%` }} />}
      </div>
      <p className="pan-ahora">Ahora: <b>{mmss(t)}</b> de {mmss(dur)}</p>
      <div className="pan-acc wrap">
        <button className="btn mini" onClick={() => poner([...rs, { a: 0, b: t }], `Quitado el principio hasta ${mmss(t)}`)} disabled={t < 0.3}>⇤ Quitar el principio hasta aquí</button>
        <button className="btn mini" onClick={() => poner([...rs, { a: t, b: dur + 1 }], `Quitado el final desde ${mmss(t)}`)} disabled={!dur || t >= dur - 0.3}>Quitar el final desde aquí ⇥</button>
        {marca == null
          ? <button className="btn mini" onClick={() => setMarca(t)}>✂️ Quitar un trozo: empieza aquí</button>
          : <button className="btn mini primary" onClick={() => { const a = Math.min(marca, t), b = Math.max(marca, t); setMarca(null); poner([...rs, { a, b }], `Quitado de ${mmss(a)} a ${mmss(b)}`); }}>✂️ …y acaba aquí ({mmss(marca)} → {mmss(t)})</button>}
        {marca != null && <button className="btn mini ghost" onClick={() => setMarca(null)}>Cancelar</button>}
      </div>
      {!!rs.length && (
        <>
          <h3>Trozos quitados</h3>
          <ul className="pan-lista-rec">
            {rs.map((r, i) => (
              <li key={i}><button className="btn mini ghost" onClick={() => ctl.current?.ir(Math.max(0, r.a - 2))}>▶</button>
                {r.a <= 0.05 ? "Principio" : mmss(r.a)} → {r.b >= dur ? "final" : mmss(r.b)} <span className="m">({duracionTxt(Math.min(r.b, dur) - r.a)})</span>
                <span className="sp" /><button className="btn mini ghost" onClick={() => poner(rs.filter((_, j) => j !== i), "Trozo devuelto")}>Devolver</button></li>
            ))}
          </ul>
          <p className="m">Duración al verlo: <b>{duracionTxt(Math.max(0, dur - rs.reduce((s, r) => s + (Math.min(r.b, dur) - r.a), 0)))}</b></p>
        </>
      )}
    </div>
  );
}

function Comentarios({ p, ctl, ir, cs, cargar }: { p: Pantalla; ctl: React.RefObject<ControlVideo | null>; ir: (s: number) => void; cs: Comentario[]; cargar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [t, setT] = useState("");
  const [conT, setConT] = useState(true);
  const enviar = async () => {
    if (!t.trim()) return;
    try {
      const y = await yo(sesion.empresaId);
      await comentar({ pantalla_id: p.id, empresa_id: p.empresa_id, nombre: y.nombre, s: conT ? Math.round(ctl.current?.ahora() ?? 0) : null, texto: t.trim() });
      setT(""); cargar();
    } catch (e) { aviso((e as Error).message); }
  };
  return (
    <div className="pan-coms">
      {!cs.length && <p className="m">Sin comentarios. {p.tipo === "feedback" ? "Quien recibe el feedback puede contestar aquí." : ""}</p>}
      {cs.map((c) => (
        <div key={c.id} className="pan-com">
          <div><b>{c.nombre ?? "—"}</b>{c.externo && <span className="pan-chip gris" title="Lo escribió alguien que lo vio por el enlace público">🔗 por el enlace</span>} <span className="m">{new Date(c.created_at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
            {c.s != null && <button className="pan-ts" onClick={() => ir(Number(c.s))}>▶ {mmss(Number(c.s))}</button>}
            {c.user_id === sesion.userId && <button className="crm-mas" onClick={async () => { await borrarComentario(c.id).catch(() => {}); cargar(); }}>borrar</button>}</div>
          {c.emoji ? <p><span className="pan-emoji">{c.emoji}</span> <span className="m">reaccionó</span></p> : <p style={{ whiteSpace: "pre-wrap" }}>{c.texto}</p>}
        </div>
      ))}
      <textarea rows={3} value={t} onChange={(e) => setT(e.target.value)} placeholder="Escribe un comentario…" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void enviar(); }} />
      <div className="pan-acc">
        <label className="pan-ck"><input type="checkbox" checked={conT} onChange={(e) => setConT(e.target.checked)} /> En el segundo actual del vídeo</label>
        <span className="sp" /><button className="btn mini primary" onClick={enviar} disabled={!t.trim()}>Comentar</button>
      </div>
    </div>
  );
}

/** Crear el SOP (o ir a él). En las grabaciones de tipo SOP sale destacado. */
function Sop({ p, ctl, onHecho }: { p: Pantalla; ctl: React.RefObject<ControlVideo | null>; onHecho: (id: string) => void }) {
  const { sesion, aviso, edita } = useMarketing(), editor = edita("sistemas");
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  const [carpeta, setCarpeta] = useState<string>(p.carpeta_id ?? "");
  const [paso, setPaso] = useState<string | null>(null);
  useEffect(() => { if (abierto) leerCarpetas(sesion.empresaId).then(setCarpetas, () => {}); }, [abierto, sesion.empresaId]);
  if (p.sistema_id) return <div className="pan-sop hecho">📋 Hay un SOP hecho con esta grabación. <Link className="btn mini" href={`/sistemas/${p.sistema_id}`}>Abrir el SOP en Sistemas →</Link></div>;
  if (!editor) return null;
  const sinTexto = !p.transcripcion.length;
  const hacer = async () => {
    try {
      const id = await crearSop(p, ctl.current?.video()?.currentSrc || null, carpeta || null, setPaso);
      onHecho(id); aviso("SOP creado en Sistemas"); router.push(`/sistemas/${id}`);
    } catch (e) { aviso((e as Error).message); setPaso(null); }
  };
  const nombre = (c: Carpeta) => { let n = c.nombre, x = carpetas.find((k) => k.id === c.padre_id); for (let i = 0; x && i < 5; i++) { n = x.nombre + " › " + n; x = carpetas.find((k) => k.id === x!.padre_id); } return n; };
  return (
    <div className={"pan-sop" + (p.tipo === "sop" ? " destacado" : "")}>
      {!abierto ? (
        <>
          <span>📋 {p.tipo === "sop" ? <b>Convierte esta grabación en un SOP</b> : "¿Es un proceso? Conviértelo en un SOP"}<span className="m"> · la IA escribe los pasos con una captura de cada uno y lo deja en Sistemas</span></span>
          <button className="btn mini primary" disabled={sinTexto || p.estado !== "lista"} onClick={() => setAbierto(true)} title={sinTexto ? "Hace falta la transcripción" : undefined}>Crear SOP</button>
        </>
      ) : paso ? <span><span className="pan-cargando" aria-hidden /> {paso}</span> : (
        <>
          <label className="pan-campo" style={{ flex: 1 }}>Carpeta de Sistemas
            <select value={carpeta} onChange={(e) => setCarpeta(e.target.value)}>
              <option value="">Sin carpeta</option>
              {carpetas.map((c) => <option key={c.id} value={c.id}>{c.icono ? c.icono + " " : ""}{nombre(c)}</option>)}
            </select>
          </label>
          <button className="btn mini primary" onClick={hacer}>Crear el SOP</button>
          <button className="btn mini ghost" onClick={() => setAbierto(false)}>Cancelar</button>
        </>
      )}
    </div>
  );
}
