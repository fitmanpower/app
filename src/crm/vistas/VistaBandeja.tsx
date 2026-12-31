"use client";
// Conversaciones (apartado propio del menú): como FunnelChat. A la izquierda las conversaciones ordenadas por el último mensaje (se mueven solas cuando
// alguien escribe), en el centro el chat para leer y escribir, y a la derecha lo esencial de la persona con enlace a su ficha.
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useMarketing } from "@/marketing/Contexto";
import { filtroCloser, filtroSetting } from "@/configuracion/numeros-wa";
import { MiWhatsapp } from "./MiWhatsapp";
import { EnviarPlantilla, useOficiales } from "./WaOficial";
import { crearGrupo, leerCloser, leerNumerosUso, nuevaConversacion, type FiltroNumeros, type NumeroUso, type Uso, escucharGrupos, escucharMensajes, grupoNoLeido, leerBandeja, leerBandejaMia, marcarNoLeido, leerEtiquetas, leerGrupos, pedirFotos, type FiltroBandeja, type GrupoWa, type MensajeGuardado } from "../datos";
import { alCambiarPendientes, descartar, encolar, escucharEnvios, pendientesDe, reintentar } from "../envios";
import { nombreDe, type PersonaCrm } from "../tipos";
import { useRetraso } from "./Cabecera";
import { Conversacion } from "./Conversacion";
import { IcoMicro, IcoReloj } from "./Iconos";
import { Avatar, Etiqueta, PanelChat, colorEtiqueta } from "./PanelChat";

const SIN_ENVIOS: MensajeGuardado[] = [];
type Filtro = NonNullable<FiltroBandeja["filtro"]> | "grupos";
// Cada apartado tiene sus filtros: Setting (chats individuales de Instagram y WhatsApp), Closer (personas que han agendado) y Soporte (grupos).
const FILTROS: Record<Uso, { k: Filtro; t: string }[]> = {
  setting: [
    { k: "todas", t: "Todas" }, { k: "sin_leer", t: "Sin leer" }, { k: "sin_responder", t: "Sin responder" },
    { k: "instagram", t: "Instagram" }, { k: "whatsapp", t: "WhatsApp" }, { k: "seguimiento", t: "Seguimientos" },
  ],
  closer: [{ k: "todas", t: "Todas" }, { k: "sin_leer", t: "Sin leer" }],
  soporte: [],
};
const BASE: Record<Uso, string> = { setting: "/conversaciones", closer: "/closer/chats", soporte: "/servicio/soporte" };
const TITULO: Record<Uso, string> = { setting: "Conversaciones", closer: "Bandeja de prellamadas", soporte: "Soporte" };
/** Último mensaje en la lista: las notas de voz con el micro de WhatsApp, no con emoji. */
const previa = (t: string | null | undefined) => {
  const x = t || "";
  return /^🎤 /.test(x) ? <><IcoMicro t={15} /> Nota de voz</> : x;
};
/** Aviso de seguimiento en la lista: vencido (rojo), hoy (amarillo) o el día. */
const chipSeguimiento = (at?: string | null) => {
  if (!at) return null;
  const f = new Date(at), hoy = new Date(), fin = new Date(hoy); fin.setHours(23, 59, 59, 999);
  const cls = f < hoy ? " vencido" : f <= fin ? " hoy" : "";
  const txt = f < hoy && f.toDateString() !== hoy.toDateString() ? "Seguimiento vencido" : f <= fin ? "Seguimiento hoy " + f.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "Seguimiento " + f.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
  return <span className={"cv-seg" + cls}><IcoReloj t={12} /> {txt}</span>;
};
/** Hora si es de hoy, si no el día. */
const cuando = (d: string | null | undefined) => {
  if (!d) return "";
  const f = new Date(d);
  return f.toDateString() === new Date().toDateString() ? f.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : f.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
};

