// Sincroniza publicaciones y métricas de Instagram (Graph API) con las tablas mkt_ig_* y mkt_piezas.
// Modos: ?modo=historico (una vez: 400 días)
//        ?modo=nuevos (cada 15 min: publicaciones de las últimas 48 h + stories)
//        ?modo=completo (cada hora: últimos 60 días)
//        ?modo=comentarios (cada 10 min: quién comenta en cada publicación)
//        ?modo=metricas (cada hora: métricas de publicaciones de más de 60 días, las más antiguas sin actualizar primero)
// Protegida con la cabecera x-sync-key (clave aleatoria en mkt_config, solo legible con service role).
import { createClient } from "npm:@supabase/supabase-js@2";

const G = "https://graph.facebook.com/v23.0";
const TOKEN = Deno.env.get("META_IG_TOKEN")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const M_REEL = ["reach", "views", "likes", "comments", "saved", "shares", "total_interactions", "ig_reels_avg_watch_time", "reels_skip_rate", "follows"];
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
// Igual que mkt_cta_de() en la base de datos (el disparador mkt_ig_media_cta es quien guarda mkt_ig_media.cta).
const ctaDe = (cap?: string | null) => {
  const c = cap || "";
  const w = c.match(/(?:palabra|PALABRA)[^A-ZÁÉÍÓÚÑ]{0,8}([A-ZÁÉÍÓÚÑ]{3,})/)?.[1]
    ?? c.match(/(?:[Cc]omenta|COMENTA|[Ee]scr[ií]beme|ESCR[IÍ]BEME|[Ee]scribe|ESCRIBE|\b[Pp]on|\bPON|[Ee]nv[ií]a|ENV[IÍ]A|[Mm][aá]ndame|M[AÁ]NDAME)[^A-ZÁÉÍÓÚÑ]{0,40}([A-ZÁÉÍÓÚÑ]{3,})/)?.[1];
  return w && w.toUpperCase() !== "PRIVADO" ? w : null;
};
const norm = (x?: string | null) => (x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
const BUCKET = "mkt-portadas";
// Imagen de portada: vídeo → miniatura; foto → la imagen; carrusel → la primera imagen.
const portadaDe = (m: any): string | null => m.thumbnail_url ?? (m.media_type !== "VIDEO" ? m.media_url : null)
  ?? m.children?.data?.[0]?.thumbnail_url ?? m.children?.data?.[0]?.media_url ?? null;

// Sube una imagen a Storage y devuelve su URL pública.
async function subir(path: string, url: string): Promise<string | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const up = await db.storage.from(BUCKET).upload(path, await r.arrayBuffer(), { contentType: r.headers.get("content-type") || "image/jpeg", upsert: true });
    if (up.error) return null;
    return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  } catch (_) { return null; }
}

// Copia la portada de Instagram a Storage (las URL de Instagram caducan): en la publicación y, si no tiene, en su ficha.
async function ponerPortada(empresa: string, piezaId: string | null, row: any) {
  if (!row.thumbnail_url) return;
  const { data: med } = await db.from("mkt_ig_media").select("portada").eq("ig_media_id", row.ig_media_id).maybeSingle();
  let url: string | null = med?.portada ?? null;
  if (!url) {
    url = await subir(`${empresa}/${row.ig_media_id}.jpg`, row.thumbnail_url);
    if (!url) return;
    await db.from("mkt_ig_media").update({ portada: url }).eq("ig_media_id", row.ig_media_id);
  }
  if (!piezaId) return;
  const { data: p } = await db.from("mkt_piezas").select("portada").eq("empresa_id", empresa).eq("id", piezaId).maybeSingle();
  if (p && !p.portada) await db.from("mkt_piezas").update({ portada: url }).eq("empresa_id", empresa).eq("id", piezaId);
}

