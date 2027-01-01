// Enlace corto de un mensaje de Comunidades de WhatsApp: team.fitmanpower.com/wl/<código> cuenta el clic
// (por campaña y envío) y redirige al enlace original. No guarda nada de la persona.
import { createClient } from "@supabase/supabase-js";
import { descarte, marcaVisto } from "@/comunidades/clics";
import { esBot } from "@/comunidades/deeplink";

const BOT = /bot|crawl|spider|preview|facebookexternalhit|facebot|whatsapp\/|telegram|slack|discord|curl|wget|python|headless/i;

export async function GET(request: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  if (!/^[a-z0-9]{4,16}$/.test(codigo)) return new Response("Enlace no válido", { status: 404 });
  const ua = request.headers.get("user-agent") || "";
  // Al mandar un mensaje con vista previa, el servidor de WhatsApp abre el enlace con aspecto de navegador:
  // eso no es un clic. Los navegadores de verdad (también el de dentro de WhatsApp) mandan accept-language.
  const contar = !!ua && !BOT.test(ua) && !esBot(ua) && !!request.headers.get("accept-language")
    && request.headers.get("purpose") !== "prefetch"
    && !descarte(request.headers); // ni las visitas de Meta ni quien ya lo ha abierto hoy
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data: destino } = await sb.rpc("mkt_com_corto", { c: codigo, contar });
  if (typeof destino !== "string" || !/^https?:\/\//.test(destino)) return new Response("Enlace no encontrado", { status: 404 });
  return new Response(null, { status: 302, headers: { Location: destino, "Cache-Control": "no-store", ...(contar ? { "Set-Cookie": marcaVisto(`/wl/${codigo}`) } : {}) } });
}
