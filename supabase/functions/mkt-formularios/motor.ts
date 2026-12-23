// Motor de los formularios propios (constructor tipo Typeform): tipos, condiciones, recorrido, puntuación y pantalla final.
// Es TypeScript puro sin dependencias: lo usan el panel, la página pública (/f/<slug>) y la función mkt-formularios,
// que lleva una copia exacta (npm run copiar-motor-formularios). Si cambias este archivo, vuelve a copiarlo.
//
// Nada que ver con los formularios de cualificación de las agendas (mkt_formularios): esos siguen igual.

export type TipoPregunta =
  | "bienvenida" | "info"                                       // pantallas sin respuesta
  | "unica" | "multiple" | "desplegable" | "sino"                // elegir
  | "medios"                                                      // elegir entre imágenes o vídeos (una o varias)
  | "corta" | "larga" | "email" | "telefono" | "numero" | "fecha" | "url"
  | "escala" | "opinion"                                          // escala 1-5 / 1-10 / estrellas · escala de opinión 0-10
  | "ordenar"
  | "archivo" | "video" | "audio"                                 // subir o grabar
  | "roleplay";                                                   // test con IA: la IA hace de lead y la persona de setter

/** «setteo» = Requiere setteo (formularios de calendario): no descarta, pero la llamada queda pendiente de que un setter hable antes con la persona. */
export type Efecto = "nada" | "sumar" | "restar" | "eliminar" | "setteo";
export type Op = "es" | "no_es" | "incluye" | "no_incluye" | "mayor" | "menor" | "entre" | "contiene" | "respondida" | "vacia";
export type Condicion = { p: string; op: Op; v?: string | number | null; v2?: number | null };
/** Grupo de condiciones: «todas» (Y) o «alguna» (O). Sin condiciones = siempre. */
export type Grupo = { modo: "todas" | "alguna"; c: Condicion[] };

export type Opcion = {
  id: string; t: string;
  media?: { tipo: "imagen" | "video"; url: string } | null;
  efecto?: Efecto; puntos?: number;
  /** El efecto de esta opción solo cuenta si además se cumple esto (p. ej. «solo elimina si antes dijo X»). */
  si?: Grupo | null;
  dim?: string | null;  // dimensión del test (perfil) a la que suma
};

/** Regla de puntos o de eliminación que no va ligada a una opción: rangos numéricos, combinaciones de respuestas… */
export type Regla = { id: string; si: Grupo; efecto: Exclude<Efecto, "nada">; puntos?: number; motivo?: string; dim?: string | null };

export type Salto = { id: string; si: Grupo; ir: string }; // ir: id de pregunta, "fin" o "fin:<idFinal>"

export type CfgPregunta = {
  placeholder?: string;
  min?: number; max?: number; paso?: number;             // número / escala
  estilo?: "numeros" | "estrellas";                      // escala
  etqMin?: string; etqMax?: string;                       // etiquetas de los extremos
  maxSel?: number;                                        // múltiple / medios: máximo de opciones
  multiple?: boolean;                                     // medios: varias
  otra?: boolean;                                         // única / múltiple: opción «Otra» con texto
  segundos?: number;                                      // vídeo / audio: duración máxima
  aceptar?: string;                                       // archivo: tipos (p. ej. "image/*,application/pdf")
  mb?: number;                                            // archivo: tamaño máximo
  boton?: string;                                         // texto del botón (bienvenida / info)
  imagen?: string;                                        // imagen de cabecera (pantallas)
  campo?: "nombre" | "email" | "telefono";                // se usa como dato de contacto en la lista de respuestas
  comentario?: boolean | string;                          // elegir: caja de comentario opcional en la misma pantalla (texto = su etiqueta)
  adjunto?: boolean;                                      // escribir: deja adjuntar un archivo en la misma pantalla (vale como respuesta)
  // Puntuación manual desde la revisión (vídeo, audio, roleplay, respuesta larga…)
  /** competencias: ids de los criterios de la scorecard de Sistemas que mide esta pregunta (para el resumen por competencia). */
  manual?: { max: number; criterios?: string; competencias?: string[] } | null;
  // Roleplay con IA
  guion?: string;          // quién es el lead, su situación, objeciones, cómo se comporta
  primerMensaje?: string;  // con qué abre el lead
  intentos?: number;       // máximo de intentos (por defecto 2)
  turnos?: number;         // máximo de mensajes de la persona por intento (por defecto 20)
  espera?: number;         // segundos que el lead espera antes de contestar, por si la persona manda varios mensajes (por defecto 8; 0 = al momento)
  instrucciones?: string;  // lo que lee la persona antes de empezar
  /** Calendarios: la IA lee lo que escribe (p. ej. su profesión) y, con este criterio, decide si cualifica, requiere setteo o no cualifica. */
  ia?: { criterio: string; conversacion?: boolean } | null; // conversacion: la IA lee también lo que ha hablado antes por Instagram o WhatsApp
};

export type Pregunta = {
  id: string; tipo: TipoPregunta; titulo: string; ayuda?: string;
  obligatoria?: boolean;
  opciones?: Opcion[];
  cfg?: CfgPregunta;
  mostrarSi?: Grupo | null;   // si está, solo se enseña cuando se cumple
  saltos?: Salto[];           // tras responder: el primero que se cumple manda
  reglas?: Regla[];           // puntos o eliminación por condición (además de las de cada opción)
  /** Solo en la versión pública: esta pregunta puede descartar (no dice con qué respuesta). */
  filtro?: boolean;
};

export type Final = {
  id: string; titulo: string; texto?: string;
  boton?: { t: string; url: string } | null;
  si?: Grupo | null;          // se elige si se cumple (y si encaja en el rango de puntos)
  min?: number | null; max?: number | null;
  dim?: string | null;        // test por perfiles: se elige si esta dimensión es la que más suma
  resultado?: "todos" | "pasa" | "eliminado"; // solo para quien pasa o para quien queda descartado
  imagen?: string;
  /** Llevar a una landing al terminar (p. ej. la VSL de su perfil). segundos: espera antes de llevarla (0 = al momento).
   *  datos: añade también nombre, email y teléfono al enlace (para rellenar el formulario de la landing). */
  landing?: { url: string; segundos?: number; datos?: boolean } | null;
};

export type Oculto = { id: string; nombre: string; param: string };

/** Tarea automática al enviar: un email o un WhatsApp a quien responde o a alguien del equipo, o cambiar su estado, según el resultado.
 *  En el texto se pueden usar {nombre}, {email}, {telefono}, {puntos}, {resultado}, {formulario}, {enlace} y {r:<id de pregunta>}. */
export type Accion = {
  id: string; activa?: boolean; nombre?: string;
  tipo: "email" | "whatsapp" | "estado";
  a: "persona" | "equipo";
  /** Email: por dónde sale (ver Recordatorio.envio). */
  envio?: string;
  para?: string;                                    // equipo: email o teléfono (varios separados por comas)
  estado?: string;                                  // tipo «estado»: a qué estado de la clasificación pasa la respuesta
  asunto?: string;                                  // email
  texto: string;
  resultado?: "todos" | "pasa" | "eliminado";      // según si las reglas lo eliminan
  si?: Grupo | null;                                // además, condiciones de respuestas
  final?: string | null;                            // solo si termina en esta pantalla final
  min?: number | null; max?: number | null;         // rango de puntos
  /** Cuándo se hace: al enviar el formulario (por defecto) o cuando el equipo pasa la respuesta a mano al estado `alEstado`
   *  (p. ej. avisar por email a quien se descarta). Las de «estado» no miran resultado, pantalla final ni puntos. */
  cuando?: "enviar" | "estado";
  alEstado?: string;
};

/** Recordatorio a quien deja el formulario a medias: email o WhatsApp X horas después de su última respuesta,
 *  con un enlace para seguir por donde lo dejó. Solo llega a quien ya ha escrito su email o su teléfono.
 *  En el texto: {nombre}, {formulario}, {enlace} (enlace para continuar) y {r:<id de pregunta>}. */
