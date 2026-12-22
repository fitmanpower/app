// Contenido de un email → HTML y texto, con enlaces medidos y baja con un clic. Sin dependencias: lo usan el panel (vista previa)
// y la función mkt-emails (copia: npm run copiar-emails). HTML sencillo a propósito: tabla de una columna y estilos en línea,
// que es lo que se ve bien en Gmail, Outlook y Apple Mail y lo que menos filtros de spam dispara.

export type Bloque = { id: string } & (
  | { t: "titulo"; texto: string }
  | { t: "texto"; texto: string }                          // **negrita** *cursiva* [texto](https://…) y «- » para listas
  | { t: "boton"; texto: string; url: string }
  | { t: "imagen"; url: string; alt: string; enlace?: string }
  | { t: "linea" }
);
export type Contenido = { nombre: string; asunto: string; previo: string; bloques: Bloque[] };
/** Fecha a la que va apuntada la persona en una secuencia (webinar): da {{fecha_evento}}, {{hora_evento}} y {{enlace_evento}}.
 *  Si la secuencia va con un embudo, la fecha es un lanzamiento (edicion) y vars trae todas sus variables (mkt_lanz_vars). */
export type Evento = { at: string; enlace?: string | null; edicion?: string | null; nombre?: string; hasta?: string; vars?: Record<string, string> | null };
export type Datos = { nombre?: string | null; email?: string | null; evento?: Evento | null };
export type Marca = { remitente: string; direccion: string };
/** Direcciones de cada persona: cómo se mide el enlace n, píxel de apertura y baja. Sin ellas (vista previa), enlaces directos. */
export type Rutas = { clic?: (n: number) => string; pixel?: string; baja: string };

