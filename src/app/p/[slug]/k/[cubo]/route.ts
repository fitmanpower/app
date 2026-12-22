// Página pública de una landing (team.fitmanpower.com/p/<slug>): proxy.ts trae aquí cada visita con su «cubo» (0-9),
// que decide la versión del test A/B. La respuesta es HTML puro y la guarda la CDN un minuto (luego se renueva sola).
import { htmlLanding, htmlNoExiste, leerPublica, ponerLanz, versionDe } from "@/landings/servidor";

const CABECERAS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "public, max-age=0, must-revalidate",
  "cdn-cache-control": "public, s-maxage=60, stale-while-revalidate=604800",
};

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; cubo: string }> }) {
  const { slug, cubo } = await params;
  const p = await leerPublica(slug).catch(() => undefined);
  if (p === undefined) return new Response(htmlNoExiste, { status: 503, headers: { ...CABECERAS, "cdn-cache-control": "no-store" } });
  if (!p) return new Response(htmlNoExiste, { status: 404, headers: { ...CABECERAS, "cdn-cache-control": "public, s-maxage=30" } });
  const { v, l } = versionDe(p, Number(cubo) || 0);
  if (!l.ajustes.embudo) return new Response(htmlLanding({ slug, nombre: p.nombre, l, v }), { headers: CABECERAS });
  // Unida a un embudo: lleva fechas, así que la copia guardada no puede servirse días después.
  const cl = await ponerLanz(slug, v, l).catch(() => undefined);
  if (!cl) return new Response(htmlNoExiste, { status: 503, headers: { ...CABECERAS, "cdn-cache-control": "no-store" } });
  return new Response(htmlLanding({ slug, nombre: p.nombre, l: cl, v }), { headers: { ...CABECERAS, "cdn-cache-control": "public, s-maxage=60, stale-while-revalidate=60, stale-if-error=3600" } });
}
