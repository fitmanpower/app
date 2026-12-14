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

export const ORIGENES: Origen[] = [
  { k: "reels", nombre: "Reel", icono: "🎬", cuenta: true, perfil: false, regla: "inbound",
    como: "Escribe o comenta la palabra clave de un reel (CAMBIO, QUIERO…) o la de un regalo. Se asigna al reel más reciente con esa palabra." },
  { k: "anclados", nombre: "Reel anclado", icono: "📌", cuenta: true, perfil: true, regla: "anclados", derivado: "reels",
    como: "Persona que comentó en uno de los reels anclados del perfil (entre 3 días antes y 1 hora después de escribir)." },
  { k: "dm", nombre: "DM info", icono: "✉️", cuenta: true, perfil: true, regla: "dmInfo",
    como: "Escribe por DM sin palabra clave pidiendo información del programa («Acabo de conocerte…», info, precio, cómo funciona…)." },
  { k: "destacadas", nombre: "Destacadas", icono: "⭐", cuenta: true, perfil: true, regla: "destacadas",
    como: "Responde a una story publicada hace más de las horas indicadas: la ha visto en una historia destacada." },
  { k: "stories", nombre: "Stories", icono: "⭕", cuenta: true, perfil: false,
    como: "Responde a una story del día (o a un anuncio en stories) o pide el regalo de una story." },
  { k: "boton", nombre: "Botón info", icono: "ℹ️", cuenta: true, perfil: false,
    como: "Pulsa el botón ℹ️ INFO de una story: llega la respuesta automática del botón." },
  { k: "enlace", nombre: "Enlace de la bio", icono: "🔗", cuenta: true, perfil: true, regla: "enlace",
    como: "Entra por el enlace de la bio a la web y escribe por WhatsApp con «He visto tu web»." },
  { k: "comentarios", nombre: "Respuesta a comentario", icono: "💬", cuenta: true, perfil: false,
    como: "Abrimos nosotros la conversación respondiendo a algo que comentó (sin palabra clave)." },
  { k: "bienvenida", nombre: "Bienvenida", icono: "👋", cuenta: false, perfil: false, regla: "bienvenida",
    como: "Abrimos nosotros dando las gracias por seguirnos. Si en menos de 7 días pide info o un regalo, sigue contando como Bienvenida." },
  { k: "otros", nombre: "Otros", icono: "❔", cuenta: true, perfil: false,
    como: "Conversaciones que no encajan en ningún origen. Si ves muchas, revisa los ejemplos y añade palabras o frases." },
];

/** Palabras y frases de serie (las mismas que usa el script si no se cambian). */
export const INBOUND_SERIE = ["CAMBIO", "QUIERO", "YO", "TRANSFORMACIÓN"];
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
