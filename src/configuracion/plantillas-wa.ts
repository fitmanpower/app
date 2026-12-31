// Plantillas de WhatsApp: qué admite Meta y cómo se le pide una nueva. Lo usan la pantalla (avisar antes de enviar) y mkt-wa-oficial.
// Si cambias este fichero, cópialo a la función: npm run copiar-plantillas-wa.
// Límites: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/components
export type MediaPlantilla = "image" | "video" | "document";
/** otro: de los que no se crean desde la app (llamar, copiar un código…). */
export type BotonPlantilla = { tipo: "respuesta" | "enlace" | "otro"; texto: string; url?: string };
export type NuevaPlantilla = {
  nombre: string; idioma: string; categoria: "MARKETING" | "UTILITY";
  /** Arriba del todo: un título, un archivo o nada. */
  titulo: string; media: MediaPlantilla | null;
  cuerpo: string; /** Un ejemplo por hueco, para quien la revisa en Meta. */ ejemplos: Record<string, string>;
  pie: string; botones: BotonPlantilla[];
};
export const IDIOMAS: Record<string, string> = { es: "Español", es_ES: "Español (España)", es_MX: "Español (México)", en: "Inglés", ro: "Rumano" };
const MB = 1024 * 1024;
/** Vídeos y fotos: el máximo de WhatsApp. Documentos: WhatsApp admite 100 MB, pero un PDF de más de 16 tarda demasiado en el móvil. */
export const ARCHIVOS: Record<MediaPlantilla, { t: string; mimes: string[]; max: number; pide: string }> = {
  image: { t: "Foto", mimes: ["image/jpeg", "image/png"], max: 5 * MB, pide: "JPG o PNG, hasta 5 MB" },
  video: { t: "Vídeo", mimes: ["video/mp4"], max: 16 * MB, pide: "MP4, hasta 16 MB" },
  document: { t: "PDF", mimes: ["application/pdf"], max: 16 * MB, pide: "PDF, hasta 16 MB" },
};
/** Por qué no vale un archivo, o null si vale. */
export function errorArchivo(media: MediaPlantilla, mime: string, bytes: number): string | null {
  const a = ARCHIVOS[media];
  if (!a.mimes.includes(mime.split(";")[0])) return `Ese archivo no vale: tiene que ser ${a.pide}`;
  if (!bytes) return "El archivo está vacío";
  if (bytes > a.max) return `El archivo pesa ${(bytes / MB).toFixed(1).replace(".", ",")} MB: tiene que ser ${a.pide}`;
  return null;
}
/** «Bienvenida al grupo» → bienvenida_al_grupo (Meta solo admite minúsculas, números y _). */
export const nombreMeta = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+/, "").slice(0, 100);
/** Huecos del texto, en orden y sin repetir: {{nombre}} o {{1}}. */
export const huecos = (t: string) => [...new Set([...t.matchAll(/\{\{\s*([\w]+)\s*\}\}/g)].map((m) => m[1]))];
export const rellenar = (t: string, v: Record<string, string>) => t.replace(/\{\{\s*([\w]+)\s*\}\}/g, (x, k) => v[k]?.trim() || x);
const conNumero = (h: string[]) => h.length > 0 && h.every((x) => /^\d+$/.test(x));

