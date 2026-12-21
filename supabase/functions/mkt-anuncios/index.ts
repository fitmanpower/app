// Apartado Anuncios: lee de Meta cada anuncio (campaña, conjunto, creatividad, presupuesto y estado) y sus cifras por día,
// y deja gestionarlos desde la app.
//   POST ?accion=sync[&empresa=<uuid>][&dias=N]   (cron cada hora o botón «Actualizar», x-sync-key) anuncios + últimos N días (3 por defecto; la 1.ª vez 120)
//   POST ?accion=estado      (JWT editor, {empresa, id, estado: ACTIVE|PAUSED})   enciende o apaga un anuncio, conjunto o campaña
//   POST ?accion=presupuesto (JWT editor, {empresa, id, euros})                   presupuesto diario de un conjunto o campaña
//   POST ?accion=duplicar    (JWT editor, {empresa, id, nivel: ad|adset|campaign}) copia en pausa
//   POST ?accion=renombrar   (JWT editor, {empresa, id, nombre})
import { createClient } from "npm:@supabase/supabase-js@2";

const G = "https://graph.facebook.com/v23.0";
const TOKEN_SERVIDOR = Deno.env.get("META_ADS_TOKEN") ?? Deno.env.get("META_IG_TOKEN") ?? "";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const dia = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

async function g(path: string, params: Record<string, string>, token: string, metodo = "GET") {
  const u = new URL(path.startsWith("http") ? path : G + path);
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) (metodo === "GET" ? u.searchParams : body).set(k, v);
  (metodo === "GET" ? u.searchParams : body).set("access_token", token);
  const r = await fetch(u, metodo === "GET" ? undefined : { method: metodo, body });
  const j = await r.json();
  if (j.error) throw new Error(`Meta ${j.error.code}: ${j.error.error_user_msg ?? j.error.message}`);
  return j;
}
/** Si Meta pide menos datos («reduce the amount of data», código 1), repite con páginas más pequeñas. */
async function gPocoAPoco(path: string, params: Record<string, string>, token: string) {
  let limite = Number(params.limit ?? 100);
  for (;;) {
    try { return await g(path, { ...params, ...(path.startsWith("http") ? {} : { limit: String(limite) }) }, token); }
    catch (e) {
      if (!/Meta 1:|reduce the amount/i.test(String((e as Error).message)) || limite <= 5) throw e;
      limite = Math.max(5, Math.floor(limite / 3));
      if (path.startsWith("http")) { const u = new URL(path); u.searchParams.set("limit", String(limite)); path = u.toString(); }
    }
  }
}
/** Todas las páginas de una lista de Meta. */
async function todas(path: string, params: Record<string, string>, token: string, max = 400) {
  const out: any[] = [];
  let j = await gPocoAPoco(path, params, token);
  for (let i = 0; i < max; i++) {
    out.push(...(j.data ?? []));
    if (!j.paging?.next) break;
    j = await gPocoAPoco(j.paging.next, {}, token);
  }
  return out;
}

async function tokenDe(eid: string) {
  const { data } = await db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "meta").maybeSingle();
  return (data?.secreto as string) || TOKEN_SERVIDOR;
}
/** Cuentas publicitarias de la empresa: las de sus embudos y la de la conexión de Meta Ads. */
async function cuentasDe(eid: string) {
  const s = new Set<string>();
  const { data: es } = await db.from("mkt_embudos").select("cfg").eq("empresa_id", eid);
  for (const e of es ?? []) { const c = (e.cfg as any)?.meta?.cuenta; if (c) s.add(String(c).startsWith("act_") ? c : "act_" + c); }
  const { data: cx } = await db.from("mkt_conexiones").select("detalle,cfg").eq("empresa_id", eid).eq("herramienta", "meta_ads").maybeSingle();
  for (const c of ((cx?.cfg as any)?.cuentas ?? []) as string[]) s.add(c.startsWith("act_") ? c : "act_" + c);
  for (const m of String(cx?.detalle ?? "").matchAll(/act_\d+/g)) s.add(m[0]);
  return [...s];
}

const num = (v: unknown) => (v == null || v === "" ? 0 : Number(v) || 0);
const accion = (acts: any[] | undefined, ...tipos: string[]) => {
  for (const t of tipos) { const a = acts?.find((x) => x.action_type === t); if (a) return num(a.value); }
  return 0;
};
const seguidores = (acts: any[] | undefined) => (acts ?? []).filter((a) => /follow/i.test(a.action_type)).reduce((s, a) => Math.max(s, num(a.value)), 0);

