// Qué clics cuentan en Comunidades: fuera las visitas de Meta (revisión de anuncios) y las repetidas de la misma persona.
// Funciones puras para poder probarlas con `node --test`.

// Redes de Meta (AS32934). Al revisar un anuncio abre la página y pulsa el botón con aspecto de Chrome o Safari normal y
// con fbclid: solo se distingue por la IP. Una persona nunca sale por aquí, aunque venga del navegador de Instagram.
const V4 = ["31.13.24.0/21", "31.13.64.0/18", "45.64.40.0/22", "57.141.0.0/16", "57.144.0.0/14", "66.220.144.0/20", "69.63.176.0/20",
  "69.171.224.0/19", "74.119.76.0/22", "102.132.96.0/20", "103.4.96.0/22", "129.134.0.0/16", "157.240.0.0/16", "163.70.128.0/17",
  "173.252.64.0/18", "179.60.192.0/22", "185.60.216.0/22", "185.89.216.0/22", "204.15.20.0/22"];
const V6 = /^(2a03:288[0-7]|2401:db00|2620:0:1c[0-9a-f]{2}|2c0f:ef78):/i;

const num = (ip: string): number | null => {
  const p = ip.split(".");
  if (p.length !== 4 || !p.every((x) => /^\d{1,3}$/.test(x) && +x < 256)) return null;
  return p.reduce((n, x) => n * 256 + +x, 0);
};
const REDES = V4.map((r) => {
  const [base, bits] = r.split("/");
  const tam = 2 ** (32 - +bits);
  return { desde: num(base)!, hasta: num(base)! + tam - 1 };
});

/** ¿La IP es de los servidores de Meta? */
export function esIpMeta(ip: string | null | undefined): boolean {
  const t = String(ip ?? "").trim().replace(/^::ffff:/i, "");
  const n = num(t);
  return n === null ? V6.test(t) : REDES.some((r) => n >= r.desde && n <= r.hasta);
}

/** IP de quien visita (Vercel la pone la primera de x-forwarded-for). */
export const ipDe = (h: Headers): string => (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";

const GALLETA = "wa_visto";
/** Marca de «ya ha pulsado este enlace»: dura un día, solo vale para ese enlace y no identifica a nadie. */
export const marcaVisto = (ruta: string): string => `${GALLETA}=1; Path=${ruta}; Max-Age=86400; HttpOnly; Secure; SameSite=Lax`;
export const yaVisto = (h: Headers): boolean => /(?:^|;\s*)wa_visto=1(?:;|$)/.test(h.get("cookie") ?? "");

/** Por qué un clic no suma: lo ha hecho Meta, o esa persona ya había pulsado este enlace hoy. null = cuenta. */
export function descarte(h: Headers): "meta" | "repe" | null {
  return esIpMeta(ipDe(h)) ? "meta" : yaVisto(h) ? "repe" : null;
}
