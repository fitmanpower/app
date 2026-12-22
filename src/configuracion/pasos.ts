// «Puesta en marcha»: lista de todo lo que hay que conectar o configurar para que la app funcione al 100 %.
//
// CÓMO AMPLIARLA: cuando una función nueva necesite una conexión, una clave, un dato del equipo o un ajuste,
// añade aquí su paso (en su área, o un área nueva). La pantalla /configuracion/puesta-en-marcha y el contador
// del menú se actualizan solos. Cada paso dice: qué es, para qué sirve, cómo saber si está hecho (con datos
// reales de la base de datos) y adónde ir para hacerlo.
import type { Conexion } from "@/marketing/embudos/datos";
import type { Agenda, Persona } from "@/ventas/logica";

/** Datos que se leen una vez para comprobar todos los pasos. */
export type DatosPM = {
  conexiones: Conexion[];
  equipo: Persona[];
  agendas: Agenda[];
  googleApp: boolean;
  /** Personas con llamadas próximas que NO se grabarán solas (falta permiso, Workspace o la API de Meet), con el motivo. */
  sinGrabar?: { equipo_id: string; motivo: string }[];
};
export type EstadoPaso = { ok: boolean; detalle?: string };
export type Paso = {
  id: string;
  titulo: string;
  /** Para qué sirve, en una frase. */
  porque: string;
  /** Pasos para hacerlo, cortos. */
  como?: string[];
  /** Opcional: no cuenta para el progreso. */
  opcional?: boolean;
  ir?: { t: string; href: string; externo?: boolean };
  comprobar: (d: DatosPM) => EstadoPaso;
};
export type Area = { id: string; titulo: string; pasos: Paso[] };

const conectada = (d: DatosPM, h: string): EstadoPaso => {
  const c = d.conexiones.find((x) => x.herramienta === h);
  return c?.estado === "ok" ? { ok: true, detalle: c.detalle } : { ok: false, detalle: c?.estado === "error" ? `Error: ${c.detalle}` : "Sin conectar" };
};
const closers = (d: DatosPM) => {
  const enAgendas = new Set(d.agendas.filter((a) => a.activo).flatMap((a) => a.miembros.map((m) => m.equipo_id)));
  return d.equipo.filter((p) => p.activo && enAgendas.has(p.id));
};
const faltan = (ps: Persona[]) => (ps.length ? { ok: false, detalle: `Faltan: ${ps.map((p) => p.nombre.split(" ")[0]).join(", ")}` } : { ok: true });