export function VistaBandeja({ modo = "setting" }: { modo?: Uso }) {
  const { sesion, aviso, editor, admin } = useMarketing();
  // Quien no es administrador ve Instagram y los chats de los números a los que tiene acceso.
  const mia = !admin && modo === "setting";
  const [novedad, setNovedad] = useState(0);
  const base = BASE[modo];
  const router = useRouter();
  const params = useSearchParams();
  const sel = params.get("p");
  const selG = params.get("g");
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>(modo === "soporte" ? "grupos" : "todas");
  const [sinLeerG, setSinLeerG] = useState(false);
  const [nueva, setNueva] = useState(false);
  // Números de WhatsApp de cada apartado, según sus funciones.
  const [numeros, setNumeros] = useState<NumeroUso[] | null>(null);
  useEffect(() => { leerNumerosUso(sesion.empresaId).then(setNumeros, () => setNumeros([])); }, [sesion.empresaId]);
  const filtroNum = useMemo<FiltroNumeros | undefined>(() => {
    if (!numeros) return undefined;
    if (modo === "closer") return filtroCloser(numeros);
    if (modo === "setting") return filtroSetting(numeros);
    return undefined;
  }, [numeros, modo]);
  const [grupos, setGrupos] = useState<GrupoWa[] | null>(null);
  const [pagina, setPagina] = useState(0);
  const [lista, setLista] = useState<PersonaCrm[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [etq, setEtq] = useState("");
  const [todas, setTodas] = useState<string[]>([]);
  const qd = useRetraso(q);

  useEffect(() => {
    let vivo = true;
    leerEtiquetas(sesion.empresaId).then((r) => vivo && setTodas(r.map((x) => x.etiqueta)), () => {});
    return () => { vivo = false; };
  }, [sesion.empresaId]);

  // Grupos de WhatsApp: su propia lista, también en directo.
  useEffect(() => {
    if (filtro !== "grupos") return;
    let vivo = true, enLista = new Set<string>(), otra: ReturnType<typeof setTimeout> | undefined;
    const leer = () => leerGrupos(sesion.empresaId, qd, etq, modo === "soporte" ? "soporte" : undefined).then((g) => { if (vivo) { enLista = new Set(g.map((y) => y.jid)); setGrupos(g); } }, (e) => aviso("No se pudieron leer los grupos: " + e.message));
    void leer();
    const parar = escucharGrupos(sesion.empresaId, () => {}, (g) => {
      if (!g?.jid) return;
      // En Soporte, un grupo que no estaba en la lista puede no ser de aquí: se vuelve a leer.
      if (modo === "soporte" && !enLista.has(g.jid)) { clearTimeout(otra); otra = setTimeout(leer, 1500); return; }
      setGrupos((x) => x && [{ ...x.find((y) => y.jid === g.jid), ...g }, ...x.filter((y) => y.jid !== g.jid)].sort((a, b) => (b.msg_at ?? "").localeCompare(a.msg_at ?? "")));
    });
    return () => { vivo = false; clearTimeout(otra); parar(); };
  }, [sesion.empresaId, filtro, qd, etq, aviso, modo]);

  useEffect(() => {
    if (filtro === "grupos") return;
    let vivo = true;
    const leer = modo === "closer" ? leerCloser(sesion.empresaId, { q: qd, sinLeer: filtro === "sin_leer", pagina }) : (mia ? leerBandejaMia : leerBandeja)(sesion.empresaId, { q: qd, filtro, pagina, etiqueta: etq });
    leer.then((r) => {
      if (!vivo) return;
      setHayMas(r.length >= 50);
      setLista((x) => (pagina ? [...(x ?? []), ...r.filter((p) => !x?.some((y) => y.id === p.id))] : r));
    }, (e) => aviso("No se pudo leer la bandeja: " + e.message));
    return () => { vivo = false; };
  }, [sesion.empresaId, qd, filtro, pagina, etq, aviso, modo, mia, novedad]);

  // En directo: cuando cambia el último mensaje de alguien, sube arriba (o entra en la lista).
  // En la bandeja propia no vale el aviso de la persona (su último mensaje puede ser de un número de empresa): con cada mensaje suyo se vuelve a leer.
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (espera.current) clearTimeout(espera.current); }, []);
  useEffect(() => escucharMensajes(sesion.empresaId, null, () => {
    if (!mia) return;
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => { setPagina(0); setNovedad((n) => n + 1); }, 800);
  }, (p) => {
    if (!p.msg_at || mia) return;
    setLista((x) => {
      if (!x) return x;
      const resto = x.filter((y) => y.id !== p.id);
      const ok = (filtro !== "sin_leer" || (p.sin_leer ?? 0) > 0) && (filtro !== "sin_responder" || p.msg_nos === false)
        && filtro !== "seguimiento" && (filtro !== "instagram" || !!p.ig_id) && (filtro !== "whatsapp" || !!p.telefono) && filtro !== "grupos" && !qd && (!etq || (p.etiquetas ?? []).includes(etq));
      // En Closer solo están las personas con llamada agendada: no entra nadie nuevo por un mensaje.
      return (ok && modo !== "closer") || x.some((y) => y.id === p.id) ? [p, ...resto].sort((a, b) => (b.msg_at ?? "").localeCompare(a.msg_at ?? "")) : x;
    });
  }), [sesion.empresaId, filtro, qd, etq, modo, mia]);

  const persona = lista?.find((p) => p.id === sel) ?? null;
  const abrir = (id: string) => router.replace(`${base}?p=${id}`, { scroll: false });
  const abrirG = (jid: string) => router.replace(`${base}?g=${encodeURIComponent(jid)}`, { scroll: false });
  const grupoSel = grupos?.find((g) => g.jid === selG) ?? null;
  const gNombre = grupoSel?.nombre ?? "Grupo";
  const grupo = useMemo(() => (selG ? { jid: selG, nombre: gNombre } : undefined), [selG, gNombre]);
  const abierto = sel || selG;

  // Al acabar de salir una conversación nueva se abre su chat, salvo que ya se esté en otro: entonces solo se avisa.
  const alSalir = useRef<(p: string | null | undefined, tel: string, mal: string) => void>(() => {});
  useEffect(() => { alSalir.current = (p, tel, mal) => { if (p && !abierto) abrir(p); else aviso(mal ? `El mensaje a ${tel} no ha salido bien: ${mal}` : `Enviado a ${tel}. Lo tienes arriba en la lista`); }; });
  useEffect(() => escucharEnvios(claveNueva(modo), (m) => { if (m) alSalir.current(m.persona_id, "+" + (m.contacto ?? ""), ["fallido", "revisar"].includes(m.estado ?? "") ? m.error || "revísalo en su chat" : ""); }), [modo]);

  // Fotos de perfil: se piden una vez por persona o grupo si no hay o tienen más de 3 días (los enlaces de WhatsApp e Instagram caducan).
  const pedidas = useRef(new Set<string>());
  useEffect(() => {
    const viejo = (at?: string | null) => !at || Date.now() - Date.parse(at) > 3 * 864e5;
    const ps = (filtro === "grupos" ? [] : lista ?? []).filter((p) => viejo(p.foto_at) && !pedidas.current.has(p.id)).map((p) => p.id).slice(0, 40);
    const gs = (filtro === "grupos" ? grupos ?? [] : []).filter((g) => viejo(g.foto_at) && !pedidas.current.has(g.jid)).map((g) => g.jid).slice(0, 40);
    if (!ps.length && !gs.length) return;
    [...ps, ...gs].forEach((k) => pedidas.current.add(k));
    const ahora = new Date().toISOString();
    pedirFotos(sesion.empresaId, ps, gs).then((r) => {
      if (ps.length) setLista((x) => x?.map((p) => (p.id in (r.personas ?? {}) ? { ...p, foto: r.personas[p.id], foto_at: ahora } : p)) ?? x);
      if (gs.length) setGrupos((x) => x?.map((g) => (g.jid in (r.grupos ?? {}) ? { ...g, foto: r.grupos[g.jid], foto_at: ahora } : g)) ?? x);
    }, () => {});
  }, [sesion.empresaId, filtro, lista, grupos]);

  // Al cambiar notas o etiquetas en el panel, la lista se actualiza sin recargar.
  // «Marcar como no leído»: se cierra el chat (si no, al seguir abierto se volvería a marcar leído) y queda con el contador.
  const noLeido = async () => {
    try {
      if (selG) { await grupoNoLeido(sesion.empresaId, selG); setGrupos((x) => x?.map((g) => (g.jid === selG ? { ...g, sin_leer: Math.max(g.sin_leer ?? 0, 1) } : g)) ?? x); }
      else if (sel) { await marcarNoLeido(sel); setLista((x) => x?.map((p) => (p.id === sel ? { ...p, sin_leer: Math.max(p.sin_leer ?? 0, 1) } : p)) ?? x); }
      router.replace(base, { scroll: false });
    } catch (e) { aviso("No se pudo marcar como no leído: " + (e as Error).message); }
  };
  const cambiado = (c: { etiquetas?: string[]; notas?: string | null; fuente?: string | null; fuente_manual?: string | null; seguimiento_at?: string | null; seguimiento_nota?: string | null }) => {
    if (selG) setGrupos((x) => x?.map((g) => (g.jid === selG ? { ...g, ...c } : g)) ?? x);
    else if (sel) setLista((x) => x?.map((p) => (p.id === sel ? { ...p, ...c } : p)) ?? x);
    setTodas((t) => [...t, ...(c.etiquetas ?? []).filter((e) => !t.includes(e))]);
  };
  const chipsEtq = (l?: string[]) => (l?.length ? <span className="e">{l.slice(0, 3).map((t) => <i key={t} style={{ ["--c" as string]: colorEtiqueta(t) }}>{t}</i>)}{l.length > 3 ? <i>+{l.length - 3}</i> : null}</span> : null);

  return (
    <div className={"cv" + (abierto ? " con" : "")}>
      <section className="cv-lista" aria-label="Conversaciones">
        <div className="cv-lista-cab">
          <div className="cv-titulo">{modo === "closer" && <a href="/closer" className="btn ghost mini" title="Volver al panel de llamadas">←</a>}<h1>{TITULO[modo]}</h1>{editor && <button type="button" className="btn primary" onClick={() => setNueva(true)}>{modo === "soporte" ? "+ Nuevo grupo" : "+ Nueva"}</button>}</div>
          {(modo !== "setting" || !admin) && <MiWhatsapp empresa={sesion.empresaId} compacto />}
          <input type="search" placeholder={filtro === "grupos" ? "Buscar grupo" : "Buscar nombre, @usuario o teléfono"} value={q} onChange={(e) => { setPagina(0); setQ(e.target.value); }} />
          <div className="crm-bd-chips">
            {modo === "soporte" && <>
              <button className={"crm-bd-chip" + (!sinLeerG ? " on" : "")} onClick={() => setSinLeerG(false)}>Todos</button>
              <button className={"crm-bd-chip" + (sinLeerG ? " on" : "")} onClick={() => setSinLeerG(true)}>Sin leer</button>
            </>}
            {FILTROS[modo].map((f) => <button key={f.k} className={"crm-bd-chip" + (filtro === f.k ? " on" : "")} onClick={() => { setPagina(0); setFiltro(f.k); }}>{f.t}</button>)}
          </div>
          {!!todas.length && modo !== "closer" && (
            <select className="cv-filtro-etq" value={etq} onChange={(e) => { setPagina(0); setEtq(e.target.value); }} aria-label="Filtrar por etiqueta">
              <option value="">Todas las etiquetas</option>
              {todas.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
          {etq && <div className="cv-etqs"><Etiqueta t={etq} quitar={() => { setPagina(0); setEtq(""); }} /></div>}
        </div>
        <NuevasSaliendo modo={modo} />
        {filtro === "grupos" ? <ul>
          {grupos?.filter((g) => !sinLeerG || g.sin_leer > 0).map((g) => (
            <li key={g.jid}>
              <button className={"crm-bd-item" + (g.jid === selG ? " on" : "") + (g.sin_leer > 0 ? " nuevo" : "")} onClick={() => abrirG(g.jid)}>
                <Avatar mini grupo nombre={g.nombre || g.jid} foto={g.foto} />
                <span className="n">{g.nombre || "Grupo"}</span>
                <span className="c">{cuando(g.msg_at)}</span>
                <span className="t">{g.msg_nos ? "Tú: " : ""}{previa(g.msg_texto)}</span>
                {g.sin_leer > 0 ? <span className="b">{g.sin_leer}</span> : <span />}
                {chipsEtq(g.etiquetas)}
                {chipSeguimiento(g.seguimiento_at)}
              </button>
            </li>
          ))}
          {grupos && !grupos.length && <li><p className="crm-vacio">{qd || etq ? "Nada con este filtro." : admin ? "Aún no hay mensajes de grupos. Llegan en cuanto un número del servidor propio está conectado." : "Aquí salen los grupos en los que está tu número de WhatsApp, en cuanto alguien escribe en ellos."}</p></li>}
        </ul> : <ul>
          {lista?.map((p) => (
            <li key={p.id}>
              <button className={"crm-bd-item" + (p.id === sel ? " on" : "") + ((p.sin_leer ?? 0) > 0 ? " nuevo" : "")} onClick={() => abrir(p.id)}>
                <Avatar mini nombre={nombreDe(p)} foto={p.foto} />
                <span className="n">{nombreDe(p)}{p.telefono && !p.ig_id && modo === "setting" ? " · WhatsApp" : ""}</span>
                <span className="c">{cuando(p.msg_at)}</span>
                <span className="t">{modo === "closer" ? (p.telefono ?? "Sin teléfono") : <>{p.msg_nos ? "Tú: " : ""}{p.msg_texto ? previa(p.msg_texto) : "(adjunto)"}</>}</span>
                {(p.sin_leer ?? 0) > 0 ? <span className="b">{p.sin_leer}</span> : <span />}
                {chipsEtq(p.etiquetas)}
                {chipSeguimiento(p.seguimiento_at)}
              </button>
            </li>
          ))}
        </ul>}
        {filtro !== "grupos" && !lista && <p className="crm-vacio">Cargando…</p>}
        {filtro !== "grupos" && lista && !lista.length && <p className="crm-vacio">{qd || etq || filtro !== "todas" ? "Nada con este filtro." : modo === "closer" ? "Aquí salen las personas que han agendado una llamada contigo." : "Aún no hay mensajes guardados. Se irán llenando en cuanto Instagram o WhatsApp avisen de cada mensaje."}</p>}
        {filtro !== "grupos" && hayMas && <button className="crm-mas crm-bd-mas" onClick={() => setPagina((x) => x + 1)}>Cargar más</button>}
      </section>

      <section className="cv-chat">
        {abierto ? <>
          <button className="crm-bd-volver btn ghost" onClick={() => router.replace(base, { scroll: false })}>← {TITULO[modo]}</button>
          {grupo ? <Conversacion key={grupo.jid} personaId="" tieneIg={false} grupo={grupo} foto={grupoSel?.foto} docs={[]} alto alNoLeido={() => void noLeido()} uso={modo} />
            : !numeros ? <p className="crm-vacio">Cargando…</p>
            : <Conversacion key={sel} personaId={sel!} titulo={persona ? nombreDe(persona) : undefined} foto={persona?.foto} tieneIg={persona ? !!persona.ig_id : modo !== "closer"} tieneWa={modo === "closer" ? true : !!persona?.telefono} docs={[]} alto alNoLeido={() => void noLeido()} uso={modo} filtroNum={filtroNum} verSetter={modo === "closer"} />}
        </> : <div className="cv-nada wa-fondo"><p>Elige una conversación de la lista.</p></div>}
      </section>

      {nueva && <NuevaConversacion modo={modo} alCerrar={() => setNueva(false)} alCrear={(r) => { setNueva(false); setGrupos(null); abrirG(r.grupo); }} />}
      <PanelChat key={sel ?? selG ?? ""} persona={sel ? persona : null} grupo={selG ? grupoSel : null} todas={todas} alCambiar={cambiado} />
    </div>
  );
}

const claveNueva = (modo: Uso) => "nueva:" + modo;
/** Conversaciones nuevas que se están enviando o que fallaron: aún no tienen chat, así que se ven encima de la lista. */
function NuevasSaliendo({ modo }: { modo: Uso }) {
  const k = claveNueva(modo);
  const l = useSyncExternalStore(useCallback((f: () => void) => alCambiarPendientes(k, f), [k]), () => pendientesDe(k), () => SIN_ENVIOS);
  return <>{l.map((m) => (
    <p key={m.mid} className="cv-saliendo" role="status">{m.fallo
      ? <span className="wa-mal">No se envió a {m.contacto}. {m.fallo} <button type="button" className="wa-fallo" onClick={() => reintentar(k, m.mid)}>Reintentar</button><button type="button" className="wa-fallo" onClick={() => descartar(k, m.mid)}>Descartar</button></span>
      : <><IcoReloj t={13} />Enviando a <b>{m.contacto}</b></>}</p>
  ))}</>;
}

/** Empezar una conversación: un WhatsApp a un teléfono (Setting y Closer) o un grupo nuevo con la clienta y su coach (Soporte). */
function NuevaConversacion({ modo, alCerrar, alCrear }: { modo: Uso; alCerrar: () => void; alCrear: (r: { grupo: string }) => void }) {
  const { sesion, aviso } = useMarketing();
  const [tel, setTel] = useState("");
  const [tel2, setTel2] = useState("");
  const [nombre, setNombre] = useState("");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const grupo = modo === "soporte";
  // Por un número oficial (API de Meta) solo se puede empezar con una plantilla aprobada, y hay que elegirlo a mano.
  const [desde, setDesde] = useState("");
  const oficiales = useOficiales(sesion.empresaId).filter((o) => o.activo && (o.funciones ? modo !== "soporte" && o.funciones.includes(modo) : o.uso === modo));
  const listo = grupo ? !!nombre.trim() && tel.replace(/\D/g, "").length >= 9 : tel.replace(/\D/g, "").length >= 9 && !!texto.trim();
  // La ventana se cierra al momento y el mensaje sale por detrás.
  const mandar = (t: string, vista: string, plantilla?: { nombre: string; idioma: string; valores: string[] }) => {
    const clave = `local:${crypto.randomUUID()}`;
    void encolar(claveNueva(modo), { mid: clave, at: new Date().toISOString(), nos: true, texto: vista, canal: "WA", contacto: tel.trim() },
      () => nuevaConversacion(sesion.empresaId, tel, t, modo, plantilla ? { numero: desde, clave, plantilla } : { clave }),
      { alFallar: (e) => aviso(`No se envió a ${tel.trim()}: ${e}. Puedes reintentarlo en ${TITULO[modo]}`) });
    alCerrar();
  };
  const conPlantilla = (plantilla: { nombre: string; idioma: string; valores: string[] }, vista: string) => {
    if (tel.replace(/\D/g, "").length < 9) { setError("Pon el teléfono con prefijo"); return false; }
    mandar("", vista, plantilla);
  };
  const crear = async () => {
    if (!grupo) { mandar(texto.trim(), texto.trim()); return; }
    setOcupado(true); setError("");
    try {
      alCrear({ grupo: await crearGrupo(sesion.empresaId, nombre.trim(), [tel, tel2].filter((x) => x.replace(/\D/g, "").length >= 9)) });
    } catch (e) { setError((e as Error).message); }
    setOcupado(false);
  };
  return (
    <div className="crm-modal" role="dialog" aria-modal="true" aria-label={grupo ? "Nuevo grupo" : "Nueva conversación"} onClick={alCerrar}>
      <form className="crm-modal-caja cv-nueva" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (listo && !ocupado && (grupo || !desde)) void crear(); }}>
        <h2>{grupo ? "Nuevo grupo de soporte" : "Nueva conversación de WhatsApp"}</h2>
        {grupo ? <>
          <p className="meta">Se crea desde el número de la empresa para Soporte, con la clienta y su coach.</p>
          <label>Nombre del grupo<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Laura · FitManPower" autoFocus /></label>
          <label>Teléfono de la clienta<input type="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="+34 600 000 000" /></label>
          <label>Teléfono del coach<input type="tel" value={tel2} onChange={(e) => setTel2(e.target.value)} placeholder="+34 600 000 000" /></label>
        </> : <>
          {modo === "closer" && <p className="meta">Solo puedes escribir a personas que han agendado una llamada contigo.</p>}
          <label>Teléfono (con prefijo)<input type="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="+34 600 000 000" autoFocus /></label>
          {oficiales.length > 0 && <label>Desde
            <select value={desde} onChange={(e) => setDesde(e.target.value)}>
              <option value="">El número de siempre (por QR)</option>
              {oficiales.map((o) => <option key={o.numero} value={o.numero}>{o.nombre || o.telefono} · API oficial{o.prueba ? " (modo prueba)" : ""}</option>)}
            </select></label>}
          {desde ? <>
            <p className="meta">Por la API oficial solo se puede empezar con una plantilla aprobada. Cuando la persona conteste, podrás escribirle libremente durante 24 h.</p>
            <EnviarPlantilla key={desde} empresa={sesion.empresaId} numero={desde} alEnviar={conPlantilla} />
          </> : <label>Mensaje<textarea rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Hola…" /></label>}
        </>}
        {error && <p className="error">{error}</p>}
        <div className="cv-nueva-pie">
          <button type="button" className="btn ghost" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={!listo || ocupado} hidden={!grupo && !!desde}>{ocupado ? "Un momento…" : grupo ? "Crear grupo" : "Enviar"}</button>
        </div>
      </form>
    </div>
  );
}
