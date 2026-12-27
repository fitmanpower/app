"use client";
// Página pública de reserva (la ve el lead). Mismo recorrido y aspecto que el calendario de GHL:
// 1) fecha y hora (panel izquierdo con logo y detalles, calendario del mes, horas a la derecha),
// 2) «Introduzca los detalles» (todo el formulario en una pantalla) y 3) confirmación.
// Las reglas de cualificación se comprueban en el servidor (el lead nunca las ve).
//
// Con un formulario del apartado Formularios (frm), el orden de los pasos lo elige el calendario (calendario, datos de contacto
// y preguntas, en cualquier orden). Cada paso se guarda en la respuesta del formulario: así se ve hasta dónde llega la gente
// y se puede repescar a quien lo deja a medias (el enlace del recordatorio trae ?seguir=<token>).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FN_AGENDA } from "./datos";
import { esColor, htmlDe, soloTexto } from "./textoRico";
import { anchoLogo, bloquesDefecto, CABECERA_CALENDARIO, camposContacto, CON_BOTON, grandeDe, PASOS_DEFECTO, type Apariencia, type BloqueFin, type PasoReserva, type Pregunta } from "./logica";
import { Publico, despertarFormularios, precargarFormulario, type EnCalendario } from "@/formularios/publico/Publico";

type Info = { nombre: string; descripcion: string; duracion_min: number; zona: string; logo?: string; apariencia?: Apariencia | null; formulario: { preguntas: Pregunta[]; ajustes: { whatsapp?: string } } | null;
  frm?: { slug: string } | null; pasos?: PasoReserva[]; whatsapp?: string | null;
  /** Enlace personal del lead (?l=…): los datos que ya tenemos, para rellenarlos y no volver a pedirlos. */
  quien?: { nombre?: string | null; email?: string | null; telefono?: string | null; instagram?: string | null } | null;
  /** Viene de su onboarding: sus datos los pone el servidor y al elegir la hora queda reservada. */
  onb?: boolean;
  /** Calendario de clientes: solo se ofrecen los huecos de su coach (hace falta saber quién es). */
  por_coach?: boolean };
type Hueco = { inicio: string };
type Paso = { t: "cargando" } | { t: "error"; msg: string } | { t: "fecha" } | { t: "datos" } | { t: "contacto" } | { t: "frm" } | { t: "bloqueado"; msg: string } | { t: "hecho"; titulo: string; msg: string; meet?: string; inicio?: string; fin?: string; calendario?: string; closer?: string; whatsapp?: string; bloques?: BloqueFin[]; nombre?: string; cita?: string };
/** Enlace de su onboarding, si viene de ahí: dice quién es su coach. */
const deOnb = () => new URLSearchParams(window.location.search).get("volver");
/** Datos de contacto del paso propio (con formulario nuevo): los tres obligatorios. */
const juntosEn = (orden: PasoReserva[], diseno?: string | null) => {
  const c = orden.indexOf("contacto"), p = orden.indexOf("preguntas");
  return diseno !== "pasos" && c >= 0 && p >= 0 && Math.abs(c - p) === 1;
};
const pasoDe = (b: PasoReserva, frm: boolean): Paso => (b === "calendario" ? { t: "fecha" } : !frm ? { t: "datos" } : b === "contacto" ? { t: "contacto" } : { t: "frm" });

const LOGO = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const DIAS = ["Lun.", "Mar.", "Mié.", "Jue.", "Vie.", "Sáb.", "Dom."];
const zonaLocal = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Madrid"; } catch { return "Europe/Madrid"; } };
const zonas = (): string[] => { try { return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone"); } catch { return ["Europe/Madrid"]; } };
function desfase(zona: string) {
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: zona, timeZoneName: "shortOffset" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value ?? "GMT";
    const m = p.match(/GMT([+-])(\d+)(?::(\d+))?/);
    return m ? `GMT${m[1]}${m[2].padStart(2, "0")}:${m[3] ?? "00"}` : "GMT+00:00";
  } catch { return "GMT"; }
}
const etiquetaZona = (z: string) => `${desfase(z)} ${z} (${desfase(z).replace(":00", "").replace(/([+-])0/, "$1")})`;
async function llamar(accion: string, cuerpo: object) {
  const r = await fetch(`${FN_AGENDA}?accion=${accion}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error ?? `Error ${r.status}`);
  return j;
}
const waUrl = (n?: string) => (n ? `https://wa.me/${n.replace(/[^\d]/g, "")}?text=${encodeURIComponent("¡Hola! Estaba intentando reservar una llamada y necesito ayuda.")}` : null);
const diaDe = (iso: string, zona: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: zona });
const horaDe = (iso: string, zona: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: zona });
const fechaLarga = (iso: string, zona: string) => {
  const s = new Date(iso).toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: zona });
  // «vie, 11 dic 2026» → «Vie., 11 De Dic De 2026» (como lo muestra GHL)
  const [ds, resto] = s.split(", ");
  const [d, m, y] = (resto ?? "").split(" ");
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1).replace(".", "");
  return `${cap(ds)}., ${d} De ${cap(m ?? "")} De ${y}`;
};
const durTxt = (min: number) => (min % 60 === 0 ? `${min / 60} h` : min > 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);

const IcoReloj = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
const IcoCal = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>;
const IcoMundo = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></svg>;
const IcoMail = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>;

const fechaCal = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
const detallesCal = (meet?: string) => (meet ? `Videollamada: ${meet}\n` : "") + "Conéctate 5 minutos antes.";
function urlGoogleCal(inicio: string, fin: string, meet?: string) {
  const q = new URLSearchParams({ action: "TEMPLATE", text: "Llamada con FitManPower", dates: `${fechaCal(inicio)}/${fechaCal(fin)}`, details: detallesCal(meet) });
  if (meet) q.set("location", meet);
  return `https://calendar.google.com/calendar/render?${q}`;
}
/** Archivo .ics (Apple Calendar, Outlook…) con un aviso 1 hora antes. */
function descargarIcs(inicio: string, fin: string, meet?: string) {
  const e = (t: string) => t.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FitManPower//Agenda//ES", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${fechaCal(inicio)}-${Math.random().toString(36).slice(2)}@fitmanpower.com`, `DTSTAMP:${fechaCal(new Date().toISOString())}`,
    `DTSTART:${fechaCal(inicio)}`, `DTEND:${fechaCal(fin)}`, "SUMMARY:Llamada con FitManPower", `DESCRIPTION:${e(detallesCal(meet))}`,
    ...(meet ? [`LOCATION:${e(meet)}`, `URL:${meet}`] : []), "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Llamada con FitManPower", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  a.download = "llamada-fitmanpower.ics";
  document.body.appendChild(a); a.click(); a.remove();
}

