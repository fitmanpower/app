"use client";
// Mensajes de una campaña: compositor (texto, imagen/vídeo, nota de voz real, ahora o programado) y la lista de mensajes
// programados y enviados, con su resultado por grupo (entregados, clics y bajas después).
import { useCallback, useEffect, useRef, useState } from "react";
import { VarsCampana } from "./VarsCampana";
import { useMarketing } from "@/marketing/Contexto";
import {
  cancelarEnvio, fechaHora, guardarEnvio, leerCola, leerEmbudo, leerEnvios, marcarEnviado, reintentar, subirArchivo, subirNotaDeVoz, verMedia,
  type Campana, type Embudo, type Envio, type FilaCola, type TipoEnvio,
} from "./datos";
import { CampoFecha } from "./CampoFecha";
import { diaCorto, diaLargo, horaDe, minutosCola } from "./horas";
import { Modal, type Datos } from "./VistaComunidades";

export const TIPOS_ENVIO: { k: TipoEnvio; t: string }[] = [
  { k: "texto", t: "💬 Texto" }, { k: "audio", t: "🎤 Nota de voz" }, { k: "imagen", t: "📷 Imagen" }, { k: "video", t: "🎥 Vídeo" },
];

// ─────────────────────────────── compositor
/** Graba una nota de voz con el micrófono (se manda como audio de voz de WhatsApp, no como archivo). */
export function Grabadora({ onListo }: { onListo: (b: Blob | null) => void }) {
  const [grabando, setGrabando] = useState(false);
  const [seg, setSeg] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  useEffect(() => { if (!grabando) return; const t = setInterval(() => setSeg((s) => s + 1), 1000); return () => clearInterval(t); }, [grabando]);
  const empezar = async () => {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    const tipo = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    const r = new MediaRecorder(st, tipo ? { mimeType: tipo } : undefined);
    const trozos: Blob[] = [];
    r.ondataavailable = (e) => trozos.push(e.data);
    r.onstop = () => { st.getTracks().forEach((t) => t.stop()); const b = new Blob(trozos, { type: r.mimeType || "audio/webm" }); setUrl(URL.createObjectURL(b)); onListo(b); };
    r.start(); rec.current = r; setSeg(0); setGrabando(true);
  };
  return (
    <div className="com-fila">
      {!grabando ? <button type="button" className="btn mini" onClick={() => empezar().catch(() => alert("No hay permiso para el micrófono"))}>🎙️ {url ? "Volver a grabar" : "Grabar"}</button>
        : <button type="button" className="btn mini danger" onClick={() => { rec.current?.stop(); setGrabando(false); }}>⏹ Parar ({seg} s)</button>}
      {url && !grabando && <audio src={url} controls />}
      {url && !grabando && <button type="button" className="btn mini ghost" onClick={() => { setUrl(null); onListo(null); }}>Quitar</button>}
    </div>
  );
}

const hoy = () => new Date();