/** Lo que falta o Meta rechazaría seguro. Vacío = se puede enviar a revisión. */
export function erroresPlantilla(p: NuevaPlantilla): string[] {
  const e: string[] = [], cuerpo = p.cuerpo.trim(), h = huecos(cuerpo);
  if (!/^[a-z0-9_]{1,512}$/.test(p.nombre) || !/[a-z0-9]/.test(p.nombre)) e.push("Ponle un nombre");
  if (!IDIOMAS[p.idioma]) e.push("Elige el idioma");
  if (!["MARKETING", "UTILITY"].includes(p.categoria)) e.push("Elige para qué es");
  if (!cuerpo) e.push("Escribe el mensaje");
  if (cuerpo.length > 1024) e.push(`El mensaje tiene ${cuerpo.length} caracteres y el máximo es 1024`);
  if (/^\{\{[^}]*\}\}/.test(cuerpo) || /\{\{[^}]*\}\}[\s.,;:!?¡¿]*$/.test(cuerpo)) e.push("El mensaje no puede empezar ni acabar con un hueco: pon algo de texto delante y detrás");
  if (/\{\{|\}\}/.test(cuerpo.replace(/\{\{\s*[a-z0-9_]+\s*\}\}/g, ""))) e.push("Hay un hueco mal escrito: usa los botones para añadirlos, sin mayúsculas, espacios ni acentos");
  if (h.some((x) => /^\d+$/.test(x)) && !conNumero(h)) e.push("No mezcles huecos con número y con nombre");
  if (conNumero(h) && !h.map(Number).sort((a, b) => a - b).every((n, i) => n === i + 1)) e.push("Los huecos con número tienen que ir seguidos: {{1}}, {{2}}…");
  if (/\n{3,}/.test(cuerpo)) e.push("Deja como mucho una línea en blanco entre párrafos");
  for (const x of h) if (!p.ejemplos[x]?.trim()) e.push(`Pon un ejemplo para el hueco {{${x}}}`);
  if (p.titulo && p.media) e.push("Arriba va un título o un archivo, no los dos");
  if (p.titulo.length > 60) e.push("El título tiene más de 60 caracteres");
  if (/\{\{|\n|[*_~`]/.test(p.titulo)) e.push("El título va sin huecos, saltos de línea ni negritas");
  if (p.media && !ARCHIVOS[p.media]) e.push("Ese tipo de archivo no vale");
  if (p.pie.length > 60) e.push("El texto pequeño de abajo tiene más de 60 caracteres");
  if (/\{\{|\n/.test(p.pie)) e.push("El texto pequeño de abajo va sin huecos ni saltos de línea");
  if (p.botones.length > 10) e.push("Como mucho, 10 botones");
  if (p.botones.filter((b) => b.tipo === "enlace").length > 2) e.push("Como mucho, 2 botones con enlace");
  if (p.botones.some((b) => b.tipo === "otro")) e.push("Hay un botón de un tipo que no se crea desde la app");
  if (p.botones.some((b) => !b.texto.trim())) e.push("Hay un botón sin texto");
  if (p.botones.some((b) => b.texto.trim().length > 25)) e.push("El texto de cada botón tiene como mucho 25 caracteres");
  if (new Set(p.botones.map((b) => b.texto.trim().toLowerCase())).size < p.botones.length) e.push("Hay dos botones con el mismo texto");
  if (p.botones.some((b) => b.tipo === "enlace" && !/^https?:\/\/[^\s{}]+\.[^\s{}]+$/.test(b.url ?? ""))) e.push("El enlace de un botón no es válido: tiene que empezar por https://");
  return e;
}
/** La petición a Meta. handle: el archivo de muestra ya subido a Meta. */
export function pedirAMeta(p: NuevaPlantilla, handle?: string) {
  const cuerpo = p.cuerpo.trim(), h = huecos(cuerpo), num = conNumero(h), ej = (k: string) => p.ejemplos[k].trim();
  const orden = num ? [...h].sort((a, b) => Number(a) - Number(b)) : h;
  // Los de respuesta van juntos y primero: Meta no admite mezclarlos con los de enlace.
  const botones = [...p.botones.filter((b) => b.tipo === "respuesta"), ...p.botones.filter((b) => b.tipo === "enlace")];
  return {
    name: p.nombre, language: p.idioma, category: p.categoria, ...(h.length ? { parameter_format: num ? "POSITIONAL" : "NAMED" } : {}),
    components: [
      ...(p.media ? [{ type: "HEADER", format: p.media.toUpperCase(), example: { header_handle: [handle ?? ""] } }] : p.titulo.trim() ? [{ type: "HEADER", format: "TEXT", text: p.titulo.trim() }] : []),
      { type: "BODY", text: cuerpo, ...(!h.length ? {} : { example: num ? { body_text: [orden.map(ej)] } : { body_text_named_params: orden.map((k) => ({ param_name: k, example: ej(k) })) } }) },
      ...(p.pie.trim() ? [{ type: "FOOTER", text: p.pie.trim() }] : []),
      ...(botones.length ? [{ type: "BUTTONS", buttons: botones.map((b) => (b.tipo === "enlace" ? { type: "URL", text: b.texto.trim(), url: b.url } : { type: "QUICK_REPLY", text: b.texto.trim() })) }] : []),
    ],
  };
}

/** Una plantilla de la cuenta, esté como esté (la lista de Configuración). */
export type PlantillaCuenta = {
  nombre: string; idioma: string; categoria: string; estado: string; motivo: string; calidad: string;
  titulo: string; media: MediaPlantilla | null; cuerpo: string; pie: string; botones: BotonPlantilla[]; ejemplos: Record<string, string>;
  /** Archivo guardado en la app para enviarla (no la muestra de Meta). */ archivo: { nombre: string; mime: string; ruta: string; url: string | null } | null;
  no_vale: string | null;
};
export const ESTADOS: Record<string, { t: string; c: "good" | "warn" | "bad" | ""; d: string }> = {
  APPROVED: { t: "Aprobada", c: "good", d: "" },
  PENDING: { t: "En revisión", c: "warn", d: "Meta la está revisando. Suele tardar unos minutos y como mucho 24 horas." },
  IN_APPEAL: { t: "En revisión", c: "warn", d: "Se ha reclamado el rechazo y Meta la está volviendo a mirar." },
  REJECTED: { t: "Rechazada", c: "bad", d: "" },
  PAUSED: { t: "Pausada", c: "warn", d: "Meta la ha pausado porque quien la recibe la bloquea o la denuncia. No se puede enviar hasta que Meta la reactive." },
  DISABLED: { t: "Desactivada", c: "bad", d: "Meta la ha desactivado y ya no se puede enviar. Crea otra con un texto distinto." },
  LIMIT_EXCEEDED: { t: "Límite de cuenta", c: "bad", d: "La cuenta ha llegado al máximo de plantillas." },
  PENDING_DELETION: { t: "Borrándose", c: "", d: "Se ha pedido borrarla en Meta." },
};
const MOTIVOS: Record<string, string> = {
  ABUSIVE_CONTENT: "Meta cree que el contenido puede ser ofensivo o amenazante, o que pide datos delicados.",
  INVALID_FORMAT: "Hay algo mal en el formato: los huecos, los ejemplos o los caracteres especiales.",
  PROMOTIONAL: "Es un mensaje promocional: créala otra vez como «Marketing».",
  TAG_CONTENT_MISMATCH: "El texto no encaja con la categoría o el idioma elegidos.",
  SCAM: "Meta cree que puede parecer un engaño. Suaviza las promesas y revisa los enlaces.",
};
export const motivoRechazo = (m: string) => MOTIVOS[m] ?? (m && m !== "NONE" ? `Meta dice: ${m}` : "Meta no ha dicho por qué. El detalle llega por email al administrador de la cuenta.");
