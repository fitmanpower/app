// Actividad del lead → nota interna en su conversación (mkt_mensajes canal NOTA, origen «lead»), para que el setter vea
// en el chat todo lo que hace: abre el enlace de reserva, deja sus datos, lo deja a medias, reserva, cambia, cancela…
// También sale en el historial de su ficha. Se copia tal cual en mkt-agenda y mkt-formularios.
// Y el envío por Instagram de los mensajes automáticos (recordatorios), que se guarda en su conversación.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type ContactoLead = { persona_id?: string | null; nombre?: string | null; email?: string | null; telefono?: string | null; instagram?: string | null };

/** La persona del CRM de ese lead (por Instagram, email o teléfono); si no existe y hay datos, se crea. */
export async function personaDe(db: SupabaseClient, eid: string, ct: ContactoLead, crear = true): Promise<string | null> {
  if (ct.persona_id) return ct.persona_id;
  const tel = String(ct.telefono ?? "").replace(/\D/g, "");
  const em = String(ct.email ?? "").trim().toLowerCase();
  const ig = String(ct.instagram ?? "").trim().replace(/^@/, "").toLowerCase();
  if (tel.length < 9 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) && !ig) return null;
  if (!crear) {
    const f = [tel.length >= 9 ? `tel9.eq.${tel.slice(-9)}` : null, em.includes("@") && !/[,()]/.test(em) ? `email.ilike.${em}` : null, /^[a-z0-9._]{2,30}$/.test(ig) ? `instagram.eq.${ig}` : null].filter(Boolean);
    if (!f.length) return null;
    const { data } = await db.from("mkt_personas").select("id").eq("empresa_id", eid).or(f.join(",")).limit(1);
    return data?.[0]?.id ?? null;
  }
  const { data, error } = await db.rpc("mkt_crm_persona", { eid, p_nombre: ct.nombre ?? null, p_email: em || null, p_tel: ct.telefono ?? null, p_ig: ig || null, p_ig_id: null, p_at: new Date().toISOString() });
  if (error) { console.error("persona", error.message); return null; }
  return (data as string) ?? null;
}

/** Deja una nota interna en la conversación del lead. No repite la misma nota en `minutos` (p. ej. si recarga la página).
 *  Nunca falla: si algo va mal, solo lo apunta en el registro. Devuelve la persona. */
export async function notaLead(db: SupabaseClient, eid: string, ct: ContactoLead, texto: string, op: { minutos?: number; crear?: boolean } = {}): Promise<string | null> {
  try {
    const pid = await personaDe(db, eid, ct, op.crear !== false);
    if (!pid) return null;
    const t = texto.trim().slice(0, 4000);
    const desde = new Date(Date.now() - (op.minutos ?? 30) * 60000).toISOString();
    const { data: ya } = await db.from("mkt_mensajes").select("mid").eq("persona_id", pid).eq("canal", "NOTA").eq("origen", "lead").eq("texto", t).gte("at", desde).limit(1);
    if (ya?.length) return pid;
    const { error } = await db.from("mkt_mensajes").insert({ mid: "nota:" + crypto.randomUUID(), empresa_id: eid, canal: "NOTA", contacto: pid, persona_id: pid, at: new Date().toISOString(), nos: true, texto: t, origen: "lead" });
    if (error) console.error("nota lead", error.message);
    return pid;
  } catch (e) { console.error("nota lead", (e as Error).message); return null; }
}

const G = "https://graph.facebook.com/v23.0";
let paginaToken: string | null = null;
async function tokenPagina(igId: string): Promise<string> {
  if (paginaToken) return paginaToken;
  const TOKEN = Deno.env.get("META_IG_TOKEN") ?? "";
  const r = await fetch(`${G}/me/accounts?fields=id,access_token,instagram_business_account&limit=100&access_token=${TOKEN}`);
  const j = await r.json().catch(() => ({}));
  if (j.error) throw new Error(`Instagram: ${j.error.message}`);
  // deno-lint-ignore no-explicit-any
  const p = (j.data ?? []).find((x: any) => x.instagram_business_account?.id === igId) ?? (j.data ?? [])[0];
  if (!p) throw new Error("Sin página de Facebook vinculada a Instagram");
  paginaToken = p.access_token as string;
  return paginaToken;
}

