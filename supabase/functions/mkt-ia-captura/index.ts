// Lee con Gemini las capturas de las estadísticas de un reel (Instagram no da por API los seguidores que trae un reel
// ni su alcance a no seguidores) y guarda los números en mkt_ig_media (seg_reel, alcance_no_seg, seg_fuente='captura').
// La llama la app con la sesión del usuario: solo un admin o editor de la empresa del reel.
// Cuerpo: { media: "<ig_media_id>", imagenes: [{ mime: "image/jpeg", data: "<base64>" }] } (máx. 4).
import { createClient } from "npm:@supabase/supabase-js@2";
import { modelosGemini, olvidarSiRetirado, probarOtro } from "./gemini-modelos.ts";

const GM = "https://generativelanguage.googleapis.com";
const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

const PROMPT = `Son capturas de pantalla de las estadísticas de UN reel de Instagram (pueden estar en español o en inglés).
Extrae estos números tal cual aparecen (sin inventar; null si no aparecen):
- seguidores: nuevos seguidores que trajo el reel ("Seguimientos", "Follows" o "Seguidores obtenidos").
- alcance: cuentas alcanzadas ("Cuentas alcanzadas", "Accounts reached").
- alcance_no_seguidores: cuentas alcanzadas que no te siguen, si aparece como número.
- pct_no_seguidores: % de "No seguidores" / "Non-followers" (número de 0 a 100).
- pct_de: a qué se refiere ese %: "alcance" si está en el bloque de cuentas alcanzadas, "visualizaciones" si está en el de visualizaciones/views, o null.
Convierte "1,2 mil" o "1.2K" a 1200.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!KEY) return resp({ error: "Falta conectar Gemini (secreto GEMINI_API_KEY)." }, 400);
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return resp({ error: "Sesión no válida" }, 401);

  const { media, imagenes } = await req.json().catch(() => ({}));
  if (typeof media !== "string" || !Array.isArray(imagenes) || !imagenes.length || imagenes.length > 4) return resp({ error: "Datos no válidos" }, 400);
  const { data: m } = await db.from("mkt_ig_media").select("empresa_id,alcance").eq("ig_media_id", media).maybeSingle();
  if (!m) return resp({ error: "Reel no encontrado" }, 404);
  const { data: mi } = await db.from("mkt_miembros").select("rol").eq("empresa_id", m.empresa_id).eq("user_id", u.user.id).maybeSingle();
  if (!mi || !["admin", "editor"].includes(mi.rol)) return resp({ error: "Sin permiso" }, 403);

  const parts: any[] = [];
  for (const im of imagenes) {
    if (typeof im?.data !== "string" || im.data.length > 8_000_000 || !/^image\/(jpeg|png|webp|heic)$/.test(im?.mime)) return resp({ error: "Imagen no válida" }, 400);
    parts.push({ inline_data: { mime_type: im.mime, data: im.data } });
  }
  parts.push({ text: PROMPT });

  let out: any = null, ultimo = "", limite = false;
  for (const mo of await modelosGemini(KEY)) {
    const r = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0, responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              seguidores: { type: "NUMBER", nullable: true }, alcance: { type: "NUMBER", nullable: true },
              alcance_no_seguidores: { type: "NUMBER", nullable: true }, pct_no_seguidores: { type: "NUMBER", nullable: true },
              pct_de: { type: "STRING", nullable: true },
            },
          },
        },
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && !j.error) { out = JSON.parse(j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") || "{}"); break; }
    ultimo = j.error?.message ?? `HTTP ${r.status}`;
    olvidarSiRetirado(ultimo, mo);
    if (r.status === 429) { limite = true; continue; } // cada modelo tiene su cupo: se prueba el siguiente
    if (!probarOtro(r.status, ultimo)) break;
  }
  if (!out && limite) return resp({ error: "Gemini ha llegado a su límite gratuito; prueba más tarde." }, 429);
  if (!out) return resp({ error: "Gemini no respondió: " + ultimo.slice(0, 200) }, 502);

  const n = (v: any) => (typeof v === "number" && isFinite(v) && v >= 0 ? Math.round(v) : null);
  const seg = n(out.seguidores), alcance = n(out.alcance) ?? m.alcance ?? null;
  let noSeg = n(out.alcance_no_seguidores);
  const pct = typeof out.pct_no_seguidores === "number" && out.pct_no_seguidores >= 0 && out.pct_no_seguidores <= 100 ? out.pct_no_seguidores : null;
  if (noSeg == null && pct != null && alcance) noSeg = Math.round((alcance * pct) / 100);
  if (seg == null && noSeg == null) return resp({ error: "No encontré los seguidores ni el alcance a no seguidores en la captura." }, 422);

  const upd: any = { seg_fuente: "captura" };
  if (seg != null) upd.seg_reel = seg;
  if (noSeg != null) upd.alcance_no_seg = noSeg;
  await db.from("mkt_ig_media").update(upd).eq("ig_media_id", media);
  return resp({ seguidores: seg, alcance_no_seg: noSeg, alcance, pct_no_seguidores: pct, pct_de: out.pct_de ?? null });
});
