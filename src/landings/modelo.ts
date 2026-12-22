// Modelo de una landing: página → secciones → columnas → bloques (titular, vídeo, botón, formulario…).
// Se guarda como JSON en mkt_lan_paginas.borrador (lo que se edita) y .publicado (lo que ve la gente).
// Sin dependencias del navegador: lo usan el editor, la página pública (servidor) y las plantillas.

export type Alinear = "izquierda" | "centro" | "derecha";
export type Ocultar = "" | "movil" | "ordenador";

/** Estilo común de cualquier bloque. Lo que no se pone sale de los ajustes de la página. */
export type Estilo = {
  alinear?: Alinear; color?: string; fondo?: string; tamano?: number; peso?: 400 | 500 | 600 | 700 | 800;
  /** Margen arriba y abajo, en px. */
  arriba?: number; abajo?: number;
  /** Ancho máximo del bloque, en % de su columna. */
  ancho?: number; ocultar?: Ocultar;
  /** Automatización: el bloque está escondido y aparece cuando el vídeo (id de su bloque) llega al segundo dicho. */
  revelar?: { video: string; seg: number };
};
/** Algo que pasa cuando el vídeo llega a un punto (además de mostrar bloques escondidos). */
export type Hito = { seg: number; pixel: EventoPixel };

export type AccionBoton = "url" | "seccion" | "whatsapp" | "emergente" | "landing";
export type EventoPixel = "" | "Lead" | "Contact" | "Schedule" | "ViewContent" | "CompleteRegistration" | "InitiateCheckout";

export type Bloque =
  | { id: string; tipo: "texto"; variante: "titular" | "subtitulo" | "parrafo" | "pretitular"; texto: string; estilo: Estilo }
  | { id: string; tipo: "lista"; items: string[]; icono: "check" | "punto" | "numero" | "flecha" | "cruz"; estilo: Estilo }
  | { id: string; tipo: "imagen"; url: string; alt: string; enlace?: string; radio?: number; estilo: Estilo }
  | { id: string; tipo: "galeria"; urls: string[]; columnas: number; /** En móvil (por defecto 1). */ columnasMovil?: number; /** «original» = sin recortar (cada imagen con su alto); por defecto cuadradas. */ formato?: "cuadrado" | "original"; radio?: number; estilo: Estilo }
  | { id: string; tipo: "video"; url: string; auto?: boolean; radio?: number; hitos?: Hito[]; estilo: Estilo }
  | { id: string; tipo: "boton"; texto: string; subtexto?: string; accion: AccionBoton; destino: string; completo?: boolean; colorBoton?: string; colorTexto?: string; pixel?: EventoPixel; estilo: Estilo }
  | { id: string; tipo: "formulario"; slug: string; alto?: number; estilo: Estilo }
  | { id: string; tipo: "calendario"; slug: string; alto?: number; estilo: Estilo }
  | { id: string; tipo: "cuenta"; modo: "fecha" | "minutos" | "lanzamiento"; fecha?: string; /** modo «lanzamiento»: qué fecha del embudo («» = la primera clase). */ lanz_k?: string; minutos?: number; textoFin?: string; estilo: Estilo }
  | { id: string; tipo: "testimonios"; items: { nombre: string; texto: string; foto?: string; detalle?: string }[]; estilo: Estilo }
  | { id: string; tipo: "faq"; items: { p: string; r: string }[]; estilo: Estilo }
  | { id: string; tipo: "progreso"; valor: number; texto: string; estilo: Estilo }
  | { id: string; tipo: "espacio"; alto: number; estilo: Estilo }
  | { id: string; tipo: "separador"; estilo: Estilo }
  | { id: string; tipo: "html"; codigo: string; alto?: number; estilo: Estilo };

