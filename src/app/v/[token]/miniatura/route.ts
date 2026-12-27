import { infoEnlace, miniaturaEnlace } from "@/pantallas/infoEnlace";

// Miniatura de una grabación compartida en una dirección fija: es la imagen de la vista previa del enlace.
// Sin miniatura (o sin enlace público), la imagen general de FitManPower.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const i = await infoEnlace(token);
  const img = i?.poster ? await miniaturaEnlace(i.poster) : null;
  if (img) return new Response(img, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600, s-maxage=86400" } });
  return Response.redirect(new URL("/og-fitmanpower-2.png", req.url), 302);
}
