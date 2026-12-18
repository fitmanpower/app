// Envíos a píxeles al reservar o cuando la llamada cambia de estado (Configuración avanzada › Enviar a píxeles).
// Meta: API de conversiones (servidor a servidor). Email, teléfono y nombre van cifrados (SHA-256), como pide Meta, para que
// empareje al lead con quien vio el anuncio. webhook: POST con los datos de la llamada a la dirección que se ponga.
// Cada envío queda apuntado en mkt_citas.pixeles_log («<id del envío>:<momento>») y no se repite si ya salió bien.
// deno-lint-ignore-file no-explicit-any
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { pixelesQueTocan, type Agenda, type Pixel } from "./logica.ts";

const G = "https://graph.facebook.com/v23.0";

async function sha(t: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
}
/** Teléfono como lo quiere Meta: solo dígitos y con prefijo de país (los de 9 cifras españoles llevan 34 delante). */
export function telMeta(t: string | null | undefined): string | null {
  let d = String(t ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (d.length === 9 && /^[6789]/.test(d)) d = "34" + d;
  return d.length >= 8 ? d : null;
}
const normal = (t: string) => t.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zñ ]/g, "");

type Cita = {
  id: string; empresa_id: string; agenda_id: string | null; inicio: string; fin: string; estado: string; cualifica: boolean | null; cualificacion?: string | null;
  nombre: string | null; email: string | null; telefono: string | null; instagram: string | null; persona_id?: string | null; equipo_id?: string | null;
  setter?: string | null; enlace?: string | null; atribucion?: Record<string, string> | null; respuestas?: unknown; pixel_ctx?: Record<string, string> | null; pixeles_log?: Record<string, any> | null;
};

async function aMeta(db: SupabaseClient, c: Cita, a: Agenda, p: Pixel, momento: string): Promise<{ ok: boolean; error?: string }> {
  const pid = String(p.pixel_id ?? "").replace(/\D/g, "");
  if (!pid) return { ok: false, error: "Falta el id del píxel" };
  const { data: cr } = await db.from("mkt_credenciales").select("herramienta,secreto").eq("empresa_id", c.empresa_id).in("herramienta", [`pixel_${pid}`, "meta"]);
  const token = (cr ?? []).find((x) => x.herramienta === `pixel_${pid}`)?.secreto ?? (cr ?? []).find((x) => x.herramienta === "meta")?.secreto;
  if (!token) return { ok: false, error: "Falta el token del píxel (pégalo en el envío) o conectar Meta en Conexiones" };
  const ctx = c.pixel_ctx ?? {};
  const [nom, ...ape] = String(c.nombre ?? "").trim().split(/\s+/);
  const tel = telMeta(c.telefono);
  const user_data: Record<string, unknown> = {
    ...(c.email ? { em: [await sha(c.email.trim().toLowerCase())] } : {}),
    ...(tel ? { ph: [await sha(tel)] } : {}),
    ...(nom ? { fn: [await sha(normal(nom))] } : {}),
    ...(ape.length ? { ln: [await sha(normal(ape.join(" ")))] } : {}),
    external_id: [await sha(c.persona_id ?? c.id)],
    ...(ctx.ip ? { client_ip_address: ctx.ip } : {}), ...(ctx.ua ? { client_user_agent: ctx.ua } : {}),
    ...(ctx.fbc ? { fbc: ctx.fbc } : {}), ...(ctx.fbp ? { fbp: ctx.fbp } : {}),
  };
  // Al reservar es un evento de la web (con el navegador del lead); los cambios de estado los hace el equipo (sistema / CRM).
  const web = momento === "reserva" && !!ctx.ua;
  const ev = {
    event_name: p.evento.trim(), event_time: Math.floor(Date.now() / 1000), event_id: `${c.id}:${p.id}:${momento}`,
    action_source: web ? "website" : "system_generated", ...(web && ctx.url ? { event_source_url: ctx.url } : {}),
    user_data,
    custom_data: {
      ...(p.valor != null && isFinite(Number(p.valor)) ? { value: Number(p.valor), currency: "EUR" } : {}),
      ...(web ? {} : { event_source: "crm", lead_event_source: "FitManPower" }),
      calendario: a.nombre, estado: c.estado, ...(c.cualificacion ? { cualificacion: c.cualificacion } : c.cualifica != null ? { cualificacion: c.cualifica ? "cualifica" : "no_cualifica" } : {}),
    },
  };
  const r = await fetch(`${G}/${pid}/events?access_token=${encodeURIComponent(token)}`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ data: [ev], ...(p.test_code?.trim() ? { test_event_code: p.test_code.trim() } : {}) }),
  }).catch((e) => ({ ok: false, json: async () => ({ error: { message: String(e) } }) } as any));
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) return { ok: false, error: `Meta: ${String(j.error?.error_user_msg || j.error?.message || "error").slice(0, 200)}` };
  return { ok: true };
}

