// Rellena las métricas automáticas de los embudos (mkt_embudo_ediciones.valores_auto) desde las herramientas conectadas.
// Meta Ads (gasto, impresiones, clics, CTR, visitas a la landing, registros) por cuenta + filtro de nombre de campaña,
// entre el inicio y el fin de captación de cada edición; Sendflow (clics, entradas y salidas de la campaña de la edición).
// YouTube (pico de espectadores, duración media vista y duración del directo de cada clase con vídeo en cfg.videos).
//   ?modo=sendflow_campanas  guarda la lista de campañas de Sendflow (cron diario y al conectar)
//   ?edicion=<uuid>  solo esa edición (botón «Actualizar» de la app)
//   ?modo=probar     lista las cuentas publicitarias que ve el token (para la pestaña Conexiones)
//   ?modo=youtube_debug&video=<id>  respuesta cruda de YouTube para un vídeo
// Protegida con la cabecera x-sync-key (clave aleatoria en mkt_config, solo legible con service role).
import { createClient } from "npm:@supabase/supabase-js@2";

const G = "https://graph.facebook.com/v23.0";
const TOKEN_SERVIDOR = Deno.env.get("META_ADS_TOKEN") ?? Deno.env.get("META_IG_TOKEN")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function g(path: string, params: Record<string, string> = {}, token = TOKEN_SERVIDOR) {
  const u = new URL(G + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set("access_token", token);
  const j = await (await fetch(u)).json();
  if (j.error) throw new Error(`${j.error.code}: ${j.error.message}`);
  return j;
}

type Metrica = { k: string; origen?: string; fuente?: string; clase?: string };
type Cfg = { meta?: { cuenta?: string; filtro?: string } };

const accion = (acts: { action_type: string; value: string }[] | undefined, ...tipos: string[]) => {
  for (const t of tipos) {
    const a = acts?.find((x) => x.action_type === t);
    if (a) return Number(a.value);
  }
  return null;
};

async function metaAds(token: string, cuenta: string, filtro: string, desde: string, hasta: string) {
  const params: Record<string, string> = {
    fields: "spend,impressions,inline_link_clicks,inline_link_click_ctr,actions",
    time_range: JSON.stringify({ since: desde, until: hasta }),
    level: "account",
    // Misma ventana de atribución que el Administrador de anuncios (la configurada en cada conjunto de anuncios).
    use_unified_attribution_setting: "true",
  };
  if (filtro.trim()) params.filtering = JSON.stringify([{ field: "campaign.name", operator: "CONTAIN", value: filtro.trim() }]);
  const id = cuenta.startsWith("act_") ? cuenta : "act_" + cuenta;
  const j = await g(`/${id}/insights`, params, token);
  const d = j.data?.[0];
  if (!d) return { "meta.gasto": 0, "meta.impresiones": 0, "meta.clics": 0 };
  return {
    "meta.gasto": Number(d.spend ?? 0),
    "meta.impresiones": Number(d.impressions ?? 0),
    "meta.clics": Number(d.inline_link_clicks ?? 0),
    "meta.ctr": d.inline_link_click_ctr != null ? Number(d.inline_link_click_ctr) / 100 : null,
    "meta.visitas_landing": accion(d.actions, "landing_page_view", "omni_landing_page_view"),
    "meta.registros": accion(d.actions, "complete_registration", "offsite_conversion.fb_pixel_complete_registration", "omni_complete_registration", "lead"),
  } as Record<string, number | null>;
}

/** Gasto y registros del píxel por día (zona horaria de la cuenta publicitaria), misma atribución que el Administrador. */
async function metaDiario(token: string, cuenta: string, filtro: string, desde: string, hasta: string) {
  const params: Record<string, string> = {
    fields: "spend,actions", time_increment: "1", level: "account", limit: "100",
    time_range: JSON.stringify({ since: desde, until: hasta }), use_unified_attribution_setting: "true",
  };
  if (filtro.trim()) params.filtering = JSON.stringify([{ field: "campaign.name", operator: "CONTAIN", value: filtro.trim() }]);
  const id = cuenta.startsWith("act_") ? cuenta : "act_" + cuenta;
  const j = await g(`/${id}/insights`, params, token);
  return ((j.data ?? []) as any[]).map((d) => ({
    dia: d.date_start as string, gasto: Number(d.spend ?? 0),
    registros_pixel: accion(d.actions, "complete_registration", "offsite_conversion.fb_pixel_complete_registration", "omni_complete_registration") ?? 0,
  }));
}

const hoy = () => new Date().toISOString().slice(0, 10);

// ───── Sendflow (grupos de WhatsApp): cada edición apunta a una campaña (release) de Sendflow ─────
const SF = "https://sendflow.pro/sendapi";
class LimiteSF extends Error {}
async function sf(clave: string, ruta: string) {
  const r = await fetch(SF + ruta, { headers: { Authorization: `Bearer ${clave}`, Accept: "application/json" } });
  const t = await r.text();
  let j: any = null; try { j = JSON.parse(t); } catch { /* texto */ }
  if (j?.code === "rate-limit-exceeded") throw new LimiteSF("Sendflow pide esperar un minuto");
  if (!r.ok) throw new Error(`Sendflow ${r.status}: ${(j?.message ?? t).slice(0, 200)}`);
  return j;
}
const totalDe = (x: any): number | null => {
  if (x == null) return null;
  if (typeof x === "number") return x;
  if (typeof x.total === "number") return x.total;
  if (x.dates && typeof x.dates === "object") return Object.values(x.dates).reduce((a: number, b: any) => a + (Number(b) || 0), 0);
  return null;
};
/** Clics, entradas y salidas de una campaña de Sendflow. */
async function sendflow(clave: string, release: string) {
  const j = await sf(clave, `/releases/${encodeURIComponent(release)}/analytics`);
  const d = j?.data ?? j;
  // Sendflow solo guarda unos meses de historial: si en una campaña antigua ya no constan entradas, no hay dato fiable.
  const ent = totalDe(d?.add), sal = totalDe(d?.remove);
  if (!ent && (sal ?? 0) > 0) return null;
  return {
    totales: { "sendflow.clics": totalDe(d?.clicks), "sendflow.entradas": totalDe(d?.add), "sendflow.salidas": totalDe(d?.remove) } as Record<string, number | null>,
    // Entradas y salidas por día («DDMMYYYY» → n). Sendflow no da la hora.
    entradasDia: (d?.add?.dates ?? {}) as Record<string, number>,
    salidasDia: (d?.remove?.dates ?? {}) as Record<string, number>,
  };
}

const isoDe = (k: string) => `${k.slice(4, 8)}-${k.slice(2, 4)}-${k.slice(0, 2)}`; // «DDMMYYYY» → «YYYY-MM-DD»

/** Guarda en mkt_wa_dia una fila por día del grupo de WhatsApp (entradas, salidas y miembros acumulados).
 *  Las filas escritas a mano o por la API (fuente ≠ sendflow) no se pisan. */
async function guardarDias(empresa: string, edicion: string, ent: Record<string, number>, sal: Record<string, number>) {
  const dias = [...new Set([...Object.keys(ent), ...Object.keys(sal)].filter((k) => /^\d{8}$/.test(k)).map(isoDe))].sort();
  if (!dias.length) return;
  const { data: propias } = await db.from("mkt_wa_dia").select("fecha").eq("edicion_id", edicion).neq("fuente", "sendflow");
  const fijas = new Set((propias ?? []).map((r: any) => r.fecha));
  const porIso = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [isoDe(k), Number(v) || 0]));
  const e = porIso(ent), x = porIso(sal);
  let miembros = 0;
  const filas = [];
  for (const f of dias) {
    miembros += (e[f] ?? 0) - (x[f] ?? 0);
    if (!fijas.has(f)) filas.push({ empresa_id: empresa, edicion_id: edicion, fecha: f, entradas: e[f] ?? 0, salidas: x[f] ?? 0, miembros, fuente: "sendflow", updated_at: new Date().toISOString() });
  }
  if (filas.length) { const { error } = await db.from("mkt_wa_dia").upsert(filas); if (error) throw new Error("mkt_wa_dia: " + error.message); }
}

