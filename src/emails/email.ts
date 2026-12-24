// Contenido de un email → HTML y texto, con enlaces medidos y baja con un clic. Sin dependencias: lo usan el panel (vista previa)
// y la función mkt-emails (copia: npm run copiar-emails). HTML sencillo a propósito: tabla de una columna y estilos en línea,
// que es lo que se ve bien en Gmail, Outlook y Apple Mail y lo que menos filtros de spam dispara.

// El diseño (logo, colores, letra) va en un bloque más, «estilo»: cada email lleva el suyo. Sin él sale como una carta sencilla.

export type Alin = "izq" | "centro" | "der";
export type Estilo = {
  logo?: string; logoAncho?: number; logoAlin?: Alin; /** Línea de color arriba del todo. */ franja?: boolean;
  color?: string; /** Fondo de fuera; blanco = sin tarjeta. */ fondo?: string; fuente?: "moderna" | "clasica" | "suave"; boton?: "suave" | "pildora" | "recto";
};
export type Bloque = { id: string } & (
  | { t: "titulo"; texto: string; tam?: "g" | "m" | "p"; alin?: Alin }
  | { t: "texto"; texto: string }                          // **negrita** *cursiva* __subrayado__ ~~tachado~~ [texto](https://…), «- » o «1. » listas, «[centro] » alineado
  | { t: "boton"; texto: string; url: string; alin?: Alin; borde?: boolean; ancho?: boolean }
  | { t: "imagen"; url: string; alt: string; enlace?: string; pct?: number; alin?: Alin }
  | { t: "video"; url: string; portada: string; texto: string }
  | { t: "lado"; url: string; alt: string; texto: string; enlace?: string; der?: boolean }   // imagen al lado de un texto
  | { t: "destacado"; texto: string }
  | { t: "testimonio"; texto: string; autor: string; foto?: string }
  | { t: "redes"; redes: { n: string; url: string }[] }
  | { t: "linea" }
  | { t: "espacio"; alto?: number }
  | ({ t: "estilo" } & Estilo)
);
export const estiloDe = (bs: Bloque[]): Estilo => (bs.find((b) => b.t === "estilo") as Estilo | undefined) ?? {};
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
  const de = (b: Bloque): Bloque => {
    if (b.t === "estilo") return b;
    if (b.t === "redes") return { ...b, redes: b.redes.map((y) => ({ ...y, url: x(y.url) })) };
    return { ...b, ...("url" in b ? { url: x(b.url) } : {}), ...("enlace" in b && b.enlace ? { enlace: x(b.enlace) } : {}), ...("texto" in b && b.t !== "boton" ? { texto: x(b.texto) } : {}) };
  };
  return { ...c, bloques: c.bloques.map(de) };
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

const ENLACE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g;
/** Una dirección escrita tal cual también es un enlace (y así se mide). */
const sueltos = (s: string) => s.replace(/(^|[\s«"'])(https?:\/\/[^\s<>"')\]]*[^\s<>"')\].,;:!?*])/g, "$1[$2]($2)");