export type Recordatorio = {
  id: string; activo?: boolean; nombre?: string;
  /** instagram: solo si la persona ya tiene conversación de Instagram y escribió en las últimas 24 h (norma de Meta).
   *  conversacion: sigue por donde estaba hablando con nosotros (último canal: Instagram o WhatsApp y su número);
   *  si no hay conversación (o Instagram ya no deja escribirle) va por WhatsApp y, sin teléfono, por email. */
  tipo: "email" | "whatsapp" | "instagram" | "conversacion";
  horas: number;                                    // horas sin actividad antes de mandarlo
  asunto?: string;                                  // email
  texto: string;                                    // con modo «ia»: ejemplo o base (opcional)
  desde?: string;                                   // ISO: solo a quien dejó de responder después de crearlo (no se manda a abandonos antiguos)
  /** WhatsApp: desde qué número (id de la conexión «wa_…»); vacío = el principal. */
  numero?: string;
  /** Email: vacío = Gmail conectado (y si falla, el gestor de envíos); «gestor» o uno concreto (resend, brevo, sendgrid, mailgun, postmark). */
  envio?: string;
  /** fijo = se manda el texto tal cual; ia = la IA lo escribe para esa persona con sus respuestas (y su conversación). */
  modo?: "fijo" | "ia";
  ia?: { instrucciones?: string; conversacion?: boolean };
};
/** Se puede mandar: texto escrito o, si lo escribe la IA, con instrucciones o texto de base. */
export const recordatorioListo = (x: Recordatorio) => !!(x.texto.trim() || (x.modo === "ia" && x.ia?.instrucciones?.trim()));

/** Evaluación con IA (scorecard): criterios con su máximo y qué se valora; la IA puntúa cada uno y explica por qué. */
export type Criterio = { id: string; nombre: string; max: number; que?: string; /** vídeo o audio: la IA no lo puede ver, lo puntúa solo una persona */ soloPersona?: boolean };
export type Scorecard = {
  activa?: boolean;
  /** «preguntas» = se puntúan las preguntas del propio formulario que tienen «Puntuación de la revisión» (la IA propone y la persona pone la nota). */
  fuente?: "preguntas";
  auto?: boolean;            // evaluar sola cada respuesta al recibirla
  instrucciones?: string;    // perfil ideal / contexto para la IA
  criterios: Criterio[];
  /** Scorecard de Sistemas (mkt_sistemas): si está, sus criterios e instrucciones mandan (las de aquí se añaden como contexto).
   *  Con fuente «preguntas», solo da el contexto: se puntúan las preguntas. */
  sistemaId?: string;
  /** Detector de IA: la IA estima si las respuestas están escritas con IA (texto y señales de escritura: pegado, tiempo…). */
  detectorIA?: DetectorIA;
};
export type DetectorIA = {
  activo: boolean;
  umbral: number;                       // % de probabilidad desde el que se considera «hecho con IA»
  efecto: "avisar" | "descartar";       // descartar = la recomendación pasa a «descartar» (no cambia puntos ni estado)
};
/** Señales de escritura de cada pregunta (las manda la página pública): caracteres pegados, veces que pegó, teclas y tiempo en pantalla. */
export type Senal = { pegado?: number; pegados?: number; teclas?: number; ms?: number };
export type Senales = Record<string, Senal>;
export type LineaRoja = { que: string; gravedad: "grave" | "revisar"; /** lo que dijo o hizo, literal */ cita?: string; /** no está en la scorecard */ fuera?: boolean };
/** Lo que devuelve la IA para una respuesta (se guarda en mkt_frm_respuestas.ia). */
export type EvaluacionIA = {
  at: string; modelo?: string; total: number; max: number;
  criterios: { id: string; nombre: string; puntos: number; max: number; porque: string }[];
  resumen: string; fuertes: string[]; flojos: string[];
  recomendacion: "avanzar" | "dudas" | "descartar";
  /** Líneas rojas que ha visto, estén o no en la scorecard. «grave» impide recomendar «avanzar»; «revisar» = hay que preguntárselo. */
  lineasRojas?: LineaRoja[];
  /** El roleplay se cortó por un fallo de la app (la IA que hace de lead no contestó): no es culpa de la persona. */
  pruebaCortada?: boolean;
  /** Detector de IA: probabilidad (0-100) de que lo haya escrito con IA, por qué, y si eso cambió la recomendación. */
  iaGenerada?: { prob: number; porque: string; descarta?: boolean };
};

export type Contenido = {
  preguntas: Pregunta[];
  finales: Final[];
  reglas?: Regla[];            // reglas globales (combinaciones de varias preguntas)
  ocultos?: Oculto[];          // campos ocultos que se leen del enlace (?origen=…&campana=…)
  acciones?: Accion[];         // tareas automáticas al enviar (emails y WhatsApp); nunca llegan a la página pública
  recordatorios?: Recordatorio[]; // a quien lo deja a medias; nunca llegan a la página pública
  scorecard?: Scorecard;       // evaluación con IA; nunca llega a la página pública
  /** diseno: «pasos» = una pregunta por pantalla (tipo Typeform, por defecto) · «simple» = todo en una página, como el de agendar llamada. */
  ajustes?: { color?: string; atras?: boolean; numeros?: boolean; dims?: string[]; diseno?: "pasos" | "simple";
    /** Otro formulario (su id): los intentos del test con IA hechos aquí se suman a la respuesta que esa persona tenga allí (mismo email o teléfono). */
    unirA?: string };
};

export type Valor = string | number | string[] | { archivo: string; nombre?: string } | { intentos: number } | null;
export type Respuestas = Record<string, Valor>;

// ───────────────────────────────── utilidades

export const SIN_RESPUESTA: TipoPregunta[] = ["bienvenida", "info"];
export const CON_OPCIONES: TipoPregunta[] = ["unica", "multiple", "desplegable", "medios", "ordenar"];
export const MANUAL_POR_DEFECTO: TipoPregunta[] = ["video", "audio", "roleplay"];
export const esPantalla = (p: Pregunta) => SIN_RESPUESTA.includes(p.tipo);
/** Claves extra de una pregunta dentro de las respuestas: comentario y archivo adjunto. */
export const kCom = (id: string) => id + "__com";
export const kArch = (id: string) => id + "__arch";
export const CON_COMENTARIO: TipoPregunta[] = ["unica", "multiple", "sino", "desplegable"];
export const CON_ADJUNTO: TipoPregunta[] = ["corta", "larga", "url"];
export const nid = (pre = "q") => pre + Math.random().toString(36).slice(2, 8);

export const TIPOS: { k: TipoPregunta; t: string; g: string; ico: string }[] = [
  { k: "bienvenida", t: "Pantalla de bienvenida", g: "Pantallas", ico: "👋" },
  { k: "info", t: "Pantalla de información", g: "Pantallas", ico: "ℹ️" },
  { k: "unica", t: "Selección única", g: "Elegir", ico: "◉" },
  { k: "multiple", t: "Selección múltiple", g: "Elegir", ico: "☑" },
  { k: "desplegable", t: "Desplegable", g: "Elegir", ico: "▾" },
  { k: "sino", t: "Sí / No", g: "Elegir", ico: "⇄" },
  { k: "medios", t: "Elegir imagen o vídeo", g: "Elegir", ico: "🖼" },
  { k: "ordenar", t: "Ordenar opciones", g: "Elegir", ico: "↕" },
  { k: "corta", t: "Respuesta corta", g: "Escribir", ico: "—" },
  { k: "larga", t: "Respuesta larga", g: "Escribir", ico: "¶" },
  { k: "email", t: "Email", g: "Escribir", ico: "@" },
  { k: "telefono", t: "Teléfono", g: "Escribir", ico: "☎" },
  { k: "numero", t: "Número", g: "Escribir", ico: "#" },
  { k: "fecha", t: "Fecha", g: "Escribir", ico: "📅" },
  { k: "url", t: "Enlace o URL", g: "Escribir", ico: "🔗" },
  { k: "escala", t: "Puntuación (escala o estrellas)", g: "Valorar", ico: "★" },
  { k: "opinion", t: "Escala de opinión (0-10)", g: "Valorar", ico: "📊" },
  { k: "archivo", t: "Subir archivo", g: "Archivos", ico: "📎" },
  { k: "video", t: "Grabar vídeo", g: "Archivos", ico: "🎥" },
  { k: "audio", t: "Grabar audio", g: "Archivos", ico: "🎙" },
  { k: "roleplay", t: "Test con IA (roleplay)", g: "IA", ico: "🤖" },
];
export const nombreTipo = (k: TipoPregunta) => TIPOS.find((t) => t.k === k)?.t ?? k;