async function aWebhook(db: SupabaseClient, c: Cita, a: Agenda, p: Pixel, momento: string): Promise<{ ok: boolean; error?: string }> {
  let u: URL;
  try { u = new URL(String(p.url ?? "").trim()); } catch { return { ok: false, error: "Dirección no válida" }; }
  if (u.protocol !== "https:") return { ok: false, error: "La dirección tiene que empezar por https://" };
  const { data: cl } = c.equipo_id ? await db.from("mkt_equipo").select("nombre").eq("id", c.equipo_id).maybeSingle() : { data: null };
  const r = await fetch(u, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      evento: p.evento.trim(), momento, at: new Date().toISOString(), calendario: { id: a.id, nombre: a.nombre, slug: a.slug },
      llamada: {
        id: c.id, inicio: c.inicio, fin: c.fin, estado: c.estado, cualifica: c.cualifica, cualificacion: c.cualificacion ?? null,
        nombre: c.nombre, email: c.email, telefono: c.telefono, instagram: c.instagram, closer: cl?.nombre ?? null, setter: c.setter ?? null,
        enlace: c.enlace ?? null, atribucion: c.atribucion ?? {}, respuestas: c.respuestas ?? [], ...(c.pixel_ctx?.fbc ? { fbc: c.pixel_ctx.fbc } : {}), ...(c.pixel_ctx?.fbp ? { fbp: c.pixel_ctx.fbp } : {}),
      },
      ...(p.valor != null ? { valor: Number(p.valor), moneda: "EUR" } : {}),
    }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) } as any));
  return r.ok ? { ok: true } : { ok: false, error: `Webhook: ${r.status || ""} ${String(await r.text().catch(() => "")).slice(0, 160)}`.trim() };
}

/** Manda los envíos que tocan para esa llamada en ese momento («reserva» o el estado al que ha pasado) y los apunta. */
export async function enviarPixeles(db: SupabaseClient, a: Agenda, citaId: string, m: { tipo: "reserva" } | { tipo: "estado"; estado: string }): Promise<number> {
  const { data: c } = await db.from("mkt_citas").select("*").eq("id", citaId).maybeSingle();
  if (!c) return 0;
  const cita = c as Cita;
  const cualifica = cita.cualificacion ? cita.cualificacion === "cualifica" : cita.cualifica;
  const momento = m.tipo === "reserva" ? "reserva" : m.estado;
  const log: Record<string, any> = { ...(cita.pixeles_log ?? {}) };
  const tocan = pixelesQueTocan(a.pixeles, m, cualifica).filter((p) => !log[`${p.id}:${momento}`]?.ok);
  if (!tocan.length) return 0;
  let n = 0;
  for (const p of tocan) {
    let o: { ok: boolean; error?: string };
    try { o = p.tipo === "meta" ? await aMeta(db, cita, a, p, momento) : await aWebhook(db, cita, a, p, momento); }
    catch (e) { o = { ok: false, error: String((e as Error).message ?? e).slice(0, 200) }; }
    if (o.ok) n++; else console.error("pixel", p.id, o.error);
    log[`${p.id}:${momento}`] = { ok: o.ok, at: new Date().toISOString(), evento: p.evento, ...(o.error ? { error: o.error } : {}) };
  }
  await db.from("mkt_citas").update({ pixeles_log: log }).eq("id", citaId);
  return n;
}
