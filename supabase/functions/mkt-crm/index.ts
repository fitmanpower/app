// CRM: lo que la app necesita del exterior para la ficha de cada persona.
//   POST ?accion=conversacion  (JWT de un miembro, body {empresa, persona}) lee en directo de Instagram las conversaciones de esa persona.
//                              No se guarda el texto en la base de datos: se lee cada vez que se abre.
// La importación de la hoja «📞 Llamadas» a mkt_crm_llamadas se hará una sola vez, al pasar la app al equipo
// (código en la PR 28, commit 3aa3a63: accion=sheet con una credencial «sheets» de Google).
// Despliegue con verify_jwt = false: la función valida el JWT o la clave del cron.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const G = "https://graph.facebook.com/v23.0";
const TOKEN = Deno.env.get("META_IG_TOKEN") ?? "";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });

async function miembro(req: Request, eid: string) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m) throw new Error("Sin acceso");
  return data.user.id;
}
// ───── Conversación de Instagram en directo ─────
async function g(url: string) {
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (j.error) throw new Error(`${j.error.code}: ${j.error.message}`);
  return j;
}
const paginas = new Map<string, string>();
async function tokenPagina(igId: string) {
  if (paginas.has(igId)) return paginas.get(igId)!;
  const j = await g(`${G}/me/accounts?fields=id,access_token,instagram_business_account&limit=100&access_token=${TOKEN}`);
  const p = (j.data ?? []).find((x: any) => x.instagram_business_account?.id === igId) ?? (j.data ?? [])[0];
  if (!p) throw new Error("Sin página de Facebook vinculada a Instagram");
  paginas.set(igId, p.access_token);
  return p.access_token as string;
}
type Mensaje = { at: string; nos: boolean; texto: string; story?: string | null; adjunto?: string | null };
async function conversacion(convId: string, pt: string, yo: { id: string; username: string }): Promise<Mensaje[]> {
  let url: string | null = `${G}/${convId}/messages?fields=created_time,from,message,story,reply_to,attachments{image_data,video_data,file_url}&limit=100&access_token=${pt}`;
  const out: Mensaje[] = [];
  for (let n = 0; url && n < 20; n++) { // hasta 2.000 mensajes
    const d = await g(url);
    for (const x of d.data ?? []) {
      const s = x.story?.reply_to ?? x.story?.mention ?? x.reply_to?.story ?? null;
      const a = x.attachments?.data?.[0];
      out.push({
        at: x.created_time, nos: x.from?.id === yo.id || x.from?.username === yo.username, texto: x.message || "",
        story: s ? String(s.link ?? s.url ?? "story") : null,
        adjunto: a ? (a.image_data?.url ?? a.video_data?.url ?? a.file_url ?? "adjunto") : null,
      });
    }
    url = d.paging?.next ?? null;
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion");
  const body = await req.json().catch(() => ({}));
  try {
    if (accion === "conversacion") {
      const eid = String(body.empresa ?? ""), pid = String(body.persona ?? "");
      await miembro(req, eid);
      const { data: leads } = await db.from("mkt_leads").select("canal,conv_id,primer_at").eq("empresa_id", eid).eq("persona_id", pid).order("primer_at");
      const { data: cuentas } = await db.from("mkt_ig_cuentas").select("ig_user_id,username").eq("empresa_id", eid).eq("activa", true);
      const cuenta = cuentas?.[0];
      const convs = [];
      for (const l of leads ?? []) {
        if (l.canal !== "IG" || !cuenta) continue;
        try {
          const pt = await tokenPagina(cuenta.ig_user_id);
          convs.push({ canal: "Instagram", conv_id: l.conv_id, mensajes: await conversacion(l.conv_id, pt, { id: cuenta.ig_user_id, username: cuenta.username }) });
        } catch (e) { convs.push({ canal: "Instagram", conv_id: l.conv_id, error: String((e as Error).message ?? e), mensajes: [] }); }
      }
      return json({ conversaciones: convs, cuenta: cuenta?.username ?? null });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