export const OPS: { k: Op; t: string; para: "opciones" | "numero" | "texto" | "todas" }[] = [
  { k: "es", t: "es", para: "todas" },
  { k: "no_es", t: "no es", para: "todas" },
  { k: "incluye", t: "incluye", para: "opciones" },
  { k: "no_incluye", t: "no incluye", para: "opciones" },
  { k: "mayor", t: "es mayor que", para: "numero" },
  { k: "menor", t: "es menor que", para: "numero" },
  { k: "entre", t: "está entre", para: "numero" },
  { k: "contiene", t: "contiene el texto", para: "texto" },
  { k: "respondida", t: "está respondida", para: "todas" },
  { k: "vacia", t: "no está respondida", para: "todas" },
];

/** Pregunta nueva con valores por defecto según su tipo. */
export function nuevaPregunta(tipo: TipoPregunta): Pregunta {
  const p: Pregunta = { id: nid(), tipo, titulo: "", obligatoria: !SIN_RESPUESTA.includes(tipo) && tipo !== "url", cfg: {} };
  if (tipo === "unica" || tipo === "multiple" || tipo === "desplegable" || tipo === "ordenar")
    p.opciones = [{ id: nid("o"), t: "Opción 1" }, { id: nid("o"), t: "Opción 2" }];
  if (tipo === "sino") p.opciones = [{ id: "si", t: "Sí" }, { id: "no", t: "No" }];
  if (tipo === "medios") p.opciones = [{ id: nid("o"), t: "Opción 1", media: { tipo: "imagen", url: "" } }, { id: nid("o"), t: "Opción 2", media: { tipo: "imagen", url: "" } }];
  if (tipo === "escala") p.cfg = { min: 1, max: 5, estilo: "estrellas" };
  if (tipo === "opinion") p.cfg = { min: 0, max: 10, etqMin: "Nada probable", etqMax: "Muy probable" };
  if (tipo === "video") p.cfg = { segundos: 120, manual: { max: 10 } };
  if (tipo === "audio") p.cfg = { segundos: 120, manual: { max: 10 } };
  if (tipo === "archivo") p.cfg = { mb: 50 };
  if (tipo === "roleplay") p.cfg = { intentos: 2, turnos: 20, manual: { max: 10 }, guion: "", primerMensaje: "" };
  if (tipo === "bienvenida") p.cfg = { boton: "Empezar" };
  if (tipo === "info") p.cfg = { boton: "Continuar" };
  return p;
}

export function contenidoVacio(): Contenido {
  const b = nuevaPregunta("bienvenida");
  b.titulo = "¡Hola! Gracias por tu interés";
  b.ayuda = "Te llevará unos minutos.";
  return { preguntas: [b], finales: [{ id: "final", titulo: "¡Gracias!", texto: "Hemos recibido tus respuestas." }], reglas: [], ocultos: [], ajustes: { atras: true } };
}

// ───────────────────────────────── condiciones

const num = (v: unknown): number | null => (typeof v === "number" && isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && isFinite(Number(v)) ? Number(v) : null);
export const respondida = (v: Valor | undefined): boolean => {
  if (v == null) return false;
  if (typeof v === "string") return v.trim() !== "";
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return "archivo" in v ? !!v.archivo : (v as { intentos: number }).intentos > 0;
  return true;
};

export function cumple(c: Condicion, r: Respuestas): boolean {
  const v = r[c.p];
  if (c.op === "respondida") return respondida(v);
  if (c.op === "vacia") return !respondida(v);
  if (!respondida(v)) return c.op === "no_es" || c.op === "no_incluye";
  const lista = Array.isArray(v) ? v.map(String) : typeof v === "object" ? [] : [String(v)];
  const x = c.v == null ? "" : String(c.v);
  switch (c.op) {
    case "es": return Array.isArray(v) ? lista.includes(x) : lista[0]?.toLowerCase() === x.toLowerCase() || (num(v) != null && num(v) === num(c.v));
    case "no_es": return !(Array.isArray(v) ? lista.includes(x) : lista[0]?.toLowerCase() === x.toLowerCase());
    case "incluye": return lista.includes(x);
    case "no_incluye": return !lista.includes(x);
    case "contiene": return lista.some((s) => s.toLowerCase().includes(x.toLowerCase()));
    case "mayor": { const a = num(v), b = num(c.v); return a != null && b != null && a > b; }
    case "menor": { const a = num(v), b = num(c.v); return a != null && b != null && a < b; }
    case "entre": { const a = num(v), b = num(c.v), d = num(c.v2); return a != null && b != null && d != null && a >= Math.min(b, d) && a <= Math.max(b, d); }
  }
  return false;
}

export function cumpleGrupo(g: Grupo | null | undefined, r: Respuestas): boolean {
  if (!g || !g.c?.length) return true;
  return g.modo === "alguna" ? g.c.some((c) => cumple(c, r)) : g.c.every((c) => cumple(c, r));
}

// ───────────────────────────────── recorrido

export const visible = (p: Pregunta, r: Respuestas) => cumpleGrupo(p.mostrarSi, r);

/** Siguiente paso después de la pregunta `idx`: índice de otra pregunta, o fin (con la pantalla final forzada si la hay). */
export function siguiente(c: Contenido, idx: number, r: Respuestas): { idx: number } | { fin: true; final?: string } {
  const p = c.preguntas[idx];
  let desde = idx + 1;
  for (const s of p?.saltos ?? []) {
    if (!cumpleGrupo(s.si, r)) continue;
    if (s.ir === "fin") return { fin: true };
    if (s.ir.startsWith("fin:")) return { fin: true, final: s.ir.slice(4) };
    const j = c.preguntas.findIndex((q) => q.id === s.ir);
    if (j > idx) { desde = j; break; } // solo se salta hacia delante (evita bucles)
  }
  for (let j = desde; j < c.preguntas.length; j++) if (visible(c.preguntas[j], r)) return { idx: j };
  return { fin: true };
}

/** Primera pregunta visible. */
export function primera(c: Contenido, r: Respuestas): number {
  const j = c.preguntas.findIndex((p) => visible(p, r));
  return j < 0 ? 0 : j;
}

/** Repite el camino que ha hecho la persona con sus respuestas: qué preguntas vio y cómo terminó.
 *  El servidor lo usa para no contar respuestas de preguntas que no debía ver. */
export function recorrido(c: Contenido, r: Respuestas): { vistas: string[]; final?: string } {
  const vistas: string[] = [];
  if (!c.preguntas.length) return { vistas };
  let i = primera(c, r);
  for (let n = 0; n < c.preguntas.length + 1; n++) {
    vistas.push(c.preguntas[i].id);
    const s = siguiente(c, i, r);
    if ("fin" in s) return { vistas, final: s.final };
    i = s.idx;
  }
  return { vistas };
}

/** Progreso aproximado (0-1): posición de la pregunta entre las que aún pueden verse. */
export function progreso(c: Contenido, idx: number, r: Respuestas): number {
  const quedan = c.preguntas.slice(idx).filter((p) => visible(p, r)).length;
  const hechas = c.preguntas.slice(0, idx).filter((p) => visible(p, r)).length;
  const total = hechas + quedan;
  return total ? hechas / total : 0;
}

