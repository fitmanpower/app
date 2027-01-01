// Enlace único de una campaña de Comunidades de WhatsApp: team.fitmanpower.com/wa/<slug> lleva al grupo activo
// (rota al siguiente cuando uno llega al tope) y cuenta el clic por origen.
// Deep linking (campaña con deep_linking_enabled, por defecto activo): en el móvil sirve una página puente que abre la app
// de WhatsApp directamente (también desde los navegadores internos de Instagram, Facebook y TikTok); en el ordenador, 302.
// A los bots de vista previa solo se les dan metadatos: ni cuentan como clic ni hacen rotar.
// Las visitas de Meta al revisar un anuncio y las repetidas de la misma persona en 24 h (marca en su navegador) se apuntan
// aparte y no suman; a todos se les enseña la misma página.
// Del clic se guarda el user-agent, la plataforma y si venía de un navegador interno. Si la campaña manda eventos a Meta
// (⚙ Ajustes › Meta), también la IP, fbc (del fbclid que pone el anuncio) y fbp, para emparejar la entrada con el anuncio.
import { createClient } from "@supabase/supabase-js";
import { descarte, marcaVisto } from "@/comunidades/clics";
import { appInterna, datosMeta, decidir, esBot, paginaBot, paginaPuente, plataforma } from "@/comunidades/deeplink";

const SIN_CACHE = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0", Pragma: "no-cache", "X-Robots-Tag": "noindex" };
type Info = { url: string | null; nombre?: string | null; deep_linking?: boolean } | null;

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return new Response("Enlace no válido", { status: 404, headers: SIN_CACHE });
  const ua = request.headers.get("user-agent") || "";
  const bot = esBot(ua);
  const prefetch = /prefetch|prerender/i.test(request.headers.get("purpose") ?? request.headers.get("sec-purpose") ?? "");
  const contar = !bot && !prefetch;
  const fuera = contar ? descarte(request.headers) : null;
  const p = plataforma(ua), app = appInterna(ua);
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

  // El clic se apunta (dentro de la función) antes de responder.
  let info: Info = null;
  const args = { s: slug, contar, p_ua: contar ? ua.slice(0, 400) : null, p_plataforma: p, p_in_app: !!app, p_app: app };
  let r = await sb.rpc("mkt_com_rotar_info", { ...args, p_meta: contar ? { ...datosMeta(request), ...(fuera ? { descarte: fuera } : {}) } : null });
  // Mientras no esté la función nueva en la base de datos: la de antes, sin los datos para Meta.
  if (r.error) r = await sb.rpc("mkt_com_rotar_info", args);
  if (!r.error) info = r.data as Info;
  else {
    // Mientras no esté la función nueva en la base de datos: el rotador de siempre.
    const { data } = await sb.rpc("mkt_com_rotar", { s: slug, contar });
    info = typeof data === "string" ? { url: data, deep_linking: true } : null;
  }
  const destino = info?.url;
  if (typeof destino !== "string" || !destino.startsWith("https://")) {
    return new Response("Este grupo no está disponible ahora mismo. Inténtalo de nuevo en unos minutos.", { status: 404, headers: { ...SIN_CACHE, "content-type": "text/plain; charset=utf-8" } });
  }
  const titulo = info?.nombre ? `Grupo de WhatsApp · ${info.nombre}` : "Grupo de WhatsApp";
  if (bot) return new Response(paginaBot(titulo, request.url), { status: 200, headers: { ...SIN_CACHE, "content-type": "text/html; charset=utf-8" } });

  // La primera vez del día se deja la marca; no se renueva al repetir, para que mañana vuelva a contar.
  const marca: Record<string, string> = contar && !fuera ? { "Set-Cookie": marcaVisto(`/wa/${slug}`) } : {};
  const d = decidir(destino, ua, info?.deep_linking !== false);
  if (d.tipo === "302") return new Response(null, { status: 302, headers: { ...SIN_CACHE, ...marca, Location: d.url } });
  return new Response(paginaPuente(d.plataforma, d.urls, titulo), { status: 200, headers: { ...SIN_CACHE, ...marca, "content-type": "text/html; charset=utf-8" } });
}
