// Atribución de reservas: decide A QUIÉN se atribuye la llamada (un setter, una IA concreta o repartida entre
// varios setters) según quién escribió en la conversación antes de reservar. No calcula comisiones: eso va en
// el apartado de comisiones del equipo. Las reglas son editables (mkt_atribucion_reglas) y cada calendario
// elige cuáles usa (mkt_agendas.atribucion_id).

export type MensajeAtrib = {
  at: string;
  /** Nombre del setter que lo escribió, «IA» si lo escribió el prompt de IA, null si no se sabe. */
  autor: string | null;
  /** Mensaje en un grupo (p. ej. el grupo de WhatsApp del webinar) y no en privado. */
  grupo?: boolean;
  /** Mensaje programado o automático (secuencias, respuestas automáticas). */
  automatico?: boolean;
  texto: string;
};

export type ReglasAtrib = {
  nombre: string;
  /** Días antes de la reserva que se miran. */
  ventana_dias: number;
  /** Qué mensajes cuentan. Lo que esté en false no cuenta. */
  cuentan: { grupo: boolean; automaticos: boolean };
  /** Cuánto tiene que participar un setter para que la llamada sea suya. */
  participa: {
    /** Mínimo de mensajes que no sean solo proponer o cerrar la llamada. */
    min_mensajes: number;
    /** true = solo cuentan los mensajes escritos ANTES de que se hiciera la propuesta (se mandara el enlace). */
    antes_propuesta: boolean;
  };
  /** Mensajes que solo proponen o cierran la llamada (enlace, horas, confirmar): no cuentan como participar. */
  cierre: { frases: string[]; enlace: boolean; max_caracteres: number };
  /** Si participan varios setters: repartida entre ellos o al que más escribió. */
  varios: "repartida" | "el_que_mas";
  /** Si no participa ningún setter: a la IA que escribió, o repartida entre unos setters (p. ej. webinar). */
  sin_setter: "ia" | "repartida";
  /** Setters entre los que se reparte cuando sin_setter = repartida. */
  setters: string[];
};

export type ResultadoAtrib = {
  /** setter = un setter; ia = una IA concreta; repartida = entre varios setters. */
  tipo: "setter" | "ia" | "repartida";
  /** A quién se atribuye (nombres de setters o de la IA). */
  a: string[];
  /** Setters que participaron lo suficiente. */
  participan: string[];
  porque: string[];
  /** Mensajes sin autor conocido (si hay, el resultado puede estar mal). */
  sin_autor: number;
  reglas: string;
  at: string;
};

export const FRASES_CIERRE = [
  "te paso el enlace", "aquí tienes el enlace", "te dejo el enlace", "elige la hora", "elige el hueco", "te va bien",
  "tengo hueco", "tengo huecos", "a las", "confirmado", "confirmada", "te confirmo", "reservado", "agendado", "agendada",
  "nos vemos", "perfecto", "genial",
];

export const REGLAS_GENERAL: ReglasAtrib = {
  nombre: "General", ventana_dias: 30, cuentan: { grupo: false, automaticos: false },
  participa: { min_mensajes: 1, antes_propuesta: false },
  cierre: { frases: FRASES_CIERRE, enlace: true, max_caracteres: 280 },
  varios: "repartida", sin_setter: "ia", setters: [],
};

export const REGLAS_WEBINAR: ReglasAtrib = { ...REGLAS_GENERAL, nombre: "Webinar", sin_setter: "repartida" };

const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** ¿Este mensaje solo cierra la agenda? Corto y con el enlace o una frase de cierre, sin otra pregunta. */
export function esCierre(texto: string, r: ReglasAtrib): boolean {
  const t = norm(texto.trim());
  if (!t) return true;
  if (t.length > r.cierre.max_caracteres) return false;
  const conEnlace = r.cierre.enlace && /https?:\/\/|\/r\/[\w-]+/.test(t);
  const conFrase = r.cierre.frases.some((f) => f.trim() && t.includes(norm(f.trim())));
  // Una pregunta que no va de horas o días es cualificar, no cerrar.
  const preguntas = t.split(/(?<=\?)/).filter((s) => s.includes("?"));
  const otraPregunta = preguntas.some((p) => !/hora|dia|hueco|manana|tarde|lunes|martes|miercoles|jueves|viernes|sabado|domingo|enlace|link|te va bien|puedes/.test(p));
  return (conEnlace || conFrase) && !otraPregunta;
}

/**
 * Atribuye una reserva mirando los mensajes anteriores a `reservada` dentro de la ventana.
 * La IA se identifica por el autor de sus mensajes (p. ej. «IA» o «IA · FitManPower»).
 */