// ───────────────────────────────── validación de una respuesta

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function errorDe(p: Pregunta, v: Valor | undefined, todas?: Respuestas): string | null {
  if (esPantalla(p)) return null;
  // Con archivo adjunto, el archivo también cuenta como respuesta.
  if (!respondida(v) && p.cfg?.adjunto && todas && respondida(todas[kArch(p.id)])) return null;
  if (!respondida(v)) return p.obligatoria ? (p.cfg?.adjunto ? "Escribe tu respuesta o adjunta un archivo" : "Esta pregunta es obligatoria") : null;
  const cfg = p.cfg ?? {};
  switch (p.tipo) {
    case "email": return RE_EMAIL.test(String(v).trim()) ? null : "Escribe un email válido";
    case "telefono": return String(v).replace(/[^\d]/g, "").length >= 7 ? null : "Escribe un teléfono válido";
    case "url": return /^(https?:\/\/)?[^\s.]+\.[^\s]{2,}/i.test(String(v).trim()) ? null : "Escribe un enlace válido";
    case "numero": {
      const n = num(v);
      if (n == null) return "Escribe un número";
      if (cfg.min != null && n < cfg.min) return `El mínimo es ${cfg.min}`;
      if (cfg.max != null && n > cfg.max) return `El máximo es ${cfg.max}`;
      return null;
    }
    case "multiple": case "medios":
      if (cfg.maxSel && Array.isArray(v) && v.length > cfg.maxSel) return `Elige como máximo ${cfg.maxSel}`;
      return null;
    case "roleplay": return p.obligatoria && !(typeof v === "object" && v && "intentos" in v && v.intentos > 0) ? "Haz al menos un intento" : null;
  }
  return null;
}

// ───────────────────────────────── puntuación

export type Linea = { p?: string; titulo: string; detalle: string; efecto: Exclude<Efecto, "nada">; puntos: number; dim?: string | null; ia?: boolean };
export type Resultado = { puntos: number; eliminado: boolean; setteo: boolean; lineas: Linea[]; dims: Record<string, number>; final: string | null; vistas: string[] };

const textoValor = (p: Pregunta, v: Valor | undefined): string => {
  if (!respondida(v)) return "—";
  if (Array.isArray(v)) return v.map((x) => p.opciones?.find((o) => o.id === x)?.t ?? x).join(", ");
  if (typeof v === "object" && v) return "archivo" in v ? (v.nombre ?? "archivo") : `${(v as { intentos: number }).intentos} intento(s)`;
  return p.opciones?.find((o) => o.id === v)?.t ?? String(v);
};
export { textoValor };

/** Comentario y archivo adjunto de una pregunta (si los tiene). */
export function extrasDe(p: Pregunta, r: Respuestas): { comentario: string | null; adjunto: { archivo: string; nombre?: string } | null } {
  const c = r[kCom(p.id)], a = r[kArch(p.id)];
  return {
    comentario: typeof c === "string" && c.trim() ? c.trim() : null,
    adjunto: a && typeof a === "object" && !Array.isArray(a) && "archivo" in a && a.archivo ? a : null,
  };
}

/** Calcula puntos, eliminación, perfiles y la pantalla final. `manual` = puntos puestos a mano en la revisión (por pregunta). */
export function puntuar(c: Contenido, r0: Respuestas, finalForzado?: string | null, manual?: Record<string, number>): Resultado {
  const rec = recorrido(c, r0);
  // Solo cuentan las respuestas de las preguntas que la persona ha visto.
  const r: Respuestas = {};
  for (const id of rec.vistas) if (id in r0) r[id] = r0[id];
  for (const o of c.ocultos ?? []) if (o.id in r0) r[o.id] = r0[o.id];
  const lineas: Linea[] = [];
  const dims: Record<string, number> = {};
  const aplicar = (l: Linea) => {
    lineas.push(l);
    if (l.dim && (l.efecto === "sumar" || l.efecto === "restar")) dims[l.dim] = (dims[l.dim] ?? 0) + (l.efecto === "restar" ? -l.puntos : l.puntos);
  };
  for (const p of c.preguntas) {
    if (!rec.vistas.includes(p.id)) continue;
    const v = r[p.id];
    if (p.opciones?.length && respondida(v) && p.tipo !== "ordenar") {
      const elegidas = Array.isArray(v) ? v.map(String) : [String(v)];
      for (const o of p.opciones) {
        if (!elegidas.includes(o.id) || !o.efecto || o.efecto === "nada") continue;
        if (!cumpleGrupo(o.si, r)) continue;
        aplicar({ p: p.id, titulo: p.titulo, detalle: o.t, efecto: o.efecto, puntos: Math.abs(o.puntos ?? 0), dim: o.dim });
      }
    }
    for (const g of p.reglas ?? []) {
      if (cumpleGrupo(g.si, r)) aplicar({ p: p.id, titulo: p.titulo, detalle: g.motivo || textoValor(p, v), efecto: g.efecto, puntos: Math.abs(g.puntos ?? 0), dim: g.dim });
    }
  }
  for (const g of c.reglas ?? []) if (cumpleGrupo(g.si, r)) aplicar({ titulo: "Regla del formulario", detalle: g.motivo || "Combinación de respuestas", efecto: g.efecto, puntos: Math.abs(g.puntos ?? 0), dim: g.dim });
  for (const [pid, n] of Object.entries(manual ?? {})) {
    if (typeof n !== "number" || !isFinite(n)) continue;
    const p = c.preguntas.find((q) => q.id === pid);
    lineas.push({ p: pid, titulo: p?.titulo ?? "Revisión", detalle: "Puntuación de la revisión", efecto: n >= 0 ? "sumar" : "restar", puntos: Math.abs(n) });
  }
  const puntos = lineas.reduce((s, l) => s + (l.efecto === "sumar" ? l.puntos : l.efecto === "restar" ? -l.puntos : 0), 0);
  const eliminado = lineas.some((l) => l.efecto === "eliminar");
  const setteo = !eliminado && lineas.some((l) => l.efecto === "setteo");
  return { puntos, eliminado, setteo, lineas, dims, final: elegirFinal(c, r, puntos, dims, finalForzado ?? rec.final, eliminado), vistas: rec.vistas };
}

/** Junta al resultado las decisiones de la IA (preguntas con «Que la IA decida»): pueden dejarle en «Requiere setteo» o «No cualifica». */
export function conIA(c: Contenido, r0: Respuestas, res: Resultado, extra: Linea[], finalForzado?: string | null): Resultado {
  if (!extra.length) return res;
  const lineas = [...res.lineas.filter((l) => !l.ia), ...extra];
  const eliminado = lineas.some((l) => l.efecto === "eliminar");
  const setteo = !eliminado && lineas.some((l) => l.efecto === "setteo");
  const r: Respuestas = {};
  for (const id of res.vistas) if (id in r0) r[id] = r0[id];
  return { ...res, lineas, eliminado, setteo, final: elegirFinal(c, r, res.puntos, res.dims, finalForzado ?? recorrido(c, r0).final, eliminado) };
}

/** Preguntas del camino que la IA tiene que revisar (con criterio y respondidas). */
export const preguntasIA = (c: Contenido, r: Respuestas, vistas: string[]): Pregunta[] =>
  c.preguntas.filter((p) => vistas.includes(p.id) && !!p.cfg?.ia?.criterio?.trim() && respondida(r[p.id]));

/** Pantalla final: la forzada por un salto; si no, a quien queda descartado la primera «solo descartados» que encaje;
 *  si no, la primera cuyas condiciones, rango de puntos, perfil y resultado encajan; si no, la primera sin condiciones. */
export function elegirFinal(c: Contenido, r: Respuestas, puntos: number, dims: Record<string, number>, forzado?: string | null, eliminado = false): string | null {
  if (forzado && c.finales.some((f) => f.id === forzado)) return forzado;
  const top = perfilGanador(dims);
  const encaja = (f: Final) =>
    cumpleGrupo(f.si, r) && (f.min == null || puntos >= f.min) && (f.max == null || puntos <= f.max) && (!f.dim || f.dim === top)
    && (f.resultado !== "pasa" || !eliminado) && (f.resultado !== "eliminado" || eliminado);
  const condicionado = (f: Final) => !!(f.si?.c?.length || f.min != null || f.max != null || f.dim || (f.resultado && f.resultado !== "todos"));
  if (eliminado) { const d = c.finales.find((f) => f.resultado === "eliminado" && encaja(f)); if (d) return d.id; }
  return c.finales.find((f) => condicionado(f) && encaja(f))?.id ?? c.finales.find((f) => !condicionado(f))?.id ?? c.finales[0]?.id ?? null;
}

