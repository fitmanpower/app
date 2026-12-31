// Conexiones de la app con herramientas externas, todo desde la pantalla Configuración → Conexiones.
//   POST ?accion=probar&h=<herramienta>   (JWT del usuario) comprueba la credencial guardada y actualiza mkt_conexiones
//   POST ?accion=oauth&h=meta|youtube     (JWT de admin, body {vuelta}) devuelve la URL de inicio de sesión de Meta/Google
//   POST ?accion=wa_qr&h=wa_…  QR para vincular un número · POST ?accion=evo_crear {instancia} crea instancia en Evolution
//   POST ?accion=wa_nuevo {nombre?, uso?, equipo_id?} añade un número por QR en un paso (instancia + credencial + QR)
//   GET  /callback                        vuelta de Meta/Google: guarda el token y redirige a la app
// Las credenciales viven en mkt_credenciales (solo service role). Despliegue con verify_jwt = false: la función valida el JWT.
import { edita } from "./permisos.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { pedirOficial } from "./wa-oficial.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const YO = Deno.env.get("SUPABASE_URL")! + "/functions/v1/mkt-conexiones";
const CALLBACK = YO + "/callback"; // dirección de vuelta que se registra en Meta y en Google
const G = "https://graph.facebook.com/v23.0";
const META_APP_ID = "27329286640103038"; // app «GROK BOT» del Business de FitMan Power (se puede cambiar en la app)
const META_SCOPES = ["ads_read", "business_management", "pages_show_list", "pages_read_engagement", "instagram_basic", "instagram_manage_insights", "instagram_manage_comments", "instagram_manage_messages", "pages_manage_metadata"];
const GOOGLE_SCOPES = ["https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/yt-analytics.readonly"];
// Google Sheets (función mkt-metricas): leer los Sheets de métricas y añadir a Finanzas › Ingresos los pagos cobrados en la app. No escribe en nada más.
const SHEETS_SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];
const LIBROS_FMP: Record<string, string> = {
  ceo: "1X5BdV6V7XdGbJXBEY3Hh51n1-UIEcOzfjseKB_ZcQR0", finanzas: "11aIVCmq-SYWeAN4YGfLB9QY3DqXH8ERiLSNgneRvqhI", ventas: "15uDoW6IdBB2nb8GmxsJawlLh5AcRYqXdCtFG4RnnDYs",
};
// calendarlist.readonly: ver sus calendarios para elegir dónde salen las llamadas y cuáles cuentan como ocupado.
// calendar.app.created: crear un calendario propio para la agenda (p. ej. una cuenta compartida por varios closers).
const GCAL_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly", "https://www.googleapis.com/auth/calendar.app.created",
  // gmail.send: mandar los emails de la agenda desde el correo del admin (Conexiones → Emails).
  "https://www.googleapis.com/auth/gmail.send",
  // Grabación automática de las llamadas: activar grabar/transcribir en la sala de Meet, leer la grabación y la transcripción al acabar,
  // y reproducir el vídeo (solo archivos creados por Meet en su Drive) dentro de la app (mkt-grabaciones).
  "https://www.googleapis.com/auth/meetings.space.settings", "https://www.googleapis.com/auth/meetings.space.readonly",
  "https://www.googleapis.com/auth/drive.meet.readonly"];
const VUELTAS = [/^https:\/\/team\.fitmanpower\.com\//, /^https:\/\/fitmanpower-app\.vercel\.app\//, /^http:\/\/localhost:\d+\//];
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });

async function usuario(req: Request, eid: string, admin: boolean) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (admin && m.rol !== "admin")) throw new Error(admin ? "Solo un administrador puede conectar herramientas" : "Sin acceso");
  return data.user.id;
}

async function cred(eid: string, h: string) {
  const { data } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", h).maybeSingle();
  return data as { secreto: string; datos: Record<string, any> } | null;
}
async function ponerCred(eid: string, herr: string, secreto: string, datos: Record<string, unknown>) {
  const { error } = await db.rpc("mkt_credencial_poner", { eid, herr, p_secreto: secreto, p_datos: datos });
  if (error) throw new Error(error.message);
}
async function estado(eid: string, h: string, est: string, detalle: string, cfg: Record<string, unknown> = {}) {
  await db.from("mkt_conexiones").upsert({ empresa_id: eid, herramienta: h, estado: est, detalle, cfg, updated_at: new Date().toISOString() });
}
async function getJ(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  const t = await r.text();
  let j: any = null; try { j = JSON.parse(t); } catch { /* texto */ }
  if (!r.ok || j?.error) throw new Error(j?.error?.message ?? j?.error_description ?? j?.message ?? `${r.status} ${t.slice(0, 160)}`);
  return j;
}

