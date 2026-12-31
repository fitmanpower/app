// Grabaciones de las llamadas (nuestro propio «Fivo», sin bot que entre a la llamada):
//   POST ?accion=recoger (cron cada 10 min, x-sync-key)
//        1) Repasa las próximas reuniones de cada persona (Meet en su Google Calendar, Zoom en su cuenta) y les deja la grabación automática.
//        2) Recoge la grabación y la transcripción de las que ya acabaron, las etiqueta (closer/coach, lead o clienta y su semana,
//           reunión de equipo) y la IA las analiza según su tipo (resumen, puntuación, puntos a comprobar y métricas).
//           En las llamadas de venta, la IA dice también cómo acabaron y completa en la llamada lo que esté vacío (venta.ts).
//        3) Marca las que no se grabaron (o a las que no entró nadie).
//        También apunta las reuniones SIN calendario que se grabaron (Meet abierto «sin más» con la grabación automática de Workspace,
//        reuniones instantáneas de Zoom con la grabación en la nube por defecto de la cuenta) de las últimas 48 h.
//   POST ?accion=recoger_una {empresa, id}   (JWT miembro) buscar ahora la grabación de una llamada
//   POST ?accion=analizar {empresa, id}      (JWT editor) rehacer etiquetas y análisis (p. ej. tras cambiar el tipo)
//   POST ?accion=automatizar {empresa, id, forzar?} (JWT editor) lanzar las automatizaciones de la llamada (forzar = repetir las hechas)
//   POST ?accion=enlace_video {empresa, id}  (JWT miembro) enlace firmado (6 h) para ver el vídeo dentro de la app
//   GET  ?accion=video&id&exp&f              el vídeo, por trozos (Range), leído del Drive del closer o de la nube de Zoom
//   POST ?accion=zoom_estado|zoom_inicio|zoom_desconectar|video_guardar {token}  conexiones de cada persona (su enlace personal)
//   POST ?accion=zoom_app_estado {empresa}   (JWT) ¿está la app de Zoom de la empresa? y la dirección de vuelta
//   GET  /zoom                               vuelta de Zoom tras iniciar sesión
//   POST ?accion=ext_yo|ext_inicio|ext_parte|ext_fin {token, …}  extensión de Chrome: graba el audio de cualquier Meet y lo sube por trozos (ext.ts)
// Despliegue con verify_jwt = false (el vídeo se pide sin cabeceras): la función valida el JWT o la firma.
import { edita } from "./permisos.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ia, json as jsonIA, LimiteIA } from "./ia.ts";
import { automatizar } from "./auto.ts";
import { citaVenta, completarVenta, pideVenta, type CitaVenta } from "./venta.ts";
import { extFin, extInicio, extParte, extYo, FalloExt, recogerExtension, urlAudio } from "./ext.ts";
import { activarMeet, activarZoom, codigoMeet, MEET, proveedorDe, tokenGoogle, tokenZoom, ZOOM, type VideoCfg } from "./video.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const CLAVE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db: SupabaseClient = createClient(URL_SB, CLAVE);
const YO = URL_SB + "/functions/v1/mkt-grabaciones";
const VUELTA_ZOOM = YO + "/zoom";
const VUELTAS = [/^https:\/\/team\.fitmanpower\.com\//, /^https:\/\/fitmanpower-app\.vercel\.app\//, /^http:\/\/localhost:\d+\//];
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, range",
  "access-control-expose-headers": "content-range, content-length, accept-ranges" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
class Fallo extends Error {}

type Persona = { id: string; empresa_id: string; nombre: string; email: string | null; activo: boolean; zona?: string; google: Record<string, any> | null; video: VideoCfg | null; token_google: string };
type Linea = { s: number; q: string; t: string };
type Grab = {
  id: string; empresa_id: string; cita_id: string | null; persona_id: string | null; equipo_id: string | null; proveedor: "meet" | "zoom" | "extension"; reunion: string | null; codigo: string | null;
  url: string | null; estado: string; activacion: Record<string, any>; motivo: string | null; titulo: string | null; tipo_id: string | null; equipo_ids: string[]; cliente_id: string | null;
  semana: number | null; es_equipo: boolean; grupo_id?: string | null; invitados: { email: string; nombre?: string | null }[]; inicio: string | null; fin: string | null; duracion_s: number | null;
  video: Record<string, any> | null; participantes: { nombre: string; email?: string | null }[]; transcripcion: Linea[]; resumen: Record<string, any> | null; analisis: Record<string, any> | null;
  intentos: number;
};
type Tipo = { id: string; clave: string; nombre: string; descripcion: string | null; analisis: string | null; criterios: { id: string; nombre: string; max: number; que?: string }[];
  comprobar: { id: string; texto: string }[]; metricas: { id: string; nombre: string; tipo: string; opciones?: string[]; que?: string }[]; activo: boolean };

/** Los que cambian grabaciones (los mismos que en la tabla mkt_grabaciones). */
const DE_GRABACIONES = ["crm_grabaciones", "calendarios", "formularios", "crm_llamadas", "crm_clientes"];
async function usuario(req: Request, eid: string, editar: boolean) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Fallo("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Fallo("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (editar && !(await edita(req, eid, DE_GRABACIONES)))) throw new Fallo("Sin permiso");
  return data.user.id;
}
async function cred(eid: string, h: string) {
  const { data } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", h).maybeSingle();
  return data as { secreto: string; datos: Record<string, any> } | null;
}
async function getJ(url: string, token: string) {
  const r = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}