/** Por dónde estaba hablando con nosotros: el último mensaje de su conversación (Instagram o WhatsApp, sin grupos ni notas).
 *  En WhatsApp dice también desde qué número (id de la conexión «wa_…»); en Instagram, si escribió en las últimas 24 h.
 *  Los números oficiales en modo prueba no cuentan: por ellos no salen automatizaciones y el lead se quedaría sin su aviso. */
export async function ultimoCanal(db: SupabaseClient, eid: string, ct: ContactoLead): Promise<{ canal: "IG" | "WA"; numero?: string; ig24h?: boolean } | null> {
  const pid = await personaDe(db, eid, ct, false);
  if (!pid) return null;
  const { data: per } = await db.from("mkt_personas").select("ig_id,msg_lead_at").eq("id", pid).maybeSingle();
  const f = [`persona_id.eq.${pid}`, per?.ig_id && /^[\w-]+$/.test(per.ig_id) ? `contacto.eq.${per.ig_id}` : null].filter(Boolean).join(",");
  const { data: ms } = await db.from("mkt_mensajes").select("canal,numero,at,nos").eq("empresa_id", eid).in("canal", ["IG", "WA"]).or(f)
    .not("contacto", "like", "%@g.us").is("borrado_at", null).order("at", { ascending: false }).limit(30);
  const { data: ofi } = ms?.some((x) => x.canal === "WA") ? await db.from("mkt_wa_oficial").select("numero").eq("empresa_id", eid).eq("prueba", true) : { data: null };
  const prueba = new Set((ofi ?? []).map((x) => x.numero as string));
  const m = ms?.find((x) => !prueba.has(x.numero));
  if (!m) return null;
  if (m.canal === "WA") return { canal: "WA", ...(typeof m.numero === "string" && m.numero ? { numero: m.numero } : {}) };
  const ultLead = Date.parse(ms!.find((x) => x.canal === "IG" && !x.nos)?.at ?? per?.msg_lead_at ?? "") || 0;
  return { canal: "IG", ig24h: !!ultLead && Date.now() - ultLead <= 24 * 3600e3 };
}

/** Mensaje automático por Instagram a la persona (solo dentro de las 24 h desde su último mensaje, norma de Meta).
 *  Se guarda en su conversación como mensaje nuestro automático (origen «bot»). */
export async function enviarInstagram(db: SupabaseClient, eid: string, ct: ContactoLead, texto: string): Promise<{ ok: boolean; error?: string }> {
  const pid = await personaDe(db, eid, ct, false);
  if (!pid) return { ok: false, error: "No tiene conversación de Instagram" };
  const { data: per } = await db.from("mkt_personas").select("ig_id,msg_lead_at").eq("id", pid).maybeSingle();
  if (!per?.ig_id) return { ok: false, error: "No tiene conversación de Instagram" };
  const { data: ult } = await db.from("mkt_mensajes").select("at").eq("empresa_id", eid).eq("contacto", per.ig_id).eq("nos", false).order("at", { ascending: false }).limit(1);
  const ultLead = Date.parse(ult?.[0]?.at ?? per.msg_lead_at ?? "") || 0;
  if (!ultLead || Date.now() - ultLead > 24 * 3600e3) return { ok: false, error: "Hace más de 24 h que no escribe por Instagram (Instagram no deja mandarle mensajes automáticos)" };
  const { data: cuentas } = await db.from("mkt_ig_cuentas").select("ig_user_id").eq("empresa_id", eid).eq("activa", true);
  if (!cuentas?.[0]) return { ok: false, error: "No hay cuenta de Instagram conectada" };
  const pt = await tokenPagina(cuentas[0].ig_user_id);
  const r = await fetch(`${G}/me/messages?access_token=${pt}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ recipient: { id: per.ig_id }, message: { text: texto.slice(0, 1000) } }) });
  const j = await r.json().catch(() => ({}));
  if (j.error) return { ok: false, error: `Instagram: ${String(j.error.message).slice(0, 160)}` };
  await db.from("mkt_mensajes").upsert({ mid: j.message_id, empresa_id: eid, canal: "IG", contacto: per.ig_id, persona_id: pid, at: new Date().toISOString(), nos: true, texto, origen: "bot", estado: "enviado" }, { onConflict: "mid", ignoreDuplicates: true });
  return { ok: true };
}
