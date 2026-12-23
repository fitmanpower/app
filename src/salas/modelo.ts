// Salas de clases: tipos y cálculo de qué se ve en cada segundo (sin React ni base de datos).

export type Modo = "directo" | "video" | "mixto";
export type PedirNombre = "chat" | "entrada";
export type TipoCue = "qa" | "ia" | "equipo" | "boton" | "encuesta" | "aviso" | "anterior" | "frecuente";

/** Una acción programada en el segundo s de la clase. dur = segundos en pantalla (o abierto, en botones y encuestas; 0 = hasta el final). */
export type Cue = {
  id: string; s: number; dur: number; tipo: TipoCue; nombre?: string; texto: string;
  /** Para «qa»: tema o palabras clave para buscar una pregunta parecida en el chat real. */
  tema?: string;
  /** Para «qa»: segundos hacia atrás en los que buscar preguntas reales (por defecto 900 = 15 min). */
  ventana_s?: number;
  /** Solo «anterior»: de qué edición es la pregunta. */
  origen?: string;
  url?: string; opciones?: string[]; pantalla?: boolean;
  /** Fecha en la que no sale: aquella en la que se hizo la pregunta (allí ya está en el chat). */
  no_en?: string;
};

export type AjustesIA = {
  activa?: boolean;
  /** true = responde sola a las preguntas del chat; false = solo sugiere respuestas en el panel Dirigir. */
  auto?: boolean;
  /** Nombre con el que firma la IA (por defecto "Carlos"). */
  nombre?: string;
  /** Contexto de la clase, programa FitManpower, objeciones y datos clave. */
  contexto?: string;
  /** Instrucciones opcionales de tono/estilo. */
  tono?: string;
};

export type RitmoParticipantes = "suave" | "medio" | "animado";

export type MomentoParticipantesIA = {
  id: string;
  /** Segundo de inicio del tramo (p. ej. 0 = min 0). */
  desde_s: number;
  /** Segundo de fin del tramo (opcional; si falta o <= desde_s, dura 3 min). */
  hasta_s?: number;
  /** Qué tipo de mensajes poner en este tramo (p. ej. "Saludar y decir desde qué ciudad se conectan"). */
  indicacion: string;
  /** Mensajes puntuales a lanzar en este tramo (0 = solo guiar respuestas cuando escriba gente real; 1-5 = lanzar esa cantidad). */
  cantidad?: number;
};

export type AjustesParticipantesIA = {
  activa?: boolean;
  /** Intensidad reactiva cuando escriben oyentes reales: suave, medio o animado (activo). */
  ritmo?: RitmoParticipantes;
  /** Si true (por defecto), participa y responde de forma natural cuando escriben oyentes reales. */
  responder_oyentes?: boolean;
  /** Indicación general opcional sobre el tipo de mensajes al participar con la gente real. */
  indicacion?: string;
  /** Momentos concretos (minuto/tramo + qué tipo de mensajes poner + mensajes puntuales opcionales). */
  momentos?: MomentoParticipantesIA[];
  /** Lista opcional de nombres realistas; si está vacía usa NOMBRES_IA. */
  nombres?: string[];
};

export type AjustesReplay = {
  activo?: boolean;
  /** Fecha límite ISO opcional; si se deja vacío, disponible sin límite. */
  hasta?: string;
  /** Enlace opcional de la grabación; si se deja vacío, usa sala.video o sesion.directo. */
  video?: string;
};

export type Ajustes = {
  titulo?: string; bienvenida?: string; equipo?: string;
  /** Imagen de la espera (copia nuestra, sin el id del vídeo). */
  miniatura?: string;
  /** De dónde sale: el id del vídeo de YouTube, «propia» (subida a mano) o «quitada». */
  miniatura_de?: string;
  /** Cuándo pedir el nombre a la oyente: al escribir su primer mensaje en el chat o al entrar a la sala. */
  pedir_nombre?: PedirNombre;
  pedir_email?: boolean;
  fin_texto?: string; fin_boton?: string; fin_url?: string;
  ia_carlos?: AjustesIA;
  ia_participantes?: AjustesParticipantesIA;
  replay?: AjustesReplay;
};