/** Enlaces del email en orden y sin repetir: su posición es el número que se mide. */
export function enlacesDe(bs: Bloque[]): string[] {
  const out: string[] = [];
  const mete = (u?: string) => { const x = (u ?? "").trim(); if (urlOk(x) && !out.includes(x)) out.push(x); };
  for (const b of bs) {
    if (b.t === "boton" || b.t === "video") mete(b.url);
    else if (b.t === "imagen" || b.t === "lado") mete(b.enlace);
    else if (b.t === "redes") b.redes.forEach((x) => mete(x.url));
    if (b.t === "texto" || b.t === "lado" || b.t === "destacado" || b.t === "testimonio") for (const m of sueltos(b.texto).matchAll(ENLACE)) mete(m[2]);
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

export const FUENTES: Record<NonNullable<Estilo["fuente"]>, string> = { moderna: "Helvetica,Arial,sans-serif", clasica: "Georgia,'Times New Roman',serif", suave: "'Trebuchet MS',Verdana,sans-serif" };
export const TAMANOS = { g: 32, m: 24, p: 19 };
export const COLOR = "#f9b900";
const RADIO = { suave: 8, pildora: 40, recto: 0 }, LADO = { izq: "left", centro: "center", der: "right" };
const hex = (c: string | undefined, si: string) => (/^#[0-9a-f]{6}$/i.test(c ?? "") ? c! : si);
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Negro o blanco, lo que mejor se lea encima de ese color. */
export const encima = (c: string) => { const [r, g, b] = rgb(hex(c, "#ffffff")); return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? "#111111" : "#ffffff"; };
/** El mismo color muy suave, para fondos. */
export const claro = (c: string) => "#" + rgb(c).map((x) => Math.round(255 - (255 - x) * 0.13).toString(16).padStart(2, "0")).join("");
export const esTarjeta = (e: Estilo) => hex(e.fondo, "#ffffff").toLowerCase() !== "#ffffff";
/** Portada de un vídeo: la que se suba o, si es de YouTube, la suya. */
export function portadaDe(b: { url: string; portada: string }): string {
  if (b.portada) return b.portada;
  const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})/.exec(b.url);
  return m ? `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` : "";
}
const ALIN = /^\[(centro|derecha|justificar)\]\s?/, CSS_ALIN: Record<string, string> = { centro: "center", derecha: "right", justificar: "justify" };

/** Pinta los bloques de un email. Lo usan el email entero y el lienzo del editor, para que se vea igual en los dos sitios. */
export function pintor(e: Estilo, d: Datos, href: (u: string) => string = (u) => u.trim()) {
  const v = (s: string) => variables(s, d), color = hex(e.color, COLOR), radio = RADIO[e.boton ?? "suave"], letra = `font-family:${FUENTES[e.fuente ?? "moderna"]}`;
  const formato = (s: string) => s.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/__(.+?)__/g, "<u>$1</u>").replace(/~~(.+?)~~/g, "<s>$1</s>").replace(/\*(.+?)\*/g, "<em>$1</em>");
  /** Una línea con marcas → HTML. Los enlaces se apartan antes para que un «*» o «_» de la dirección no se tome por formato. */
  const linea = (s: string) => {
    const hs: string[] = [];
    const con = sueltos(s).replace(ENLACE, (_, t: string, u: string) => { const x = esc(limpiar(v(t))); hs.push(`<a href="${esc(href(u))}" style="color:#1a5fb4;text-decoration:underline">${t === u ? x : formato(x)}</a>`); return `\u0001${hs.length - 1}\u0001`; });
    return formato(esc(limpiar(v(con)))).replace(/\u0001(\d+)\u0001/g, (_, i: string) => hs[+i] ?? "");
  };
  const UL = /^\s*[-•]\s+/, OL = /^\s*\d+[.)]\s+/;
  /** Párrafos (separados por una línea vacía), con sus listas. El último va sin margen: el hueco lo pone el bloque. */
  const parrafos = (s: string) => {
    const out: ((m: number) => string)[] = [];
    for (const p of s.replace(/\r/g, "").split(/\n\s*\n/)) {
      let grupo: string[] = [], tipo = "";
      const cerrar = () => {
        const g = grupo, t = tipo; grupo = []; if (!g.length) return;
        if (t === "p") { const a = ALIN.exec(g[0])?.[1]; out.push((m) => `<p style="margin:0 0 ${m}px${a ? `;text-align:${CSS_ALIN[a]}` : ""}">${g.map((l) => linea(l.replace(ALIN, ""))).join("<br>")}</p>`); }
        else out.push((m) => `<${t} style="margin:0 0 ${m}px;padding:0 0 0 24px">${g.map((l) => `<li style="margin:0 0 6px">${linea(l.replace(t === "ul" ? UL : OL, ""))}</li>`).join("")}</${t}>`);
      };
      for (const l of p.split("\n").filter((x) => x.trim())) { const t = UL.test(l) ? "ul" : OL.test(l) ? "ol" : "p"; if (t !== tipo) { cerrar(); tipo = t; } grupo.push(l); }
      cerrar();
    }
    return out.map((f, i) => f(i === out.length - 1 ? 0 : 16)).join("");
  };
  const plano = (s: string) => limpiarLineas(v(sueltos(s).split("\n").map((l) => l.replace(ALIN, "")).join("\n").replace(ENLACE, (_, t: string, u: string) => (t === u ? href(u) : `${t} (${href(u)})`)).replace(/\*\*(.+?)\*\*/g, "$1").replace(/~~(.+?)~~/g, "$1").replace(/\*(.+?)\*/g, "$1")));
  const con = (u: string | undefined, dentro: string) => (u && urlOk(u) ? `<a href="${esc(href(u))}" style="text-decoration:none">${dentro}</a>` : dentro);
  const foto = (u: string, alt: string, ancho: number, redondo = 8, extra = "") => `<img src="${esc(u.trim())}" alt="${esc(alt)}" width="${ancho}" style="display:block;width:100%;max-width:${ancho}px;height:auto;border:0;border-radius:${redondo}px${extra}">`;
  const tabla = (dentro: string, estilo = "", resto = "") => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"${resto}${estilo ? ` style="${estilo}"` : ""}>${dentro}</table>`;

  /** null = el bloque está a medias y no se envía. pie = hueco que deja debajo. */
  const bloque = (b: Bloque): { html: string; txt: string; pie: number } | null => {
    switch (b.t) {
      case "titulo": return b.texto.trim() ? { html: `<h1 style="margin:0;font-size:${TAMANOS[b.tam ?? "m"]}px;line-height:1.25;font-weight:bold;color:#111111;text-align:${LADO[b.alin ?? "izq"]};${letra}">${linea(b.texto)}</h1>`, txt: plano(b.texto).toUpperCase(), pie: 16 } : null;
      case "texto": return b.texto.trim() ? { html: parrafos(b.texto), txt: plano(b.texto), pie: 20 } : null;
      case "boton": {
        if (!b.texto.trim() || !urlOk(b.url)) return null;
        const a = `<a href="${esc(href(b.url))}" style="display:block;padding:15px 28px;font-size:16px;line-height:1.25;font-weight:bold;color:${b.borde ? "#111111" : encima(color)};text-decoration:none;text-align:center;${letra}">${esc(limpiar(v(b.texto)))}</a>`;
        return { html: tabla(`<tr><td align="center"${b.borde ? "" : ` bgcolor="${color}"`} style="border-radius:${radio}px;${b.borde ? `border:2px solid ${color}` : `background:${color}`};mso-padding-alt:15px 28px">${a}</td></tr>`, "border-collapse:separate", ` align="${b.ancho ? "center" : LADO[b.alin ?? "izq"]}"${b.ancho ? ' width="100%"' : ""}`) + '<div style="clear:both;font-size:0;line-height:0">&nbsp;</div>', txt: `${limpiar(v(b.texto))}: ${href(b.url)}`, pie: 24 };
      }
      case "imagen": {
        if (!urlOk(b.url)) return null;
        const w = Math.round(536 * Math.min(100, Math.max(10, b.pct ?? 100)) / 100), al = b.alin ?? "centro";
        return { html: con(b.enlace, foto(b.url, b.alt, w, 8, al === "izq" ? "" : al === "der" ? ";margin:0 0 0 auto" : ";margin:0 auto")), txt: !b.alt ? "" : b.enlace && urlOk(b.enlace) ? `${b.alt}: ${href(b.enlace)}` : b.alt, pie: 20 };
      }
      case "video": {
        const p = portadaDe(b), t = limpiar(v(b.texto)) || "Ver el vídeo"; if (!urlOk(b.url)) return null;
        return { html: con(b.url, `${p ? foto(p, t, 536, 0, ";border-radius:8px 8px 0 0") : ""}<span style="display:block;background:#111111;color:#ffffff;font-size:16px;line-height:1.3;font-weight:bold;text-align:center;padding:14px 16px;border-radius:${p ? "0 0 8px 8px" : "8px"};${letra}"><span style="color:${color}">&#9654;</span>&nbsp; ${esc(t)}</span>`), txt: `${t}: ${href(b.url)}`, pie: 24 };
      }
      case "lado": {
        if (!urlOk(b.url) || !b.texto.trim()) return null;
        const i = `<td class="col" width="220" valign="top" style="width:220px;padding:0 0 12px">${con(b.enlace, foto(b.url, b.alt, 220))}</td>`, hueco = '<td class="col" width="20" style="width:20px;font-size:0;line-height:0">&nbsp;</td>', t = `<td class="col" valign="top" style="font-size:16px;line-height:1.6;color:#222222;${letra}">${parrafos(b.texto)}</td>`;
        return { html: tabla(`<tr>${b.der ? t + hueco + i : i + hueco + t}</tr>`, "", ' width="100%"'), txt: plano(b.texto), pie: 20 };
      }
      case "destacado": return b.texto.trim() ? { html: tabla(`<tr><td style="background:${claro(color)};border-left:4px solid ${color};border-radius:0 8px 8px 0;padding:18px 20px;font-size:16px;line-height:1.6;color:#222222;${letra}">${parrafos(b.texto)}</td></tr>`, "border-collapse:separate", ` width="100%" bgcolor="${claro(color)}"`), txt: plano(b.texto), pie: 24 } : null;
      case "testimonio": {
        if (!b.texto.trim()) return null;
        const cara = b.foto && urlOk(b.foto) ? `<td width="56" style="width:56px;padding:0 12px 0 0"><img src="${esc(b.foto.trim())}" alt="" width="44" height="44" style="display:block;width:44px;height:44px;border:0;border-radius:22px;object-fit:cover"></td>` : "";
        return { html: tabla(`<tr><td style="border:1px solid #e3e3e3;border-radius:12px;padding:20px 22px;font-size:16px;line-height:1.6;color:#222222;${letra}"><div style="font-size:16px;line-height:1;color:${color};margin:0 0 10px">&#9733;&#9733;&#9733;&#9733;&#9733;</div>${parrafos(b.texto)}${b.autor.trim() || cara ? tabla(`<tr>${cara}<td style="font-size:14px;line-height:1.4;font-weight:bold;color:#111111;${letra}">${linea(b.autor)}</td></tr>`, "margin:14px 0 0") : ""}</td></tr>`, "border-collapse:separate", ' width="100%"'), txt: `«${plano(b.texto)}»${b.autor.trim() ? `\n${plano(b.autor)}` : ""}`, pie: 24 };
      }
      case "redes": {
        const rs = b.redes.filter((x) => x.n.trim() && urlOk(x.url)); if (!rs.length) return null;
        return { html: `<p style="margin:0;text-align:center;font-size:14px;line-height:2">${rs.map((x) => `<a href="${esc(href(x.url))}" style="color:#111111;font-weight:bold;text-decoration:underline">${esc(x.n.trim())}</a>`).join(" &nbsp;&middot;&nbsp; ")}</p>`, txt: rs.map((x) => `${x.n.trim()}: ${href(x.url)}`).join("\n"), pie: 20 };
      }
      case "linea": return { html: '<div style="border-top:1px solid #e3e3e3;font-size:0;line-height:0;height:1px">&nbsp;</div>', txt: "----------", pie: 24 };
      case "espacio": return { html: `<div style="height:${b.alto ?? 24}px;font-size:0;line-height:0">&nbsp;</div>`, txt: "", pie: 0 };
      case "estilo": return null;
    }
  };
  return { bloque, letra, color, fondo: hex(e.fondo, "#ffffff"), tabla };
}

