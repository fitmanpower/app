// Orígenes de leads en 3 niveles (Carlos, 18-dic):
//   1. Sistema de captación (Instagram, Webinar, VSL…): mkt_leads.captacion / mkt_personas.captacion. Es lo único que llevan los calendarios.
//   2. Subsistema (solo Instagram: DM info, Inbound reel…): mkt_leads.subsistema / mkt_personas.subsistema.
//   3. CTA (palabra clave, mkt_leads.subtipo) y contenido concreto (reel o story, mkt_leads.contenido_id).
// Además, mkt_leads.fuente guarda la ZONA del perfil (dm, reels, destacadas, anclados…) que usa la réplica del Perfil.
// Todo se ajusta en Configuración → Orígenes de leads (mkt_empresas.perfil_cfg.origenes) y lo aplica el script
// de conversaciones (mkt-conv-sync), que lee las mismas reglas.

export type AjusteOrigen = { nombre?: string; cuenta?: boolean; perfil?: boolean };
export type Regalo = { k: string; frases: string[] };
export type Sistema = {
  k: string; nombre: string; icono: string; activo?: boolean;
  /** Frases del primer mensaje (DM o WhatsApp) que delatan este sistema («Vengo de Facebook»). */
  frases?: string[];
  /** Texto que aparece en utm_source / utm_campaign / origen del enlace con el que reserva o se registra. */
  utm?: string[];
  /** Cómo llega, explicado (solo para leer). */
  como?: string;
};
export type Subsistema = {
  k: string; nombre: string; icono: string; como: string;
  /** Sistema al que pertenece (de serie, Instagram). Los propios pueden ser de cualquiera (p. ej. tipos de Meteórico). */
  sistema?: string;
  /** Cuenta como conversación de captación (la Bienvenida no). */
  cuenta: boolean;
  /** Regla que se puede ajustar en su tarjeta. */
  regla?: "inbound" | "regalos" | "bienvenida" | "dmInfo" | "destacadas" | "palabras";
  /** Subsistema creado por la empresa: se detecta por sus palabras clave (conversaciones de Instagram)
   *  o por el texto de su enlace (utm…) al reservar en un calendario de su sistema. */
  propio?: boolean; palabras?: string[]; utm?: string[];
};
export type AjusteSub = { nombre?: string; cuenta?: boolean };
export type OrigenesCfg = {
  /** Nivel 1. Si no está, los de serie. */
  sistemas?: Sistema[];
  /** Nivel 2 (Instagram): ajustes de los de serie y subsistemas propios. */
  subs?: Record<string, AjusteSub>;
  subsPropios?: Subsistema[];
  /** (antiguo) ajustes por zona del perfil. */
  ajustes?: Record<string, AjusteOrigen>;
  /** Palabras clave de reels que piden info del programa (CAMBIO, QUIERO…). */
  inbound?: string[];
  /** Regalos (lead magnets) y las palabras o frases que los identifican. */
  regalos?: Regalo[];
  /** Frases de nuestro mensaje de bienvenida (se suman a las de serie). */
  bienvenida?: string[];
  /** Frases con las que la persona pide info por DM (se suman a «acabo de conocerte»). */
  dmInfo?: string[];
  /** Horas desde que se publicó una story para que una respuesta cuente como destacada. */
  destacadasHoras?: number;
};

export type Origen = {
  k: string; nombre: string; icono: string;
  /** Cómo lo detecta la app, en palabras sencillas. */
  como: string;
  /** Valores de serie. cuenta = cuenta como conversación de captación; perfil = suma en «conversaciones del perfil». */
  cuenta: boolean; perfil: boolean;
  /** Regla que se puede ajustar en su tarjeta. */
  regla?: "inbound" | "bienvenida" | "dmInfo" | "destacadas" | "anclados" | "enlace";
  /** Se calcula en la app a partir de otro origen guardado (anclados sale de reels). */
  derivado?: string;
};

