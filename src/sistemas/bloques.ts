// Documentos de Sistemas escritos por bloques (como Notion): cada bloque es un párrafo, un título, un elemento de lista,
// una tarea, una cita, un aviso, un desplegable, código, una imagen, un vídeo, un enlace o un enlace a otro documento.
// El texto de cada bloque usa las mismas marcas que los formularios (**negrita**, *cursiva*, [texto](url)…).
import { bloques as leerMarcas, enLinea, type Nodo } from "@/formularios/rico";
import type { TipoSistema } from "./datos";

export type TipoBloque = "p" | "h1" | "h2" | "h3" | "ul" | "ol" | "todo" | "cita" | "aviso" | "toggle" | "codigo" | "sep" | "img" | "video" | "enlace" | "doc";
export type Bloque = {
  id: string; t: TipoBloque; x: string;
  n?: number;          // sangría (listas y tareas)
  ok?: boolean;        // tarea hecha
  cuerpo?: string;     // desplegable: lo de dentro (texto con formato, varias líneas)
  url?: string;        // imagen, vídeo, enlace
  ref?: string;        // documento enlazado
  ico?: string;        // aviso
  color?: "y" | "r" | "g" | "b" | "gris";
};

export const TIPOS_BLOQUE: { t: TipoBloque; nombre: string; ico: string; d: string; claves: string }[] = [
  { t: "p", nombre: "Texto", ico: "¶", d: "Párrafo normal", claves: "texto parrafo p" },
  { t: "h1", nombre: "Título 1", ico: "H1", d: "Título grande", claves: "titulo h1 encabezado" },
  { t: "h2", nombre: "Título 2", ico: "H2", d: "Título de sección", claves: "titulo h2 seccion" },
  { t: "h3", nombre: "Título 3", ico: "H3", d: "Subtítulo", claves: "titulo h3 subtitulo" },
  { t: "ul", nombre: "Viñetas", ico: "•", d: "Lista con puntos", claves: "lista viñetas puntos ul" },
  { t: "ol", nombre: "Lista numerada", ico: "1.", d: "Pasos en orden", claves: "lista numerada pasos ol" },
  { t: "todo", nombre: "Tarea", ico: "☑", d: "Casilla para marcar", claves: "tarea checklist casilla todo" },
  { t: "toggle", nombre: "Desplegable", ico: "▸", d: "Se abre al pulsar", claves: "desplegable toggle plegable" },
  { t: "cita", nombre: "Cita", ico: "❝", d: "Frase destacada o guion literal", claves: "cita quote guion" },
  { t: "aviso", nombre: "Aviso", ico: "💡", d: "Caja destacada con icono", claves: "aviso callout nota importante" },
  { t: "codigo", nombre: "Código / texto fijo", ico: "</>", d: "Texto tal cual (plantillas, mensajes)", claves: "codigo plantilla mensaje" },
  { t: "sep", nombre: "Separador", ico: "—", d: "Línea", claves: "separador linea divisor" },
  { t: "img", nombre: "Imagen", ico: "🖼", d: "Subir o pegar una imagen", claves: "imagen foto captura" },
  { t: "video", nombre: "Vídeo", ico: "▶", d: "YouTube, Loom, Vimeo, Drive o una grabación de pantalla", claves: "video loom youtube" },
  { t: "enlace", nombre: "Enlace", ico: "🔗", d: "Tarjeta con un enlace", claves: "enlace link web" },
  { t: "doc", nombre: "Otro documento", ico: "📄", d: "Enlace a un documento de Sistemas", claves: "documento enlace sistema pagina" },
];
export const DE_TEXTO: TipoBloque[] = ["p", "h1", "h2", "h3", "ul", "ol", "todo", "cita", "aviso", "toggle"];
export const esDeTexto = (t: TipoBloque) => DE_TEXTO.includes(t);

export const nid = () => "b_" + Math.random().toString(36).slice(2, 10);
export const bloque = (t: TipoBloque = "p", x = "", extra: Partial<Bloque> = {}): Bloque => ({ id: nid(), t, x, ...extra });

