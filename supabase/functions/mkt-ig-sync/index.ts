// Sincroniza publicaciones y métricas de Instagram (Graph API) con las tablas mkt_ig_* y mkt_piezas.
// Modos: ?modo=nuevos (cada 15 min: publicaciones de las últimas 48 h + stories)
//        ?modo=completo (cada hora: últimos 60 días)
// Protegida con la cabecera x-sync-key (clave aleatoria en mkt_config, solo legible con service role).
import { createClient } from "npm:@supabase/supabase-js@2";

const G = "https://graph.facebook.com/v23.0";
const TOKEN = Deno.env.get("META_IG_TOKEN")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const M_REEL = ["reach", "views", "likes", "comments", "saved", "shares", "total_interactions", "ig_reels_avg_watch_time", "reels_skip_rate"];
const M_FEED = ["reach", "views", "likes", "comments", "saved", "shares", "total_interactions", "follows", "profile_visits"];
const M_STORY = ["reach", "views", "replies", "shares", "follows", "profile_visits", "total_interactions"];

async function g(path: string, params: Record<string, string> = {}) {
  const u = new URL(G + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set("access_token", TOKEN);
  const r = await fetch(u);
  const j = await r.json();
  if (j.error) throw new Error(`${j.error.code}: ${j.error.message}`);
  return j;
}

async function insights(id: string, metrics: string[]): Promise<Record<string, number>> {
  let ms = [...metrics];
  for (let i = 0; i < 4 && ms.length; i++) {
    try {
      const j = await g(`/${id}/insights`, { metric: ms.join(",") });
      const out: Record<string, number> = {};
      for (const d of j.data ?? []) out[d.name] = d.values?.[0]?.value ?? d.total_value?.value ?? null;
      return out;
    } catch (e) {
      const msg = String(e);
      const bad = ms.find((m) => msg.includes(m));
      if (bad) ms = ms.filter((m) => m !== bad);
      else if (i === 0 && ms.length > 4) ms = ms.slice(0, 7); // reintento conservador
      else return {};
    }
  }
  return {};
}

const tipoDe = (m: any) => m.media_product_type === "REELS" ? "REELS" : m.media_product_type === "STORY" ? "STORY" : "FEED";
const shortcodeDe = (url?: string) => url?.match(/instagram\.com\/(?:[^/]+\/)?(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/)?.[1] ?? null;
const diaMadrid = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

async function enlazarPieza(empresa: string, m: any, row: any) {
  const sc = row.shortcode;
  const { data: piezas } = await db.from("mkt_piezas").select("id,link_video,fecha,formato,fuente,seguidores")
    .eq("empresa_id", empresa).ilike("link_video", `%${sc}%`).limit(1);
  let pieza = piezas?.[0];
  if (!pieza && row.tipo !== "STORY") {
    const dia = diaMadrid(row.publicado);
    const formato = row.tipo === "REELS" ? "Reel" : (m.media_type === "CAROUSEL_ALBUM" ? "Carrusel" : null);
    let q = db.from("mkt_piezas").select("id,link_video,fecha,formato,fuente,seguidores").eq("empresa_id", empresa).eq("fecha", dia)
      .or("link_video.is.null,link_video.eq.");
    if (formato) q = q.eq("formato", formato);
    const { data: cand } = await q;
    if (cand && cand.length === 1) pieza = cand[0];
  }
  const metr: Record<string, unknown> = {
    visitas: row.alcance, visualizaciones: row.visualizaciones, actualizado: new Date().toISOString(),
  };
  if (row.seguidores != null) metr.seguidores = row.seguidores;
  if (pieza) {
    await db.from("mkt_piezas").update({ ...metr, link_video: pieza.link_video || row.permalink, estado: "Publicado" })
      .eq("empresa_id", empresa).eq("id", pieza.id);
    return pieza.id;
  }
  if (row.tipo === "STORY") return null;
  // Publicación nueva sin ficha en el calendario: se crea.
  const id = "ig_" + row.ig_media_id;
  const titulo = (row.caption || "").split("\n").find((l: string) => l.trim())?.trim().slice(0, 120) || "Publicación de Instagram";
  const cta = (row.caption || "").match(/(?:comenta|escribe|pon)[^A-ZÁÉÍÓÚÑ]{0,40}[«"“']?([A-ZÁÉÍÓÚÑ]{3,})/)?.[1] ?? null;
  await db.from("mkt_piezas").upsert({
    empresa_id: empresa, id, fecha: diaMadrid(row.publicado), titulo, cta,
    formato: row.tipo === "REELS" ? "Reel" : (m.media_type === "CAROUSEL_ALBUM" ? "Carrusel" : "Infografía"),
    estado: "Publicado", link_video: row.permalink, fuente: "meta", ...metr,
  }, { onConflict: "empresa_id,id" });
  return id;
}

async function syncCuenta(c: any, modo: string) {
  const desde = Date.now() - (modo === "completo" ? 60 : 2) * 864e5;
  const info = await g(`/${c.ig_user_id}`, { fields: "username,followers_count,media_count" });
  await db.from("mkt_ig_cuentas").update({ username: info.username, seguidores: info.followers_count, publicaciones: info.media_count })
    .eq("ig_user_id", c.ig_user_id);
  await db.from("mkt_ig_seguidores_dia").upsert({
    ig_user_id: c.ig_user_id, empresa_id: c.empresa_id, fecha: diaMadrid(new Date().toISOString()), seguidores: info.followers_count,
  });

  const fields = "id,caption,media_type,media_product_type,permalink,shortcode,thumbnail_url,media_url,timestamp";
  const lista: any[] = [];
  let page = await g(`/${c.ig_user_id}/media`, { fields, limit: "50" });
  while (true) {
    let parar = false;
    for (const m of page.data ?? []) {
      if (new Date(m.timestamp).getTime() < desde) { parar = true; break; }
      lista.push(m);
    }
    if (parar || !page.paging?.next) break;
    const r = await fetch(page.paging.next); page = await r.json();
    if (page.error) break;
  }
  try {
    const st = await g(`/${c.ig_user_id}/stories`, { fields });
    for (const m of st.data ?? []) lista.push({ ...m, media_product_type: "STORY" });
  } catch (_) { /* sin stories activas */ }

  let n = 0;
  for (const m of lista) {
    const tipo = tipoDe(m);
    const ins = await insights(m.id, tipo === "REELS" ? M_REEL : tipo === "STORY" ? M_STORY : M_FEED);
    const row: any = {
      ig_media_id: m.id, empresa_id: c.empresa_id, ig_user_id: c.ig_user_id, tipo, media_type: m.media_type,
      shortcode: m.shortcode ?? shortcodeDe(m.permalink), permalink: m.permalink, caption: m.caption ?? null,
      thumbnail_url: m.thumbnail_url ?? (m.media_type === "IMAGE" ? m.media_url : null), publicado: m.timestamp,
      alcance: ins.reach ?? null, visualizaciones: ins.views ?? null, me_gusta: ins.likes ?? null, comentarios: ins.comments ?? null,
      guardados: ins.saved ?? null, compartidos: ins.shares ?? null, interacciones: ins.total_interactions ?? null,
      seguidores: ins.follows ?? null, visitas_perfil: ins.profile_visits ?? null, respuestas: ins.replies ?? null,
      tiempo_medio_ms: ins.ig_reels_avg_watch_time ?? null, tasa_salto: ins.reels_skip_rate ?? null,
      metricas: ins, actualizado: new Date().toISOString(),
    };
    // Las métricas de stories desaparecen a las 24 h: no machacar con vacíos.
    if (tipo === "STORY" && !Object.keys(ins).length) continue;
    const { data: prev } = await db.from("mkt_ig_media").select("pieza_id").eq("ig_media_id", m.id).maybeSingle();
    row.pieza_id = prev?.pieza_id ?? null;
    await db.from("mkt_ig_media").upsert(row);
    const pid = await enlazarPieza(c.empresa_id, m, row);
    if (pid && pid !== row.pieza_id) await db.from("mkt_ig_media").update({ pieza_id: pid }).eq("ig_media_id", m.id);
    n++;
  }
  await db.from("mkt_ig_cuentas").update({ ultima_sync: new Date().toISOString(), ultimo_error: null }).eq("ig_user_id", c.ig_user_id);
  return { cuenta: info.username, publicaciones: n };
}

Deno.serve(async (req) => {
  const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-sync-key") !== cfg.valor) return new Response("no autorizado", { status: 401 });
  const modo = new URL(req.url).searchParams.get("modo") === "completo" ? "completo" : "nuevos";
  const { data: cuentas } = await db.from("mkt_ig_cuentas").select("*").eq("activa", true);
  const res = [];
  for (const c of cuentas ?? []) {
    try { res.push(await syncCuenta(c, modo)); }
    catch (e) {
      await db.from("mkt_ig_cuentas").update({ ultimo_error: String(e).slice(0, 500) }).eq("ig_user_id", c.ig_user_id);
      res.push({ cuenta: c.username, error: String(e) });
    }
  }
  return Response.json({ modo, res });
});