// Definiciones de Carlos (14-dic): el origen lo marca CÓMO EMPIEZA la conversación. Webinar/reto queda fuera del setting.
export const ORIGENES: Origen[] = [
  { k: "reels", nombre: "Reel", icono: "🎬", cuenta: true, perfil: false, regla: "inbound",
    como: "Inbound: escribe o comenta una palabra de información (CAMBIO, YO, QUIERO, TRANSFORMACIÓN…) en un reel o por DM, o pide información o ayuda sin palabra clave tras un comentario. Lead magnet: palabra de un regalo en un reel o por DM (no en una story); se guardan todos los regalos que pida." },
  { k: "anclados", nombre: "Reel anclado", icono: "📌", cuenta: true, perfil: true, regla: "anclados", derivado: "reels",
    como: "Lo mismo que Reel, pero la persona comentó en uno de los reels anclados del perfil." },
  { k: "dm", nombre: "DM info", icono: "✉️", cuenta: true, perfil: true, regla: "dmInfo",
    como: "DM privado en texto libre pidiendo información del programa sin ninguna palabra clave («Acabo de conocerte…», precio, cómo funciona…)." },
  { k: "destacadas", nombre: "Destacadas", icono: "⭐", cuenta: true, perfil: true, regla: "destacadas",
    como: "Responde con palabra de información o de regalo a una story publicada hace más de las horas indicadas (la vio en una destacada)." },
  { k: "stories", nombre: "Stories", icono: "⭕", cuenta: true, perfil: false,
    como: "Responde a una story del día con su palabra clave: de información (Inbound stories) o de regalo (Lead magnet stories). Una respuesta sin palabra ni petición es Bienvenida." },
  { k: "boton", nombre: "Botón info", icono: "ℹ️", cuenta: true, perfil: false,
    como: "Toca el botón ℹ️ INFO de una story. Cuenta el toque, no los mensajes automáticos de después." },
  { k: "enlace", nombre: "Enlace de la bio", icono: "🔗", cuenta: true, perfil: true, regla: "enlace",
    como: "WhatsApp landing: entra por el enlace de la bio a la web y escribe «He visto tu web y me gustaría que me informaras sobre el programa»." },
  { k: "bienvenida", nombre: "Bienvenida", icono: "👋", cuenta: false, perfil: false, regla: "bienvenida",
    como: "La empezamos nosotros sin que haya escrito ni comentado (gracias por seguirme…). Si en los 7 días siguientes pide info o un regalo, sigue siendo Bienvenida; si pasan más, es una conversación nueva. Un comentario o DM sin palabra clave que no pide información ni ayuda también cuenta como Bienvenida." },
  { k: "otros", nombre: "Revisar", icono: "❔", cuenta: true, perfil: false,
    como: "No encaja con seguridad en ninguna regla. Revisa los ejemplos y añade palabras o frases." },
];

/** Palabras y frases de serie (las mismas que usa el script si no se cambian). */
export const INBOUND_SERIE = ["CAMBIO", "QUIERO", "YO", "TRANSFORMACIÓN", "PRIORIDAD", "LISTA"];
export const REGALOS_SERIE: Regalo[] = [
  { k: "megaguia", frases: ["megagu", "mega guía", "mega guia"] },
  { k: "entrenamiento", frases: ["entrenamiento", "guía para saber cómo hacer ejercicio", "enfocar el ejercicio", "guia entrenamiento"] },
  { k: "descubre", frases: ["8 errores", "descubre", "comes sano", "comas sano"] },
  { k: "laura", frases: ["laura", "menú y todo el proceso", "menu y todo el proceso", "primeros 9 kilos"] },
  { k: "firmeza", frases: ["firmeza"] }, { k: "libertad", frases: ["libertad"] },
  { k: "antiansiedad", frases: ["antiansiedad", "anti ansiedad"] }, { k: "antifracaso", frases: ["antifracaso", "anti fracaso"] },
  { k: "calculadora", frases: ["calculadora"] }, { k: "chip", frases: ["cambio de chip", "chip"] }, { k: "planazo", frases: ["planazo"] },
  { k: "rebote", frases: ["rebote"] }, { k: "reseteo", frases: ["reseteo"] }, { k: "saciedad", frases: ["saciedad", "saciarte"] },
  { k: "trampa", frases: ["trampa"] }, { k: "metabolismo", frases: ["metabolismo"] },
];
export const BIENVENIDA_SERIE = ["gracias por seguirme", "bienvenida al perfil", "darte la bienvenida", "me gusta hablar con mis seguidores"];
export const DM_SERIE = ["acabo de conocerte"];
export const DESTACADAS_HORAS = 24;

/** Origen con los ajustes de la empresa aplicados. */
export function origenDe(cfg: OrigenesCfg | undefined, k: string): Origen {
  const o = ORIGENES.find((x) => x.k === k) ?? { k, nombre: k.charAt(0).toUpperCase() + k.slice(1), icono: "❔", como: "", cuenta: true, perfil: false };
  const a = cfg?.ajustes?.[k] ?? {};
  return { ...o, nombre: a.nombre?.trim() || o.nombre, cuenta: a.cuenta ?? o.cuenta, perfil: (a.cuenta ?? o.cuenta) && (a.perfil ?? o.perfil) };
}

/** Orígenes que suman en «conversaciones iniciadas» del Perfil. */
export const origenesPerfil = (cfg?: OrigenesCfg) => ORIGENES.map((o) => origenDe(cfg, o.k)).filter((o) => o.perfil).map((o) => o.k);
/** Orígenes guardados que NO cuentan como captación (no se leen para las métricas). */
export const origenesFuera = (cfg?: OrigenesCfg) => ORIGENES.filter((o) => !o.derivado && !origenDe(cfg, o.k).cuenta).map((o) => o.k);
/** Filtro «not in» de Supabase para una lista de orígenes. */
export const listaIn = (ks: string[]) => `(${ks.join(",")})`;