// Métricas diarias de la cuenta: visitas al perfil, clics en enlaces (por tipo de botón), alcance y visualizaciones.
async function cuentaDia(c: any, dias: number) {
  const out: Record<string, unknown>[] = [];
  let ms = ["profile_views", "reach", "views"];
  for (let i = 0; i < dias; i++) {
    const d0 = new Date(); d0.setUTCHours(0, 0, 0, 0); d0.setUTCDate(d0.getUTCDate() - i);
    const since = Math.floor(d0.getTime() / 1000), until = since + 86400;
    const row: Record<string, unknown> = { ig_user_id: c.ig_user_id, empresa_id: c.empresa_id, fecha: d0.toISOString().slice(0, 10), actualizado: new Date().toISOString() };
    for (let t = 0; t < 3 && ms.length; t++) {
      try {
        const j = await g(`/${c.ig_user_id}/insights`, { metric: ms.join(","), metric_type: "total_value", period: "day", since: String(since), until: String(until) });
        for (const x of j.data ?? []) {
          const v = x.total_value?.value ?? null;
          if (x.name === "profile_views") row.visitas_perfil = v; else if (x.name === "reach") row.alcance = v; else if (x.name === "views") row.visualizaciones = v;
        }
        break;
      } catch (e) { const bad = ms.find((m) => String(e).includes(m)); if (bad) ms = ms.filter((m) => m !== bad); else break; }
    }
    try {
      const j = await g(`/${c.ig_user_id}/insights`, { metric: "profile_links_taps", metric_type: "total_value", period: "day", breakdown: "contact_button_type", since: String(since), until: String(until) });
      const tv = j.data?.[0]?.total_value;
      row.clics_enlaces = tv?.value ?? null;
      const det: Record<string, number> = {};
      for (const b of tv?.breakdowns?.[0]?.results ?? []) det[b.dimension_values?.[0] ?? "?"] = b.value;
      row.clics_detalle = det;
    } catch (_) { /* métrica no disponible */ }
    // Seguidores nuevos y que dejan de seguir.
    try {
      const j = await g(`/${c.ig_user_id}/insights`, { metric: "follows_and_unfollows", metric_type: "total_value", period: "day", breakdown: "follow_type", since: String(since), until: String(until) });
      for (const b of j.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? []) {
        const k = b.dimension_values?.[0];
        if (k === "FOLLOWER") row.seguidores_nuevos = b.value; else if (k === "NON_FOLLOWER") row.dejan_seguir = b.value;
      }
      if (row.seguidores_nuevos == null && j.data?.[0]) row.seguidores_nuevos = 0;
    } catch (_) {
      try {
        const j = await g(`/${c.ig_user_id}/insights`, { metric: "follower_count", period: "day", since: String(since), until: String(until) });
        const v = j.data?.[0]?.values?.[0]?.value; if (v != null) row.seguidores_nuevos = v;
      } catch (_) { /* no disponible */ }
    }
    out.push(row);
  }
  if (out.length) await db.from("mkt_ig_cuenta_dia").upsert(out);
  return { dias: out.length, metricas: ms };
}

const hist0 = (modo: string) => modo === "historico";
const diaMadrid = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

