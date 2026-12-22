// Enlace fijo de una clase: team.fitmanpower.com/d/<código>/<clase> lleva al directo que tenga esa clase en este momento.
// Así lo ya enviado sigue valiendo si el directo cambia. Si aún no hay directo, una página de espera que se recarga sola.
import { escapar, leerClase, urlSegura } from "@/lib/lanzamientoPublico";

export async function GET(_: Request, { params }: { params: Promise<{ cod: string; k: string }> }) {
  const { cod, k } = await params;
  const c = await leerClase(cod, k);
  if (!c) return new Response("Enlace no encontrado", { status: 404 });
  if (urlSegura(c.url)) return new Response(null, { status: 302, headers: { Location: c.url, "Cache-Control": "no-store" } });
  const t = escapar(c.titulo);
  return new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="20"><title>${t}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#111;color:#fff;font:17px/1.5 system-ui,sans-serif;text-align:center}main{padding:24px;max-width:460px}h1{font-size:26px;line-height:1.2;margin:0 0 8px}p{margin:0 0 20px;color:#ccc}a{display:inline-block;background:#f9b900;color:#111;font-weight:700;padding:14px 22px;border-radius:10px;text-decoration:none}</style></head>
<body><main><h1>${t}</h1><p>${escapar(c.cuando.charAt(0).toUpperCase() + c.cuando.slice(1))} (hora de España).<br>Guarda este enlace: la clase se abrirá aquí mismo.</p><a href="/d/${cod}/${k}/evento">Añadir al calendario</a></main></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