// ───────────────────────────────── limpieza (lo que llega de la IA o de la base de datos)

const TIPOS_OK = new Set(TIPOS.map((t) => t.k));
const EFECTOS = new Set(["nada", "sumar", "restar", "eliminar", "setteo"]);
const OPS_OK = new Set(OPS.map((o) => o.k));
const str = (v: unknown, n = 2000) => (typeof v === "string" ? v.slice(0, n) : v == null ? "" : String(v).slice(0, n));
const numOpt = (v: unknown) => (num(v) == null ? undefined : num(v)!);

function limpiarGrupo(g: unknown, ids: Set<string>, opcionTexto: Map<string, string>): Grupo | null {
  const x = g as Grupo | null;
  if (!x || !Array.isArray(x.c)) return null;
  const c = x.c
    .filter((k) => k && ids.has(String(k.p)) && OPS_OK.has(k.op))
    .map((k) => {
      let v = k.v as string | number | null | undefined;
      // La IA a veces pone el texto de la opción en vez de su id: se traduce.
      if (typeof v === "string" && opcionTexto.has(`${k.p}|${v.toLowerCase()}`)) v = opcionTexto.get(`${k.p}|${v.toLowerCase()}`)!;
      return { p: String(k.p), op: k.op, ...(v != null ? { v } : {}), ...(k.v2 != null ? { v2: Number(k.v2) } : {}) } as Condicion;
    });
  return c.length ? { modo: x.modo === "alguna" ? "alguna" : "todas", c } : null;
}

