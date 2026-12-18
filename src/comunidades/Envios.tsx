"use client";
// Pestaña Envíos y plantillas: compositor rápido (a una o varias campañas, texto, imagen/vídeo, nota de voz real, ahora o programado),
// lista de envíos con su cola por grupo, y plantillas de secuencia con hitos y variables.
import { useCallback, useEffect, useRef, useState } from "react";
import { useMarketing } from "@/marketing/Contexto";
import {
  TIPOS, borrarPlantilla, cancelarEnvio, claveDe, desfase, fechaHora, guardarEnvio, guardarPlantilla, leerCola, leerEnvios, reintentar, subirArchivo, verMedia,
  type Envio, type Hito, type MsgPlantilla, type Plantilla, type TipoCampana, type TipoEnvio,
} from "./datos";
import { estadoEnvio } from "./Campanas";
import { Modal, type Datos } from "./VistaComunidades";

const TIPOS_ENVIO: { k: TipoEnvio; t: string }[] = [
  { k: "texto", t: "💬 Texto" }, { k: "audio", t: "🎤 Nota de voz" }, { k: "imagen", t: "📷 Imagen" }, { k: "video", t: "🎥 Vídeo" },
];

export function Envios({ d }: { d: Datos }) {
  const [sub, setSub] = useState<"envios" | "plantillas">("envios");
  return (
    <section>
      <div className="com-sub">
        <button type="button" className={"btn mini" + (sub === "envios" ? " on" : "")} onClick={() => setSub("envios")}>Envíos</button>
        <button type="button" className={"btn mini" + (sub === "plantillas" ? " on" : "")} onClick={() => setSub("plantillas")}>Plantillas de secuencia</button>
      </div>
      {sub === "envios" ? <ListaEnvios d={d} /> : <Plantillas d={d} />}
    </section>
  );
}