export type QaResuelto = {
  modo: "real" | "ia";
  mensaje_id?: number;
  nombre: string;
  texto: string;
  resuelto_at?: string;
};

export type EnPantalla = { id: string; tipo: "chat" | TipoCue; nombre?: string; texto: string; origen?: string; desde?: string };
export type SesionPublica = {
  id: string; nombre: string; modo: Modo;
  /** null = la clase aún no tiene fecha: se entra y se chatea igual. */
  empieza: string | null; fin: string | null; directo_desde: string | null; terminada_at: string | null;
  duracion_s: number | null; ajustes: Ajustes; guion: Cue[]; lanzados: Record<string, number>; en_pantalla: EnPantalla | null;
  qa_resueltos?: Record<string, QaResuelto>;
  ia_pausada?: boolean;
  video: string | null; directo: string | null;
};
export type Mensaje = { id: number; n: string; t: string; e: boolean; o?: boolean; a: string };

export const TIPOS: Record<TipoCue, { ico: string; t: string; d: string; principal?: boolean }> = {
  qa: { ico: "❓", t: "Pregunta Q&A", d: "Si una asistente preguntó algo parecido, pincha su mensaje; si no, la hace una usuaria IA y la pincha", principal: true },
  ia: { ico: "💬", t: "Chat IA", d: "Mensaje natural programado en el chat con un nombre realista", principal: true },
  equipo: { ico: "👥", t: "Equipo / Carlos", d: "Mensaje firmado por ti o tu equipo", principal: true },
  boton: { ico: "🔗", t: "Botón / CTA", d: "Enlace de venta o agendar debajo del vídeo", principal: true },
  encuesta: { ico: "📊", t: "Encuesta", d: "Pregunta con opciones y resultados reales", principal: true },
  aviso: { ico: "📣", t: "Aviso", d: "Cartel destacado encima del vídeo", principal: true },
  anterior: { ico: "🗂️", t: "Guardada del chat", d: "Pregunta guardada de otra edición" },
  frecuente: { ico: "📌", t: "Pregunta frecuente", d: "Duda habitual programada" },
};

export const TIPOS_PRINCIPALES: TipoCue[] = ["qa", "ia", "equipo", "boton", "encuesta", "aviso"];

export const NOMBRES_IA = [
  "Carmen", "Laura", "Elena", "Patricia", "Lucía", "Sofía", "Marta", "Isabel",
  "Beatriz", "Raquel", "Silvia", "Nuria", "Cristina", "Alicia", "Mónica", "Rosa",
];

export const REGLAS_REACTIVAS: Record<RitmoParticipantes, { prob: number; cooldown_s: number }> = {
  suave: { prob: 25, cooldown_s: 90 },
  medio: { prob: 45, cooldown_s: 45 },
  animado: { prob: 70, cooldown_s: 25 },
};

export function reglaReactiva(ritmo?: RitmoParticipantes): { prob: number; cooldown_s: number } {
  return REGLAS_REACTIVAS[ritmo ?? "medio"] ?? REGLAS_REACTIVAS.medio;
}

/** Compatibilidad: devuelve el enfriamiento en segundos entre intervenciones reactivas. */
export function intervaloParticipantes(ritmo?: RitmoParticipantes): number {
  return reglaReactiva(ritmo).cooldown_s;
}

/** Segundo final efectivo de un momento configurado (por defecto 3 minutos si no se indica hasta_s). */
export function finMomento(m: Pick<MomentoParticipantesIA, "desde_s" | "hasta_s">): number {
  return m.hasta_s !== undefined && m.hasta_s > m.desde_s ? m.hasta_s : m.desde_s + 180;
}

/** Devuelve el momento configurado activo en el segundo «seg», si hay alguno con indicación. */
export function momentoActivoEn(cfg: AjustesParticipantesIA | undefined, seg: number): MomentoParticipantesIA | null {
  const lista = (cfg?.momentos ?? []).filter((m) => m.indicacion?.trim() && seg >= m.desde_s && seg <= finMomento(m));
  if (!lista.length) return null;
  return lista.sort((a, b) => b.desde_s - a.desde_s)[0];
}