type DatosFin = { inicio?: string; fin?: string; meet?: string; closer?: string; whatsapp?: string; nombre?: string };
const idVideo = (u: string) => {
  const yt = u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/); if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vi = u.match(/vimeo\.com\/(\d+)/); if (vi) return `https://player.vimeo.com/video/${vi[1]}`;
  const lo = u.match(/loom\.com\/share\/(\w+)/); if (lo) return `https://www.loom.com/embed/${lo[1]}`;
  return null;
};
/** Página de confirmación hecha de bloques (la usa la reserva y la vista previa del editor). Textos con {nombre}, {fecha}, {hora}, {closer}. */

/** Para los píxeles (Meta): cookies _fbp/_fbc si las hay y el clic del anuncio (fbclid), con la página en la que reserva. */
function datosPixel(): { fbp?: string; fbc?: string; url?: string } {
  if (typeof window === "undefined") return {};
  const ck = (n: string) => document.cookie.split("; ").find((c) => c.startsWith(n + "="))?.slice(n.length + 1);
  const fbclid = new URLSearchParams(window.location.search).get("fbclid");
  const u = new URL(window.location.href);
  u.searchParams.delete("seguir");
  return { fbp: ck("_fbp"), fbc: ck("_fbc") ?? (fbclid ? `fb.1.${Date.now()}.${fbclid}` : undefined), url: u.toString() };
}