async function enlazarPieza(empresa: string, m: any, row: any, crear = true) {
  const sc = row.shortcode;
  const { data: piezas } = await db.from("mkt_piezas").select("id,link_video,fecha,formato,fuente,seguidores")
    .eq("empresa_id", empresa).ilike("link_video", `%${sc}%`).limit(1);
  let pieza = piezas?.[0];
  if (!pieza && row.tipo !== "STORY") {
    const dia = diaMadrid(row.publicado);
    const formato = row.tipo === "REELS" ? "Reel" : (m.media_type === "CAROUSEL_ALBUM" ? "Carrusel" : null);
    let q = db.from("mkt_piezas").select("id,link_video,fecha,formato,fuente,seguidores,cta").eq("empresa_id", empresa).eq("fecha", dia)
      .or("link_video.is.null,link_video.eq.");
    if (formato) q = q.eq("formato", formato);
    const { data: cand } = await q;
    const capCta = norm(ctaDe(row.caption));
    if (cand && cand.length === 1 && (!cand[0].cta || !capCta || norm(cand[0].cta) === capCta)) pieza = cand[0];
    if (!pieza) {
      // Se publicó más tarde de lo previsto: pieza sin publicar de los 7 días anteriores, mismo formato y MISMA palabra CTA.
      const cta = norm(ctaDe(row.caption));
      if (cta) {
        const d0 = new Date(dia + "T12:00:00Z").getTime(), f = (n: number) => new Date(d0 + n * 864e5).toISOString().slice(0, 10);
        let q2 = db.from("mkt_piezas").select("id,link_video,fecha,formato,fuente,seguidores,estado,cta").eq("empresa_id", empresa)
          .gte("fecha", f(-7)).lte("fecha", dia).neq("estado", "Publicado").neq("estado", "Descartado")
          .or("link_video.is.null,link_video.eq.");
        if (formato) q2 = q2.eq("formato", formato);
        const { data: c2 } = await q2;
        const libres = (c2 ?? []).filter((x: any) => norm(x.cta) === cta).sort((a: any, b: any) => String(b.fecha).localeCompare(String(a.fecha)));
        if (libres.length) pieza = libres[0];
      }
    }
  }
  const metr: Record<string, unknown> = {
    visitas: row.alcance, visualizaciones: row.visualizaciones, actualizado: new Date().toISOString(),
  };
  if (row.seguidores != null) metr.seguidores = row.seguidores;
  if (pieza) {
    if (row.alcance == null && row.visualizaciones == null) { delete metr.visitas; delete metr.visualizaciones; }
    await db.from("mkt_piezas").update({ ...metr, link_video: pieza.link_video || row.permalink, estado: "Publicado" })
      .eq("empresa_id", empresa).eq("id", pieza.id);
    return pieza.id;
  }
  if (row.tipo === "STORY" || !crear) return null;
  // Publicación nueva sin ficha en el calendario: se crea.
  const id = "ig_" + row.ig_media_id;
  const titulo = (row.caption || "").split("\n").find((l: string) => l.trim())?.trim().slice(0, 120) || "Publicación de Instagram";
  const cta = ctaDe(row.caption);
  await db.from("mkt_piezas").upsert({
    empresa_id: empresa, id, fecha: diaMadrid(row.publicado), titulo, cta,
    formato: row.tipo === "REELS" ? "Reel" : (m.media_type === "CAROUSEL_ALBUM" ? "Carrusel" : "Infografía"),
    estado: "Publicado", link_video: row.permalink, fuente: "meta", ...metr,
  }, { onConflict: "empresa_id,id" });
  return id;
}


