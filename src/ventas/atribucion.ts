// Atribución de reservas: decide si una llamada la agendó la IA o un setter (y cuál) según quién escribió
// en la conversación antes de reservar, y cuánto cobra cada uno. Las reglas son editables (tabla
// mkt_atribucion_reglas) y cada calendario elige qué reglas usa (mkt_agendas.atribucion_id).
// Por defecto siguen las reglas de comisión de setters del 16/12/2026 (General y Webinar).

/** Un mensaje enviado por nosotros en la conversación del lead. */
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
  /** Qué cuenta como participar. Lo que esté en false no cuenta. */
  cuentan: { grupo: boolean; automaticos: boolean };
  /** Mensajes que solo cierran la agenda (enviar el enlace, ofrecer horas, confirmar): no cuentan como participar. */
  cierre: { frases: string[]; enlace: boolean; max_caracteres: number };
  /** Reserva de IA: al dueño del prompt de esa conversación o repartida entre todos los setters. */
  reparto_ia: "dueno_prompt" | "todos";
  importes: { ia: number; humano_uno: number; humano_varios: number };
  /** Redondeo de importes (múltiplos de este número). */
  redondeo: number;
  /** Dueño de cada prompt de IA (p. ej. CLD → setter X). */
  prompts: { nombre: string; setter: string }[];
  /** Setters entre los que se reparte la IA cuando reparto_ia = todos. */
  setters: string[];
};

export type ResultadoAtrib = {
  tipo: "ia" | "humano";
  /** Setters que cobran y cuánto. */
  pagos: { setter: string; importe: number }[];
  /** Setters que escribieron más que cerrar la agenda. */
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
  cierre: { frases: FRASES_CIERRE, enlace: true, max_caracteres: 280 },
  reparto_ia: "dueno_prompt", importes: { ia: 30, humano_uno: 95, humano_varios: 50 }, redondeo: 5,
  prompts: [{ nombre: "CLD", setter: "" }, { nombre: "FITMAN", setter: "" }], setters: [],
};

export const REGLAS_WEBINAR: ReglasAtrib = { ...REGLAS_GENERAL, nombre: "Webinar", reparto_ia: "todos" };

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

const redondear = (n: number, paso: number) => (paso > 0 ? Math.round(n / paso) * paso : Math.round(n * 100) / 100);

/**
 * Atribuye una reserva. `prompt` = nombre del prompt de IA que llevaba la conversación (para el dueño).
 * Solo mira los mensajes anteriores a `reservada` dentro de la ventana.
 */
export function atribuir(mensajes: MensajeAtrib[], reservada: string, r: ReglasAtrib, prompt?: string | null): ResultadoAtrib {
  const fin = Date.parse(reservada), ini = fin - r.ventana_dias * 864e5;
  const porque: string[] = [];
  const antes = mensajes.filter((m) => { const t = Date.parse(m.at); return t <= fin && t >= ini; });
  const validos = antes.filter((m) => (r.cuentan.grupo || !m.grupo) && (r.cuentan.automaticos || !m.automatico));
  const ignorados = antes.length - validos.length;
  if (ignorados) porque.push(`${ignorados} mensaje(s) de grupo o automáticos no cuentan`);
  const sinAutor = validos.filter((m) => !m.autor).length;
  if (sinAutor) porque.push(`${sinAutor} mensaje(s) sin autor conocido`);

  const porSetter = new Map<string, { total: number; mas: number }>();
  for (const m of validos) {
    if (!m.autor || m.autor === "IA") continue;
    const x = porSetter.get(m.autor) ?? { total: 0, mas: 0 };
    x.total++; if (!esCierre(m.texto, r)) x.mas++;
    porSetter.set(m.autor, x);
  }
  const participan = [...porSetter].filter(([, x]) => x.mas > 0).map(([s]) => s);
  for (const [s, x] of porSetter) if (!x.mas) porque.push(`${s} solo cerró la agenda (${x.total} mensaje(s))`);

  const base = { participan, sin_autor: sinAutor, reglas: r.nombre, at: new Date().toISOString() };
  if (participan.length === 1) {
    porque.push(`${participan[0]} escribió más que cerrar la agenda`);
    return { ...base, tipo: "humano", pagos: [{ setter: participan[0], importe: redondear(r.importes.humano_uno, r.redondeo) }], porque };
  }
  if (participan.length > 1) {
    porque.push(`${participan.join(" y ")} escribieron más que cerrar la agenda`);
    return { ...base, tipo: "humano", pagos: participan.map((s) => ({ setter: s, importe: redondear(r.importes.humano_varios, r.redondeo) })), porque };
  }
  porque.push("Ningún setter escribió más que cerrar la agenda: reserva de IA");
  if (r.reparto_ia === "todos") {
    const todos = r.setters.filter(Boolean);
    if (!todos.length) { porque.push("No hay setters para repartir la IA"); return { ...base, tipo: "ia", pagos: [], porque }; }
    const cada = redondear(r.importes.ia / todos.length, r.redondeo);
    porque.push(`IA repartida entre ${todos.length} setter(s)`);
    return { ...base, tipo: "ia", pagos: todos.map((s) => ({ setter: s, importe: cada })), porque };
  }
  const dueno = r.prompts.find((p) => prompt && norm(p.nombre) === norm(prompt))?.setter;
  if (!dueno) { porque.push(prompt ? `El prompt «${prompt}» no tiene dueño` : "No se sabe qué prompt llevaba la conversación"); return { ...base, tipo: "ia", pagos: [], porque }; }
  porque.push(`Prompt «${prompt}» de ${dueno}`);
  return { ...base, tipo: "ia", pagos: [{ setter: dueno, importe: redondear(r.importes.ia, r.redondeo) }], porque };
}

/** Rellena lo que falte con los valores por defecto (reglas guardadas antiguas o a medias). */
export function reglasCompletas(x: Partial<ReglasAtrib> | null | undefined): ReglasAtrib {
  const d = REGLAS_GENERAL, o = x ?? {};
  return {
    ...d, ...o,
    cuentan: { ...d.cuentan, ...(o.cuentan ?? {}) },
    cierre: { ...d.cierre, ...(o.cierre ?? {}) },
    importes: { ...d.importes, ...(o.importes ?? {}) },
    prompts: Array.isArray(o.prompts) ? o.prompts : d.prompts,
    setters: Array.isArray(o.setters) ? o.setters : d.setters,
  };
}