/** Deja un contenido válido: tipos conocidos, ids únicos, condiciones que apuntan a preguntas que existen. */
export function normalizar(x: unknown): Contenido {
  const c0 = (x ?? {}) as Partial<Contenido>;
  const vistos = new Set<string>();
  const uid = (id: unknown, pre: string) => {
    let s = typeof id === "string" && /^[a-zA-Z0-9_-]{1,40}$/.test(id) ? id : nid(pre);
    while (vistos.has(s)) s = nid(pre);
    vistos.add(s);
    return s;
  };
  const ocultos: Oculto[] = (Array.isArray(c0.ocultos) ? c0.ocultos : [])
    .filter((o) => o && (o.param || o.nombre))
    .map((o) => ({ id: uid(o.id, "h"), nombre: str(o.nombre || o.param, 60), param: str(o.param || o.nombre, 60).replace(/[^\w-]/g, "") }));
  const preguntas: Pregunta[] = (Array.isArray(c0.preguntas) ? c0.preguntas : [])
    .filter((p) => p && TIPOS_OK.has(p.tipo))
    .map((p) => ({
      id: uid(p.id, "q"), tipo: p.tipo, titulo: str(p.titulo, 500), ...(p.ayuda ? { ayuda: str(p.ayuda, 2000) } : {}),
      obligatoria: !!p.obligatoria && !SIN_RESPUESTA.includes(p.tipo),
      ...(CON_OPCIONES.includes(p.tipo) || (p.tipo === "sino" && Array.isArray(p.opciones) && p.opciones.length)
        ? { opciones: (Array.isArray(p.opciones) ? p.opciones : []).filter((o) => o && (o.t || o.media)).slice(0, 50).map((o) => ({
            id: uid(o.id, "o"), t: str(o.t, 300),
            ...(o.media?.url != null ? { media: { tipo: o.media.tipo === "video" ? "video" : "imagen", url: str(o.media.url, 1000) } } : p.tipo === "medios" ? { media: { tipo: "imagen", url: "" } } : {}),
            ...(o.efecto && EFECTOS.has(o.efecto) && o.efecto !== "nada" ? { efecto: o.efecto, puntos: Math.abs(numOpt(o.puntos) ?? 0) } : {}),
            ...(o.si ? { si: o.si } : {}), ...(o.dim ? { dim: str(o.dim, 40) } : {}),
          })) as Opcion[] }
        : {}),
      cfg: typeof p.cfg === "object" && p.cfg ? { ...p.cfg } : {},
      ...(p.mostrarSi ? { mostrarSi: p.mostrarSi } : {}),
      ...(Array.isArray(p.saltos) && p.saltos.length ? { saltos: p.saltos } : {}),
      ...(Array.isArray(p.reglas) && p.reglas.length ? { reglas: p.reglas } : {}),
    }));
  // Sí/No: opciones fijas con id «si» y «no» (para poder puntuarlas y usarlas en condiciones).
  for (const p of preguntas) if (p.tipo === "sino") {
    const prev = new Map((p.opciones ?? []).map((o) => [o.id === "si" || /^s[ií]$/i.test(o.t) ? "si" : "no", o]));
    p.opciones = ["si", "no"].map((k) => ({ ...(prev.get(k) ?? {}), id: k, t: k === "si" ? "Sí" : "No" }));
  }
  const ids = new Set([...preguntas.map((p) => p.id), ...ocultos.map((o) => o.id)]);
  const opTexto = new Map<string, string>();
  for (const p of preguntas) for (const o of p.opciones ?? []) opTexto.set(`${p.id}|${o.t.toLowerCase()}`, o.id);
  const finales: Final[] = (Array.isArray(c0.finales) ? c0.finales : []).filter((f) => f && (f.titulo || f.texto)).map((f) => ({
    id: uid(f.id, "f"), titulo: str(f.titulo, 300), ...(f.texto ? { texto: str(f.texto, 4000) } : {}),
    ...(f.boton?.url ? { boton: { t: str(f.boton.t || "Continuar", 60), url: str(f.boton.url, 1000) } } : {}),
    ...(numOpt(f.min) != null ? { min: numOpt(f.min) } : {}), ...(numOpt(f.max) != null ? { max: numOpt(f.max) } : {}),
    ...(f.dim ? { dim: str(f.dim, 40) } : {}), ...(f.imagen ? { imagen: str(f.imagen, 1000) } : {}),
    ...(f.resultado === "pasa" || f.resultado === "eliminado" ? { resultado: f.resultado } : {}),
    ...(f.landing && typeof f.landing.url === "string" && f.landing.url.trim() ? { landing: { url: str(f.landing.url.trim(), 1000), segundos: Math.max(0, Math.min(num(f.landing.segundos) ?? 3, 30)), ...(f.landing.datos ? { datos: true } : {}) } } : {}),
    si: f.si ?? null,
  }));
  if (!finales.length) finales.push({ id: uid("final", "f"), titulo: "¡Gracias!", texto: "Hemos recibido tus respuestas." });
  const finIds = new Set(finales.map((f) => f.id));
  const limpiarRegla = (g: Regla): Regla | null => {
    const si = limpiarGrupo(g?.si, ids, opTexto);
    if (!si || !EFECTOS.has(g.efecto) || g.efecto === ("nada" as Efecto)) return null;
    return { id: uid(g.id, "r"), si, efecto: g.efecto, puntos: Math.abs(numOpt(g.puntos) ?? 0), ...(g.motivo ? { motivo: str(g.motivo, 200) } : {}), ...(g.dim ? { dim: str(g.dim, 40) } : {}) };
  };
  const pos = new Map(preguntas.map((p, i) => [p.id, i]));
  for (const p of preguntas) {
    p.mostrarSi = limpiarGrupo(p.mostrarSi, ids, opTexto);
    if (!p.mostrarSi) delete p.mostrarSi;
    for (const o of p.opciones ?? []) { if (o.si) { o.si = limpiarGrupo(o.si, ids, opTexto); if (!o.si) delete o.si; } }
    if (p.saltos) {
      p.saltos = p.saltos.map((s) => ({ id: uid(s?.id, "s"), si: limpiarGrupo(s?.si, ids, opTexto) ?? { modo: "todas" as const, c: [] }, ir: String(s?.ir ?? "") }))
        .filter((s) => s.ir === "fin" || (s.ir.startsWith("fin:") && finIds.has(s.ir.slice(4))) || (pos.get(s.ir) ?? -1) > (pos.get(p.id) ?? 0));
      if (!p.saltos.length) delete p.saltos;
    }
    if (p.reglas) { p.reglas = p.reglas.map(limpiarRegla).filter((g): g is Regla => !!g); if (!p.reglas.length) delete p.reglas; }
    if (p.tipo === "roleplay") p.cfg = { intentos: 2, turnos: 20, ...p.cfg, manual: p.cfg?.manual ?? { max: 10 } };
    if ((p.tipo === "video" || p.tipo === "audio") && !p.cfg?.segundos) p.cfg = { ...p.cfg, segundos: 120 };
    if ((p.tipo === "escala") && p.cfg?.max == null) p.cfg = { min: 1, max: 5, estilo: "estrellas", ...p.cfg };
    if ((p.tipo === "opinion") && p.cfg?.max == null) p.cfg = { min: 0, max: 10, ...p.cfg };
  }
  for (const f of finales) { f.si = limpiarGrupo(f.si, ids, opTexto); if (!f.si) delete f.si; }
  const reglas = (Array.isArray(c0.reglas) ? c0.reglas : []).map(limpiarRegla).filter((g): g is Regla => !!g);
  const acciones: Accion[] = (Array.isArray(c0.acciones) ? c0.acciones : []).filter((x) => x && (x.tipo === "email" || x.tipo === "whatsapp" || x.tipo === "estado")).slice(0, 30).map((x) => {
    const si = limpiarGrupo(x.si, ids, opTexto);
    return {
      id: uid(x.id, "a"), activa: x.activa !== false, ...(x.nombre ? { nombre: str(x.nombre, 80) } : {}),
      tipo: x.tipo, a: x.a === "equipo" ? "equipo" : "persona", ...(x.para ? { para: str(x.para, 300) } : {}),
      ...(x.asunto ? { asunto: str(x.asunto, 200) } : {}), texto: str(x.texto, 4000),
      ...(x.tipo === "estado" && x.estado ? { estado: str(x.estado, 40) } : {}),
      resultado: x.resultado === "pasa" || x.resultado === "eliminado" ? x.resultado : "todos",
      ...(si ? { si } : {}), ...(x.final && finIds.has(x.final) ? { final: x.final } : {}),
      ...(numOpt(x.min) != null ? { min: numOpt(x.min) } : {}), ...(numOpt(x.max) != null ? { max: numOpt(x.max) } : {}),
      ...(x.cuando === "estado" && x.tipo !== "estado" ? { cuando: "estado", ...(x.alEstado ? { alEstado: str(x.alEstado, 40) } : {}) } : {}),
    } as Accion;
  });
  const recordatorios: Recordatorio[] = (Array.isArray(c0.recordatorios) ? c0.recordatorios : []).filter((x) => x && (x.tipo === "email" || x.tipo === "whatsapp" || x.tipo === "instagram" || x.tipo === "conversacion")).slice(0, 10).map((x) => ({
    id: uid(x.id, "rc"), activo: x.activo !== false, ...(x.nombre ? { nombre: str(x.nombre, 80) } : {}), tipo: x.tipo,
    ...(x.tipo === "whatsapp" && typeof x.numero === "string" && /^wa_[\w-]{1,40}$/.test(x.numero) ? { numero: x.numero } : {}),
    ...(x.modo === "ia" ? { modo: "ia" as const, ia: { ...(x.ia?.instrucciones ? { instrucciones: str(x.ia.instrucciones, 2000) } : {}), ...(x.ia?.conversacion ? { conversacion: true } : {}) } } : {}),
    horas: Math.max(0.25, Math.min(num(x.horas) ?? 24, 24 * 30)),
    ...(x.asunto ? { asunto: str(x.asunto, 200) } : {}), texto: str(x.texto, 4000),
    ...(typeof x.desde === "string" && !isNaN(Date.parse(x.desde)) ? { desde: new Date(x.desde).toISOString() } : {}),
  }));
  const sc0 = c0.scorecard as Scorecard | undefined;
  const criterios: Criterio[] = (Array.isArray(sc0?.criterios) ? sc0!.criterios : []).filter((x) => x && str(x.nombre).trim()).slice(0, 20).map((x) => ({
    id: uid(x.id, "k"), nombre: str(x.nombre, 80), max: Math.max(1, Math.min(Math.round(num(x.max) ?? 10), 100)), ...(x.que ? { que: str(x.que, 1000) } : {}),
  }));
  const d0 = sc0?.detectorIA;
  const detectorIA: DetectorIA | null = d0 && typeof d0 === "object"
    ? { activo: d0.activo !== false, umbral: Math.max(10, Math.min(Math.round(num(d0.umbral) ?? 70), 100)), efecto: d0.efecto === "descartar" ? "descartar" : "avisar" }
    : null;
  const sistemaId = typeof sc0?.sistemaId === "string" && /^[0-9a-f-]{36}$/i.test(sc0.sistemaId) ? sc0.sistemaId : null;
  // «preguntas» + sistemaId: se puntúan las preguntas y la scorecard de Sistemas da el contexto (perfil ideal, qué valora).
  const fuente = sc0?.fuente === "preguntas" ? "preguntas" as const : null;
  const scorecard: Scorecard | null = sc0 && (criterios.length || sc0.instrucciones || sistemaId || detectorIA || fuente)
    ? { activa: sc0.activa !== false, ...(sc0.auto ? { auto: true } : {}), ...(sc0.instrucciones ? { instrucciones: str(sc0.instrucciones, 4000) } : {}), criterios,
        ...(fuente ? { fuente } : {}), ...(sistemaId ? { sistemaId } : {}), ...(detectorIA ? { detectorIA } : {}) }
    : null;
  const a = (c0.ajustes ?? {}) as Contenido["ajustes"] & object;
  return {
    preguntas, finales, reglas, ocultos, ...(acciones.length ? { acciones } : {}), ...(recordatorios.length ? { recordatorios } : {}), ...(scorecard ? { scorecard } : {}),
    ajustes: { atras: a.atras !== false, ...(a.numeros ? { numeros: true } : {}), ...(a.diseno === "simple" ? { diseno: "simple" as const } : {}), ...(typeof a.unirA === "string" && /^[0-9a-f-]{36}$/i.test(a.unirA) ? { unirA: a.unirA } : {}), ...(Array.isArray(a.dims) ? { dims: a.dims.map((d) => str(d, 40)).filter(Boolean) } : {}) },
  };
}

/** Pregunta que puede descartar por sí misma (una opción o una regla suya «eliminar»). */
export const esFiltro = (p: Pregunta) => !!(p.opciones?.some((o) => o.efecto === "eliminar") || p.reglas?.some((g) => g.efecto === "eliminar"));

/** ¿Ya queda descartada con lo que ha contestado hasta ahora? Solo cuentan las preguntas-filtro ya respondidas
 *  (las reglas generales del formulario pueden depender de preguntas que aún no ha visto: esas se miran al enviar). */
export function descartadaYa(c: Contenido, r: Respuestas): boolean {
  const res = puntuar(c, r);
  return res.lineas.some((l) => l.efecto === "eliminar" && !!l.p && respondida(r[l.p]) && !!c.preguntas.find((q) => q.id === l.p && esFiltro(q)));
}

/** Lo que ve la persona que responde: sin puntos, sin eliminaciones, sin guion del roleplay ni criterios de revisión. */
export function versionPublica(c: Contenido): Contenido {
  return {
    preguntas: c.preguntas.map((p) => ({
      ...p,
      opciones: p.opciones?.map((o) => ({ id: o.id, t: o.t, ...(o.media ? { media: o.media } : {}) })),
      cfg: p.cfg ? (({ guion: _g, manual: _m, campo: _c, ia: _i, ...resto }) => { void _g; void _m; void _c; void _i; return resto; })(p.cfg) : undefined,
      reglas: undefined,
      ...(esFiltro(p) ? { filtro: true } : {}),
    })),
    finales: [], // la pantalla final la decide el servidor al enviar
    ocultos: c.ocultos,
    ajustes: { atras: c.ajustes?.atras, numeros: c.ajustes?.numeros, diseno: c.ajustes?.diseno },
  };
}