// ───── Firma del enlace del vídeo ─────
async function firmar(t: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(CLAVE), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(t)));
  return btoa(String.fromCharCode(...s)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// ───── 1) Próximas reuniones fuera de la agenda: grabación automática también en esas ─────
const HORIZONTE = 36 * 3600e3;
async function prepararProximas(p: Persona) {
  const prov = proveedorDe(p);
  const desde = new Date(), hasta = new Date(Date.now() + HORIZONTE);
  const nuevas: Record<string, unknown>[] = [];
  if (prov === "meet" && p.google?.conectado) {
    const t = await tokenGoogle(db, p.empresa_id, p.id);
    if (!t) return 0;
    const cals = [...new Set([p.google?.calendario || "primary", "primary"])];
    const vistos = new Set<string>();
    for (const cal of cals) {
      const q = new URLSearchParams({ timeMin: desde.toISOString(), timeMax: hasta.toISOString(), singleEvents: "true", maxResults: "100" });
      const { j } = await getJ(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events?${q}`, t);
      for (const ev of (j.items ?? []) as any[]) {
        const codigo = codigoMeet(ev.hangoutLink);
        if (!codigo || vistos.has(codigo) || !ev.start?.dateTime || ev.status === "cancelled") continue;
        vistos.add(codigo);
        // Solo las que organiza esta persona (Google solo deja cambiar la grabación al dueño de la sala).
        if (!ev.organizer?.self && (ev.creator?.email ?? "").toLowerCase() !== (p.google?.email ?? "").toLowerCase()) continue;
        const { data: ya } = await db.from("mkt_grabaciones").select("id").eq("empresa_id", p.empresa_id).eq("proveedor", "meet").eq("codigo", codigo).maybeSingle();
        if (ya) continue;
        const act = await activarMeet(t, ev.hangoutLink).catch((e) => ({ ok: false, motivo: String(e), space: undefined }));
        nuevas.push({ empresa_id: p.empresa_id, equipo_id: p.id, equipo_ids: [p.id], proveedor: "meet", codigo, reunion: act.space ?? null, url: ev.hangoutLink, titulo: ev.summary ?? "Reunión",
          inicio: ev.start.dateTime, fin: ev.end?.dateTime ?? ev.start.dateTime, activacion: { ...act, at: new Date().toISOString() }, motivo: act.ok ? null : act.motivo,
          invitados: ((ev.attendees ?? []) as any[]).filter((a) => !a.self && !a.resource && a.email).map((a) => ({ email: String(a.email).toLowerCase(), nombre: a.displayName ?? null })) });
      }
    }
  }
  if (prov === "zoom" && p.video?.zoom?.conectado) {
    const t = await tokenZoom(db, p.empresa_id, p.id);
    if (!t) return 0;
    const { j } = await getJ(`${ZOOM}/users/me/meetings?type=upcoming&page_size=100`, t);
    for (const m of (j.meetings ?? []) as any[]) {
      if (!m.start_time) continue;
      const ini = Date.parse(m.start_time);
      if (ini > hasta.getTime() || ini < desde.getTime() - 3600e3) continue;
      const codigo = String(m.id);
      const { data: ya } = await db.from("mkt_grabaciones").select("id").eq("empresa_id", p.empresa_id).eq("proveedor", "zoom").eq("codigo", codigo).maybeSingle();
      if (ya) continue;
      const act = await activarZoom(t, codigo).catch((e) => ({ ok: false, motivo: String(e) }));
      nuevas.push({ empresa_id: p.empresa_id, equipo_id: p.id, equipo_ids: [p.id], proveedor: "zoom", codigo, reunion: codigo, url: m.join_url, titulo: m.topic ?? "Reunión",
        inicio: new Date(ini).toISOString(), fin: new Date(ini + (m.duration ?? 60) * 60e3).toISOString(), activacion: { ...act, at: new Date().toISOString() }, motivo: act.ok ? null : act.motivo });
    }
  }
  if (nuevas.length) {
    const { error } = await db.from("mkt_grabaciones").upsert(nuevas, { onConflict: "empresa_id,proveedor,codigo", ignoreDuplicates: true });
    if (error) console.error("próximas", p.id, error.message);
  }
  return nuevas.length;
}

// ───── 1b) Reuniones sin calendario (un Meet abierto «sin más», una reunión instantánea de Zoom) ─────
// Si se grabaron (la grabación automática de Workspace o de la cuenta de Zoom), se apuntan aquí para recogerlas igual que las demás.
const SUELTAS_ATRAS = 48 * 3600e3;
async function buscarSueltas(p: Persona) {
  const prov = proveedorDe(p);
  const nuevas: Record<string, unknown>[] = [];
  const desde = new Date(Date.now() - SUELTAS_ATRAS);
  /** ¿Ya está apuntada? (por su código o, si es la misma sala, el mismo día) */
  const yaEsta = async (proveedor: string, codigos: string[], sala: string | null, inicio: string) => {
    const { data: a } = await db.from("mkt_grabaciones").select("id").eq("empresa_id", p.empresa_id).eq("proveedor", proveedor).in("codigo", codigos).limit(1);
    if (a?.length) return true;
    if (!sala) return false;
    const ref = Date.parse(inicio);
    const { data: b } = await db.from("mkt_grabaciones").select("id,inicio").eq("empresa_id", p.empresa_id).eq("proveedor", proveedor).eq("reunion", sala);
    return (b ?? []).some((x) => Math.abs(Date.parse(x.inicio ?? "") - ref) < 20 * 3600e3);
  };
  if (prov === "meet" && p.google?.conectado) {
    const t = await tokenGoogle(db, p.empresa_id, p.id);
    if (!t) return 0;
    const recs = await todas(`${MEET}/conferenceRecords?filter=${encodeURIComponent(`start_time>="${desde.toISOString()}"`)}`, t, "conferenceRecords").catch(() => []);
    for (const r of recs) {
      if (!r.endTime || !r.space) continue;
      if (await yaEsta("meet", [r.name], r.space, r.startTime)) continue;
      const { j: sp } = await getJ(`${MEET}/${r.space}`, t);
      const codigo = sp.meetingCode ? String(sp.meetingCode).toLowerCase() : null;
      // Una reunión del calendario que esté apuntada con su código y otra hora se deja para su fila.
      if (codigo && await yaEsta("meet", [codigo], null, r.startTime)) {
        const { data: f } = await db.from("mkt_grabaciones").select("inicio").eq("empresa_id", p.empresa_id).eq("proveedor", "meet").eq("codigo", codigo).maybeSingle();
        if (f && Math.abs(Date.parse(f.inicio ?? "") - Date.parse(r.startTime)) < 20 * 3600e3) continue;
      }
      const [grab, trans] = await Promise.all([
        todas(`${MEET}/${r.name}/recordings`, t, "recordings").catch(() => []),
        todas(`${MEET}/${r.name}/transcripts`, t, "transcripts").catch(() => []),
      ]);
      if (!grab.length && !trans.length) continue; // no se grabó: no se apunta
      // Sala de una llamada del calendario usada otro día (p. ej. se adelantó): hereda con quién era y su tipo.
      const { data: cal } = await db.from("mkt_grabaciones").select("titulo,persona_id,cliente_id,tipo_id,semana").eq("empresa_id", p.empresa_id).eq("reunion", r.space).not("cita_id", "is", null).limit(1).maybeSingle();
      nuevas.push({ empresa_id: p.empresa_id, equipo_id: p.id, equipo_ids: [p.id], proveedor: "meet", codigo: r.name, reunion: r.space,
        ...(cal ? { persona_id: cal.persona_id, cliente_id: cal.cliente_id, tipo_id: cal.tipo_id, semana: cal.semana } : {}),
        url: sp.meetingUri ?? (codigo ? `https://meet.google.com/${codigo}` : null), titulo: cal?.titulo ? `${cal.titulo} (otro día)` : "Meet sin calendario" + (codigo ? ` (${codigo})` : ""),
        inicio: r.startTime, fin: r.endTime, activacion: { ok: true, suelta: true, at: new Date().toISOString() }, estado: "esperando", invitados: [] });
    }
  }
  if (prov === "zoom" && p.video?.zoom?.conectado) {
    const t = await tokenZoom(db, p.empresa_id, p.id);
    if (!t) return 0;
    // Grabación en la nube por defecto en TODA su cuenta de Zoom (también las reuniones instantáneas). Una vez; si Zoom no deja, se reintenta en otra vuelta.
    if (!p.video?.zoom?.auto_cuenta) {
      const r = await fetch(`${ZOOM}/users/me/settings`, { method: "PATCH", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
        body: JSON.stringify({ recording: { auto_recording: "cloud", cloud_recording: true } }) });
      if (r.ok || r.status === 204) await db.from("mkt_equipo").update({ video: { ...(p.video ?? {}), zoom: { ...(p.video?.zoom ?? {}), auto_cuenta: true } } }).eq("id", p.id);
      else console.error("zoom ajustes", p.id, r.status, await r.text().catch(() => ""));
    }
    const dia = (d: Date) => d.toISOString().slice(0, 10);
    const { j } = await getJ(`${ZOOM}/users/me/recordings?page_size=100&from=${dia(desde)}&to=${dia(new Date())}`, t);
    for (const m of (j.meetings ?? []) as any[]) {
      if (!m.uuid || !m.start_time) continue;
      const ini = Date.parse(m.start_time);
      if (ini < desde.getTime()) continue;
      if (await yaEsta("zoom", [String(m.uuid)], String(m.id), m.start_time)) continue;
      // Las del calendario se apuntan con el número de la reunión.
      const { data: f } = await db.from("mkt_grabaciones").select("inicio").eq("empresa_id", p.empresa_id).eq("proveedor", "zoom").eq("codigo", String(m.id)).maybeSingle();
      if (f && Math.abs(Date.parse(f.inicio ?? "") - ini) < 20 * 3600e3) continue;
      nuevas.push({ empresa_id: p.empresa_id, equipo_id: p.id, equipo_ids: [p.id], proveedor: "zoom", codigo: String(m.uuid), reunion: String(m.uuid), url: m.share_url ?? null,
        titulo: m.topic || "Zoom sin calendario", inicio: new Date(ini).toISOString(), fin: new Date(ini + (m.duration ?? 0) * 60e3).toISOString(),
        activacion: { ok: true, suelta: true, at: new Date().toISOString() }, estado: "esperando", invitados: [] });
    }
  }
  if (nuevas.length) {
    const { error } = await db.from("mkt_grabaciones").upsert(nuevas, { onConflict: "empresa_id,proveedor,codigo", ignoreDuplicates: true });
    if (error) console.error("sueltas", p.id, error.message);
  }
  return nuevas.length;
}

