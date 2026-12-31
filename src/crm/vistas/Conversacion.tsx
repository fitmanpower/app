"use client";
// Conversación de la persona dentro de la app, como en Instagram: los mensajes guardados salen al instante, los nuevos llegan
// solos (webhook de Meta o de nuestro servidor de WhatsApp) y se puede escribir desde aquí, por Instagram o por WhatsApp.
// Con «grupo» enseña un grupo de WhatsApp. Si la llamada viene de la hoja, también el documento con la conversación.
import { BotonEnlaceReserva, personalizarEnlaces } from "./EnlaceReserva";
import { AvisoSeguimiento, BotonSeguimiento, useSeguimientoGrupo } from "./BotonSeguimiento";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { IcoCarita, IcoCheck, IcoNota, IcoPapelera, IcoChincheta, IcoChispa, IcoClip, IcoEnviar, IcoReloj, IcoResponder } from "./Iconos";
import { Avatar } from "./PanelChat";
import { BotonEmojis } from "./Emojis";
import { AdjuntoWa, esAdjuntoWa, esEtiquetaArchivo, Grabadora, ResumenChat, TextoNota, Transcripcion } from "./WaExtras";
import { EnviaDesde, EnviarPlantilla, useOficiales, useSalida, ventanaWa } from "./WaOficial";
import { veMensaje, type FiltroNumeros, type UsoEnvio, anclarMensaje, borrarMensaje, enviarArchivo, reaccionarMensaje, enviarMensaje, escucharGrupos, nuevaNota, escucharMensajes, grupoLeido, leerConversaciones, nombresEquipo, leerMensajes, leerMensajesGrupo, marcarLeido, type MensajeGuardado } from "../datos";
import { alCambiarPendientes, descartar, encolar, escucharEnvios, pendientesDe, reintentar, yaLlego } from "../envios";

