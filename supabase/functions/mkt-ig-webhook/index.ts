// Webhook de Instagram (Meta): cada mensaje nuevo de un DM, del lead o nuestro, entra al momento en mkt_mensajes
// y la bandeja del CRM lo muestra en directo.
//   GET  ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…   verificación de Meta (token en mkt_config 'ig_webhook_token')
//   POST (Meta)                                                     eventos «messages» (firma X-Hub-Signature-256 con el secreto de la app)
//   POST ?accion=activar (JWT de admin o x-sync-key, body {empresa})             da de alta el webhook en la app de Meta y suscribe la página
// Despliegue con verify_jwt = false: Meta no manda JWT; la función comprueba la firma.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const YO = Deno.env.get("SUPABASE_URL")! + "/functions/v1/mkt-ig-webhook";
const G = "https://graph.facebook.com/v23.0";
const TOKEN = Deno.env.get("META_IG_TOKEN") ?? "";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });

async function config(clave: string) {
  const { data } = await db.from("mkt_config").select("valor").eq("clave", clave).maybeSingle();
  return (data?.valor as string) ?? null;
}
/** App de Meta (id y secreto) con la que se firma el webhook. */
async function appMeta() {
  const { data } = await db.from("mkt_credenciales").select("secreto,datos").eq("herramienta", "meta_app").limit(1).maybeSingle();
  return data ? { id: String(data.datos?.app_id ?? ""), secreto: data.secreto as string } : null;
}
async function firmaValida(cuerpo: string, firma: string | null) {
  const app = await appMeta();
  if (!app?.secreto || !firma?.startsWith("sha256=")) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(app.secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(cuerpo)));
  const hex = [...s].map((x) => x.toString(16).padStart(2, "0")).join("");
  return hex === firma.slice(7);
}
async function g(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (j.error) throw new Error(`${j.error.code}: ${j.error.message}`);
  return j;
}

/** Nombre y @usuario de quien escribe (para la ficha de alguien nuevo). */
async function perfil(igsid: string, pt: string) {
  try { return await g(`${G}/${igsid}?fields=name,username&access_token=${pt}`); } catch { return null; }
}
const paginas = new Map<string, { token: string; id: string }>();
async function pagina(igId: string) {
  if (paginas.has(igId)) return paginas.get(igId)!;
  const j = await g(`${G}/me/accounts?fields=id,access_token,instagram_business_account&limit=100&access_token=${TOKEN}`);
  const p = (j.data ?? []).find((x: any) => x.instagram_business_account?.id === igId);
  if (!p) throw new Error("Sin página de Facebook vinculada a Instagram");
  paginas.set(igId, { token: p.access_token, id: p.id });
  return paginas.get(igId)!;
}

async function recibir(cuerpo: any) {
  let n = 0;
  for (const e of cuerpo.entry ?? []) {
    const igId = String(e.id);
    const { data: cuenta } = await db.from("mkt_ig_cuentas").select("empresa_id,username").eq("ig_user_id", igId).maybeSingle();
    if (!cuenta) continue;
    for (const m of e.messaging ?? []) {
      // Visto: ha leído hasta este mensaje → lo nuestro hasta esa hora sale con doble check azul.
      if (m.read && String(m.sender?.id) !== igId) {
        const contacto = String(m.sender?.id ?? "");
        const rm = m.read.mid ? (await db.from("mkt_mensajes").select("at").eq("mid", String(m.read.mid)).maybeSingle()).data : null;
        const hasta = rm?.at ?? new Date(Number(m.timestamp) || Date.now()).toISOString();
        const { error } = await db.from("mkt_mensajes").update({ estado: "leido" }).eq("empresa_id", cuenta.empresa_id).eq("canal", "IG")
          .eq("contacto", contacto).eq("nos", true).lte("at", hasta).or("estado.is.null,estado.neq.leido");
        if (error) console.error("ig visto", error.message);
        continue;
      }
      const msg = m.message;
      if (!msg?.mid || msg.is_deleted) continue;
      const nos = !!msg.is_echo || String(m.sender?.id) === igId;
      const contacto = String(nos ? m.recipient?.id : m.sender?.id);
      if (!contacto || contacto === igId) continue;
      // Clientas y equipo excluidos del CRM: no se guardan.
      const { data: ex } = await db.from("mkt_leads").select("excluido").eq("empresa_id", cuenta.empresa_id).eq("usuario_id", contacto).not("excluido", "is", null).limit(1);
      if (ex?.length) continue;
      const a = msg.attachments?.[0];
      const fila = {
        mid: msg.mid, empresa_id: cuenta.empresa_id, canal: "IG", contacto, at: new Date(Number(m.timestamp) || Date.now()).toISOString(), nos,
        texto: msg.text ?? "", adjunto: a ? (a.payload?.url ?? a.type ?? "adjunto") : null,
        story: msg.reply_to?.story ? String(msg.reply_to.story.url ?? msg.reply_to.story.id ?? "story") : null, origen: "webhook", estado: nos ? "enviado" : null,
      };
      const { data: ya } = await db.from("mkt_mensajes").select("mid").eq("mid", msg.mid).maybeSingle();
      if (ya) continue; // ya estaba (p. ej. enviado desde la app)
      const { data: per } = await db.from("mkt_personas").select("id,nombre,instagram").eq("empresa_id", cuenta.empresa_id).eq("ig_id", contacto).maybeSingle();
      const { error } = await db.from("mkt_mensajes").insert(fila);
      if (error) { console.error(error.message); continue; }
      n++;
      // Alguien nuevo: completar su nombre y @usuario.
      if (!per?.instagram) {
        const pf = await pagina(igId).then((p) => perfil(contacto, p.token)).catch(() => null);
        if (pf?.username) await db.from("mkt_personas").update({ instagram: String(pf.username).toLowerCase(), nombre: per?.nombre ?? pf.name ?? pf.username }).eq("empresa_id", cuenta.empresa_id).eq("ig_id", contacto);
      }
    }
  }
  return n;
}