// ───── 2) Recoger lo que dejó Meet o Zoom ─────
type Recogida =
  | { e: "esperar"; motivo?: string }
  | { e: "nada"; motivo: string }
  | { e: "lista"; inicio: string; fin: string; video: Record<string, any> | null; lineas: Linea[]; participantes: { nombre: string; email?: string | null }[]; motivo?: string };

/** Junta frases seguidas de la misma persona (hasta un tamaño) para que la transcripción se lea mejor. */
function juntar(ls: Linea[]): Linea[] {
  const out: Linea[] = [];
  for (const l of ls) {
    const u = out[out.length - 1];
    if (u && u.q === l.q && u.t.length + l.t.length < 420 && l.s - u.s < 60) u.t += " " + l.t;
    else out.push({ ...l, t: l.t.trim() });
  }
  return out.filter((l) => l.t);
}
/** Recorre todas las páginas de una lista de la API de Meet. */
async function todas(url: string, t: string, campo: string) {
  const out: any[] = [];
  let tok = "";
  for (let i = 0; i < 40; i++) {
    const { ok, j } = await getJ(url + (url.includes("?") ? "&" : "?") + "pageSize=100" + (tok ? `&pageToken=${encodeURIComponent(tok)}` : ""), t);
    if (!ok) throw new Error(j.error?.message ?? "Meet no respondió");
    out.push(...(j[campo] ?? []));
    tok = j.nextPageToken ?? "";
    if (!tok) break;
  }
  return out;
}

