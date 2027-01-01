"use client";
// Mensajes de una campaña: compositor (uno o varios seguidos: texto, imagen/vídeo, nota de voz real; ahora o programado) y la lista de mensajes
// programados y enviados, con su resultado por grupo (entregados, clics y bajas después).
import { useCallback, useEffect, useState } from "react";
import { VarsCampana } from "./VarsCampana";
import { useMarketing } from "@/marketing/Contexto";
import {
  cancelarEnvio, fechaHora, guardarEnvio, guardarTanda, leerCola, leerEmbudo, leerEnvios, marcarEnviado, reintentar, subirArchivo, subirNotaDeVoz, verMedia,
  type Campana, type Embudo, type Envio, type FilaCola, type MensajeTanda, type TipoEnvio,
} from "./datos";
import { CampoFecha } from "./CampoFecha";
import { CamposMensaje } from "./CamposMensaje";
import { estadoTanda, MAX_TANDA, mover, porTandas } from "./tandas";
import { diaCorto, diaLargo, horaDe, minutosCola } from "./horas";
import { Modal, type Datos } from "./VistaComunidades";

// ─────────────────────────────── compositor
const hoy = () => new Date();
/** Un mensaje del compositor. */
type Bloque = { id: string; tipo: TipoEnvio; texto: string; archivo: Blob | null; ruta: string | null; mime: string | null };
let nb = 0;
const bloque = (e?: Envio): Bloque => ({ id: e?.id ?? `n${++nb}`, tipo: e?.tipo ?? "texto", texto: e?.texto ?? "", archivo: null, ruta: e?.media_ruta ?? null, mime: e?.mime ?? null });