// Comentarios de las publicaciones: quién comentó y cuándo (sin el texto; solo la palabra si es corta).
// Sirven para saber por qué reel escribe cada persona (from.id = usuario_id del lead).
// La primera vez se lee todo; después solo lo nuevo (se para al llegar a comentarios ya guardados).
async function comentarios(c: any, ids: string[], hasta: number) {
  let n = 0, pendientes = 0;
  const { data: est } = ids.length ? await db.from("mkt_ig_media").select("ig_media_id,coment_completo,comentarios").in("ig_media_id", ids) : { data: [] };
  const info = new Map((est ?? []).map((x: any) => [x.ig_media_id, x]));
  for (const id of ids) {
    if (!/^\d+$/.test(id)) continue;
    const e: any = info.get(id);
    if (e && e.comentarios === 0) continue;
    if (Date.now() > hasta) { pendientes++; continue; }
    const completo = !!e?.coment_completo;
    let vistos = new Set<string>();
    if (completo) {
      const { data: ya } = await db.from("mkt_ig_comentarios").select("comment_id").eq("ig_media_id", id).order("at", { ascending: false }).limit(300);
      vistos = new Set((ya ?? []).map((x) => x.comment_id));
    }
    let page: any = await g(`/${id}/comments`, { fields: "id,timestamp,username,from,text", limit: "100" });
    let fin = false;
    for (let i = 0; i < 100 && page; i++) {
      const d = page.data ?? [];
      const filas = d.filter((x: any) => !vistos.has(x.id)).map((x: any) => {
        const t = norm(x.text).replace(/[^A-Z0-9Ñ ]/g, " ").trim();
        return { comment_id: x.id, ig_media_id: id, empresa_id: c.empresa_id, usuario_id: x.from?.id ?? null, usuario: x.username ?? x.from?.username ?? null,
          palabra: t && t.length <= 30 ? t : null, at: x.timestamp };
      });
      if (filas.length) { await db.from("mkt_ig_comentarios").upsert(filas); n += filas.length; }
      if (completo && filas.length < d.length) { fin = true; break; } // ya teníamos los siguientes
      if (!page.paging?.next) { fin = true; break; }
      if (Date.now() > hasta) break;
      const r = await fetch(page.paging.next); page = await r.json();
      if (page.error) break;
    }
    if (fin && !completo) await db.from("mkt_ig_media").update({ coment_completo: true }).eq("ig_media_id", id);
    if (!fin) pendientes++;
  }
  return { nuevos: n, pendientes };
}