// Nombres visibles en toda la app (CRM, Contenidos…). Se rellenan al cargar la configuración.
const nombres = new Map<string, string>();
export function aplicarNombres(cfg?: OrigenesCfg) {
  nombres.clear();
  for (const o of ORIGENES) nombres.set(o.k, origenDe(cfg, o.k).nombre);
}
aplicarNombres();
export const nombreOrigen = (k: string | null) => (k ? nombres.get(k) ?? k.charAt(0).toUpperCase() + k.slice(1) : "—");

// ---------------- Nivel 1: sistemas de captación ----------------
export const SISTEMAS_SERIE: Sistema[] = [
  { k: "instagram", nombre: "Instagram", icono: "📸", como: "Conversaciones de Instagram (DM, reels, stories, bienvenida) y WhatsApp desde la web de la bio." },
  { k: "webinar", nombre: "Webinar", icono: "🎓", frases: ["curso gratuito"], utm: ["webinar"], como: "Escribe «11», «RETO», «Clase 1» o pide el curso gratuito, o reserva en un calendario de Webinar. No cuenta en el setting." },
  { k: "vsl", nombre: "VSL", icono: "🎬", utm: ["vsl"], como: "Reserva desde la página de vídeo de ventas o un calendario de VSL." },
  { k: "quiz", nombre: "Quiz funnel", icono: "❓", utm: ["quiz"], como: "Llega desde el quiz." },
  { k: "meteorico", nombre: "Meteórico", icono: "☄️", utm: ["meteorico", "meteórico"], como: "Llega desde el embudo Meteórico." },
  { k: "facebook", nombre: "Facebook", icono: "📘", frases: ["vengo de facebook"], utm: ["facebook", "fb"], como: "WhatsApp «Vengo de Facebook» o enlace de Facebook." },
  { k: "tiktok", nombre: "TikTok", icono: "🎵", frases: ["vengo de tiktok", "te vi en tiktok", "te he visto en tiktok"], utm: ["tiktok"], como: "Dice que viene de TikTok o llega por un enlace de TikTok." },
  { k: "youtube", nombre: "YouTube", icono: "▶️", frases: ["vengo de youtube", "te vi en youtube", "te he visto en youtube"], utm: ["youtube"], como: "Dice que viene de YouTube o llega por un enlace de YouTube." },
  { k: "podcast", nombre: "Podcast", icono: "🎙️", frases: ["tu podcast", "el podcast"], utm: ["podcast"], como: "Dice que viene del podcast o llega por su enlace." },
  { k: "email", nombre: "Email", icono: "📧", frases: ["he leído tu email", "he leido tu email"], utm: ["email", "newsletter"], como: "WhatsApp «He leído tu email y quiero información»." },
  { k: "referidos", nombre: "Referidos", icono: "🤝", frases: ["me ha recomendado", "me recomendó", "me ha hablado de ti"], utm: ["referido"], como: "Le ha recomendado otra persona." },
];
/** Tipos de calendario: solo los de Leads llevan sistema de captación y cuentan en las métricas. */
/** Tipos de calendario (mkt_agendas.tipo). Solo «leads» (venta) lleva sistema de captación y cuenta en las métricas de ventas. */
export const TIPOS_CALENDARIO = [
  { k: "leads", t: "Venta (leads)", d: "Llamadas de venta con leads. Llevan sistema de captación y cuentan en las métricas de ventas." },
  { k: "equipo", t: "Reunión de equipo", d: "Reuniones internas (setters, closers…). En Personal elige quién va; con «Colectiva» salen solo las horas en que estáis libres todos." },
  { k: "contratacion", t: "Contratación", d: "Entrevistas a candidatos. Elige el formulario de preselección: la reserva se une a la respuesta del candidato (por email o teléfono)." },
  { k: "clientes", t: "Clientes", d: "Llamadas con clientes (seguimiento, revisiones…)." },
  { k: "otro", t: "Otro", d: "Cualquier otra cosa." },
];
export const sistemasDe = (cfg?: OrigenesCfg) => (cfg?.sistemas?.length ? cfg.sistemas : SISTEMAS_SERIE);
export const sistemaDe = (cfg: OrigenesCfg | undefined, k: string | null) =>
  sistemasDe(cfg).find((x) => x.k === k) ?? SISTEMAS_SERIE.find((x) => x.k === k) ?? (k ? { k, nombre: NOMBRES_ANTIGUOS[k] ?? k, icono: "❔" } : null);