export function Compositor({ d, c, onHecho, editar }: { d: Datos; c: Campana; onHecho: () => void; editar?: Envio[] }) {
  const { sesion, aviso } = useMarketing();
  const [bs, setBs] = useState<Bloque[]>(() => editar?.length ? editar.map(bloque) : [bloque()]);
  const setB = (id: string, x: Partial<Bloque>) => setBs((l) => l.map((b) => b.id === id ? { ...b, ...x } : b));
  const [cuando, setCuando] = useState<"ahora" | "programar">(editar ? "programar" : "ahora");
  const [fecha, setFecha] = useState<string | null>(editar?.[0]?.programado_at ?? null);
  const [ocupado, setOcupado] = useState(false);
  const [conv, setConv] = useState<number | null>(null);
  const todos = d.grupos.filter((g) => g.campana_id === c.id && !g.fuera).sort((x, y) => x.orden - y.orden);
  // null = todos (también los que se añadan a la campaña antes de la hora); si no, solo los marcados.
  const [sel, setSel] = useState<string[] | null>(editar?.[0]?.grupos?.length ? editar[0].grupos : null);
  const marcados = todos.filter((g) => !sel || sel.includes(g.id));
  const grupos = marcados.length;
  const marcar = (ids: string[]) => setSel(todos.every((g) => ids.includes(g.id)) ? null : ids);
  const minutos = minutosCola(grupos * bs.length, d.ajustes);
  const varios = bs.length > 1;

  const enviar = async () => {
    if (!todos.length) return aviso("La campaña aún no tiene grupos");
    if (!grupos) return aviso("Marca al menos un grupo");
    for (const [i, b] of bs.entries()) {
      const cual = varios ? ` del mensaje ${i + 1}` : "";
      if (b.tipo === "texto" && !b.texto.trim()) return aviso(varios ? `Escribe el mensaje ${i + 1} o quítalo` : "Escribe el mensaje");
      if (b.tipo !== "texto" && !b.archivo && !b.ruta) return aviso(b.tipo === "audio" ? `Graba o sube la nota de voz${cual}` : `Sube el archivo${cual}`);
    }
    if (cuando === "programar" && !fecha) return aviso("Pon la fecha y hora");
    const at = cuando === "ahora" ? hoy() : new Date(fecha!);
    if (cuando === "programar" && at < hoy()) return aviso("La fecha ya ha pasado");
    if (cuando === "ahora" && !confirm(`${varios ? `Se enviarán ${bs.length} mensajes seguidos` : "Se enviará"} a ${grupos} grupo${grupos === 1 ? "" : "s"} (unos ${minutos} min con las pausas anti-bloqueo). ¿Enviar?`)) return;
    setOcupado(true);
    try {
      const msgs: MensajeTanda[] = [];
      for (const b of bs) {
        let ruta = b.tipo === "texto" ? null : b.ruta, mime = b.tipo === "texto" ? null : b.mime;
        if (b.archivo && b.tipo !== "texto") {
          const nombre = b.archivo instanceof File ? b.archivo.name : b.tipo === "audio" ? "nota.ogg" : "archivo";
          ruta = b.tipo === "audio" ? await subirNotaDeVoz(sesion.empresaId, b.archivo, nombre, setConv) : await subirArchivo(sesion.empresaId, b.archivo, nombre);
          mime = b.tipo === "audio" ? "audio/ogg" : b.archivo.type || null;
          setConv(null);
          setB(b.id, { archivo: null, ruta, mime }); // si algo falla después, no se vuelve a subir
        }
        msgs.push({ campanas: [c.id], grupos: sel ? marcados.map((g) => g.id) : null, tipo: b.tipo, texto: b.texto.trim() || null, media_ruta: ruta, mime, programado_at: at.toISOString() });
      }
      if (varios || (editar?.length ?? 0) > 1) await guardarTanda(sesion.empresaId, msgs, editar?.map((e) => e.id));
      else await guardarEnvio({ id: editar?.[0]?.id, empresa_id: sesion.empresaId, ...msgs[0], motivo: "manual", estado: "programado" });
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
      {bs.map((b, i) => (
        <div key={b.id} className={varios ? "com-accion" : "com-solo"}>
          {varios && <div className="com-fila"><b>Mensaje {i + 1}</b><span className="sp" />
            <button type="button" className="btn mini ghost" disabled={i === 0} aria-label={`Subir el mensaje ${i + 1}`} onClick={() => setBs(mover(bs, i, i - 1))}>↑</button>
            <button type="button" className="btn mini ghost" disabled={i === bs.length - 1} aria-label={`Bajar el mensaje ${i + 1}`} onClick={() => setBs(mover(bs, i, i + 1))}>↓</button>
            <button type="button" className="btn mini ghost" aria-label={`Quitar el mensaje ${i + 1}`} onClick={() => { if ((!b.texto.trim() && !b.archivo && !b.ruta) || confirm(`¿Quitar el mensaje ${i + 1}?`)) setBs(bs.filter((x) => x.id !== b.id)); }}>✕</button></div>}
          <CamposMensaje tipo={b.tipo} texto={b.texto} yaHay={!!b.ruta && !b.archivo} filas={varios ? 4 : 6}
            onTipo={(tipo) => setB(b.id, { tipo, archivo: null, ruta: null, mime: null })} onTexto={(texto) => setB(b.id, { texto })} onArchivo={(archivo) => setB(b.id, { archivo })} />
        </div>
      ))}
      {bs.length < MAX_TANDA && <button type="button" className="btn com-otro" onClick={() => setBs([...bs, bloque()])}>+ Añadir otro mensaje</button>}
      {varios && <small className="sis-mut">En cada grupo salen seguidos y en este orden, con unos segundos entre uno y otro.</small>}
      <small className="sis-mut">Los enlaces se cambian solos por enlaces cortos propios que cuentan los clics por campaña y envío.</small>
      <div className="com-fila">
        <label className="com-check"><input type="radio" checked={cuando === "ahora"} onChange={() => setCuando("ahora")} /> Enviar ahora</label>
        <label className="com-check"><input type="radio" checked={cuando === "programar"} onChange={() => setCuando("programar")} /> Programar</label>
        {cuando === "programar" && <CampoFecha at={fecha} onAt={setFecha} aria-label="Fecha y hora de España" />}
        <span className="sp" />
        <button type="button" className="btn primary" disabled={ocupado} onClick={enviar}>{conv !== null && ocupado ? `Preparando el audio… ${Math.round(conv * 100)} %` : ocupado ? "Guardando…" : `${cuando === "ahora" ? "Enviar" : "Programar"}${varios ? ` los ${bs.length} mensajes` : ""}`}</button>
      </div>
      {cuando === "programar" && <small className="sis-mut">{fecha ? <>{varios ? "Se mandan" : "Se manda"} el <b>{diaLargo(new Date(fecha)).toLowerCase()} a las {horaDe(new Date(fecha))}</b>, hora de España.</> : "La hora es la de España."}</small>}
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
  const [editar, setEditar] = useState<Envio[] | null>(null);
  const [ver, setVer] = useState<Envio | null>(null);
  const cargar = useCallback(() => Promise.all([
    leerEnvios(sesion.empresaId, 300, c.id).then((x) => { setEnvios(x); setAhora(Date.now()); }, (e) => aviso((e as Error).message)),
    leerEmbudo(sesion.empresaId, c.id).then((x) => setStats(x?.envios ?? []), () => {}),
  ]), [sesion.empresaId, c.id, aviso]);
  useEffect(() => { void cargar(); const t = setInterval(cargar, 20000); return () => clearInterval(t); }, [cargar]);
  const pend = (e: { estado: string }) => ["borrador", "programado", "enviando"].includes(e.estado);
  // Los mensajes que van seguidos se ven juntos, como uno.
  const lista = porTandas(envios ?? []).map((t) => ({ t, e: { ...t[0], estado: estadoTanda(t) } }))
    .sort(({ e: a }, { e: b }) => Number(pend(b)) - Number(pend(a)) || (pend(a) ? 1 : -1) * (a.programado_at ?? "").localeCompare(b.programado_at ?? ""));
  return (
    <section>
      <div className="com-fila">
        <p className="sis-mut" style={{ flex: 1, margin: 0 }}>Los mensajes van a los grupos de la campaña (todos, o los que elijas), uno detrás de otro con pausas para no bloquear el número. Los enlaces se cambian solos por enlaces cortos que cuentan los clics. Las horas son de España.</p>
        {d.editor && <button type="button" className="btn primary" onClick={() => setNuevo(true)}>+ Nuevo mensaje</button>}
      </div>
      {envios === null ? <p className="sis-mut">Cargando…</p> : !lista.length ? <div className="sis-vacio">Aún no hay mensajes. Programa la secuencia de la campaña (bienvenida, recordatorios, enlaces de cada clase…).</div> : (
        <ul className="com-timeline">
          {lista.map(({ t, e }) => (
            <li key={e.id} className={e.estado}>
              <span className="cuando">{e.programado_at ? diaCorto(new Date(e.programado_at)) : "Sin fecha"}</span>
              <div className="que"><b>{t.length > 1 ? `${t.length} mensajes seguidos · ` : `${ICO[e.tipo]} `}{estadoEnvio(e.estado)}</b>{e.motivo === "transicion" ? " · transición" : ""}{e.grupos?.length ? ` · ${e.grupos.length === 1 ? "1 grupo elegido" : `${e.grupos.length} grupos elegidos`}` : ""}
                {t.map((m) => <div key={m.id} className={t.length > 1 ? "com-sub" : undefined}>
                  <p>{t.length > 1 ? `${ICO[m.tipo]} ` : ""}{m.texto || (m.tipo === "audio" ? "Nota de voz" : m.tipo === "imagen" ? "Imagen" : m.tipo === "video" ? "Vídeo" : "")}</p>
                  {t.length > 1 && m.total > 0 && <div className="nums"><Numeros e={m} st={stats.find((x) => x.id === m.id)} pend={pend(m)} onVer={() => setVer(m)} /></div>}
                </div>)}</div>
              <div className="nums">
                {t.length === 1 && <Numeros e={e} st={stats.find((x) => x.id === e.id)} pend={pend(e)} onVer={() => setVer(t[0])} />}
                {d.editor && t.every((m) => m.estado === "programado") && e.programado_at && new Date(e.programado_at).getTime() > ahora + 60000 &&
                  <button type="button" className="btn mini" onClick={() => setEditar(t)}>Editar</button>}
                {d.editor && pend(e) && <button type="button" className="btn mini ghost" onClick={async () => {
                  if (!confirm(`¿Cancelar ${t.length > 1 ? `estos ${t.length} mensajes` : "este mensaje"}? Los grupos que ya lo recibieron no cambian.`)) return;
                  await cancelarEnvio(t.map((m) => m.id)).catch((x) => aviso((x as Error).message)); await cargar();
                }}>Cancelar</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {(nuevo || editar) && <Modal titulo={editar ? "Editar mensaje" : "Nuevo mensaje"} ancho onCerrar={() => { setNuevo(false); setEditar(null); }}>
        <Compositor d={d} c={c} editar={editar ?? undefined} onHecho={() => { setNuevo(false); setEditar(null); void cargar(); }} />
      </Modal>}
      {ver && <DetalleEnvio d={d} e={ver} onCerrar={() => { setVer(null); void cargar(); }} />}
    </section>
  );
}

function Numeros({ e, st, pend, onVer }: { e: Envio; st?: Embudo["envios"][number]; pend: boolean; onVer: () => void }) {
  return <>
    {e.total > 0 && <span title="Grupos entregados">✓ {e.enviados}/{e.total}</span>}
    {e.fallidos > 0 && <span className="r" title="Grupos con fallo o por revisar: abre el detalle">✕ {e.fallidos} por revisar</span>}
    {st && !pend && <span title="Clics en sus enlaces">👆 {st.clics}</span>}
    {st && !pend && <span className={st.bajas ? "r" : ""} title="Bajas en las horas siguientes">🚪 {st.bajas}</span>}
    {e.total > 0 && <button type="button" className="btn mini" onClick={onVer}>Detalle</button>}
  </>;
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