/** Da de alta el webhook en la app de Meta (objeto instagram, campos messages y messaging_seen) y suscribe la página a la app. */
async function activar(eid: string) {
  const app = await appMeta();
  if (!app?.id || !app.secreto) throw new Error("Falta la app de Meta en Conexiones");
  let verify = await config("ig_webhook_token");
  if (!verify) {
    verify = crypto.randomUUID().replace(/-/g, "");
    await db.from("mkt_config").upsert({ clave: "ig_webhook_token", valor: verify });
  }
  const appToken = `${app.id}|${app.secreto}`;
  const res: Record<string, unknown> = {};
  for (const objeto of ["instagram", "page"]) {
    const alta = (fields: string) => g(`${G}/${app.id}/subscriptions`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ object: objeto, callback_url: YO, verify_token: verify, fields, include_values: "true", access_token: appToken }),
    });
    res[objeto] = await alta(objeto === "page" ? "messages,message_echoes,message_reads" : "messages,messaging_seen")
      .catch(() => alta(objeto === "page" ? "messages,message_echoes" : "messages")).catch((e) => ({ error: String(e.message ?? e) }));
  }
  const { data: cuentas } = await db.from("mkt_ig_cuentas").select("ig_user_id,username").eq("empresa_id", eid).eq("activa", true);
  for (const c of cuentas ?? []) {
    const p = await pagina(c.ig_user_id);
    // Con «visto» (message_reads); si Meta no lo acepta, como antes.
    const suscribir = (campos: string) => g(`${G}/${p.id}/subscribed_apps`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ subscribed_fields: campos, access_token: p.token }),
    });
    res["pagina_" + c.username] = await suscribir("messages,message_echoes,message_reads")
      .catch(() => suscribir("messages,message_echoes")).catch((e) => ({ error: String(e.message ?? e) }));
  }
  await db.from("mkt_conexiones").upsert({ empresa_id: eid, herramienta: "ig_webhook", estado: "ok", detalle: "Mensajes de Instagram al momento", cfg: res, updated_at: new Date().toISOString() });
  return res;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  if (req.method === "GET") {
    const verify = await config("ig_webhook_token");
    if (url.searchParams.get("hub.mode") === "subscribe" && verify && url.searchParams.get("hub.verify_token") === verify)
      return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
    return new Response("no", { status: 403 });
  }
  if (url.searchParams.get("accion") === "activar") {
    try {
      const body = await req.json().catch(() => ({}));
      const eid = String(body.empresa ?? "");
      const clave = req.headers.get("x-sync-key");
      const porClave = !!clave && clave === (await config("sync_key"));
      if (!porClave) {
        const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
        const { data } = await db.auth.getUser(jwt ?? "");
        const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user?.id ?? "").maybeSingle();
        if (m?.rol !== "admin") return json({ error: "Solo un administrador" }, 403);
      }
      return json(await activar(eid));
    } catch (e) { return json({ error: String((e as Error).message ?? e) }, 400); }
  }
  const cuerpo = await req.text();
  if (!(await firmaValida(cuerpo, req.headers.get("x-hub-signature-256")))) return new Response("firma no válida", { status: 401 });
  try { await recibir(JSON.parse(cuerpo)); } catch (e) { console.error(e); }
  return new Response("ok"); // Meta solo necesita un 200 rápido
});