async function sync(eid: string, dias: number | null) {
  const token = await tokenDe(eid);
  if (!token) throw new Error("Meta sin conectar");
  const cuentas = await cuentasDe(eid);
  let nAds = 0, nDias = 0;
  const { count } = await db.from("mkt_anuncios_dia").select("ad_id", { count: "exact", head: true }).eq("empresa_id", eid);
  const n = dias ?? (count ? 3 : 120); // la primera vez, 4 meses (más atrás: ?dias=)
  for (const cuenta of cuentas) {
    // 1) Anuncios con su campaña, conjunto y creatividad.
    const ads = await todas(`/${cuenta}/ads`, {
      fields: "id,name,status,effective_status,created_time,campaign{id,name,status,objective,daily_budget},adset{id,name,status,daily_budget},creative{thumbnail_url,image_url,title,body,video_id,instagram_permalink_url,object_story_spec,asset_feed_spec,link_url}",
      limit: "50", thumbnail_width: "320", thumbnail_height: "320",
    }, token);
    const filas = ads.map((a) => {
      const cr = a.creative ?? {}, oss = cr.object_story_spec ?? {}, ld = oss.link_data ?? {}, vd = oss.video_data ?? {}, af = cr.asset_feed_spec ?? {};
      const url = cr.link_url ?? ld.link ?? vd.call_to_action?.value?.link ?? af.link_urls?.[0]?.website_url ?? null;
      const cpres = num(a.campaign?.daily_budget), apres = num(a.adset?.daily_budget);
      return {
        empresa_id: eid, ad_id: a.id, cuenta, nombre: a.name ?? "", estado: a.status, estado_real: a.effective_status,
        campana_id: a.campaign?.id ?? null, campana: a.campaign?.name ?? null, campana_estado: a.campaign?.status ?? null, objetivo: a.campaign?.objective ?? null,
        conjunto_id: a.adset?.id ?? null, conjunto: a.adset?.name ?? null, conjunto_estado: a.adset?.status ?? null,
        presupuesto_diario: apres ? apres / 100 : cpres ? cpres / 100 : null, presupuesto_de: apres ? "conjunto" : cpres ? "campana" : null,
        miniatura: cr.thumbnail_url ?? null, imagen: cr.image_url ?? ld.picture ?? vd.image_url ?? null,
        titulo: cr.title ?? ld.name ?? vd.title ?? af.titles?.[0]?.text ?? null, texto: cr.body ?? ld.message ?? vd.message ?? af.bodies?.[0]?.text ?? null,
        url_destino: url, video_id: cr.video_id ?? vd.video_id ?? null, permalink: cr.instagram_permalink_url ?? null,
        creado_at: a.created_time ?? null, actualizado: new Date().toISOString(),
      };
    });
    for (let i = 0; i < filas.length; i += 200) {
      const { error } = await db.from("mkt_anuncios").upsert(filas.slice(i, i + 200), { onConflict: "empresa_id,ad_id" });
      if (error) throw new Error(error.message);
    }
    nAds += filas.length;

    // 2) Cifras por anuncio y día, en tramos de 30 días (Meta corta las respuestas grandes).
    const hasta = new Date();
    for (let fin = 0; fin < n; fin += 30) {
      const h = new Date(hasta.getTime() - fin * 86400000), d = new Date(hasta.getTime() - Math.min(n - 1, fin + 29) * 86400000);
      const filasDia = (await todas(`/${cuenta}/insights`, {
        level: "ad", time_increment: "1", limit: "200", use_unified_attribution_setting: "true",
        fields: "ad_id,spend,impressions,reach,inline_link_clicks,actions",
        time_range: JSON.stringify({ since: dia(d), until: dia(h) }),
      }, token, 1000)).map((r) => ({
        empresa_id: eid, ad_id: r.ad_id, fecha: r.date_start, gasto: num(r.spend), impresiones: num(r.impressions), alcance: num(r.reach),
        clics: num(r.inline_link_clicks),
        visitas_landing: accion(r.actions, "landing_page_view", "omni_landing_page_view"),
        registros: accion(r.actions, "complete_registration", "offsite_conversion.fb_pixel_complete_registration", "lead", "offsite_conversion.fb_pixel_lead"),
        seguidores: seguidores(r.actions),
        conversaciones: accion(r.actions, "onsite_conversion.messaging_conversation_started_7d"),
        acciones: Object.fromEntries((r.actions ?? []).map((a: any) => [a.action_type, num(a.value)])),
      }));
      for (let i = 0; i < filasDia.length; i += 500) {
        const { error } = await db.from("mkt_anuncios_dia").upsert(filasDia.slice(i, i + 500), { onConflict: "empresa_id,ad_id,fecha" });
        if (error) throw new Error(error.message);
      }
      nDias += filasDia.length;
    }
  }
  // 3) Primer y último día con gasto y gasto total de cada anuncio.
  await db.rpc("mkt_anuncios_fechas", { eid });
  await db.from("mkt_conexiones").update({ detalle: `Cuenta ${cuentas.join(", ")} · ${nAds} anuncios · última lectura correcta`, estado: "ok", updated_at: new Date().toISOString() })
    .eq("empresa_id", eid).eq("herramienta", "meta_ads");
  return { cuentas, anuncios: nAds, filas_dia: nDias, dias: n };
}

