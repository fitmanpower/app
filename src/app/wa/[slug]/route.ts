// Enlace único de una campaña de Comunidades de WhatsApp: team.fitmanpower.com/wa/<slug> lleva al grupo activo
// (rota al siguiente cuando uno llega al tope) y cuenta el clic por origen. No guarda nada de la persona.
import { createClient } from "@supabase/supabase-js";

const BOT = /bot|crawl|spider|preview|facebookexternalhit|facebot|whatsapp\/|telegram|slack|discord|curl|wget|python|headless/i;

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return new Response("Enlace no válido", { status: 404 });
  const ua = request.headers.get("user-agent") || "";
  const contar = !!ua && !BOT.test(ua) && request.headers.get("purpose") !== "prefetch";
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data: destino } = await sb.rpc("mkt_com_rotar", { s: slug, contar });
  if (typeof destino !== "string" || !destino.startsWith("https://")) {
    return new Response("Este grupo no está disponible ahora mismo. Inténtalo de nuevo en unos minutos.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  return new Response(null, { status: 302, headers: { Location: destino, "Cache-Control": "no-store" } });
}
