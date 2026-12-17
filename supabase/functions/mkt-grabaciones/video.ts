// Videollamadas de cada persona del equipo (Google Meet o Zoom) con la grabación automática ya activada.
// Lo usan mkt-agenda (al reservar) y mkt-grabaciones (recoger, reuniones fuera de la agenda, reproducir el vídeo).
// ESTE ARCHIVO ES EL BUENO: mkt-agenda/video.ts es una copia (npm run copiar-video).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type Proveedor = "meet" | "zoom" | "ninguna";
export type VideoCfg = { proveedor?: Proveedor; zoom?: { conectado?: boolean; email?: string | null; error?: string | null; auto_cuenta?: boolean } };
type PersonaVideo = { id: string; empresa_id: string; google?: { conectado?: boolean; meet?: boolean } | null; video?: VideoCfg | null };

export const MEET = "https://meet.googleapis.com/v2";
export const ZOOM = "https://api.zoom.us/v2";

/** Qué videollamada usa una persona. Sin elegir = Meet (como antes), salvo que apagara Meet en su Google. */
export function proveedorDe(p: PersonaVideo): Proveedor {
  const v = p.video?.proveedor;
  if (v === "zoom" || v === "ninguna" || v === "meet") return v;
  return p.google?.meet === false ? "ninguna" : "meet";
}

async function cred(db: SupabaseClient, eid: string, h: string) {
  const { data } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", h).maybeSingle();
  return data as { secreto: string; datos: Record<string, any> } | null;
}

// ───── Google ─────
const cacheG = new Map<string, { t: string; hasta: number }>();
export async function tokenGoogle(db: SupabaseClient, eid: string, pid: string): Promise<string | null> {
  const c0 = cacheG.get(pid);
  if (c0 && c0.hasta > Date.now()) return c0.t;
  const [c, app] = await Promise.all([cred(db, eid, "gcal:" + pid), cred(db, eid, "google_app")]);
  if (!c || !app) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: app.datos.client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) return null;
  cacheG.set(pid, { t: j.access_token, hasta: Date.now() + (Number(j.expires_in ?? 3600) - 120) * 1000 });
  return j.access_token;
}

/** Código de la reunión de un enlace de Meet (abc-defg-hij). */
export const codigoMeet = (url: string | null | undefined) => url?.match(/meet\.google\.com\/([a-z]{3,4}-[a-z]{4}-[a-z]{3,4})/i)?.[1]?.toLowerCase() ?? null;

/** Deja la sala de Meet con la grabación y la transcripción automáticas (empiezan solas al entrar, sin que nadie pulse nada).
 *  Solo funciona si quien organiza (el dueño del calendario) tiene Google Workspace con grabación y ha dado el permiso meetings.space.settings. */