export type TipoBloque = Bloque["tipo"];
export type Columna = { id: string; bloques: Bloque[]; ancho?: number };
export type Seccion = {
  id: string; nombre: string;
  /** Ancho del contenido: estrecho (680), normal (el de la página) o completo (toda la pantalla). */
  ancho: "estrecho" | "normal" | "completo";
  fondo?: string; fondoImagen?: string; oscurecer?: number; colorTexto?: string;
  /** Relleno arriba y abajo, en px. */
  relleno: number; borde?: boolean; ocultar?: Ocultar;
  columnas: Columna[];
};
export type Ajustes = {
  titulo: string; descripcion: string; imagen?: string;
  fuente: string; colorTexto: string; colorFondo: string; colorAcento: string; colorBoton: string; colorTextoBoton: string;
  /** Ancho del contenido en ordenador, en px. */
  ancho: number; radio: number;
  pixelMeta?: string; codigoCabecera?: string;
  /** Ventana emergente de la página (la abren los botones con acción «emergente»). */
  emergente?: { tipo: "formulario" | "calendario"; slug: string; titulo?: string };
  indexar?: boolean;
  /** Embudo del que salen las fechas y variables ({{fecha_clase_1}}…), y qué lanzamiento: el que capta (por defecto) o el que está en clases. */
  embudo?: string; lanz?: "capta" | "clases";
};
/** Lo que da el lanzamiento que toca: variables, fecha de cada clase y la primera. */
export type DatosLanz = { vars: Record<string, string>; fechas: Record<string, string>; primera: string | null };
export type Landing = { version: 1; ajustes: Ajustes; secciones: Seccion[] };

/** Test A/B: la versión A es la propia página; cada variante tiene su borrador y lo publicado. pesos = % de visitas de cada una (suman 100). */
export type Variante = { id: string; nombre: string; borrador: Landing; publicado?: Landing | null };
export type TestAB = { activo: boolean; desde?: string; pesos: Record<string, number>; variantes: Variante[] };
/** Lo que la página pública sabe del test: solo las versiones publicadas y el reparto. */
export type ABPublico = { pesos: Record<string, number>; variantes: { id: string; contenido: unknown }[] } | null;

/** Versión que le toca a una visita según su «cubo» (0-9, fijo para cada navegador) y el reparto en %. */
export function varianteDe(ids: string[], pesos: Record<string, number>, cubo: number): string {
  const total = ids.reduce((s, id) => s + Math.max(0, pesos[id] ?? 0), 0);
  if (!total) return ids[0] ?? "a";
  let acum = 0; const punto = ((cubo % 10) + 0.5) / 10 * total;
  for (const id of ids) { acum += Math.max(0, pesos[id] ?? 0); if (punto < acum) return id; }
  return ids[ids.length - 1];
}

/** Un formulario o calendario «de fuera» (p. ej. un formulario de GHL) se guarda como su enlace completo en vez del slug. */
export const esDeFuera = (slug: string) => /^https:\/\/\S+$/i.test(slug.trim());
/** Dirección del marco de un formulario/calendario: de la app (/f, /r con ?incrustado=1) o el enlace de fuera, con los utm de la visita. */
export function srcIncrustado(tipo: "formulario" | "calendario", slug: string, consulta: string): string {
  const q = (base: string, extra: string) => (extra ? base + (base.includes("?") ? "&" : "?") + extra : base);
  if (esDeFuera(slug)) return q(slug.trim(), consulta);
  return q(`/${tipo === "calendario" ? "r" : "f"}/${slug}`, ["incrustado=1", consulta].filter(Boolean).join("&"));
}

export const FUENTES = ["Montserrat", "Inter", "Poppins", "Roboto", "Open Sans", "Lato", "Playfair Display", "Merriweather", "Oswald", "Bebas Neue"];

export const nid = () => Math.random().toString(36).slice(2, 10);

export const AJUSTES_BASE: Ajustes = {
  titulo: "", descripcion: "", fuente: "Montserrat", colorTexto: "#111111", colorFondo: "#ffffff",
  colorAcento: "#f9b900", colorBoton: "#f9b900", colorTextoBoton: "#111111", ancho: 960, radio: 10,
};

export const landingVacia = (): Landing => ({ version: 1, ajustes: { ...AJUSTES_BASE }, secciones: [] });