export function renderizar(c: Contenido, d: Datos, marca: Marca, r: Rutas): { asunto: string; html: string; texto: string } {
  const enlaces = enlacesDe(c.bloques), e = estiloDe(c.bloques), tarjeta = esTarjeta(e);
  const p = pintor(e, d, (u) => { const n = enlaces.indexOf(u.trim()); return n >= 0 && r.clic ? r.clic(n) : u.trim(); });
  const hechos = c.bloques.map(p.bloque).filter((x) => x !== null), letra = p.letra, v = (s: string) => variables(s, d);
  const logo = e.logo && urlOk(e.logo) ? `<tr><td align="${LADO[e.logoAlin ?? "centro"]}" style="padding:0 0 24px"><img src="${esc(e.logo.trim())}" alt="${esc(marca.remitente)}" width="${e.logoAncho ?? 120}" style="display:block;width:${e.logoAncho ?? 120}px;max-width:100%;height:auto;border:0"></td></tr>` : "";
  const filas = hechos.map((x, i) => `<tr><td align="left" style="padding:0 0 ${i === hechos.length - 1 ? 0 : x.pie}px;font-size:16px;line-height:1.6;color:#222222;${letra}">${x.html}</td></tr>`).join("");
  const suave = encima(p.fondo) === "#ffffff" ? "#d0d0d0" : "#6b6b6b";
  const pie = `${esc(marca.remitente)} &middot; ${esc(marca.direccion)}<br>Recibes este email porque te apuntaste con ${esc(d.email ?? "tu email")}.<br><a href="${esc(r.baja)}" style="color:${suave};text-decoration:underline">Darme de baja</a>`;
  const previo = limpiar(v(c.previo)), ancho = ' width="100%"';
  const franja = e.franja ? `<tr><td bgcolor="${p.color}" style="background:${p.color};height:6px;font-size:0;line-height:0${tarjeta ? ";border-radius:12px 12px 0 0" : ""}">&nbsp;</td></tr>` : "";
  const dentro = `${franja}<tr><td class="caja" bgcolor="#ffffff" style="background:#ffffff;padding:32px;${tarjeta ? `border-radius:${e.franja ? "0 0 12px 12px" : "12px"}` : ""}">${p.tabla(logo + filas, "", ancho)}</td></tr>
<tr><td class="caja" align="${tarjeta ? "center" : "left"}" style="padding:${tarjeta ? "24px 32px 8px" : "0 32px 24px"}"><div style="${tarjeta ? "" : "border-top:1px solid #e3e3e3;padding-top:20px;"}font-size:12px;line-height:1.6;color:${suave};${letra}">${pie}</div></td></tr>`;
  return {
    asunto: limpiar(v(c.asunto)).replace(/[\r\n]+/g, " "),
    html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(limpiar(v(c.asunto)))}</title><style>@media(max-width:480px){.fuera{padding:${tarjeta ? "16px 10px" : "0"}!important}.caja{padding-left:20px!important;padding-right:20px!important}.col{display:block!important;width:100%!important}}</style></head><body style="margin:0;padding:0;background:${p.fondo}">${previo ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(previo)}</div>` : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${p.fondo}" style="background:${p.fondo}"><tr><td class="fuera" align="center" style="padding:${tarjeta ? "32px 16px" : "0"}"><!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->${p.tabla(dentro, "max-width:600px;border-collapse:separate", ancho)}<!--[if mso]></td></tr></table><![endif]--></td></tr></table>${r.pixel ? `<img src="${esc(r.pixel)}" width="1" height="1" alt="" style="display:block;border:0">` : ""}</body></html>`,
    texto: `${hechos.map((x) => x.txt).filter(Boolean).join("\n\n")}\n\n--\n${marca.remitente} · ${marca.direccion}\nDarme de baja: ${r.baja}\n`,
  };
}
const limpiarLineas = (s: string) => s.split("\n").map((l) => limpiar(l)).join("\n");

