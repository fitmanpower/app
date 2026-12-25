// Deep linking a grupos de WhatsApp para el rotador /wa/<slug>: abre la app de WhatsApp directamente desde los navegadores
// internos de Instagram, Facebook y TikTok y desde Safari/Chrome del móvil, en vez de quedarse en la web de chat.whatsapp.com.
// Funciones puras (sin dependencias) para poder probarlas con `node --test`.

/** Código de invitación de un enlace estándar de grupo (https://chat.whatsapp.com/<CODE>). Cualquier otra cosa → null. */
export function codigoInvitacion(url: string | null | undefined): string | null {
  const m = /^https:\/\/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{10,40})\/?(?:[?#].*)?$/.exec(String(url ?? "").trim());
  return m ? m[1] : null;
}

// Bots que abren el enlace para sacar la vista previa (o rastrear): no cuentan como clic ni hacen rotar.
const BOTS = /facebookexternalhit|facebot|facebookcatalog|meta-externalagent|whatsapp\/|twitterbot|slackbot|slack-imgproxy|googlebot|google-inspectiontool|googleother|adsbot-google|mediapartners-google|bingbot|bingpreview|linkedinbot|telegrambot|discordbot|applebot|pinterestbot|redditbot|skypeuripreview|embedly|vkshare|yandexbot|baiduspider|duckduckbot|petalbot|ahrefsbot|semrushbot|bytespider|crawler|spider|preview|curl\/|wget\/|python-requests|python-urllib|axios\/|node-fetch|go-http-client|okhttp|headlesschrome|lighthouse|\bbot\b|\bbot\//i;

/** ¿Es un bot de previsualización o un rastreador? Sin user-agent también se trata como bot. */
export function esBot(ua: string | null | undefined): boolean {
  const u = String(ua ?? "");
  return !u.trim() || BOTS.test(u);
}

export type Plataforma = "ios" | "android" | "desktop";
export function plataforma(ua: string | null | undefined): Plataforma {
  const u = String(ua ?? "");
  if (/iPhone|iPad|iPod/i.test(u)) return "ios";
  if (/Android/i.test(u)) return "android";
  return "desktop";
}

export type AppInterna = "instagram" | "facebook" | "tiktok" | null;
/** Navegador interno de una app (Instagram, Facebook/Messenger, TikTok) o null si es un navegador normal. */
export function appInterna(ua: string | null | undefined): AppInterna {
  const u = String(ua ?? "");
  if (/Instagram/i.test(u)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|FBDV|MessengerForiOS|\bMessenger\b/i.test(u)) return "facebook";
  if (/musical_ly|BytedanceWebview|TikTok|trill_|ByteLocale/i.test(u)) return "tiktok";
  return null;
}

export type Destino = { https: string; esquema: string; intent: string };
/** Las tres formas de abrir el grupo: web (respaldo), esquema de la app (iOS y Android) e intent de Android. */
export function urlsGrupo(codigo: string): Destino {
  const https = `https://chat.whatsapp.com/${codigo}`;
  return {
    https,
    esquema: `whatsapp://chat?code=${codigo}`,
    // Sin package=com.whatsapp: así también abre WhatsApp Business.
    intent: `intent://chat.whatsapp.com/${codigo}#Intent;scheme=https;S.browser_fallback_url=${encodeURIComponent(https)};end`,
  };
}

export type Respuesta = { tipo: "302"; url: string } | { tipo: "puente"; plataforma: "ios" | "android"; codigo: string; urls: Destino };
/** Qué responder a una persona (no bot): 302 directo o página puente con deep link. */
export function decidir(destino: string, ua: string | null | undefined, deepLinking: boolean): Respuesta {
  const codigo = codigoInvitacion(destino);
  const p = plataforma(ua);
  if (!deepLinking || !codigo || p === "desktop") return { tipo: "302", url: codigo ? urlsGrupo(codigo).https : destino };
  return { tipo: "puente", plataforma: p, codigo, urls: urlsGrupo(codigo) };
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Página puente (< 5 KB, sin nada externo): intenta abrir la app al cargar y deja siempre un botón para abrirla a mano. */
export function paginaPuente(p: "ios" | "android", u: Destino, titulo = "Grupo de WhatsApp"): string {
  // Pasos: iOS → esquema; Android → intent y, si la página sigue a la vista, esquema. Al final, la web de WhatsApp.
  const pasos = JSON.stringify(p === "ios" ? [u.esquema] : [u.intent, u.esquema]);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(titulo)}</title>
<style>body{margin:0;font-family:-apple-system,system-ui,Segoe UI,Roboto,sans-serif;background:#f0f2f5;color:#111;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center}main{padding:24px;max-width:360px}.l{width:64px;height:64px;border-radius:50%;background:#25d366;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:34px;font-weight:700}h1{font-size:20px;margin:16px 0 8px}p{color:#555;font-size:15px;margin:0 0 20px}a.b{display:block;background:#25d366;color:#fff;text-decoration:none;font-weight:700;font-size:18px;padding:16px;border-radius:12px}small{display:block;margin-top:14px;color:#777}</style></head>
<body><main><div class="l">✓</div><h1>${esc(titulo)}</h1><p>Abriendo WhatsApp…</p>
<a class="b" id="b" href="${esc(u.https)}">Abrir WhatsApp ahora</a><small>Si WhatsApp no se abre automáticamente, pulsa el botón.</small></main>
<script>(function(){var s=${pasos},w=${JSON.stringify(u.https)},i=0,t,fue=false;
function oculto(){fue=true;clearTimeout(t)}
document.addEventListener("visibilitychange",function(){if(document.hidden)oculto()});
window.addEventListener("pagehide",oculto);window.addEventListener("blur",function(){setTimeout(function(){if(document.hidden)oculto()},200)});
function paso(){if(fue)return;if(i<s.length){var u=s[i++];try{window.location.href=u}catch(e){}t=setTimeout(paso,1500)}else if(!document.hidden){window.location.replace(w)}}
paso()})();</script></body></html>`;
}

/** Respuesta para bots de vista previa: solo metadatos OG, sin contar clic. */
export function paginaBot(titulo: string, url: string): string {
  const t = esc(titulo);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${t}</title><meta property="og:type" content="website"><meta property="og:title" content="${t}"><meta property="og:description" content="Únete al grupo de WhatsApp."><meta property="og:url" content="${esc(url)}"><meta name="twitter:card" content="summary"><meta name="robots" content="noindex"></head><body>${t}</body></html>`;
}

/** Datos del clic para el evento de Meta: IP, fbc (cookie _fbc o el fbclid que añade el anuncio), fbp y la dirección sin parámetros. */
export function datosMeta(req: Request, ahora = Date.now()): { ip?: string; fbc?: string; fbp?: string; url: string } {
  const u = new URL(req.url);
  const galleta = (n: string) => {
    const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${n}=([^;]+)`));
    return m ? decodeURIComponent(m[1]).slice(0, 300) : undefined;
  };
  const fbclid = u.searchParams.get("fbclid")?.trim();
  const fbc = galleta("_fbc") ?? (fbclid && /^[\w-]{10,500}$/.test(fbclid) ? `fb.1.${ahora}.${fbclid}` : undefined);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || undefined;
  return { ...(ip ? { ip: ip.slice(0, 60) } : {}), ...(fbc ? { fbc } : {}), ...(galleta("_fbp") ? { fbp: galleta("_fbp") } : {}), url: `${u.origin}${u.pathname}` };
}
