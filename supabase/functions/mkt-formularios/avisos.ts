// Envío de las tareas automáticas de los formularios: emails (Gmail del admin y, si no, Resend) y WhatsApp
// (números de Conexiones: API de Meta, Whapi o nuestro servidor Evolution). Misma lógica que los avisos de mkt-agenda.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { enviarPorGestores, GESTORES_EMAIL } from "./envio-email.ts";

// deno-lint-ignore no-explicit-any
type Any = any;

async function tokenGoogle(db: SupabaseClient, eid: string, personaId: string): Promise<string | null> {
  const [{ data: c }, { data: app }] = await Promise.all([
    db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "gcal:" + personaId).maybeSingle(),
    db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "google_app").maybeSingle(),
  ]);
  if (!c || !app) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: (app.datos as Any).client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  return j.access_token ?? null;
}

/** numero: id de la conexión («wa_…») desde la que mandarlo; si no está o no existe, el principal. */
export async function whatsapp(db: SupabaseClient, eid: string, para: string, texto: string, numero?: string | null): Promise<boolean> {
  const to = para.replace(/\D/g, "");
  if (to.length < 8) return false;
  const { data: nums } = await db.from("mkt_credenciales").select("herramienta,secreto,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  const lista = (nums ?? []) as { herramienta: string; secreto: string; datos: Record<string, Any> }[];
  const n = (numero ? lista.find((x) => x.herramienta === numero) : undefined) || lista.find((x) => x.datos?.principal) || lista.find((x) => !x.datos?.equipo_id) || lista[0];
  if (!n) return false;
  const d = n.datos ?? {};
  if (d.modo === "api") {
    const cuerpo = d.plantilla
      ? { type: "template", template: { name: d.plantilla, language: { code: d.idioma || "es" }, components: [{ type: "body", parameters: [{ type: "text", text: texto.replace(/\s*\n+\s*/g, " · ").replace(/ {4,}/g, " ").slice(0, 1000) }] }] } }
      : { type: "text", text: { body: texto, preview_url: true } };
    const r = await fetch(`https://graph.facebook.com/v23.0/${encodeURIComponent(d.phone_number_id)}/messages`, {
      method: "POST", headers: { authorization: `Bearer ${n.secreto}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to, ...cuerpo }),
    });
    if (!r.ok) console.error("whatsapp api", r.status, (await r.text()).slice(0, 200));
    return r.ok;
  }
  if (d.modo === "evo") {
    const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
    if (!sv?.secreto || !sv.datos?.url || !d.instancia) return false;
    const r = await fetch(`${String(sv.datos.url).replace(/\/+$/, "")}/message/sendText/${encodeURIComponent(d.instancia)}`, {
      method: "POST", headers: { apikey: sv.secreto, "content-type": "application/json" }, body: JSON.stringify({ number: to, text: texto }),
    });
    if (!r.ok) console.error("whatsapp evo", r.status, (await r.text()).slice(0, 200));
    return r.ok;
  }
  const r = await fetch("https://gate.whapi.cloud/messages/text", {
    method: "POST", headers: { authorization: `Bearer ${n.secreto}`, "content-type": "application/json" }, body: JSON.stringify({ to, body: texto }),
  });
  if (!r.ok) console.error("whatsapp qr", r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

const b64 = (bytes: Uint8Array) => { let t = ""; for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(t); };
const utf8b64 = (t: string) => b64(new TextEncoder().encode(t));
const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
/** Texto → HTML: *negrita*, _cursiva_, enlaces y saltos de línea. */
const aHtml = (t: string) => esc(t).replace(/\*([^*\n]+)\*/g, "<b>$1</b>").replace(/(^|[\s(])_([^_\n]+)_/g, "$1<i>$2</i>")
  .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#b07d00">$1</a>').replace(/\n/g, "<br>");
const LOGO_URL = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
export const plantillaEmail = (texto: string) => `<div style="font-family:Arial,Helvetica,sans-serif;max-width:540px;margin:0 auto;color:#1d2433">
  <img src="${LOGO_URL}" alt="FitManPower" width="90" style="display:block;margin:10px 0 18px">
  <p style="font-size:15px;line-height:1.55">${aHtml(texto)}</p></div>`;

async function enviarGmail(db: SupabaseClient, eid: string, deEmail: string, nombre: string, para: string, asunto: string, texto: string, html: string) {
  const { data: p } = await db.from("mkt_equipo").select("id,google").eq("empresa_id", eid).eq("activo", true).filter("google->>email", "ilike", deEmail).limit(1).maybeSingle();
  if (!p?.google?.conectado) return false;
  const t = await tokenGoogle(db, eid, p.id);
  if (!t) return false;
  const corte = "fmp" + crypto.randomUUID().replace(/-/g, "");
  const mime = [
    `From: =?UTF-8?B?${utf8b64(nombre)}?= <${deEmail}>`, `To: ${para}`, `Subject: =?UTF-8?B?${utf8b64(asunto)}?=`,
    "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${corte}"`, "",
    `--${corte}`, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", utf8b64(texto),
    `--${corte}`, "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", utf8b64(html),
    `--${corte}--`, "",
  ].join("\r\n");
  const raw = utf8b64(mime).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify({ raw }),
  });
  if (!r.ok) console.error("gmail", r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

/** Email desde el Gmail del admin (Conexiones) y, si falla, por el gestor de envíos conectado (Resend, Brevo…).
 *  desde = «gestor» o un gestor concreto: sin pasar por el Gmail. */
export async function email(db: SupabaseClient, eid: string, para: string, asunto: string, texto: string, desde?: string | null): Promise<boolean> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(para)) return false;
  const html = plantillaEmail(texto);
  const { data: c } = await db.from("mkt_credenciales").select("datos").eq("empresa_id", eid).eq("herramienta", "resend").maybeSingle();
  const d = (c?.datos ?? {}) as { gmail?: string; gmail_nombre?: string; reply_to?: string };
  const admin = d.gmail?.trim().toLowerCase();
  const porGestor = !!desde && (desde === "gestor" || (GESTORES_EMAIL as readonly string[]).includes(desde));
  const gmail = !porGestor && desde && desde.includes("@") ? desde.trim().toLowerCase() : admin;
  if (!porGestor && gmail) {
    try { if (await enviarGmail(db, eid, gmail, d.gmail_nombre || "FitManPower", para, asunto, texto, html)) return true; } catch (e) { console.error("gmail", e); }
  }
  return enviarPorGestores(db, eid, { para, asunto, html, texto, reply_to: d.reply_to || admin || null }, porGestor && desde !== "gestor" ? desde : null);
}
