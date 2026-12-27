// Página pública de una landing como HTML puro (sin React en el navegador): lo más rápido posible.
// Los datos se guardan en caché por dirección y se renuevan al publicar (acciones.ts → updateTag).
import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { createElement } from "react";
import { aHtml } from "./html";
import { conLanzamiento, normalizar, varianteDe, type ABPublico, type DatosLanz, type Landing } from "./modelo";
import { Render, fondoDe, optim, urlFuente } from "./Render";
import { CSS_LANDING } from "./estilos";

export const tagLanding = (slug: string) => `lp:${slug}`;
/** Versión del archivo del navegador: cambiarla cuando cambie public/lp/lp-N.js. */
export const JS_LANDING = "/lp/lp-1.js";

type Publica = { nombre: string; contenido: unknown; publicado_at: string | null; ab: ABPublico };

export async function leerPublica(slug: string): Promise<Publica | null> {
  "use cache";
  cacheTag(tagLanding(slug));
  cacheLife("hours");
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("mkt_lan_publica", { s: slug });
  if (error) throw new Error(error.message); // no guardar en caché un fallo pasajero
  return data && typeof data === "object" ? (data as Publica) : null;
}

/** Fechas y variables del lanzamiento que toca, para las landings unidas a un embudo. Se renueva cada minuto: así, al empezar una clase, pasa sola al siguiente. */
async function leerLanz(slug: string, v: string | null): Promise<DatosLanz | null> {
  "use cache";
  cacheTag(tagLanding(slug));
  cacheLife("minutes");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("mkt_lan_vars", { s: slug, v });
  if (error) throw new Error(error.message);
  return data as DatosLanz | null;
}
export const ponerLanz = async (slug: string, v: string | null, l: Landing) => l.ajustes.embudo ? conLanzamiento(l, await leerLanz(slug, v), true) : l;

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** JSON dentro de <script>: sin «</script>» ni comentarios HTML. */
const jsonSeguro = (x: unknown) => JSON.stringify(x).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** Elige la versión (A/B) que le toca al cubo y devuelve su contenido. */
export function versionDe(p: Publica, cubo: number): { v: string | null; l: Landing } {
  const vs = (p.ab?.variantes ?? []).filter((x) => x.contenido);
  if (!p.ab || !vs.length) return { v: null, l: normalizar(p.contenido) };
  const ids = ["a", ...vs.map((x) => x.id)];
  const v = varianteDe(ids, p.ab.pesos ?? {}, cubo);
  const c = v === "a" ? p.contenido : vs.find((x) => x.id === v)?.contenido;
  return { v, l: normalizar(c ?? p.contenido) };
}

/** HTML completo de la landing. prueba = vista previa (no cuenta visitas ni dispara el píxel). */
export function htmlLanding({ slug, nombre, l, v, prueba = false, aviso }: { slug: string; nombre: string; l: Landing; v: string | null; prueba?: boolean; aviso?: string }): string {
  const a = l.ajustes, titulo = a.titulo || nombre;
  const cuerpo = aHtml(createElement(Render, { landing: l, publica: true }));
  const imagen = a.imagen || "https://team.fitmanpower.com/og-fitmanpower-2.png";
  // Lo primero que se ve (fondo de la primera sección o su primera imagen) se pide antes que nada.
  const s0 = l.secciones.find((s) => !s.ocultar);
  const precarga: string[] = [];
  if (s0?.fondoImagen) {
    precarga.push(`<link rel="preload" as="image" href="${esc(optim(s0.fondoImagen, 828))}" media="(max-width:720px)" fetchpriority="high">`);
    precarga.push(`<link rel="preload" as="image" href="${esc(optim(s0.fondoImagen, 1920))}" media="(min-width:721px)" fetchpriority="high">`);
  }
  // Fondos más ligeros en el móvil.
  const fondosMovil = l.secciones.filter((s) => s.fondoImagen).map((s) => `#${s.id}{background:${fondoDe(s, 828)} !important}`).join("");
  const cfg = {
    slug, v, prueba, pixel: !prueba && a.pixelMeta && /^\d{6,20}$/.test(a.pixelMeta.trim()) ? a.pixelMeta.trim() : null,
    cabecera: !prueba && a.codigoCabecera?.trim() ? a.codigoCabecera : null,
    emergente: a.emergente?.slug ? { tipo: a.emergente.tipo, slug: a.emergente.slug, titulo: a.emergente.titulo ?? "" } : null,
    sb: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
  const fuente = urlFuente(a.fuente);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#ffffff">
<title>${esc(titulo)}</title>${a.descripcion ? `<meta name="description" content="${esc(a.descripcion)}">` : ""}
<meta name="robots" content="${a.indexar && !prueba ? "index,follow" : "noindex"}">
<meta property="og:type" content="website"><meta property="og:site_name" content="FitManPower"><meta property="og:title" content="${esc(titulo)}">
${a.descripcion ? `<meta property="og:description" content="${esc(a.descripcion)}">` : ""}<meta property="og:image" content="${esc(imagen)}">
<link rel="icon" href="${esc(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/mkt-portadas/marca/logo.webp`)}">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${precarga.join("")}
<link rel="stylesheet" href="${esc(fuente)}" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="${esc(fuente)}"></noscript>
<style>${CSS_LANDING}@media (max-width:720px){${fondosMovil}}</style>
<script id="lp-cfg" type="application/json">${jsonSeguro(cfg)}</script>
<script src="${JS_LANDING}" defer></script>
</head><body><div class="lp-publica">${aviso ? `<div class="lp-aviso-prueba">${esc(aviso)}</div>` : ""}${cuerpo}</div></body></html>`;
}

export const htmlNoExiste = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>FitManPower</title><style>${CSS_LANDING}</style></head><body><div class="lp-no"><b>Esta página no existe o ya no está disponible.</b></div></body></html>`;