/** Fallos y consejos antes de enviar. «mal» impide programarlo; «ojo» solo avisa. sec = email de una secuencia (puede usar la fecha);
 *  vars = variables del lanzamiento, si la secuencia va con un embudo. */
export function revisar(orig: Contenido, sec = false, vars: Record<string, string> = {}): { nivel: "mal" | "ojo"; t: string }[] {
  const c = sec || Object.keys(vars).length ? conEvento(orig, { at: "", enlace: "https://ejemplo.com/enlace", vars }) : orig;
  const out: { nivel: "mal" | "ojo"; t: string }[] = [];
  const mal = (t: string) => out.push({ nivel: "mal", t }), ojo = (t: string) => out.push({ nivel: "ojo", t });
  const texto = c.bloques.map((b) => ("texto" in b ? b.texto : "") + (b.t === "testimonio" ? ` ${b.autor}` : "")).join("\n");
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
  if (!palabras && !c.bloques.some((b) => b.t === "imagen" || b.t === "video")) mal("El email está vacío.");
  else if (c.bloques.some((b) => b.t === "imagen") && palabras < 30) ojo("Casi todo es imagen: añade texto, porque muchos buzones no cargan imágenes y los filtros desconfían.");
  for (const b of c.bloques) {
    if (b.t === "boton" && (!b.texto.trim() || !urlOk(b.url))) mal(`Al botón «${b.texto || "sin texto"}» le falta el texto o un enlace que empiece por https://`);
    if ((b.t === "imagen" || b.t === "lado") && !urlOk(b.url)) mal("Hay una imagen sin subir.");
    if (b.t === "lado" && urlOk(b.url) && !b.texto.trim()) mal("Falta el texto que va al lado de una imagen.");
    if ((b.t === "imagen" || b.t === "lado") && b.enlace?.trim() && !urlOk(b.enlace)) mal("El enlace de una imagen tiene que empezar por https://");
    if (b.t === "video" && !urlOk(b.url)) mal("Al vídeo le falta su enlace.");
    else if (b.t === "video" && !portadaDe(b)) ojo("El vídeo no tiene portada: sube una para que den ganas de pulsar.");
    if (b.t === "redes" && !b.redes.some((x) => x.n.trim() && urlOk(x.url))) mal("Faltan los enlaces de tus redes.");
    if ((b.t === "imagen" || b.t === "lado") && urlOk(b.url) && !b.alt.trim()) ojo("Una imagen no tiene descripción (se ve cuando no carga).");
  }
  const urls = enlacesDe(c.bloques);
  if (urls.some((u) => /^https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|is\.gd|ow\.ly|rebrand\.ly)\//i.test(u))) ojo("Hay enlaces acortados (bit.ly…): los usa mucho el spam. Pon la dirección completa.");
  if (urls.some((u) => /^http:/i.test(u))) ojo("Hay enlaces sin https.");
  if (urls.some((u) => /^https:\/\/(wa\.me\/message|chat\.whatsapp\.com)\//i.test(u))) ojo("Los enlaces a grupos y los cortos de WhatsApp (wa.me/message/…) cuentan el clic, pero no pueden decirte quién escribe. Usa un botón de WhatsApp con el número.");
  if (c.bloques.some((b) => b.t === "boton" && /^https:\/\/wa\.me\/?(\?|$)/i.test(b.url))) mal("Al botón de WhatsApp le falta el número.");
  if (urls.length > 6) ojo(`Hay ${urls.length} enlaces distintos: con uno o dos se hace más clic y llega mejor.`);
  if (/\{\{\s*nombre\s*\}\}/i.test(c.asunto + texto + c.previo)) ojo("Usa {{nombre|amiga}} o parecido: si no sabemos el nombre, sale lo que pongas detrás de la barra.");
  const hueco = /\[(?!(?:centro|derecha|justificar)\])([^\]\n]+)\](?!\()/.exec(`${c.asunto}\n${c.previo}\n${texto}`);
  if (hueco) mal(`Falta rellenar «[${hueco[1]}]».`);
  const raras = [...(c.asunto + c.previo + texto).matchAll(/\{\{\s*([^}|]*)/g)].map((m) => m[1].trim().toLowerCase()).filter((k) => ![...VARIABLES, ...(sec ? VARIABLES_EVENTO : [])].some((x) => x.k === k) && !(k in vars));
  if (raras.length) mal(VARIABLES_EVENTO.some((x) => x.k === raras[0]) ? `{{${raras[0]}}} solo funciona en los emails de una secuencia con fechas.` : `No existe la variable {{${raras[0]}}}.`);
  return out;
}