export function FinBloques({ bloques, d, zona, duracion, alClic }: { bloques: BloqueFin[]; d: DatosFin; zona: string; duracion: number;
  /** Cada botón o enlace que pulsa el lead (queda como nota en su conversación). */ alClic?: (que: string) => void }) {
  const vars = (t: string) => t.replace(/\{(nombre|fecha|hora|closer)\}/g, (_, k: string) =>
    k === "nombre" ? (d.nombre ?? "").split(" ")[0] : k === "closer" ? d.closer ?? "" : !d.inicio ? "" : k === "fecha" ? fechaLarga(d.inicio, zona) : horaDe(d.inicio, zona));
  const okUrl = (u?: string) => (u && /^https:\/\//.test(u) ? u : null);
  // Colores propios del botón (letra, relleno, borde); si no, los de la marca.
  const estiloBoton = (b: BloqueFin): React.CSSProperties => {
    const c = b.colores ?? {};
    return { ...(esColor(c.texto) ? { color: c.texto } : {}), ...(esColor(c.fondo) ? { background: c.fondo, boxShadow: "none" } : {}), ...(esColor(c.borde) ? { border: `2px solid ${c.borde}` } : {}) };
  };
  const boton = (b: BloqueFin, href: string, texto: string, segundo = false, nueva = true) => (
    <a className={grandeDe(b) ? "gh-addcal-btn" : "gh-btn" + (segundo ? " gh-btn-2" : "")} style={estiloBoton(b)} href={href} {...nueva ? { target: "_blank", rel: "noreferrer" } : {}}>{texto}</a>
  );
  const contenido = (b: BloqueFin): React.ReactNode => {
    switch (b.t) {
      case "titulo": return <div>{b.check !== false && <div className="gh-check"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" strokeWidth="3"><path d="m5 12 5 5 9-10" /></svg></div>}<h2>{vars(b.texto || "¡Tu llamada está reservada!")}</h2></div>;
      case "cita": return d.inicio ? <div className="gh-conf">
        <p className="gh-fin-det"><IcoCal /> <b>{horaDe(d.inicio, zona)} – {horaDe(d.fin ?? d.inicio, zona)}, {fechaLarga(d.inicio, zona)}</b></p>
        <p className="gh-fin-det"><IcoMundo /> {zona.replace(/_/g, " ")}</p>
        <p className="gh-fin-det"><IcoReloj /> {durTxt(duracion)} · Videollamada{d.closer ? ` con ${d.closer}` : ""}</p>
      </div> : null;
      case "texto": return b.texto ? <div className="gh-fin-msg rico" dangerouslySetInnerHTML={{ __html: htmlDe(vars(b.texto)) }} /> : null;
      case "calendario": return d.inicio ? <div className={grandeDe(b) ? "gh-addcal-in" : "gh-conf-btns"}>
        <a className={grandeDe(b) ? "gh-addcal-btn" : "gh-btn"} style={estiloBoton(b)} target="_blank" rel="noreferrer" href={urlGoogleCal(d.inicio, d.fin ?? d.inicio, d.meet)}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" /></svg>
          {b.texto || "Añadir a Google Calendar"}</a>
        <button type="button" className={grandeDe(b) ? "gh-addcal-2" : "gh-btn gh-btn-2"} onClick={() => descargarIcs(d.inicio!, d.fin ?? d.inicio!, d.meet)}>Apple, Outlook u otro calendario</button>
        {d.meet && grandeDe(b) && <p className="gh-addcal-n">También te hemos enviado la invitación a tu email.</p>}
      </div> : null;
      case "meet": return d.meet ? boton(b, d.meet, b.texto || "Enlace de la videollamada") : null;
      case "whatsapp": return d.whatsapp ? boton(b, `https://wa.me/${d.whatsapp.replace(/[^\d]/g, "")}?text=${encodeURIComponent(`¡Hola! Acabo de reservar mi llamada${d.inicio ? ` para el ${fechaLarga(d.inicio, zona)} a las ${horaDe(d.inicio, zona)}` : ""}. CONFIRMO`)}`, b.texto || "Confirmar por WhatsApp", true, false) : null;
      case "boton": return okUrl(b.url) ? boton(b, b.url!, vars(b.texto || "Abrir")) : null;
      case "video": { const v = b.url ? idVideo(b.url) : null; return v ? <div className="gh-video"><iframe src={v} title="Vídeo" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen /></div> : null; }
      case "imagen": return okUrl(b.url) ? <img className="gh-img" src={b.url} alt="" /> : null; // eslint-disable-line @next/next/no-img-element
      default: return null;
    }
  };
  const clic = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest("a,button");
    if (el && alClic) alClic((el.textContent || "").trim().slice(0, 80) || "un botón");
  };
  return <div style={{ display: "contents" }} onClickCapture={clic}>{bloques.map((b) => {
    const c = contenido(b);
    if (!c) return null;
    if (!grandeDe(b)) return <div key={b.id} className={CON_BOTON.includes(b.t) && b.t !== "calendario" ? "gh-conf-btns" : undefined}>{c}</div>;
    // En grande: recuadro destacado con su texto (por defecto, el de «Añadir a mi calendario»).
    const cab = b.cabecera ?? (b.t === "calendario" ? CABECERA_CALENDARIO : "");
    return <div key={b.id} className="gh-addcal">
      {cab && <div className="gh-addcal-t rico" dangerouslySetInnerHTML={{ __html: htmlDe(vars(cab)) }} />}
      {c}
    </div>;
  })}</div>;
}

/** Enlace de llamada de seguimiento (?semana=<lunes>): solo los huecos de esa semana. Si esa semana ya no queda
 *  ninguno, los siguientes que haya; y si tampoco, todos. */
function soloSemana(l: Hueco[]): Hueco[] {
  const s = new URLSearchParams(window.location.search).get("semana");
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return l;
  const ini = new Date(s + "T00:00:00").getTime(), fin = ini + 7 * 864e5;
  const en = l.filter((h) => { const t = Date.parse(h.inicio); return t >= ini && t < fin; });
  if (en.length) return en;
  const despues = l.filter((h) => Date.parse(h.inicio) >= ini);
  return despues.length ? despues : l;
}

export function Reserva({ slug }: { slug: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [paso, setPaso] = useState<Paso>({ t: "cargando" });
  const [resp, setResp] = useState<Record<string, string | string[]>>({});
  const [huecos, setHuecos] = useState<Hueco[] | null>(null);
  const [zona, setZona] = useState(zonaLocal);
  const [mes, setMes] = useState<string | null>(null); // "2026-12"
  const [dia, setDia] = useState<string | null>(null);
  const [marcada, setMarcada] = useState<string | null>(null); // hora pulsada (muestra «Seleccionar»)
  const [hora, setHora] = useState<string | null>(null); // hora elegida
  const [verHoras, setVerHoras] = useState(false); // móvil: tras pulsar un día se pasa a la lista de horas (como Calendly)
  const [descAbierta, setDescAbierta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [pi, setPi] = useState(0); // diseño por pasos: pregunta que se ve
  const listaZonas = useMemo(() => zonas(), []);

  const frm = info?.frm ?? null;
  // Formulario antiguo: calendario y luego todo el formulario. Formulario nuevo: el orden que diga el calendario.
  const orden: PasoReserva[] = frm ? info?.pasos ?? PASOS_DEFECTO : ["calendario", "preguntas"];
  // Contacto y preguntas seguidos con el diseño simple: salen juntos en una sola pantalla (si hay calendario en medio, no).
  const juntos = !!frm && juntosEn(orden, info?.apariencia?.diseno_form);
  const [bi, setBi] = useState(0); // paso del recorrido en el que está
  const [token, setToken] = useState<string | null>(null); // respuesta del formulario nuevo
  const [hechos, setHechos] = useState<Set<PasoReserva>>(new Set()); // pasos ya hechos (al retomar desde un recordatorio)
  const tokenRef = useRef<string | null>(null);
  // Con el enlace personal del lead no se vuelven a pedir los datos que ya tenemos.
  const conocidos = new Set(info?.onb ? ["nombre", "email", "telefono", "instagram"] : Object.entries(info?.quien ?? {}).filter(([, v]) => !!v).map(([k]) => k));
  const preguntas = (frm ? camposContacto(info?.apariencia) : info?.formulario?.preguntas ?? [])
    .filter((p) => !conocidos.has(p.id) && !(p.campo && conocidos.has(p.campo)));
  const visibles = preguntas.filter((p) => p.tipo !== "oculto");
  const atribucion = useMemo(() => {
    if (typeof window === "undefined") return {};
    const q = new URLSearchParams(window.location.search), out: Record<string, string> = {};
    q.forEach((v, k) => { if (v && k !== "volver") out[k] = v.slice(0, 200); });
    return out;
  }, []);

  // Carga rápida: a la vez se piden los datos del calendario, las horas libres y se despierta la función de formularios;
  // en cuanto se sabe el formulario, se precargan sus preguntas.
  const huecosYa = useRef<Promise<{ huecos: Hueco[] }> | null>(null);
  useEffect(() => {
    // Quién es, si el enlace lo dice (enlace personal o de un recordatorio): para dejar la nota «ha abierto el enlace» en su conversación.
    const q0 = new URLSearchParams(window.location.search);
    // Con el enlace personal o su email/teléfono, un calendario de clientes ofrece solo los huecos de su coach.
    huecosYa.current = llamar("huecos", { slug, onb: q0.get("volver"), l: q0.get("l"), email: q0.get("email"), telefono: q0.get("telefono") ?? q0.get("phone") ?? q0.get("tel") });
    huecosYa.current.catch(() => { huecosYa.current = null; });
    despertarFormularios();
    const quien = { nombre: q0.get("nombre") ?? "", email: q0.get("email") ?? "", telefono: q0.get("telefono") ?? q0.get("phone") ?? q0.get("tel") ?? "", instagram: q0.get("instagram") ?? q0.get("ig") ?? "" };
    llamar("info", { slug, quien, onb: q0.get("volver"), l: q0.get("l"), seguir: q0.get("seguir"), prueba: q0.has("prueba") || undefined }).then(async (j: Info) => {
      if (j.frm) precargarFormulario(j.frm.slug).catch(() => {});
      setInfo(j);
      const ord = j.frm ? j.pasos ?? PASOS_DEFECTO : ["calendario" as const];
      // Enlace de un recordatorio (?seguir=<token>): se retoma con sus datos y sus respuestas.
      const seguir = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("seguir") : null;
      if (j.frm && seguir && /^[a-f0-9]{20,100}$/.test(seguir)) {
        try {
          const r = await llamar("retomar", { slug, token: seguir });
          if (r.token) {
            tokenRef.current = r.token; setToken(r.token);
            setResp((x) => ({ ...x, nombre: r.nombre ?? "", email: r.email ?? "", telefono: r.telefono ?? "" }));
            const h = new Set<PasoReserva>();
            const pide = camposContacto(j.apariencia).filter((p) => p.obligatoria);
            if (pide.every((p) => p.id === "instagram" || r[p.id])) h.add("contacto");
            if (r.completa) h.add("preguntas"); else try { localStorage.setItem(`fmp-form-${j.frm.slug}`, r.token); } catch { /* */ }
            setHechos(h);
            const k = ord.findIndex((b) => !h.has(b));
            setBi(Math.max(0, k)); setPaso(pasoDe(ord[Math.max(0, k)], true));
          }
        } catch { /* empieza de cero */ }
        try { const u = new URL(window.location.href); u.searchParams.delete("seguir"); window.history.replaceState(null, "", u.toString()); } catch { /* */ }
        return;
      }
      // De su onboarding: no se le pide quién es.
      if (j.onb) {
        setResp((x) => ({ ...x, nombre: j.quien?.nombre ?? "" }));
        setHechos(new Set<PasoReserva>(["contacto"]));
        const k = Math.max(0, ord.findIndex((b) => b !== "contacto"));
        setBi(k); setPaso(pasoDe(ord[k], !!j.frm)); return;
      }
      // Datos que ya tenemos del lead (enlace personal desde el chat, ficha…): se rellenan solos y,
      // si están los tres, se salta el paso de contacto.
      const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const ya = { nombre: (q.get("nombre") ?? q.get("name") ?? "").slice(0, 120).trim(), email: (q.get("email") ?? "").slice(0, 160).trim(), telefono: (q.get("telefono") ?? q.get("phone") ?? q.get("tel") ?? "").slice(0, 40).trim(), instagram: (q.get("instagram") ?? q.get("ig") ?? "").slice(0, 80).trim() };
      // Enlace personal (?l=…): lo que ya sabemos del lead rellena lo que no venga en la dirección.
      for (const k of ["nombre", "email", "telefono", "instagram"] as const) if (!ya[k] && j.quien?.[k]) ya[k] = String(j.quien[k]);
      if (ya.nombre || ya.email || ya.telefono) setResp((x) => ({ ...x, ...Object.fromEntries(Object.entries(ya).filter(([, v]) => v)) }));
      // Están todos los obligatorios (según lo que pida el calendario) → se salta el paso de contacto.
      const oblig = new Set(camposContacto(j.apariencia).filter((p) => p.obligatoria).map((p) => p.id));
      const completos = (!oblig.has("nombre") || !!ya.nombre) && (!oblig.has("email") || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ya.email)) && !oblig.has("instagram") && ya.telefono.replace(/\D/g, "").length >= 8;
      if (j.frm && completos && ord.includes("contacto")) {
        try {
          const r = await llamar("paso", { slug, token: null, paso: "contacto", contacto: ya, params: Object.fromEntries(q.entries()) });
          if (r.token) { tokenRef.current = r.token; setToken(r.token); }
        } catch { /* se guardará al reservar */ }
        const h = new Set<PasoReserva>(["contacto"]);
        setHechos(h);
        const k = Math.max(0, ord.findIndex((b) => !h.has(b)));
        setBi(k); setPaso(pasoDe(ord[k], true));
        return;
      }
      // Ya sabemos quién es (enlace personal o datos en la dirección) aunque falte algún dato:
      // se guarda al abrir, para que «Si lo deja a medias» le avise aunque no rellene nada.
      if (j.frm && (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ya.email) || ya.telefono.replace(/\D/g, "").length >= 8)) {
        llamar("paso", { slug, token: null, contacto: ya, params: Object.fromEntries(q.entries()) })
          .then((r: { token?: string }) => { if (r.token && !tokenRef.current) { tokenRef.current = r.token; setToken(r.token); } })
          .catch(() => { /* se guardará al dejar sus datos */ });
      }
      if (j.frm && juntosEn(ord, j.apariencia?.diseno_form) && (ord[0] === "contacto" || ord[0] === "preguntas")) {
        setBi(Math.max(ord.indexOf("contacto"), ord.indexOf("preguntas"))); setPaso({ t: "frm" }); return;
      }
      setPaso(pasoDe(ord[0], !!j.frm));
    }, (e) => setPaso({ t: "error", msg: e.message }));
  }, [slug]);

  useEffect(() => {
    if (paso.t !== "fecha" || huecos) return;
    // La precarga vale una vez; después (hora ocupada, o calendario de clientes en el que ya sabemos quién es) se piden de nuevo.
    const l = new URLSearchParams(window.location.search).get("l");
    const conDatos = info?.por_coach && (resp.email || resp.telefono);
    const p = !conDatos && huecosYa.current ? huecosYa.current : llamar("huecos", { slug, onb: deOnb(), l, email: resp.email || null, telefono: resp.telefono || null });
    huecosYa.current = null;
    p.then((j: { huecos: Hueco[]; sin_coach?: boolean }) => {
      if (j.sin_coach) setPaso({ t: "error", msg: "No encontramos a tu coach con estos datos. Usa el enlace que te ha mandado tu coach o escríbele, por favor." });
      else setHuecos(soloSemana(j.huecos));
    }, (e) => setPaso({ t: "error", msg: e.message }));
  }, [paso, huecos, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const porDia = useMemo(() => {
    const m = new Map<string, Hueco[]>();
    for (const h of huecos ?? []) { const k = diaDe(h.inicio, zona); m.set(k, [...(m.get(k) ?? []), h]); }
    return m;
  }, [huecos, zona]);

  // Al cargar (o cambiar de zona) se abre el primer día con horas, como en GHL.
  const primerDia = huecos?.[0] ? diaDe(huecos[0].inicio, zona) : null;
  const diaSel = dia && porDia.has(dia) ? dia : primerDia;
  const mesSel = mes ?? (diaSel ?? new Date().toLocaleDateString("sv-SE", { timeZone: zona })).slice(0, 7);

  const celdas = useMemo(() => {
    const [y, m] = mesSel.split("-").map(Number);
    const primero = new Date(Date.UTC(y, m - 1, 1));
    const hueco = (primero.getUTCDay() + 6) % 7; // lunes = 0
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return [...Array(hueco).fill(null), ...Array.from({ length: n }, (_, i) => `${mesSel}-${String(i + 1).padStart(2, "0")}`)] as (string | null)[];
  }, [mesSel]);
  const moverMes = (d: number) => {
    const [y, m] = mesSel.split("-").map(Number);
    const f = new Date(Date.UTC(y, m - 1 + d, 1));
    setMes(`${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`);
  };
  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: zona });
  const mesTxt = (() => { const s = new Date(mesSel + "-15T12:00:00Z").toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone: "UTC" }).replace(" de ", " "); return s.charAt(0).toUpperCase() + s.slice(1); })();

  const respuestasConOcultas = () => {
    const r = { ...resp };
    for (const p of preguntas) if (p.tipo === "oculto" && p.param) r[p.id] = atribucion[p.param] ?? "";
    return r;
  };

  const pasos = info?.apariencia?.diseno_form === "pasos" && visibles.length > 1;
  const errorDe = (p: Pregunta): string => {
    const v = resp[p.id];
    const vacio = !v || (Array.isArray(v) ? !v.length : !String(v).trim());
    if (p.obligatoria && vacio) return "Este campo es obligatorio";
    if (p.tipo === "email" && !vacio && !/^\S+@\S+\.\S+$/.test(String(v))) return "Email no válido";
    if (p.tipo === "telefono" && !vacio && String(v).replace(/\D/g, "").length < 8) return "Teléfono no válido";
    return "";
  };
  const siguientePaso = () => {
    const p = visibles[pi];
    const e = p ? errorDe(p) : "";
    if (e) { setErrores({ ...errores, [p.id]: e }); return; }
    setAviso(null);
    if (pi < visibles.length - 1) setPi(pi + 1); else if (frm) contactoHecho(); else agendar();
  };
  /** Paso «Datos de contacto» (formulario nuevo): se guardan en la respuesta (ya se le puede repescar) y sigue. */
  const contactoHecho = async () => {
    const err: Record<string, string> = {};
    for (const p of visibles) { const e = errorDe(p); if (e) err[p.id] = e; }
    setErrores(err);
    if (Object.keys(err).length) { if (pasos) { const k = visibles.findIndex((p) => err[p.id]); if (k >= 0) setPi(k); } setAviso("Revisa los campos marcados"); return; }
    setEnviando(true);
    await apuntar("contacto", { nombre: String(resp.nombre ?? ""), email: String(resp.email ?? ""), telefono: String(resp.telefono ?? "") });
    setEnviando(false); setPi(0);
    avanzar();
  };

  /** Guarda en la respuesta el paso hecho (y los datos de contacto); sin respuesta aún, la crea. */
  const apuntar = useCallback(async (p: PasoReserva | "hora", contacto?: Record<string, string>) => {
    if (!frm) return null;
    try {
      const j = await llamar("paso", { slug, token: tokenRef.current, paso: p, contacto, params: atribucion });
      if (j.token) { tokenRef.current = j.token; setToken(j.token); }
      return j.token ?? null;
    } catch { return null; }
  }, [frm, slug, atribucion]);

  /** Va al paso k. Antes de las preguntas deja el token a mano para que el formulario siga con la misma respuesta (no crea otra). */
  const irA = (k: number) => {
    if (juntos && (orden[k] === "contacto" || orden[k] === "preguntas") && !hechos.has("contacto") && !hechos.has("preguntas")) {
      // Contacto y preguntas seguidos (diseño simple): una sola pantalla; bi = el último de los dos, para seguir después.
      if (frm && tokenRef.current) try { localStorage.setItem(`fmp-form-${frm.slug}`, tokenRef.current); } catch { /* */ }
      setAviso(null); setBi(Math.max(orden.indexOf("contacto"), orden.indexOf("preguntas"))); setPaso({ t: "frm" }); return;
    }
    if (orden[k] === "preguntas" && frm && tokenRef.current) try { localStorage.setItem(`fmp-form-${frm.slug}`, tokenRef.current); } catch { /* */ }
    setAviso(null); setBi(k); setPaso(pasoDe(orden[k], !!frm));
  };
  /** Pasa al siguiente paso del recorrido (saltando los ya hechos); tras el último, reserva. */
  const avanzar = (desde = bi, horaYa = hora) => {
    let k = desde + 1;
    while (k < orden.length && hechos.has(orden[k])) k++;
    if (k >= orden.length || (info?.onb && !frm && orden[k] === "preguntas" && !visibles.length)) { agendar(horaYa); return; }
    if (orden[k] === "calendario" && horaYa) { avanzar(k, horaYa); return; }
    irA(k);
  };
  const volver = () => {
    let k = bi - 1;
    while (k >= 0 && hechos.has(orden[k])) k--;
    if (k < 0) return;
    irA(k);
  };

  const terminoPreguntas = useRef<((t: string) => void) | null>(null);
  const antesDeEnviar = useRef<(() => Promise<boolean>) | null>(null);
  const enCalendario: EnCalendario = useMemo(() => ({
    diseno: info?.apariencia?.diseno_form === "pasos" ? "pasos" : "simple",
    token: () => tokenRef.current,
    antesDeEnviar: async () => (antesDeEnviar.current ? antesDeEnviar.current() : true),
    alEmpezar: (t) => { if (!tokenRef.current) { tokenRef.current = t; setToken(t); apuntar("preguntas"); } },
    alTerminar: (t) => { tokenRef.current = t; setToken(t); terminoPreguntas.current?.(t); },
  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- apuntar es estable (useCallback); las funciones nuevas leen refs
  }), [info?.apariencia?.diseno_form, apuntar]);
  // Al terminar las preguntas: se apunta, se mira si se le deja reservar y sigue con el paso que toque.
  useEffect(() => { terminoPreguntas.current = async (t: string) => {
    await apuntar("preguntas");
    setHechos((h) => new Set(h).add("preguntas"));
    try {
      const c = await llamar("comprobar", { slug, token: t });
      if (c.bloquear) { setPaso({ t: "bloqueado", msg: c.mensaje }); return; }
    } catch { /* sigue: al reservar se vuelve a mirar */ }
    avanzar();
  }; });

  const agendar = async (horaYa = hora) => {
    if (!horaYa) { const k = orden.indexOf("calendario"); setBi(k); setPaso({ t: "fecha" }); return; }
    if (frm) {
      setEnviando(true); setAviso(null);
      try {
        const contacto = { nombre: String(resp.nombre ?? ""), email: String(resp.email ?? ""), telefono: String(resp.telefono ?? ""), instagram: String(resp.instagram ?? "") };
        const j = await llamar("reservar", { slug, onb: deOnb(), l: atribucion.l ?? null, inicio: horaYa, token: tokenRef.current, contacto, atribucion, zona, px: datosPixel() });
        if (j.url) { window.location.assign(j.url); return; }
        setPaso({ t: "hecho", titulo: j.titulo, msg: j.mensaje, meet: j.meet_url, inicio: j.inicio, fin: j.fin, calendario: j.calendario, closer: j.closer, whatsapp: j.whatsapp, bloques: j.bloques, nombre: j.nombre ?? String(resp.nombre ?? ""), cita: j.cita });
      } catch (e) {
        const msg = (e as Error).message;
        if (/no está libre/.test(msg)) { setHuecos(null); setHora(null); setMarcada(null); setBi(orden.indexOf("calendario")); setPaso({ t: "fecha" }); }
        else if (/Faltan respuestas/.test(msg)) { setHechos((h) => { const n = new Set(h); n.delete("preguntas"); return n; }); irA(orden.indexOf("preguntas")); }
        setAviso(msg);
      }
      setEnviando(false);
      return;
    }
    const hora = horaYa;
    const err: Record<string, string> = {};
    for (const p of visibles) { const e = errorDe(p); if (e) err[p.id] = e; }
    setErrores(err);
    if (Object.keys(err).length) {
      if (pasos) { const k = visibles.findIndex((p) => err[p.id]); if (k >= 0) setPi(k); }
      setAviso("Revisa los campos marcados"); return;
    }
    setEnviando(true); setAviso(null);
    try {
      const respuestas = respuestasConOcultas();
      const c = await llamar("comprobar", { slug, respuestas });
      if (c.bloquear) { setPaso({ t: "bloqueado", msg: c.mensaje }); setEnviando(false); return; }
      const j = await llamar("reservar", { slug, onb: deOnb(), l: atribucion.l ?? null, inicio: hora, respuestas, atribucion, zona, px: datosPixel() });
      if (j.url) { window.location.assign(j.url); return; }
      setPaso({ t: "hecho", titulo: j.titulo, msg: j.mensaje, meet: j.meet_url, inicio: j.inicio, fin: j.fin, calendario: j.calendario, closer: j.closer, whatsapp: j.whatsapp, bloques: j.bloques, nombre: j.nombre ?? String(resp.nombre ?? ""), cita: j.cita });
    } catch (e) {
      const msg = (e as Error).message;
      if (/no está libre/.test(msg)) { setHuecos(null); setHora(null); setMarcada(null); setPaso({ t: "fecha" }); }
      setAviso(msg);
    }
    setEnviando(false);
  };

  /** Un campo de contacto (o del formulario antiguo) en la tarjeta. */
  const campo = (p: Pregunta) => {
    const v = resp[p.id];
    const set = (x: string | string[]) => { setResp({ ...resp, [p.id]: x }); if (errores[p.id]) setErrores({ ...errores, [p.id]: "" }); };
    return (
      <div key={p.id} className={"gh-campo" + (errores[p.id] ? " mal" : "")}>
        <label htmlFor={"c-" + p.id}>{p.titulo}{p.obligatoria && " *"}</label>
        {p.ayuda && <p className="gh-ayuda">{p.ayuda}</p>}
        {p.tipo === "opcion" && (
          <select id={"c-" + p.id} value={String(v ?? "")} onChange={(e) => set(e.target.value)}>
            <option value="" />
            {(p.opciones ?? []).map((o, k) => <option key={k} value={o.t}>{o.t}</option>)}
          </select>
        )}
        {p.tipo === "multiple" && (
          <div className="gh-checks">{(p.opciones ?? []).map((o, k) => {
            const on = Array.isArray(v) && v.includes(o.t);
            return <label key={k} className="gh-check-op"><input type="checkbox" checked={on} onChange={() => {
              const act = Array.isArray(v) ? v : [];
              set(on ? act.filter((x) => x !== o.t) : [...act, o.t]);
            }} />{o.t}</label>;
          })}</div>
        )}
        {p.tipo === "largo" && <textarea id={"c-" + p.id} rows={3} value={String(v ?? "")} onChange={(e) => set(e.target.value)} />}
        {["texto", "email", "telefono"].includes(p.tipo) && (
          <div className="gh-input">
            {p.tipo === "email" && <IcoMail />}
            <input id={"c-" + p.id} type={p.tipo === "email" ? "email" : p.tipo === "telefono" ? "tel" : "text"} value={String(v ?? "")}
              placeholder={p.campo === "instagram" ? "@tu_usuario" : p.campo === "nombre" || p.tipo === "email" || p.tipo === "telefono" ? p.titulo : ""}
              autoComplete={p.campo === "nombre" ? "name" : p.tipo === "email" ? "email" : p.tipo === "telefono" ? "tel" : "off"}
              onChange={(e) => set(e.target.value)} />
          </div>
        )}
        {errores[p.id] && <p className="gh-err-c">{errores[p.id]}</p>}
      </div>
    );
  };
  // Pantalla con contacto + preguntas: los datos se guardan al salir de cada campo (si ya valen), para saber quién se queda a medias.
  const guardadoContacto = useRef("");
  const guardarContacto = () => {
    const c = { nombre: String(resp.nombre ?? "").trim(), email: String(resp.email ?? "").trim(), telefono: String(resp.telefono ?? "").trim() };
    const vale = /^\S+@\S+\.\S+$/.test(c.email) || c.telefono.replace(/\D/g, "").length >= 8;
    const k = JSON.stringify(c);
    if (!vale || k === guardadoContacto.current) return;
    guardadoContacto.current = k;
    apuntar("contacto", c);
  };
  useEffect(() => { antesDeEnviar.current = juntos ? async () => {
    const err: Record<string, string> = {};
    for (const p of visibles) { const e = errorDe(p); if (e) err[p.id] = e; }
    setErrores(err);
    if (Object.keys(err).length) { setAviso("Revisa tus datos de contacto"); document.getElementById("c-" + Object.keys(err)[0])?.scrollIntoView({ behavior: "smooth", block: "center" }); return false; }
    setAviso(null);
    await apuntar("contacto", { nombre: String(resp.nombre ?? ""), email: String(resp.email ?? ""), telefono: String(resp.telefono ?? "") });
    setHechos((h) => new Set(h).add("contacto"));
    return true;
  } : null; });

  const ultimoAntes = frm ? orden.slice(bi + 1).some((b) => !hechos.has(b) && !(b === "calendario" && hora)) : false;
  const wa = waUrl((frm ? info?.whatsapp : info?.formulario?.ajustes?.whatsapp) ?? undefined);
  const ap = info?.apariencia ?? {};
  const logo = ap.logo && /^https:\/\//.test(ap.logo) ? ap.logo : info?.logo || LOGO;
  const estilo = (esColor(ap.color) ? { "--acento": ap.color } : {}) as React.CSSProperties;
  const avisoArriba = ap.aviso ? <div className="gh-aviso rico" style={{ background: esColor(ap.aviso_fondo) ? ap.aviso_fondo : "#fff7dd" }} dangerouslySetInnerHTML={{ __html: htmlDe(ap.aviso) }} /> : null;
  const finTxt = (iso: string) => horaDe(new Date(new Date(iso).getTime() + (info?.duracion_min ?? 60) * 60e3).toISOString(), zona);
  const rango = hora ? `${horaDe(hora, zona)} - ${finTxt(hora)} , ${fechaLarga(hora, zona)}` : null;

  if (paso.t === "cargando" || paso.t === "error" || !info)
    return <div className="gh-fondo"><div className="gh-card gh-solo">{paso.t === "error" ? <p className="gh-err">{paso.msg}</p> : <div className="gh-spin" />}</div></div>;

  // Viene de su onboarding.
  const vuelta = paso.t === "hecho" ? new URLSearchParams(window.location.search).get("volver") ?? "" : "", aPasos = /^[0-9a-f]{48}$/.test(vuelta) ? `/bienvenida/${vuelta}?hecho=cita` : null;
  if (paso.t === "hecho" || paso.t === "bloqueado")
    return (
      <div className="gh-fondo" style={estilo}>
        <div className="gh-card gh-solo gh-fin">
          <img className="gh-logo" src={logo} alt="FitManPower" style={{ width: anchoLogo(ap.logo_ancho) }} />
          {paso.t === "hecho" ? <>
            {/* En su onboarding no es el último paso: aún le quedan otros. */}
            <FinBloques bloques={(paso.bloques?.length ? paso.bloques : bloquesDefecto({ titulo: paso.titulo, mensaje: paso.msg })).map((b) => (aPasos && b.t === "calendario" && !b.cabecera ? { ...b, cabecera: "📅 Guárdala en tu calendario para no olvidarla" } : b))} zona={zona} duracion={info.duracion_min}
              d={{ inicio: paso.inicio, fin: paso.fin, meet: paso.meet, closer: paso.closer, whatsapp: paso.whatsapp, nombre: paso.nombre }}
              alClic={paso.cita ? (que) => { fetch(`${FN_AGENDA}?accion=clic`, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, cita: paso.cita, que }) }).catch(() => {}); } : undefined} />
            {aPasos && <a className="gh-btn gh-seguir" href={aPasos}>Seguir con mis pasos</a>}
          </> : <>
            <h2>Gracias por tus respuestas</h2>
            <p className="gh-fin-msg">{paso.msg}</p>
            {wa && <a className="gh-btn" href={wa}>Escríbenos por WhatsApp</a>}
          </>}
        </div>
      </div>
    );

  const descLarga = soloTexto(info.descripcion).length > 180;
  const izq = (
        <aside className="gh-izq">
          {bi === 0 ? <img className="gh-logo" src={logo} alt="FitManPower" style={{ width: anchoLogo(ap.logo_ancho) }} />
            : <button type="button" className="gh-volver" aria-label="Volver" onClick={volver}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M19 12H5M11 6l-6 6 6 6" /></svg></button>}
          <div className="gh-det"><IcoReloj /><span>{durTxt(info.duracion_min)}</span></div>
          {(paso.t === "fecha" || hora) && <div className="gh-det"><IcoCal /><span>{rango ?? (marcada ? `${horaDe(marcada, zona)} - ${finTxt(marcada)} , ${fechaLarga(marcada, zona)}` : diaSel ? fechaLarga(diaSel + "T12:00:00Z", "UTC") : "")}</span></div>}
          {paso.t !== "fecha" && hora && <div className="gh-det"><IcoMundo /><span>{zona} ({desfase(zona).replace(":00", "").replace(/([+-])0/, "$1")})</span></div>}
          {(paso.t === "fecha" || bi === 0) && info.descripcion && <div className="gh-desc-caja">
            <div className={"gh-desc rico" + (descLarga && !descAbierta ? " plegada" : "")} dangerouslySetInnerHTML={{ __html: htmlDe(info.descripcion) }} />
            {descLarga && <button type="button" className="gh-desc-mas" onClick={() => setDescAbierta(!descAbierta)}>{descAbierta ? "Ver menos" : "Ver más"}</button>}
          </div>}
        </aside>
  );

  // Diseño simple: las preguntas van dentro de la tarjeta de siempre (como el formulario de antes), no a pantalla completa.
  const juntosAhora = juntos && !hechos.has("contacto");
  if (paso.t === "frm" && frm && info?.apariencia?.diseno_form !== "pasos")
    return <Publico slug={frm.slug} enCalendario={enCalendario} arriba={juntosAhora ? <div className="gh-juntos" onBlur={guardarContacto}>{visibles.map(campo)}</div> : undefined} marco={(cuerpo) => (
      <div className="gh-fondo" style={estilo}>
        <div className="gh-pila">
          <div className="gh-card">
            {izq}
            <section className="gh-der gh-form">
              <h2>Introduzca los detalles</h2>
              {aviso && <p className="gh-err">{aviso}</p>}
              {cuerpo}
            </section>
          </div>
        </div>
      </div>
    )} />;

  if (paso.t === "frm" && frm)
    return (
      <div className="gh-frm" style={estilo}>
        {bi > 0 && <button type="button" className="gh-frm-volver" onClick={volver}>← Volver</button>}
        {aviso && <p className="gh-err gh-frm-aviso">{aviso}</p>}
        <Publico slug={frm.slug} enCalendario={enCalendario} />
      </div>
    );

  return (
    <div className="gh-fondo" style={estilo}>
      <div className="gh-pila">
      {paso.t === "fecha" && avisoArriba}
      <div className={"gh-card" + (paso.t === "fecha" && verHoras && diaSel ? " gh-m-horas" : "")}>
        {izq}

        {paso.t === "fecha" && verHoras && diaSel && (
          <div className="gh-m-bar">
            <button type="button" className="gh-volver" aria-label="Volver al calendario" onClick={() => { setVerHoras(false); setMarcada(null); }}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M19 12H5M11 6l-6 6 6 6" /></svg></button>
            <div><b>{fechaLarga(diaSel + "T12:00:00Z", "UTC")}</b><small>{durTxt(info.duracion_min)} · {etiquetaZona(zona)}</small></div>
          </div>
        )}

        {paso.t === "fecha" && (
          <section className="gh-der">
            <h2 className="gh-tit-fecha">Seleccione la Fecha &amp; Hora</h2>
            <div className="gh-cal-y-horas">
              <div className="gh-cal">
                <div className="gh-mes">
                  <button type="button" className="gh-flecha" aria-label="Mes anterior" onClick={() => moverMes(-1)} disabled={mesSel <= hoy.slice(0, 7)}>‹</button>
                  <span>{mesTxt}</span>
                  <button type="button" className="gh-flecha gh-flecha-on" aria-label="Mes siguiente" onClick={() => moverMes(1)}>›</button>
                </div>
                <div className="gh-rejilla">
                  {DIAS.map((d) => <div key={d} className="gh-dsem">{d}</div>)}
                  {celdas.map((c, i) => c === null ? <div key={"v" + i} /> : (
                    <button type="button" key={c} disabled={!porDia.has(c)} onClick={() => { setDia(c); setMarcada(null); setVerHoras(true); }}
                      className={"gh-dia" + (c === diaSel ? " on" : "") + (c === hoy ? " hoy" : "")}>{Number(c.slice(8))}</button>
                  ))}
                </div>
                {!huecos && <p className="gh-meta">Buscando horas libres…</p>}
                {huecos && !huecos.length && <p className="gh-meta">No quedan horas libres. {wa && <a href={wa}>Escríbenos por WhatsApp</a>}</p>}
                <label className="gh-zona-t">Zona horaria</label>
                <div className="gh-zona"><IcoMundo />
                  <select value={zona} onChange={(e) => { setZona(e.target.value); setDia(null); setMes(null); setMarcada(null); setVerHoras(false); }}>
                    {(listaZonas.includes(zona) ? listaZonas : [zona, ...listaZonas]).map((z) => <option key={z} value={z}>{etiquetaZona(z)}</option>)}
                  </select>
                </div>
              </div>
              <div className="gh-horas">
                {(diaSel ? porDia.get(diaSel) ?? [] : []).map((h) => marcada === h.inicio ? (
                  <div key={h.inicio} className="gh-hora-sel">
                    <span>{horaDe(h.inicio, zona)}</span>
                    <button type="button" onClick={() => { setHora(h.inicio); apuntar("hora"); avanzar(bi, h.inicio); }} disabled={enviando}>{enviando ? "Reservando…" : info.onb && !frm && !visibles.length ? "Reservar" : "Seleccionar"}</button>
                  </div>
                ) : <button type="button" key={h.inicio} className="gh-hora" onClick={() => setMarcada(h.inicio)}>{horaDe(h.inicio, zona)}</button>)}
              </div>
            </div>
            {aviso && <p className="gh-err">{aviso}</p>}
          </section>
        )}

        {(paso.t === "datos" || paso.t === "contacto") && (
          <section className="gh-der gh-form">
            <h2>{paso.t === "contacto" ? "Tus datos de contacto" : "Introduzca los detalles"}</h2>
            {pasos && <div className="gh-pasos" aria-label="Progreso"><span>Pregunta {pi + 1} de {visibles.length}</span><i><b style={{ width: `${((pi + 1) / visibles.length) * 100}%` }} /></i></div>}
            <form className={"gh-campos" + (pasos ? " gh-uno" : "")} onSubmit={(e) => { e.preventDefault(); if (pasos) siguientePaso(); else if (frm) contactoHecho(); else agendar(); }} noValidate>
              {(pasos ? visibles.slice(pi, pi + 1) : visibles).map(campo)}
              <button type="submit" hidden />
            </form>
            <div className="gh-pie">
              {aviso && <p className="gh-err">{aviso}</p>}
              {pasos ? (
                <div className="gh-pasos-bts">
                  {pi > 0 && <button type="button" className="gh-btn gh-btn-2" onClick={() => { setAviso(null); setPi(pi - 1); }}>Atrás</button>}
                  <button type="button" className="gh-btn" disabled={enviando} onClick={siguientePaso}>{enviando ? (frm ? "Guardando…" : "Agendando…") : pi < visibles.length - 1 || ultimoAntes ? "Siguiente →" : "Agendar Llamada"}</button>
                </div>
              ) : frm ? <button type="button" className="gh-btn" disabled={enviando} onClick={contactoHecho}>{enviando ? "Guardando…" : ultimoAntes ? "Siguiente →" : "Agendar Llamada"}</button>
                : <button type="button" className="gh-btn" disabled={enviando} onClick={() => agendar()}>{enviando ? "Agendando…" : "Agendar Llamada"}</button>}
            </div>
          </section>
        )}
      </div>
      </div>
    </div>
  );
}