export async function activarMeet(token: string, url: string): Promise<{ ok: boolean; space?: string; codigo?: string; motivo?: string }> {
  const codigo = codigoMeet(url);
  if (!codigo) return { ok: false, motivo: "La llamada no tiene enlace de Meet" };
  const H = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  // La sala nace junto con el evento: a veces tarda unos segundos en existir.
  let sp: any = null;
  for (let i = 0; i < 4 && !sp?.name; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1500 * i));
    const r = await fetch(`${MEET}/spaces/${codigo}`, { headers: H });
    sp = await r.json().catch(() => ({}));
    if (r.status === 403) return { ok: false, codigo, motivo: permisoMeet(sp) };
  }
  if (!sp?.name) return { ok: false, codigo, motivo: "Google no encuentra la sala de Meet: " + (sp?.error?.message ?? "sin respuesta") };
  const mask = "config.artifactConfig.recordingConfig.autoRecordingGeneration,config.artifactConfig.transcriptionConfig.autoTranscriptionGeneration";
  const r = await fetch(`${MEET}/${sp.name}?updateMask=${encodeURIComponent(mask)}`, {
    method: "PATCH", headers: H,
    body: JSON.stringify({ config: { artifactConfig: { recordingConfig: { autoRecordingGeneration: "ON" }, transcriptionConfig: { autoTranscriptionGeneration: "ON" } } } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, space: sp.name, codigo, motivo: r.status === 403 ? permisoMeet(j) : "Google no dejó activar la grabación: " + (j.error?.message ?? r.status) };
  return { ok: true, space: sp.name, codigo };
}
function permisoMeet(j: any) {
  const m = String(j?.error?.message ?? "");
  if (/scope/i.test(m)) return "Falta un permiso de Google: hay que volver a conectar Google (Mis conexiones) y aceptar todas las casillas";
  if (/API has not been used|disabled/i.test(m)) return "Falta activar la Google Meet API en Google Cloud";
  return "Google no deja grabar con esta cuenta (hace falta Google Workspace con grabación): " + m.slice(0, 160);
}

// ───── Zoom ─────
/** Token de Zoom de una persona. Zoom cambia el refresh_token en cada uso: se guarda el nuevo y el de acceso (dura 1 h). */
export async function tokenZoom(db: SupabaseClient, eid: string, pid: string): Promise<string | null> {
  const c = await cred(db, eid, "zoom:" + pid);
  if (!c) return null;
  if (c.datos?.access && Number(c.datos.expira ?? 0) > Date.now() + 60e3) return c.datos.access;
  const app = await cred(db, eid, "zoom_app");
  if (!app) return null;
  const r = await fetch("https://zoom.us/oauth/token", {
    method: "POST",
    headers: { authorization: "Basic " + btoa(`${app.datos.client_id}:${app.secreto}`), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: c.secreto }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) {
    console.error("token zoom", pid, j);
    if (j.error === "invalid_grant" || j.reason) {
      const { data: p } = await db.from("mkt_equipo").select("video").eq("id", pid).maybeSingle();
      await db.from("mkt_equipo").update({ video: { ...(p?.video ?? {}), zoom: { conectado: false, error: "Hay que volver a conectar Zoom" } } }).eq("id", pid);
    }
    return null;
  }
  await db.from("mkt_credenciales").update({ secreto: j.refresh_token ?? c.secreto, datos: { ...c.datos, access: j.access_token, expira: Date.now() + Number(j.expires_in ?? 3600) * 1000 }, updated_at: new Date().toISOString() })
    .eq("empresa_id", eid).eq("herramienta", "zoom:" + pid);
  return j.access_token;
}

/** Reunión de Zoom con grabación en la nube automática (sala de espera apagada para que el lead entre directo). */
export async function crearZoom(db: SupabaseClient, eid: string, pid: string, titulo: string, inicio: Date, fin: Date): Promise<{ id: string; url: string } | { error: string }> {
  const t = await tokenZoom(db, eid, pid);
  if (!t) return { error: "Zoom no está conectado" };
  const r = await fetch(`${ZOOM}/users/me/meetings`, {
    method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
    body: JSON.stringify({
      topic: titulo.slice(0, 200), type: 2, start_time: inicio.toISOString().replace(/\.\d{3}Z$/, "Z"),
      duration: Math.max(15, Math.round((fin.getTime() - inicio.getTime()) / 60e3)), timezone: "Europe/Madrid",
      settings: { auto_recording: "cloud", join_before_host: true, jbh_time: 0, waiting_room: false },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.id) return { error: "Zoom no dejó crear la reunión: " + (j.message ?? r.status) };
  return { id: String(j.id), url: j.join_url };
}
/** Zoom: deja una reunión ya creada con grabación en la nube automática. */
export async function activarZoom(token: string, id: string): Promise<{ ok: boolean; motivo?: string }> {
  const r = await fetch(`${ZOOM}/meetings/${id}`, {
    method: "PATCH", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ settings: { auto_recording: "cloud" } }),
  });
  if (r.ok || r.status === 204) return { ok: true };
  const j = await r.json().catch(() => ({}));
  return { ok: false, motivo: "Zoom no dejó activar la grabación: " + (j.message ?? r.status) };
}

/** Apunta la llamada (de la agenda) en Grabaciones para recogerla al acabar. Si cambia de sala (otro closer), empieza de cero. */
export async function apuntarGrabacion(db: SupabaseClient, x: {
  empresa_id: string; cita_id: string; equipo_id: string; proveedor: "meet" | "zoom"; codigo: string | null; reunion?: string | null; url: string | null;
  titulo: string; inicio: Date; fin: Date; activacion: { ok: boolean; motivo?: string }; invitados?: { email: string; nombre?: string | null }[]; tipo_clave?: string | null;
}) {
  let tipo_id: string | null = null;
  const clave = x.tipo_clave || "venta";
  const { data: t } = await db.from("mkt_llamada_tipos").select("id").eq("empresa_id", x.empresa_id).eq("clave", clave).maybeSingle();
  tipo_id = t?.id ?? null;
  const fila = {
    empresa_id: x.empresa_id, cita_id: x.cita_id, equipo_id: x.equipo_id, equipo_ids: [x.equipo_id], proveedor: x.proveedor, codigo: x.codigo, reunion: x.reunion ?? null,
    url: x.url, titulo: x.titulo, inicio: x.inicio.toISOString(), fin: x.fin.toISOString(), activacion: { ...x.activacion, at: new Date().toISOString() },
    estado: "programada", motivo: x.activacion.ok ? null : x.activacion.motivo ?? null, intentos: 0, invitados: x.invitados ?? [], ...(tipo_id ? { tipo_id } : {}),
  };
  // Otra fila sin cita con la misma sala (la encontró el repaso del calendario antes): se sustituye por esta.
  if (x.codigo) await db.from("mkt_grabaciones").delete().eq("empresa_id", x.empresa_id).eq("proveedor", x.proveedor).eq("codigo", x.codigo).is("cita_id", null);
  const { data: ya } = await db.from("mkt_grabaciones").select("id,estado").eq("cita_id", x.cita_id).maybeSingle();
  if (ya && ya.estado === "lista") return; // ya se grabó: no se pisa
  const { error } = ya ? await db.from("mkt_grabaciones").update(fila).eq("id", ya.id) : await db.from("mkt_grabaciones").insert(fila);
  if (error) console.error("apuntar grabación", error.message);
}
