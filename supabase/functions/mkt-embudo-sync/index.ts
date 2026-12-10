// Rellena las métricas automáticas de los embudos (mkt_embudo_ediciones.valores_auto) desde las herramientas conectadas.
// Hoy: Meta Ads (gasto, impresiones, clics, CTR, visitas a la landing, registros) por cuenta + filtro de nombre de campaña,
// entre el inicio y el fin de captación de cada edición.
//   ?edicion=<uuid>  solo esa edición (botón «Actualizar» de la app)
//   ?modo=probar     lista las cuentas publicitarias que ve el token (para la pestaña Conexiones)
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

type Metrica = { k: string; origen?: string; fuente?: string };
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

const hoy = () => new Date().toISOString().slice(0, 10);

Deno.serve(async (req) => {
  const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-sync-key") !== cfg.valor) return new Response("no autorizado", { status: 401 });
  const url = new URL(req.url);

  if (url.searchParams.get("modo") === "probar") {
    try {
      const j = await g("/me/adaccounts", { fields: "id,name,account_status", limit: "50" });
      return Response.json({ ok: true, cuentas: j.data });
    } catch (e) { return Response.json({ ok: false, error: String(e) }); }
  }

  const soloEd = url.searchParams.get("edicion");
  let q = db.from("mkt_embudo_ediciones").select("id,empresa_id,inicio,fin,fecha_clave,cfg,valores_auto,mkt_embudos(metricas,cfg,archivado)");
  if (soloEd) q = q.eq("id", soloEd);
  else q = q.gte("fecha_clave", new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10)); // cada hora: solo ediciones recientes o futuras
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
  for (const ed of eds ?? []) {
    const emb = (ed as any).mkt_embudos;
    if (!emb || emb.archivado) continue;
    const ms: Metrica[] = Array.isArray(emb.metricas) ? emb.metricas : [];
    const autos = ms.filter((m) => m.origen === "auto" && m.fuente?.startsWith("meta."));
    if (!autos.length) continue;
    const c: Cfg = { ...(emb.cfg ?? {}), ...(ed.cfg ?? {}), meta: { ...(emb.cfg?.meta ?? {}), ...(ed.cfg?.meta ?? {}) } };
    const desde = ed.inicio ?? ed.fecha_clave;
    const hasta = [ed.fin ?? ed.fecha_clave ?? hoy(), hoy()].sort()[0];
    if (!c.meta?.cuenta || !desde) {
      await db.from("mkt_embudo_ediciones").update({ auto_error: !c.meta?.cuenta ? "Falta la cuenta de Meta Ads en el embudo" : "Falta la fecha de inicio de captación" }).eq("id", ed.id);
      continue;
    }
    try {
      const r = await metaAds(await tokenDe(ed.empresa_id), c.meta.cuenta, c.meta.filtro ?? "", desde, hasta);
      const va: Record<string, number> = { ...(ed.valores_auto ?? {}) };
      for (const m of autos) { const v = r[m.fuente!]; if (v != null && Number.isFinite(v)) va[m.k] = Math.round(v * 10000) / 10000; }
      await db.from("mkt_embudo_ediciones").update({ valores_auto: va, auto_at: new Date().toISOString(), auto_error: null }).eq("id", ed.id);
      estadoMeta.set(ed.empresa_id, { ok: true, detalle: `Cuenta ${c.meta.cuenta} · última lectura correcta` });
      out.push({ id: ed.id, ok: true, r });
    } catch (e) {
      await db.from("mkt_embudo_ediciones").update({ auto_error: "Meta Ads: " + String(e).slice(0, 300), auto_at: new Date().toISOString() }).eq("id", ed.id);
      if (!estadoMeta.get(ed.empresa_id)?.ok) estadoMeta.set(ed.empresa_id, { ok: false, detalle: String(e).slice(0, 300) });
      out.push({ id: ed.id, ok: false, error: String(e) });
    }
  }
  for (const [empresa_id, s] of estadoMeta)
    await db.from("mkt_conexiones").upsert({ empresa_id, herramienta: "meta_ads", estado: s.ok ? "ok" : "error", detalle: s.detalle, updated_at: new Date().toISOString() });
  return Response.json({ n: out.length, out });
});
