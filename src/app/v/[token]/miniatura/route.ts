import { infoEnlace } from "@/pantallas/infoEnlace";

// Miniatura de una grabación compartida, en una dirección fija (la de Supabase caduca): es la imagen de la vista previa del enlace.
// Sin miniatura, la imagen general de FitManPower.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const i = await infoEnlace(token);
  if (i?.poster) {
    const r = await fetch(i.poster, { cache: "no-store" }).catch(() => null);
    if (r?.ok) return new Response(r.body, { headers: { "content-type": r.headers.get("content-type") ?? "image/jpeg", "cache-control": "public, max-age=3600, s-maxage=86400" } });
  }
  return Response.redirect(new URL("/og-fitmanpower.png", req.url), 302);
}