/** Datos de partida de cada tipo de bloque (lo que sale al añadirlo). */
export function nuevoBloque(tipo: TipoBloque, variante?: string): Bloque {
  const id = nid(), estilo: Estilo = {};
  switch (tipo) {
    case "texto": {
      const v = (variante ?? "parrafo") as "titular" | "subtitulo" | "parrafo" | "pretitular";
      const texto = v === "titular" ? "Escribe aquí tu titular con ==la parte importante resaltada==" : v === "subtitulo" ? "Un subtítulo que explica qué va a conseguir" : v === "pretitular" ? "Para mujeres de más de 40 años" : "Escribe aquí el texto. Usa **negrita**, *cursiva* o ==resaltado== para destacar.";
      return { id, tipo, variante: v, texto, estilo: { alinear: v === "parrafo" ? "izquierda" : "centro" } };
    }
    case "lista": return { id, tipo, items: ["Primer beneficio", "Segundo beneficio", "Tercer beneficio"], icono: "check", estilo };
    case "imagen": return { id, tipo, url: "", alt: "", estilo: { alinear: "centro" } };
    case "galeria": return { id, tipo, urls: [], columnas: 3, estilo };
    case "video": return { id, tipo, url: "", estilo };
    case "boton": return { id, tipo, texto: "Quiero empezar", accion: "url", destino: "", completo: true, estilo: { alinear: "centro" } };
    case "formulario": return { id, tipo, slug: "", estilo };
    case "calendario": return { id, tipo, slug: "", estilo };
    case "cuenta": return { id, tipo, modo: "minutos", minutos: 15, textoFin: "¡Se acabó el tiempo!", estilo: { alinear: "centro" } };
    case "testimonios": return { id, tipo, items: [{ nombre: "María, 47 años", texto: "Escribe aquí lo que dice tu clienta.", detalle: "-12 kg en 4 meses" }], estilo };
    case "faq": return { id, tipo, items: [{ p: "¿Para quién es?", r: "Escribe aquí la respuesta." }], estilo };
    case "progreso": return { id, tipo, valor: 80, texto: "Casi lo tienes: 80 % completado", estilo };
    case "espacio": return { id, tipo, alto: 40, estilo };
    case "separador": return { id, tipo, estilo };
    case "html": return { id, tipo, codigo: "<p>Tu código aquí</p>", alto: 200, estilo };
  }
}

export const nuevaColumna = (bloques: Bloque[] = []): Columna => ({ id: nid(), bloques });
export const nuevaSeccion = (nombre = "Sección", columnas = 1, bloques: Bloque[] = []): Seccion => ({
  id: nid(), nombre, ancho: "normal", relleno: 48,
  columnas: Array.from({ length: columnas }, (_, i) => nuevaColumna(i === 0 ? bloques : [])),
});

/** Catálogo de lo que se puede añadir, en el orden del panel «Añadir». */
export const CATALOGO: { grupo: string; items: { k: string; tipo: TipoBloque; variante?: string; t: string; ico: string }[] }[] = [
  { grupo: "Texto", items: [
    { k: "pretitular", tipo: "texto", variante: "pretitular", t: "Antetítulo", ico: "ᵃ" },
    { k: "titular", tipo: "texto", variante: "titular", t: "Titular", ico: "H" },
    { k: "subtitulo", tipo: "texto", variante: "subtitulo", t: "Subtítulo", ico: "T" },
    { k: "parrafo", tipo: "texto", variante: "parrafo", t: "Párrafo", ico: "¶" },
    { k: "lista", tipo: "lista", t: "Lista", ico: "☰" },
  ] },
  { grupo: "Captación", items: [
    { k: "boton", tipo: "boton", t: "Botón", ico: "▭" },
    { k: "formulario", tipo: "formulario", t: "Formulario", ico: "📝" },
    { k: "calendario", tipo: "calendario", t: "Calendario", ico: "📅" },
    { k: "cuenta", tipo: "cuenta", t: "Cuenta atrás", ico: "⏱" },
    { k: "progreso", tipo: "progreso", t: "Barra de progreso", ico: "▰" },
  ] },
  { grupo: "Multimedia", items: [
    { k: "video", tipo: "video", t: "Vídeo", ico: "▶" },
    { k: "imagen", tipo: "imagen", t: "Imagen", ico: "🖼" },
    { k: "galeria", tipo: "galeria", t: "Galería", ico: "▦" },
  ] },
  { grupo: "Confianza", items: [
    { k: "testimonios", tipo: "testimonios", t: "Testimonios", ico: "❝" },
    { k: "faq", tipo: "faq", t: "Preguntas frecuentes", ico: "?" },
  ] },
  { grupo: "Diseño", items: [
    { k: "espacio", tipo: "espacio", t: "Espacio", ico: "↕" },
    { k: "separador", tipo: "separador", t: "Línea", ico: "—" },
    { k: "html", tipo: "html", t: "Código HTML", ico: "</>" },
  ] },
];