/** Decide si toca disparar un mensaje puntual de un momento concreto (repartiendo los mensajes a lo largo del tramo). */
export function debeDispararMomentoAhora(m: MomentoParticipantesIA, seg: number, yaPublicados: number): boolean {
  const total = Math.min(5, Math.max(0, Math.round(m.cantidad ?? 0)));
  if (!total || yaPublicados >= total || !m.indicacion?.trim()) return false;
  const fin = finMomento(m);
  if (seg < m.desde_s || seg > fin) return false;
  const dur = Math.max(30, fin - m.desde_s);
  const paso = Math.floor(dur / total);
  return seg >= m.desde_s + yaPublicados * paso;
}

/** Momentos con mensajes puntuales (cantidad > 0) que toca disparar en este segundo. Sin ellos, devuelve [] (cero temporizador constante). */
export function momentosPendientes(
  cfg: AjustesParticipantesIA | undefined,
  seg: number,
  publicadosPorMomento: Record<string, number> = {},
): MomentoParticipantesIA[] {
  if (!cfg?.activa) return [];
  return (cfg.momentos ?? []).filter((m) => debeDispararMomentoAhora(m, seg, publicadosPorMomento[m.id] ?? 0));
}

/** Convierte una lista separada por comas o saltos de línea en nombres limpios y únicos. */
export function parsearNombres(texto: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of texto.split(/[,\n]+/)) {
    const n = raw.trim().replace(/\s+/g, " ").slice(0, 30);
    if (n.length < 2) continue;
    const k = n.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(n);
    if (out.length >= 30) break;
  }
  return out;
}

export function elencoParticipantes(cfg?: AjustesParticipantesIA): string[] {
  const propios = (cfg?.nombres ?? []).map((n) => n.trim()).filter((n) => n.length >= 2);
  return propios.length ? propios : NOMBRES_IA;
}