/** Token de acceso de Google vigente (refresca con el refresh_token guardado). */
async function tokenGoogle(eid: string) {
  const c = await cred(eid, "youtube"), app = await cred(eid, "google_app");
  if (!c || !app) throw new Error("YouTube no está conectado");
  const j = await getJ("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: app.datos.client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  return j.access_token as string;
}

// ───── Google Calendar de cada persona del equipo (agenda de Ventas) ─────
async function tokenPersona(eid: string, pid: string): Promise<string | null> {
  const c = await cred(eid, "gcal:" + pid), app = await cred(eid, "google_app");
  if (!c || !app) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: app.datos.client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  return j.access_token ?? null;
}
type Franja = [string, string];
type GoogleCfg = { conectado?: boolean; email?: string | null; calendario?: string; calendario_nombre?: string; conflictos?: string[]; error?: string; meet?: boolean };
type PersonaEq = { id: string; empresa_id: string; nombre: string; zona: string; horario: Record<string, Franja[]>; excepciones: { fecha: string; franjas: Franja[] }[]; google: GoogleCfg; user_id: string | null; gcal_sync?: Record<string, Franja[]> | null; gcal_titulo?: string | null };
/** Color de cada cosa en Google Calendar (colorId de Google, parecido al color de la app). */
/** Igual que ESTADOS_CITA en src/ventas/logica.ts (campo google). */
const COLOR_GOOGLE: Record<string, string> = { disponible: "2", agendada: "9", pendiente_setteo: "6", confirmada: "5", contactada: "3", pendiente_reagenda: "7", cerrada: "10", no_cerrada: "11",
  realizada: "7", en_fup: "5", reserva: "9", devolucion: "11", realizada_no_cualifica: "4", no_cualifica_pre: "1", no_asiste: "8", cancelada: "8", reagendada: "8" };
const ACTIVAS = ["agendada", "pendiente_setteo", "confirmada", "contactada"];
/** Las canceladas salen tachadas en Google Calendar. */
const destachar = (t: string) => t.replace(/\u0336/g, "");
const tachar = (t: string) => [...destachar(t)].map((ch) => (ch === " " ? ch : ch + "\u0336")).join("");
const TITULO_DISPONIBLE = "🟢 Disponible para llamadas";
const fechaZona = (d: Date, zona: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const franjasDia = (p: PersonaEq, fecha: string): Franja[] => {
  const ex = (p.excepciones ?? []).find((e) => e.fecha === fecha);
  if (ex) return ex.franjas ?? [];
  return p.horario?.[String(new Date(fecha + "T12:00:00Z").getUTCDay())] ?? [];
};
const DIAS_DISPONIBLE = 28;
/** Días hacia atrás que se revisan para quitar copias repetidas de «Disponible». */
const DIAS_ATRAS = 7;
/** Calendario de Google donde la app escribe (llamadas y «Disponible») y los que cuentan como ocupado. */
const calDe = (g: GoogleCfg | null | undefined) => g?.calendario || "primary";
const conflictosDe = (g: GoogleCfg | null | undefined) => (g?.conflictos?.length ? g.conflictos : [calDe(g)]);
const eventosDe = (g: GoogleCfg | null | undefined) => `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calDe(g))}/events`;
/** Pone en el Google Calendar de la persona un evento «Disponible para llamadas» por cada franja de su horario
 *  (próximos 28 días). Son eventos «libres» (transparentes): no bloquean la agenda. Solo toca los que creó la app.
 *  Con leer = true, antes mira si la persona movió, alargó, borró o creó eventos «Disponible» en Google desde la última
 *  sincronización y los pasa a la app como cambios de ese día (excepciones). Google manda en esos días. */
async function sincronizarDisponible(p: PersonaEq, leer = false) {
  if (!p.google?.conectado) return { ok: false, motivo: "Google sin conectar" };
  const t = await tokenPersona(p.empresa_id, p.id);
  if (!t) return { ok: false, motivo: "No se pudo usar su Google" };
  const zona = p.zona || "Europe/Madrid";
  const H = { authorization: `Bearer ${t}`, "content-type": "application/json" };
  const BASE = eventosDe(p.google);
  const desde = new Date(), hasta = new Date(Date.now() + (DIAS_DISPONIBLE + 1) * 864e5);
  // Se leen también los últimos días: si solo se pidiera desde «ahora», las franjas de hoy que ya terminaron no saldrían,
  // la app creería que faltan y las volvería a crear en cada sincronización (días pasados llenos de copias).
  const atras = new Date(Date.now() - DIAS_ATRAS * 864e5);
  const todos: any[] = [];
  let pagina = "";
  do {
    const q = new URLSearchParams({ privateExtendedProperty: "fmp=disponible", timeMin: atras.toISOString(), timeMax: hasta.toISOString(), singleEvents: "true", maxResults: "2500" });
    if (pagina) q.set("pageToken", pagina);
    const lj = await (await fetch(`${BASE}?${q}`, { headers: H })).json();
    if (lj.error) return { ok: false, motivo: lj.error.message };
    todos.push(...(lj.items ?? []));
    pagina = lj.nextPageToken ?? "";
  } while (pagina);
  const items: any[] = todos.filter((e: any) => e.start?.dateTime && e.status !== "cancelled");
  // Las fechas que devuelve Google llevan desfase (+01:00): se comparan por la hora local escrita.
  const local = (iso: string) => {
    const d = new Date(iso);
    const o = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
    return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}`;
  };
  const fechas: string[] = [];
  for (let i = 0; i < DIAS_DISPONIBLE; i++) fechas.push(fechaZona(new Date(Date.now() + i * 864e5), zona));
  let cambiados: string[] = [];

  if (leer) {
    // Eventos que la persona creó a mano con «Disponible» en el título: pasan a ser de la app.
    const qm = new URLSearchParams({ q: "Disponible", timeMin: desde.toISOString(), timeMax: hasta.toISOString(), singleEvents: "true", maxResults: "100" });
    const mj = await (await fetch(`${BASE}?${qm}`, { headers: H })).json().catch(() => ({}));
    for (const e of mj.items ?? []) {
      if (!e.start?.dateTime || e.status === "cancelled" || e.extendedProperties?.private?.fmp || !/disponible/i.test(e.summary ?? "")) continue;
      const r = await fetch(`${BASE}/${e.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ transparency: "transparent", extendedProperties: { private: { fmp: "disponible" } } }) });
      if (r.ok) items.push(e);
    }
    // Lo que hay en Google por día, comparado con lo que puso la app la última vez.
    const enGoogle: Record<string, Franja[]> = {};
    for (const e of items) {
      if (!fechas.includes(local(e.start.dateTime).slice(0, 10))) continue; // días pasados: no cuentan
      const a = local(e.start.dateTime), b = local(e.end.dateTime);
      const f = a.slice(0, 10), fin = b.slice(0, 10) === f ? b.slice(11) : "23:59";
      (enGoogle[f] ??= []).push([a.slice(11), fin]);
    }
    const norm = (fr: Franja[] | undefined) => JSON.stringify([...(fr ?? [])].map((x) => [x[0], x[1]]).sort());
    const antes = p.gcal_sync ?? {};
    const hoy = fechas[0];
    // Hoy no se compara (las franjas ya pasadas no salen en Google y parecería que se han borrado).
    cambiados = fechas.filter((f) => f > hoy && f in antes && norm(enGoogle[f]) !== norm(antes[f]));
    if (cambiados.length) {
      const ex = (p.excepciones ?? []).filter((e) => !cambiados.includes(e.fecha) && e.fecha >= hoy);
      for (const f of cambiados) ex.push({ fecha: f, franjas: [...(enGoogle[f] ?? [])].sort((x, y) => x[0].localeCompare(y[0])) });
      ex.sort((x, y) => x.fecha.localeCompare(y.fecha));
      const { error } = await db.from("mkt_equipo").update({ excepciones: ex }).eq("id", p.id);
      if (error) return { ok: false, motivo: error.message };
      p.excepciones = ex;
    }
  }

  // Lo que debería haber (hora local de la persona).
  const quiero: { ini: string; fin: string }[] = [];
  const foto: Record<string, Franja[]> = {};
  for (const f of fechas) {
    foto[f] = franjasDia(p, f);
    for (const [a, b] of foto[f]) quiero.push({ ini: `${f}T${a}`, fin: `${f}T${b}` });
  }
  const titulo = (p.gcal_titulo ?? "").trim() || TITULO_DISPONIBLE;
  const tengo = new Map<string, string>(), resumen = new Map<string, any>();
  let copias = 0;
  for (const e of items) {
    const k = `${local(e.start.dateTime)}|${local(e.end.dateTime)}`;
    if (tengo.has(k)) { // repetido
      const r = await fetch(`${BASE}/${e.id}`, { method: "DELETE", headers: H });
      if (r.ok || r.status === 410) copias++;
      continue;
    }
    tengo.set(k, e.id); resumen.set(e.id, e);
  }
  let creados = 0, borrados = 0;
  const ahora = local(new Date().toISOString());
  for (const w of quiero) {
    const k = `${w.ini}|${w.fin}`;
    if (tengo.has(k)) {
      // Mismo hueco: solo se le cambia el nombre o el color si no coinciden.
      const e = resumen.get(tengo.get(k)!);
      if (e && (e.summary !== titulo || (e.colorId ?? "") !== COLOR_GOOGLE.disponible))
        await fetch(`${BASE}/${e.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ summary: titulo, colorId: COLOR_GOOGLE.disponible }) });
      tengo.delete(k); continue;
    }
    if (w.fin <= ahora) continue; // franja ya terminada: no se crea
    const r = await fetch(BASE, { method: "POST", headers: H, body: JSON.stringify({
      summary: titulo, description: "Lo crea la app de FitManPower con tu horario. Si lo mueves, alargas o borras aquí, la app cambia tu disponibilidad de ese día (tarda unos minutos). No bloquea tu agenda.",
      start: { dateTime: w.ini + ":00", timeZone: zona }, end: { dateTime: w.fin + ":00", timeZone: zona },
      transparency: "transparent", colorId: COLOR_GOOGLE.disponible, reminders: { useDefault: false, overrides: [] }, extendedProperties: { private: { fmp: "disponible" } },
    }) });
    if (r.ok) creados++; else console.error("disponible crear", p.id, (await r.text()).slice(0, 200));
  }
  for (const [k, id] of tengo) {
    if (!fechas.includes(k.slice(0, 10))) continue; // días pasados: se deja el que haya (solo se quitan las copias)
    if (k.slice(0, 10) === fechas[0] && leer) continue; // hoy no se borra lo que haya puesto en Google
    const r = await fetch(`${BASE}/${id}`, { method: "DELETE", headers: H }); if (r.ok || r.status === 410) borrados++;
  }
  await db.from("mkt_equipo").update({ gcal_sync: foto }).eq("id", p.id);
  return { ok: true, creados, borrados, copias, desde_google: cambiados };
}

/** Llamadas de la persona ⇄ su Google Calendar.
 *  App → Google: color según el estado (y las canceladas o no asistidas dejan de ocupar la agenda).
 *  Google → app (con leer): si el closer mueve la llamada en Google, se cambia la hora en la app; si la borra, queda cancelada. */
async function sincronizarCitas(p: PersonaEq, leer: boolean, soloId?: string) {
  const t = await tokenPersona(p.empresa_id, p.id);
  if (!t) return { ok: false, motivo: "No se pudo usar su Google" };
  const H = { authorization: `Bearer ${t}`, "content-type": "application/json" };
  const BASE = eventosDe(p.google);
  let qc = db.from("mkt_citas").select("id,inicio,fin,estado,google_event_id").eq("equipo_id", p.id).not("google_event_id", "is", null);
  qc = soloId ? qc.eq("id", soloId) : qc.gte("fin", new Date(Date.now() - 864e5).toISOString()).lt("inicio", new Date(Date.now() + 60 * 864e5).toISOString());
  const { data: citas } = await qc;
  let movidas = 0, canceladas = 0, coloreadas = 0;
  for (const c of citas ?? []) {
    const r = await fetch(`${BASE}/${c.google_event_id}`, { headers: H });
    if (r.status === 404 || r.status === 410) { if (leer && ACTIVAS.includes(c.estado)) { await db.from("mkt_citas").update({ estado: "cancelada", updated_at: new Date().toISOString() }).eq("id", c.id); canceladas++; } continue; }
    const e = await r.json().catch(() => null);
    if (!e?.id) continue;
    if (e.status === "cancelled") {
      if (leer && ACTIVAS.includes(c.estado)) { await db.from("mkt_citas").update({ estado: "cancelada", updated_at: new Date().toISOString() }).eq("id", c.id); canceladas++; }
      continue;
    }
    let estado = c.estado;
    if (leer && e.start?.dateTime && e.end?.dateTime) {
      const ini = new Date(e.start.dateTime).toISOString(), fin = new Date(e.end.dateTime).toISOString();
      if (Date.parse(ini) !== Date.parse(c.inicio) || Date.parse(fin) !== Date.parse(c.fin)) {
        await db.from("mkt_citas").update({ inicio: ini, fin, updated_at: new Date().toISOString() }).eq("id", c.id);
        movidas++;
      }
    }
    const color = COLOR_GOOGLE[estado] ?? COLOR_GOOGLE.agendada;
    const transp = ACTIVAS.includes(estado) || ["realizada", "en_fup", "reserva", "cerrada", "no_cerrada", "devolucion", "realizada_no_cualifica"].includes(estado) ? "opaque" : "transparent";
    const titulo = estado === "cancelada" ? tachar(e.summary ?? "Llamada") : destachar(e.summary ?? "");
    // Cancelada: el dueño del calendario sale como «rechazado» (Google la enseña así, sin borrarla); si se reactiva, vuelve a aceptada.
    const yo = (e.organizer?.email ?? "").toLowerCase();
    const mia = (e.attendees ?? []).find((a: any) => a.self || (yo && (a.email ?? "").toLowerCase() === yo));
    const resp = estado === "cancelada" ? "declined" : "accepted";
    const cambiaResp = estado === "cancelada" ? mia?.responseStatus !== "declined" : mia?.responseStatus === "declined";
    const invitados = !cambiaResp ? null
      : mia ? (e.attendees ?? []).map((a: any) => (a === mia ? { ...a, responseStatus: resp } : a))
      : yo ? [...(e.attendees ?? []), { email: yo, organizer: true, responseStatus: resp }] : null;
    if ((e.colorId ?? "") !== color || (e.transparency ?? "opaque") !== transp || (e.summary ?? "") !== titulo || invitados) {
      const u = await fetch(`${BASE}/${e.id}?sendUpdates=none`, { method: "PATCH", headers: H, body: JSON.stringify({ colorId: color, transparency: transp, ...(titulo ? { summary: titulo } : {}), ...(invitados ? { attendees: invitados } : {}) }) });
      if (u.ok) coloreadas++;
    }
  }
  return { ok: true, movidas, canceladas, coloreadas };
}

// ───── Avisos al instante de Google (push): cada cambio en el calendario del closer llama a ?accion=gcal_aviso ─────
type Aviso = { id: string; token: string; resource_id: string; cal: string; expira: number; ultimo?: number };
/** Abre (o renueva antes de que caduque, máx. 7 días) el canal de avisos de Google para el calendario de esa persona. */
async function vigilar(p: PersonaEq & { gcal_aviso?: Aviso | null }) {
  const a = p.gcal_aviso, cal = calDe(p.google);
  if (a && a.cal === cal && a.expira > Date.now() + 864e5) return { ok: true, sigue: true };
  const t = await tokenPersona(p.empresa_id, p.id);
  if (!t) return { ok: false, motivo: "No se pudo usar su Google" };
  const H = { authorization: `Bearer ${t}`, "content-type": "application/json" };
  if (a?.id && a.resource_id) await fetch("https://www.googleapis.com/calendar/v3/channels/stop", { method: "POST", headers: H, body: JSON.stringify({ id: a.id, resourceId: a.resource_id }) }).catch(() => {});
  const nuevo = { id: crypto.randomUUID(), token: crypto.randomUUID().replace(/-/g, "") };
  const r = await fetch(`${eventosDe(p.google)}/watch`, { method: "POST", headers: H,
    body: JSON.stringify({ id: nuevo.id, type: "web_hook", address: `${YO}?accion=gcal_aviso`, token: nuevo.token, params: { ttl: "604800" } }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.resourceId) { console.error("watch google", r.status, JSON.stringify(j).slice(0, 300)); return { ok: false, motivo: j.error?.message ?? `Google ${r.status}` }; }
  const aviso: Aviso = { ...nuevo, resource_id: j.resourceId, cal, expira: Number(j.expiration) || Date.now() + 6 * 864e5 };
  const { error } = await db.from("mkt_equipo").update({ gcal_aviso: aviso }).eq("id", p.id);
  if (error) { // sin dónde guardarlo (falta la columna gcal_aviso): se cierra para no dejar canales sueltos
    await fetch("https://www.googleapis.com/calendar/v3/channels/stop", { method: "POST", headers: H, body: JSON.stringify({ id: aviso.id, resourceId: aviso.resource_id }) }).catch(() => {});
    return { ok: false, motivo: error.message };
  }
  return { ok: true, nuevo: true };
}

// Comprobación de cada herramienta: devuelve el texto que se enseña en la tarjeta.

// ───── WhatsApp: cada número es una credencial «wa_xxxxxxxx» (modo api = WhatsApp oficial de Meta, modo qr = Whapi.Cloud,
//       modo evo = una instancia de nuestro propio servidor Evolution API, credencial «evolution»: secreto = API key global, datos.url) ─────
const WHAPI = "https://gate.whapi.cloud";
async function evoServidor(eid: string) {
  const c = await cred(eid, "evolution");
  if (!c?.secreto || !c.datos?.url) throw new Error("Conecta primero el servidor propio (Evolution) arriba");
  return { url: String(c.datos.url).replace(/\/+$/, ""), key: c.secreto };
}
async function evo(eid: string, ruta: string, init: RequestInit = {}) {
  const s = await evoServidor(eid);
  const r = await fetch(s.url + ruta, { ...init, headers: { apikey: s.key, "content-type": "application/json", ...(init.headers ?? {}) } });
  const t = await r.text();
  let j: any = null; try { j = JSON.parse(t); } catch { /* texto */ }
  if (r.status === 401 || r.status === 403) throw new Error("La API key del servidor Evolution no es válida");
  if (!r.ok) throw new Error(`Evolution ${r.status}: ${String(j?.response?.message ?? j?.message ?? t).slice(0, 200)}`);
  return j;
}
/** Dirección a la que el servidor Evolution debe mandar los mensajes (lleva el token de la empresa; se crea la primera vez). */
async function evoWebhookUrl(eid: string) {
  const c = await cred(eid, "evolution");
  if (!c) return null;
  let tk = String(c.datos?.webhook_token ?? "");
  if (tk.length < 20) {
    tk = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    await db.from("mkt_credenciales").update({ datos: { ...c.datos, webhook_token: tk } }).eq("empresa_id", eid).eq("herramienta", "evolution");
  }
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/mkt-wa-webhook?e=${eid}&k=${tk}`;
}
/** Que la instancia avise a la app de cada mensaje (mkt-wa-webhook). Si ya avisa a otra dirección, no se toca (p. ej. las altas de Hotmart):
 *  entonces los mensajes llegan por el webhook GLOBAL del servidor (WEBHOOK_GLOBAL_URL = la dirección de evoWebhookUrl). */
async function evoWebhook(eid: string, inst: string): Promise<{ ok: boolean; motivo?: string; global?: boolean }> {
  const url = await evoWebhookUrl(eid);
  if (!url) return { ok: false, motivo: "Sin servidor" };
  const i = encodeURIComponent(inst);
  const ya = await evo(eid, `/webhook/find/${i}`).catch(() => null);
  const actual = String(ya?.url ?? ya?.webhook?.url ?? "");
  if (actual === url && (ya?.enabled ?? ya?.webhook?.enabled)) return { ok: true };
  if (actual && (ya?.enabled ?? ya?.webhook?.enabled) && !actual.includes("/mkt-wa-webhook")) {
    let host = actual; try { host = new URL(actual).host; } catch { /* tal cual */ }
    return { ok: false, global: true, motivo: `su webhook es de otra herramienta (${host}); los mensajes llegan por el webhook global del servidor` };
  }
  await evo(eid, `/webhook/set/${i}`, { method: "POST", body: JSON.stringify({ webhook: { enabled: true, url, byEvents: false, base64: false, events: ["MESSAGES_UPSERT"] } }) });
  return { ok: true };
}
/** Instancias del servidor Evolution con su número y estado (open = vinculada). */
async function evoInstancias(eid: string) {
  const j = await evo(eid, "/instance/fetchInstances");
  return (Array.isArray(j) ? j : []).map((x: any) => {
    const i = x.instance ?? x; // v1 envuelve en {instance}, v2 no
    return { nombre: String(i.name ?? i.instanceName ?? ""), numero: String(i.ownerJid ?? i.owner ?? i.number ?? "").split("@")[0].replace(/\D/g, ""),
      perfil: String(i.profileName ?? ""), estado: String(i.connectionStatus ?? i.status ?? "") };
  }).filter((x: any) => x.nombre);
}
/** Datos visibles en la app (sin el token): se copian a mkt_conexiones.cfg. */
const waPublico = (d: Record<string, any>) => ({ nombre: d.nombre ?? "", numero: d.numero ?? "", modo: d.modo === "api" || d.modo === "evo" ? d.modo : "qr", instancia: d.instancia ?? "", equipo_id: d.equipo_id || null,
  principal: !!d.principal, phone_number_id: d.phone_number_id ?? "", waba_id: d.waba_id ?? "", plantilla: d.plantilla ?? "", idioma: d.idioma ?? "es" });
async function probarWhatsapp(eid: string, c: { secreto: string; datos: Record<string, any>; herramienta?: string }) {
  const d = c.datos ?? {};
  if (d.modo === "evo") {
    if (!d.instancia) throw new Error("Falta elegir la instancia del servidor");
    const i = (await evoInstancias(eid)).find((x) => x.nombre === d.instancia);
    if (!i) throw new Error(`La instancia «${d.instancia}» ya no existe en el servidor`);
    if (i.estado !== "open") return { detalle: "Falta escanear el código QR con el WhatsApp de ese número", cfg: { ...waPublico(d), conectado: false, qr: true } };
    // Recién vinculado: el teléfono (y el nombre, si no tenía) salen del propio WhatsApp.
    if ((!d.numero && i.numero) || ((!d.nombre || d.nombre_auto) && i.perfil)) {
      if (!d.numero && i.numero) d.numero = "+" + i.numero;
      if ((!d.nombre || d.nombre_auto) && i.perfil) { d.nombre = i.perfil; delete d.nombre_auto; }
      await db.from("mkt_credenciales").update({ datos: d, updated_at: new Date().toISOString() }).eq("empresa_id", eid).eq("herramienta", c.herramienta ?? "").then(() => {}, () => {});
    }
    const w = await evoWebhook(eid, i.nombre).catch((e) => ({ ok: false, motivo: String((e as Error).message ?? e) }));
    return { detalle: `Servidor propio · ${i.numero ? "+" + i.numero : i.nombre}${i.perfil ? ` (${i.perfil})` : ""}${w.ok ? " · mensajes en Conversaciones" : (w as { global?: boolean }).global ? " · mensajes por el webhook global" : ` · sin mensajes en la app: ${w.motivo}`}`, cfg: { ...waPublico(d), conectado: true, bandeja: w.ok } };
  }
  if (d.modo === "api") {
    // Lo comprueba (solo con consultas) y lo activa mkt-wa-oficial: token, cuenta que paga, número y que no llegue a la cuenta de Funnelchat.
    const r = await pedirOficial(db, "comprobar", { eid, numero: c.herramienta });
    if (!r.ok) throw new Error(r.error);
    return { detalle: [r.detalle, ...r.avisos].join(" · "), cfg: { ...waPublico(d), conectado: true, recibe: r.recibe } };
  }
  const r = await fetch(`${WHAPI}/health?wakeup=true`, { headers: { authorization: `Bearer ${c.secreto}` } });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error("El token de Whapi no es válido");
  const st = String(j?.status?.text ?? j?.status ?? "").toUpperCase();
  if (st !== "AUTH") return { detalle: "Falta escanear el código QR con el WhatsApp de ese número", cfg: { ...waPublico(d), conectado: false, qr: true } };
  const tel = String(j?.user?.id ?? "").replace(/\D/g, "");
  return { detalle: `Vinculado por QR${tel ? ` · +${tel}` : ""}${j?.user?.name ? ` (${j.user.name})` : ""}`, cfg: { ...waPublico(d), conectado: true } };
}

const PROBAR: Record<string, (eid: string, c: { secreto: string; datos: Record<string, any> }) => Promise<{ detalle: string; cfg?: Record<string, unknown> }>> = {
  async meta(_eid, c) {
    const me = await getJ(`${G}/me?fields=id,name&access_token=${encodeURIComponent(c.secreto)}`);
    const ads = await getJ(`${G}/me/adaccounts?fields=id,name&limit=50&access_token=${encodeURIComponent(c.secreto)}`).catch(() => ({ data: [] }));
    const pags = await getJ(`${G}/me/accounts?fields=id,name,instagram_business_account{username}&limit=50&access_token=${encodeURIComponent(c.secreto)}`).catch(() => ({ data: [] }));
    const igs = (pags.data ?? []).map((p: any) => p.instagram_business_account?.username).filter(Boolean);
    return {
      detalle: `Conectado como ${me.name} · ${ads.data?.length ?? 0} cuentas publicitarias · Instagram: ${igs.length ? igs.map((x: string) => "@" + x).join(", ") : "ninguna"}`,
      cfg: { cuentas_ads: (ads.data ?? []).map((a: any) => ({ id: a.id, nombre: a.name })), instagram: igs },
    };
  },
  async meta_app(_eid, c) {
    await getJ(`${G}/oauth/access_token?client_id=${encodeURIComponent(c.datos.app_id)}&client_secret=${encodeURIComponent(c.secreto)}&grant_type=client_credentials`);
    return { detalle: `App de Meta ${c.datos.app_id} lista para iniciar sesión` };
  },
  async sheets(eid, c) {
    const app = await cred(eid, "google_app");
    if (!app) throw new Error("Falta la app de Google");
    const tk = await getJ("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: app.datos.client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
    });
    const { data: cx } = await db.from("mkt_conexiones").select("cfg").eq("empresa_id", eid).eq("herramienta", "sheets").maybeSingle();
    const libros = { ...LIBROS_FMP, ...((cx?.cfg as any)?.libros ?? {}) } as Record<string, string>;
    const nombres: string[] = [];
    for (const id of Object.values(libros)) {
      const j = await getJ(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=properties.title`, { headers: { authorization: `Bearer ${tk.access_token}` } });
      nombres.push(j.properties?.title ?? id);
    }
    // Primera lectura de las métricas al momento (luego, cada hora).
    const k = (await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle()).data?.valor;
    if (k) {
      const p = fetch(Deno.env.get("SUPABASE_URL")! + `/functions/v1/mkt-metricas?accion=sync&empresa=${eid}`, { method: "POST", headers: { "x-sync-key": k } }).catch(() => {});
      (globalThis as any).EdgeRuntime?.waitUntil?.(p);
    }
    const escribir = String(tk.scope ?? "").split(" ").includes(SHEETS_SCOPES[0]);
    return { detalle: `Lee ${nombres.join(" · ")} cada hora${escribir ? " y apunta los pagos en Finanzas" : " (solo lectura)"}`, cfg: { ...((cx?.cfg as object) ?? {}), libros, escribir } };
  },
  async google_app(_eid, c) { return { detalle: `App de Google ${String(c.datos.client_id).slice(0, 14)}… guardada` }; },
  async youtube(eid) {
    const t = await tokenGoogle(eid);
    const j = await getJ("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true", { headers: { authorization: `Bearer ${t}` } });
    const ch = j.items?.[0];
    if (!ch) throw new Error("La cuenta de Google no tiene canal de YouTube");
    return { detalle: `Canal ${ch.snippet.title} · ${Number(ch.statistics.subscriberCount).toLocaleString("es-ES")} suscriptores`, cfg: { canal: ch.id } };
  },
  // Las IAs se comprueban con una petición mínima de verdad: una clave puede ser válida y no tener saldo o cupo.
  async gemini(_eid, c) {
    const H = { "x-goog-api-key": c.secreto, "content-type": "application/json" };
    const j = await getJ("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", { headers: H });
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent", { method: "POST", headers: H,
      body: JSON.stringify({ contents: [{ parts: [{ text: "Responde: ok" }] }], generationConfig: { maxOutputTokens: 200 } }) });
    const t = r.ok ? "" : await r.text();
    if (r.status === 429) throw new Error(/free.?tier/i.test(t) ? "La clave vale, pero está en el plan gratuito y ha gastado su cupo. Activa la facturación en Google AI Studio." : "La clave vale, pero ha llegado a su límite de uso. Prueba en un rato.");
    return { detalle: `Clave válida · ${j.models?.length ?? 0} modelos disponibles` };
  },
  async anthropic(_eid, c) {
    await getJ("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": c.secreto, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 300, output_config: { effort: "low" }, messages: [{ role: "user", content: "Responde: ok" }] }) })
      .catch((e) => { throw /credit balance/i.test(e.message) ? new Error("La clave vale, pero la cuenta no tiene saldo. Añádelo en la consola de Claude › Billing.") : e; });
    return { detalle: "Clave válida y con saldo" };
  },
  async groq(_eid, c) {
    const j = await getJ("https://api.groq.com/openai/v1/models", { headers: { authorization: `Bearer ${c.secreto}` } });
    if (!(j.data ?? []).some((m: any) => /^whisper-large-v3/.test(m.id))) throw new Error("La clave vale, pero no tiene activados los modelos de voz (whisper-large-v3).");
    return { detalle: `Clave válida · ${j.data.length} modelos disponibles` };
  },
  async sendflow(_eid, c) {
    const r = await fetch("https://sendflow.pro/sendapi/releases", { headers: { Authorization: `Bearer ${c.secreto}`, Accept: "application/json" } });
    const j = await r.json().catch(() => null);
    if (j?.code === "rate-limit-exceeded") throw new Error("Sendflow pide esperar un minuto; vuelve a pulsar Comprobar");
    if (!r.ok) throw new Error(`Sendflow ${r.status}: ${j?.message ?? "clave no válida"}`);
    const lista = (Array.isArray(j) ? j : j?.data ?? []).map((x: any) => ({ id: x.id, name: x.name, archived: !!x.archived, slug: x.slug ?? null }));
    return { detalle: `${lista.length} campañas · los datos de cada edición se leen solos cada hora`, cfg: { campanas: lista, at: new Date().toISOString() } };
  },
  async evolution(eid, c) {
    if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w.-]+)*\/?$/i.test(String(c.datos?.url ?? ""))) throw new Error("La dirección debe ser https://… (por ejemplo https://wa.fitmanpower.com o https://chat.fitmanpower.com/evolution)");
    const l = await evoInstancias(eid);
    const ok = l.filter((x) => x.estado === "open").length;
    // Con una API key nueva se rehace el token del webhook: se vuelve a apuntar cada número que ya usa la app.
    const { data: nums } = await db.from("mkt_credenciales").select("datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
    for (const n of nums ?? []) if (n.datos?.modo === "evo" && l.some((x) => x.nombre === n.datos.instancia)) await evoWebhook(eid, n.datos.instancia).catch(() => {});
    return { detalle: `Servidor propio conectado · ${l.length} número${l.length === 1 ? "" : "s"} (${ok} vinculado${ok === 1 ? "" : "s"})`,
      cfg: { url: c.datos.url, instancias: l, webhook_global: await evoWebhookUrl(eid), at: new Date().toISOString() } };
  },
  async slack(_eid, c) {
    if (!/^https:\/\/hooks\.slack\.com\/services\//.test(c.secreto)) throw new Error("La dirección debe empezar por https://hooks.slack.com/services/");
    const r = await fetch(c.secreto, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "✅ La app de FitManPower ya puede avisar en este canal (agendas y llamadas)." }) });
    if (!r.ok) throw new Error(`Slack respondió ${r.status}: ${(await r.text()).slice(0, 120)}`);
    return { detalle: "Avisos de agendas activos (mensaje de prueba enviado al canal)" };
  },
  async resend(_eid, c) {
    if (!/^re_/.test(c.secreto)) throw new Error("La API key de Resend empieza por re_");
    const r = await fetch("https://api.resend.com/domains", { headers: { authorization: `Bearer ${c.secreto}` } });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 || r.status === 403) {
      // Una clave «solo envío» no puede listar dominios: es válida igualmente.
      if (String(j?.message ?? "").toLowerCase().includes("restricted")) return { detalle: `Clave de envío guardada · remitente ${c.datos.from ?? "sin poner"}` };
      throw new Error(j?.message ?? "Clave no válida");
    }
    const doms = (j.data ?? []) as { name: string; status: string }[];
    const ok = doms.filter((d) => d.status === "verified").map((d) => d.name);
    if (!ok.length) throw new Error(doms.length ? `El dominio ${doms[0].name} aún no está verificado (${doms[0].status}). Revisa los DNS en Hostinger y pulsa Verify en Resend.` : "Añade y verifica fitmanpower.com en Resend → Domains");
    const dom = String(c.datos.from ?? "").match(/@([^>\s]+)/)?.[1];
    if (dom && !ok.includes(dom)) throw new Error(`El remitente usa ${dom}, pero el dominio verificado es ${ok.join(", ")}`);
    return { detalle: `Dominio ${ok.join(", ")} verificado · remitente ${c.datos.from ?? "sin poner"}` };
  },
  async ghl(_eid, c) {
    if (!c.datos.location_id) throw new Error("Falta el Location ID");
    const j = await getJ(`https://services.leadconnectorhq.com/locations/${encodeURIComponent(c.datos.location_id)}`, {
      headers: { authorization: `Bearer ${c.secreto}`, version: "2021-07-28", accept: "application/json" },
    });
    return { detalle: `Cuenta ${j.location?.name ?? c.datos.location_id}` };
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const accion = url.searchParams.get("accion"), h = url.searchParams.get("h") ?? "";

  // Vuelta de Meta / Google tras iniciar sesión.
  if (accion === "callback" || url.pathname.endsWith("/callback")) {
    const st = url.searchParams.get("state") ?? "", code = url.searchParams.get("code");
    const { data: e } = await db.from("mkt_oauth_estados").select("*").eq("estado", st).maybeSingle();
    if (!e) return new Response("Enlace caducado. Vuelve a pulsar Conectar en la app.", { status: 400 });
    await db.from("mkt_oauth_estados").delete().eq("estado", st);
    const volver = (q: string) => Response.redirect(e.vuelta + (e.vuelta.includes("?") ? "&" : "?") + q, 302);
    if (!code || Date.now() - Date.parse(e.created_at) > 15 * 60e3) return volver(`error=${encodeURIComponent(url.searchParams.get("error_description") ?? "Cancelado o caducado")}`);
    try {
      if (e.herramienta === "meta") {
        const app = await cred(e.empresa_id, "meta_app");
        if (!app) throw new Error("Falta la app de Meta");
        const corto = await getJ(`${G}/oauth/access_token?client_id=${app.datos.app_id}&redirect_uri=${encodeURIComponent(CALLBACK)}&client_secret=${encodeURIComponent(app.secreto)}&code=${encodeURIComponent(code)}`);
        const largo = await getJ(`${G}/oauth/access_token?grant_type=fb_exchange_token&client_id=${app.datos.app_id}&client_secret=${encodeURIComponent(app.secreto)}&fb_exchange_token=${encodeURIComponent(corto.access_token)}`);
        const caduca = largo.expires_in ? new Date(Date.now() + largo.expires_in * 1000).toISOString() : null;
        await ponerCred(e.empresa_id, "meta", largo.access_token, { caduca, por: e.user_id });
      } else if (String(e.herramienta).startsWith("gcal:")) {
        // Google Calendar de un closer (agenda de Ventas).
        const app = await cred(e.empresa_id, "google_app");
        if (!app) throw new Error("Falta la app de Google");
        const j = await getJ("https://oauth2.googleapis.com/token", {
          method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: app.datos.client_id, client_secret: app.secreto, code, redirect_uri: CALLBACK, grant_type: "authorization_code" }),
        });
        if (!j.refresh_token) throw new Error("Google no devolvió permiso permanente: quita el acceso de la app en tu cuenta de Google y vuelve a conectar");
        if (!String(j.scope ?? "").includes("calendar.events")) throw new Error("Hay que marcar la casilla de permiso del calendario");
        let email: string | null = null;
        try { email = JSON.parse(atob(String(j.id_token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? null; } catch { /* sin email */ }
        const pid = String(e.herramienta).slice(5);
        await ponerCred(e.empresa_id, e.herramienta, j.refresh_token, { email });
        // Si vuelve a conectar la misma cuenta, se mantienen el calendario elegido y los de conflictos.
        const { data: antes } = await db.from("mkt_equipo").select("google").eq("id", pid).maybeSingle();
        const g0 = (antes?.google ?? {}) as GoogleCfg;
        const mismo = g0.email && email && g0.email.toLowerCase() === email.toLowerCase();
        await db.from("mkt_equipo").update({ google: mismo ? { ...g0, conectado: true, email, error: undefined } : { conectado: true, email } }).eq("id", pid);
        const { data: per } = await db.from("mkt_equipo").select("*").eq("id", pid).maybeSingle();
        if (per) await sincronizarDisponible(per as PersonaEq).catch((err) => console.error("disponible", err));
        return volver("conectado=1");
      } else {
        const app = await cred(e.empresa_id, "google_app");
        if (!app) throw new Error("Falta la app de Google");
        const j = await getJ("https://oauth2.googleapis.com/token", {
          method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: app.datos.client_id, client_secret: app.secreto, code, redirect_uri: CALLBACK, grant_type: "authorization_code" }),
        });
        if (!j.refresh_token) throw new Error("Google no devolvió permiso permanente: quita el acceso de la app en tu cuenta de Google y vuelve a conectar");
        if (e.herramienta === "sheets" && !String(j.scope ?? "").includes("spreadsheets")) throw new Error("Hay que marcar la casilla de permiso para ver y editar tus hojas de cálculo");
        await ponerCred(e.empresa_id, e.herramienta === "sheets" ? "sheets" : "youtube", j.refresh_token, { por: e.user_id });
      }
      const c = (await cred(e.empresa_id, e.herramienta))!;
      const r = await PROBAR[e.herramienta](e.empresa_id, c);
      await estado(e.empresa_id, e.herramienta, "ok", r.detalle, r.cfg);
      return volver(`conectado=${e.herramienta}`);
    } catch (err) {
      await estado(e.empresa_id, e.herramienta, "error", String((err as Error).message ?? err).slice(0, 300));
      return volver(`error=${encodeURIComponent(String((err as Error).message ?? err).slice(0, 200))}`);
    }
  }

  // Google avisa de que algo cambió en el calendario de un closer → se leen sus cambios al momento.
  if (accion === "gcal_aviso") {
    const cid = req.headers.get("x-goog-channel-id") ?? "", tk = req.headers.get("x-goog-channel-token") ?? "";
    if (!cid || req.headers.get("x-goog-resource-state") === "sync") return new Response("ok");
    const { data: p } = await db.from("mkt_equipo").select("*").eq("gcal_aviso->>id", cid).maybeSingle();
    if (!p || !tk || p.gcal_aviso?.token !== tk) return new Response("ok");
    // Varios avisos seguidos (incluidos los de nuestros propios cambios) → una sola lectura cada 15 s.
    if ((p.gcal_aviso.ultimo ?? 0) > Date.now() - 15e3) return new Response("ok");
    await db.from("mkt_equipo").update({ gcal_aviso: { ...p.gcal_aviso, ultimo: Date.now() } }).eq("id", p.id);
    const trabajo = (async () => {
      await new Promise((r) => setTimeout(r, 2000)); // deja que Google termine de guardar el cambio
      await sincronizarCitas(p as PersonaEq, true).catch((e) => console.error("aviso citas", e));
      await sincronizarDisponible(p as PersonaEq, true).catch((e) => console.error("aviso disponible", e));
    })();
    // @ts-ignore EdgeRuntime existe en Supabase
    if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(trabajo); else await trabajo;
    return new Response("ok");
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* sin cuerpo */ }

  // Conectar el Google Calendar de un closer con su enlace personal (no necesita cuenta en la app).
  if (accion === "gcal_estado" || accion === "gcal_inicio") {
    const tk = String(body.token ?? "");
    if (!/^[0-9a-f-]{36}$/.test(tk)) return json({ error: "Enlace no válido" }, 400);
    const { data: p } = await db.from("mkt_equipo").select("id,empresa_id,nombre,google").eq("token_google", tk).maybeSingle();
    if (!p) return json({ error: "Este enlace ya no es válido. Pide uno nuevo." }, 404);
    if (accion === "gcal_estado") return json({ nombre: p.nombre, conectado: !!p.google?.conectado, email: p.google?.email ?? null, error: p.google?.error ?? null, meet: p.google?.meet !== false });
    const vuelta = String(body.vuelta ?? "");
    if (!VUELTAS.some((r) => r.test(vuelta))) return json({ error: "Dirección de vuelta no permitida" }, 400);
    const app = await cred(p.empresa_id, "google_app");
    if (!app) return json({ error: "Falta conectar la app de Google de la empresa (Calendarios › Configuración › Conexiones)" }, 400);
    const st = crypto.randomUUID() + crypto.randomUUID().slice(0, 8);
    await db.from("mkt_oauth_estados").insert({ estado: st, empresa_id: p.empresa_id, herramienta: "gcal:" + p.id, user_id: null, vuelta });
    const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    u.searchParams.set("client_id", app.datos.client_id); u.searchParams.set("redirect_uri", CALLBACK);
    u.searchParams.set("state", st); u.searchParams.set("scope", GCAL_SCOPES.join(" ")); u.searchParams.set("response_type", "code");
    u.searchParams.set("access_type", "offline"); u.searchParams.set("prompt", "consent"); u.searchParams.set("include_granted_scopes", "false");
    return json({ url: u.toString() });
  }

  // Desconectar su Google (como «Quitar cuenta» en GHL): borra sus «Disponible», deja de vigilar, revoca el permiso y olvida la cuenta.
  if (accion === "gcal_desconectar") {
    const tk = String(body.token ?? "");
    if (!/^[0-9a-f-]{36}$/.test(tk)) return json({ error: "Enlace no válido" }, 400);
    const { data: p } = await db.from("mkt_equipo").select("*").eq("token_google", tk).maybeSingle();
    if (!p) return json({ error: "Este enlace ya no es válido. Pide uno nuevo." }, 404);
    const g = (p.google ?? {}) as GoogleCfg;
    const t = await tokenPersona(p.empresa_id, p.id).catch(() => null);
    if (t) {
      const H = { authorization: `Bearer ${t}`, "content-type": "application/json" };
      const base = eventosDe(g);
      const q = new URLSearchParams({ privateExtendedProperty: "fmp=disponible", timeMin: new Date().toISOString(), singleEvents: "true", maxResults: "250" });
      const lj = await (await fetch(`${base}?${q}`, { headers: H })).json().catch(() => ({}));
      for (const e of lj.items ?? []) await fetch(`${base}/${e.id}`, { method: "DELETE", headers: H }).catch(() => {});
      const a = p.gcal_aviso as { id?: string; resource_id?: string } | null;
      if (a?.id && a.resource_id) await fetch("https://www.googleapis.com/calendar/v3/channels/stop", { method: "POST", headers: H, body: JSON.stringify({ id: a.id, resourceId: a.resource_id }) }).catch(() => {});
    }
    const c = await cred(p.empresa_id, "gcal:" + p.id);
    if (c?.secreto) await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: c.secreto }) }).catch(() => {});
    await db.from("mkt_credenciales").delete().eq("empresa_id", p.empresa_id).eq("herramienta", "gcal:" + p.id);
    await db.from("mkt_equipo").update({ google: { conectado: false, ...(g.meet === false ? { meet: false } : {}) }, gcal_aviso: null, gcal_sync: null }).eq("id", p.id);
    return json({ ok: true });
  }

  // Elegir calendarios de Google (con el enlace personal o desde la app): dónde salen las llamadas, cuáles son de conflictos,
  // y crear un calendario nuevo para la agenda (útil si varios closers comparten la misma cuenta de Google).
  if (accion === "gcal_calendarios" || accion === "gcal_guardar" || accion === "gcal_crear") {
    const tk = String(body.token ?? "");
    if (!/^[0-9a-f-]{36}$/.test(tk)) return json({ error: "Enlace no válido" }, 400);
    const { data: p } = await db.from("mkt_equipo").select("*").eq("token_google", tk).maybeSingle();
    if (!p) return json({ error: "Este enlace ya no es válido. Pide uno nuevo." }, 404);
    const g = (p.google ?? {}) as GoogleCfg;
    if (!g.conectado) return json({ error: "Primero conecta Google Calendar" }, 400);
    const t = await tokenPersona(p.empresa_id, p.id);
    if (!t) return json({ error: "No se pudo usar tu Google: vuelve a conectarlo", reconectar: true }, 400);
    const H = { authorization: `Bearer ${t}`, "content-type": "application/json" };
    const lista = async () => {
      const r = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250", { headers: H });
      const j = await r.json().catch(() => ({}));
      if (r.status === 403 || j.error?.status === "PERMISSION_DENIED") return null; // conectado antes de pedir este permiso
      return ((j.items ?? []) as any[]).map((c) => ({ id: c.id as string, nombre: (c.summaryOverride || c.summary || c.id) as string, principal: !!c.primary,
        escribir: ["owner", "writer"].includes(c.accessRole), color: c.backgroundColor ?? null }));
    };

    if (accion === "gcal_crear") {
      const nombre = String(body.nombre ?? "").trim().slice(0, 100) || `Llamadas FitManPower · ${p.nombre}`;
      const r = await fetch("https://www.googleapis.com/calendar/v3/calendars", { method: "POST", headers: H, body: JSON.stringify({ summary: nombre, timeZone: p.zona || "Europe/Madrid", description: "Llamadas de la agenda de FitManPower" }) });
      const j = await r.json().catch(() => ({}));
      if (!j.id) return r.status === 403 ? json({ error: "Falta un permiso de Google: vuelve a conectar Google y acepta todas las casillas", reconectar: true }, 400) : json({ error: j.error?.message ?? "Google no dejó crear el calendario" }, 400);
      body.calendario = j.id;
      // El calendario nuevo pasa a ser el de las llamadas y cuenta como ocupado (además de los que ya hubiera).
      body.conflictos = [...(body.conflictos ?? conflictosDe(g)), j.id];
      body.nombre_cal = nombre;
    }
    if (accion === "gcal_guardar" || accion === "gcal_crear") {
      const cals = (await lista()) ?? [];
      let cal = String(body.calendario ?? "primary");
      if (cal === cals.find((c) => c.principal)?.id) cal = "primary";
      if (cal !== "primary" && cals.length && !cals.some((c) => c.id === cal && c.escribir) && accion !== "gcal_crear") return json({ error: "En ese calendario no puedes crear eventos" }, 400);
      const confl = [...new Set(((body.conflictos ?? []) as unknown[]).map(String).filter(Boolean))].slice(0, 20);
      if (!confl.length) confl.push(cal);
      const nombreCal = body.nombre_cal ?? cals.find((c) => c.id === cal)?.nombre ?? cal;
      const nuevo: GoogleCfg = { ...g, calendario: cal === "primary" ? undefined : cal, calendario_nombre: cal === "primary" ? undefined : nombreCal, conflictos: confl,
        meet: typeof body.meet === "boolean" ? body.meet : g.meet };
      const cambia = calDe(g) !== calDe(nuevo);
      if (cambia) {
        // Se quitan los «Disponible» del calendario anterior y las llamadas futuras se mueven al nuevo.
        const viejo = eventosDe(g);
        const q = new URLSearchParams({ privateExtendedProperty: "fmp=disponible", timeMin: new Date().toISOString(), singleEvents: "true", maxResults: "250" });
        const lj = await (await fetch(`${viejo}?${q}`, { headers: H })).json().catch(() => ({}));
        for (const e of lj.items ?? []) await fetch(`${viejo}/${e.id}`, { method: "DELETE", headers: H });
        const { data: citas } = await db.from("mkt_citas").select("id,google_event_id").eq("equipo_id", p.id).not("google_event_id", "is", null).gte("fin", new Date().toISOString());
        for (const c of citas ?? []) await fetch(`${viejo}/${c.google_event_id}/move?destination=${encodeURIComponent(calDe(nuevo))}&sendUpdates=none`, { method: "POST", headers: H }).catch(() => {});
      }
      await db.from("mkt_equipo").update({ google: nuevo, ...(cambia ? { gcal_sync: null } : {}) }).eq("id", p.id);
      if (cambia) await sincronizarDisponible({ ...(p as PersonaEq), google: nuevo }).catch((e) => console.error("disponible", e));
      return json({ ok: true, calendario: calDe(nuevo), conflictos: confl });
    }
    const cals = await lista();
    if (!cals) return json({ falta_permiso: true, calendario: calDe(g), conflictos: conflictosDe(g), email: g.email ?? null, meet: g.meet !== false });
    return json({ calendarios: cals, meet: g.meet !== false, calendario: calDe(g) === "primary" ? (cals.find((c) => c.principal)?.id ?? "primary") : calDe(g),
      conflictos: conflictosDe(g).map((x) => (x === "primary" ? (cals.find((c) => c.principal)?.id ?? x) : x)), email: g.email ?? null });
  }

  // Cron cada 10 min (respaldo de los avisos al instante, que también renueva): lee los cambios hechos en Google y renueva los eventos «Disponible» del equipo conectado (x-sync-key).
  if (accion === "disponible_todos") {
    const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
    if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
    const { data: ps } = await db.from("mkt_equipo").select("*").eq("activo", true).eq("google->>conectado", "true");
    const res = [];
    for (const p of (ps ?? []) as PersonaEq[]) res.push({
      id: p.id, ...(await sincronizarDisponible(p, true).catch((e) => ({ ok: false, motivo: String(e) }))),
      citas: await sincronizarCitas(p, true).catch((e) => ({ ok: false, motivo: String(e) })),
      avisos: await vigilar(p).catch((e) => ({ ok: false, motivo: String(e) })),
    });
    return json({ res });
  }

  const eid = body.empresa as string;
  if (!eid) return json({ error: "Falta la empresa" }, 400);

  try {
    // Horario de una persona → eventos «Disponible» en su Google Calendar (la propia persona o un editor).
    if (accion === "disponible") {
      const uid = await usuario(req, eid, false);
      const { data: p } = await db.from("mkt_equipo").select("*").eq("empresa_id", eid).eq("id", String(body.persona ?? "")).maybeSingle();
      if (!p) return json({ error: "Persona no encontrada" }, 404);
      if (p.user_id !== uid) {
        if (!(await edita(req, eid, ["calendarios"]))) return json({ error: "Sin permiso" }, 403);
      }
      return json(await sincronizarDisponible(p as PersonaEq));
    }
    // Una llamada cambió de estado en la app → su color en el Google Calendar del closer.
    if (accion === "cita") {
      await usuario(req, eid, false);
      const { data: c } = await db.from("mkt_citas").select("id,equipo_id").eq("empresa_id", eid).eq("id", String(body.cita ?? "")).maybeSingle();
      if (!c?.equipo_id) return json({ ok: false, motivo: "Sin closer" });
      const { data: p } = await db.from("mkt_equipo").select("*").eq("id", c.equipo_id).maybeSingle();
      if (!p?.google?.conectado) return json({ ok: false, motivo: "Google sin conectar" });
      return json(await sincronizarCitas(p as PersonaEq, false, c.id));
    }
    // Bloqueos de la vista de calendario: horas ocupadas en el Google Calendar de cada persona conectada.
    if (accion === "ocupado") {
      await usuario(req, eid, false);
      const desde = new Date(String(body.desde)), hasta = new Date(String(body.hasta));
      if (isNaN(+desde) || isNaN(+hasta) || +hasta - +desde > 50 * 864e5) return json({ error: "Rango no válido" }, 400);
      const { data: ps } = await db.from("mkt_equipo").select("id,empresa_id,google").eq("empresa_id", eid).eq("activo", true).eq("google->>conectado", "true");
      const out: { equipo_id: string; inicio: string; fin: string }[] = [];
      await Promise.all((ps ?? []).map(async (p) => {
        const t = await tokenPersona(eid, p.id);
        if (!t) return;
        const r = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
          method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
          body: JSON.stringify({ timeMin: desde.toISOString(), timeMax: hasta.toISOString(), items: conflictosDe(p.google).map((id) => ({ id })) }),
        });
        const j = await r.json().catch(() => ({}));
        for (const c of Object.values(j.calendars ?? {}) as any[]) for (const b of c.busy ?? []) out.push({ equipo_id: p.id, inicio: b.start, fin: b.end });
      }));
      return json({ ocupado: out });
    }
    // Google Calendar: ¿está configurada la app de Google de la empresa? (paso único, distinto de YouTube)
    if (accion === "google_app_estado") {
      await usuario(req, eid, false);
      const app = await cred(eid, "google_app");
      return json({ configurada: !!app, redirect_uri: CALLBACK, client_id: app ? String(app.datos.client_id).slice(0, 12) + "…" : null });
    }
    // Mi ficha del equipo (para conectar MI Google Calendar con mi usuario). Se enlaza por user_id o por el email.
    if (accion === "gcal_yo") {
      const uid = await usuario(req, eid, false);
      const { data: u } = await db.auth.admin.getUserById(uid);
      const email = (u?.user?.email ?? "").toLowerCase();
      let { data: p } = await db.from("mkt_equipo").select("id,nombre,token_google,google,email").eq("empresa_id", eid).eq("user_id", uid).maybeSingle();
      if (!p && email) {
        const { data: q } = await db.from("mkt_equipo").select("id,nombre,token_google,google,email").eq("empresa_id", eid).ilike("email", email).is("user_id", null).maybeSingle();
        if (q) { await db.from("mkt_equipo").update({ user_id: uid }).eq("id", q.id); p = q; }
      }
      return json({ email, persona: p ? { id: p.id, nombre: p.nombre, token: p.token_google, google: p.google } : null });
    }
    if (accion === "oauth") {
      const uid = await usuario(req, eid, true);
      const vuelta = String(body.vuelta ?? "");
      if (!VUELTAS.some((r) => r.test(vuelta))) return json({ error: "Dirección de vuelta no permitida" }, 400);
      const st = crypto.randomUUID() + crypto.randomUUID().slice(0, 8);
      if (h === "meta") {
        const app = await cred(eid, "meta_app");
        if (!app) return json({ falta_app: true, redirect_uri: CALLBACK, app_id: META_APP_ID });
        await db.from("mkt_oauth_estados").insert({ estado: st, empresa_id: eid, herramienta: "meta", user_id: uid, vuelta });
        const u = new URL("https://www.facebook.com/v23.0/dialog/oauth");
        u.searchParams.set("client_id", app.datos.app_id); u.searchParams.set("redirect_uri", CALLBACK);
        u.searchParams.set("state", st); u.searchParams.set("scope", META_SCOPES.join(",")); u.searchParams.set("response_type", "code");
        return json({ url: u.toString() });
      }
      if (h === "youtube" || h === "sheets") {
        const app = await cred(eid, "google_app");
        if (!app) return json({ falta_app: true, redirect_uri: CALLBACK });
        await db.from("mkt_oauth_estados").insert({ estado: st, empresa_id: eid, herramienta: h, user_id: uid, vuelta });
        const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        u.searchParams.set("client_id", app.datos.client_id); u.searchParams.set("redirect_uri", CALLBACK);
        u.searchParams.set("state", st); u.searchParams.set("scope", (h === "sheets" ? SHEETS_SCOPES : GOOGLE_SCOPES).join(" ")); u.searchParams.set("response_type", "code");
        u.searchParams.set("access_type", "offline"); u.searchParams.set("prompt", "consent");
        return json({ url: u.toString() });
      }
      return json({ error: "Esta herramienta no se conecta con inicio de sesión" }, 400);
    }

    // WhatsApp por QR: código para vincular el número (WhatsApp › Dispositivos vinculados).
    if (accion === "wa_qr") {
      await usuario(req, eid, true);
      if (!/^wa_[a-z0-9]{4,20}$/.test(h)) return json({ error: "Número no válido" }, 400);
      const c = await cred(eid, h);
      if (!c) return json({ error: "Guarda primero el token" }, 400);
      if (c.datos?.modo === "evo") {
        const inst = encodeURIComponent(String(c.datos.instancia ?? ""));
        const st = await evo(eid, `/instance/connectionState/${inst}`).catch(() => null);
        if ((st?.instance?.state ?? st?.state) === "open") return json({ ok: true, ya: true });
        const j = await evo(eid, `/instance/connect/${inst}`);
        const b = String(j?.base64 ?? j?.qrcode?.base64 ?? "");
        if (!b) return json({ error: "El servidor no ha dado el QR. Prueba otra vez en unos segundos." }, 400);
        return json({ qr: b.startsWith("data:") ? b : `data:image/png;base64,${b}`, expira: 40 });
      }
      const r = await fetch(`${WHAPI}/users/login?wakeup=true`, { headers: { authorization: `Bearer ${c.secreto}` } });
      if (r.status === 409) return json({ ok: true, ya: true });
      const j = await r.json().catch(() => ({}));
      const b = String(j.base64 ?? j.qr ?? "");
      if (!b) return json({ error: j?.error?.message ?? j?.message ?? `Whapi respondió ${r.status}` }, 400);
      return json({ qr: b.startsWith("data:") ? b : `data:image/png;base64,${b}`, expira: j.expire ?? 20 });
    }
    // Añadir un número en un paso: crea la instancia en el servidor propio, la guarda como número de la app y devuelve el QR.
    if (accion === "wa_nuevo") {
      await usuario(req, eid, true);
      if (!(await cred(eid, "evolution"))) return json({ error: "Conecta antes el servidor propio (Evolution)" }, 400);
      const { data: ya } = await db.from("mkt_credenciales").select("herramienta").eq("empresa_id", eid).like("herramienta", "wa\\_%");
      const id = "wa_" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
      const nombre = String(body.nombre ?? "").trim().slice(0, 60) || `Número ${(ya?.length ?? 0) + 1}`;
      const instancia = (nombre.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 28) || "numero") + "-" + id.slice(3, 7);
      const cr = await evo(eid, "/instance/create", { method: "POST", body: JSON.stringify({ instanceName: instancia, integration: "WHATSAPP-BAILEYS", qrcode: true }) });
      const datos = { modo: "evo", instancia, nombre, nombre_auto: !String(body.nombre ?? "").trim(), numero: "", principal: ya?.length ? "" : "1", idioma: "es",
        uso: ["setting", "closer", "soporte"].includes(String(body.uso)) ? String(body.uso) : "setting", equipo_id: String(body.equipo_id ?? "") };
      const { error } = await db.from("mkt_credenciales").insert({ empresa_id: eid, herramienta: id, secreto: "evolution", datos });
      if (error) return json({ error: error.message }, 400);
      await estado(eid, id, "comprobando", "Esperando a que escanees el QR", { ...waPublico(datos), conectado: false, qr: true });
      let b = String(cr?.qrcode?.base64 ?? "");
      if (!b) {
        await new Promise((r) => setTimeout(r, 1500));
        const j = await evo(eid, `/instance/connect/${encodeURIComponent(instancia)}`).catch(() => null);
        b = String(j?.base64 ?? j?.qrcode?.base64 ?? "");
      }
      return json({ ok: true, h: id, qr: b ? (b.startsWith("data:") ? b : `data:image/png;base64,${b}`) : null });
    }
    // Cambiar solo el nombre de un número (sin tocar el resto de sus datos).
    if (accion === "wa_renombrar") {
      await usuario(req, eid, true);
      if (!/^wa_[a-z0-9]{4,20}$/.test(h)) return json({ error: "Número no válido" }, 400);
      const c = await cred(eid, h);
      if (!c) return json({ error: "Ese número no existe" }, 400);
      const datos: Record<string, any> = { ...(c.datos ?? {}), nombre: String(body.nombre ?? "").trim().slice(0, 60) };
      delete datos.nombre_auto;
      await db.from("mkt_credenciales").update({ datos, updated_at: new Date().toISOString() }).eq("empresa_id", eid).eq("herramienta", h);
      const { data: con } = await db.from("mkt_conexiones").select("cfg").eq("empresa_id", eid).eq("herramienta", h).maybeSingle();
      if (con) await db.from("mkt_conexiones").update({ cfg: { ...(con.cfg ?? {}), nombre: datos.nombre } }).eq("empresa_id", eid).eq("herramienta", h);
      return json({ ok: true });
    }
    // Servidor propio (Evolution): crear una instancia nueva para un número que aún no está vinculado.
    if (accion === "evo_crear") {
      await usuario(req, eid, true);
      const nombre = String(body.instancia ?? "").trim();
      if (!/^[A-Za-z0-9_-]{3,40}$/.test(nombre)) return json({ error: "Nombre de instancia no válido (letras, números, - o _)" }, 400);
      if ((await evoInstancias(eid)).some((x) => x.nombre === nombre)) return json({ ok: true, ya: true });
      await evo(eid, "/instance/create", { method: "POST", body: JSON.stringify({ instanceName: nombre, integration: "WHATSAPP-BAILEYS", qrcode: true }) });
      return json({ ok: true });
    }
    if (accion === "probar") {
      await usuario(req, eid, false);
      // El estado de un WhatsApp lo comprueba quien escribe por él; las demás herramientas, quien lleva Conexiones.
      if (!/^wa_[a-z0-9]{4,20}$/.test(h) && !(await edita(req, eid, ["conexiones"]))) return json({ error: "Sin permiso" }, 403);
      // Claves que ya estaban como secretos del servidor antes de existir esta pantalla.
      const env = ({ meta: "META_IG_TOKEN", gemini: "GEMINI_API_KEY", anthropic: "ANTHROPIC_API_KEY", groq: "GROQ_API_KEY" } as Record<string, string>)[h];
      const delServidor = env ? Deno.env.get(env) : undefined;
      const c = (await cred(eid, h)) ?? (delServidor ? { secreto: delServidor, datos: { servidor: true } } : null);
      if (!c) { await estado(eid, h, "pendiente", "Sin conectar"); return json({ ok: false, detalle: "Sin conectar" }); }
      if (/^wa_[a-z0-9]{4,20}$/.test(h)) {
        try {
          const r = await probarWhatsapp(eid, { ...c, herramienta: h });
          const ok = (r.cfg as any).conectado;
          await estado(eid, h, ok ? "ok" : "error", r.detalle, r.cfg);
          return json({ ok, detalle: r.detalle, qr: !ok });
        } catch (err) {
          const d = String((err as Error).message ?? err).slice(0, 300);
          await estado(eid, h, "error", d, { ...waPublico(c.datos ?? {}), conectado: false });
          return json({ ok: false, detalle: d });
        }
      }
      // Al comprobar una IA se le quita la pausa: si acaban de ponerle saldo, la app vuelve a usarla ya.
      if (["gemini", "anthropic", "groq"].includes(h)) await db.from("mkt_ia_pausas").delete().eq("empresa_id", eid).like("clave", (h === "anthropic" ? "claude" : h) + "%");
      const p = PROBAR[h];
      if (!p) { await estado(eid, h, "ok", "Clave guardada. Se usará cuando la app lea datos de esta herramienta."); return json({ ok: true }); }
      try {
        const r = await p(eid, c);
        if (c.datos.servidor) r.detalle = (h === "meta" ? "Token del servidor (GROK BOT) · " : "Clave del servidor · ") + r.detalle;
        await estado(eid, h, "ok", r.detalle, r.cfg);
        // Recién conectada: rellenar ya los embudos con lo que traiga, sin esperar a la vuelta de cada hora.
        if (["meta", "sendflow", "ghl"].includes(h)) {
          const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
          if (k?.valor) {
            const p2 = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/mkt-embudo-sync`, { method: "POST", headers: { "x-sync-key": k.valor } }).catch(() => {});
            (globalThis as any).EdgeRuntime?.waitUntil?.(p2);
          }
        }
        return json({ ok: true, detalle: r.detalle });
      } catch (err) {
        const d = String((err as Error).message ?? err).slice(0, 300);
        await estado(eid, h, "error", d);
        return json({ ok: false, detalle: d });
      }
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (err) {
    return json({ error: String((err as Error).message ?? err) }, 403);
  }
});