/** Perfil que más suma (tests por perfiles), o null. */
export function perfilGanador(dims: Record<string, number>): string | null {
  return Object.entries(dims).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Enlace de la landing de una pantalla final: añade perfil, puntos, los parámetros con los que llegó (utm, origen…)
 *  y, si se pide, sus datos de contacto. No pisa los parámetros que ya lleve el enlace. null si el enlace no es válido. */
export function urlLanding(f: Final, x: { perfil: string | null; puntos: number; params?: Record<string, string>; contacto?: { nombre: string | null; email: string | null; telefono: string | null } }): string | null {
  if (!f.landing?.url) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(f.landing.url) ? f.landing.url : "https://" + f.landing.url); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const poner = (k: string, v: string | null | undefined) => { if (v != null && v !== "" && !u.searchParams.has(k)) u.searchParams.set(k, v); };
  poner("perfil", x.perfil);
  poner("puntos", String(x.puntos));
  for (const [k, v] of Object.entries(x.params ?? {})) if (k !== "prueba" && k !== "seguir") poner(k, v);
  if (f.landing.datos && x.contacto) { poner("nombre", x.contacto.nombre); poner("email", x.contacto.email); poner("telefono", x.contacto.telefono); }
  return u.toString();
}

/** Datos de contacto de una respuesta (para la lista y la búsqueda). */
export function contacto(c: Contenido, r: Respuestas): { nombre: string | null; email: string | null; telefono: string | null } {
  const de = (k: "nombre" | "email" | "telefono") => {
    const p = c.preguntas.find((q) => q.cfg?.campo === k) ?? (k === "nombre" ? null : c.preguntas.find((q) => q.tipo === k));
    const v = p ? r[p.id] : null;
    return typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null;
  };
  return { nombre: de("nombre"), email: de("email"), telefono: de("telefono") };
}

// ───────────────────────────────── tareas automáticas

/** Las tareas que tocan con este resultado (activas y cuyas condiciones se cumplen). */
export function accionesQueTocan(c: Contenido, r: Respuestas, res: { puntos: number; eliminado: boolean; final: string | null }): Accion[] {
  return (c.acciones ?? []).filter((x) => x.activa !== false && x.cuando !== "estado" && (x.tipo === "estado" ? !!x.estado : !!x.texto.trim())
    && (x.resultado !== "pasa" || !res.eliminado) && (x.resultado !== "eliminado" || res.eliminado)
    && (!x.final || x.final === res.final)
    && (x.min == null || res.puntos >= x.min) && (x.max == null || res.puntos <= x.max)
    && cumpleGrupo(x.si, r));
}

/** Tareas que se hacen cuando el equipo pasa una respuesta a mano a este estado (p. ej. email al descartar). */
export function accionesDeEstado(c: Contenido, estado: string): Accion[] {
  return (c.acciones ?? []).filter((x) => x.activa !== false && x.cuando === "estado" && x.alEstado === estado && x.tipo !== "estado" && !!x.texto.trim());
}

/** Recordatorios que le tocan ya a una respuesta a medias: activos, con su tiempo cumplido (y como mucho 3 días tarde),
 *  no mandados antes y creados antes de que la persona dejara de responder. Las horas cuentan desde su última actividad. */
export function recordatoriosQueTocan(c: Contenido, actividad: string, enviados: Set<string>, ahora = Date.now()): Recordatorio[] {
  const t = Date.parse(actividad);
  if (isNaN(t)) return [];
  const horas = (ahora - t) / 3600000;
  return (c.recordatorios ?? []).filter((x) => x.activo !== false && recordatorioListo(x) && !enviados.has(x.id)
    && horas >= x.horas && horas <= x.horas + 72 && (!x.desde || t >= Date.parse(x.desde)))
    .sort((a, b) => a.horas - b.horas); // si coinciden varios (p. ej. tras una caída) se manda solo el último y los demás se saltan
}

// ───────────────────────────────── evaluación con IA