/** Cortes fijos: entradas y salidas del grupo desde el inicio de captación hasta la víspera de la clase 1 y de la de venta.
 *  Sale de mkt_wa_dia. Sin fecha de la clase o sin días guardados: vacío. */
const CORTES: [string, string, "entradas" | "salidas"][] = [
  ["sendflow.salidas_c1", "c1", "salidas"], ["sendflow.entradas_c1", "c1", "entradas"],
  ["sendflow.salidas_venta", "venta", "salidas"], ["sendflow.entradas_venta", "venta", "entradas"],
];
async function cortesDe(ed: any) {
  const clases = ed.cfg?.clases ?? {};
  const r: Record<string, number | null> = {};
  if (!clases.c1 && !clases.venta) return r;
  const { data } = await db.from("mkt_wa_dia").select("fecha,entradas,salidas").eq("edicion_id", ed.id);
  const filas = (data ?? []) as { fecha: string; entradas: number | null; salidas: number | null }[];
  for (const [fuente, clase, campo] of CORTES) {
    const dia = String(clases[clase] ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) continue;
    const dentro = filas.filter((f) => f.fecha < dia && (!ed.inicio || f.fecha >= ed.inicio));
    r[fuente] = dentro.length ? dentro.reduce((a, f) => a + (Number(f[campo]) || 0), 0) : null;
  }
  return r;
}
// ───── YouTube (clases en directo del webinar): pico de espectadores, duración media vista y duración del directo ─────
// Cada edición guarda en cfg.videos el id del vídeo de cada clase ({ c1: "…", c2: "…" }). Se usa la conexión de
// YouTube de la app (refresh token en mkt_credenciales «youtube» + app de Google «google_app»).
const YT = "https://www.googleapis.com/youtube/v3";
const YTA = "https://youtubeanalytics.googleapis.com/v2/reports";
async function tokenYoutube(eid: string): Promise<string | null> {
  const [{ data: c }, { data: app }] = await Promise.all([
    db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "youtube").maybeSingle(),
    db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "google_app").maybeSingle(),
  ]);
  if (!c?.secreto || !app?.secreto) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: (app.datos as any).client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error("YouTube: " + (j.error_description ?? j.error ?? `Google ${r.status}`) + " (vuelve a conectar YouTube)");
  return j.access_token as string;
}
async function ytJ(url: string, token: string) {
  const r = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`YouTube: ${j.error?.message ?? r.status}`);
  return j;
}
/** «PT1H32M10S» → minutos. */
const minutosIso = (d: string | undefined) => {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d ?? "");
  if (!m) return null;
  return (Number(m[1] ?? 0) * 1440) + (Number(m[2] ?? 0) * 60) + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60;
};
/** Datos de un vídeo: duración del directo (inicio–fin reales; si no fue directo, la del vídeo), pico de espectadores
 *  a la vez (informe «Concurrent viewers», solo con el filtro del vídeo) y duración media vista. */
