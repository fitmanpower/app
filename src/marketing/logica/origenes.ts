// Orígenes de Instagram: de dónde viene cada conversación (mkt_leads.fuente) y cómo cuenta en las métricas.
// La empresa los ajusta en Configuración → Orígenes de Instagram (mkt_empresas.perfil_cfg.origenes).
// Las reglas de detección (palabras, frases) las usa el script de conversaciones (mkt-conv-sync).

export type AjusteOrigen = { nombre?: string; cuenta?: boolean; perfil?: boolean };
export type Regalo = { k: string; frases: string[] };
export type OrigenesCfg = {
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