/** Las respuestas de una persona en texto, para que la IA las lea (pregunta, respuesta, comentario y conversaciones del roleplay). */
const tel9 = (t?: string | null) => { const d = (t ?? "").replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
/** Respuesta de la misma persona entre las de otro formulario (de más nueva a más antigua): manda el email y, si no, el teléfono
 *  (últimas 9 cifras); y mejor una enviada que una a medias. */
export function mismaPersona<T extends { email: string | null; telefono: string | null; fase: string }>(filas: T[], x: { email?: string | null; telefono?: string | null }): T | null {
  const em = (x.email ?? "").trim().toLowerCase(), t = tel9(x.telefono);
  const mejor = (l: T[]) => l.find((r) => r.fase === "completa") ?? l[0] ?? null;
  return (em && mejor(filas.filter((r) => (r.email ?? "").trim().toLowerCase() === em))) || (t && mejor(filas.filter((r) => tel9(r.telefono) === t))) || null;
}
export type IntentoIA = { n: number; mensajes: { rol: string; t: string }[]; terminado?: boolean };
/** ¿El intento se quedó sin respuesta del lead? La app guarda el mensaje de la persona aunque la IA falle, así que un intento
 *  sin terminar cuyo último mensaje es suyo (o en el que el lead no llegó a contestar nunca) se cortó por la app, no por ella. */
export const intentoCortado = (i: IntentoIA) => i.mensajes.at(-1)?.rol === "setter" && (!i.terminado || i.mensajes.filter((m) => m.rol !== "setter").length < 2);
/** La prueba se cortó y ningún otro intento llegó a su final. */
export const pruebaCortada = (ints: IntentoIA[]) => ints.some(intentoCortado) && !ints.some((i) => i.terminado && i.mensajes.length > 1 && !intentoCortado(i));
export function textoParaIA(c: Contenido, r: Respuestas, roleplays: Record<string, IntentoIA[]> = {}, senales?: Senales | null, conVacias = false): string {
  const out: string[] = [];
  // Con «conVacias» también salen las que vio y dejó sin contestar (no grabar el vídeo, p. ej., dice mucho de una candidata).
  const vistas = conVacias ? new Set(recorrido(c, r).vistas) : null;
  for (const p of c.preguntas) {
    if (esPantalla(p)) continue;
    const v = r[p.id];
    const sn = senales ? textoSenal(senales[p.id]) : "";
    if (p.tipo === "roleplay") {
      const ints = roleplays[p.id] ?? [];
      const l = [`### ${p.titulo || "Roleplay"} (test con IA: la candidata hace de setter y la IA de lead)`];
      if (!ints.length) l.push("(No lo hizo)");
      for (const i of ints) l.push(`Intento ${i.n}:`, ...i.mensajes.map((m) => `${m.rol === "setter" ? "CANDIDATA" : "LEAD"}: ${m.t}`), ...(intentoCortado(i) ? ["(AQUÍ FALLÓ LA APP: el lead no llegó a contestar. No lo dejó a medias la candidata.)"] : []));
      if (sn) l.push(sn);
      out.push(l.join("\n"));
      continue;
    }
    if (!respondida(v) && !respondida(r[kCom(p.id)]) && !respondida(r[kArch(p.id)])) {
      if (vistas?.has(p.id)) out.push(`### ${p.titulo}\n(${p.tipo === "video" || p.tipo === "audio" ? `No grabó el ${p.tipo === "video" ? "vídeo" : "audio"}` : "La dejó sin contestar"}${p.obligatoria ? "" : "; no era obligatoria"})`);
      continue;
    }
    let t = p.tipo === "video" || p.tipo === "audio" ? `(${p.tipo === "video" ? "vídeo" : "audio"} grabado: la IA no puede verlo; valóralo como no disponible)` : textoValor(p, v);
    const ex = extrasDe(p, r);
    if (ex.comentario) t += `\nComentario: ${ex.comentario}`;
    if (ex.adjunto) t += `\n(Adjuntó un archivo: ${ex.adjunto.nombre ?? "archivo"})`;
    if (sn) t += `\n${sn}`;
    out.push(`### ${p.titulo}\n${t}`);
  }
  return out.join("\n\n");
}

/** Señales de escritura de una pregunta, en una línea para la IA (vacío si no hay nada que decir). */
export function textoSenal(x?: Senal | null): string {
  if (!x) return "";
  const l: string[] = [];
  if (x.pegado) l.push(`pegó ${x.pegado} caracteres${x.pegados && x.pegados > 1 ? ` en ${x.pegados} veces` : ""}`);
  if (x.teclas != null) l.push(`pulsó ${x.teclas} teclas`);
  if (x.ms) l.push(`estuvo ${Math.round(x.ms / 1000)} s en la pregunta`);
  return l.length ? `[Señales de escritura: ${l.join(", ")}]` : "";
}
/** Limpia lo que manda la página pública (solo números razonables, como mucho 200 preguntas). */
export function limpiarSenales(x: unknown, previas?: Senales | null): Senales {
  const out: Senales = { ...(previas ?? {}) };
  if (!x || typeof x !== "object") return out;
  const n = (v: unknown, max: number) => { const k = num(v); return k == null ? undefined : Math.max(0, Math.min(Math.round(k), max)); };
  for (const [k, v] of Object.entries(x as Record<string, unknown>).slice(0, 200)) {
    if (!/^[\w-]{1,60}$/.test(k) || !v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const s: Senal = { pegado: n(o.pegado, 1e6), pegados: n(o.pegados, 1e4), teclas: n(o.teclas, 1e6), ms: n(o.ms, 864e5) };
    for (const c of Object.keys(s) as (keyof Senal)[]) if (s[c] === undefined) delete s[c];
    if (Object.keys(s).length) out[k] = s;
  }
  return out;
}

/** Las preguntas del formulario que se puntúan en la revisión (las que tienen «Puntuación de la revisión»), como criterios de la evaluación.
 *  El id del criterio es el de la pregunta, así la nota de la persona es la misma «Puntuación de la revisión» que suma al total. */
export function criteriosDePreguntas(c: Contenido): Criterio[] {
  return c.preguntas.filter((p) => !esPantalla(p) && p.cfg?.manual && p.cfg.manual.max > 0).map((p) => ({
    id: p.id, nombre: str(p.titulo, 200) || nombreTipo(p.tipo), max: p.cfg!.manual!.max,
    que: ["Puntúa la respuesta a esta pregunta del formulario.", p.cfg!.manual!.criterios ?? ""].filter(Boolean).join(" "),
    ...(p.tipo === "video" || p.tipo === "audio" ? { soloPersona: true } : {}),
  }));
}
/** Criterios con los que puntúa la IA (sin los de Sistemas, que se leen aparte): los propios o las preguntas del formulario. */
export function criteriosIA(c: Contenido): Criterio[] {
  const sc = c.scorecard;
  if (!sc) return [];
  return sc.fuente === "preguntas" ? criteriosDePreguntas(c).filter((k) => !k.soloPersona) : sc.criterios;
}

/** ¿Se evalúa sola cada respuesta al recibirla? */
export function evaluaSola(c: Contenido): boolean {
  const sc = c.scorecard;
  return !!(sc && sc.activa !== false && sc.auto && (sc.criterios.length || sc.sistemaId || sc.fuente === "preguntas"));
}
/** ¿La evaluación guardada sirve con lo que se puntúa hoy? Si el formulario puntúa sus preguntas y la IA evaluó otros criterios,
 *  no hay notas que enseñar en cada pregunta: hay que volver a evaluarla. */
export function evaluacionVigente(c: Contenido, ia?: EvaluacionIA | null): boolean {
  if (!ia) return false;
  if (c.scorecard?.fuente !== "preguntas") return true;
  const ks = criteriosIA(c);
  return !ks.length || ks.some((k) => ia.criterios.some((x) => x.id === k.id));
}

/** Deja la evaluación de la IA dentro de la scorecard: puntos entre 0 y el máximo de cada criterio, total y recomendación válida. */
export function limpiarEvaluacion(sc: Scorecard, x: unknown, modelo?: string): EvaluacionIA {
  const o = (x ?? {}) as Record<string, unknown>;
  const lista = Array.isArray(o.criterios) ? (o.criterios as Record<string, unknown>[]) : [];
  const criterios = sc.criterios.map((k) => {
    const e = lista.find((y) => y && (y.id === k.id || str(y.nombre).toLowerCase() === k.nombre.toLowerCase()));
    // La IA pone nota del 0 al 10 en todo (compara mejor) y aquí se pasa a los puntos de cada criterio; «puntos» = formato anterior.
    const n10 = num(e?.nota), n = n10 != null ? (Math.max(0, Math.min(10, n10)) / 10) * k.max : num(e?.puntos);
    const porque = [str(e?.bien ?? e?.porque, 400).trim(), str(e?.falta, 400).trim() && `Le falta: ${str(e?.falta, 400).trim()}`].filter(Boolean).join(" ");
    return { id: k.id, nombre: k.nombre, max: k.max, puntos: Math.max(0, Math.min(k.max, Math.round((n ?? 0) * 10) / 10)), porque };
  });
  const lst = (v: unknown) => (Array.isArray(v) ? v.map((s) => str(s, 200)).filter(Boolean).slice(0, 6) : []);
  let rec: EvaluacionIA["recomendacion"] = o.recomendacion === "avanzar" || o.recomendacion === "descartar" ? o.recomendacion : "dudas";
  const lineasRojas = (Array.isArray(o.lineas_rojas) ? (o.lineas_rojas as Record<string, unknown>[]) : [])
    .filter((x) => x && str(x.que).trim()).slice(0, 8)
    .map((x): LineaRoja => ({ que: str(x.que, 240).trim(), gravedad: x.gravedad === "grave" ? "grave" : "revisar", ...(str(x.cita).trim() ? { cita: str(x.cita, 240).trim() } : {}), ...(x.en_scorecard === false ? { fuera: true } : {}) }))
    .sort((a, b) => (a.gravedad === b.gravedad ? 0 : a.gravedad === "grave" ? -1 : 1));
  const total = Math.round(criterios.reduce((s, k) => s + k.puntos, 0) * 10) / 10, max = criterios.reduce((s, k) => s + k.max, 0);
  // Con una línea roja grave, o sin llegar a la mitad de los puntos, no se recomienda avanzar.
  if (rec === "avanzar" && (lineasRojas.some((x) => x.gravedad === "grave") || total < max / 2)) rec = "dudas";
  // Detector de IA: si está activo, la IA devuelve ia_generada {probabilidad, porque}.
  let iaGenerada: EvaluacionIA["iaGenerada"];
  const det = sc.detectorIA;
  if (det?.activo) {
    const g = (o.ia_generada ?? {}) as Record<string, unknown>;
    const prob = Math.max(0, Math.min(100, Math.round(num(g.probabilidad) ?? 0)));
    const descarta = det.efecto === "descartar" && prob >= det.umbral;
    if (descarta) rec = "descartar";
    iaGenerada = { prob, porque: str(g.porque, 600), ...(descarta ? { descarta: true } : {}) };
  }
  return {
    at: new Date().toISOString(), ...(modelo ? { modelo } : {}),
    total, max,
    criterios, resumen: str(o.resumen, 1500), fuertes: lst(o.fuertes), flojos: lst(o.flojos), recomendacion: rec,
    lineasRojas, ...(iaGenerada ? { iaGenerada } : {}),
  };
}

/** Cambia {nombre}, {puntos}, {r:id}… por su valor. */
export function rellenar(t: string, c: Contenido, r: Respuestas, vars: Record<string, string>): string {
  return t.replace(/\{r:([\w-]+)\}/g, (_, id) => {
    const p = c.preguntas.find((q) => q.id === id);
    return p ? textoValor(p, r[id]) : "";
  }).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}