function hashTexto(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Nombre realista determinista para una usuaria de IA cuando el guion no especifica uno. */
export function nombreParticipanteIA(c: { id?: string; nombre?: string }, elenco: string[] = NOMBRES_IA): string {
  const n = c.nombre?.trim();
  if (n) return n;
  const lista = elenco.length ? elenco : NOMBRES_IA;
  return lista[hashTexto(c.id ?? "ia") % lista.length];
}

/** Elige una participante del elenco evitando repetir a las últimas que acaban de hablar. */
export function elegirParticipanteParaMensaje(elenco: string[], recientes: string[], seed: string): string {
  const lista = elenco.length ? elenco : NOMBRES_IA;
  const ultimas = new Set(recientes.slice(-3).map((x) => x.toLowerCase()));
  const disponibles = lista.filter((n) => !ultimas.has(n.toLowerCase()));
  const pool = disponibles.length ? disponibles : lista;
  return pool[hashTexto(seed) % pool.length];
}

/** Para Q&A de respaldo: si no hay nombre fijo, prioriza a alguien del elenco que ya habló en la sesión. */
export function elegirParticipanteParaQa(c: { id?: string; nombre?: string }, elenco: string[], yaHablaron: string[]): string {
  const fijo = c.nombre?.trim();
  if (fijo) return fijo;
  const lista = elenco.length ? elenco : NOMBRES_IA;
  const setElenco = new Set(lista.map((x) => x.toLowerCase()));
  const activas = [...new Set(yaHablaron.filter((n) => setElenco.has(n.toLowerCase())))];
  if (activas.length) return activas[hashTexto(c.id ?? "qa") % activas.length];
  return nombreParticipanteIA(c, lista);
}

/** Protección anti-bucle: solo mensajes reales de asistentes (con visita_id y sin ser equipo ni ocultos) pueden recibir respuesta de otra participante IA. */
export function esElegibleRespuestaParticipante(m: { e: boolean; o?: boolean; visita_id?: string | null; t: string }): boolean {
  return !m.e && !m.o && !!m.visita_id && m.t.trim().length >= 4;
}

/** Cuándo pedir el nombre: si se pide email siempre es en la entrada; por defecto al escribir en el chat. */
export function cuandoPedirNombre(a: Ajustes | null | undefined): PedirNombre {
  if (!a) return "chat";
  if (a.pedir_email) return "entrada";
  return a.pedir_nombre === "entrada" ? "entrada" : "chat";
}

/** Etiqueta visible en la sala pública: solo el equipo lleva distintivo, nada delata el guion ni la IA. */
export function etiqueta(c: { tipo: EnPantalla["tipo"]; origen?: string }): string | null {
  return c.tipo === "equipo" ? "Equipo" : null;
}

/** Etiqueta interna para el panel de preparación y dirección (para distinguir guion, Q&A e IA de un vistazo). */
export function etiquetaPanel(c: { tipo: EnPantalla["tipo"]; origen?: string }): string {
  switch (c.tipo) {
    case "qa": return "Pregunta Q&A";
    case "ia": return "Chat IA";
    case "anterior": return c.origen?.trim() ? `Guardada · ${c.origen.trim()}` : "Guardada";
    case "frecuente": return "Pregunta frecuente";
    case "equipo": return "Equipo";
    case "aviso": return "Aviso";
    case "boton": return "Botón / CTA";
    case "encuesta": return "Encuesta";
    default: return "Chat";
  }
}

export const firma = (c: { id?: string; tipo: EnPantalla["tipo"]; nombre?: string }, equipo: string): string => {
  if (c.tipo === "aviso") return "";
  if (c.tipo === "equipo") return c.nombre?.trim() || equipo;
  if (c.tipo === "ia" || c.tipo === "qa" || c.tipo === "anterior" || c.tipo === "frecuente") return nombreParticipanteIA(c);
  return c.nombre?.trim() || "";
};
export const nombreEquipo = (a: Ajustes) => a.equipo?.trim() || "Carlos";

/** Lo que le falta a una cosa del guion para poder salir (null = lista). */
export function falta(c: Cue): string | null {
  if (!c.texto.trim()) return "Falta el texto";
  if (c.tipo === "boton" && !/^https?:\/\/\S+$/.test(c.url ?? "")) return "Falta el enlace (https://…)";
  if (c.tipo === "encuesta" && (c.opciones ?? []).filter((o) => o.trim()).length < 2) return "Faltan opciones";
  return null;
}

export const nuevoId = () => Math.random().toString(36).slice(2, 10);
export const nuevaCue = (tipo: TipoCue, s: number): Cue => ({
  id: nuevoId(), tipo, s: Math.max(0, Math.round(s)), texto: "",
  dur: tipo === "boton" ? 0 : tipo === "encuesta" ? 180 : tipo === "qa" ? 25 : 20,
  pantalla: tipo === "qa" || tipo === "aviso" || tipo === "anterior" || tipo === "frecuente",
  ...(tipo === "encuesta" ? { opciones: ["", ""] } : {}),
  ...(tipo === "qa" ? { ventana_s: 900 } : {}),
});

// ── Emparejamiento de preguntas reales (Q&A inteligente) ──────────────────────────────────────────────────────────
const STOPWORDS = new Set([
  "que", "como", "cuando", "donde", "quien", "cual", "cuales", "para", "por", "porque", "pero", "con", "sin",
  "sobre", "entre", "desde", "hasta", "hacia", "una", "uno", "unos", "unas", "los", "las", "del", "al", "este",
  "esta", "esto", "estos", "estas", "ese", "esa", "eso", "esos", "esas", "aqui", "alli", "muy", "mas", "menos",
  "tambien", "solo", "todo", "toda", "todos", "todas", "nada", "algo", "mucho", "mucha", "muchos", "muchas",
  "poco", "poca", "hay", "son", "ser", "estan", "estar", "tiene", "tienen", "tener", "tengo", "hace",
  "hacer", "hago", "puede", "puedo", "pueden", "quiero", "hola", "carlos", "buenas", "gracias", "porfa", "favor",
  "pregunta", "duda", "quisiera", "saber", "siempre", "nunca", "ahora", "antes", "despues", "cada", "otra", "otro",
]);

export function normalizarTexto(t: string): string {
  return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function palabrasClave(t: string): string[] {
  const uniq = new Set<string>();
  for (const w of normalizarTexto(t).split(" ")) {
    if (w.length >= 3 && !STOPWORDS.has(w)) uniq.add(w);
  }
  return [...uniq];
}

const raiz = (w: string) => (w.length > 5 ? w.slice(0, 5) : w);

/** Devuelve una puntuación 0..1 de parecido entre la pregunta esperada (objetivo) y un mensaje real del chat. */
export function similitudPregunta(objetivo: string, candidato: string): number {
  const kObj = palabrasClave(objetivo);
  const kCan = palabrasClave(candidato);
  if (!kObj.length || !kCan.length) return 0;
  const rCan = new Set(kCan.map(raiz));
  let hits = 0;
  for (const w of kObj) {
    if (kCan.includes(w) || rCan.has(raiz(w))) hits++;
  }
  if (!hits) return 0;
  if (kObj.length >= 3 && hits < 2) return 0;
  const recall = hits / kObj.length;
  const precision = hits / kCan.length;
  const esPregunta = /[?¿]/.test(candidato) || /\b(como|que|cuanto|cuando|puedo|sirve|funciona|vale|pasa|si)\b/.test(normalizarTexto(candidato));
  return Math.min(1, recall * 0.72 + precision * 0.23 + (esPregunta ? 0.08 : 0));
}

/** Busca el mensaje real de una asistente que mejor encaje con un momento Q&A. */
export function buscarPreguntaParecida(
  cue: Pick<Cue, "s" | "texto" | "tema" | "ventana_s">,
  mensajes: Mensaje[],
  usados?: Set<number>,
  empiezaMs?: number,
): Mensaje | null {
  const objetivos = [cue.tema?.trim(), cue.texto.trim()].filter((x): x is string => !!x);
  if (!objetivos.length) return null;
  const ventana = cue.ventana_s ?? 900;
  let mejor: { m: Mensaje; score: number } | null = null;
  for (const m of mensajes) {
    if (m.e || m.o || usados?.has(m.id)) continue;
    if (m.t.trim().length < 8) continue;
    if (empiezaMs !== undefined && ventana > 0) {
      const mSeg = (Date.parse(m.a) - empiezaMs) / 1000;
      if (mSeg > cue.s + 15 || mSeg < cue.s - ventana) continue;
    }
    const score = Math.max(...objetivos.map((o) => similitudPregunta(o, m.t)));
    if (score >= 0.35 && (!mejor || score > mejor.score)) mejor = { m, score };
  }
  return mejor?.m ?? null;
}

/** Resuelve un momento Q&A: primero usa el resultado guardado en servidor; si aún no está, empareja en local o usa el usuario IA. */
export function resolverQa(
  s: Pick<SesionPublica, "qa_resueltos" | "empieza"> & { lanzados?: Record<string, number> },
  c: Cue,
  ms: Mensaje[],
  usados?: Set<number>,
): QaResuelto {
  const guardado = s.qa_resueltos?.[c.id];
  if (guardado) return guardado;
  const empiezaMs = s.empieza ? Date.parse(s.empieza) : undefined;
  const real = buscarPreguntaParecida(
    { ...c, s: cuando(c, s.lanzados ?? {}) },
    ms,
    usados,
    Number.isFinite(empiezaMs) ? empiezaMs : undefined,
  );
  if (real) return { modo: "real", mensaje_id: real.id, nombre: real.n, texto: real.t };
  return { modo: "ia", nombre: nombreParticipanteIA(c), texto: c.texto };
}

// ── Tiempo ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** 3725 → «1:02:05»; negativos → «-0:30». */
export function hms(s: number): string {
  const n = Math.abs(Math.floor(s)), h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), x = String(n % 60).padStart(2, "0");
  return (s < 0 ? "-" : "") + (h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`);
}
/** «12» = minuto 12; «12:30», «1:02:05». null si no se entiende. */
export function aSegundos(t: string): number | null {
  const v = t.trim();
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(v)) return null;
  const p = v.split(":").map(Number);
  if (p.slice(1).some((x) => x > 59)) return null;
  return p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
}

export type Fase = "antes" | "video" | "esperando" | "directo" | "fin";
/** Qué toca en este momento (ahora = hora del servidor, en ms). */
export function faseDe(s: Pick<SesionPublica, "modo" | "empieza" | "fin" | "directo_desde" | "terminada_at" | "duracion_s" | "directo">, ahora: number): Fase {
  if (!s.empieza) return "antes";
  const ini = Date.parse(s.empieza);
  if (s.terminada_at && ahora >= Date.parse(s.terminada_at)) return "fin";
  if (ahora < ini) return "antes";
  if (s.fin && ahora >= Date.parse(s.fin)) return "fin";
  if (s.modo === "video") return "video";
  if (s.modo === "mixto") {
    const pasa = s.directo_desde ? Date.parse(s.directo_desde) : s.duracion_s ? ini + s.duracion_s * 1000 : Infinity;
    if (ahora < pasa) return "video";
  }
  return s.directo ? "directo" : "esperando";
}

// ── Qué se ve en el segundo «seg» ─────────────────────────────────────────────────────────────────────────────────
type ConGuion = Pick<SesionPublica, "guion" | "lanzados" | "en_pantalla"> & { id?: string; qa_resueltos?: Record<string, QaResuelto>; empieza?: string | null };
const toca = (s: ConGuion, c: Cue) => !c.no_en || c.no_en !== s.id;
/** Segundo en que sale: el programado o, si alguien lo lanzó a mano en esta fecha, ese. */
export const cuando = (c: Cue, lanzados: Record<string, number>) => lanzados[c.id] ?? c.s;
const vivas = (s: ConGuion, seg: number, vale: (c: Cue) => boolean) => s.guion
  .filter((c) => vale(c) && toca(s, c) && !falta(c)).map((c) => ({ c, s: cuando(c, s.lanzados) }))
  .filter((x) => x.s <= seg && (!x.c.dur || seg < x.s + x.c.dur)).sort((a, b) => b.s - a.s);

/** Comentario encima del vídeo: manda lo destacado a mano; si no, lo último programado (incluyendo Q&A resuelto). */
export function enPantalla(s: ConGuion, seg: number, ms: Mensaje[] = []): EnPantalla | null {
  if (s.en_pantalla) return s.en_pantalla;
  const x = vivas(s, seg, (c) => (!!c.pantalla || c.tipo === "qa") && c.tipo !== "boton" && c.tipo !== "encuesta")[0];
  if (!x) return null;
  if (x.c.tipo === "qa") {
    const r = resolverQa({ qa_resueltos: s.qa_resueltos, empieza: s.empieza ?? "", lanzados: s.lanzados }, x.c, ms);
    return { id: x.c.id, tipo: "chat", nombre: r.nombre, texto: r.texto };
  }
  return { id: x.c.id, tipo: x.c.tipo, nombre: x.c.nombre, texto: x.c.texto, origen: x.c.origen };
}
export const botonActivo = (s: ConGuion, seg: number) => vivas(s, seg, (c) => c.tipo === "boton")[0]?.c ?? null;
export const encuestaActiva = (s: ConGuion, seg: number) => vivas(s, seg, (c) => c.tipo === "encuesta")[0]?.c ?? null;

/** Momentos Q&A que toca resolver ahora mismo (3 segundos antes de su minuto hasta que termine su duración). */
export function qaPendientes(s: ConGuion, seg: number): Cue[] {
  return s.guion.filter((c) => {
    if (c.tipo !== "qa" || !toca(s, c) || falta(c)) return false;
    if (s.qa_resueltos?.[c.id]) return false;
    const q = cuando(c, s.lanzados);
    return seg >= q - 3 && (!c.dur || seg < q + c.dur);
  });
}

export type Linea = { k: string; mid?: number; ms: number; tipo: "chat" | TipoCue; nombre: string; eti: string | null; texto: string; equipo: boolean; programada?: boolean };
/** Chat ordenado por momento: mensajes reales + mensajes programados cuya hora ya llegó (sin duplicar Q&A). */
export function lineasChat(s: ConGuion & Pick<SesionPublica, "empieza" | "ajustes">, ms: Mensaje[], seg: number): Linea[] {
  const ini = Date.parse(s.empieza ?? ""), eq = nombreEquipo(s.ajustes);
  const idsReales = new Set(ms.filter((m) => !m.o).map((m) => m.id));
  const usadosQa = new Set<number>();
  const prog: Linea[] = [];
  const ordenadas = s.guion
    .filter((c) => toca(s, c) && !falta(c) && (c.tipo === "anterior" || c.tipo === "frecuente" || c.tipo === "equipo" || c.tipo === "ia" || c.tipo === "qa"))
    .map((c) => ({ c, q: cuando(c, s.lanzados) }))
    .filter((x) => x.q <= seg)
    .sort((a, b) => a.q - b.q);

  for (const { c, q } of ordenadas) {
    if (c.tipo === "qa") {
      const r = resolverQa({ qa_resueltos: s.qa_resueltos, empieza: s.empieza, lanzados: s.lanzados }, c, ms, usadosQa);
      if (r.mensaje_id) usadosQa.add(r.mensaje_id);
      if (r.modo === "real" || (r.mensaje_id && idsReales.has(r.mensaje_id))) continue;
      prog.push({ k: "c" + c.id, ms: ini + q * 1000, tipo: "qa", nombre: r.nombre, eti: null, texto: r.texto, equipo: false, programada: true });
      continue;
    }
    prog.push({
      k: "c" + c.id, ms: ini + q * 1000, tipo: c.tipo,
      nombre: firma(c, eq), eti: etiqueta(c), texto: c.texto, equipo: c.tipo === "equipo", programada: true,
    });
  }
  const chat: Linea[] = ms.filter((m) => !m.o).map((m) => ({
    k: "m" + m.id, mid: m.id, ms: Date.parse(m.a), tipo: m.e ? "equipo" : "chat",
    nombre: m.n, eti: m.e ? "Equipo" : null, texto: m.t, equipo: m.e,
  }));
  return [...prog, ...chat].sort((a, b) => a.ms - b.ms);
}

// ── Vídeo ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const YT = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/;
export type Fuente = { tipo: "youtube"; id: string } | { tipo: "archivo"; url: string };
export function fuenteDe(u: string | null | undefined): Fuente | null {
  const v = (u ?? "").trim(), y = v.match(YT);
  if (y) return { tipo: "youtube", id: y[1] };
  return /^https:\/\/\S+\.(mp4|m4v|webm)(\?\S*)?$/i.test(v) ? { tipo: "archivo", url: v } : null;
}

/** Vídeo de YouTube del que hay que copiar la miniatura (null = ya está, o la imagen se ha elegido a mano). */
export function miniaturaPendiente(s: { modo: Modo; video: string | null; ajustes: Ajustes }): string | null {
  const f = s.modo === "directo" ? null : fuenteDe(s.video), de = s.ajustes.miniatura_de;
  return f?.tipo === "youtube" && de !== f.id && de !== "propia" && de !== "quitada" ? f.id : null;
}

// ── Resultados ────────────────────────────────────────────────────────────────────────────────────────────────────
export type Visita = { id: string; nombre: string; email: string | null; s_entra: number | null; s_ult: number | null; visto_s: number; clic_at: string | null; bloqueada: boolean; created_at: string; ult_at: string };
/** Personas dentro en cada minuto (de la primera a la última vez que estuvieron). */
export function curva(vs: Visita[]): number[] {
  const con = vs.filter((v) => v.s_entra != null && v.s_ult != null);
  const n = Math.ceil((Math.max(0, ...con.map((v) => v.s_ult!)) + 1) / 60);
  return con.length ? Array.from({ length: n }, (_, i) => con.filter((v) => v.s_entra! < (i + 1) * 60 && v.s_ult! >= i * 60).length) : [];
}

/** Devuelve el vídeo del replay si está activo, no ha caducado y tiene un enlace válido. */
export function replayDisponible(
  s: Pick<SesionPublica, "ajustes" | "video" | "directo">,
  ahora: number,
): { url: string; hasta: string | null } | null {
  const r = s.ajustes?.replay;
  if (!r?.activo) return null;
  const hasta = r.hasta?.trim() || null;
  if (hasta) {
    const limite = Date.parse(hasta);
    if (Number.isFinite(limite) && ahora >= limite) return null;
  }
  const url = r.video?.trim() || s.video?.trim() || s.directo?.trim() || "";
  if (!fuenteDe(url)) return null;
  return { url, hasta };
}