export const VARIABLES = [{ k: "nombre", t: "Nombre de pila" }, { k: "email", t: "Email" }];
export const VARIABLES_EVENTO = [{ k: "fecha_evento", t: "Día de la fecha" }, { k: "hora_evento", t: "Hora de la fecha" }, { k: "enlace_evento", t: "Enlace de la fecha" }];
const enMadrid = (at: string, o: Intl.DateTimeFormatOptions) => { try { return new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", ...o }).format(new Date(at)); } catch { return ""; } };
/** Pone los enlaces de la fecha (y los del lanzamiento) en los botones, imágenes y textos. Va antes de enlacesDe para que se midan como los demás. */
export function conEvento<T extends { bloques: Bloque[] }>(c: T, e: Evento | null | undefined): T {
  if (!e?.enlace && !e?.vars) return c;
  const v: Record<string, string> = { ...e.vars, ...(e.enlace ? { enlace_evento: e.enlace } : {}) };
  const x = (s: string) => s.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (m, k: string) => { const u = (v[k.toLowerCase()] ?? "").trim(); return urlOk(u) ? u : m; });
  return { ...c, bloques: c.bloques.map((b) => b.t === "boton" ? { ...b, url: x(b.url) } : b.t === "imagen" ? { ...b, enlace: b.enlace && x(b.enlace) } : "texto" in b ? { ...b, texto: x(b.texto) } : b) };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const urlOk = (u: string) => /^https?:\/\/[^\s"'<>]+\.[^\s"'<>]+$/i.test(u.trim());

/** {{nombre}} o {{nombre|amiga}} (lo de detrás de la barra sale si no sabemos el nombre). */
export function variables(s: string, d: Datos): string {
  const pila = (d.nombre ?? "").trim().split(/\s+/)[0] ?? "";
  const nombre = pila && pila === pila.toUpperCase() || pila === pila.toLowerCase() ? pila.charAt(0).toUpperCase() + pila.slice(1).toLowerCase() : pila;
  const v: Record<string, string> = { ...d.evento?.vars, nombre, email: d.email ?? "",
    fecha_evento: d.evento ? enMadrid(d.evento.at, { weekday: "long", day: "numeric", month: "long" }).replace(",", "") : "",
    hora_evento: d.evento ? enMadrid(d.evento.at, { hour: "2-digit", minute: "2-digit" }) : "", enlace_evento: d.evento?.enlace ?? "" };
  return s.replace(/\{\{\s*([a-z0-9_]+)\s*(?:\|([^}]*))?\}\}/gi, (_, k: string, alt?: string) => v[k.toLowerCase()] || (alt ?? "").trim());
}
/** Quita el hueco que deja un nombre vacío: «Hola , ¿…» → «Hola, ¿…». */
const limpiar = (s: string) => s.replace(/ +([,.!?;:])/g, "$1").replace(/ {2,}/g, " ").trim();

const ENLACE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;

/** Enlaces del email en orden y sin repetir: su posición es el número que se mide. */
export function enlacesDe(bs: Bloque[]): string[] {
  const out: string[] = [];
  const mete = (u?: string) => { const x = (u ?? "").trim(); if (urlOk(x) && !out.includes(x)) out.push(x); };
  for (const b of bs) {
    if (b.t === "boton") mete(b.url);
    else if (b.t === "imagen") mete(b.enlace);
    else if (b.t === "texto") for (const m of b.texto.matchAll(ENLACE)) mete(m[2]);
  }
  return out;
}
/** Añade utm_* a los enlaces a nuestras webs, para que las visitas salgan como «email» en la atribución. */
export function conUtm(url: string, campana: string, dominio = "fitmanpower.com"): string {
  try {
    const u = new URL(url);
    if ((u.hostname !== dominio && !u.hostname.endsWith("." + dominio)) || u.searchParams.has("utm_source")) return url;
    const c = campana.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    u.searchParams.set("utm_source", "email"); u.searchParams.set("utm_medium", "email"); u.searchParams.set("utm_campaign", c || "email");
    return u.toString();
  } catch { return url; }
}

/** wa.me/<número>?text=… : al pulsarlo desde un email se le añade el código de la persona (mkt_em_enlace_wa). */
export const enlaceWa = (num: string, texto: string) => `https://wa.me/${num.replace(/\D/g, "")}${texto.trim() ? `?text=${encodeURIComponent(texto.trim())}` : ""}`;
export function leerWa(url: string): { num: string; texto: string } | null {
  const m = /^https:\/\/wa\.me\/(\d*)(?:\?text=([^&#]*))?$/i.exec(url.trim());
  if (!m) return null;
  try { return { num: m[1], texto: decodeURIComponent(m[2] ?? "") }; } catch { return { num: m[1], texto: "" }; }
}

const FUENTE = "font-family:Helvetica,Arial,sans-serif";

export function renderizar(c: Contenido, d: Datos, marca: Marca, r: Rutas): { asunto: string; html: string; texto: string } {
  const enlaces = enlacesDe(c.bloques);
  const href = (u: string) => { const n = enlaces.indexOf(u.trim()); return n >= 0 && r.clic ? r.clic(n) : u.trim(); };
  const v = (s: string) => variables(s, d);
  /** Una línea con marcas → HTML. Los enlaces se apartan antes para que un «*» de la dirección no se tome por cursiva. */
  const linea = (s: string) => {
    const hs: string[] = [];
    const con = s.replace(ENLACE, (_, t: string, u: string) => { hs.push(`<a href="${esc(href(u))}" style="color:#1a5fb4;text-decoration:underline">${esc(limpiar(v(t)))}</a>`); return `\u0001${hs.length - 1}\u0001`; });
    return esc(limpiar(v(con))).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>").replace(/\u0001(\d+)\u0001/g, (_, i: string) => hs[+i] ?? "");
  };
  const parrafos = (s: string) => s.replace(/\r/g, "").split(/\n{2,}/).filter((p) => p.trim()).map((p) => {
    const ls = p.split("\n").filter((l) => l.trim());
    if (ls.every((l) => /^\s*- /.test(l))) return `<ul style="margin:0 0 16px;padding:0 0 0 22px">${ls.map((l) => `<li style="margin:0 0 6px">${linea(l.replace(/^\s*- /, ""))}</li>`).join("")}</ul>`;
    return `<p style="margin:0 0 16px">${ls.map(linea).join("<br>")}</p>`;
  }).join("");
  const plano = (s: string) => limpiarLineas(v(s).replace(ENLACE, (_, t: string, u: string) => `${t} (${href(u)})`).replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1"));

  const html: string[] = [], txt: string[] = [];
  for (const b of c.bloques) {
    if (b.t === "titulo" && b.texto.trim()) {
      html.push(`<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#111111;${FUENTE}">${linea(b.texto)}</h1>`);
      txt.push(plano(b.texto).toUpperCase());
    } else if (b.t === "texto" && b.texto.trim()) { html.push(parrafos(b.texto)); txt.push(plano(b.texto)); }
    else if (b.t === "boton" && b.texto.trim() && urlOk(b.url)) {
      html.push(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td bgcolor="#f9b900" style="border-radius:8px"><a href="${esc(href(b.url))}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:bold;color:#111111;text-decoration:none;${FUENTE}">${esc(limpiar(v(b.texto)))}</a></td></tr></table>`);
      txt.push(`${limpiar(v(b.texto))}: ${href(b.url)}`);
    } else if (b.t === "imagen" && urlOk(b.url)) {
      const img = `<img src="${esc(b.url.trim())}" alt="${esc(b.alt)}" width="552" style="display:block;width:100%;max-width:552px;height:auto;border:0;border-radius:8px">`;
      html.push(`<div style="margin:0 0 20px">${b.enlace && urlOk(b.enlace) ? `<a href="${esc(href(b.enlace))}">${img}</a>` : img}</div>`);
      if (b.alt) txt.push(b.enlace && urlOk(b.enlace) ? `${b.alt}: ${href(b.enlace)}` : b.alt);
    } else if (b.t === "linea") { html.push(`<hr style="border:0;border-top:1px solid #e3e3e3;margin:8px 0 24px">`); txt.push("----------"); }
  }
  const pie = `${esc(marca.remitente)} · ${esc(marca.direccion)}<br>Recibes este email porque te apuntaste con ${esc(d.email ?? "tu email")}.<br><a href="${esc(r.baja)}" style="color:#6b6b6b;text-decoration:underline">Darme de baja</a>`;
  const previo = limpiar(v(c.previo));
  return {
    asunto: limpiar(v(c.asunto)).replace(/[\r\n]+/g, " "),
    html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(limpiar(v(c.asunto)))}</title></head><body style="margin:0;padding:0;background:#ffffff">${previo ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(previo)}</div>` : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:24px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:552px"><tr><td align="left" style="font-size:16px;line-height:1.55;color:#222222;${FUENTE}">${html.join("")}</td></tr><tr><td align="left" style="padding-top:24px;border-top:1px solid #e3e3e3;font-size:12px;line-height:1.6;color:#6b6b6b;${FUENTE}">${pie}</td></tr></table></td></tr></table>${r.pixel ? `<img src="${esc(r.pixel)}" width="1" height="1" alt="" style="display:block;border:0">` : ""}</body></html>`,
    texto: `${txt.join("\n\n")}\n\n--\n${marca.remitente} · ${marca.direccion}\nDarme de baja: ${r.baja}\n`,
  };
}
const limpiarLineas = (s: string) => s.split("\n").map((l) => limpiar(l)).join("\n");

/** Fallos y consejos antes de enviar. «mal» impide programarlo; «ojo» solo avisa. sec = email de una secuencia (puede usar la fecha);
 *  vars = variables del lanzamiento, si la secuencia va con un embudo. */
export function revisar(orig: Contenido, sec = false, vars: Record<string, string> = {}): { nivel: "mal" | "ojo"; t: string }[] {
  const c = sec || Object.keys(vars).length ? conEvento(orig, { at: "", enlace: "https://ejemplo.com/enlace", vars }) : orig;
  const out: { nivel: "mal" | "ojo"; t: string }[] = [];
  const mal = (t: string) => out.push({ nivel: "mal", t }), ojo = (t: string) => out.push({ nivel: "ojo", t });
  const texto = c.bloques.map((b) => ("texto" in b ? b.texto : "")).join(" ");
  const palabras = texto.split(/\s+/).filter(Boolean).length;
  const a = c.asunto.trim();
  if (!a) mal("Falta el asunto.");
  else {
    if (a.length > 60) ojo(`El asunto tiene ${a.length} letras: en el móvil se corta a partir de unas 45-60.`);
    const letras = a.replace(/[^a-záéíóúñü]/gi, "");
    if (letras.length > 6 && letras === letras.toUpperCase()) ojo("El asunto va todo en mayúsculas: suele ir a spam.");
    if (/[!¡]{2,}|\${2,}|€{2,}/.test(a)) ojo("Demasiadas exclamaciones o símbolos de dinero en el asunto.");
    if (/^(re|fwd|rv):/i.test(a)) ojo("Empezar por «Re:» o «Fwd:» sin ser una respuesta engaña al lector y Gmail lo penaliza.");
  }
  if (!c.previo.trim()) ojo("Sin texto de vista previa: el buzón enseñará las primeras palabras del email.");
  if (!palabras && !c.bloques.some((b) => b.t === "imagen")) mal("El email está vacío.");
  else if (c.bloques.some((b) => b.t === "imagen") && palabras < 30) ojo("Casi todo es imagen: añade texto, porque muchos buzones no cargan imágenes y los filtros desconfían.");
  for (const b of c.bloques) {
    if (b.t === "boton" && (!b.texto.trim() || !urlOk(b.url))) mal(`Al botón «${b.texto || "sin texto"}» le falta el texto o un enlace que empiece por https://`);
    if (b.t === "imagen" && !urlOk(b.url)) mal("Hay una imagen sin subir.");
    if (b.t === "imagen" && urlOk(b.url) && !b.alt.trim()) ojo("Una imagen no tiene descripción (se ve cuando no carga).");
  }
  const urls = enlacesDe(c.bloques);
  if (urls.some((u) => /^https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|is\.gd|ow\.ly|rebrand\.ly)\//i.test(u))) ojo("Hay enlaces acortados (bit.ly…): los usa mucho el spam. Pon la dirección completa.");
  if (urls.some((u) => /^http:/i.test(u))) ojo("Hay enlaces sin https.");
  if (urls.some((u) => /^https:\/\/(wa\.me\/message|chat\.whatsapp\.com)\//i.test(u))) ojo("Los enlaces a grupos y los cortos de WhatsApp (wa.me/message/…) cuentan el clic, pero no pueden decirte quién escribe. Usa un botón de WhatsApp con el número.");
  if (c.bloques.some((b) => b.t === "boton" && /^https:\/\/wa\.me\/?(\?|$)/i.test(b.url))) mal("Al botón de WhatsApp le falta el número.");
  if (urls.length > 6) ojo(`Hay ${urls.length} enlaces distintos: con uno o dos se hace más clic y llega mejor.`);
  if (/\{\{\s*nombre\s*\}\}/i.test(c.asunto + texto + c.previo)) ojo("Usa {{nombre|amiga}} o parecido: si no sabemos el nombre, sale lo que pongas detrás de la barra.");
  const hueco = /\[([^\]\n]+)\](?!\()/.exec(`${c.asunto}\n${c.previo}\n${c.bloques.map((b) => ("texto" in b ? b.texto : "")).join("\n")}`);
  if (hueco) mal(`Falta rellenar «[${hueco[1]}]».`);
  const raras = [...(c.asunto + c.previo + texto).matchAll(/\{\{\s*([^}|]*)/g)].map((m) => m[1].trim().toLowerCase()).filter((k) => ![...VARIABLES, ...(sec ? VARIABLES_EVENTO : [])].some((x) => x.k === k) && !(k in vars));
  if (raras.length) mal(VARIABLES_EVENTO.some((x) => x.k === raras[0]) ? `{{${raras[0]}}} solo funciona en los emails de una secuencia con fechas.` : `No existe la variable {{${raras[0]}}}.`);
  return out;
}
