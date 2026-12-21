// Enlace de un email: cuenta el clic y lleva al destino. El destino sale de la campaña guardada, nunca de la dirección.
import { esUuid, publico } from "@/emails/publico";

const BOT = /bot|crawl|spider|preview|curl|wget|python|headless|barracuda|proofpoint|mimecast/i;

export async function GET(request: Request, { params }: { params: Promise<{ c: string; n: string }> }) {
  const { c, n } = await params;
  if (!esUuid(c) || !/^\d{1,3}$/.test(n)) return new Response("Enlace no válido", { status: 404 });
  const t = new URL(request.url).searchParams.get("t"), ua = request.headers.get("user-agent") || "";
  const { data } = await publico().rpc("mkt_em_clic", { c, n: Number(n), t: esUuid(t) && ua && !BOT.test(ua) ? t : null });
  if (typeof data !== "string" || !/^https?:\/\//.test(data)) return new Response("Enlace no encontrado", { status: 404 });
  return new Response(null, { status: 302, headers: { Location: data, "Cache-Control": "no-store" } });
}