type Fuente = { k: string; t: string; tipo: "ig" } | { k: string; t: string; tipo: "doc"; url: string };
const SIN_ENVIOS: MensajeGuardado[] = [];
const diaTxt = (d: string) => new Date(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const hora = (d: string) => new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
/** Documento de Google en modo vista (se ve dentro de la app si el navegador tiene sesión con acceso). */
const vistaDoc = (u: string) => { const m = u.match(/docs\.google\.com\/document\/d\/([\w-]+)/); return m ? `https://docs.google.com/document/d/${m[1]}/preview` : u; };
/** Un color por persona (como los nombres de los grupos de WhatsApp). Tonos muy separados entre sí y ordenados para que dos seguidos
 *  nunca se parezcan; en cada chat se reparten por orden de aparición, así dos participantes no comparten color hasta que se acaban. */
const COLORES = ["#e5484d", "#0090ff", "#30a46c", "#8e4ec6", "#f76b15", "#12a594", "#d6409f", "#3e63dd", "#a07553", "#7c9a1a", "#c2298a", "#0b7285",
  "#b54708", "#5b5bd6", "#2f9e44", "#c92a2a", "#1971c2", "#9c36b5", "#e67700", "#087f5b"];
const hashColor = (k: string) => { let h = 7; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES[h % COLORES.length]; };
/** Más participantes que colores: tono por ángulo áureo, siempre lejos de los anteriores. */
const colorN = (i: number) => (i < COLORES.length ? COLORES[i] : `hsl(${Math.round((i * 137.508) % 360)} 65% 42%)`);
const quienDe = (m: MensajeGuardado) => m.autor_tel || m.autor || m.contacto || "lead";
const REACCIONES = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const clave = (m: MensajeGuardado) => m.mid || `${m.at}|${m.nos}|${m.texto}`;
/** Reacciones que antes se guardaban como mensaje suelto: ahora van debajo del mensaje reaccionado. */
const esReaccionSuelta = (m: MensajeGuardado) => m.canal === "WA" && !m.adjunto && /^Reacción /.test(m.texto ?? "");
/** Por la API oficial el mensaje se apunta antes de enviarlo y su id cambia al salir: mientras tanto no se enseña (ya está la copia de envios.ts).
 *  Si lleva más de 2 minutos así, no se sabe si salió. */
const enCamino = (m: MensajeGuardado) => m.estado === "enviando" && Date.now() - Date.parse(m.at) < 120e3;
/** Une mensajes sin repetir, en orden. */
const unir = (a: MensajeGuardado[], b: MensajeGuardado[]) => {
  const mapa = new Map(a.map((m) => [clave(m), m]));
  for (const m of b) {
    if (esReaccionSuelta(m) || enCamino(m)) continue;
    mapa.set(clave(m), { ...mapa.get(clave(m)), ...m });
  }
  return [...mapa.values()].sort((x, y) => x.at.localeCompare(y.at));
};

/** Cuánto queda para poder escribirle (Meta: 24 h desde su último mensaje; hasta 7 días como respuesta del equipo). */
function ventana(ultLead: string | null) {
  if (!ultLead) return { puede: true, txt: "" };
  const h = (Date.now() - Date.parse(ultLead)) / 3600e3;
  if (h <= 24) return { puede: true, txt: `Puedes escribirle durante ${Math.max(1, Math.floor(24 - h))} h más` };
  if (h <= 24 * 7) return { puede: true, txt: `Han pasado más de 24 h: se enviará como respuesta del equipo (quedan ${Math.max(1, Math.floor(7 - h / 24))} días)` };
  return { puede: false, txt: "Han pasado más de 7 días desde su último mensaje: Instagram no deja escribirle hasta que vuelva a escribir" };
}

/** Enlaces clicables dentro del texto (http(s)://… o www.…), como en WhatsApp. */
const RE_URL = /((?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,;:!?)\]'»])/gi;
function conEnlaces(t: string) {
  const partes = t.split(RE_URL);
  return partes.length === 1 ? t : partes.map((x, i) => (i % 2
    ? <a key={i} href={/^www\./i.test(x) ? "https://" + x : x} target="_blank" rel="noreferrer noopener">{x}</a>
    : x));
}

/** Vídeo de YouTube o Loom enlazado en el mensaje: se reproduce dentro de la burbuja. */
function videoDe(t: string): { src: string; img: string | null; vertical: boolean; tipo: string } | null {
  for (const u of t.match(RE_URL) ?? []) {
    const yt = u.match(/(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/i);
    if (yt) return { src: `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0`, img: `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`, vertical: /shorts\//i.test(u), tipo: "YouTube" };
    const lo = u.match(/loom\.com\/(?:share|embed)\/([0-9a-f]{20,})/i);
    if (lo) return { src: `https://www.loom.com/embed/${lo[1]}?autoplay=1`, img: `https://cdn.loom.com/sessions/thumbnails/${lo[1]}-with-play.gif`, vertical: false, tipo: "Loom" };
  }
  return null;
}
function VideoEnlace({ v }: { v: NonNullable<ReturnType<typeof videoDe>> }) {
  const [ver, setVer] = useState(false);
  const [sinImg, setSinImg] = useState(false);
  return (
    <div className={"wa-video-enlace" + (v.vertical ? " vertical" : "")}>
      {ver
        ? <iframe src={v.src} title={"Vídeo de " + v.tipo} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        : <button type="button" onClick={() => setVer(true)} aria-label={"Ver el vídeo de " + v.tipo + " aquí"} title={"Ver aquí sin salir del chat"}>
            {v.img && !sinImg && <img src={v.img} alt="" loading="lazy" onError={() => setSinImg(true)} />}
            <span className="play" aria-hidden="true">▶</span>
            <small>{v.tipo}</small>
          </button>}
    </div>
  );
}

export function Conversacion({ personaId, titulo, foto, tieneIg, tieneWa, grupo, docs, alto, alNoLeido, uso, filtroNum, verSetter, textoInicial }: { textoInicial?: string; personaId: string; titulo?: string; foto?: string | null; tieneIg: boolean; tieneWa?: boolean; grupo?: { jid: string; nombre: string }; docs: { url: string; t: string }[]; alto?: boolean; alNoLeido?: () => void;
  /** Apartado desde el que se escribe (elige el número: el del closer, o los de setting). */ uso?: UsoEnvio; /** Qué números de WhatsApp se ven en este apartado. */ filtroNum?: FiltroNumeros;
  /** Closer: se ve también todo lo que habló antes el setter (Instagram y números de setting), con otro fondo; se sigue contestando por WhatsApp. */ verSetter?: boolean }) {
  const { sesion, editor, aviso } = useMarketing();
  const hayChat = tieneIg || !!tieneWa || !!grupo;
  const fuentes: Fuente[] = [
    ...(hayChat ? [{ k: "ig", t: grupo ? grupo.nombre : tieneIg && tieneWa ? "Instagram y WhatsApp" : tieneIg ? "Instagram" : "WhatsApp", tipo: "ig" as const }] : []),
    ...docs.map((d, i) => ({ k: "doc" + i, t: d.t, tipo: "doc" as const, url: d.url })),
  ];
  const [sel, setSel] = useState(fuentes[0]?.k ?? "");
  const [guardados, setMsgs] = useState<MensajeGuardado[] | null>(null);
  // Lo que se está enviando va al final, detrás de lo ya guardado, hasta que llega su copia guardada.
  const chat = grupo?.jid ?? personaId;
  const saliendo = useSyncExternalStore(useCallback((f: () => void) => alCambiarPendientes(chat, f), [chat]), () => pendientesDe(chat), () => SIN_ENVIOS);
  const msgs = useMemo(() => { const p = saliendo.filter((m) => !m.llego); return p.length ? [...(guardados ?? []), ...p] : guardados; }, [guardados, saliendo]);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState(textoInicial ?? "");
  const [via, setVia] = useState<"IG" | "WA" | null>(verSetter ? "WA" : null);
  const [nota, setNota] = useState(false);
  const [extras, setExtras] = useState(false); // barra estrecha (móvil): nota, adjuntar, 📅 y emojis tras el «+»
  const [resumir, setResumir] = useState(0);
  const [respondiendo, setRespondiendo] = useState<MensajeGuardado | null>(null);
  const claveFiltro = filtroNum ? JSON.stringify(filtroNum) : "";
  const [eligiendo, setEligiendo] = useState<string | null>(null); // mensaje con el selector de reacciones abierto
  const reaccionar = async (m: MensajeGuardado, e: string) => {
    setEligiendo(null);
    const ya = m.reacciones?.nos?.e === e;
    const emoji = ya ? "" : e; // pulsar la misma reacción la quita, como en WhatsApp
    const poner = (r: MensajeGuardado["reacciones"]) => setMsgs((x) => (x ?? []).map((y) => (y.mid === m.mid ? { ...y, reacciones: r } : y)));
    const antes = m.reacciones ?? null;
    const sin = { ...(antes ?? {}) }; delete sin.nos;
    poner(emoji ? { ...sin, nos: { e: emoji, n: null } } : Object.keys(sin).length ? sin : null);
    try { await reaccionarMensaje(sesion.empresaId, m.mid, emoji); }
    catch (err) { poner(antes); aviso(String((err as Error).message ?? err)); }
  };
  const archivoRef = useRef<HTMLInputElement>(null);
  const cajaTexto = useRef<HTMLTextAreaElement>(null);
  // Emoji en el punto donde está el cursor (o al final), y se sigue escribiendo detrás.
  const ponerEmoji = (e: string) => {
    const ta = cajaTexto.current;
    const ini = ta?.selectionStart ?? texto.length, fin = ta?.selectionEnd ?? texto.length;
    setTexto((t) => t.slice(0, ini) + e + t.slice(fin));
    requestAnimationFrame(() => { if (!ta) return; ta.focus(); ta.setSelectionRange(ini + e.length, ini + e.length); });
  };
  // Quién del equipo escribió cada mensaje nuestro.
  const [equipo, setEquipo] = useState<Map<string, string>>(new Map());
  useEffect(() => { let vivo = true; nombresEquipo(sesion.empresaId).then((m) => vivo && setEquipo(m)); return () => { vivo = false; }; }, [sesion.empresaId]);
  const autorNos = (m: MensajeGuardado) => {
    if (m.origen === "ia") return "IA";
    if (m.origen === "bot") return "Automático";
    if (m.enviado_por) return (equipo.get(m.enviado_por) ?? "").trim().split(/\s+/)[0] || "Equipo";
    return m.origen === "app" ? "Equipo" : "Fuera de la app";
  };
  const abajo = useRef<HTMLDivElement>(null);
  const f = fuentes.find((x) => x.k === sel) ?? fuentes[0];

  // 1) lo guardado (al instante), 2) lo de Instagram ahora mismo (por si falta algo), 3) lo que llegue mientras está abierto.
  useEffect(() => {
    if (!grupo) return;
    let vivo = true;
    leerMensajesGrupo(sesion.empresaId, grupo.jid).then((m) => vivo && setMsgs((x) => unir(x ?? [], m)), (e) => vivo && setError(e.message));
    grupoLeido(sesion.empresaId, grupo.jid).catch(() => {});
    const parar = escucharGrupos(sesion.empresaId, (m) => { if (m.contacto !== grupo.jid) return; yaLlego(grupo.jid, m); setMsgs((x) => unir(x ?? [], [m])); if (!m.nos) grupoLeido(sesion.empresaId, grupo.jid).catch(() => {}); });
    return () => { vivo = false; parar(); };
  }, [sesion.empresaId, grupo]);
  useEffect(() => {
    if (grupo || (!tieneIg && !tieneWa)) return;
    let vivo = true;
    const f: FiltroNumeros | undefined = claveFiltro ? JSON.parse(claveFiltro) : undefined;
    leerMensajes(personaId, verSetter ? undefined : f).then((m) => vivo && setMsgs((x) => unir(x ?? [], m)), () => {});
    if (!tieneIg) Promise.resolve().then(() => vivo && setMsgs((x) => x ?? []));
    else leerConversaciones(sesion.empresaId, personaId).then(
      (r) => vivo && setMsgs((x) => unir(x ?? [], r.conversaciones.flatMap((c) => c.mensajes as MensajeGuardado[]))),
      (e) => vivo && setError(e.message));
    marcarLeido(personaId).catch(() => {});
    const parar = escucharMensajes(sesion.empresaId, personaId, (m) => { if (!verSetter && !veMensaje(m, f)) return; yaLlego(personaId, m); setMsgs((x) => unir(x ?? [], [m])); if (!m.nos) marcarLeido(personaId).catch(() => {}); });
    return () => { vivo = false; parar(); };
  }, [sesion.empresaId, personaId, tieneIg, tieneWa, grupo, claveFiltro, verSetter]);
  // Al terminar cada envío: entra el mensaje guardado o, si falló, se vuelve a mirar por qué número se escribe (quizá ha cambiado o se cerraron las 24 h).
  const alTerminar = useRef<() => void>(() => {});
  useEffect(() => escucharEnvios(chat, (m) => { if (m) setMsgs((x) => unir(x ?? [], [m])); else alTerminar.current(); }), [chat]);
  // Con verSetter: mensajes que no son del número del closer (Instagram o WhatsApp de setting) = conversación del setter.
  const filtroSetter: FiltroNumeros | undefined = verSetter && claveFiltro ? JSON.parse(claveFiltro) : undefined;
  const esDeSetter = (m: MensajeGuardado) => !!verSetter && m.canal !== "NOTA" && ((m.canal ?? "IG") === "IG" || (!!filtroSetter && !veMensaje(m, filtroSetter)));
  const nMsgs = msgs?.length ?? 0;
  // Con verSetter, los mensajes seguidos del setter van juntos en un tramo con otro fondo detrás (las notas siguen al tramo en el que caen).
  const tramos: { setter: boolean; desde: number; idx: number[] }[] = [];
  (msgs ?? []).forEach((m, i) => {
    const ult = tramos[tramos.length - 1];
    const s = m.canal === "NOTA" ? (ult?.setter ?? false) : esDeSetter(m);
    if (ult && ult.setter === s) ult.idx.push(i); else tramos.push({ setter: s, desde: i, idx: [i] });
  });
  useEffect(() => { abajo.current?.scrollIntoView({ block: "end" }); }, [nMsgs, sel]);

  // Por dónde se contesta: lo elegido, si no el canal de su último mensaje, si no el que haya.
  const ultimoLead = [...(msgs ?? [])].reverse().find((m) => !m.nos);
  const canal: "IG" | "WA" = grupo ? "WA" : via ?? (ultimoLead?.canal === "WA" && tieneWa ? "WA" : tieneIg ? "IG" : "WA");
  const mezcla = !grupo && (msgs ?? []).some((m) => m.canal === "WA") && (msgs ?? []).some((m) => (m.canal ?? "IG") === "IG");
  const ultLead = [...(msgs ?? [])].reverse().find((m) => !m.nos && (m.canal ?? "IG") === "IG")?.at ?? null;
  // WhatsApp: se contesta desde el número al que escribió la persona; el servidor lo comprueba otra vez al enviar.
  const { salida, opciones, elegir, repetir } = useSalida(sesion.empresaId, canal === "WA" && !grupo ? personaId : null, uso, nMsgs);
  useEffect(() => { alTerminar.current = repetir; }, [repetir]);
  const oficiales = useOficiales(sesion.empresaId);
  const esOficial = (m: MensajeGuardado) => oficiales.some((o) => o.numero === m.numero);
  const sinIA = (m: MensajeGuardado) => oficiales.some((o) => o.numero === m.numero && o.prueba);
  const v = canal === "WA" ? ventanaWa(grupo ? null : salida) : { ...ventana(ultLead), plantilla: false };
  const destino = grupo ? { grupo: grupo.jid, uso } : { persona: personaId, uso };
  // Soporte: la clienta del grupo y su llamada de seguimiento (botón 📅 y aviso la semana antes; solo lo ve el equipo).
  const seg = useSeguimientoGrupo(sesion.empresaId, uso === "soporte" ? grupo : undefined);
  const ponerTexto = (x: string) => { setTexto((t) => (t.trim() ? t.replace(/\s*$/, "\n") : "") + x); cajaTexto.current?.focus(); };
  // Anclados: los ve todo el equipo arriba del chat (el más reciente primero).
  const anclados = (msgs ?? []).filter((m) => m.anclado_at).sort((a, b) => (b.anclado_at ?? "").localeCompare(a.anclado_at ?? ""));
  const [verAnclado, setVerAnclado] = useState(0);
  const anclar = async (m: MensajeGuardado, si: boolean) => {
    try {
      await anclarMensaje(sesion.empresaId, m.mid, si);
      setMsgs((x) => x?.map((y) => (y.mid === m.mid ? { ...y, anclado_at: si ? new Date().toISOString() : null } : y)) ?? x);
      setVerAnclado(0);
    } catch (e) { aviso((e as Error).message); }
  };
  const borrar = async (m: MensajeGuardado) => {
    const nota = m.canal === "NOTA";
    if (!window.confirm(nota ? "¿Borrar esta nota interna?" : "¿Eliminar este mensaje para todos en WhatsApp?")) return;
    try {
      const r = await borrarMensaje(sesion.empresaId, m.mid);
      setMsgs((x) => (nota ? x?.filter((y) => y.mid !== m.mid) : x?.map((y) => (y.mid === m.mid ? { ...y, borrado_at: r || new Date().toISOString(), anclado_at: null } : y))) ?? x);
    } catch (e) { aviso((e as Error).message); }
  };
  const irA = (mid: string) => document.getElementById("m-" + mid)?.scrollIntoView({ block: "center", behavior: "smooth" });
  // Todo sale en pantalla al momento y se envía por detrás (envios.ts): se puede seguir escribiendo o irse a otro chat.
  // El número es el que se ve al pulsar Enviar, y la clave hace que reintentar no lo mande dos veces.
  const mandar = (m: Partial<MensajeGuardado>, hacer: (clave: string) => Promise<MensajeGuardado>, archivo = false) => {
    const clave = `local:${crypto.randomUUID()}`, quien = grupo?.nombre ?? titulo ?? "esta persona";
    void encolar(chat, { mid: clave, at: new Date().toISOString(), nos: true, texto: "", canal, origen: "app", enviado_por: sesion.userId, ...m }, () => hacer(clave),
      { archivo, alFallar: (e) => aviso(`No se envió a ${quien}: ${e}. Abre su chat para reintentarlo`) });
  };
  const subir = (f: File | Blob, nombre: string, audio = false) => {
    const numero = grupo ? undefined : salida?.numero, pie = audio ? "" : texto.trim();
    const tipo = audio ? "🎤 Audio" : f.type.startsWith("image/") ? "📷 Foto" : f.type.startsWith("video/") ? "🎥 Vídeo" : `📄 ${nombre}`;
    if (!audio) setTexto("");
    mandar({ texto: pie || tipo, previa: f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined },
      (clave) => enviarArchivo(sesion.empresaId, destino, f, { nombre, texto: pie, audio, numero, clave }), true);
  };
  const mandarPlantilla = (plantilla: { nombre: string; idioma: string; valores: string[] }, vista: string) => {
    const numero = salida?.numero;
    mandar({ texto: vista }, (clave) => enviarMensaje(sesion.empresaId, personaId, "", "WA", undefined, undefined, uso, { numero, clave, plantilla }));
  };
  const enviar = () => {
    const t0 = texto.trim();
    if (!t0) return;
    const cita = !nota && canal === "WA" ? respondiendo : null, numero = canal === "WA" && !grupo ? salida?.numero : undefined;
    setTexto("");
    setRespondiendo(null);
    if (nota) { mandar({ texto: t0, canal: "NOTA" }, () => nuevaNota(sesion.empresaId, destino, t0)); return; }
    let listo: Promise<string> | null = null; // al reintentar no se crea otro enlace
    mandar({ texto: t0, cita: cita ? { mid: cita.mid, texto: cita.transcripcion || cita.texto || "Mensaje", autor: cita.autor_tel ?? null, n: cita.autor ?? null, nos: cita.nos } : null }, async (clave) => {
      // Un enlace de reserva pegado a mano se cambia solo por el enlace personal de este lead (para saber cuándo lo abre).
      const t = grupo ? t0 : await (listo ??= personalizarEnlaces(t0, { empresa: sesion.empresaId, personaId, canal }).catch(() => t0));
      return enviarMensaje(sesion.empresaId, personaId, t, canal, grupo?.jid, cita?.mid, uso, canal === "WA" && !grupo ? { numero, clave } : {});
    });
  };

  if (!fuentes.length) return <aside className={"crm-chat" + (alto ? " alto" : "")}><div className="crm-chat-cab"><b>Conversación</b></div><p className="crm-vacio">No hay conversación de esta persona.</p></aside>;

  let ultDia = "";
  // Colores de este chat: cada participante nuevo coge el siguiente de la lista (en chats de una persona, siempre el mismo).
  const colores = new Map<string, string>();
  for (const m of msgs ?? []) if (!m.nos && m.canal !== "NOTA") { const k = quienDe(m); if (!colores.has(k)) colores.set(k, grupo ? colorN(colores.size) : hashColor(k)); }
  const colorDe = (k: string) => colores.get(k) ?? hashColor(k);
  // Nombre de cada participante por su teléfono (para las citas a mensajes antiguos que no están cargados).
  const nombres = new Map<string, string>();
  for (const m of msgs ?? []) if (!m.nos && m.autor_tel && m.autor) nombres.set(m.autor_tel, m.autor);
  return (
    <aside className={"crm-chat" + (alto ? " alto" : "")} aria-label="Conversación">
      <div className="crm-chat-cab">
        {(grupo || titulo) && <Avatar mini nombre={grupo?.nombre ?? titulo ?? ""} foto={foto} grupo={!!grupo} />}
        <b>{grupo?.nombre ?? titulo ?? "Conversación"}</b>
        {fuentes.length > 1 && <select value={f.k} onChange={(e) => setSel(e.target.value)} aria-label="Qué conversación">{fuentes.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select>}
        {f.tipo === "doc" && <a className="btn ghost" href={f.url} target="_blank" rel="noreferrer">Abrir aparte ↗</a>}
        {alNoLeido && <button type="button" className="btn ghost" onClick={alNoLeido} title="Marcar como no leído y volver a la lista">Marcar no leído</button>}
        {f.tipo !== "doc" && (msgs?.length ?? 0) >= 1 && <button type="button" className="btn ghost" onClick={() => setResumir((n) => n + 1)} title="Resumen de la conversación con IA"><IcoChispa t={16} /> Resumir conversación</button>}
      </div>
      {f.tipo === "doc" ? <iframe className="crm-doc" src={vistaDoc(f.url)} title={f.t} /> : (
        <>
          <ResumenChat key={grupo?.jid ?? personaId} empresa={sesion.empresaId} persona={grupo ? undefined : personaId} grupo={grupo?.jid}
            mensajes={msgs ? msgs.filter((m) => m.canal !== "NOTA" && !sinIA(m)).length : null} orden={resumir}
            alNota={(n) => setMsgs((x) => unir((x ?? []).map((y) => (y.origen === "ia" && y.anclado_at ? { ...y, anclado_at: null } : y)), [n]))} />
          {!!anclados.length && (() => {
            const a = anclados[verAnclado % anclados.length];
            return (
              <div className="wa-anclados">
                <button type="button" className="wa-anclado" onClick={() => { irA(a.mid); setVerAnclado((n) => n + 1); }} title={anclados.length > 1 ? "Ver el siguiente anclado" : "Ir al mensaje"}>
                  <IcoChincheta t={16} />
                  <span>{anclados.length > 1 && <small>{(verAnclado % anclados.length) + 1}/{anclados.length} · </small>}{a.origen === "ia" ? "Resumen IA · " : ""}{(a.transcripcion || a.texto || "Mensaje").replace(/\*\*/g, "").replace(/\s*\n+\s*[-*•]?\s*/g, " · ")}</span>
                </button>
                {editor && <button type="button" className="wa-anclado-x" onClick={() => anclar(a, false)} title="Desanclar" aria-label="Desanclar">×</button>}
              </div>
            );
          })()}
          <div className="crm-chat-cuerpo wa-fondo">
            {!msgs?.length && (error ? <p className="crm-vacio">No se pudo leer la conversación: {error}</p> : !msgs ? <p className="crm-vacio">Cargando la conversación…</p> : <p className="crm-vacio">{tieneIg ? "Instagram no devuelve mensajes de esta conversación." : "Aún no hay mensajes. Puedes escribirle por WhatsApp."}</p>)}
            {msgs && tramos.map((t) => <div key={t.desde} className={t.setter ? "wa-tramo-setter" : "wa-tramo"}>{t.idx.map((i) => { const m = msgs[i];
              const d = diaTxt(m.at), nuevoDia = d !== ultDia;
              ultDia = d;
              const prev = i > 0 ? msgs[i - 1] : null;
              const quien = m.canal === "NOTA" ? "nota" : m.nos ? "nos" : quienDe(m);
              const quienPrev = !prev || nuevoDia ? "" : prev.canal === "NOTA" ? "nota" : prev.nos ? "nos" : (prev.autor_tel || prev.autor || prev.contacto || "lead");
              const seguido = quien === quienPrev; // mismo autor que el anterior: sin nombre ni pico, como en WhatsApp
              const color = !m.nos && m.canal !== "NOTA" ? colorDe(quien) : undefined;
              const media = !!m.adjunto && esAdjuntoWa(m.adjunto);
              const texto = media && esEtiquetaArchivo(m.texto) ? "" : m.texto;
              // Cambio entre lo del setter y lo del closer: una etiqueta como la del día (solo con verSetter).
              let prevSetter = false;
              if (verSetter) for (let j = i - 1; j >= 0; j--) if (msgs[j].canal !== "NOTA") { prevSetter = esDeSetter(msgs[j]); break; }
              const nombre = grupo && !m.nos && m.canal !== "NOTA" ? (m.autor || (m.autor_tel ? "+" + m.autor_tel : "")) : "";
              return (
                <div key={clave(m)} style={{ display: "contents" }}>
                  {nuevoDia && <div className="crm-dia">{d}</div>}
                  {verSetter && m.canal !== "NOTA" && esDeSetter(m) !== prevSetter && <div className="crm-dia de-setter">{esDeSetter(m) ? "Conversación del setter" : "Desde tu WhatsApp"}</div>}
                  <div id={"m-" + m.mid} className={"crm-msg" + (m.canal === "NOTA" ? " nota" : m.nos ? " nos" : "") + (seguido ? " seguido" : "") + (media ? " con-media" : "") + (m.anclado_at ? " anclado" : "")}
                    title={esDeSetter(m) ? "Conversación del setter (" + ((m.canal ?? "IG") === "IG" ? "Instagram" : "WhatsApp de setting") + ")" : undefined}
                    style={color ? ({ "--c": color } as CSSProperties) : undefined}>
                    {editor && canal === "WA" && m.mid?.startsWith("wa:") && !m.mid.startsWith("wa:envio:") && <button type="button" className="wa-pin wa-resp" onClick={() => setRespondiendo(m)} title="Responder a este mensaje" aria-label="Responder"><IcoResponder t={14} /></button>}
                    {editor && m.canal === "WA" && m.mid?.startsWith("wa:") && !esOficial(m) && <button type="button" className="wa-pin wa-reac-btn" onClick={() => setEligiendo(eligiendo === m.mid ? null : m.mid)} title="Reaccionar" aria-label="Reaccionar" aria-expanded={eligiendo === m.mid}><IcoCarita t={14} /></button>}
                    {eligiendo === m.mid && (
                      <div className="wa-elegir" role="menu" aria-label="Elegir reacción">
                        {REACCIONES.map((e) => <button key={e} type="button" role="menuitem" className={m.reacciones?.nos?.e === e ? "on" : ""} onClick={() => void reaccionar(m, e)} title={m.reacciones?.nos?.e === e ? "Quitar reacción" : "Reaccionar " + e}>{e}</button>)}
                        <button type="button" className="x" onClick={() => setEligiendo(null)} aria-label="Cerrar">×</button>
                      </div>
                    )}
                    {editor && !m.borrado_at && (m.canal === "NOTA" ? !m.mid.startsWith("local") : m.canal === "WA" && m.mid?.startsWith("wa:") && !esOficial(m) && (m.nos || grupo)) && <button type="button" className="wa-pin wa-borrar" onClick={() => void borrar(m)} title={m.canal === "NOTA" ? "Borrar nota" : "Eliminar para todos"} aria-label="Borrar mensaje"><IcoPapelera t={14} /></button>}
                    {editor && m.mid && !m.mid.startsWith("local") && <button type="button" className="wa-pin" onClick={() => anclar(m, !m.anclado_at)} title={m.anclado_at ? "Desanclar" : "Anclar para todo el equipo"} aria-label={m.anclado_at ? "Desanclar" : "Anclar"}><IcoChincheta t={14} /></button>}
                    {m.canal === "NOTA" && <span className="x">{m.origen === "ia" ? <><IcoChispa t={12} /> Resumen IA · nota interna</> : m.origen === "lead" ? <><IcoNota t={12} /> Lo que ha hecho el lead · nota interna</> : <><IcoNota t={12} /> Nota interna · {autorNos(m)}</>}</span>}
                    {nombre && !seguido && <span className="autor">{nombre}{m.autor && m.autor_tel ? <small> +{m.autor_tel}</small> : null}</span>}
                    {m.story && <span className="x">↩︎ Responde a una story</span>}
                    {m.cita && (() => {
                      const c = m.cita, orig = msgs.find((y) => y.mid === c.mid);
                      const quienC = c.nos || orig?.nos ? "Tú" : !grupo ? titulo || orig?.autor || "Contacto"
                        : orig?.autor || c.n || (c.autor && nombres.get(c.autor)) || (orig?.autor_tel && nombres.get(orig.autor_tel)) || (c.autor ? "+" + c.autor : "Participante");
                      const colC = c.nos || orig?.nos ? undefined : colorDe(orig?.autor_tel || orig?.autor || c.autor || orig?.contacto || "lead");
                      return (
                        <button type="button" className="wa-cita" style={colC ? ({ "--q": colC } as CSSProperties) : undefined} onClick={() => irA(c.mid)} title="Ir al mensaje">
                          <b>{quienC}</b><span>{(orig?.transcripcion || orig?.texto || c.texto || "Mensaje").slice(0, 200)}</span>
                        </button>
                      );
                    })()}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {m.previa && <img src={m.previa} alt="Foto que se está enviando" />}
                    {m.borrado_at ? <i className="wa-borrado"><IcoPapelera t={14} /> Se eliminó este mensaje</i> : <>
                    {media && m.adjunto ? <AdjuntoWa empresa={sesion.empresaId} mid={m.mid} adjunto={m.adjunto} nos={m.nos} transcripcion={m.transcripcion} sinIA={sinIA(m)} /> : m.adjunto && (/\.(jpe?g|png|webp|gif)|fbcdn|cdninstagram|lookaside/.test(m.adjunto) ? <img src={m.adjunto} alt="Adjunto" loading="lazy" /> : <a href={m.adjunto} target="_blank" rel="noreferrer">Adjunto ↗</a>)}
                    {texto ? (m.canal === "NOTA" ? <span className="t"><TextoNota t={texto} /></span> : <>{(() => { const v = videoDe(texto); return v ? <VideoEnlace v={v} /> : null; })()}<span className="t">{conEnlaces(texto)}</span>{videoDe(texto) && !m.mid.startsWith("local:") && !sinIA(m) && <Transcripcion empresa={sesion.empresaId} mid={m.mid} inicial={m.transcripcion} video />}</>) : !m.adjunto && <i>(sin texto)</i>}
                    </>}
                    {m.fallo && <span className="wa-mal">No se envió. {m.fallo} <button type="button" className="wa-fallo" onClick={() => reintentar(chat, m.mid)}>Reintentar</button><button type="button" className="wa-fallo" onClick={() => descartar(chat, m.mid)}>Descartar</button></span>}
                    {m.estado === "fallido" && <span className="wa-mal">No se ha entregado. {m.error}</span>}
                    {(m.estado === "revisar" || m.estado === "enviando") && <span className="wa-mal revisar">Para revisar. {m.error || "No se sabe si salió: compruébalo antes de volver a escribirle"}</span>}
                    <span className="h">{mezcla && m.canal !== "NOTA" ? ((m.canal ?? "IG") === "WA" ? "WhatsApp · " : "Instagram · ") : ""}{m.nos && m.canal !== "NOTA" ? <span className="quien">{autorNos(m)} · </span> : null}{hora(m.at)}{m.mid?.startsWith("local:") && !m.fallo && <span className="wa-check" role="img" title="Enviando" aria-label="Enviando"><IcoReloj t={12} /></span>}
                      {m.nos && m.canal !== "NOTA" && m.estado && !["fallido", "revisar", "enviando"].includes(m.estado) && !m.mid.startsWith("local:") && !m.borrado_at && (
                        <span className={"wa-check" + (m.estado === "leido" ? " leido" : "")} title={m.estado === "leido" ? "Leído" : m.estado === "entregado" ? "Entregado" : "Enviado"} aria-label={m.estado === "leido" ? "Leído" : m.estado === "entregado" ? "Entregado" : "Enviado"}>
                          <IcoCheck doble={m.estado !== "enviado"} />
                        </span>
                      )}</span>
                    {!!m.reacciones && Object.keys(m.reacciones).length > 0 && (() => {
                      const rs = Object.entries(m.reacciones);
                      const emojis = [...new Set(rs.map(([, r]) => r.e))];
                      const quienes = rs.map(([k, r]) => `${r.e} ${k === "nos" ? "Tú" : r.n || "+" + k}`).join("\n");
                      return <span className="wa-reacc" title={quienes}>{emojis.slice(0, 3).join("")}{rs.length > 1 && <small>{rs.length}</small>}</span>;
                    })()}
                  </div>
                </div>
              );
            })}</div>)}
            <div ref={abajo} />
          </div>
          {editor && (
            <div className="crm-escribir">
              {!grupo && tieneIg && tieneWa && (
                <div className="crm-via" role="radiogroup" aria-label="Responder por">
                  {(["IG", "WA"] as const).map((k) => <button key={k} type="button" className={"crm-bd-chip" + (canal === k ? " on" : "")} onClick={() => setVia(k)}>{k === "IG" ? "Instagram" : "WhatsApp"}</button>)}
                </div>
              )}
              {!nota && canal === "WA" && !grupo && <EnviaDesde s={salida} opciones={opciones} elegir={elegir} />}
              {!nota && v.txt && <div className={"crm-ventana" + (v.puede ? "" : " no")}>{v.txt}</div>}
              {!nota && v.plantilla && salida?.numero && <EnviarPlantilla key={salida.numero} empresa={sesion.empresaId} numero={salida.numero} alEnviar={mandarPlantilla} />}
              {respondiendo && !nota && canal === "WA" && (
                <div className="wa-respondiendo" style={!respondiendo.nos ? ({ "--q": colorDe(respondiendo.autor_tel || respondiendo.autor || respondiendo.contacto || "lead") } as CSSProperties) : undefined}>
                  <div><b>{respondiendo.nos ? "Tú" : respondiendo.autor || titulo || "Contacto"}</b><span>{(respondiendo.transcripcion || respondiendo.texto || "Mensaje").slice(0, 160)}</span></div>
                  <button type="button" className="wa-icono" onClick={() => setRespondiendo(null)} aria-label="Cancelar respuesta" title="Cancelar">×</button>
                </div>
              )}
              {grupo && uso === "soporte" && !nota && <AvisoSeguimiento empresa={sesion.empresaId} grupo={grupo} d={seg} alCrear={ponerTexto} />}
              {nota && <div className="wa-nota-aviso"><IcoNota t={14} /> Nota interna: solo la ve el equipo, no se envía.</div>}
              <div className={"wa-barra" + (nota ? " nota" : "")}>
                <button type="button" className={"wa-icono wa-mas" + (extras ? " on" : "")} onClick={() => setExtras(!extras)} title={extras ? "Cerrar" : "Nota, adjuntar, enlace de reserva, emojis"} aria-label="Más opciones" aria-expanded={extras}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ transform: extras ? "rotate(45deg)" : undefined, transition: "transform .15s" }}><path d="M12 5v14M5 12h14" /></svg></button>
                <div className={"wa-extras" + (extras ? " abierto" : "")}>
                <button type="button" className={"wa-icono" + (nota ? " on" : "")} onClick={() => setNota(!nota)} title={nota ? "Volver a escribir un mensaje" : "Escribir una nota interna (no se envía)"} aria-label="Nota interna"><IcoNota /></button>
                {canal === "WA" && !nota && <>
                  <button type="button" className="wa-icono" disabled={!v.puede} onClick={() => archivoRef.current?.click()} title="Enviar foto, vídeo o documento" aria-label="Adjuntar"><IcoClip /></button>
                  <input ref={archivoRef} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) subir(f, f.name); }} />
                </>}
                {!nota && !grupo && <BotonEnlaceReserva empresa={sesion.empresaId} personaId={personaId} canal={canal} disabled={!v.puede}
                  alCrear={ponerTexto} />}
                {!nota && grupo && uso === "soporte" && <BotonSeguimiento empresa={sesion.empresaId} d={seg} disabled={!v.puede} alCrear={ponerTexto} />}
                <BotonEmojis disabled={!v.puede && !nota} alElegir={ponerEmoji} />
                </div>
                <textarea ref={cajaTexto} onFocus={() => setExtras(false)} value={texto} onChange={(e) => setTexto(e.target.value)}
                  placeholder={nota ? "Escribe la nota" : v.puede ? "Escribe un mensaje" : v.plantilla ? "Solo plantillas" : "No se puede escribir ahora"}
                  disabled={!v.puede && !nota} rows={Math.min(6, Math.max(1, texto.split("\n").length))} maxLength={nota || canal === "WA" ? 4000 : 1000}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
                {texto.trim() || nota || canal !== "WA"
                  ? <button type="button" className="wa-redondo" onClick={enviar} disabled={(!v.puede && !nota) || !texto.trim()} title={nota ? "Guardar nota" : "Enviar"} aria-label={nota ? "Guardar nota" : "Enviar"}>{nota ? <IcoNota /> : <IcoEnviar />}</button>
                  : <Grabadora disabled={!v.puede} oficial={salida?.modo === "api"} alTerminar={(b) => subir(b, `audio.${b.type.includes("ogg") ? "ogg" : b.type.includes("mp4") ? "m4a" : "webm"}`, true)} />}
              </div>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