// ─────────────────────────────── compositor
/** Graba una nota de voz con el micrófono (se manda como audio de voz de WhatsApp, no como archivo). */
function Grabadora({ onListo }: { onListo: (b: Blob | null) => void }) {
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

export function Compositor({ d, onHecho, inicial }: { d: Datos; onHecho: () => void; inicial?: string[] }) {
  const { sesion, aviso } = useMarketing();
  const [camps, setCamps] = useState<Set<string>>(new Set(inicial ?? []));
  const [tipo, setTipo] = useState<TipoEnvio>("texto");
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState<Blob | null>(null);
  const [nombreArch, setNombreArch] = useState("");
  const [cuando, setCuando] = useState<"ahora" | "programar">("ahora");
  const [fecha, setFecha] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const activas = d.campanas.filter((c) => c.estado !== "archivada");
  const grupos = d.grupos.filter((g) => g.campana_id && camps.has(g.campana_id)).length;
  const a = d.ajustes;
  const minutos = Math.ceil((grupos * (((a?.pausa_min ?? 5) + (a?.pausa_max ?? 15)) / 2)) / 60);
  const vars = [...new Set(d.campanas.filter((c) => camps.has(c.id)).flatMap((c) => Object.keys(c.variables)))];

  const enviar = async () => {
    if (!camps.size) return aviso("Elige al menos una campaña");
    if (tipo === "texto" && !texto.trim()) return aviso("Escribe el mensaje");
    if (tipo !== "texto" && !archivo) return aviso(tipo === "audio" ? "Graba o sube la nota de voz" : "Sube el archivo");
    if (cuando === "programar" && !fecha) return aviso("Pon la fecha y hora");
    const at = cuando === "ahora" ? new Date() : new Date(fecha);
    if (cuando === "programar" && at.getTime() < Date.now()) return aviso("La fecha ya ha pasado");
    if (cuando === "ahora" && !confirm(`Se enviará a ${grupos} grupo${grupos === 1 ? "" : "s"} (unos ${minutos} min con las pausas anti-bloqueo). ¿Enviar?`)) return;
    setOcupado(true);
    try {
      const ruta = archivo ? await subirArchivo(sesion.empresaId, archivo, nombreArch || (tipo === "audio" ? `nota.${(archivo.type.split("/")[1] ?? "ogg").split(";")[0]}` : "archivo")) : null;
      await guardarEnvio({
        empresa_id: sesion.empresaId, campanas: [...camps], tipo, texto: texto.trim() || null, media_ruta: ruta, mime: archivo?.type || null,
        programado_at: at.toISOString(), motivo: "manual", estado: "programado",
      });
      aviso(cuando === "ahora" ? "Enviando: empieza en menos de un minuto" : `Programado para el ${fechaHora(at.toISOString())}`);
      onHecho();
    } catch (e) { aviso((e as Error).message); }
    setOcupado(false);
  };

  return (
    <div className="sis-ed com-comp">
      <div>
        <h4>Campañas destino</h4>
        <div className="com-chips">
          {activas.map((c) => (
            <button key={c.id} type="button" className={"com-chip" + (camps.has(c.id) ? " on" : "")} onClick={() => { const n = new Set(camps); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); setCamps(n); }}>
              {TIPOS.find((t) => t.k === c.tipo)?.ico} {c.nombre}
            </button>
          ))}
          {!activas.length && <span className="sis-mut">Crea primero una campaña.</span>}
        </div>
        {camps.size > 0 && <small className="sis-mut">{grupos} grupos · unos {minutos} min con pausas de {a?.pausa_min ?? 5}–{a?.pausa_max ?? 15} s entre grupos.</small>}
      </div>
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
        <textarea rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Hoy a las 19:00 empieza la clase 1 👉 {{link_clase_1}}" />
      </label>
      {vars.length > 0 && <div className="com-chips">{vars.map((v) => <button key={v} type="button" className="com-chip mono" onClick={() => setTexto((t) => `${t}{{${v}}}`)}>{`{{${v}}}`}</button>)}</div>}
      <small className="sis-mut">Los enlaces se cambian solos por enlaces cortos propios que cuentan los clics por campaña y envío.</small>
      <div className="com-fila">
        <label className="com-check"><input type="radio" checked={cuando === "ahora"} onChange={() => setCuando("ahora")} /> Enviar ahora</label>
        <label className="com-check"><input type="radio" checked={cuando === "programar"} onChange={() => setCuando("programar")} /> Programar</label>
        {cuando === "programar" && <input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
        <span className="sp" />
        <button type="button" className="btn primary" disabled={ocupado} onClick={enviar}>{ocupado ? "Guardando…" : cuando === "ahora" ? "Enviar" : "Programar"}</button>
      </div>
    </div>
  );
}

// ─────────────────────────────── envíos
function ListaEnvios({ d }: { d: Datos }) {
  const { sesion, aviso } = useMarketing();
  const [envios, setEnvios] = useState<Envio[] | null>(null);
  const [filtro, setFiltro] = useState<"pendientes" | "hechos">("pendientes");
  const [nuevo, setNuevo] = useState(false);
  const [ver, setVer] = useState<Envio | null>(null);
  const cargar = useCallback(() => leerEnvios(sesion.empresaId).then(setEnvios, (e) => aviso((e as Error).message)), [sesion.empresaId, aviso]);
  useEffect(() => { void cargar(); const t = setInterval(cargar, 20000); return () => clearInterval(t); }, [cargar]);
  const nom = (ids: string[]) => ids.map((id) => d.campanas.find((c) => c.id === id)?.nombre ?? "—").join(" + ");
  const lista = (envios ?? []).filter((e) => filtro === "pendientes" ? ["borrador", "programado", "enviando"].includes(e.estado) : !["borrador", "programado", "enviando"].includes(e.estado));
  if (filtro === "pendientes") lista.sort((a, b) => (a.programado_at ?? "9").localeCompare(b.programado_at ?? "9"));
  return (
    <>
      <div className="com-fila">
        <button type="button" className={"btn mini" + (filtro === "pendientes" ? " on" : "")} onClick={() => setFiltro("pendientes")}>Programados y en curso</button>
        <button type="button" className={"btn mini" + (filtro === "hechos" ? " on" : "")} onClick={() => setFiltro("hechos")}>Enviados</button>
        <span className="sp" />
        {d.editor && <button type="button" className="btn primary" onClick={() => setNuevo(true)}>+ Nuevo envío</button>}
      </div>
      {envios === null ? <p className="sis-mut">Cargando…</p> : !lista.length ? <div className="sis-vacio">Nada por aquí.</div> : (
        <table className="com-tabla">
          <thead><tr><th>Cuándo</th><th>Mensaje</th><th>Campañas</th><th>Estado</th><th>Grupos</th><th /></tr></thead>
          <tbody>
            {lista.map((e) => (
              <tr key={e.id}>
                <td>{e.programado_at ? fechaHora(e.programado_at) : <span className="sis-mut">Sin fecha (falta el hito)</span>}{e.hito ? <small>{desfase(e.offset_min ?? 0, e.hito)}</small> : null}</td>
                <td className="com-txt">{TIPOS_ENVIO.find((t) => t.k === e.tipo)?.t.split(" ")[0]} {e.texto ?? ""}</td>
                <td>{nom(e.campanas)}{e.motivo === "transicion" ? <small>Transición</small> : e.motivo === "secuencia" ? <small>Secuencia</small> : null}</td>
                <td><span className={"sis-chip" + (e.estado === "con_fallos" ? " r" : e.estado === "enviando" ? " y" : "")}>{estadoEnvio(e.estado)}</span></td>
                <td>{e.total ? `${e.enviados}/${e.total}${e.fallidos ? ` · ${e.fallidos} ✕` : ""}` : "—"}</td>
                <td>
                  {e.total > 0 && <button type="button" className="btn mini" onClick={() => setVer(e)}>Detalle</button>}
                  {d.editor && ["programado", "borrador", "enviando"].includes(e.estado) && <button type="button" className="btn mini ghost" onClick={async () => {
                    if (!confirm("¿Cancelar este envío? Los grupos que ya lo recibieron no cambian.")) return;
                    await cancelarEnvio(e.id).catch((x) => aviso((x as Error).message)); await cargar();
                  }}>Cancelar</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {nuevo && <Modal titulo="Nuevo envío" ancho onCerrar={() => setNuevo(false)}><Compositor d={d} onHecho={() => { setNuevo(false); void cargar(); }} /></Modal>}
      {ver && <DetalleEnvio d={d} e={ver} onCerrar={() => { setVer(null); void cargar(); }} />}
    </>
  );
}

function DetalleEnvio({ d, e, onCerrar }: { d: Datos; e: Envio; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [cola, setCola] = useState<Awaited<ReturnType<typeof leerCola>>>([]);
  const [media, setMedia] = useState<string | null>(null);
  const cargar = useCallback(() => leerCola(e.id).then(setCola, () => {}), [e.id]);
  useEffect(() => { void cargar(); }, [cargar]);
  useEffect(() => { if (e.media_ruta) verMedia(sesion.empresaId, e.media_ruta).then(setMedia, () => {}); }, [e.media_ruta, sesion.empresaId]);
  const g = (id: string | null) => d.grupos.find((x) => x.id === id)?.nombre ?? "—";
  const est: Record<string, string> = { pendiente: "En cola", enviando: "Enviando", enviado: "Enviado ✓", fallido: "Fallido", revisar: "Revisar", cancelado: "Cancelado" };
  return (
    <Modal titulo="Detalle del envío" ancho onCerrar={onCerrar}>
      {e.texto && <p className="com-burbuja">{e.texto}</p>}
      {media && (e.tipo === "audio" ? <audio src={media} controls /> : e.tipo === "imagen" ? <img src={media} alt="" className="com-media" /> : <video src={media} controls className="com-media" />)}
      <table className="com-tabla">
        <thead><tr><th>Grupo</th><th>Estado</th><th>Intentos</th><th>Enviado</th><th /></tr></thead>
        <tbody>
          {cola.map((q) => (
            <tr key={q.id}><td>{g(q.grupo_id)}</td><td><span className={"sis-chip" + (q.estado === "fallido" || q.estado === "revisar" ? " r" : "")}>{est[q.estado] ?? q.estado}</span>{q.error ? <small>{q.error}</small> : null}</td>
              <td>{q.intentos}</td><td>{fechaHora(q.enviado_at)}</td>
              <td>{d.editor && (q.estado === "fallido" || q.estado === "revisar") && <button type="button" className="btn mini" onClick={async () => {
                if (q.estado === "revisar" && !confirm("Se cortó a mitad: mira antes en el grupo si llegó. ¿Reenviar?")) return;
                try { await reintentar(sesion.empresaId, q.id); await cargar(); } catch (x) { aviso((x as Error).message); }
              }}>Reintentar</button>}</td></tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

// ─────────────────────────────── plantillas de secuencia
const PLANTILLAS_BASE: Record<TipoCampana, { hitos: Hito[]; variables: string[] }> = {
  webinar: { hitos: [{ k: "clase_1", nombre: "Clase 1" }, { k: "clase_2", nombre: "Clase 2" }, { k: "clase_3", nombre: "Clase 3 / Venta" }, { k: "cierre", nombre: "Cierre carrito" }], variables: ["link_clase_1", "link_clase_2", "link_clase_3", "link_oferta", "link_agenda"] },
  meteorico: { hitos: [{ k: "apertura", nombre: "Apertura carrito" }, { k: "cierre", nombre: "Cierre carrito" }], variables: ["link_oferta", "link_agenda"] },
  evergreen: { hitos: [], variables: ["link_agenda"] },
};

function Plantillas({ d }: { d: Datos }) {
  const { sesion, aviso } = useMarketing();
  const [ed, setEd] = useState<Plantilla | null>(null);
  const nueva = (tipo: TipoCampana) => setEd({ id: "", empresa_id: sesion.empresaId, nombre: `${TIPOS.find((t) => t.k === tipo)?.t} estándar`, tipo, ...PLANTILLAS_BASE[tipo], mensajes: [] });
  if (ed) return <EditorPlantilla d={d} p={ed} onCerrar={() => setEd(null)} />;
  return (
    <>
      <div className="com-fila">
        {d.editor && TIPOS.map((t) => <button key={t.k} type="button" className="btn mini" onClick={() => nueva(t.k)}>+ Plantilla {t.t}</button>)}
      </div>
      {!d.plantillas.length ? <div className="sis-vacio">Sin plantillas. Crea una (p. ej. «Webinar estándar») con sus hitos y mensajes, y al crear una campaña solo rellenas fechas y enlaces.</div> : (
        <div className="com-cards">
          {d.plantillas.map((p) => (
            <div key={p.id} className="com-card" role="button" tabIndex={0} onClick={() => setEd(p)} onKeyDown={(e) => { if (e.key === "Enter") setEd(p); }}>
              <div className="t"><b>{p.nombre}</b><span className="sis-chip">{TIPOS.find((t) => t.k === p.tipo)?.t}</span></div>
              <small className="sis-mut">{p.hitos.length} hitos · {p.mensajes.length} mensajes · {p.variables.length} variables</small>
              {d.editor && <button type="button" className="btn mini ghost" onClick={async (e) => { e.stopPropagation(); if (!confirm(`¿Borrar «${p.nombre}»?`)) return; await borrarPlantilla(p.id).catch((x) => aviso((x as Error).message)); await d.recargar(); }}>Borrar</button>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

const UNIDADES = [{ k: 1, t: "min" }, { k: 60, t: "horas" }, { k: 1440, t: "días" }];
const unidadDe = (m: number) => (m !== 0 && m % 1440 === 0 ? 1440 : m !== 0 && m % 60 === 0 ? 60 : 1);

function EditorPlantilla({ d, p, onCerrar }: { d: Datos; p: Plantilla; onCerrar: () => void }) {
  const { sesion, aviso } = useMarketing();
  const [x, setX] = useState<Plantilla>(p);
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const setMsg = (id: string, c: Partial<MsgPlantilla>) => setX({ ...x, mensajes: x.mensajes.map((m) => m.id === id ? { ...m, ...c } : m) });
  const orden = (ms: MsgPlantilla[]) => [...ms].sort((a, b) => x.hitos.findIndex((h) => h.k === a.hito) - x.hitos.findIndex((h) => h.k === b.hito) || a.offset_min - b.offset_min);
  const guardar = async () => {
    setGuardando(true);
    try {
      const hitos = x.hitos.filter((h) => h.nombre.trim()).map((h) => ({ k: h.k || claveDe(h.nombre), nombre: h.nombre.trim() }));
      await guardarPlantilla({ id: x.id || undefined, empresa_id: sesion.empresaId, nombre: x.nombre.trim() || "Plantilla", tipo: x.tipo, hitos, variables: x.variables.map(claveDe).filter(Boolean), mensajes: orden(x.mensajes) });
      aviso("Plantilla guardada"); await d.recargar(); onCerrar();
    } catch (e) { aviso((e as Error).message); }
    setGuardando(false);
  };
  return (
    <div className="sis-ed">
      <button type="button" className="btn ghost mini" onClick={onCerrar}>← Plantillas</button>
      <input className="titulo" type="text" value={x.nombre} disabled={!d.editor} onChange={(e) => setX({ ...x, nombre: e.target.value })} />
      <div className="com-dos">
        <div>
          <h4>Fechas hito</h4>
          {x.hitos.map((h, i) => (
            <div key={i} className="com-fila">
              <input value={h.nombre} disabled={!d.editor} onChange={(e) => setX({ ...x, hitos: x.hitos.map((y, j) => j === i ? { k: y.k || "", nombre: e.target.value } : y) })} placeholder="Clase 1" />
              {d.editor && <button type="button" className="btn mini ghost" onClick={() => setX({ ...x, hitos: x.hitos.filter((_, j) => j !== i) })} aria-label="Quitar">✕</button>}
            </div>
          ))}
          {d.editor && <button type="button" className="btn mini" onClick={() => setX({ ...x, hitos: [...x.hitos, { k: "", nombre: "" }] })}>+ Hito</button>}
        </div>
        <div>
          <h4>Variables</h4>
          <div className="com-chips">{x.variables.map((v, i) => <span key={i} className="com-chip mono on">{`{{${v}}}`}{d.editor && <button type="button" onClick={() => setX({ ...x, variables: x.variables.filter((_, j) => j !== i) })} aria-label="Quitar">✕</button>}</span>)}</div>
          {d.editor && <form className="com-fila" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const v = claveDe(String(f.get("v") ?? "")); if (v && !x.variables.includes(v)) setX({ ...x, variables: [...x.variables, v] }); e.currentTarget.reset(); }}>
            <input name="v" placeholder="link_oferta" className="mono" /><button type="submit" className="btn mini">+ Variable</button></form>}
        </div>
      </div>
      <h4>Mensajes de la secuencia</h4>
      {orden(x.mensajes).map((m) => {
        const u = unidadDe(m.offset_min);
        const hitoN = x.hitos.find((h) => (h.k || claveDe(h.nombre)) === m.hito)?.nombre ?? "—";
        return (
          <div key={m.id} className="com-msg">
            <div className="com-fila">
              <select value={m.offset_min < 0 ? "-" : "+"} disabled={!d.editor} onChange={(e) => setMsg(m.id, { offset_min: Math.abs(m.offset_min) * (e.target.value === "-" ? -1 : 1) })}><option value="-">antes de</option><option value="+">después de</option></select>
              <input type="number" min={0} style={{ width: 80 }} disabled={!d.editor} value={Math.abs(m.offset_min) / u} onChange={(e) => setMsg(m.id, { offset_min: Math.round(Number(e.target.value) * u) * (m.offset_min < 0 ? -1 : 1) })} />
              <select value={u} disabled={!d.editor} onChange={(e) => setMsg(m.id, { offset_min: Math.round((m.offset_min / u) * Number(e.target.value)) })}>{UNIDADES.map((y) => <option key={y.k} value={y.k}>{y.t}</option>)}</select>
              <select value={m.hito} disabled={!d.editor} onChange={(e) => setMsg(m.id, { hito: e.target.value })}>
                {x.hitos.map((h) => <option key={h.k || h.nombre} value={h.k || claveDe(h.nombre)}>{h.nombre}</option>)}
              </select>
              <select value={m.tipo} disabled={!d.editor} onChange={(e) => setMsg(m.id, { tipo: e.target.value as TipoEnvio, media_ruta: null })}>{TIPOS_ENVIO.map((t) => <option key={t.k} value={t.k}>{t.t}</option>)}</select>
              <span className="sp" /><small className="sis-mut">{desfase(m.offset_min, hitoN)}</small>
              {d.editor && <button type="button" className="btn mini ghost" onClick={() => setX({ ...x, mensajes: x.mensajes.filter((y) => y.id !== m.id) })} aria-label="Quitar mensaje">✕</button>}
            </div>
            {m.tipo !== "texto" && (
              <div className="com-fila">
                {m.media_ruta ? <span className="sis-chip y">📎 {m.media_ruta.split("/").pop()}</span> : <span className="sis-chip r">Falta el archivo</span>}
                {d.editor && <input type="file" accept={m.tipo === "audio" ? "audio/*" : m.tipo === "imagen" ? "image/*" : "video/*"} disabled={subiendo === m.id} onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  setSubiendo(m.id);
                  try { setMsg(m.id, { media_ruta: await subirArchivo(sesion.empresaId, f, f.name), mime: f.type }); } catch (x2) { aviso((x2 as Error).message); }
                  setSubiendo(null);
                }} />}
              </div>
            )}
            <textarea rows={3} value={m.texto} disabled={!d.editor} onChange={(e) => setMsg(m.id, { texto: e.target.value })} placeholder="Faltan 2 horas para la clase 1 👉 {{link_clase_1}}" />
          </div>
        );
      })}
      {d.editor && <button type="button" className="btn mini" disabled={!x.hitos.length} onClick={() => setX({ ...x, mensajes: [...x.mensajes, { id: Math.random().toString(36).slice(2, 10), hito: x.hitos[0]?.k || claveDe(x.hitos[0]?.nombre ?? ""), offset_min: -120, tipo: "texto", texto: "" }] })}>+ Mensaje</button>}
      {d.editor && <div className="sis-pie"><span className="sp" /><button type="button" className="btn primary" disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar plantilla"}</button></div>}
    </div>
  );
}