export const nombreBloque = (b: Bloque): string => {
  if (b.tipo === "texto") return { titular: "Titular", subtitulo: "Subtítulo", parrafo: "Párrafo", pretitular: "Antetítulo" }[b.variante];
  for (const g of CATALOGO) for (const i of g.items) if (i.tipo === b.tipo) return i.t;
  return b.tipo;
};
export const resumenBloque = (b: Bloque): string => {
  const t = b.tipo === "texto" ? b.texto : b.tipo === "boton" ? b.texto : b.tipo === "lista" ? b.items[0] ?? "" : b.tipo === "formulario" || b.tipo === "calendario" ? b.slug : b.tipo === "video" || b.tipo === "imagen" ? b.url.split("/").pop() ?? "" : "";
  return (t ?? "").replace(/[*=_]/g, "").slice(0, 40);
};

/** Copia profunda con ids nuevos (duplicar bloque o sección). */
export function conIdsNuevos<T>(x: T): T {
  const c = JSON.parse(JSON.stringify(x));
  const rec = (o: unknown) => {
    if (Array.isArray(o)) o.forEach(rec);
    else if (o && typeof o === "object") {
      const r = o as Record<string, unknown>;
      if (typeof r.id === "string") r.id = nid();
      Object.values(r).forEach(rec);
    }
  };
  rec(c);
  return c;
}

/** Arregla lo que venga incompleto (landings antiguas o JSON a medias). */
export function normalizar(x: unknown): Landing {
  const l = (x && typeof x === "object" ? x : {}) as Partial<Landing>;
  return {
    version: 1,
    ajustes: { ...AJUSTES_BASE, ...(l.ajustes ?? {}) },
    secciones: (Array.isArray(l.secciones) ? l.secciones : []).map((s) => ({
      ...s, id: s.id || nid(), nombre: s.nombre || "Sección", ancho: s.ancho || "normal", relleno: s.relleno ?? 48,
      columnas: (Array.isArray(s.columnas) && s.columnas.length ? s.columnas : [nuevaColumna()]).map((c) => ({ ...c, id: c.id || nid(), bloques: (c.bloques ?? []).map((b) => ({ ...b, estilo: b.estilo ?? {} })) as Bloque[] })),
    })),
  };
}

/** Pone las variables del lanzamiento en todos los textos y enlaces, y la fecha en las cuentas atrás unidas a él.
 *  limpiar = en la página publicada una variable que ya no existe no se ve (en el código HTML propio se respeta). */
export function conLanzamiento(l: Landing, d: DatosLanz | null, limpiar = false): Landing {
  const txt = (s: string, borra: boolean) => s.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (m, k: string) => d?.vars[k.toLowerCase()] ?? (borra ? "" : m));
  const x = (v: unknown, borra: boolean): unknown => typeof v === "string" ? txt(v, borra) : Array.isArray(v) ? v.map((y) => x(y, borra)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, x(y, borra)])) : v;
  return {
    ...l, ajustes: { ...l.ajustes, titulo: txt(l.ajustes.titulo, limpiar), descripcion: txt(l.ajustes.descripcion, limpiar) },
    secciones: l.secciones.map((s) => ({ ...s, columnas: s.columnas.map((c) => ({ ...c, bloques: c.bloques.map((b) => {
      const y = x(b, limpiar && b.tipo !== "html") as Bloque;
      return y.tipo === "cuenta" && y.modo === "lanzamiento" ? { ...y, modo: "fecha" as const, fecha: (y.lanz_k ? d?.fechas[y.lanz_k] : d?.primera) ?? undefined } : y;
    }) })) })),
  };
}