export function Compositor({ d, c, onHecho, editar }: { d: Datos; c: Campana; onHecho: () => void; editar?: Envio }) {
  const { sesion, aviso } = useMarketing();
  const [tipo, setTipo] = useState<TipoEnvio>(editar?.tipo ?? "texto");
  const [texto, setTexto] = useState(editar?.texto ?? "");
  const [archivo, setArchivo] = useState<Blob | null>(null);
  const [nombreArch, setNombreArch] = useState("");
  const [cuando, setCuando] = useState<"ahora" | "programar">(editar ? "programar" : "ahora");
  const [fecha, setFecha] = useState<string | null>(editar?.programado_at ?? null);
  const [ocupado, setOcupado] = useState(false);
  const [conv, setConv] = useState<number | null>(null);
  const todos = d.grupos.filter((g) => g.campana_id === c.id && !g.fuera).sort((x, y) => x.orden - y.orden);
  // null = todos (también los que se añadan a la campaña antes de la hora); si no, solo los marcados.
  const [sel, setSel] = useState<string[] | null>(editar?.grupos?.length ? editar.grupos : null);
  const marcados = todos.filter((g) => !sel || sel.includes(g.id));
  const grupos = marcados.length;
  const marcar = (ids: string[]) => setSel(todos.every((g) => ids.includes(g.id)) ? null : ids);
  const minutos = minutosCola(grupos, d.ajustes);

  const enviar = async () => {
    if (!todos.length) return aviso("La campaña aún no tiene grupos");
    if (!grupos) return aviso("Marca al menos un grupo");
    if (tipo === "texto" && !texto.trim()) return aviso("Escribe el mensaje");
    if (tipo !== "texto" && !archivo && !(editar?.media_ruta && editar.tipo === tipo)) return aviso(tipo === "audio" ? "Graba o sube la nota de voz" : "Sube el archivo");
    if (cuando === "programar" && !fecha) return aviso("Pon la fecha y hora");
    const at = cuando === "ahora" ? hoy() : new Date(fecha!);
    if (cuando === "programar" && at < hoy()) return aviso("La fecha ya ha pasado");
    if (cuando === "ahora" && !confirm(`Se enviará a ${grupos} grupo${grupos === 1 ? "" : "s"} (unos ${minutos} min con las pausas anti-bloqueo). ¿Enviar?`)) return;
    setOcupado(true);
    try {
      const ruta = !archivo && editar?.media_ruta && editar.tipo === tipo ? editar.media_ruta
        : !archivo ? null : tipo === "audio" ? await subirNotaDeVoz(sesion.empresaId, archivo, nombreArch || "nota.ogg", setConv) : await subirArchivo(sesion.empresaId, archivo, nombreArch || "archivo");
      await guardarEnvio({
        id: editar?.id, empresa_id: sesion.empresaId, campanas: [c.id], grupos: sel ? marcados.map((g) => g.id) : null, tipo, texto: texto.trim() || null, media_ruta: ruta, mime: (archivo && tipo === "audio" ? "audio/ogg" : archivo?.type) || (ruta === editar?.media_ruta ? editar?.mime : null) || null,
        programado_at: at.toISOString(), motivo: "manual", estado: "programado",
      });
      aviso(cuando === "ahora" ? "Enviando: empieza en menos de un minuto" : `Programado para el ${fechaHora(at.toISOString())}`);
      onHecho();
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false); setConv(null);
  };

  return (
    <VarsCampana d={d} c={c}><div className="sis-ed com-comp">
      <details className="com-destino">
        <summary>Para: <b>{!sel ? `todos los grupos (${todos.length})` : `${grupos} de ${todos.length} grupos`}</b> <span className="sis-mut">· unos {minutos} min · elegir grupos</span></summary>
        <label className="com-check com-todos"><input type="checkbox" checked={!sel} onChange={(e) => setSel(e.target.checked ? null : [])} /> Todos los grupos de la campaña</label>
        <div className="com-lista-sel">{todos.map((g) => {
          const on = !sel || sel.includes(g.id);
          return <label key={g.id} className="com-check"><input type="checkbox" checked={on} onChange={() => marcar(on ? marcados.filter((x) => x.id !== g.id).map((x) => x.id) : [...marcados.map((x) => x.id), g.id])} /> {g.nombre ?? g.jid} <small className="sis-mut">{g.miembros} miembros</small></label>;
        })}</div>
      </details>
      <div className="com-chips">
        {TIPOS_ENVIO.map((t) => <button key={t.k} type="button" className={"com-chip" + (tipo === t.k ? " on" : "")} onClick={() => { setTipo(t.k); setArchivo(null); }}>{t.t}</button>)}
      </div>
      {tipo === "audio" && (
        <div>
          <Grabadora onListo={(b) => { setArchivo(b); setNombreArch(""); }} />
          <label>o sube un audio<input type="file" accept="audio/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setArchivo(f); setNombreArch(f.name); } }} /></label>
          <small className="sis-mut">Se manda como nota de voz real de WhatsApp (micrófono azul), no como archivo MP3.</small>
        </div>
      )}
      {(tipo === "imagen" || tipo === "video") && (
        <label>{tipo === "imagen" ? "Imagen" : "Vídeo"}<input type="file" accept={tipo === "imagen" ? "image/*" : "video/*"} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setArchivo(f); setNombreArch(f.name); } }} /></label>
      )}
      <label>{tipo === "texto" ? "Mensaje" : tipo === "audio" ? "Texto después del audio (opcional)" : "Pie (opcional)"}
        <textarea rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Hoy a las 19:00 empieza la clase 1 👉 https://…" />
      </label>
      <small className="sis-mut">Los enlaces se cambian solos por enlaces cortos propios que cuentan los clics por campaña y envío.</small>
      <div className="com-fila">
        <label className="com-check"><input type="radio" checked={cuando === "ahora"} onChange={() => setCuando("ahora")} /> Enviar ahora</label>
        <label className="com-check"><input type="radio" checked={cuando === "programar"} onChange={() => setCuando("programar")} /> Programar</label>
        {cuando === "programar" && <CampoFecha at={fecha} onAt={setFecha} aria-label="Fecha y hora de España" />}
        <span className="sp" />
        <button type="button" className="btn primary" disabled={ocupado} onClick={enviar}>{conv !== null && ocupado ? `Preparando el audio… ${Math.round(conv * 100)} %` : ocupado ? "Guardando…" : cuando === "ahora" ? "Enviar" : "Programar"}</button>
      </div>
      {cuando === "programar" && <small className="sis-mut">{fecha ? <>Se manda el <b>{diaLargo(new Date(fecha)).toLowerCase()} a las {horaDe(new Date(fecha))}</b>, hora de España.</> : "La hora es la de España."}</small>}
    </div></VarsCampana>
  );
}

