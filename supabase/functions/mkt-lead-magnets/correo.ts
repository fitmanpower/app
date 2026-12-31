// Email de los contratos: desde el Gmail de Conexiones y, si falla, por el gestor de envíos conectado. Admite el PDF adjunto.
// Mismo orden que mkt-agenda y mkt-formularios. Se copia en mkt-lead-magnets (npm run copiar-lead-magnets).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { enviarPorGestores } from "./envio-email.ts";

export type Adjunto = { nombre: string; base64: string };
export const b64 = (bytes: Uint8Array) => { let t = ""; for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(t); };
const utf8b64 = (t: string) => b64(new TextEncoder().encode(t));
const enLineas = (t: string) => t.replace(/.{76}/g, "$&\r\n");
const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
const aHtml = (t: string) => esc(t).replace(/\*([^*\n]+)\*/g, "<b>$1</b>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#b07d00">$1</a>').replace(/\n/g, "<br>");
const LOGO_URL = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;

type Remite = { gmail?: string; gmail_nombre?: string; reply_to?: string };
export async function remitente(db: SupabaseClient, eid: string): Promise<Remite> {
  const { data } = await db.from("mkt_credenciales").select("datos").eq("empresa_id", eid).eq("herramienta", "resend").maybeSingle();
  return (data?.datos ?? {}) as Remite;
}
async function tokenGoogle(db: SupabaseClient, eid: string, personaId: string): Promise<string | null> {
  const [{ data: c }, { data: app }] = await Promise.all([
    db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "gcal:" + personaId).maybeSingle(),
    db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "google_app").maybeSingle(),
  ]);
  if (!c || !app) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: (app.datos as { client_id: string }).client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  return j.access_token ?? null;
}
async function porGmail(db: SupabaseClient, eid: string, de: string, nombre: string, m: { para: string; asunto: string; texto: string; html: string; reply_to: string | null; adjunto: Adjunto | null }) {
  const { data: p } = await db.from("mkt_equipo").select("id,google").eq("empresa_id", eid).eq("activo", true).filter("google->>email", "ilike", de).limit(1).maybeSingle();
  if (!p?.google?.conectado) return false;
  const t = await tokenGoogle(db, eid, p.id);
  if (!t) return false;
  const c1 = "fmp" + crypto.randomUUID().replace(/-/g, ""), c2 = "fmp" + crypto.randomUUID().replace(/-/g, "");
  const parte = (tipo: string, v: string) => [`Content-Type: ${tipo}; charset=UTF-8`, "Content-Transfer-Encoding: base64", "", enLineas(utf8b64(v))];
  const mime = [
    `From: =?UTF-8?B?${utf8b64(nombre)}?= <${de}>`, `To: ${m.para}`, `Subject: =?UTF-8?B?${utf8b64(m.asunto)}?=`, ...(m.reply_to ? [`Reply-To: ${m.reply_to}`] : []),
    "MIME-Version: 1.0", `Content-Type: multipart/mixed; boundary="${c1}"`, "",
    `--${c1}`, `Content-Type: multipart/alternative; boundary="${c2}"`, "",
    `--${c2}`, ...parte("text/plain", m.texto), `--${c2}`, ...parte("text/html", m.html), `--${c2}--`, "",
    ...(m.adjunto ? [`--${c1}`, `Content-Type: application/pdf; name="${m.adjunto.nombre}"`, "Content-Transfer-Encoding: base64", `Content-Disposition: attachment; filename="${m.adjunto.nombre}"`, "", enLineas(m.adjunto.base64)] : []),
    `--${c1}--`, "",
  ].join("\r\n");
  // Por «upload»: el adjunto puede pasar del tamaño que admite el envío normal.
  const r = await fetch("https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media", { method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "message/rfc822" }, body: mime });
  if (!r.ok) { console.error("gmail", r.status, (await r.text()).slice(0, 200)); return false; }
  return true;
}
export async function enviar(db: SupabaseClient, eid: string, m: { para: string; asunto: string; texto: string; boton?: { url: string; t: string }; adjunto?: Adjunto | null }): Promise<boolean> {
  const d = await remitente(db, eid), admin = d.gmail?.trim().toLowerCase(), asunto = m.asunto.replace(/\s+/g, " ").trim();
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:540px;margin:0 auto;color:#1d2433">
  <img src="${LOGO_URL}" alt="FitManPower" width="90" style="display:block;margin:10px 0 18px">
  <p style="font-size:15px;line-height:1.55">${aHtml(m.texto)}</p>${m.boton ? `
  <p style="margin:22px 0"><a href="${esc(m.boton.url)}" style="display:inline-block;background:#f9b900;color:#111;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${esc(m.boton.t)}</a></p>` : ""}</div>`;
  const correo = { para: m.para, asunto, html, texto: `${m.texto.replace(/\*([^*\n]+)\*/g, "$1")}${m.boton ? `\n\n${m.boton.t}: ${m.boton.url}` : ""}`, reply_to: d.reply_to || admin || null, adjunto: m.adjunto ?? null };
  if (admin) try { if (await porGmail(db, eid, admin, d.gmail_nombre || "FitManPower", { ...correo, reply_to: d.reply_to || null })) return true; } catch (e) { console.error("gmail", (e as Error).message); }
  return enviarPorGestores(db, eid, correo);
}