async function youtubeVideo(token: string, id: string, debug = false) {
  const v = (await ytJ(`${YT}/videos?part=liveStreamingDetails,contentDetails,snippet&id=${encodeURIComponent(id)}`, token)).items?.[0];
  if (!v) throw new Error(`YouTube: el vídeo ${id} no existe o no es de este canal`);
  const ls = v.liveStreamingDetails ?? {};
  const ini = ls.actualStartTime ? Date.parse(ls.actualStartTime) : NaN, fin = ls.actualEndTime ? Date.parse(ls.actualEndTime) : NaN;
  const duracion = Number.isFinite(ini) && Number.isFinite(fin) ? (fin - ini) / 60000 : minutosIso(v.contentDetails?.duration);
  const desde = String(ls.actualStartTime ?? v.snippet?.publishedAt ?? "2005-01-01").slice(0, 10);
  const informe = (metricas: string, dims = "") => {
    const u = new URL(YTA);
    u.searchParams.set("ids", "channel==MINE"); u.searchParams.set("startDate", desde); u.searchParams.set("endDate", hoy());
    u.searchParams.set("metrics", metricas); u.searchParams.set("filters", `video==${id}`);
    if (dims) u.searchParams.set("dimensions", dims);
    return ytJ(u.toString(), token);
  };
  const fila = (j: any) => Object.fromEntries(((j.columnHeaders ?? []) as any[]).map((h, i) => [h.name, j.rows?.[0]?.[i]]));
  let pico: number | null = null, media: number | null = null;
  const crudo: Record<string, unknown> = {};
  try { const j = await informe("peakConcurrentViewers"); crudo.pico = j; const f = fila(j); if (f.peakConcurrentViewers != null) pico = Number(f.peakConcurrentViewers); }
  catch (e) { crudo.pico = String(e); }
  // Duración media de TODAS las visualizaciones (directo + diferido), la misma cifra que enseña YouTube Studio.
  try { const j = await informe("averageViewDuration"); crudo.media = j; const f = fila(j); if (f.averageViewDuration != null) media = Number(f.averageViewDuration) / 60; }
  catch (e) { crudo.media = String(e); }
  return { pico, media, duracion, ...(debug ? { crudo, live: ls, titulo: v.snippet?.title } : {}) };
}

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** Si la edición no tiene campaña elegida, busca la de su mes (p. ej. «WEBINAR NOVIEMBRE» para una edición de noviembre). */
function campanaDe(camps: { id: string; name: string; archived?: boolean }[], nombreEd: string, fecha: string | null) {
  const n = sinAcentos(nombreEd);
  const exacta = camps.find((c) => sinAcentos(c.name).replace(/[^a-z0-9 ]/g, "").trim() === n.replace(/[^a-z0-9 ]/g, "").trim());
  if (exacta) return exacta.id;
  const mes = fecha ? MESES[Number(fecha.slice(5, 7)) - 1] : MESES.find((m) => n.includes(m));
  if (!mes) return null;
  const cand = camps.filter((c) => /webinar|reto|clase/.test(sinAcentos(c.name)) && sinAcentos(c.name).includes(mes));
  return cand.length === 1 ? cand[0].id : null;
}

