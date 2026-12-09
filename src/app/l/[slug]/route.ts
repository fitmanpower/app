// Enlace con contador: team.fitmanpower.com/l/<slug> apunta un clic y redirige al destino guardado en mkt_enlaces.
// No guarda nada de la persona (ni IP ni navegador). Las previsualizaciones de bots no cuentan.
import { createClient } from "@supabase/supabase-js";

const BOT = /bot|crawl|spider|preview|facebookexternalhit|facebot|whatsapp\/|telegram|slack|discord|curl|wget|python|headless/i;

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return new Response("Enlace no válido", { status: 404 });
  const ua = request.headers.get("user-agent") || "";
  const contar = !!ua && !BOT.test(ua) && request.headers.get("purpose") !== "prefetch";
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data: destino } = await sb.rpc("mkt_clic", { s: slug, contar });
  if (typeof destino !== "string" || !destino.startsWith("https://")) return new Response("Enlace no encontrado", { status: 404 });
  const url = new URL(destino);
  new URL(request.url).searchParams.forEach((v, k) => { if (!url.searchParams.has(k)) url.searchParams.set(k, v); });
  return new Response(null, { status: 302, headers: { Location: url.toString(), "Cache-Control": "no-store" } });
}