async function syncCuenta(c: any, modo: string) {
  const t0 = Date.now();
  const desde = Date.now() - (modo === "historico" ? 400 : modo === "completo" ? 60 : 2) * 864e5;
  const info = await g(`/${c.ig_user_id}`, { fields: "username,name,biography,website,profile_picture_url,followers_count,follows_count,media_count" });
  const perfil: Record<string, unknown> = {
    username: info.username, seguidores: info.followers_count, publicaciones: info.media_count,
    nombre: info.name ?? null, bio: info.biography ?? null, web: info.website ?? null, siguiendo: info.follows_count ?? null,
  };
  // Foto de perfil: se copia a Storage (la URL de Instagram caduca); se refresca en la sincronización completa.
  if (info.profile_picture_url && (modo !== "nuevos" || !c.foto_url)) {
    const f = await subir(`perfil/${c.ig_user_id}.jpg`, info.profile_picture_url);
    if (f) perfil.foto_url = f;
  }
  await db.from("mkt_ig_cuentas").update(perfil).eq("ig_user_id", c.ig_user_id);
  await db.from("mkt_ig_seguidores_dia").upsert({
    ig_user_id: c.ig_user_id, empresa_id: c.empresa_id, fecha: diaMadrid(new Date().toISOString()), seguidores: info.followers_count,
  });

  const fields = "id,caption,media_type,media_product_type,permalink,shortcode,thumbnail_url,media_url,timestamp,children{media_url,thumbnail_url}";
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
  // Reels anclados (elegidos en la vista Perfil): se refrescan aunque sean antiguos.
  let pins: string[] = [];
  if (!hist0(modo)) {
    const { data: emp } = await db.from("mkt_empresas").select("perfil_cfg").eq("id", c.empresa_id).maybeSingle();
    pins = (emp?.perfil_cfg?.anclados ?? []) as string[];
    const ids = new Set(lista.map((m) => m.id));
    for (const id of (emp?.perfil_cfg?.anclados ?? []) as string[]) {
      if (ids.has(id) || !/^\d+$/.test(id)) continue;
      try { lista.push(await g(`/${id}`, { fields })); } catch (_) { try { lista.push(await g(`/${id}`, { fields: fields.replace(",children{media_url,thumbnail_url}", "") })); } catch (_) { /* borrado */ } }
    }
  }
  try {
    const st = await g(`/${c.ig_user_id}/stories`, { fields: fields.replace(",children{media_url,thumbnail_url}", "") });
    for (const m of st.data ?? []) lista.push({ ...m, media_product_type: "STORY" });
  } catch (_) { /* sin stories activas */ }

  let n = 0;
  const hist = modo === "historico";
  const existentes = hist ? new Set(((await db.from("mkt_ig_media").select("ig_media_id").eq("ig_user_id", c.ig_user_id)).data ?? []).map((r: any) => r.ig_media_id)) : new Set();
  for (const m of lista) {
    const tipo = tipoDe(m);
    // Histórico: solo enlazar con el calendario lo que no conocíamos (sin métricas, sin crear fichas nuevas).
    if (hist && tipo === "STORY") continue;
    if (hist && existentes.has(m.id)) {
      // Ya conocida: solo completar la portada de su ficha.
      const { data: ex } = await db.from("mkt_ig_media").select("pieza_id,ig_media_id,tipo").eq("ig_media_id", m.id).maybeSingle();
      await ponerPortada(c.empresa_id, ex?.pieza_id ?? null, { ...ex, ig_media_id: m.id, thumbnail_url: portadaDe(m) });
      continue;
    }
    const ins = hist ? {} as Record<string, number> : await insights(m.id, tipo === "REELS" ? M_REEL : tipo === "STORY" ? M_STORY : M_FEED);
    const row: any = {
      ig_media_id: m.id, empresa_id: c.empresa_id, ig_user_id: c.ig_user_id, tipo, media_type: m.media_type,
      shortcode: m.shortcode ?? shortcodeDe(m.permalink), permalink: m.permalink, caption: m.caption ?? null,
      thumbnail_url: portadaDe(m), publicado: m.timestamp, cta: tipo === "STORY" ? null : norm(ctaDe(m.caption)) || null,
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
    if (row.visualizaciones != null || row.alcance != null) {
      await db.from("mkt_ig_media_dia").upsert({ ig_media_id: m.id, empresa_id: c.empresa_id, fecha: diaMadrid(new Date().toISOString()), visualizaciones: row.visualizaciones, alcance: row.alcance, comentarios: row.comentarios, seguidores: row.seguidores });
    }
    const pid = await enlazarPieza(c.empresa_id, m, row, !hist);
    if (pid && pid !== row.pieza_id) await db.from("mkt_ig_media").update({ pieza_id: pid }).eq("ig_media_id", m.id);
    await ponerPortada(c.empresa_id, pid, row);
    n++;
  }
  // Portadas de stories que se quedaron sin copiar (última semana; la URL de Instagram caduca).
  if (!hist) {
    const { data: sp } = await db.from("mkt_ig_media").select("ig_media_id,tipo,thumbnail_url").eq("ig_user_id", c.ig_user_id).eq("tipo", "STORY")
      .is("portada", null).not("thumbnail_url", "is", null).gte("publicado", new Date(Date.now() - 7 * 864e5).toISOString()).limit(20);
    for (const s of sp ?? []) await ponerPortada(c.empresa_id, null, s);
  }
  const cd = await cuentaDia(c, modo === "historico" ? 90 : modo === "completo" ? 7 : 2);
  // Comentarios de anclados y publicaciones de las últimas 48 h (el resto, en el modo «comentarios»).
  let coment: unknown = null;
  if (modo === "nuevos") {
    const ids = [...new Set([...pins, ...lista.filter((m) => tipoDe(m) !== "STORY").map((m) => m.id)])];
    try { coment = await comentarios(c, ids, t0 + 100_000); } catch (e) { coment = String(e).slice(0, 200); }
  }
  await db.from("mkt_ig_cuentas").update({ ultima_sync: new Date().toISOString(), ultimo_error: null }).eq("ig_user_id", c.ig_user_id);
  return { cuenta: info.username, publicaciones: n, cuenta_dia: cd, comentarios: coment };
}

// Modo «comentarios» (cron cada 10 min): primero las publicaciones aún sin leer enteras (las más recientes antes),
// luego lo nuevo de las de los últimos 60 días.
async function syncComentarios(c: any) {
  const t0 = Date.now();
  const desde = new Date(Date.now() - 400 * 864e5).toISOString(), d60 = new Date(Date.now() - 60 * 864e5).toISOString();
  const { data: pend } = await db.from("mkt_ig_media").select("ig_media_id").eq("ig_user_id", c.ig_user_id).neq("tipo", "STORY")
    .eq("coment_completo", false).or("comentarios.is.null,comentarios.gt.0").gte("publicado", desde).order("publicado", { ascending: false }).limit(60);
  const { data: rec } = await db.from("mkt_ig_media").select("ig_media_id").eq("ig_user_id", c.ig_user_id).neq("tipo", "STORY")
    .eq("coment_completo", true).gte("publicado", d60).order("publicado", { ascending: false }).limit(100);
  const ids = [...(pend ?? []), ...(rec ?? [])].map((x: any) => x.ig_media_id);
  return { cuenta: c.username, comentarios: await comentarios(c, ids, t0 + 120_000) };
}

// Métricas de Instagram (solo Instagram: alcance, views, comentarios…) de publicaciones de más de 60 días,
// que el modo «completo» no refresca: primero las que no tienen datos, luego las actualizadas hace más de un día.
async function syncMetricas(c: any) {
  const t0 = Date.now(), d60 = new Date(Date.now() - 60 * 864e5).toISOString(), ayer = new Date(Date.now() - 864e5).toISOString();
  const { data: ms } = await db.from("mkt_ig_media").select("ig_media_id,tipo,metricas").eq("ig_user_id", c.ig_user_id).neq("tipo", "STORY")
    .lt("publicado", d60).or(`alcance.is.null,actualizado.lt.${ayer}`).order("actualizado", { ascending: true, nullsFirst: true }).limit(150);
  let n = 0, sin = 0;
  for (const m of ms ?? []) {
    if (Date.now() - t0 > 110_000) break;
    const ins = await insights(m.ig_media_id, m.tipo === "REELS" ? M_REEL : M_FEED);
    const row: any = { actualizado: new Date().toISOString() };
    if (Object.keys(ins).length) {
      Object.assign(row, {
        alcance: ins.reach ?? null, visualizaciones: ins.views ?? null, me_gusta: ins.likes ?? null, comentarios: ins.comments ?? null,
        guardados: ins.saved ?? null, compartidos: ins.shares ?? null, interacciones: ins.total_interactions ?? null,
        seguidores: ins.follows ?? null, visitas_perfil: ins.profile_visits ?? null,
        tiempo_medio_ms: ins.ig_reels_avg_watch_time ?? null, tasa_salto: ins.reels_skip_rate ?? null, metricas: ins,
      });
      n++;
    } else sin++;
    await db.from("mkt_ig_media").update(row).eq("ig_media_id", m.ig_media_id);
  }
  return { cuenta: c.username, actualizadas: n, sin_datos: sin, pendientes: (ms ?? []).length - n - sin };
}

Deno.serve(async (req) => {
  const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-sync-key") !== cfg.valor) return new Response("no autorizado", { status: 401 });
  const mp = new URL(req.url).searchParams.get("modo");
  const modo = mp === "completo" || mp === "historico" || mp === "comentarios" || mp === "metricas" ? mp : "nuevos";
  const { data: cuentas } = await db.from("mkt_ig_cuentas").select("*").eq("activa", true);
  const res = [];
  for (const c of cuentas ?? []) {
    try { res.push(modo === "comentarios" ? await syncComentarios(c) : modo === "metricas" ? await syncMetricas(c) : await syncCuenta(c, modo)); }
    catch (e) {
      await db.from("mkt_ig_cuentas").update({ ultimo_error: String(e).slice(0, 500) }).eq("ig_user_id", c.ig_user_id);
      res.push({ cuenta: c.username, error: String(e) });
    }
  }
  return Response.json({ modo, res });
});