async function editor(req: Request, eid: string) {
  if (!/^[0-9a-f-]{36}$/.test(eid ?? "")) throw new Error("Falta la empresa");
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || m.rol === "lector") throw new Error("Sin permiso para cambiar anuncios");
}
/** El id pertenece a un anuncio, conjunto o campaña de esta empresa (para no tocar nada ajeno). */
async function esDeLaEmpresa(eid: string, id: string) {
  const { data } = await db.from("mkt_anuncios").select("ad_id").eq("empresa_id", eid).or(`ad_id.eq.${id},conjunto_id.eq.${id},campana_id.eq.${id}`).limit(1);
  if (!data?.length) throw new Error("Ese anuncio no es de tu cuenta");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url), a = url.searchParams.get("accion") ?? "sync";
  try {
    if (a === "sync") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "no autorizado" }, 401);
      const una = url.searchParams.get("empresa"), dias = url.searchParams.get("dias");
      const eids = una ? [una] : ((await db.from("mkt_conexiones").select("empresa_id").eq("herramienta", "meta_ads")).data ?? []).map((x) => x.empresa_id as string);
      const res: Record<string, unknown> = {};
      for (const eid of eids) {
        try { res[eid] = await sync(eid, dias ? Math.max(1, Math.min(1100, Number(dias))) : null); }
        catch (e) {
          // No se toca el detalle de la conexión: de él sale la cuenta publicitaria.
          res[eid] = { error: String((e as Error).message) };
          console.error("mkt-anuncios", eid, (e as Error).message);
        }
      }
      return json(res);
    }
    const b = await req.json().catch(() => ({}));
    await editor(req, b.empresa);
    const id = String(b.id ?? "");
    if (!/^\d+$/.test(id)) throw new Error("Falta el anuncio");
    await esDeLaEmpresa(b.empresa, id);
    const token = await tokenDe(b.empresa);
    if (a === "estado") {
      if (!["ACTIVE", "PAUSED"].includes(b.estado)) throw new Error("Estado no válido");
      await g(`/${id}`, { status: b.estado }, token, "POST");
      for (const [col, est] of [["ad_id", "estado"], ["conjunto_id", "conjunto_estado"], ["campana_id", "campana_estado"]] as const)
        await db.from("mkt_anuncios").update({ [est]: b.estado }).eq("empresa_id", b.empresa).eq(col, id);
      return json({ ok: true });
    } else if (a === "presupuesto") {
      const euros = Number(b.euros);
      if (!(euros >= 1)) throw new Error("Presupuesto no válido");
      await g(`/${id}`, { daily_budget: String(Math.round(euros * 100)) }, token, "POST");
      await db.from("mkt_anuncios").update({ presupuesto_diario: euros }).eq("empresa_id", b.empresa).or(`conjunto_id.eq.${id},campana_id.eq.${id}`);
      return json({ ok: true });
    } else if (a === "duplicar") {
      const r = await g(`/${id}/copies`, { status_option: "PAUSED", ...(b.nivel !== "ad" ? { deep_copy: "true" } : {}) }, token, "POST");
      await sync(b.empresa, 1).catch(() => null);
      return json({ ok: true, copia: r.copied_ad_id ?? r.copied_adset_id ?? r.copied_campaign_id ?? r.ad_object_ids?.[0]?.copied_id ?? null });
    } else if (a === "renombrar") {
      const nombre = String(b.nombre ?? "").trim();
      if (!nombre) throw new Error("Falta el nombre");
      await g(`/${id}`, { name: nombre }, token, "POST");
      await db.from("mkt_anuncios").update({ nombre }).eq("empresa_id", b.empresa).eq("ad_id", id);
      return json({ ok: true });
    }
    throw new Error("Acción desconocida");
  } catch (e) {
    return json({ error: String((e as Error).message) }, 400);
  }
});