/** Enlace de una grabación de pantalla de la app (…/v/<token> o …/e/<token>). */
export const PANTALLA = /\/(?:v|e)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[?#/]|$)/i;

// ── Vídeo: de un enlace de una grabación de pantalla, YouTube, Vimeo, Loom, Wistia o un .mp4 al reproductor que toca ─────────────────────────
export function videoDe(url: string, auto = false): { tipo: "iframe" | "mp4"; src: string } | null {
  const u = url.trim();
  if (!u) return null;
  const ap = auto ? "1" : "0";
  // Grabación de pantalla de la app (enlace público /v/<token> o /e/<token>): su reproductor propio, que avisa del segundo visto.
  let m = u.match(PANTALLA);
  if (m) return { tipo: "iframe", src: `/e/${m[1]}${auto ? "?auto=1" : ""}` };
  m = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return { tipo: "iframe", src: `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1${auto ? "&autoplay=1&mute=1" : ""}` };
  m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (m) return { tipo: "iframe", src: `https://player.vimeo.com/video/${m[1]}?api=1&autoplay=${ap}${auto ? "&muted=1" : ""}` };
  m = u.match(/loom\.com\/(?:share|embed)\/([\w]+)/);
  if (m) return { tipo: "iframe", src: `https://www.loom.com/embed/${m[1]}?autoplay=${ap === "1"}` };
  m = u.match(/wistia\.(?:com|net)\/(?:medias|embed\/iframe)\/([\w]+)/);
  if (m) return { tipo: "iframe", src: `https://fast.wistia.net/embed/iframe/${m[1]}?autoPlay=${auto}` };
  if (/^https:\/\/.+\.(mp4|webm|mov)(\?|$)/i.test(u)) return { tipo: "mp4", src: u };
  if (/^https:\/\//.test(u)) return { tipo: "iframe", src: u };
  return null;
}

/** Número de WhatsApp limpio + texto → enlace wa.me. */
export const enlaceWhatsApp = (destino: string) => {
  const [num, ...txt] = destino.split("|");
  const n = num.replace(/\D/g, "");
  if (!n) return "";
  const t = txt.join("|").trim();
  return `https://wa.me/${n}${t ? `?text=${encodeURIComponent(t)}` : ""}`;
};

/** Vídeos de la página (para elegir cuál dispara una automatización). */
export const videosDe = (l: Landing) => l.secciones.flatMap((s) => s.columnas.flatMap((c) => c.bloques.filter((b): b is Extract<Bloque, { tipo: "video" }> => b.tipo === "video").map((b) => ({ id: b.id, seccion: s.nombre, url: b.url }))));
/** «12:30» ↔ 750 segundos. */
export const aMinutos = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const deMinutos = (t: string): number | undefined => {
  const p = t.trim().split(":").map(Number);
  if (!p.length || p.some((x) => Number.isNaN(x))) return undefined;
  return p.reduce((a, x) => a * 60 + x, 0);
};
/** Solo se puede medir el tiempo visto en grabaciones de pantalla, YouTube, Vimeo y .mp4. */
export const videoMedible = (url: string) => PANTALLA.test(url) || /youtu\.?be|vimeo\.com|\.(mp4|webm|mov)(\?|$)/i.test(url);

/** Avisos antes de publicar (no bloquean). */
export function revisar(l: Landing, vars?: Record<string, string>): string[] {
  const a: string[] = [];
  const usa = [...new Set([...JSON.stringify([l.secciones, l.ajustes.titulo, l.ajustes.descripcion]).matchAll(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi)].map((m) => m[1].toLowerCase()))];
  if (usa.length && !l.ajustes.embudo) a.push(`Hay variables ({{${usa[0]}}}) pero la página no va con ningún embudo: se verán tal cual. Elígelo en Página › Fechas y variables.`);
  else if (vars) usa.filter((k) => !(k in vars)).forEach((k) => a.push(`La variable {{${k}}} no existe en ese lanzamiento: saldrá vacía.`));
  if (!l.secciones.length) a.push("La página está vacía.");
  if (!l.ajustes.titulo.trim()) a.push("Falta el título de la página (lo que sale en la pestaña y al compartir el enlace).");
  l.secciones.forEach((s) => s.columnas.forEach((c) => c.bloques.forEach((b) => {
    if (b.tipo === "imagen" && !b.url) a.push(`Hay una imagen sin elegir en «${s.nombre}».`);
    if (b.tipo === "cuenta" && b.modo === "lanzamiento" && !l.ajustes.embudo) a.push(`La cuenta atrás de «${s.nombre}» no tiene embudo: elige de cuál sale la fecha.`);
    if (b.tipo === "video" && !videoDe(b.url)) a.push(`Hay un vídeo sin enlace en «${s.nombre}».`);
    if ((b.tipo === "formulario" || b.tipo === "calendario") && !b.slug) a.push(`Hay un ${b.tipo} sin elegir en «${s.nombre}».`);
    if (b.tipo === "boton" && b.accion !== "emergente" && !b.destino.trim()) a.push(`El botón «${b.texto}» no lleva a ningún sitio.`);
    if (b.estilo?.revelar && !videosDe(l).some((v) => v.id === b.estilo.revelar!.video)) a.push(`Un bloque de «${s.nombre}» espera a un vídeo que ya no está: no aparecerá nunca.`);
    if (b.tipo === "boton" && b.accion === "emergente" && !l.ajustes.emergente?.slug) a.push(`El botón «${b.texto}» abre la ventana emergente, pero no la has configurado (Página › Ventana emergente).`);
  })));
  return a;
}