// ─────────────────────────────── mensajes de la campaña
const ICO: Record<TipoEnvio, string> = { texto: "💬", audio: "🎤", imagen: "📷", video: "🎥" };

export function MensajesCampana({ d, c }: { d: Datos; c: Campana }) {
  const { sesion, aviso } = useMarketing();
  const [envios, setEnvios] = useState<Envio[] | null>(null);
  const [ahora, setAhora] = useState(0);
  const [stats, setStats] = useState<Embudo["envios"]>([]);
  const [nuevo, setNuevo] = useState(false);
  const [editar, setEditar] = useState<Envio | null>(null);
  const [ver, setVer] = useState<Envio | null>(null);
  const cargar = useCallback(() => Promise.all([
    leerEnvios(sesion.empresaId, 300, c.id).then((x) => { setEnvios(x); setAhora(Date.now()); }, (e) => aviso((e as Error).message)),
    leerEmbudo(sesion.empresaId, c.id).then((x) => setStats(x?.envios ?? []), () => {}),
  ]), [sesion.empresaId, c.id, aviso]);
  useEffect(() => { void cargar(); const t = setInterval(cargar, 20000); return () => clearInterval(t); }, [cargar]);
  const pend = (e: Envio) => ["borrador", "programado", "enviando"].includes(e.estado);
  const lista = [...(envios ?? [])].sort((a, b) => Number(pend(b)) - Number(pend(a)) || (pend(a) ? 1 : -1) * (a.programado_at ?? "").localeCompare(b.programado_at ?? ""));
  return (
    <section>
      <div className="com-fila">
        <p className="sis-mut" style={{ flex: 1, margin: 0 }}>Los mensajes van a los grupos de la campaña (todos, o los que elijas), uno detrás de otro con pausas para no bloquear el número. Los enlaces se cambian solos por enlaces cortos que cuentan los clics. Las horas son de España.</p>
        {d.editor && <button type="button" className="btn primary" onClick={() => setNuevo(true)}>+ Nuevo mensaje</button>}
      </div>
      {envios === null ? <p className="sis-mut">Cargando…</p> : !lista.length ? <div className="sis-vacio">Aún no hay mensajes. Programa la secuencia de la campaña (bienvenida, recordatorios, enlaces de cada clase…).</div> : (
        <ul className="com-timeline">
          {lista.map((e) => {
            const st = stats.find((x) => x.id === e.id);
            return (
              <li key={e.id} className={e.estado}>
                <span className="cuando">{e.programado_at ? diaCorto(new Date(e.programado_at)) : "Sin fecha"}</span>
                <div className="que"><b>{ICO[e.tipo]} {estadoEnvio(e.estado)}</b>{e.motivo === "transicion" ? " · transición" : ""}{e.grupos?.length ? ` · ${e.grupos.length === 1 ? "1 grupo elegido" : `${e.grupos.length} grupos elegidos`}` : ""}
                  <p>{e.texto || (e.tipo === "audio" ? "Nota de voz" : e.tipo === "imagen" ? "Imagen" : e.tipo === "video" ? "Vídeo" : "")}</p></div>
                <div className="nums">
                  {e.total > 0 && <span title="Grupos entregados">✓ {e.enviados}/{e.total}</span>}
                  {e.fallidos > 0 && <span className="r" title="Grupos con fallo o por revisar: abre el detalle">✕ {e.fallidos} por revisar</span>}
                  {st && !pend(e) && <span title="Clics en sus enlaces">👆 {st.clics}</span>}
                  {st && !pend(e) && <span className={st.bajas ? "r" : ""} title="Bajas en las horas siguientes">🚪 {st.bajas}</span>}
                  {e.total > 0 && <button type="button" className="btn mini" onClick={() => setVer(e)}>Detalle</button>}
                  {d.editor && e.estado === "programado" && e.programado_at && new Date(e.programado_at).getTime() > ahora + 60000 &&
                    <button type="button" className="btn mini" onClick={() => setEditar(e)}>Editar</button>}
                  {d.editor && pend(e) && <button type="button" className="btn mini ghost" onClick={async () => {
                    if (!confirm("¿Cancelar este mensaje? Los grupos que ya lo recibieron no cambian.")) return;
                    await cancelarEnvio(e.id).catch((x) => aviso((x as Error).message)); await cargar();
                  }}>Cancelar</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(nuevo || editar) && <Modal titulo={editar ? "Editar mensaje" : "Nuevo mensaje"} ancho onCerrar={() => { setNuevo(false); setEditar(null); }}>
        <Compositor d={d} c={c} editar={editar ?? undefined} onHecho={() => { setNuevo(false); setEditar(null); void cargar(); }} />
      </Modal>}
      {ver && <DetalleEnvio d={d} e={ver} onCerrar={() => { setVer(null); void cargar(); }} />}
    </section>
  );
}

export const estadoEnvio = (e: string) => ({ borrador: "Borrador", programado: "Programado", enviando: "Enviando…", enviado: "Enviado", con_fallos: "Con fallos", cancelado: "Cancelado" } as Record<string, string>)[e] ?? e;

function DetalleEnvio({ d, e, onCerrar }: { d: Datos; e: Envio; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [cola, setCola] = useState<FilaCola[]>([]);
  const [ocupada, setOcupada] = useState<number | null>(null);
  const [media, setMedia] = useState<string | null>(null);
  const cargar = useCallback(() => leerCola(e.id).then(setCola, () => {}), [e.id]);
  useEffect(() => { void cargar(); const t = setInterval(cargar, 10000); return () => clearInterval(t); }, [cargar]);
  useEffect(() => { if (e.media_ruta) verMedia(sesion.empresaId, e.media_ruta).then(setMedia, () => {}); }, [e.media_ruta, sesion.empresaId]);
  const g = (id: string | null) => d.grupos.find((x) => x.id === id)?.nombre ?? "—";
  const hacer = async (q: FilaCola, f: () => Promise<unknown>) => { setOcupada(q.id); try { await f(); await cargar(); } catch (x) { aviso((x as Error).message); } setOcupada(null); };
  const volver = (q: FilaCola) => hacer(q, async () => {
    const r = await reintentar(sesion.empresaId, q.id);
    if (r.ya) return aviso("Ya estaba en el grupo: queda como enviado");
    if (r.duda) {
      if (!confirm(`${r.duda} Míralo antes en el grupo: si ya está, se duplicará. ¿Reenviar de todas formas?`)) return;
      await reintentar(sesion.empresaId, q.id, true);
    }
    aviso("En cola: sale en menos de un minuto");
  });
  const marcar = (q: FilaCola) => { if (confirm(`¿Has visto el mensaje en «${g(q.grupo_id)}»? Quedará como enviado y no se volverá a mandar.`)) void hacer(q, () => marcarEnviado(sesion.empresaId, q.id)); };
  return (
    <Modal titulo="Detalle del envío" ancho onCerrar={onCerrar}>
      {e.texto && <p className="com-burbuja">{e.texto}</p>}
      {media && (e.tipo === "audio" ? <audio src={media} controls /> : e.tipo === "imagen" ? <img src={media} alt="" className="com-media" /> : <video src={media} controls className="com-media" />)}
      <ul className="com-dest">
        {cola.map((q) => {
          const mal = q.estado === "fallido" || q.estado === "revisar";
          return (
            <li key={q.id}>
              <div className="t"><b>{g(q.grupo_id)}</b>
                {q.estado === "enviado" ? <small>{fechaHora(q.enviado_at)}{q.mid ? <> · id <code>{q.mid.replace(/^wa:/, "")}</code></> : null}{q.manual_at ? " · marcado a mano" : ""}</small>
                  : q.error ? <small className={mal ? "r" : ""}>{q.error}</small> : null}</div>
              <span className={"sis-chip" + (mal ? " r" : q.estado === "enviado" ? " g" : "")}>{q.comprobar && (q.estado === "pendiente" || q.estado === "enviando") ? "Comprobando si llegó" : ESTADO_GRUPO[q.estado]}</span>
              {d.editor && mal && <div className="bts">
                <button type="button" className="btn mini" disabled={ocupada !== null} onClick={() => marcar(q)}>Marcar como enviado</button>
                <button type="button" className="btn mini ghost" disabled={ocupada !== null} onClick={() => volver(q)}>{ocupada === q.id ? "Mirando en WhatsApp…" : "Reintentar"}</button>
              </div>}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
const ESTADO_GRUPO: Record<FilaCola["estado"], string> = { pendiente: "En cola", enviando: "Enviando", enviado: "Enviado", fallido: "Fallido", revisar: "Revisar", cancelado: "Cancelado" };