export const AREAS: Area[] = [
  {
    id: "calendarios", titulo: "📅 Calendarios y llamadas",
    pasos: [
      {
        id: "google_app", titulo: "App de Google de la empresa",
        porque: "Paso único. Permite que cada closer conecte su Google Calendar (ocupado/libre y llamadas con Meet).",
        ir: { t: "Configurar", href: "/ventas/conexiones" },
        comprobar: (d) => (d.googleApp ? { ok: true } : { ok: false, detalle: "Falta el ID de cliente y el secreto" }),
      },
      {
        id: "equipo_email", titulo: "Email de cada closer",
        porque: "Con ese email entra en la app con su usuario y ve «Mi agenda».",
        ir: { t: "Abrir Disponibilidad", href: "/ventas/equipo" },
        comprobar: (d) => faltan(closers(d).filter((p) => !p.email)),
      },
      {
        id: "equipo_usuario", titulo: "Cada closer ha entrado con su usuario",
        porque: "Así abre y cierra días desde el móvil y ve sus llamadas.",
        como: ["Añádelo en Configuración › Usuarios con el email que pusiste en Disponibilidad", "Le llega un email para poner su contraseña (o en team.fitmanpower.com/login pulsa «¿Primera vez u olvidaste tu contraseña?»)", "Al entrar verá «Mi agenda» directamente"],
        comprobar: (d) => faltan(closers(d).filter((p) => !p.user_id)),
      },
      {
        id: "equipo_horario", titulo: "Horario semanal de cada closer",
        porque: "Sin horario no se ofrecen horas suyas en los enlaces.",
        ir: { t: "Abrir Disponibilidad", href: "/ventas/equipo" },
        comprobar: (d) => faltan(closers(d).filter((p) => !Object.values(p.horario ?? {}).some((f) => f?.length))),
      },
      {
        id: "equipo_google", titulo: "Cada closer ha conectado su Google Calendar",
        porque: "La agenda esconde las horas en que está ocupado y crea la llamada en su calendario con Meet.",
        como: ["Lo hace cada uno desde «Mi agenda» › Conectar mi Google Calendar", "O envíale su enlace desde Calendarios › Configuración › Conexiones"],
        ir: { t: "Ver equipo", href: "/ventas/conexiones" },
        comprobar: (d) => faltan(closers(d).filter((p) => !p.google?.conectado)),
      },
      {
        id: "grabacion_google", titulo: "Grabación automática de las llamadas (Google Meet)",
        porque: "Cada llamada se graba y se transcribe sola; al acabar sale en CRM › Grabaciones con el resumen y la puntuación de la IA.",
        como: [
          "En Google Cloud (proyecto fitmanpower-app) habilita la «Google Meet REST API» y la «Google Drive API»",
          "En Google Auth Platform › Acceso a datos añade los permisos meetings.space.settings, meetings.space.readonly y drive.meet.readonly",
          "Las cuentas de los closers y coaches tienen que ser de Google Workspace con grabación (Business Standard o superior)",
          "Cada uno vuelve a iniciar sesión con Google en «Mi agenda» › Mis conexiones y acepta todas las casillas",
        ],
        ir: { t: "Ver grabaciones", href: "/llamadas" },
        comprobar: (d) => {
          const usanMeet = closers(d).filter((p) => (p.video?.proveedor ?? (p.google?.meet === false ? "ninguna" : "meet")) === "meet");
          const mal = usanMeet.filter((p) => !p.google?.conectado || d.sinGrabar?.some((x) => x.equipo_id === p.id));
          if (!mal.length) return { ok: true };
          const motivo = d.sinGrabar?.find((x) => mal.some((p) => p.id === x.equipo_id))?.motivo;
          return { ok: false, detalle: `No se grabarán las de: ${mal.map((p) => p.nombre.split(" ")[0]).join(", ")}${motivo ? ` · ${motivo}` : ""}` };
        },
      },
      {
        id: "equipo_gcal_calendarios", titulo: "Cada closer ha elegido sus calendarios de Google", opcional: true,
        porque: "En qué calendario salen sus llamadas y cuáles cuentan como ocupado (conflictos). Si comparten cuenta de Google, cada uno crea el suyo.",
        como: ["En «Mi agenda» o en Calendarios › Disponibilidad › Calendarios de Google", "Si pide «un permiso más», volver a conectar Google y marcar todas las casillas"],
        ir: { t: "Abrir Disponibilidad", href: "/ventas/equipo" },
        comprobar: (d) => faltan(closers(d).filter((p) => p.google?.conectado && !p.google?.conflictos?.length)),
      },
      {
        id: "agendas", titulo: "Calendarios activos con closers y formulario",
        porque: "Cada calendario necesita al menos un closer y su formulario de cualificación.",
        ir: { t: "Abrir calendarios", href: "/ventas/agendas" },
        comprobar: (d) => {
          const mal = d.agendas.filter((a) => a.activo && (!a.miembros.length || !a.formulario_id));
          return mal.length ? { ok: false, detalle: `Revisar: ${mal.map((a) => a.nombre).join(", ")}` } : { ok: true, detalle: `${d.agendas.filter((a) => a.activo).length} activos` };
        },
      },
      {
        id: "slack", titulo: "Avisos en Slack",
        porque: "Cada reserva llega al canal con el formulario completo, el origen y si hay que settear.",
        ir: { t: "Conectar Slack", href: "/configuracion/conexiones?h=slack" },
        comprobar: (d) => conectada(d, "slack"),
      },
      {
        id: "resend", titulo: "Emails al lead (Resend)",
        porque: "Email de confirmación al reservar y recordatorios antes de la llamada.",
        ir: { t: "Conectar Resend", href: "/configuracion/conexiones?h=resend" },
        comprobar: (d) => conectada(d, "resend"),
      },
      {
        id: "dominio", titulo: "Dominio agenda.fitmanpower.com", opcional: true,
        porque: "Para que los enlaces de reserva tengan una dirección propia. Mientras tanto funcionan en team.fitmanpower.com/r/…",
        como: ["Hostinger › Dominios › fitmanpower.com › DNS", "Añadir CNAME: nombre «agenda», destino 15911c04cf7e1c95.vercel-dns-017.com", "Avísame y lo activo en Vercel"],
        comprobar: () => ({ ok: false, detalle: "Pendiente" }),
      },
    ],
  },
  {
    id: "marketing", titulo: "📈 Marketing",
    pasos: [
      { id: "meta", titulo: "Meta (Instagram y anuncios)", porque: "Reels, stories, comentarios, DMs y gasto de anuncios.", ir: { t: "Abrir", href: "/configuracion/conexiones?h=meta" }, comprobar: (d) => conectada(d, "meta") },
      { id: "gemini", titulo: "Gemini (IA)", porque: "Es la IA principal: transcribe, resume, puntúa, ve los reels y lleva el asistente. Con facturación activada, para que no se corte.", ir: { t: "Abrir", href: "/configuracion/conexiones?h=gemini" }, comprobar: (d) => conectada(d, "gemini") },
      { id: "ghl", titulo: "GoHighLevel (registros de los embudos)", porque: "Cuenta los registros de cada edición con los envíos del formulario (integración privada de la subcuenta, no de la agencia, con permiso forms.readonly).",
        como: ["GHL › Settings › Private Integrations de la subcuenta Fitman Power", "Permisos de lectura: formularios (forms.readonly)", "Pega el token y el Location ID en Conexiones", "En cada embudo, Ajustes › Formulario de registro"],
        ir: { t: "Abrir", href: "/configuracion/conexiones?h=ghl" },
        comprobar: (d) => conectada(d, "ghl") },
      { id: "sendflow", titulo: "Sendflow (WhatsApp de webinars)", porque: "Entradas a los grupos de cada edición del webinar.", ir: { t: "Abrir", href: "/configuracion/conexiones?h=sendflow" }, comprobar: (d) => conectada(d, "sendflow") },
      { id: "ses", titulo: "Amazon SES (emails masivos)", porque: "Newsletters y secuencias de email a tus listas, con bajas, rebotes y subida gradual del volumen.",
        como: ["Crea la cuenta de Amazon y pega la clave en Emails › Ajustes", "Añade en Hostinger los registros DNS que te enseña esa pantalla", "Pide desde ahí a Amazon el permiso para enviar a cualquiera"],
        ir: { t: "Abrir", href: "/emails?v=ajustes" }, comprobar: (d) => conectada(d, "ses") },
      { id: "youtube", titulo: "YouTube", opcional: true, porque: "Retención de las clases del webinar.", ir: { t: "Abrir", href: "/configuracion/conexiones?h=youtube" }, comprobar: (d) => conectada(d, "youtube") },
    ],
  },
  {
    id: "formularios", titulo: "📝 Formularios",
    pasos: [
      { id: "groq", titulo: "Groq (reserva para transcribir)", opcional: true,
        porque: "Si Gemini se cae, transcribe las notas de voz y las grabaciones.",
        ir: { t: "Abrir", href: "/configuracion/conexiones?h=groq" }, comprobar: (d) => conectada(d, "groq") },
      { id: "claude", titulo: "Claude (asistente y roleplay)", opcional: true,
        porque: "Hace mejor el asistente y el roleplay. Sin ella los lleva Gemini.",
        ir: { t: "Abrir", href: "/configuracion/conexiones?h=anthropic" }, comprobar: (d) => conectada(d, "anthropic") },
    ],
  },
];

export function resumen(d: DatosPM) {
  const todos = AREAS.flatMap((a) => a.pasos.filter((p) => !p.opcional));
  const hechos = todos.filter((p) => p.comprobar(d).ok).length;
  return { hechos, total: todos.length };
}