/** Bloques guardados → bloques válidos (por si vienen de la IA o de una versión antigua). */
export function limpiar(v: unknown): Bloque[] {
  if (!Array.isArray(v)) return [];
  const tipos = new Set(TIPOS_BLOQUE.map((b) => b.t));
  return v.filter((b) => b && typeof b === "object" && tipos.has((b as Bloque).t)).map((b) => {
    const x = b as Bloque;
    return { ...x, id: typeof x.id === "string" && x.id ? x.id : nid(), x: typeof x.x === "string" ? x.x : "" };
  });
}

/** Texto antiguo (con marcas) → bloques. */
export function deTexto(texto: string): Bloque[] {
  const out: Bloque[] = [];
  for (const b of leerMarcas(texto ?? "")) {
    if (b.t === "vacio") continue;
    if (b.t === "lista") { for (const it of b.items) out.push(bloque(it.tipo, aMarcas(it.h), { n: it.n })); continue; }
    const s = aMarcas(b.h);
    const titulo = /^\*\*([^*]+)\*\*:?$/.exec(s.trim());
    out.push(titulo ? bloque("h3", titulo[1]) : bloque("p", s));
  }
  return out;
}
function aMarcas(ns: Nodo[]): string {
  return ns.map((n) => {
    switch (n.t) {
      case "txt": return n.v;
      case "b": return `**${aMarcas(n.h)}**`;
      case "i": return `*${aMarcas(n.h)}*`;
      case "u": return `__${aMarcas(n.h)}__`;
      case "s": return `~~${aMarcas(n.h)}~~`;
      case "a": return `[${aMarcas(n.h)}](${n.url})`;
    }
  }).join("");
}