async function recogerMeet(g: Grab, p: Persona): Promise<Recogida> {
  const t = await tokenGoogle(db, g.empresa_id, p.id);
  if (!t) return { e: "esperar", motivo: "No se puede usar el Google de " + p.nombre + ": que lo vuelva a conectar" };
  let space = g.reunion;
  if (!space && g.codigo) {
    const { j } = await getJ(`${MEET}/spaces/${g.codigo}`, t);
    space = j.name ?? null;
    if (space) await db.from("mkt_grabaciones").update({ reunion: space }).eq("id", g.id);
  }
  if (!space) return { e: "esperar", motivo: "Google no encuentra la sala de Meet" };
  const recs = await todas(`${MEET}/conferenceRecords?filter=${encodeURIComponent(`space.name="${space}"`)}`, t, "conferenceRecords");
  // Solo las de este día (una sala puede usarse otra vez).
  const ref = Date.parse(g.inicio ?? "") || Date.now();
  const delDia = recs.filter((r) => Math.abs(Date.parse(r.startTime) - ref) < 20 * 3600e3);
  if (!delDia.length) return { e: "nada", motivo: "Nadie entró a la videollamada" };
  if (delDia.some((r) => !r.endTime)) return { e: "esperar", motivo: "La llamada sigue en marcha" };
  // Si se entró y salió varias veces, cuenta la más larga que tenga grabación.
  const conDatos = [];
  for (const r of delDia) {
    const [grab, trans, parts] = await Promise.all([
      todas(`${MEET}/${r.name}/recordings`, t, "recordings").catch(() => []),
      todas(`${MEET}/${r.name}/transcripts`, t, "transcripts").catch(() => []),
      todas(`${MEET}/${r.name}/participants`, t, "participants").catch(() => []),
    ]);
    conDatos.push({ r, grab, trans, parts, dur: Date.parse(r.endTime) - Date.parse(r.startTime) });
  }
  conDatos.sort((a, b) => (b.grab.length ? 1 : 0) - (a.grab.length ? 1 : 0) || b.dur - a.dur);
  const c = conDatos[0];
  const fin = Date.parse(c.r.endTime);
  const pend = [...c.grab, ...c.trans].some((x) => x.state && x.state !== "FILE_GENERATED" && x.state !== "ENDED");
  const sinGenerar = [...c.grab, ...c.trans].some((x) => x.state !== "FILE_GENERATED");
  // Google tarda un rato en preparar el vídeo y la transcripción después de colgar.
  if ((pend || sinGenerar) && Date.now() - fin < 3 * 3600e3) return { e: "esperar", motivo: "Google está preparando la grabación" };
  const grab = c.grab.find((x) => x.state === "FILE_GENERATED" && x.driveDestination?.file);
  const tr = c.trans.find((x) => x.state === "FILE_GENERATED");
  if (!grab && !tr) {
    if (Date.now() - fin < 2 * 3600e3) return { e: "esperar", motivo: "Esperando a que Google publique la grabación" };
    return { e: "nada", motivo: "La llamada se hizo pero no se grabó" + (g.activacion?.ok === false && g.activacion.motivo ? ` (${g.activacion.motivo})` : "") };
  }
  // Nombres de quien habló.
  const nombres: Record<string, string> = {};
  for (const x of c.parts) nombres[x.name] = x.signedinUser?.displayName ?? x.anonymousUser?.displayName ?? x.phoneUser?.displayName ?? "Participante";
  const base = Date.parse(grab?.startTime ?? c.r.startTime);
  let lineas: Linea[] = [];
  if (tr) {
    const ent = await todas(`${MEET}/${tr.name}/entries`, t, "transcriptEntries").catch(() => []);
    lineas = juntar(ent.map((e) => ({ s: Math.max(0, Math.round((Date.parse(e.startTime) - base) / 1000)), q: nombres[e.participant] ?? "Participante", t: String(e.text ?? "") })));
  }
  let video: Record<string, any> | null = null;
  if (grab) {
    const id = grab.driveDestination.file.replace(/^files\//, "");
    const { j: meta } = await getJ(`https://www.googleapis.com/drive/v3/files/${id}?fields=mimeType,size,name`, t);
    video = { tipo: "drive", id, dueno: p.id, mime: meta.mimeType ?? "video/mp4", tam: Number(meta.size ?? 0) || null, ver: grab.driveDestination.exportUri ?? null,
      inicio: grab.startTime, fin: grab.endTime };
  }
  return { e: "lista", inicio: c.r.startTime, fin: c.r.endTime, video, lineas, participantes: Object.values(nombres).map((n) => ({ nombre: n })),
    ...(!tr ? { motivo: "Sin transcripción (Google no la generó)" } : !grab ? { motivo: "Solo hay transcripción (no se guardó el vídeo)" } : {}) };
}

/** Transcripción de Zoom (WebVTT): «00:00:01.000 --> 00:00:04.000» y en la línea siguiente «Nombre: texto». */
function leerVtt(vtt: string): Linea[] {
  const out: Linea[] = [];
  const bloques = vtt.replace(/\r/g, "").split(/\n\n+/);
  for (const b of bloques) {
    const ls = b.split("\n");
    const i = ls.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const m = ls[i].match(/(\d+):(\d+):(\d+)[.,](\d+)/);
    if (!m) continue;
    const s = +m[1] * 3600 + +m[2] * 60 + +m[3];
    const txt = ls.slice(i + 1).join(" ").trim();
    const k = txt.indexOf(": ");
    out.push(k > 0 && k < 60 ? { s, q: txt.slice(0, k), t: txt.slice(k + 2) } : { s, q: "Participante", t: txt });
  }
  return juntar(out);
}
async function recogerZoom(g: Grab, p: Persona): Promise<Recogida> {
  const t = await tokenZoom(db, g.empresa_id, p.id);
  if (!t) return { e: "esperar", motivo: "No se puede usar el Zoom de " + p.nombre + ": que lo vuelva a conectar" };
  const id0 = String(g.reunion ?? g.codigo ?? "");
  // Un UUID de Zoom que empieza por «/» o lleva «//» va codificado dos veces.
  const id = /^\/|\/\//.test(id0) ? encodeURIComponent(encodeURIComponent(id0)) : encodeURIComponent(id0);
  const { ok, status, j } = await getJ(`${ZOOM}/meetings/${id}/recordings`, t);
  if (!ok) {
    if (status === 404) {
      const past = await getJ(`${ZOOM}/past_meetings/${id}`, t);
      if (!past.ok) return { e: "nada", motivo: "Nadie entró a la videollamada" };
      if (Date.now() - Date.parse(past.j.end_time ?? g.fin ?? "") < 2 * 3600e3) return { e: "esperar", motivo: "Zoom está preparando la grabación" };
      return { e: "nada", motivo: "La llamada se hizo pero no se grabó" };
    }
    return { e: "esperar", motivo: "Zoom: " + (j.message ?? status) };
  }
  const files = (j.recording_files ?? []) as any[];
  if (files.some((f) => f.status && f.status !== "completed")) return { e: "esperar", motivo: "Zoom está preparando la grabación" };
  const orden = ["shared_screen_with_speaker_view", "active_speaker", "speaker_view", "shared_screen_with_gallery_view", "gallery_view", "shared_screen"];
  const mp4 = files.filter((f) => f.file_type === "MP4").sort((a, b) => (orden.indexOf(a.recording_type) + 99) % 99 - (orden.indexOf(b.recording_type) + 99) % 99)[0];
  const vtt = files.find((f) => f.file_type === "TRANSCRIPT" || f.recording_type === "audio_transcript");
  const fin = Date.parse(mp4?.recording_end ?? j.start_time ?? g.fin ?? "");
  // La transcripción de Zoom llega después del vídeo.
  if (mp4 && !vtt && Date.now() - fin < 2 * 3600e3) return { e: "esperar", motivo: "Zoom está preparando la transcripción" };
  let lineas: Linea[] = [];
  if (vtt) {
    const r = await fetch(vtt.download_url, { headers: { authorization: `Bearer ${t}` } });
    if (r.ok) lineas = leerVtt(await r.text());
  }
  const video = mp4 ? { tipo: "zoom", descarga: mp4.download_url, dueno: p.id, mime: "video/mp4", tam: mp4.file_size ?? null, ver: j.share_url ?? mp4.play_url ?? null } : null;
  const nombres = [...new Set(lineas.map((l) => l.q))].map((n) => ({ nombre: n }));
  return { e: "lista", inicio: mp4?.recording_start ?? j.start_time, fin: mp4?.recording_end ?? new Date(Date.parse(j.start_time) + (j.duration ?? 0) * 60e3).toISOString(),
    video, lineas, participantes: nombres, ...(!vtt ? { motivo: "Sin transcripción (actívala en Zoom: Ajustes › Grabación › Transcripción de audio)" } : {}) };
}

// ───── Etiquetas: closer/coach, lead o clienta (y su semana), reunión de equipo ─────
async function etiquetar(g: Grab, eq: Persona[]) {
  const emailsEq = new Map<string, string>();
  for (const p of eq) for (const e of [p.email, p.google?.email]) if (e) emailsEq.set(String(e).toLowerCase(), p.id);
  const inv = (g.invitados ?? []).map((i) => ({ ...i, email: i.email.toLowerCase() }));
  const delEquipo = inv.filter((i) => emailsEq.has(i.email) || /@fitmanpower\.com$/.test(i.email));
  const externos = inv.filter((i) => !delEquipo.includes(i));
  const equipo_ids = [...new Set([...(g.equipo_id ? [g.equipo_id] : []), ...delEquipo.map((i) => emailsEq.get(i.email)).filter(Boolean) as string[]])];
  let persona_id = g.persona_id, cliente_id = g.cliente_id;
  if (!persona_id && g.cita_id) {
    const { data: c } = await db.from("mkt_citas").select("persona_id").eq("id", g.cita_id).maybeSingle();
    persona_id = c?.persona_id ?? null;
  }
  for (const x of externos) {
    if (!persona_id) {
      const { data } = await db.from("mkt_personas").select("id,cliente_id").eq("empresa_id", g.empresa_id).ilike("email", x.email).limit(1).maybeSingle();
      if (data) { persona_id = data.id; cliente_id = cliente_id ?? data.cliente_id ?? null; }
    }
    if (!cliente_id) {
      const { data } = await db.from("mkt_cl_clientes").select("id").eq("empresa_id", g.empresa_id).ilike("email", x.email).limit(1).maybeSingle();
      if (data) cliente_id = data.id;
    }
  }
  let persona: { email: string | null; cliente_id: string | null; etapa: string | null; nombre: string | null } | null = null;
  if (persona_id) {
    const { data } = await db.from("mkt_personas").select("email,cliente_id,etapa,nombre").eq("id", persona_id).maybeSingle();
    persona = data;
    if (!cliente_id && data?.cliente_id) cliente_id = data.cliente_id;
    if (!cliente_id && data?.email) {
      const { data: cl } = await db.from("mkt_cl_clientes").select("id").eq("empresa_id", g.empresa_id).ilike("email", data.email).limit(1).maybeSingle();
      cliente_id = cl?.id ?? null;
    }
  }
  // Semana del programa en la que está la clienta el día de la llamada.
  let semana: number | null = null, cliente: { nombre: string } | null = null;
  if (cliente_id) {
    const { data: cl } = await db.from("mkt_cl_clientes").select("nombre,alta,suscripcion_inicio").eq("id", cliente_id).maybeSingle();
    const desde = Date.parse(cl?.suscripcion_inicio ?? cl?.alta ?? "");
    if (cl && desde && g.inicio) semana = Math.max(1, Math.floor((Date.parse(g.inicio) - desde) / (7 * 864e5)) + 1);
    if (cl) cliente = { nombre: cl.nombre };
  }
  const es_equipo = g.es_equipo || (!g.cita_id && !persona_id && !cliente_id && inv.length > 0 && externos.length === 0);
  // Reunión interna: de qué equipo es (el que tenga a más de los que estuvieron; se puede cambiar a mano).
  let grupo_id: string | null = g.grupo_id ?? null;
  if (es_equipo && !grupo_id) {
    const { data: gr } = await db.from("mkt_grupos_equipo").select("id,miembros").eq("empresa_id", g.empresa_id).order("orden");
    let mejor = 0;
    for (const x of gr ?? []) {
      const n = equipo_ids.filter((id) => (x.miembros ?? []).includes(id)).length;
      if (n > mejor) { mejor = n; grupo_id = x.id; }
    }
  }
  return { persona_id, cliente_id, semana, es_equipo, equipo_ids, persona, cliente, grupo_id: es_equipo ? grupo_id : null };
}

// ───── Análisis con IA según el tipo de llamada ─────
/** Segundo de un momento que señala la IA: «m:ss» o «h:mm:ss» copiado de la transcripción (o un número de segundos).
 *  Se pega a la línea de la transcripción más cercana y nunca pasa del final; si no encaja, null. */
export function segundoDe(v: unknown, lineas: { s: number }[], dur: number): number | null {
  if (v === null || v === undefined || v === "") return null;
  let n: number;
  const t = String(v).trim().replace(/^\[|\]$/g, "");
  if (/^\d+(:\d{1,2}){1,2}$/.test(t)) n = t.split(":").map(Number).reduce((a, b) => a * 60 + b, 0);
  else { n = Number(t); if (!Number.isFinite(n)) return null; }
  if (n < 0 || n > dur + 5) return null;
  if (!lineas.length) return Math.round(n);
  // La línea que empieza justo en ese momento o la anterior más cercana.
  let mejor = lineas[0].s;
  for (const l of lineas) { if (l.s <= n + 1) mejor = l.s; else break; }
  return Math.round(mejor);
}

/** Si la IA dio los momentos como números sueltos que solo caben como minutos (llamada larga y todos por debajo de su duración en minutos), se pasan a «m:00». */
function aMinutos(ms: any[], dur: number): any[] {
  const v = ms.map((m) => m?.en ?? m?.s);
  const nums = v.filter((x) => typeof x === "number" || (typeof x === "string" && /^\d+$/.test(x.trim()))).map(Number);
  if (dur < 1200 || nums.length < 3 || nums.length !== v.length || Math.max(...nums) > dur / 60) return ms;
  return ms.map((m) => ({ ...m, en: `${Number(m?.en ?? m?.s)}:00` }));
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const str = (v: unknown, n = 2000) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const lista = (v: unknown, n = 8) => (Array.isArray(v) ? v.map((x) => str(x, 300)).filter(Boolean).slice(0, n) : []);

async function analizar(g: Grab, tipos: Tipo[], eq: Persona[], ctx: Awaited<ReturnType<typeof etiquetar>>, venta: CitaVenta | null = null) {
  const lineas = g.transcripcion ?? [];
  if (!lineas.length) return null;
  let texto = lineas.map((l) => `[${mmss(l.s)}] ${l.q}: ${l.t}`).join("\n");
  if (texto.length > 150000) texto = texto.slice(0, 150000) + "\n[…transcripción cortada…]";
  const nombresEq = ctx.equipo_ids.map((id) => eq.find((p) => p.id === id)?.nombre).filter(Boolean).join(", ") || "desconocido";
  const quien = [
    `Equipo en la llamada: ${nombresEq}.`,
    ctx.cliente ? `Es una clienta del programa: ${ctx.cliente.nombre}${ctx.semana ? `, en su semana ${ctx.semana}` : ""}.` : ctx.persona ? `La otra persona es un lead: ${ctx.persona.nombre ?? ""} (fase del CRM: ${ctx.persona.etapa ?? "?"}).` : "",
    ctx.es_equipo ? "Solo hay gente del equipo (reunión interna)." : "",
    g.titulo ? `Título en el calendario: ${g.titulo}.` : "",
  ].filter(Boolean).join("\n");
  const pv = venta ? pideVenta(venta) : null;
  const activos = tipos.filter((t) => t.activo);
  let tipo = activos.find((t) => t.id === g.tipo_id) ?? null;
  // Sin tipo (no viene de un calendario de la app): la IA elige entre los tipos configurados.
  if (!tipo && activos.length) {
    if (ctx.es_equipo) tipo = activos.find((t) => t.clave === "equipo") ?? null;
    if (!tipo) {
      const r = await ia(db, g.empresa_id, "Clasificas llamadas de FitManPower (programa de coaching de salud y pérdida de peso). Responde solo con la clave del tipo que mejor encaja.",
        [{ rol: "user", t: `${quien}\n\nTipos:\n${activos.map((t) => `- ${t.clave}: ${t.nombre}. ${t.descripcion ?? ""}`).join("\n")}\n\nInicio de la transcripción:\n${texto.slice(0, 12000)}\n\nDevuelve {"tipo": "clave"}` }],
        { json: true, max: 200, esfuerzo: "low" });
      const k = jsonIA<{ tipo?: string }>(r.texto).tipo;
      tipo = activos.find((t) => t.clave === k) ?? null;
    }
  }
  const sistema = [
    "Eres analista de llamadas de FitManPower (programa de coaching de salud y pérdida de peso). Analizas la transcripción de una llamada grabada.",
    "Escribe en español de España, claro y sin relleno. Usa solo lo que se dice en la transcripción: si algo no aparece, dilo o deja el campo vacío/null. No inventes cifras.",
    "Para señalar un momento («en») copia tal cual la marca [m:ss] de la línea donde ocurre (p. ej. «57:03» es el minuto 57; nunca pongas solo «57»).",
    tipo ? `Tipo de llamada: ${tipo.nombre}. ${tipo.descripcion ?? ""}` : "",
    tipo?.analisis ? `Qué analizar: ${tipo.analisis}` : "",
  ].filter(Boolean).join("\n");
  const pide = {
    resumen: "3-6 frases con lo importante",
    puntos: ["puntos clave"], objeciones: ["objeciones o frenos que aparecen"], siguientes: ["siguientes pasos acordados, con fecha si la hay"],
    resultado: "una línea: cómo acabó (p. ej. «Cerrada: 1597 €», «No cerrada: lo consulta con su pareja», «Follow up el jueves»)",
    temperatura: "caliente | templado | frio | null (interés de la otra persona)",
    nota: "nota de 2-4 frases para el CRM, para que cualquiera del equipo sepa qué pasó",
    momentos: [{ en: "m:ss (la marca de la línea donde empieza)", t: "capítulo: de qué se habla desde ahí (5-10 en total, en orden)" }],
    ...(pv ? { venta: pv.forma } : {}),
    ...(tipo?.criterios.length ? { criterios: tipo.criterios.map((k) => ({ id: k.id, puntos: `0-${k.max}`, porque: "1-2 frases" })) } : {}),
    ...(tipo?.comprobar.length ? { comprobar: tipo.comprobar.map((k) => ({ id: k.id, ok: "true | false", en: "m:ss de la línea donde se ve, o null", evidencia: "frase corta" })) } : {}),
    ...(tipo?.metricas.length ? { metricas: Object.fromEntries(tipo.metricas.map((m) => [m.id, m.tipo === "numero" ? "número o null" : m.tipo === "si_no" ? "true | false | null" : m.tipo === "opcion" ? `una de: ${(m.opciones ?? []).join(" / ")} o null` : "texto o null"])) } : {}),
  };
  const guia = [
    tipo?.criterios.length ? "Puntuación (criterio, máximo y qué se valora):\n" + tipo.criterios.map((k) => `- ${k.id} · ${k.nombre} (máx. ${k.max}): ${k.que ?? ""}`).join("\n") : "",
    tipo?.comprobar.length ? "Puntos a comprobar (¿se hizo?):\n" + tipo.comprobar.map((k) => `- ${k.id}: ${k.texto}`).join("\n") : "",
    tipo?.metricas.length ? "Métricas a rellenar:\n" + tipo.metricas.map((m) => `- ${m.id} · ${m.nombre}: ${m.que ?? ""}`).join("\n") : "",
  ].filter(Boolean).join("\n\n");
  const r = await ia(db, g.empresa_id, sistema, [{ rol: "user", t: `${quien}${pv ? "\n" + pv.texto : ""}\n\n${guia}\n\nTranscripción:\n${texto}\n\nDevuelve un JSON con esta forma:\n${JSON.stringify(pide, null, 1)}` }],
    { json: true, max: 8000, esfuerzo: "medium" });
  const o = jsonIA<Record<string, any>>(r.texto);
  const dur = Math.max(...lineas.map((l) => l.s), 0);
  const seg = (v: unknown) => segundoDe(v, lineas, dur);
  const resumen = {
    resumen: str(o.resumen, 2000), puntos: lista(o.puntos), objeciones: lista(o.objeciones), siguientes: lista(o.siguientes), resultado: str(o.resultado, 200),
    temperatura: ["caliente", "templado", "frio"].includes(o.temperatura) ? o.temperatura : null, nota: str(o.nota, 1200),
    momentos: (aMinutos(Array.isArray(o.momentos) ? o.momentos : [], dur)).map((m: any) => ({ s: seg(m?.en ?? m?.s), t: str(m?.t, 120) })).filter((m: any) => m.s !== null && m.t).slice(0, 14),
  };
  let analisis: Record<string, any> | null = null;
  if (tipo) {
    const crit = tipo.criterios.map((k) => {
      const e = (Array.isArray(o.criterios) ? o.criterios : []).find((x: any) => x?.id === k.id);
      const n = Number(e?.puntos);
      return { id: k.id, nombre: k.nombre, max: k.max, puntos: Number.isFinite(n) ? Math.max(0, Math.min(k.max, Math.round(n * 10) / 10)) : 0, porque: str(e?.porque, 500) };
    });
    const comp = tipo.comprobar.map((k) => {
      const e = (Array.isArray(o.comprobar) ? o.comprobar : []).find((x: any) => x?.id === k.id);
      return { id: k.id, texto: k.texto, ok: e?.ok === true ? true : e?.ok === false ? false : null, s: seg(e?.en ?? e?.s), evidencia: str(e?.evidencia, 300) };
    });
    const met: Record<string, unknown> = {};
    for (const m of tipo.metricas) {
      const v = o.metricas?.[m.id];
      if (v === null || v === undefined || v === "" || v === "null") { met[m.id] = null; continue; }
      if (m.tipo === "numero") { const n = Number(String(v).replace(",", ".").replace(/[^\d.-]/g, "")); met[m.id] = Number.isFinite(n) ? n : null; }
      else if (m.tipo === "si_no") met[m.id] = v === true || /^(true|s[ií])$/i.test(String(v)) ? true : v === false || /^(false|no)$/i.test(String(v)) ? false : null;
      else if (m.tipo === "opcion") met[m.id] = (m.opciones ?? []).find((x) => x.toLowerCase() === String(v).toLowerCase()) ?? null;
      else met[m.id] = str(v, 400) || null;
    }
    const max = crit.reduce((s, k) => s + k.max, 0);
    analisis = { tipo_id: tipo.id, total: Math.round(crit.reduce((s, k) => s + k.puntos, 0) * 10) / 10, max, criterios: crit, comprobar: comp, metricas: met, at: new Date().toISOString(), modelo: r.modelo };
  }
  return { tipo_id: tipo?.id ?? g.tipo_id, resumen, analisis, modelo: r.modelo, venta: o.venta && typeof o.venta === "object" ? o.venta as Record<string, any> : null };
}

/** Etiqueta y analiza una grabación ya recogida. */
async function procesar(g: Grab, eq: Persona[], tipos: Tipo[]) {
  const ctx = await etiquetar(g, eq);
  const base = { persona_id: ctx.persona_id, cliente_id: ctx.cliente_id, semana: ctx.semana, es_equipo: ctx.es_equipo, equipo_ids: ctx.equipo_ids, grupo_id: ctx.grupo_id };
  await db.from("mkt_grabaciones").update(base).eq("id", g.id);
  try {
    // Llamada de venta: la IA dice también cómo acabó y completa lo que esté vacío en la llamada.
    const cv = await citaVenta(db, g.cita_id, tipos.find((t) => t.id === g.tipo_id)?.clave ?? null).catch(() => null);
    const a = await analizar({ ...g, ...base }, tipos, eq, ctx, cv);
    if (a) await db.from("mkt_grabaciones").update({ tipo_id: a.tipo_id, resumen: a.resumen, analisis: a.analisis, resumen_modelo: a.modelo }).eq("id", g.id);
    if (a && cv) await completarVenta(db, cv, a.venta, g.id, a.resumen.resultado).catch((e) => console.error("resultado de venta", g.id, e));
    // Automatizaciones (Llamadas › Automatizaciones): CRM, estado de la llamada, alta, informes, Slack…
    if (a) {
      const tipo = tipos.find((t) => t.id === a.tipo_id) ?? null;
      const equipo = ctx.equipo_ids.map((id) => eq.find((p) => p.id === id)?.nombre).filter(Boolean).join(", ");
      const con = ctx.es_equipo ? "Reunión de equipo" : ctx.cliente?.nombre ?? ctx.persona?.nombre ?? g.titulo ?? "";
      await automatizar(db, { ...g, ...base, tipo_id: a.tipo_id, resumen: a.resumen, analisis: a.analisis }, { tipoClave: tipo?.clave ?? null, tipoNombre: tipo?.nombre ?? null, equipo, con })
        .catch((e) => console.error("automatizaciones", g.id, e));
    }
    return { ok: true };
  } catch (e) {
    console.error("análisis", g.id, e);
    // Sin análisis la grabación sigue estando (se reintenta en la siguiente pasada si fue por el límite de la IA).
    await db.from("mkt_grabaciones").update({ resumen: { error: String((e as Error).message ?? e).slice(0, 300), reintentar: e instanceof LimiteIA } }).eq("id", g.id);
    return { ok: false };
  }
}

async function datosEmpresa(eid: string) {
  const [{ data: eq }, { data: tipos }] = await Promise.all([
    db.from("mkt_equipo").select("id,empresa_id,nombre,email,activo,google,video,token_google").eq("empresa_id", eid),
    db.from("mkt_llamada_tipos").select("*").eq("empresa_id", eid).order("orden"),
  ]);
  // Los tipos que usan una scorecard de Sistemas se puntúan con sus criterios (y su «qué buscamos» se suma a las instrucciones).
  const ts = (tipos ?? []) as (Tipo & { scorecard_id?: string | null })[];
  const sids = [...new Set(ts.map((t) => t.scorecard_id).filter(Boolean))] as string[];
  if (sids.length) {
    const { data: scs } = await db.from("mkt_sistemas").select("id,scorecard").in("id", sids);
    for (const t of ts) {
      const s = (scs ?? []).find((x) => x.id === t.scorecard_id);
      const crit = Array.isArray(s?.scorecard?.criterios) ? s!.scorecard.criterios : [];
      if (!crit.length) continue;
      t.criterios = crit;
      const extra = typeof s!.scorecard.instrucciones === "string" ? s!.scorecard.instrucciones.trim() : "";
      if (extra && !(t.analisis ?? "").includes(extra)) t.analisis = [t.analisis, extra].filter(Boolean).join("\n");
    }
  }
  return { eq: (eq ?? []) as Persona[], tipos: ts as Tipo[] };
}

const NO_HECHAS = ["cancelada", "pendiente_reagenda", "reagendada"];
/** Estados de una llamada que aún no se ha hecho: si hay grabación con el lead, pasa sola a «Realizada». */
const POR_HACER = ["agendada", "pendiente_setteo", "confirmada", "contactada", "no_asiste"];
/**
 * La llamada del calendario se ha hecho (hay grabación): «Realizada» si hablaron al menos dos personas
 * o, si no se sabe quién habló, si duró 5 minutos o más. Si solo habló una (el lead no vino), no se toca.
 */
async function marcarRealizada(citaId: string, grabId: string, hablaron: number, dur: number) {
  if (hablaron === 1 || (hablaron === 0 && dur < 300)) return;
  const { data: c } = await db.from("mkt_citas").select("estado,historial").eq("id", citaId).maybeSingle();
  if (!c || !POR_HACER.includes(c.estado)) return;
  const at = new Date().toISOString();
  const historial = Array.isArray(c.historial) ? c.historial : [];
  await db.from("mkt_citas").update({ estado: "realizada", updated_at: at,
    historial: [...historial, { t: at, tipo: "estado", por: "grabacion", de: c.estado, a: "realizada", grabacion: grabId, detalle: `Hecha según la grabación (${Math.round(dur / 60)} min)` }] }).eq("id", citaId).eq("estado", c.estado);
}
/** Intenta recoger una grabación. Devuelve el estado en que queda. */
async function recogerUna(g: Grab, eq: Persona[], tipos: Tipo[]): Promise<string> {
  // Si viene de la agenda, manda la hora y el estado de la llamada (puede haberse movido o cancelado).
  if (g.cita_id) {
    const { data: c } = await db.from("mkt_citas").select("inicio,fin,estado,equipo_id").eq("id", g.cita_id).maybeSingle();
    if (c) {
      if (c.inicio !== g.inicio || c.fin !== g.fin) { g.inicio = c.inicio; g.fin = c.fin; await db.from("mkt_grabaciones").update({ inicio: c.inicio, fin: c.fin }).eq("id", g.id); }
      if (Date.parse(c.fin) > Date.now()) return g.estado;
      if (NO_HECHAS.includes(c.estado)) {
        await db.from("mkt_grabaciones").delete().eq("id", g.id).neq("estado", "lista");
        return "borrada";
      }
    }
  }
  const p = eq.find((x) => x.id === g.equipo_id);
  if (!p) { await db.from("mkt_grabaciones").update({ estado: "error", motivo: "La llamada no tiene closer o coach" }).eq("id", g.id); return "error"; }
  let r: Recogida;
  try { r = g.proveedor === "extension" ? await recogerExtension(db, g, p.nombre) : g.proveedor === "zoom" ? await recogerZoom(g, p) : await recogerMeet(g, p); }
  catch (e) { r = { e: "esperar", motivo: String((e as Error).message ?? e).slice(0, 200) }; }
  const fin = Date.parse(g.fin ?? "") || Date.now();
  if (r.e === "esperar") {
    const caduca = Date.now() - fin > 7 * 864e5;
    await db.from("mkt_grabaciones").update({ estado: caduca ? "error" : "esperando", motivo: r.motivo ?? null, intentos: g.intentos + 1, revisada_at: new Date().toISOString() }).eq("id", g.id);
    return caduca ? "error" : "esperando";
  }
  if (r.e === "nada") {
    // Damos margen por si la llamada empezó tarde o Google tarda en apuntarla.
    if (Date.now() - fin < 3 * 3600e3) {
      await db.from("mkt_grabaciones").update({ estado: "esperando", motivo: r.motivo, intentos: g.intentos + 1, revisada_at: new Date().toISOString() }).eq("id", g.id);
      return "esperando";
    }
    await db.from("mkt_grabaciones").update({ estado: "sin_grabacion", motivo: r.motivo, revisada_at: new Date().toISOString() }).eq("id", g.id);
    return "sin_grabacion";
  }
  const dur = Math.round((Date.parse(r.fin) - Date.parse(r.inicio)) / 1000);
  const listo = { estado: "lista", motivo: r.motivo ?? null, inicio: r.inicio, fin: r.fin, duracion_s: dur > 0 ? dur : null, video: r.video, participantes: r.participantes,
    transcripcion: r.lineas, revisada_at: new Date().toISOString() };
  await db.from("mkt_grabaciones").update(listo).eq("id", g.id);
  if (g.cita_id) await marcarRealizada(g.cita_id, g.id, r.participantes.length, dur).catch((e) => console.error("realizada", g.id, e));
  await procesar({ ...g, ...listo } as Grab, eq, tipos);
  return "lista";
}

async function recoger() {
  const limite = Date.now() + 240e3;
  const res = { proximas: 0, sueltas: 0, revisadas: 0, listas: 0, sin_grabar: 0 };
  const { data: eqs } = await db.from("mkt_equipo").select("id,empresa_id,nombre,email,activo,google,video,token_google").eq("activo", true);
  for (const p of (eqs ?? []) as Persona[]) {
    if (Date.now() > limite - 150e3) break;
    res.proximas += await prepararProximas(p).catch((e) => { console.error("próximas", p.id, e); return 0; });
    res.sueltas += await buscarSueltas(p).catch((e) => { console.error("sueltas", p.id, e); return 0; });
  }
  // Las que ya acabaron (hace más de 10 min) y aún no tienen grabación; las que más tiempo llevan sin mirar, primero.
  const { data: pend } = await db.from("mkt_grabaciones").select("*").in("estado", ["programada", "esperando"])
    .lt("fin", new Date(Date.now() - 10 * 60e3).toISOString()).order("revisada_at", { ascending: true, nullsFirst: true }).limit(40);
  const porEmpresa = new Map<string, Awaited<ReturnType<typeof datosEmpresa>>>();
  for (const g of (pend ?? []) as Grab[]) {
    if (Date.now() > limite) break;
    // Mientras espera, se mira cada 10 min la primera hora y luego cada 30 min.
    if (g.estado === "esperando" && g.intentos > 6 && (g as any).revisada_at && Date.now() - Date.parse((g as any).revisada_at) < 28 * 60e3) continue;
    if (!porEmpresa.has(g.empresa_id)) porEmpresa.set(g.empresa_id, await datosEmpresa(g.empresa_id));
    const { eq, tipos } = porEmpresa.get(g.empresa_id)!;
    const e = await recogerUna(g, eq, tipos).catch((x) => { console.error("recoger", g.id, x); return "error"; });
    res.revisadas++;
    if (e === "lista") res.listas++;
    if (e === "sin_grabacion") res.sin_grabar++;
  }
  // Análisis que no se pudieron hacer por el límite de la IA: se reintentan.
  const { data: rean } = await db.from("mkt_grabaciones").select("*").eq("estado", "lista").eq("resumen->>reintentar", "true").limit(5);
  for (const g of (rean ?? []) as Grab[]) {
    if (Date.now() > limite) break;
    if (!porEmpresa.has(g.empresa_id)) porEmpresa.set(g.empresa_id, await datosEmpresa(g.empresa_id));
    const { eq, tipos } = porEmpresa.get(g.empresa_id)!;
    await procesar(g, eq, tipos);
  }
  return res;
}

// ───── Vídeo por trozos (sin salir de la app) ─────
const TROZO = 8 * 1024 * 1024;
async function servirVideo(req: Request, url: URL) {
  const id = url.searchParams.get("id") ?? "", exp = Number(url.searchParams.get("exp") ?? 0), f = url.searchParams.get("f") ?? "";
  if (!id || !exp || exp < Date.now() / 1000 || f !== await firmar(`${id}.${exp}`)) return new Response("Enlace caducado: vuelve a abrir la llamada", { status: 403, headers: CORS });
  const { data: g } = await db.from("mkt_grabaciones").select("empresa_id,video").eq("id", id).maybeSingle();
  const v = g?.video as Record<string, any> | null;
  if (!g || !v) return new Response("Sin vídeo", { status: 404, headers: CORS });
  // Rango pedido por el navegador; si es abierto, se sirve un trozo (el navegador pide el siguiente solo).
  const tam = Number(v.tam ?? 0) || null;
  const m = (req.headers.get("range") ?? "").match(/bytes=(\d*)-(\d*)/);
  let ini = m?.[1] ? Number(m[1]) : 0, fin = m?.[2] ? Number(m[2]) : ini + TROZO - 1;
  if (tam) fin = Math.min(fin, tam - 1, ini + TROZO - 1);
  // Audio de la extensión de Chrome: enlace firmado del almacenamiento (el navegador pide los trozos él solo).
  if (v.tipo === "audio" && v.path) {
    const u = await urlAudio(db, v.path);
    return u ? Response.redirect(u, 302) : new Response("No se pudo leer el audio", { status: 502, headers: CORS });
  }
  let r: Response;
  if (v.tipo === "drive") {
    const t = await tokenGoogle(db, g.empresa_id, v.dueno);
    if (!t) return new Response("No se puede leer el vídeo: el dueño tiene que volver a conectar Google", { status: 502, headers: CORS });
    r = await fetch(`https://www.googleapis.com/drive/v3/files/${v.id}?alt=media`, { headers: { authorization: `Bearer ${t}`, range: `bytes=${ini}-${fin}` } });
  } else {
    const t = await tokenZoom(db, g.empresa_id, v.dueno);
    if (!t) return new Response("No se puede leer el vídeo: el dueño tiene que volver a conectar Zoom", { status: 502, headers: CORS });
    r = await fetch(v.descarga, { headers: { authorization: `Bearer ${t}`, range: `bytes=${ini}-${fin}` } });
  }
  if (!r.ok && r.status !== 206) return new Response("No se pudo leer el vídeo (" + r.status + ")", { status: 502, headers: CORS });
  const h = new Headers(CORS);
  h.set("content-type", v.mime ?? "video/mp4");
  h.set("accept-ranges", "bytes");
  h.set("cache-control", "private, max-age=3600");
  const cr = r.headers.get("content-range");
  if (cr) h.set("content-range", cr);
  const cl = r.headers.get("content-length");
  if (cl) h.set("content-length", cl);
  return new Response(r.body, { status: r.status === 206 || cr ? 206 : 200, headers: h });
}

// ───── Conexiones de cada persona: videollamada (Meet o Zoom) y su cuenta de Zoom ─────
async function personaDeToken(tk: string) {
  if (!/^[0-9a-f-]{36}$/.test(tk)) throw new Fallo("Enlace no válido");
  const { data: p } = await db.from("mkt_equipo").select("*").eq("token_google", tk).maybeSingle();
  if (!p) throw new Fallo("Este enlace ya no es válido. Pide uno nuevo.");
  return p as Persona;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const accion = url.searchParams.get("accion");
  try {
    if (accion === "video") return await servirVideo(req, url);

    // Vuelta de Zoom tras iniciar sesión.
    if (url.pathname.endsWith("/zoom") || accion === "zoom_callback") {
      const st = url.searchParams.get("state") ?? "", code = url.searchParams.get("code");
      const { data: e } = await db.from("mkt_oauth_estados").select("*").eq("estado", st).maybeSingle();
      if (!e) return new Response("Enlace caducado. Vuelve a pulsar Conectar Zoom en la app.", { status: 400 });
      await db.from("mkt_oauth_estados").delete().eq("estado", st);
      const volver = (q: string) => Response.redirect(e.vuelta + (e.vuelta.includes("?") ? "&" : "?") + q, 302);
      if (!code || Date.now() - Date.parse(e.created_at) > 15 * 60e3) return volver("error=" + encodeURIComponent("Cancelado o caducado"));
      const pid = String(e.herramienta).slice(5);
      try {
        const app = await cred(e.empresa_id, "zoom_app");
        if (!app) throw new Error("Falta la app de Zoom de la empresa");
        const r = await fetch("https://zoom.us/oauth/token", {
          method: "POST", headers: { authorization: "Basic " + btoa(`${app.datos.client_id}:${app.secreto}`), "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: VUELTA_ZOOM }),
        });
        const j = await r.json().catch(() => ({}));
        if (!j.refresh_token) throw new Error("Zoom no dio permiso: " + (j.reason ?? j.error ?? r.status));
        const yo = await getJ(`${ZOOM}/users/me`, j.access_token);
        const email = yo.j.email ?? null;
        const { error: e1 } = await db.rpc("mkt_credencial_poner", { eid: e.empresa_id, herr: e.herramienta, p_secreto: j.refresh_token,
          p_datos: { email, access: j.access_token, expira: Date.now() + Number(j.expires_in ?? 3600) * 1000, zoom_id: yo.j.id ?? null } });
        if (e1) throw new Error(e1.message);
        const { data: p } = await db.from("mkt_equipo").select("video").eq("id", pid).maybeSingle();
        await db.from("mkt_equipo").update({ video: { ...(p?.video ?? {}), proveedor: "zoom", zoom: { conectado: true, email } } }).eq("id", pid);
        return volver("zoom=1");
      } catch (err) {
        return volver("error=" + encodeURIComponent(String((err as Error).message ?? err).slice(0, 200)));
      }
    }

    let body: any = {};
    try { body = await req.json(); } catch { /* sin cuerpo */ }

    if (accion === "recoger") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      return json(await recoger());
    }

    // Extensión de Chrome (con el código personal de cada uno).
    if (accion === "ext_yo") return json(await extYo(db, body));
    if (accion === "ext_inicio") return json(await extInicio(db, body));
    if (accion === "ext_parte") return json(await extParte(db, body));
    if (accion === "ext_fin") return json(await extFin(db, body));

    // Conexiones con el enlace personal (sirve en /g/<token>, Mi agenda y Conexiones).
    if (accion === "zoom_estado" || accion === "zoom_inicio" || accion === "zoom_desconectar" || accion === "video_guardar") {
      const p = await personaDeToken(String(body.token ?? ""));
      const v = (p.video ?? {}) as VideoCfg;
      if (accion === "zoom_estado") {
        const app = await cred(p.empresa_id, "zoom_app");
        return json({ proveedor: proveedorDe(p), zoom: v.zoom ?? { conectado: false }, zoom_app: !!app, google: !!p.google?.conectado });
      }
      if (accion === "video_guardar") {
        const prov = String(body.proveedor ?? "");
        if (!["meet", "zoom", "ninguna"].includes(prov)) throw new Fallo("Elige Meet, Zoom o ninguna");
        if (prov === "zoom" && !v.zoom?.conectado) throw new Fallo("Primero conecta tu cuenta de Zoom");
        await db.from("mkt_equipo").update({ video: { ...v, proveedor: prov }, google: { ...(p.google ?? {}), meet: prov === "meet" } }).eq("id", p.id);
        return json({ ok: true });
      }
      if (accion === "zoom_desconectar") {
        const c = await cred(p.empresa_id, "zoom:" + p.id), app = await cred(p.empresa_id, "zoom_app");
        if (c && app) await fetch("https://zoom.us/oauth/revoke", { method: "POST", headers: { authorization: "Basic " + btoa(`${app.datos.client_id}:${app.secreto}`), "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: c.datos?.access ?? c.secreto }) }).catch(() => {});
        await db.from("mkt_credenciales").delete().eq("empresa_id", p.empresa_id).eq("herramienta", "zoom:" + p.id);
        await db.from("mkt_equipo").update({ video: { proveedor: v.proveedor === "zoom" ? "meet" : v.proveedor, zoom: { conectado: false } } }).eq("id", p.id);
        return json({ ok: true });
      }
      // zoom_inicio
      const vuelta = String(body.vuelta ?? "");
      if (!VUELTAS.some((r) => r.test(vuelta))) throw new Fallo("Dirección de vuelta no permitida");
      const app = await cred(p.empresa_id, "zoom_app");
      if (!app) throw new Fallo("Un administrador tiene que añadir antes la app de Zoom de la empresa (Calendarios › Configuración › Conexiones)");
      const st = crypto.randomUUID() + crypto.randomUUID().slice(0, 8);
      await db.from("mkt_oauth_estados").insert({ estado: st, empresa_id: p.empresa_id, herramienta: "zoom:" + p.id, user_id: null, vuelta });
      const u = new URL("https://zoom.us/oauth/authorize");
      u.searchParams.set("response_type", "code"); u.searchParams.set("client_id", app.datos.client_id);
      u.searchParams.set("redirect_uri", VUELTA_ZOOM); u.searchParams.set("state", st);
      return json({ url: u.toString() });
    }

    const eid = String(body.empresa ?? "");
    if (!eid) throw new Fallo("Falta la empresa");

    if (accion === "zoom_app_estado") {
      await usuario(req, eid, false);
      const app = await cred(eid, "zoom_app");
      return json({ configurada: !!app, client_id: app?.datos?.client_id ?? null, redirect_uri: VUELTA_ZOOM });
    }

    const id = String(body.id ?? "");
    const { data: g } = await db.from("mkt_grabaciones").select("*").eq("id", id).eq("empresa_id", eid).maybeSingle();
    if (!g) throw new Fallo("No existe esta grabación");

    if (accion === "enlace_video") {
      await usuario(req, eid, false);
      if (!g.video) throw new Fallo("Esta llamada no tiene vídeo");
      const exp = Math.floor(Date.now() / 1000) + 6 * 3600;
      return json({ url: `${YO}?accion=video&id=${g.id}&exp=${exp}&f=${await firmar(`${g.id}.${exp}`)}` });
    }
    if (accion === "recoger_una") {
      await usuario(req, eid, false);
      if (g.estado === "lista") return json({ estado: "lista" });
      if (Date.parse(g.fin ?? "") > Date.now()) throw new Fallo("La llamada aún no ha terminado");
      const { eq, tipos } = await datosEmpresa(eid);
      return json({ estado: await recogerUna(g as Grab, eq, tipos) });
    }
    if (accion === "analizar") {
      await usuario(req, eid, true);
      if (g.estado !== "lista") throw new Fallo("Aún no hay grabación que analizar");
      const { eq, tipos } = await datosEmpresa(eid);
      const r = await procesar(g as Grab, eq, tipos);
      if (!r.ok) throw new Fallo("La IA no pudo analizarla ahora; prueba en un momento");
      return json({ ok: true });
    }
    if (accion === "automatizar") {
      await usuario(req, eid, true);
      if (g.estado !== "lista" || !g.resumen || g.resumen.error) throw new Fallo("Aún no hay análisis de esta llamada");
      const { eq, tipos } = await datosEmpresa(eid);
      const ctx = await etiquetar(g as Grab, eq);
      const tipo = tipos.find((t) => t.id === g.tipo_id) ?? null;
      const equipo = ctx.equipo_ids.map((x) => eq.find((p) => p.id === x)?.nombre).filter(Boolean).join(", ");
      const con = ctx.es_equipo ? "Reunión de equipo" : ctx.cliente?.nombre ?? ctx.persona?.nombre ?? g.titulo ?? "";
      return json({ hechas: await automatizar(db, g, { tipoClave: tipo?.clave ?? null, tipoNombre: tipo?.nombre ?? null, equipo, con }, !!body.forzar) });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    if (!(e instanceof Fallo) && !(e instanceof FalloExt)) console.error(accion, e);
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
