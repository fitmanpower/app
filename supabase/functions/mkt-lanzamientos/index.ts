// Lanzamientos: coge del canal de YouTube el enlace de cada clase en directo. Los directos se crean en StreamYard, que los deja programados
// en el canal; aquí se leen (también los ocultos y privados, con la conexión de YouTube de solo lectura) y cada clase se queda con el de su hora.
//   POST ?accion=tick                (x-sync-key, cron mkt_lanz_tick cada 10 min)
//   POST ?accion=buscar {empresa}    (sesión de un editor) lo mismo, al pulsar «Buscar en YouTube»
// Despliegue con verify_jwt = false: la función valida la sesión o la clave.
import { createClient } from "npm:@supabase/supabase-js@2";
import { emparejar, type Clase, type Directo } from "./emparejar.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });

async function token(eid: string): Promise<string> {
  const { data } = await db.from("mkt_credenciales").select("herramienta,secreto,datos").eq("empresa_id", eid).in("herramienta", ["youtube", "google_app"]);
  const yt = data?.find((c) => c.herramienta === "youtube"), app = data?.find((c) => c.herramienta === "google_app");
  if (!yt || !app) throw new Error("YouTube no está conectado (Configuración › Conexiones)");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ client_id: String(app.datos?.client_id), client_secret: app.secreto, refresh_token: yt.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error("YouTube ha caducado: vuelve a conectarlo en Configuración › Conexiones");
  return j.access_token;
}

/** Directos programados o en marcha del canal. */
async function directos(tk: string): Promise<Directo[]> {
  const out: Directo[] = [];
  for (const estado of ["upcoming", "active"]) {
    let pagina = "";
    for (let i = 0; i < 4; i++) {
      const u = new URL("https://www.googleapis.com/youtube/v3/liveBroadcasts");
      u.search = new URLSearchParams({ part: "id,snippet", broadcastStatus: estado, maxResults: "50", ...(pagina ? { pageToken: pagina } : {}) }).toString();
      const r = await fetch(u, { headers: { authorization: `Bearer ${tk}` }, signal: AbortSignal.timeout(15000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`YouTube: ${j.error?.message ?? r.status}`);
      for (const b of j.items ?? []) {
        const at = b.snippet?.scheduledStartTime ?? b.snippet?.actualStartTime;
        if (b.id && at) out.push({ id: b.id, at, titulo: b.snippet?.title ?? "" });
      }
      pagina = j.nextPageToken ?? "";
      if (!pagina) break;
    }
  }
  return out;
}

type Fecha = { k: string; nombre: string; at: string; tipo?: string; url?: string; url_de?: string };

async function buscar(eid: string) {
  const ahora = Date.now();
  const { data: eds, error } = await db.from("mkt_embudo_ediciones").select("id,fechas").eq("empresa_id", eid).neq("fechas", "[]");
  if (error) throw new Error(error.message);
  const clases: Clase[] = (eds ?? []).flatMap((e) => (e.fechas as Fecha[]).filter((f) => f.tipo === "directo" && f.url_de !== "mano")
    .map((f) => ({ ed: e.id, k: f.k, at: f.at, url: f.url ?? "" }))).filter((c) => Date.parse(c.at) > ahora - 3 * 3600e3 && Date.parse(c.at) < ahora + 60 * 864e5);
  if (!clases.length) return { clases: 0, encontradas: 0, cambios: 0 };
  const parejas = emparejar(clases, await directos(await token(eid)), ahora);
  let cambios = 0;
  for (const p of parejas) {
    const { data, error: e2 } = await db.rpc("mkt_lanz_directo", { ed: p.clase.ed, clave: p.clase.k, cuando: p.clase.at, enlace: p.url });
    if (e2) throw new Error(e2.message);
    if (data) cambios++;
  }
  return { clases: clases.length, encontradas: parejas.filter((p) => p.url).length, cambios };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion") ?? "";
  try {
    if (accion === "tick") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      const { data: es } = await db.from("mkt_embudo_ediciones").select("empresa_id").neq("fechas", "[]");
      const res: Record<string, unknown> = {};
      for (const eid of new Set((es ?? []).map((e) => e.empresa_id as string))) res[eid] = await buscar(eid).catch((e) => ({ error: String(e.message ?? e) }));
      return json(res);
    }
    if (accion === "buscar") {
      const body = await req.json().catch(() => ({})), eid = String(body.empresa ?? "");
      const { data: u } = await db.auth.getUser(req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "");
      if (!u.user) return json({ error: "Sin sesión" }, 401);
      const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", u.user.id).maybeSingle();
      if (!m || !["admin", "editor"].includes(m.rol)) return json({ error: "Sin permiso" }, 403);
      return json(await buscar(eid));
    }
    return json({ error: "Acción desconocida" }, 400);
  } catch (e) { return json({ error: String((e as Error).message ?? e) }, 400); }
});