/** Bloques → texto con marcas (para buscar, para la IA y para lo que lee el texto entero). */
export function aTexto(bs: Bloque[]): string {
  const out: string[] = [];
  let num = 0;
  for (const b of bs) {
    const sang = "  ".repeat(Math.max(0, Math.min(6, b.n ?? 0)));
    if (b.t !== "ol") num = 0;
    switch (b.t) {
      case "h1": case "h2": case "h3": out.push("", `**${b.x}**`); break;
      case "ul": out.push(sang + "- " + b.x); break;
      case "ol": out.push(sang + `${++num}. ` + b.x); break;
      case "todo": out.push(sang + `- [${b.ok ? "x" : " "}] ` + b.x); break;
      case "cita": out.push("> " + b.x); break;
      case "aviso": out.push(`${b.ico ?? "💡"} ${b.x}`); break;
      case "toggle": out.push("▸ " + b.x, b.cuerpo ?? ""); break;
      case "codigo": out.push(b.x); break;
      case "sep": out.push("---"); break;
      case "img": case "video": case "enlace": out.push([b.x, b.url].filter(Boolean).join(" ")); break;
      case "doc": out.push(b.x ? `📄 ${b.x}` : ""); break;
      default: out.push(b.x);
    }
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Texto sin marcas de un bloque (para buscar o resumir). */
export const plano = (s: string) => enLinea(s ?? "").map(function t(n: Nodo): string { return n.t === "txt" ? n.v : n.h.map(t).join(""); }).join("");

/** Vídeo → dirección para verlo dentro de la página (o null si no se sabe incrustar). */
export function incrustar(url: string): string | null {
  const u = (url ?? "").trim();
  let m = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/.exec(u);
  if (m) return `https://www.youtube.com/embed/${m[1]}`;
  m = /loom\.com\/(?:share|embed)\/([\w-]+)/.exec(u);
  if (m) return `https://www.loom.com/embed/${m[1]}`;
  m = /vimeo\.com\/(\d+)/.exec(u);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  m = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(u);
  if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  return null;
}

// ─────────────────────────────── plantillas

export type Plantilla = { k: string; t: string; ico: string; tipo: TipoSistema; d: string; titulo: string; bloques: () => Bloque[] };
const h2 = (x: string) => bloque("h2", x), p = (x: string) => bloque("p", x), ol = (x: string) => bloque("ol", x), ul = (x: string) => bloque("ul", x), todo = (x: string) => bloque("todo", x);

export const PLANTILLAS: Plantilla[] = [
  { k: "blanco", t: "En blanco", ico: "📄", tipo: "doc", d: "Empieza desde cero.", titulo: "Sin título", bloques: () => [p("")] },
  {
    k: "sop", t: "SOP (procedimiento)", ico: "📋", tipo: "sop", d: "Cómo se hace una tarea, paso a paso y siempre igual.", titulo: "SOP: ",
    bloques: () => [
      bloque("aviso", "**Objetivo:** qué se consigue con este procedimiento.", { ico: "🎯", color: "y" }),
      h2("Quién y cuándo"), ul("**Quién lo hace:** puesto o persona"), ul("**Cuándo:** en qué momento o cada cuánto"), ul("**Herramientas:** qué se usa"),
      h2("Pasos"), ol("Primer paso"), ol("Segundo paso"), ol("Tercer paso"),
      h2("Cómo saber que está bien hecho"), todo("Comprobación 1"), todo("Comprobación 2"),
      h2("Errores frecuentes"), ul("…"),
    ],
  },
  {
    k: "playbook", t: "Playbook", ico: "📘", tipo: "playbook", d: "La guía de un puesto o situación: principios, guion, objeciones y ejemplos.", titulo: "Playbook: ",
    bloques: () => [
      p("Para qué sirve este playbook y a quién va dirigido."),
      h2("Principios"), ul("…"),
      h2("Guion"), ol("Apertura"), ol("Diagnóstico"), ol("Propuesta"), ol("Cierre"),
      h2("Objeciones frecuentes"),
      bloque("toggle", "«No tengo tiempo»", { cuerpo: "Cómo responder…" }),
      bloque("toggle", "«Es caro»", { cuerpo: "Cómo responder…" }),
      h2("Ejemplos"), ul("✅ Bueno: …"), ul("❌ Malo: …"),
    ],
  },
  {
    k: "guion", t: "Guion de llamada", ico: "📞", tipo: "playbook", d: "Fases de la llamada con frases literales y preguntas.", titulo: "Guion: ",
    bloques: () => [
      bloque("aviso", "Duración objetivo: 30-45 min. Objetivo: …", { ico: "⏱", color: "b" }),
      h2("1. Apertura"), bloque("cita", "«Hola, [nombre], soy … de FitManPower. ¿Tienes los … minutos que reservamos?»"),
      h2("2. Preguntas de diagnóstico"), ol("¿Qué te ha hecho reservar esta llamada?"), ol("¿Qué has probado hasta ahora?"), ol("¿Qué pasa si sigues igual 6 meses más?"),
      h2("3. Propuesta"), p("…"),
      h2("4. Cierre"), bloque("cita", "«…»"),
      h2("Objeciones"), bloque("toggle", "Objeción", { cuerpo: "Respuesta" }),
    ],
  },
  {
    k: "checklist", t: "Checklist", ico: "✅", tipo: "doc", d: "Lista de cosas a comprobar o hacer.", titulo: "Checklist: ",
    bloques: () => [p("Cuándo se usa esta checklist."), todo("…"), todo("…"), todo("…")],
  },
  {
    k: "onboarding", t: "Onboarding de un puesto", ico: "🧭", tipo: "doc", d: "Primeros días de alguien nuevo: tareas, herramientas y personas.", titulo: "Onboarding: ",
    bloques: () => [
      p("Bienvenida y qué se espera de este puesto."),
      h2("Semana 1"), todo("Accesos a las herramientas"), todo("Leer los SOPs del puesto"), todo("Escuchar 5 llamadas grabadas"),
      h2("Semana 2"), todo("…"),
      h2("Herramientas"), ul("…"),
      h2("Personas clave"), ul("…"),
    ],
  },
  {
    k: "reunion", t: "Acta de reunión", ico: "🗒", tipo: "doc", d: "Temas, decisiones y tareas de una reunión.", titulo: "Reunión ",
    bloques: () => [
      p("**Fecha:** …  ·  **Asistentes:** …"),
      h2("Temas"), ul("…"), h2("Decisiones"), ul("…"), h2("Tareas"), todo("… (quién, para cuándo)"),
    ],
  },
  {
    k: "scorecard", t: "Scorecard", ico: "🎯", tipo: "scorecard", d: "Criterios con puntos para evaluar candidatos, llamadas o trabajadores (IA + persona).", titulo: "Scorecard: ",
    bloques: () => [p("Para qué es esta scorecard y qué buscamos. Los criterios con sus puntos van debajo.")],
  },
];