/** Valores de calendarios anteriores a los 3 niveles. */
const NOMBRES_ANTIGUOS: Record<string, string> = { organico: "Orgánico", oferta: "La última bala", diabetes: "Cómete la Diabetes", otra: "Sin agrupar" };

// ---------------- Nivel 2: subsistemas (de serie, los de Instagram) ----------------
export const SUBS_SERIE: Subsistema[] = [
  { k: "dm_info", nombre: "DM info", icono: "✉️", cuenta: true, regla: "dmInfo",
    como: "Nos escribe un privado en texto libre pidiendo información del programa, sin palabra clave («Acabo de conocerte…», precio, cómo funciona…)." },
  { k: "inbound_reel", nombre: "Inbound reel", icono: "🎬", cuenta: true, regla: "inbound",
    como: "Comenta o escribe una palabra clave de información (CAMBIO, YO…) en un reel o por DM, o pide información o ayuda sin palabra clave." },
  { k: "inbound_stories", nombre: "Inbound stories", icono: "⭕", cuenta: true, regla: "destacadas",
    como: "Responde a una story con la palabra clave de información de esa story." },
  { k: "lm_stories", nombre: "Lead magnet stories", icono: "🎁", cuenta: true, regla: "regalos",
    como: "Responde a una story con la palabra clave de un regalo. Lleva el CTA y la story asociados." },
  { k: "lm_reel", nombre: "Lead magnet reel", icono: "🎁", cuenta: true, regla: "regalos",
    como: "Comenta o escribe la palabra clave de un regalo en un reel o por DM (no en una story). Se guardan todos los regalos que pida." },
  { k: "boton", nombre: "Botón info", icono: "ℹ️", cuenta: true,
    como: "Toca el botón ℹ️ INFO de una story. Cuenta el toque, no los mensajes automáticos de después." },
  { k: "wa_landing", nombre: "WhatsApp landing", icono: "🔗", cuenta: true,
    como: "Desde Instagram entra a la landing de la bio y nos escribe por WhatsApp («He visto tu web y me gustaría que me informaras…»)." },
  { k: "bienvenida", nombre: "Bienvenida", icono: "👋", cuenta: false, regla: "bienvenida",
    como: "Nos sigue y le mandamos el primer mensaje de bienvenida. Si en 7 días pide info o un regalo, sigue siendo Bienvenida; si pasan más, es una conversación nueva. Un comentario o DM sin palabra clave que no pide info ni ayuda también cuenta aquí." },
  { k: "revisar", nombre: "Revisar", icono: "❔", cuenta: true,
    como: "No encaja con seguridad en ninguna regla: revisa los ejemplos y añade palabras o frases." },
];
export function subsDe(cfg?: OrigenesCfg): Subsistema[] {
  const base = SUBS_SERIE.map((s) => { const a = cfg?.subs?.[s.k] ?? {}; return { ...s, sistema: "instagram", nombre: a.nombre?.trim() || s.nombre, cuenta: a.cuenta ?? s.cuenta }; });
  const propios = (cfg?.subsPropios ?? []).map((s) => { const a = cfg?.subs?.[s.k] ?? {}; return { ...s, sistema: s.sistema || "instagram", propio: true, regla: "palabras" as const, cuenta: a.cuenta ?? s.cuenta ?? true }; });
  const i = base.findIndex((s) => s.k === "bienvenida");
  return [...base.slice(0, i), ...propios, ...base.slice(i)];
}
export const subDe = (cfg: OrigenesCfg | undefined, k: string | null) => (k ? subsDe(cfg).find((s) => s.k === k) ?? null : null);
/** Subsistemas que no cuentan como captación (de serie, Bienvenida). */
export const subsFuera = (cfg?: OrigenesCfg) => subsDe(cfg).filter((s) => !s.cuenta).map((s) => s.k);
/** Filtro de Supabase (.or) para leer solo los leads que cuentan. */
export const filtroCuenta = (cfg?: OrigenesCfg) => { const f = subsFuera(cfg); return f.length ? `subsistema.is.null,subsistema.not.in.(${f.join(",")})` : "subsistema.is.null,subsistema.not.is.null"; };

/** «Instagram › Inbound reel › CAMBIO» para una persona o lead. */
export function origenTxt(cfg: OrigenesCfg | undefined, captacion: string | null, subsistema: string | null, cta?: string | null) {
  const s = sistemaDe(cfg, captacion), sb = subDe(cfg, subsistema);
  return [s?.nombre, sb?.nombre, cta || null].filter(Boolean).join(" › ") || "—";
}

let cfgActual: OrigenesCfg | undefined;
const aplicarNombresZonas = aplicarNombres;
/** Guarda la configuración en uso para los textos de toda la app (CRM, Calendarios…). */
export function usarOrigenes(cfg?: OrigenesCfg) { cfgActual = cfg; aplicarNombresZonas(cfg); }
export const origenesActuales = () => cfgActual;