Deno.serve(async (req) => {
  const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-sync-key") !== cfg.valor) return new Response("no autorizado", { status: 401 });
  const url = new URL(req.url);

  // Exploración interna (solo con la clave de sincronización): GET a Sendflow o GHL con la clave conectada en la app.
  if (url.searchParams.get("modo") === "sondear") {
    const h = url.searchParams.get("h") ?? "";
    const ruta = url.searchParams.get("ruta") ?? "/";
    const { data: cr } = await db.from("mkt_credenciales").select("secreto,datos").eq("herramienta", h).limit(1).maybeSingle();
    if (!cr?.secreto) return Response.json({ error: "sin credencial" });
    const base = h === "sendflow" ? "https://sendflow.pro/sendapi" : "https://services.leadconnectorhq.com";
    const ruta2 = ruta.replace("{loc}", (cr.datos as any)?.location_id ?? "");
    const r = await fetch(base + ruta2, { headers: { Authorization: `Bearer ${cr.secreto}`, Accept: "application/json", Version: url.searchParams.get("v") ?? "2021-04-15" } });
    const t = await r.text();
    return Response.json({ status: r.status, cuerpo: t.slice(0, Number(url.searchParams.get("max") ?? 6000)) });
  }

  // Lista de campañas de Sendflow (para elegirla en cada edición). Se guarda en mkt_conexiones.cfg.campanas.
  if (url.searchParams.get("modo") === "sendflow_campanas") {
    const { data: crs } = await db.from("mkt_credenciales").select("empresa_id,secreto").eq("herramienta", "sendflow");
    const res: unknown[] = [];
    for (const cr of crs ?? []) {
      if (!cr.secreto) continue;
      try {
        const j = await sf(cr.secreto, "/releases");
        const lista = (Array.isArray(j) ? j : j?.data ?? []).map((c: any) => ({ id: c.id, name: c.name, archived: !!c.archived, slug: c.slug ?? null }));
        await db.from("mkt_conexiones").upsert({ empresa_id: cr.empresa_id, herramienta: "sendflow", estado: "ok", detalle: `${lista.length} campañas · lectura automática activa`, cfg: { campanas: lista, at: new Date().toISOString() }, updated_at: new Date().toISOString() });
        res.push({ empresa: cr.empresa_id, n: lista.length });
      } catch (e) { res.push({ empresa: cr.empresa_id, error: String(e) }); }
    }
    return Response.json(res);
  }

  // Diagnóstico: qué devuelve Meta para una edición con y sin la atribución del Administrador.
  if (url.searchParams.get("modo") === "meta_debug") {
    const { data: ed } = await db.from("mkt_embudo_ediciones").select("empresa_id,inicio,fin,fecha_clave,cfg,mkt_embudos(cfg)").eq("id", url.searchParams.get("ed") ?? "").maybeSingle();
    if (!ed) return Response.json({ error: "edición no encontrada" });
    const emb = (ed as any).mkt_embudos;
    const cuenta = String(emb?.cfg?.meta?.cuenta ?? ""), filtro = String((ed.cfg as any)?.meta?.filtro ?? emb?.cfg?.meta?.filtro ?? "");
    const { data: cr } = await db.from("mkt_credenciales").select("secreto").eq("empresa_id", ed.empresa_id).eq("herramienta", "meta").maybeSingle();
    const tk = cr?.secreto ?? TOKEN_SERVIDOR;
    const id = cuenta.startsWith("act_") ? cuenta : "act_" + cuenta;
    const desde = url.searchParams.get("desde") ?? ed.inicio, hasta = url.searchParams.get("hasta") ?? ed.fin ?? hoy();
    const base: Record<string, string> = { fields: "spend,actions", level: "account", time_range: JSON.stringify({ since: desde, until: hasta }) };
    if (filtro) base.filtering = JSON.stringify([{ field: "campaign.name", operator: "CONTAIN", value: filtro }]);
    const tipos = (d: any) => Object.fromEntries(((d?.actions ?? []) as any[]).filter((a) => /regist|lead/.test(a.action_type)).map((a) => [a.action_type, a.value]));
    const res: Record<string, unknown> = { cuenta, filtro, desde, hasta };
    for (const [k, extra] of [["por_defecto", {}], ["unificada", { use_unified_attribution_setting: "true" }], ["sin_filtro_unificada", { use_unified_attribution_setting: "true", filtering: "[]" }]] as [string, Record<string, string>][]) {
      try { const j = await g(`/${id}/insights`, { ...base, ...extra }, tk); res[k] = { gasto: j.data?.[0]?.spend, ...tipos(j.data?.[0]) }; }
      catch (e) { res[k] = String(e); }
    }
    try { res.diario = await metaDiario(tk, cuenta, filtro, desde!, hasta!); } catch (e) { res.diario = String(e); }
    return Response.json(res);
  }

  // Diagnóstico: qué devuelve YouTube para un vídeo (?modo=youtube_debug&video=<id>[&empresa=<uuid>]).
  if (url.searchParams.get("modo") === "youtube_debug") {
    let eid = url.searchParams.get("empresa");
    if (!eid) { const { data } = await db.from("mkt_credenciales").select("empresa_id").eq("herramienta", "youtube").limit(1).maybeSingle(); eid = data?.empresa_id ?? null; }
    try {
      const tk = eid ? await tokenYoutube(eid) : null;
      if (!tk) return Response.json({ error: "YouTube sin conectar" });
      return Response.json(await youtubeVideo(tk, url.searchParams.get("video") ?? "", true));
    } catch (e) { return Response.json({ error: String(e) }); }
  }

  if (url.searchParams.get("modo") === "probar") {
    try {
      const j = await g("/me/adaccounts", { fields: "id,name,account_status", limit: "50" });
      return Response.json({ ok: true, cuentas: j.data });
    } catch (e) { return Response.json({ ok: false, error: String(e) }); }
  }

  // Lista de formularios de GoHighLevel (para elegir en Ajustes del embudo): se refresca en cada vuelta.
  if (!url.searchParams.get("edicion")) {
    const { data: crs } = await db.from("mkt_credenciales").select("empresa_id,secreto,datos").eq("herramienta", "ghl");
    for (const cr of crs ?? []) {
      const loc = (cr.datos as any)?.location_id;
      if (!cr.secreto || !loc) continue;
      try {
        const r = await fetch(`https://services.leadconnectorhq.com/forms/?locationId=${encodeURIComponent(loc)}&limit=100`, { headers: { Authorization: `Bearer ${cr.secreto}`, Version: "2021-07-28", Accept: "application/json" } });
        const j = await r.json().catch(() => ({}));
        const cfgGhl = r.ok ? { formularios: ((j.forms ?? []) as any[]).map((f) => ({ id: f.id, name: f.name })), at: new Date().toISOString() } : { formularios: [], error: `GoHighLevel ${r.status}: ${String(j.message ?? "").slice(0, 120)}` };
        await db.from("mkt_conexiones").update({ cfg: cfgGhl }).eq("empresa_id", cr.empresa_id).eq("herramienta", "ghl");
      } catch { /* siguiente vuelta */ }
    }
  }

  const soloEd = url.searchParams.get("edicion");
  let q = db.from("mkt_embudo_ediciones").select("id,embudo_id,empresa_id,nombre,inicio,fin,fecha_clave,cfg,valores_auto,mkt_embudos(metricas,cfg,archivado)");
  if (soloEd) q = q.eq("id", soloEd);
  const corte = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  const { data: eds, error } = await q;
  if (error) return new Response(error.message, { status: 500 });

  // Token de Meta conectado desde la app (Configuración → Conexiones); si no hay, el del servidor.
  const tokens = new Map<string, string>();
  const tokenDe = async (eid: string) => {
    if (!tokens.has(eid)) {
      const { data } = await db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "meta").maybeSingle();
      tokens.set(eid, data?.secreto ?? TOKEN_SERVIDOR);
    }
    return tokens.get(eid)!;
  };
  const out: unknown[] = [];
  const estadoMeta = new Map<string, { ok: boolean; detalle: string }>();
  // Sendflow: clave y campañas por empresa; si pide esperar, se deja para la siguiente vuelta.
  const sfCache = new Map<string, { clave: string | null; camps: { id: string; name: string; archived?: boolean }[] }>();
  const sfDe = async (eid: string) => {
    if (!sfCache.has(eid)) {
      const [{ data: cr }, { data: cx }] = await Promise.all([
        db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "sendflow").maybeSingle(),
        db.from("mkt_conexiones").select("cfg").eq("empresa_id", eid).eq("herramienta", "sendflow").maybeSingle(),
      ]);
      sfCache.set(eid, { clave: cr?.secreto ?? null, camps: (cx?.cfg as any)?.campanas ?? [] });
    }
    return sfCache.get(eid)!;
  };
  let sfEsperar = false, sfEsperado = false;
  // YouTube: un token de acceso por empresa y vuelta (null = sin conectar).
  const ytTokens = new Map<string, Promise<string | null>>();
  const ytTokenDe = (eid: string) => { if (!ytTokens.has(eid)) ytTokens.set(eid, tokenYoutube(eid)); return ytTokens.get(eid)!; };
  for (const ed of eds ?? []) {
    const emb = (ed as any).mkt_embudos;
    if (!emb || emb.archivado) continue;
    const ms: Metrica[] = Array.isArray(emb.metricas) ? emb.metricas : [];
    const autosMeta = ms.filter((m) => m.origen === "auto" && m.fuente?.startsWith("meta."));
    const autosSf = ms.filter((m) => m.origen === "auto" && m.fuente?.startsWith("sendflow."));
    const autosPag = ms.filter((m) => m.origen === "auto" && m.fuente?.startsWith("pagina."));
    const autosGhl = ms.filter((m) => m.origen === "auto" && m.fuente === "ghl.leads");
    const autosYt = ms.filter((m) => m.origen === "auto" && m.fuente?.startsWith("youtube.") && m.clase);
    if (!autosMeta.length && !autosSf.length && !autosPag.length && !autosGhl.length && !autosYt.length) continue;
    // Cada hora se releen solo las ediciones recientes o futuras; las antiguas, una vez, si les falta algún dato.
    const reciente = !!soloEd || !ed.fecha_clave || ed.fecha_clave >= corte;
    // Los cortes (hasta la víspera de una clase) salen de mkt_wa_dia, no de Sendflow directamente.
    const esCorte = (m: Metrica) => CORTES.some(([f]) => f === m.fuente);
    const autosCorte = autosSf.filter(esCorte);
    const faltaSf = !(ed.valores_auto ?? {})._sf_sin_historial && autosSf.some((m) => !esCorte(m) && (ed.valores_auto ?? {})[m.k] == null);
    const faltaGhl = !!emb.cfg?.ghl?.form && autosGhl.some((m) => (ed.valores_auto ?? {})[m.k] == null);
    // Impresiones (para el CPM de «Cuellos de botella»): las ediciones antiguas se leen de Meta una sola vez si les faltan.
    const faltaImp = !!(ed.inicio ?? ed.fecha_clave) && autosMeta.some((m) => m.fuente === "meta.impresiones" && (ed.valores_auto ?? {})[m.k] == null);
    // YouTube: las ediciones antiguas se leen una vez si a una clase con vídeo le falta algún dato.
    const videos = ((ed.cfg as any)?.videos ?? {}) as Record<string, string>;
    const faltaYt = autosYt.some((m) => videos[m.clase!] && (ed.valores_auto ?? {})[m.k] == null) && !(ed.valores_auto ?? {})._yt_sin_datos;
    if (!reciente && !faltaSf && !faltaGhl && !faltaImp && !faltaYt) {
      // Edición antigua: solo se recalculan los cortes (por si se han escrito días a mano o por la API).
      if (autosCorte.length) {
        const r = await cortesDe(ed);
        const va2: Record<string, number> = { ...(ed.valores_auto ?? {}) };
        let cambia = false;
        for (const m of autosCorte) {
          const v = r[m.fuente!];
          if (v == null) { if (va2[m.k] != null) { delete va2[m.k]; cambia = true; } }
          else if (va2[m.k] !== v) { va2[m.k] = v; cambia = true; }
        }
        if (cambia) await db.from("mkt_embudo_ediciones").update({ valores_auto: va2 }).eq("id", ed.id);
      }
      continue;
    }
    const va: Record<string, number> = { ...(ed.valores_auto ?? {}) };
    const errores: string[] = [];
    let leido = false;
    const poner = (lista: Metrica[], r: Record<string, number | null>) => {
      for (const m of lista) { const v = r[m.fuente!]; if (v != null && Number.isFinite(v)) va[m.k] = Math.round(v * 10000) / 10000; }
      leido = true;
    };

    if (autosMeta.length && (reciente || faltaImp)) {
      const c: Cfg = { ...(emb.cfg ?? {}), ...(ed.cfg ?? {}), meta: { ...(emb.cfg?.meta ?? {}), ...(ed.cfg?.meta ?? {}) } };
      const desde = ed.inicio ?? ed.fecha_clave;
      const hasta = [ed.fin ?? ed.fecha_clave ?? hoy(), hoy()].sort()[0];
      if (!c.meta?.cuenta || !desde) errores.push(!c.meta?.cuenta ? "Falta la cuenta de Meta Ads en el embudo" : "Falta la fecha de inicio de captación");
      else {
        try {
          poner(autosMeta, await metaAds(await tokenDe(ed.empresa_id), c.meta.cuenta, c.meta.filtro ?? "", desde, hasta));
          const dias = await metaDiario(await tokenDe(ed.empresa_id), c.meta.cuenta, c.meta.filtro ?? "", desde, hasta);
          if (dias.length) await db.from("mkt_embudo_diario").upsert(dias.map((d) => ({ edicion_id: ed.id, ...d, at: new Date().toISOString() })));
          estadoMeta.set(ed.empresa_id, { ok: true, detalle: `Cuenta ${c.meta.cuenta} · última lectura correcta` });
        } catch (e) {
          errores.push("Meta Ads: " + String(e).slice(0, 300));
          if (!estadoMeta.get(ed.empresa_id)?.ok) estadoMeta.set(ed.empresa_id, { ok: false, detalle: String(e).slice(0, 300) });
        }
      }
    }

    // Contador propio de la página (mkt-contador): solo si el contador ya estaba puesto al empezar la captación,
    // para no pisar con cifras a medias las de ediciones anteriores.
    if (autosPag.length && reciente) {
      const desde = ed.inicio ?? ed.fecha_clave;
      const hasta = ed.fin ?? ed.fecha_clave ?? hoy();
      const embId = (ed as any).embudo_id as string;
      const { data: pri } = await db.from("mkt_pagina_eventos").select("dia").eq("embudo_id", embId).order("dia").limit(1).maybeSingle();
      if (pri && desde && desde >= pri.dia) {
        const r: Record<string, number | null> = {};
        for (const [fuente, tipo] of [["pagina.visitas", "visita"], ["pagina.registros", "registro"]]) {
          const { count } = await db.from("mkt_pagina_eventos").select("id", { count: "exact", head: true }).eq("embudo_id", embId).eq("tipo", tipo).not("visitante", "like", "prueba%").gte("dia", desde).lte("dia", hasta);
          r[fuente] = count ?? null;
        }
        poner(autosPag, r);
      }
    }

    // GoHighLevel: personas únicas que envían el formulario del embudo dentro de la ventana de la edición (fecha y hora
    // de Madrid), sin pruebas. Los envíos los copia mkt-ghl-envios; solo se cuenta cuando su histórico ya cubre la edición.
    if (autosGhl.length && (reciente || faltaGhl)) {
      const form = (ed.cfg as any)?.ghl?.form ?? emb.cfg?.ghl?.form;
      const desde = ed.inicio ?? ed.fecha_clave;
      if (!form) errores.push("GoHighLevel: elige el formulario de registro en Ajustes del embudo");
      else if (desde) {
        const { data: st } = await db.from("mkt_ghl_sync").select("bf_hasta").eq("form_id", form).maybeSingle();
        if (!st?.bf_hasta || st.bf_hasta > desde) errores.push("GoHighLevel: aún se están copiando los registros de estas fechas");
        else {
          const { data: n, error: e } = await db.rpc("mkt_ghl_leads", { p_edicion: ed.id, p_form: form });
          if (e) errores.push("GoHighLevel: " + e.message); else poner(autosGhl, { "ghl.leads": Number(n) });
        }
      }
    }

    // YouTube: por cada clase con vídeo, pico de espectadores, duración media vista y duración del directo.
    if (autosYt.length && (reciente || faltaYt)) {
      try {
        const tk = await ytTokenDe(ed.empresa_id);
        if (tk) {
          let sinDatos = true;
          for (const c of [...new Set(autosYt.map((m) => m.clase!))]) {
            const lista = autosYt.filter((m) => m.clase === c);
            if (!videos[c]) { for (const m of lista) delete va[m.k]; continue; }
            try {
              const r = await youtubeVideo(tk, videos[c]);
              if (r.pico != null || r.media != null) sinDatos = false;
              poner(lista, { "youtube.pico": r.pico, "youtube.duracion_media": r.media, "youtube.duracion": r.duracion });
            } catch (e) { errores.push(`${c}: ` + String((e as Error).message ?? e).slice(0, 200)); }
          }
          // Vídeos sin estadísticas (p. ej. de otro canal): no se vuelve a intentar cada hora en ediciones antiguas.
          if (sinDatos && !reciente) va._yt_sin_datos = 1; else delete va._yt_sin_datos;
        }
      } catch (e) { errores.push(String((e as Error).message ?? e).slice(0, 300)); }
    }

    // Si la edición se lee solo por las impresiones, no se llama a Sendflow (límite de 1 llamada por minuto).
    if (autosSf.length && !sfEsperar && (reciente || faltaSf || faltaGhl)) {
      const s = await sfDe(ed.empresa_id);
      const release = (ed.cfg as any)?.sendflow ?? campanaDe(s.camps, (ed as any).nombre ?? "", ed.fecha_clave ?? ed.inicio);
      if (!s.clave) { /* sin conectar: la app ya enseña el botón «Conectar» */ }
      else if (!release) errores.push(s.camps.length ? "Sendflow: elige la campaña de esta edición" : "Sendflow: aún no se han leído las campañas");
      else {
        const leerSf = async () => {
          const sfr = await sendflow(s.clave!, release);
          if (sfr) {
            const r = sfr.totales;
            await guardarDias(ed.empresa_id, ed.id, sfr.entradasDia, sfr.salidasDia);
            poner(autosSf.filter((m) => !esCorte(m)), r);
          }
          else { va._sf_sin_historial = 1; for (const m of autosSf) if (!esCorte(m)) delete va[m.k]; }
        };
        try { await leerSf(); }
        catch (e) {
          if (!(e instanceof LimiteSF)) errores.push(String(e).slice(0, 300));
          else if (sfEsperado) sfEsperar = true; // ya esperamos una vez en esta vuelta: el resto, en la siguiente
          else {
            sfEsperado = true;
            await new Promise((r) => setTimeout(r, 61_000));
            try { await leerSf(); } catch (e2) { if (e2 instanceof LimiteSF) sfEsperar = true; else errores.push(String(e2).slice(0, 300)); }
          }
        }
      }
    }

    if (autosCorte.length) {
      const r = await cortesDe(ed);
      for (const m of autosCorte) { const v = r[m.fuente!]; if (v == null) delete va[m.k]; else va[m.k] = v; }
    }
    await db.from("mkt_embudo_ediciones").update({ valores_auto: va, auto_at: new Date().toISOString(), auto_error: errores.join(" · ") || null }).eq("id", ed.id);
    out.push({ id: ed.id, leido, errores });
  }
  for (const [empresa_id, s] of estadoMeta)
    await db.from("mkt_conexiones").upsert({ empresa_id, herramienta: "meta_ads", estado: s.ok ? "ok" : "error", detalle: s.detalle, updated_at: new Date().toISOString() });
  return Response.json({ n: out.length, out });
});