export function atribuir(mensajes: MensajeAtrib[], reservada: string, r: ReglasAtrib): ResultadoAtrib {
  const fin = Date.parse(reservada), ini = fin - r.ventana_dias * 864e5;
  const porque: string[] = [];
  const antes = mensajes.filter((m) => { const t = Date.parse(m.at); return t <= fin && t >= ini; }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const validos = antes.filter((m) => (r.cuentan.grupo || !m.grupo) && (r.cuentan.automaticos || !m.automatico));
  const ignorados = antes.length - validos.length;
  if (ignorados) porque.push(`${ignorados} mensaje(s) de grupo o automáticos no cuentan`);
  const sinAutor = validos.filter((m) => !m.autor).length;
  if (sinAutor) porque.push(`${sinAutor} mensaje(s) sin autor conocido`);
  const esIA = (a: string | null) => !!a && /^IA\b/.test(a);

  // Momento de la propuesta: primer mensaje que propone o cierra la llamada (de quien sea).
  const propuesta = validos.find((m) => m.autor && esCierre(m.texto, r));
  const tProp = propuesta ? Date.parse(propuesta.at) : Infinity;
  if (r.participa.antes_propuesta && propuesta) porque.push(`La propuesta la hizo ${propuesta.autor} el ${propuesta.at.slice(0, 10)}: solo cuenta lo escrito antes`);

  const porSetter = new Map<string, { total: number; cuenta: number }>();
  for (const m of validos) {
    if (!m.autor || esIA(m.autor)) continue;
    const x = porSetter.get(m.autor) ?? { total: 0, cuenta: 0 };
    x.total++;
    if (!esCierre(m.texto, r) && (!r.participa.antes_propuesta || Date.parse(m.at) < tProp)) x.cuenta++;
    porSetter.set(m.autor, x);
  }
  const min = Math.max(1, r.participa.min_mensajes || 1);
  const participan = [...porSetter].filter(([, x]) => x.cuenta >= min).sort((a, b) => b[1].cuenta - a[1].cuenta).map(([s]) => s);
  for (const [s, x] of porSetter) if (x.cuenta < min) porque.push(x.cuenta ? `${s} escribió ${x.cuenta} mensaje(s) que cuentan (hacen falta ${min})` : `${s} solo propuso o cerró la llamada`);

  const base = { participan, sin_autor: sinAutor, reglas: r.nombre, at: new Date().toISOString() };
  if (participan.length === 1 || (participan.length > 1 && r.varios === "el_que_mas")) {
    porque.push(participan.length === 1 ? `${participan[0]} participó en la conversación` : `Participaron ${participan.join(" y ")}: se atribuye al que más escribió`);
    return { ...base, tipo: "setter", a: [participan[0]], porque };
  }
  if (participan.length > 1) {
    porque.push(`Participaron ${participan.join(" y ")}: repartida`);
    return { ...base, tipo: "repartida", a: participan, porque };
  }
  porque.push("Ningún setter participó lo suficiente");
  if (r.sin_setter === "repartida") {
    const todos = r.setters.filter(Boolean);
    if (!todos.length) { porque.push("No hay setters elegidos para repartir"); return { ...base, tipo: "repartida", a: [], porque }; }
    porque.push(`Repartida entre ${todos.join(", ")}`);
    return { ...base, tipo: "repartida", a: todos, porque };
  }
  const ias = [...new Set(validos.filter((m) => esIA(m.autor)).map((m) => m.autor!))];
  const ia = ias.at(-1) ?? "IA";
  porque.push(ias.length ? `Escribió ${ias.join(", ")}` : "No hay mensajes de IA: se atribuye a la IA por defecto");
  return { ...base, tipo: "ia", a: [ia], porque };
}

/** Rellena lo que falte con los valores por defecto (reglas guardadas antiguas o a medias). */
export function reglasCompletas(x: Partial<ReglasAtrib> & { reparto_ia?: string } | null | undefined): ReglasAtrib {
  const d = REGLAS_GENERAL, o = x ?? {};
  return {
    ...d, ...o,
    cuentan: { ...d.cuentan, ...(o.cuentan ?? {}) },
    participa: { ...d.participa, ...(o.participa ?? {}) },
    cierre: { ...d.cierre, ...(o.cierre ?? {}) },
    varios: o.varios ?? d.varios,
    // Reglas antiguas: «repartir la IA entre todos» = repartida.
    sin_setter: o.sin_setter ?? (o.reparto_ia === "todos" ? "repartida" : "ia"),
    setters: Array.isArray(o.setters) ? o.setters : d.setters,
  };
}
