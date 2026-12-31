// Agenda pública de Ventas (la usa la página de reserva /r/<slug>, sin sesión).
//   POST ?accion=info       {slug}                      datos de la agenda y su formulario (sin las reglas)
//   POST ?accion=comprobar  {slug, respuestas}          ¿se le deja reservar? (reglas del formulario)
//   POST ?accion=huecos     {slug}                      horas libres (horario de cada closer + su Google Calendar + citas)
//   POST ?accion=reservar   {slug, inicio, respuestas, atribucion, zona}
//   POST ?accion=cita|cita_huecos|cancelar|reagendar {token, motivo, inicio}   el lead cambia o cancela su llamada (/c/<token>)
//   POST ?accion=invitar {empresa, email} (JWT de admin) · ?accion=acceso {email} (pública)  email para poner la contraseña
//   POST ?accion=recordatorios (cron, x-sync-key)    recordatorios + avisos por cambios (cola mkt_avisos_cola)
//   POST ?accion=revisar {empresa, agenda, enlace?, dias?, desde?}  (JWT de admin/editor) «Revisar calendario»: cada hora libre o por qué no
//   POST ?accion=panel_huecos|panel_mover {empresa, cita, equipo_id, fecha?, inicio, fuera?, motivo?}  (JWT de admin/editor, o del closer de la llamada y su responsable) cambiar hora o closer desde la app
//   POST ?accion=panel_crear {empresa, equipo_id | slug (setter: closer por reparto), inicio, duracion_min, agenda?, enlace?, tipo?, nombre?, email?, telefono?, instagram?, persona_id?, nota?, avisar?}
//        (JWT; admin/editor para cualquiera, «solo ver» solo para sí) añadir una llamada a mano: evento en su Google con Meet/Zoom y grabación automática.
// Despliegue con verify_jwt = false (es pública). Escribe con service role.
import { notaLead, personaDe } from "./actividad.ts";
import { enviarPorGestores, GESTORES_EMAIL } from "./envio-email.ts";
import { enviarPixeles } from "./pixeles.ts";
import { motorFlujos } from "./flujos.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { MENSAJE_GRACIAS, TITULO_GRACIAS, paginaFin, type ResultadoReserva, CON_RESULTADO, porcentajesCierre, modoDe, PASOS_DEFECTO, pasosDe, type Prellamada, ACTIVAS, POR_REAGENDAR, estadoAlReagendar, aplica, enSilencio, envioRecordatorio, estadoDe, calcularHuecos, revisarHuecos, coachEnEquipo, conEnlace, conTelefono, elegirCloser, formPublico, motivosNoCualifica, notificacionesDe, origenDe, rellenar, textoDefecto, tituloAviso, tituloEvento, type AdjuntoFlujo, type Agenda, type Formulario, type Momento, type Ocupado, type Persona, type Pregunta } from "./logica.ts";
import { activarMeet, apuntarGrabacion, codigoMeet, crearZoom, proveedorDe } from "./video.ts";
import { atribuir, reglasCompletas, type MensajeAtrib } from "./atribucion.ts";
import { avisoOficial, enPrueba } from "./wa-oficial.ts";

/** Atribución automática: con las reglas del calendario, mira quién escribió al lead antes de reservar
 *  (mensajes enviados desde la app guardan enviado_por) y guarda el resultado en mkt_citas.atribucion. */
async function atribuirCita(citaId: string, reglasId: string) {
  const [{ data: c }, { data: rg }] = await Promise.all([
    db.from("mkt_citas").select("id,empresa_id,persona_id,created_at,atribucion").eq("id", citaId).maybeSingle(),
    db.from("mkt_atribucion_reglas").select("nombre,cfg").eq("id", reglasId).maybeSingle(),
  ]);
  if (!c || !rg) return;
  const r = reglasCompletas({ ...(rg.cfg ?? {}), nombre: rg.nombre });
  let msgs: MensajeAtrib[] = [];
  if (c.persona_id) {
    const desde = new Date(Date.parse(c.created_at) - r.ventana_dias * 864e5).toISOString();
    const [{ data: ms }, { data: eq }] = await Promise.all([
      db.from("mkt_mensajes").select("at,texto,origen,enviado_por,canal,contacto,autor").eq("persona_id", c.persona_id).eq("nos", true)
        .neq("canal", "NOTA").is("borrado_at", null).gte("at", desde).lte("at", c.created_at).order("at").limit(500),
      db.from("mkt_equipo").select("nombre,user_id").eq("empresa_id", c.empresa_id).not("user_id", "is", null),
    ]);
    const nombre = new Map((eq ?? []).map((p) => [p.user_id as string, p.nombre as string]));
    msgs = (ms ?? []).map((m) => ({
      at: m.at, texto: m.texto ?? "",
      // La IA se identifica por su nombre (cuando haya varias) o por la cuenta desde la que escribe.
      autor: m.enviado_por ? nombre.get(m.enviado_por) ?? "Equipo" : m.origen === "ia" ? (m.autor ? `IA · ${m.autor}` : "IA") : null,
      grupo: typeof m.contacto === "string" && m.contacto.endsWith("@g.us"),
      automatico: m.origen === "auto" || m.origen === "programado",
    }));
  }
  const res = atribuir(msgs, c.created_at, r);
  if (!c.persona_id) res.porque.unshift("La reserva aún no está unida a una ficha con conversación");
  await db.from("mkt_citas").update({ atribucion_setter: res }).eq("id", citaId);
}

/** Busca la respuesta más reciente del candidato (email o últimos 9 dígitos del teléfono) y la guarda en la llamada. */
async function unirCandidato(citaId: string, formId: string, email: string | null, tel: string | null) {
  const t9 = (tel ?? "").replace(/\D/g, "").slice(-9);
  if (!email && t9.length < 9) return;
  const { data } = await db.from("mkt_frm_respuestas").select("id,email,telefono").eq("formulario_id", formId).order("created_at", { ascending: false }).limit(500);
  const r = (data ?? []).find((x) => (email && (x.email ?? "").toLowerCase() === email.toLowerCase()) || (t9.length === 9 && String(x.telefono ?? "").replace(/\D/g, "").endsWith(t9)));
  if (r) await db.from("mkt_citas").update({ candidato_respuesta_id: r.id }).eq("id", citaId);
}

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const ZONA = "Europe/Madrid";

/** Enlace personal de un lead (?l=<código>, creado desde su chat): quién es, quién se lo mandó y por dónde. */
async function enlaceLead(codigo: unknown, eid: string) {
  const c = String(codigo ?? "");
  if (!/^[a-z0-9]{8,24}$/.test(c)) return null;
  const { data: e } = await db.from("mkt_enlaces_lead").select("codigo,persona_id,momento,canal,creado_por,clics").eq("codigo", c).eq("empresa_id", eid).maybeSingle();
  if (!e) return null;
  const { data: p } = await db.from("mkt_personas").select("nombre,email,telefono,instagram").eq("id", e.persona_id).maybeSingle();
  let por: string | null = null;
  if (e.creado_por) { const { data: q } = await db.from("mkt_equipo").select("nombre").eq("empresa_id", eid).eq("user_id", e.creado_por).limit(1).maybeSingle(); por = q?.nombre?.split(" ")[0] ?? null; }
  return { ...e, por, p: { nombre: p?.nombre ?? null, email: p?.email ?? null, telefono: p?.telefono ?? null, instagram: p?.instagram ?? null } };
}

/** Viene de su onboarding: sus datos ya están ahí, así que ni se le piden ni manda lo que diga el navegador. */
async function deOnboarding(token: unknown, eid: string) {
  if (typeof token !== "string" || !/^[0-9a-f]{48}$/.test(token)) return null;
  const { data: o } = await db.from("mkt_onboardings").select("id,persona_id,cliente_nombre,cliente_email,cliente_telefono").eq("token", token).eq("empresa_id", eid).neq("estado", "anulado").maybeSingle();
  if (!o) return null;
  const { data: p } = o.persona_id ? await db.from("mkt_personas").select("email,telefono,instagram").eq("id", o.persona_id).maybeSingle() : { data: null };
  return { id: o.id as string, persona_id: o.persona_id as string | null, nombre: o.cliente_nombre as string, email: (o.cliente_email ?? p?.email ?? null) as string | null, telefono: (o.cliente_telefono ?? p?.telefono ?? null) as string | null, instagram: (p?.instagram ?? null) as string | null };
}

async function agendaDe(slugIn: string) {
  const slug = String(slugIn ?? "").toLowerCase();
  let { data: a } = await db.from("mkt_agendas").select("*").eq("slug", slug).maybeSingle();
  // Si no es el enlace principal, se busca entre los enlaces de cada calendario.
  if (!a) ({ data: a } = await db.from("mkt_agendas").select("*").contains("enlaces", JSON.stringify([{ slug }])).limit(1).maybeSingle());
  // Un enlace desactivado tampoco deja reservar (conEnlace lo marca como inactivo).
  const ae = a ? conEnlace(a as Agenda, slug) : null;
  if (!a || !ae?.activo) throw new Error("Esta agenda no existe o no está disponible ahora mismo");
  const { data: f } = a.formulario_id ? await db.from("mkt_formularios").select("*").eq("id", a.formulario_id).maybeSingle() : { data: null };
  const form = (f as Formulario) ?? null;
  // El teléfono siempre es obligatorio.
  const conTel = form ? { ...form, preguntas: conTelefono(form.preguntas ?? []) } : { id: "", empresa_id: a.empresa_id, nombre: "", preguntas: conTelefono([{ id: "nombre", tipo: "texto", titulo: "Nombre completo", obligatoria: true, campo: "nombre" }]), ajustes: {} } as Formulario;
  // Formulario del apartado Formularios (un solo motor): solo si está activo y publicado; si no, sigue el antiguo.
  // Un enlace puede llevar su propio formulario (ae.frm_id ya trae el del enlace o, si no tiene, el del calendario).
  const { data: frm } = ae.frm_id ? await db.from("mkt_frm_formularios").select("id,slug,activo,publicado,publicado_at").eq("id", ae.frm_id).maybeSingle() : { data: null };
  const nuevo = frm && frm.activo && frm.publicado ? frm as FrmForm : null;
  return { a: ae, f: conTel, frm: nuevo };
}

/** Calendario de clientes con «solo su coach»: busca al cliente (enlace personal, email o teléfono) y deja solo a su coach.
 *  onb = viene de su onboarding: vale el coach de esa venta. bloquear = no se sabe quién es (o no tiene coach) y el calendario no deja reservar así. */
async function soloSuCoach(a: Agenda, q: { l?: unknown; email?: unknown; telefono?: unknown; onb?: unknown }): Promise<{ a: Agenda; coach: string | null; bloquear: boolean }> {
  const rc = a.reparto_cfg ?? {};
  if (a.tipo !== "clientes" || !rc.solo_coach) return { a, coach: null, bloquear: false };
  const eid = a.empresa_id;
  const el = await enlaceLead(q.l, eid);
  const email = (limpio(q.email) ?? el?.p.email ?? "").toLowerCase() || null;
  const tel9 = String(limpio(q.telefono, 40) ?? el?.p.telefono ?? "").replace(/\D/g, "").slice(-9);
  type P = { coach: string | null; cliente_id: string | null };
  let p: P | null = null;
  if (el) ({ data: p } = await db.from("mkt_personas").select("coach,cliente_id").eq("id", el.persona_id).maybeSingle());
  if (!p && email) ({ data: p } = await db.from("mkt_personas").select("coach,cliente_id").eq("empresa_id", eid).eq("email", email).limit(1).maybeSingle());
  if (!p && tel9.length === 9) ({ data: p } = await db.from("mkt_personas").select("coach,cliente_id").eq("empresa_id", eid).eq("tel9", tel9).limit(1).maybeSingle());
  let cl: { coach_id: string | null } | null = null;
  if (p?.cliente_id) ({ data: cl } = await db.from("mkt_cl_clientes").select("coach_id").eq("id", p.cliente_id).maybeSingle());
  if (!cl?.coach_id && email) ({ data: cl } = await db.from("mkt_cl_clientes").select("coach_id").eq("empresa_id", eid).ilike("email", email).not("coach_id", "is", null).limit(1).maybeSingle());
  if (!cl?.coach_id && tel9.length === 9) ({ data: cl } = await db.from("mkt_cl_clientes").select("coach_id").eq("empresa_id", eid).ilike("telefono", `%${tel9}`).not("coach_id", "is", null).limit(1).maybeSingle());
  const coaches: { nombre?: string | null; email?: string | null; user_id?: string | null }[] = [];
  // Viene de su onboarding: el coach es el de esa venta, aunque aún no esté en su ficha.
  if (typeof q.onb === "string" && /^[0-9a-f]{48}$/.test(q.onb)) {
    const { data: o } = await db.from("mkt_onboardings").select("coach,compra_id").eq("token", q.onb).eq("empresa_id", eid).neq("estado", "anulado").maybeSingle();
    const { data: v } = o?.compra_id ? await db.from("mkt_compras").select("coach").eq("id", o.compra_id).maybeSingle() : { data: null };
    const nombre = v?.coach?.trim() || o?.coach; if (nombre) coaches.push({ nombre });
  }
  if (cl?.coach_id) { const { data: c } = await db.from("mkt_cl_equipo").select("nombre,email,user_id").eq("id", cl.coach_id).maybeSingle(); if (c) coaches.push(c); }
  if (p?.coach) coaches.push({ nombre: p.coach });
  if (coaches.length) {
    const { data: eq } = await db.from("mkt_equipo").select("id,nombre,email,user_id").eq("empresa_id", eid).eq("activo", true);
    for (const c of coaches) {
      const id = coachEnEquipo(c, eq ?? []);
      if (!id) continue;
      // El coach aunque no esté entre los closers del calendario (con su horario y su Google).
      const m = a.miembros.find((x) => x.equipo_id === id) ?? { equipo_id: id, prioridad: 1 };
      return { a: { ...a, miembros: [m] }, coach: id, bloquear: false };
    }
  }
  return { a, coach: null, bloquear: rc.sin_coach === "bloquear" };
}

// ───── Formularios del apartado Formularios dentro de la reserva ─────
type FrmForm = { id: string; slug: string; activo: boolean; publicado: { preguntas?: FrmPregunta[] }; publicado_at: string | null };
type FrmPregunta = { id: string; tipo: string; titulo: string; opciones?: { id: string; t: string }[]; cfg?: { campo?: string } };
type Linea = { p?: string; titulo: string; detalle: string; efecto: string };
const nuevoToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, "0")).join("");
const limpio = (v: unknown, n = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);

/** Respuesta del formulario por su token, solo si es del formulario de este calendario. */
async function respuestaFrm(frm: FrmForm | null, token: unknown) {
  if (!frm || typeof token !== "string" || !/^[a-f0-9]{20,100}$/.test(token)) return null;
  const { data } = await db.from("mkt_frm_respuestas").select("*").eq("token", token).maybeSingle();
  return data && data.formulario_id === frm.id ? data : null;
}

/** Cualificación de una respuesta ya enviada: «Elimina» = no cualifica; «Requiere setteo» = setteo. Con los motivos. */
function cualificacionDe(r: { eliminado_auto?: boolean; desglose?: Linea[] } | null): { c: "cualifica" | "setteo" | "no_cualifica"; motivos: string[] } {
  const lineas = Array.isArray(r?.desglose) ? r!.desglose! : [];
  const motivo = (l: Linea) => `${l.titulo}: ${l.detalle}`;
  if (r?.eliminado_auto) return { c: "no_cualifica", motivos: lineas.filter((l) => l.efecto === "eliminar").map(motivo) };
  const st = lineas.filter((l) => l.efecto === "setteo");
  return st.length ? { c: "setteo", motivos: st.map((l) => "Requiere setteo · " + motivo(l)) } : { c: "cualifica", motivos: [] };
}

/** Respuestas legibles (título + texto de la opción) para la ficha de la llamada, Slack y Google. */
function respuestasLegibles(frm: FrmForm, r: Record<string, unknown>) {
  const out: { id: string; titulo: string; valor: string | string[] }[] = [];
  for (const p of frm.publicado?.preguntas ?? []) {
    if (p.tipo === "bienvenida" || p.tipo === "info") continue;
    const v = r[p.id];
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
    const txt = (x: unknown) => p.opciones?.find((o) => o.id === x)?.t ?? (typeof x === "object" ? ((x as { nombre?: string }).nombre ?? "Archivo") : String(x));
    out.push({ id: p.id, titulo: p.titulo, valor: Array.isArray(v) ? v.map((x) => txt(x).slice(0, 300)) : txt(v).slice(0, 3000) });
  }
  return out;
}

// ───── Google Calendar de cada closer ─────
async function tokenGoogle(eid: string, personaId: string): Promise<string | null> {
  const [{ data: c }, { data: app }] = await Promise.all([
    db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "gcal:" + personaId).maybeSingle(),
    db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "google_app").maybeSingle(),
  ]);
  if (!c || !app) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: (app.datos as any).client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) {
    console.error("token google", personaId, j.error);
    if (j.error === "invalid_grant") await db.from("mkt_equipo").update({ google: { conectado: false, error: "Hay que volver a conectar Google" } }).eq("id", personaId);
    return null;
  }
  return j.access_token;
}
const calDe = (g: Persona["google"] | null | undefined) => g?.calendario || "primary";
const conflictosDe = (g: Persona["google"] | null | undefined) => (g?.conflictos?.length ? g.conflictos : [calDe(g)]);
/** Horas ocupadas en el Google Calendar de cada closer conectado. */
async function ocupadoGoogle(eid: string, personas: Persona[], desde: Date, hasta: Date): Promise<Ocupado[]> {
  const out: Ocupado[] = [];
  await Promise.all(personas.filter((p) => p.google?.conectado).map(async (p) => {
    try {
      const t = await tokenGoogle(eid, p.id);
      if (!t) return;
      const r = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
        method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
        // Calendarios «de conflictos» que eligió la persona (por defecto, el calendario donde salen sus llamadas).
        body: JSON.stringify({ timeMin: desde.toISOString(), timeMax: hasta.toISOString(), items: conflictosDe(p.google).map((id) => ({ id })) }),
      });
      const j = await r.json();
      for (const c of Object.values(j.calendars ?? {}) as any[]) for (const b of c.busy ?? []) out.push({ equipo_id: p.id, inicio: Date.parse(b.start), fin: Date.parse(b.end), agenda_id: "google" });
    } catch (e) { console.error("freebusy", p.id, e); }
  }));
  return out;
}

/** Lo que tiene ocupado cada closer del calendario (llamadas de la app y su Google Calendar). excluir: la llamada que se está moviendo. */
async function ocupadoDe(a: Agenda, excluir?: { id: string } | null, dias?: number, conInactivos = false) {
  const ids = a.miembros.map((m) => m.equipo_id);
  if (!ids.length) return { equipo: [] as Persona[], ocupado: [] as Ocupado[] };
  const ahora = new Date(), hasta = new Date(ahora.getTime() + (dias ?? (a.ventana_dias * 3 + 14 + (a.dia_extra?.activo ? 21 : 0))) * 864e5);
  let q = db.from("mkt_equipo").select("*").in("id", ids);
  if (!conInactivos) q = q.eq("activo", true);
  const { data: eq } = await q;
  const equipo = (eq ?? []) as Persona[];
  const [{ data: citas }, google] = await Promise.all([
    // Desde ayer: las llamadas ya hechas hoy no ocupan horas futuras, pero cuentan para el máximo de llamadas al día.
    db.from("mkt_citas").select("id,equipo_id,agenda_id,inicio,fin,nombre,estado").in("equipo_id", ids).not("estado", "in", "(cancelada,reagendada,pendiente_reagenda,no_cualifica_pre)").gte("fin", new Date(ahora.getTime() - 864e5).toISOString()).lt("inicio", hasta.toISOString()),
    ocupadoGoogle(a.empresa_id, equipo.filter((p) => p.activo), ahora, hasta),
  ]);
  // Una cita de la app ya está en su Google Calendar: se quita el evento de Google con la misma hora para no contarla dos veces.
  const validas = (citas ?? []).filter((c) => ACTIVAS.includes(c.estado) || Date.parse(c.fin) <= ahora.getTime());
  const todas: Ocupado[] = validas.map((c) => ({ equipo_id: c.equipo_id, agenda_id: c.agenda_id, inicio: Date.parse(c.inicio), fin: Date.parse(c.fin), t: `Llamada con ${c.nombre ?? "un lead"}` }));
  const g = google.filter((o) => !todas.some((c) => c.equipo_id === o.equipo_id && c.inicio === o.inicio && c.fin === o.fin)).map((o) => ({ ...o, t: "Ocupado en Google Calendar" }));
  const deApp = todas.filter((_, i) => validas[i].id !== excluir?.id);
  return { equipo, ocupado: [...deApp, ...g] };
}
/** ¿Es suya esta llamada (o de alguien a su cargo)? Lo decide la base de datos con la sesión de quien llama. */
async function closerVe(jwt: string, eid: string, equipo: string | null): Promise<boolean> {
  if (!equipo) return false;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/mkt_closer_ve`, { method: "POST", signal: AbortSignal.timeout(10_000),
    headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, authorization: `Bearer ${jwt}`, "content-type": "application/json" }, body: JSON.stringify({ eid, equipo }) });
  return r.ok && (await r.json()) === true;
}
async function huecosDe(a: Agenda, excluir?: { id: string; inicio: string; fin: string }) {
  const { equipo, ocupado } = await ocupadoDe(a, excluir);
  if (!equipo.length) return { huecos: [], equipo };
  return { huecos: calcularHuecos(a, equipo, ocupado, new Date(), ZONA), equipo };
}

/** Respuestas legibles (título + valor) y datos fijos del lead. */
function ordenar(preguntas: Pregunta[], r: Record<string, string | string[]>) {
  const fijos: Record<string, string> = {};
  const respuestas = preguntas.map((p) => {
    const v = r[p.id];
    const valor = Array.isArray(v) ? v.map((x) => String(x).slice(0, 300)) : String(v ?? "").slice(0, 3000);
    if (p.campo && typeof valor === "string" && valor) fijos[p.campo] = valor.trim();
    return { id: p.id, titulo: p.corto || p.titulo, valor };
  });
  return { respuestas, fijos };
}

// ───── Evento en el Google Calendar del closer (con Meet o Zoom, y la grabación automática) ─────
type DatosEvento = { citaId: string; estado?: string; nombre?: string | null; email?: string | null; telefono?: string | null; instagram?: string | null; motivos: string[]; respuestas: { titulo: string; valor: string | string[] }[];
  /** Llamada colectiva: el resto de personas del calendario, invitadas al evento. */
  otros?: Persona[] };
async function crearEvento(a: Agenda, closer: Persona, inicio: Date, fin: Date, x: DatosEvento): Promise<{ id: string | null; meet: string | null } | null> {
  const prov = proveedorDe(closer);
  const titulo = tituloEvento(a.titulo_evento, { lead: x.nombre, calendario: a.nombre, closer: closer.nombre });
  // Zoom: la reunión se crea primero (con grabación en la nube automática) y su enlace va en el evento.
  let zoom: { id: string; url: string } | null = null;
  if (prov === "zoom") {
    const z = await crearZoom(db, a.empresa_id, closer.id, titulo, inicio, fin).catch((e) => ({ error: String(e) }));
    if ("id" in z) zoom = z; else console.error("zoom", z.error);
  }
  let ev: { id: string; meet: string | null } | null = null;
  const { data: tk } = await db.from("mkt_citas").select("token").eq("id", x.citaId).maybeSingle();
  const gestion = tk?.token ? `${APP_URL}/c/${tk.token}` : null;
  if (closer.google?.conectado) try {
    const t = await tokenGoogle(a.empresa_id, closer.id);
    if (t) {
      // Invitados: el lead (ya aceptada, para que le salga confirmada) y, si la cuenta de Google es compartida, el email del closer.
      const invitados = [
        x.email && { email: x.email, displayName: x.nombre, responseStatus: "accepted" },
        closer.email && closer.google?.email && closer.email.toLowerCase() !== closer.google.email.toLowerCase() && { email: closer.email, displayName: closer.nombre, responseStatus: "accepted" },
        ...(x.otros ?? []).map((o) => { const e = o.google?.email || o.email; return e && { email: e, displayName: o.nombre, responseStatus: "accepted" }; }),
      ].filter(Boolean);
      const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calDe(closer.google))}/events?conferenceDataVersion=1&sendUpdates=all`, {
        method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
        body: JSON.stringify({
          summary: titulo,
          description: [
            // Sin «requiere setteo» ni «no cualifica»: el lead también ve el evento. Eso es interno (estado de la llamada en la app).
            // Enlace para cambiar la hora o cancelar (lo ve el lead en el evento y en la invitación de Google).
            ...(gestion ? [`¿No puedes a esa hora? Cambiar la hora: ${gestion}?a=cambiar`, `Cancelar la llamada: ${gestion}?a=cancelar`, ""] : []),
            ...[zoom && `Zoom: ${zoom.url}`, x.telefono && `Teléfono: ${x.telefono}`, x.email && `Email: ${x.email}`, x.instagram && `Instagram: ${x.instagram}`].filter(Boolean),
            "",
            ...x.respuestas.filter((r) => r.valor && r.valor.length).map((r) => `${r.titulo}: ${Array.isArray(r.valor) ? r.valor.join(", ") : r.valor}`),
          ].join("\n"),
          start: { dateTime: inicio.toISOString() }, end: { dateTime: fin.toISOString() },
          attendees: invitados, guestsCanInviteOthers: false, ...(x.estado ? { colorId: estadoDe(x.estado).google } : {}),
          ...(zoom ? { location: zoom.url } : {}),
          // Google Meet automático si la persona usa Meet (Mis conexiones › Videollamada).
          ...(prov === "meet" ? { conferenceData: { createRequest: { requestId: x.citaId + "-" + inicio.getTime(), conferenceSolutionKey: { type: "hangoutsMeet" } } } } : {}),
        }),
      });
      const j = await r.json();
      if (!j.id) console.error("evento google", j.error);
      else ev = { id: j.id, meet: j.hangoutLink ?? j.conferenceData?.entryPoints?.find((e: any) => e.entryPointType === "video")?.uri ?? null };
      // Meet: la sala queda con grabación y transcripción automáticas (no depende de que el closer pulse «Grabar»).
      if (prov === "meet" && ev?.meet) {
        const act = await activarMeet(t, ev.meet).catch((e) => ({ ok: false, motivo: String(e), space: undefined, codigo: undefined }));
        if (!act.ok) console.error("grabación meet", act.motivo);
        await apuntarGrabacion(db, { empresa_id: a.empresa_id, cita_id: x.citaId, equipo_id: closer.id, proveedor: "meet", codigo: act.codigo ?? codigoMeet(ev.meet), reunion: act.space ?? null,
          url: ev.meet, titulo, inicio, fin, activacion: act, invitados: x.email ? [{ email: x.email, nombre: x.nombre }] : [], tipo_clave: a.tipo_llamada });
      }
    }
  } catch (e) { console.error("evento google", e); }
  if (zoom) await apuntarGrabacion(db, { empresa_id: a.empresa_id, cita_id: x.citaId, equipo_id: closer.id, proveedor: "zoom", codigo: zoom.id, reunion: zoom.id, url: zoom.url,
    titulo, inicio, fin, activacion: { ok: true }, invitados: x.email ? [{ email: x.email, nombre: x.nombre }] : [], tipo_clave: a.tipo_llamada }).catch((e) => console.error("grabación zoom", e));
  if (!ev && !zoom) return null;
  return { id: ev?.id ?? null, meet: zoom?.url ?? ev?.meet ?? null };
}
/** Mueve o borra el evento de una llamada en el Google Calendar de su closer (sin que Google mande su propio email). */
/** Título tachado (así se ve una llamada cancelada en Google Calendar). */
const tachar = (t: string) => [...t.replace(/\u0336/g, "")].map((ch) => (ch === " " ? ch : ch + "\u0336")).join("");
/** Invitados del evento con la respuesta del dueño del calendario cambiada («declined» = Google lo enseña como rechazado). */
function conRespuesta(ev: any, estado: "declined" | "accepted") {
  const yo = (ev.organizer?.email ?? "").toLowerCase();
  const lista = [...(ev.attendees ?? [])];
  const i = lista.findIndex((a: any) => a.self || (yo && (a.email ?? "").toLowerCase() === yo));
  if (i >= 0) lista[i] = { ...lista[i], responseStatus: estado };
  else if (yo) lista.push({ email: yo, organizer: true, responseStatus: estado });
  return lista;
}
async function tocarEvento(eid: string, closer: Persona | null, eventId: string | null, cambio: { inicio: Date; fin: Date } | "borrar" | "cancelar") {
  if (!closer?.google?.conectado || !eventId) return false;
  const t = await tokenGoogle(eid, closer.id);
  if (!t) return false;
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calDe(closer.google))}/events/${encodeURIComponent(eventId)}?sendUpdates=none`;
  if (cambio === "cancelar") {
    // Se deja en el calendario, tachada, gris y sin ocupar la agenda.
    const ev = await fetch(url, { headers: { authorization: `Bearer ${t}` } }).then((x) => x.json()).catch(() => null);
    if (!ev?.id) return false;
    const u = await fetch(url, { method: "PATCH", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
      body: JSON.stringify({ summary: tachar(ev.summary ?? "Llamada"), colorId: estadoDe("cancelada").google, transparency: "transparent", attendees: conRespuesta(ev, "declined") }) });
    return u.ok;
  }
  const r = cambio === "borrar"
    ? await fetch(url, { method: "DELETE", headers: { authorization: `Bearer ${t}` } })
    : await fetch(url, { method: "PATCH", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify({ start: { dateTime: cambio.inicio.toISOString() }, end: { dateTime: cambio.fin.toISOString() } }) });
  if (!r.ok && r.status !== 410) console.error("tocar evento", r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

// ───── Slack ─────
async function slack(eid: string, texto: string, webhook?: string) {
  let url = webhook && /^https:\/\/hooks\.slack\.com\//.test(webhook) ? webhook : "";
  if (!url) {
    const { data: c } = await db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "slack").maybeSingle();
    url = c?.secreto ?? "";
  }
  if (!url) return false;
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: texto }) }).catch((e) => { console.error("slack", e); return null; });
  return !!r?.ok;
}

// ───── WhatsApp: números conectados en Conexiones (credenciales «wa_…»): API oficial de Meta, vinculado por QR (Whapi) o servidor propio (Evolution) ─────
/** desde: "closer" (el número de ese closer; si no tiene, el de la empresa), "empresa" o el id de un número concreto. */
/** media: en vez de texto, manda una imagen, vídeo o documento (con el texto como pie, si lo hay). */
/** Un número oficial solo se usa si se ha elegido (a él, a su persona o como principal) y, en modo prueba, solo si se ha elegido a él. */
async function whatsapp(eid: string, desde: string, para: string, texto: string, closer?: Persona | null, media?: AdjuntoFlujo, escritoPorIA = false) {
  const to = para.replace(/\D/g, "");
  if (to.length < 8) return false;
  const { data: nums } = await db.from("mkt_credenciales").select("herramienta,secreto,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  const lista = (nums ?? []) as { herramienta: string; secreto: string; datos: Record<string, any> }[];
  const prueba = lista.some((x) => x.datos?.modo === "api") ? await enPrueba(db, eid) : new Set<string>();
  const libres = lista.filter((x) => !prueba.has(x.herramienta)), qr = lista.filter((x) => x.datos?.modo !== "api");
  const n = (desde.startsWith("wa_") && lista.find((x) => x.herramienta === desde))
    || (desde === "closer" && closer && libres.find((x) => x.datos?.equipo_id === closer.id))
    || libres.find((x) => x.datos?.principal) || qr.find((x) => !x.datos?.equipo_id) || qr[0];
  if (!n) return false;
  const d = n.datos ?? {};
  // Número oficial: lo envía mkt-wa-oficial (cuenta que paga, modo prueba, 24 h y plantilla). «revisar» = puede haber salido: no se manda por otro lado.
  if (d.modo === "api") {
    const r = await avisoOficial(db, { eid, numero: n.herramienta, tel: to, origen: "calendarios", texto, media, ia: escritoPorIA });
    return r.ok || r.codigo === "revisar";
  }
  if (d.modo === "evo") {
    // Nuestro servidor Evolution: la credencial «evolution» guarda la dirección y la API key.
    const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
    if (!sv?.secreto || !sv.datos?.url || !d.instancia) return false;
    const base = String(sv.datos.url).replace(/\/+$/, "");
    const r = media
      ? await fetch(`${base}/message/sendMedia/${encodeURIComponent(d.instancia)}`, {
        method: "POST", headers: { apikey: sv.secreto, "content-type": "application/json" },
        body: JSON.stringify({ number: to, mediatype: media.tipo === "imagen" ? "image" : media.tipo === "video" ? "video" : "document", media: media.url, caption: texto || undefined, fileName: media.nombre || undefined }),
      })
      : await fetch(`${base}/message/sendText/${encodeURIComponent(d.instancia)}`, {
        method: "POST", headers: { apikey: sv.secreto, "content-type": "application/json" }, body: JSON.stringify({ number: to, text: texto }),
      });
    if (!r.ok) { console.error("whatsapp evo", r.status, (await r.text()).slice(0, 200)); return false; }
    return true;
  }
  const r = media
    ? await fetch(`https://gate.whapi.cloud/messages/${media.tipo === "imagen" ? "image" : media.tipo === "video" ? "video" : "document"}`, {
      method: "POST", headers: { authorization: `Bearer ${n.secreto}`, "content-type": "application/json" },
      body: JSON.stringify({ to, media: media.url, ...(texto ? { caption: texto } : {}), ...(media.tipo === "documento" && media.nombre ? { filename: media.nombre } : {}) }),
    })
    : await fetch("https://gate.whapi.cloud/messages/text", {
      method: "POST", headers: { authorization: `Bearer ${n.secreto}`, "content-type": "application/json" }, body: JSON.stringify({ to, body: texto }),
    });
  if (!r.ok) { console.error("whatsapp qr", r.status, (await r.text()).slice(0, 200)); return false; }
  return true;
}

// ───── Grupos de WhatsApp (paso «Crear grupo» de Automatizar prellamada) ─────
// Solo con un número conectado por QR en nuestro servidor (Evolution): la API oficial de Meta no crea grupos normales.
type CredWa = { herramienta: string; secreto: string; datos: Record<string, any> };
const tel9 = (t?: string | null) => String(t ?? "").replace(/\D/g, "").slice(-9);
/** El coach de la persona de la llamada (su ficha de cliente o su ficha del CRM), como miembro del equipo. */
async function coachDeCita(cita: CitaFila): Promise<{ nombre: string; telefono: string | null } | null> {
  const eid = cita.empresa_id;
  const { data: p } = cita.persona_id ? await db.from("mkt_personas").select("coach,cliente_id").eq("id", cita.persona_id).maybeSingle() : { data: null };
  let cl: { coach_id: string | null } | null = null;
  if (p?.cliente_id) ({ data: cl } = await db.from("mkt_cl_clientes").select("coach_id").eq("id", p.cliente_id).maybeSingle());
  if (!cl?.coach_id && cita.email) ({ data: cl } = await db.from("mkt_cl_clientes").select("coach_id").eq("empresa_id", eid).ilike("email", cita.email).not("coach_id", "is", null).limit(1).maybeSingle());
  const cand: { nombre?: string | null; email?: string | null; user_id?: string | null; telefono?: string | null }[] = [];
  if (cl?.coach_id) { const { data: c } = await db.from("mkt_cl_equipo").select("*").eq("id", cl.coach_id).maybeSingle(); if (c) cand.push(c); }
  if (p?.coach) cand.push({ nombre: p.coach });
  if (!cand.length) return null;
  const { data: eq } = await db.from("mkt_equipo").select("id,nombre,email,user_id,telefono").eq("empresa_id", eid).eq("activo", true);
  for (const c of cand) {
    const id = coachEnEquipo(c, eq ?? []);
    const e = id ? (eq ?? []).find((x) => x.id === id) : null;
    if (e?.telefono || c.telefono) return { nombre: e?.nombre ?? c.nombre ?? "coach", telefono: e?.telefono ?? c.telefono ?? null };
  }
  return null;
}
async function crearGrupoWa(p: { nombre: string; descripcion?: string; desde?: string; miembros: string[]; otros?: string; admins?: string[]; mensaje?: string; id: string },
  ctx: { cita: CitaFila; agenda: Agenda; closer: Persona | null }, vars: Record<string, string>): Promise<{ ok: boolean; detalle: string; url?: string }> {
  const { cita, closer } = ctx, eid = cita.empresa_id;
  // Ya creado para esta llamada (el paso no se repite aunque la automatización vuelva a pasar).
  const hecho = (cita.avisos as any)?.grupos?.[p.id];
  if (hecho?.jid) return { ok: true, detalle: `El grupo ya estaba creado${hecho.url ? `: ${hecho.url}` : ""}`, url: hecho.url };
  const { data: nums } = await db.from("mkt_credenciales").select("herramienta,secreto,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  const qr = ((nums ?? []) as CredWa[]).filter((x) => x.datos?.modo === "evo" && x.datos?.instancia);
  const empresaNum = qr.find((x) => x.datos?.principal && !x.datos?.equipo_id) ?? qr.find((x) => !x.datos?.equipo_id) ?? null;
  // Setter de la llamada (por su nombre en el equipo).
  const { data: setter } = cita.setter ? await db.from("mkt_equipo").select("id,nombre,telefono").eq("empresa_id", eid).eq("activo", true).ilike("nombre", cita.setter).limit(1).maybeSingle() : { data: null };
  const desde = p.desde || "empresa";
  const creador = (desde.startsWith("wa_") && qr.find((x) => x.herramienta === desde))
    || (desde === "closer" && closer && qr.find((x) => x.datos?.equipo_id === closer.id))
    || (desde === "setter" && setter && qr.find((x) => x.datos?.equipo_id === setter.id))
    || empresaNum;
  if (!creador) return { ok: false, detalle: "No hay ningún número conectado por QR para crear grupos (la API oficial de Meta no los crea). Conecta uno en Conexiones › WhatsApp." };
  const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
  if (!sv?.secreto || !sv.datos?.url) return { ok: false, detalle: "Falta el servidor de WhatsApp (credencial «evolution»)" };
  const base = String(sv.datos.url).replace(/\/+$/, ""), ins = encodeURIComponent(String(creador.datos.instancia));
  const evo = async (ruta: string, cuerpo?: unknown) => {
    const r = await fetch(base + ruta, { method: cuerpo === undefined ? "GET" : "POST", headers: { apikey: sv.secreto, "content-type": "application/json" },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(60000) });
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* texto */ }
    if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${String(j?.response?.message ?? j?.message ?? t).slice(0, 200)}`);
    return j;
  };
  // Quién entra: cada uno con su teléfono (sin el número que crea el grupo, que ya está dentro).
  const coach = p.miembros.includes("coach") || p.admins?.includes("coach") ? await coachDeCita(cita) : null;
  const telDe: Record<string, { nombre: string; tel: string | null }> = {
    lead: { nombre: cita.nombre || "el lead", tel: cita.telefono },
    closer: { nombre: closer?.nombre ?? "el closer", tel: closer?.telefono ?? null },
    setter: { nombre: setter?.nombre ?? "el setter", tel: setter?.telefono ?? null },
    coach: { nombre: coach?.nombre ?? "su coach", tel: coach?.telefono ?? null },
    empresa: { nombre: "la empresa", tel: empresaNum?.datos?.numero ?? null },
  };
  const yo = tel9(creador.datos.numero);
  const entran: { quien: string; tel: string }[] = [], sinTel: string[] = [];
  for (const m of p.miembros) {
    const x = telDe[m];
    if (!x) continue;
    const t = String(x.tel ?? "").replace(/\D/g, "");
    if (t.length < 8) { if (m !== "empresa") sinTel.push(x.nombre); continue; }
    if (tel9(t) === yo || entran.some((e) => tel9(e.tel) === tel9(t))) continue;
    entran.push({ quien: x.nombre, tel: t });
  }
  for (const o of String(p.otros ?? "").split(/[,;\n]/)) {
    const t = o.replace(/\D/g, "");
    if (t.length >= 8 && tel9(t) !== yo && !entran.some((e) => tel9(e.tel) === tel9(t))) entran.push({ quien: "+" + t, tel: t });
  }
  if (!entran.length) return { ok: false, detalle: `Nadie a quien meter en el grupo${sinTel.length ? ` (sin teléfono: ${sinTel.join(", ")})` : ""}` };
  const subject = rellenar(p.nombre || "{nombre} · FitManPower", vars).replace(/\*/g, "").slice(0, 100);
  const g = await evo(`/group/create/${ins}`, { subject, description: p.descripcion ? rellenar(p.descripcion, vars).slice(0, 2000) : undefined, participants: entran.map((e) => e.tel) });
  const jid = String(g?.id ?? g?.groupJid ?? g?.jid ?? g?.groupMetadata?.id ?? "");
  if (!jid.endsWith("@g.us")) return { ok: false, detalle: "WhatsApp no devolvió el grupo creado" };
  // Enlace de invitación, para quien WhatsApp no deje añadir directamente (por su privacidad).
  let url = "";
  try { const j = await evo(`/group/inviteCode/${ins}?groupJid=${encodeURIComponent(jid)}`); url = String(j?.inviteUrl ?? (j?.inviteCode ? `https://chat.whatsapp.com/${j.inviteCode}` : "")); } catch (e) { console.error("grupo invite", e); }
  let dentro = new Set<string>();
  try {
    const j = await evo(`/group/participants/${ins}?groupJid=${encodeURIComponent(jid)}`);
    for (const x of (j?.participants ?? j ?? []) as any[]) for (const c of [x?.phoneNumber, x?.jid, x?.pn, x?.id]) { const v = String(c ?? ""); if (/@(s\.whatsapp\.net|c\.us)$/.test(v)) dentro.add(tel9(v.split("@")[0].split(":")[0])); }
  } catch { dentro = new Set(); }
  const faltan = dentro.size ? entran.filter((e) => !dentro.has(tel9(e.tel))) : [];
  const avisados: string[] = [];
  for (const f of faltan) {
    if (!url) break;
    const ok = await whatsapp(eid, creador.herramienta, f.tel, `Hola, te he invitado al grupo «${subject}». Entra desde aquí: ${url}`, closer).catch(() => false);
    if (ok) avisados.push(f.quien);
  }
  // Administradores y primer mensaje.
  const admins = (p.admins ?? []).map((m) => String(telDe[m]?.tel ?? "").replace(/\D/g, "")).filter((t) => t.length >= 8 && tel9(t) !== yo && !faltan.some((f) => tel9(f.tel) === tel9(t)));
  if (admins.length) await evo(`/group/updateParticipant/${ins}?groupJid=${encodeURIComponent(jid)}`, { action: "promote", participants: admins }).catch((e) => console.error("grupo admins", e));
  const primero = p.mensaje ? rellenar(p.mensaje, vars).trim() : "";
  if (primero) await evo(`/message/sendText/${ins}`, { number: jid, text: primero }).catch((e) => console.error("grupo mensaje", e));
  // Se apunta en la llamada para no repetirlo.
  const { data: c2 } = await db.from("mkt_citas").select("avisos").eq("id", cita.id).maybeSingle();
  const av = (c2?.avisos ?? {}) as Record<string, any>;
  await db.from("mkt_citas").update({ avisos: { ...av, grupos: { ...(av.grupos ?? {}), [p.id]: { jid, url, at: new Date().toISOString(), nombre: subject } } } }).eq("id", cita.id);
  const partes = [`Grupo «${subject}» creado con ${entran.map((e) => e.quien).join(", ")}`];
  if (faltan.length) partes.push(`WhatsApp no dejó añadir a ${faltan.map((f) => f.quien).join(", ")}${avisados.length ? ` (le${avisados.length > 1 ? "s" : ""} ha llegado el enlace)` : ""}`);
  if (sinTel.length) partes.push(`sin teléfono: ${sinTel.join(", ")}`);
  if (url) partes.push(url);
  return { ok: true, detalle: partes.join(" · "), url };
}

// ───── Emails: desde un Gmail del equipo (el del admin por defecto) y, si no, por Resend ─────
const b64 = (bytes: Uint8Array) => { let t = ""; for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(t); };
const utf8b64 = (t: string) => b64(new TextEncoder().encode(t));
/** Envía con la API de Gmail desde la cuenta de Google conectada de esa persona del equipo. */
async function enviarGmail(eid: string, deEmail: string, nombre: string, para: string, asunto: string, html: string) {
  const { data: p } = await db.from("mkt_equipo").select("id,google").eq("empresa_id", eid).eq("activo", true).filter("google->>email", "ilike", deEmail).limit(1).maybeSingle();
  if (!p?.google?.conectado) return false;
  const t = await tokenGoogle(eid, p.id);
  if (!t) return false;
  const corte = "fmp" + crypto.randomUUID().replace(/-/g, "");
  const mime = [
    `From: =?UTF-8?B?${utf8b64(nombre)}?= <${deEmail}>`, `To: ${para}`, `Subject: =?UTF-8?B?${utf8b64(asunto)}?=`,
    "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${corte}"`, "",
    `--${corte}`, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", utf8b64(aTexto(html)),
    `--${corte}`, "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", utf8b64(html),
    `--${corte}--`, "",
  ].join("\r\n");
  const raw = utf8b64(mime).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify({ raw }),
  });
  if (!r.ok) { console.error("gmail", deEmail, r.status, (await r.text()).slice(0, 200)); return false; }
  return true;
}
/**
 * desde: "admin" (Gmail de Conexiones), "closer" (Gmail del closer), "resend" o un email del equipo.
 * Si esa cuenta falla, prueba con el Gmail del admin y, al final, con Resend.
 */
async function email(eid: string, para: string, asunto: string, html: string, desde = "admin", closer?: Persona | null) {
  if (!para) return false;
  // La configuración del Gmail de envío (y el remitente de Resend) está en la credencial «resend».
  const { data: c } = await db.from("mkt_credenciales").select("datos").eq("empresa_id", eid).eq("herramienta", "resend").maybeSingle();
  const d = (c?.datos ?? {}) as { gmail?: string; gmail_nombre?: string; reply_to?: string };
  const admin = d.gmail?.trim().toLowerCase();
  // «gestor» = el gestor de envíos conectado; o uno concreto (resend, brevo, sendgrid, mailgun, postmark).
  const porGestor = desde === "gestor" || (GESTORES_EMAIL as readonly string[]).includes(desde);
  if (!porGestor) {
    const intentos: [string, string][] = [];
    if (desde === "closer" && closer?.google?.email) intentos.push([closer.google.email.toLowerCase(), `${closer.nombre.split(" ")[0]} · FitManPower`]);
    else if (desde.includes("@")) intentos.push([desde.trim().toLowerCase(), d.gmail_nombre || "FitManPower"]);
    if (admin && !intentos.some(([e]) => e === admin)) intentos.push([admin, d.gmail_nombre || "FitManPower"]);
    for (const [de, nombre] of intentos) {
      try { if (await enviarGmail(eid, de, nombre, para, asunto, html)) return true; } catch (e) { console.error("gmail", e); }
    }
  }
  // Por el gestor de envíos (o, si el Gmail falla, por el primero conectado).
  return enviarPorGestores(db, eid, { para, asunto, html, texto: aTexto(html), reply_to: d.reply_to || admin || null }, porGestor && desde !== "gestor" ? desde : null);
}
/** Versión en texto plano del email (sin ella, Gmail lo manda más a spam). */
const aTexto = (html: string) => html.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, "$2: $1").replace(/<(br|\/p|\/h\d|\/div|\/tr|\/li)[^>]*>/g, "\n").replace(/<[^>]+>/g, "")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
/** Texto del aviso → HTML: *negrita*, _cursiva_, enlaces y saltos de línea. */
const aHtml = (t: string) => esc(t).replace(/\*([^*\n]+)\*/g, "<b>$1</b>").replace(/(^|[\s(])_([^_\n]+)_/g, "$1<i>$2</i>")
  .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#b07d00">$1</a>').replace(/\n/g, "<br>");
const LOGO_URL = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
const APP_URL = "https://team.fitmanpower.com";
const boton = (url: string, t: string) => `<a href="${url}" style="display:inline-block;background:#f9b900;color:#111;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${t}</a>`;
function emailLead(texto: string, cuando: string | null, meet: string | null, gestionar: string | null) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1d2433">
  <img src="${LOGO_URL}" alt="FitManPower" width="90" style="display:block;margin:10px 0 18px">
  <p style="font-size:15px;line-height:1.55">${aHtml(texto)}</p>
  ${cuando ? `<div style="background:#fffaf0;border:1px solid #fde6a3;border-radius:8px;padding:14px 18px;margin:16px 0;font-size:15px"><b>📅 ${esc(cuando)}</b><br>Videollamada por Google Meet</div>` : ""}
  ${meet ? `<p>${boton(meet, "Entrar a la videollamada")}</p>` : ""}
  ${gestionar ? `<p style="font-size:14px;line-height:1.6;margin-top:18px">¿No puedes a esa hora? <a href="${gestionar}?a=cambiar" style="color:#b07d00;font-weight:bold">Cambiar la hora</a> · <a href="${gestionar}?a=cancelar" style="color:#667085">Cancelar la llamada</a></p>` : ""}
  <p style="font-size:12.5px;color:#667085;line-height:1.5">Si no te presentas y no nos avisas, no podremos ofrecerte otra oportunidad.</p></div>`;
}
function emailEquipo(texto: string, meet: string | null) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1d2433">
  <img src="${LOGO_URL}" alt="FitManPower" width="90" style="display:block;margin:10px 0 18px">
  <p style="font-size:14.5px;line-height:1.55">${aHtml(texto)}</p>
  ${meet ? `<p>${boton(meet, "Abrir Google Meet")}</p>` : ""}
  <p><a href="${APP_URL}/ventas/mi-agenda" style="color:#1d2433">Ver en Mi agenda</a></p></div>`;
}
// ───── Acceso a la app: email con enlace para poner (o cambiar) la contraseña ─────
/** Empresa a la que está invitado ese email (invitación o miembro ya enlazado). */
async function empresaDeAcceso(correo: string, eid?: string) {
  let q = db.from("mkt_invitaciones").select("empresa_id").ilike("email", correo.replace(/[%_\\]/g, "\\$&"));
  if (eid) q = q.eq("empresa_id", eid);
  const { data } = await q.limit(1).maybeSingle();
  return (data?.empresa_id as string | undefined) ?? null;
}
/**
 * Envía el email de acceso. Si aún no tiene usuario se crea con un enlace de invitación;
 * si ya lo tiene (p. ej. de la app antigua, que comparte usuarios) va un enlace para poner contraseña nueva.
 * El enlace abre /bienvenida, que verifica el token al guardar la contraseña (así los antivirus del correo no lo gastan).
 */
async function enviarAcceso(eid: string, correo: string, quien: string | null) {
  let tipo: "invite" | "recovery" = "invite";
  let r = await db.auth.admin.generateLink({ type: "invite", email: correo });
  if (r.error) { tipo = "recovery"; r = await db.auth.admin.generateLink({ type: "recovery", email: correo }); }
  if (r.error || !r.data?.properties?.hashed_token) throw new Error("No se pudo preparar el enlace: " + (r.error?.message ?? "sin token"));
  const url = `${APP_URL}/bienvenida?t=${encodeURIComponent(r.data.properties.hashed_token)}&tipo=${tipo}&e=${encodeURIComponent(correo)}`;
  const nuevo = tipo === "invite";
  const asunto = nuevo ? "Tu acceso a la app de FitManPower" : "Pon tu contraseña de la app de FitManPower";
  const texto = nuevo
    ? `¡Hola! ${quien ? quien + " te ha dado" : "Tienes"} acceso a la app del equipo de FitManPower.\n\nPulsa el botón para crear tu contraseña y entrar. El enlace caduca en unas horas; si caduca, en la misma página puedes pedir otro.`
    : `¡Hola! Para entrar en la app del equipo de FitManPower pulsa el botón y elige tu contraseña.\n\nTu usuario es *${correo}*. Si ya tenías contraseña en la app de coaching, es la misma cuenta: la nueva sirve para las dos.\n\nSi no lo has pedido tú, ignora este email.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1d2433">
  <img src="${LOGO_URL}" alt="FitManPower" width="90" style="display:block;margin:10px 0 18px">
  <p style="font-size:15px;line-height:1.55">${aHtml(texto)}</p>
  <p style="margin:22px 0">${boton(url, nuevo ? "Crear mi contraseña" : "Poner mi contraseña")}</p>
  <p style="font-size:13px;color:#666">Después entrarás siempre en <a href="${APP_URL}/login" style="color:#1d2433">${APP_URL.replace("https://", "")}</a> con tu email y esa contraseña.</p></div>`;
  if (!(await email(eid, correo, asunto, html))) throw new Error("No se pudo enviar el email (revisa Gmail/Resend en Conexiones)");
  return tipo;
}
const fechaTxt = (d: Date, zona = ZONA) => d.toLocaleString("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const zonaTxt = (z: string) => z.replace(/_/g, " ");
const zonaValida = (z: unknown) => { try { const t = String(z ?? ""); if (!t) return null; new Intl.DateTimeFormat("es", { timeZone: t }); return t.slice(0, 60); } catch { return null; } };

type CitaFila = {
  id: string; empresa_id: string; agenda_id: string | null; equipo_id: string | null; inicio: string; fin: string; estado: string; cualifica: boolean | null;
  motivos: string[] | null; nombre: string | null; email: string | null; telefono: string | null; instagram: string | null;
  respuestas: { id: string; titulo: string; valor: string | string[] }[] | null; atribucion: Record<string, string> | null; setter: string | null; enlace: string | null;
  meet_url: string | null; avisos: Record<string, unknown> | null; token: string; zona: string | null; google_event_id: string | null;
  persona_id?: string | null; created_at?: string | null; cualificacion?: string | null;
};
/** Todo lo que necesita un aviso: la llamada, su calendario, el closer y el formulario. */
/** Variables del lanzamiento al que pertenece quien reservó en ese momento, si el calendario va con un embudo. */
async function varsLanz(a: Agenda | null, cuando?: string | null): Promise<Record<string, string>> {
  if (!a?.embudo_id) return {};
  const { data, error } = await db.rpc("mkt_lanz_vars_cita", { aid: a.id, cuando: cuando ?? new Date().toISOString() });
  if (error) console.error("variables del lanzamiento", error.message);
  return (data ?? {}) as Record<string, string>;
}
/** Pone las variables en todos los textos de lo que ve el lead (sin tocar las que la página rellena: {nombre}, {fecha}…). */
function conVars<T>(x: T, v: Record<string, string>): T {
  if (!Object.keys(v).length) return x;
  if (typeof x === "string") return rellenar(x, v) as T;
  if (Array.isArray(x)) return x.map((y) => conVars(y, v)) as T;
  return x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, conVars(y, v)])) as T : x;
}
async function contextoCita(citaId: string) {
  const { data: c } = await db.from("mkt_citas").select("*").eq("id", citaId).maybeSingle();
  if (!c) return null;
  const cita = c as CitaFila;
  const [{ data: a }, { data: p }] = await Promise.all([
    cita.agenda_id ? db.from("mkt_agendas").select("*").eq("id", cita.agenda_id).maybeSingle() : Promise.resolve({ data: null }),
    cita.equipo_id ? db.from("mkt_equipo").select("*").eq("id", cita.equipo_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const { data: f } = a?.formulario_id ? await db.from("mkt_formularios").select("preguntas").eq("id", a.formulario_id).maybeSingle() : { data: null };
  return { cita, agenda: a as Agenda | null, closer: p as Persona | null, preguntas: ((f?.preguntas ?? []) as Pregunta[]) };
}
/** Datos, formulario y origen en texto (para Slack y el email del closer). */
function fichaDe(cita: CitaFila, agenda: Agenda | null, closer: Persona | null, preguntas: Pregunta[]) {
  const nombreEnlace = (agenda?.enlaces ?? []).find((e) => e.slug === cita.enlace)?.nombre;
  const cab = [
    `*Nombre:* ${cita.nombre ?? "—"}`, cita.telefono && `*Teléfono:* ${cita.telefono}`, cita.email && `*Email:* ${cita.email}`, cita.instagram && `*Instagram:* ${cita.instagram}`,
    `*Calendario:* ${agenda?.nombre ?? "—"}${nombreEnlace ? ` · ${nombreEnlace}` : ""}`, `*Fecha:* ${fechaTxt(new Date(cita.inicio))}`, closer && `*Closer:* ${closer.nombre}`, cita.setter && `*Setter:* ${cita.setter}`,
  ].filter(Boolean).join("\n");
  const tipo = (id: string) => preguntas.find((p) => p.id === id);
  const resp = cita.respuestas ?? [];
  const form = resp.filter((x) => !tipo(x.id)?.campo && tipo(x.id)?.tipo !== "oculto" && x.valor && x.valor.length)
    .map((x) => `• _${x.titulo}:_ ${Array.isArray(x.valor) ? x.valor.join(", ") : x.valor}`).join("\n");
  const atr = cita.atribucion ?? {};
  const ocultas = resp.filter((x) => tipo(x.id)?.tipo === "oculto" && x.valor && String(x.valor)).map((x) => [x.titulo, String(x.valor)] as [string, string]);
  const origen = [...origenDe(atr), ...ocultas.filter(([k]) => !origenDe(atr).some(([k2]) => k2 === k))];
  return [
    cab,
    cita.motivos?.length ? (cita.motivos.every((m: string) => m.startsWith("Requiere setteo")) ? `*Requiere setteo:* ${cita.motivos.map((m: string) => m.replace("Requiere setteo · ", "")).join(" · ")}` : `*No cualifica por:* ${cita.motivos.join(" · ")}`) : "",
    form && `*Formulario*\n${form}`,
    origen.length ? `*Origen*\n${origen.map(([k, v]) => `• _${k}:_ ${v}`).join("\n")}` : "*Origen:* sin datos en el enlace",
  ].filter(Boolean).join("\n\n");
}

/**
 * Manda los avisos de un momento («reservada», «cancelada»…) según la configuración del calendario.
 * soloIds: solo esas reglas (recordatorios). Devuelve qué se mandó por regla.
 */
/** El setter de una llamada en el equipo: por su nombre en la llamada o, con atribución automática, el primero que la atribución da. */
async function setterDe(cita: { empresa_id: string; setter?: string | null; atribucion_setter?: { a?: unknown[] } | null }): Promise<Persona | null> {
  const n = (t?: unknown) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const at = Array.isArray(cita.atribucion_setter?.a) ? cita.atribucion_setter!.a!.map((x) => (typeof x === "string" ? x : (x as { nombre?: string })?.nombre)) : [];
  const nombres = [cita.setter, ...at].map(n).filter((x) => x && x !== "atribucion automatica" && x !== "setter ia" && !x.startsWith("ia"));
  if (!nombres.length) return null;
  const { data: eq } = await db.from("mkt_equipo").select("*").eq("empresa_id", cita.empresa_id).eq("activo", true);
  for (const nm of nombres) {
    const p = (eq ?? []).find((x) => n(x.nombre) === nm) ?? ((eq ?? []).filter((x) => n(x.nombre).split(" ")[0] === nm.split(" ")[0]).length === 1 ? (eq ?? []).find((x) => n(x.nombre).split(" ")[0] === nm.split(" ")[0]) : null);
    if (p) return p as Persona;
  }
  return null;
}

/** Llamada duplicada: la misma persona (ficha, email o teléfono) ya tiene otra llamada por hacer.
 *  Se avisa a quien las gestiona (closer y setter de las dos) por email, queda una nota en su conversación y en el historial de las dos. */
async function avisarDuplicada(citaId: string) {
  const { data: c } = await db.from("mkt_citas").select("id,empresa_id,agenda_id,persona_id,nombre,email,telefono,inicio,equipo_id,setter,historial").eq("id", citaId).maybeSingle();
  if (!c) return;
  const tel9 = String(c.telefono ?? "").replace(/\D/g, "").slice(-9);
  const conds = [c.persona_id ? `persona_id.eq.${c.persona_id}` : "", c.email ? `email.ilike.${String(c.email).replace(/[,()]/g, "")}` : "", tel9.length === 9 ? `telefono.ilike.%${tel9}` : ""].filter(Boolean);
  if (!conds.length) return;
  const { data: otras } = await db.from("mkt_citas").select("id,agenda_id,inicio,equipo_id,setter,historial,mkt_agendas(nombre)")
    .eq("empresa_id", c.empresa_id).neq("id", c.id).in("estado", [...ACTIVAS, ...POR_REAGENDAR])
    .gte("inicio", new Date(Date.now() - 3600e3).toISOString()).or(conds.join(",")).order("inicio").limit(5);
  if (!otras?.length) return;
  const at = new Date().toISOString();
  const ids = otras.map((o) => o.id as string);
  await db.from("mkt_citas").update({ historial: [...(Array.isArray(c.historial) ? c.historial : []), { t: at, tipo: "duplicada", con: ids }] }).eq("id", c.id);
  for (const o of otras) await db.from("mkt_citas").update({ historial: [...(Array.isArray(o.historial) ? o.historial : []), { t: at, tipo: "duplicada", con: [c.id] }] }).eq("id", o.id);
  const { data: ag } = c.agenda_id ? await db.from("mkt_agendas").select("nombre").eq("id", c.agenda_id).maybeSingle() : { data: null };
  const { data: eq } = await db.from("mkt_equipo").select("id,nombre,email").eq("empresa_id", c.empresa_id).eq("activo", true);
  const nom = (id?: string | null) => (eq ?? []).find((p) => p.id === id)?.nombre?.split(" ")[0] ?? "sin closer";
  const linea = (x: { inicio: string; equipo_id?: string | null; mkt_agendas?: { nombre?: string } | null }, cal?: string | null) => `${cal ?? x.mkt_agendas?.nombre ?? "Llamada"}: ${fechaTxt(new Date(x.inicio))} con ${nom(x.equipo_id)}`;
  const lineas = [linea(c, ag?.nombre ?? null) + " (la nueva)", ...otras.map((o) => linea(o as never))];
  await notaLead(db, c.empresa_id, { persona_id: c.persona_id, nombre: c.nombre, email: c.email, telefono: c.telefono },
    `⚠️ Llamada duplicada: tiene ${otras.length + 1} llamadas por hacer.\n` + lineas.map((l) => "• " + l).join("\n") + "\nRevisad cuál se queda y cancelad o cambiad la otra.", { minutos: 1 }).catch(() => null);
  // Quien las gestiona: los closers y los setters (por nombre en el equipo) de todas.
  const para = new Set<string>();
  for (const x of [c, ...otras]) {
    const cl = (eq ?? []).find((p) => p.id === x.equipo_id); if (cl?.email) para.add(cl.email.toLowerCase());
    const st = x.setter ? await setterDe({ empresa_id: c.empresa_id, setter: x.setter }) : null; if (st?.email) para.add(st.email.toLowerCase());
  }
  const esc = (t: string) => t.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]!));
  const html = `<p>⚠️ <b>${esc(c.nombre ?? "Un lead")}</b> tiene <b>${otras.length + 1} llamadas</b> por hacer:</p><ul>${lineas.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` +
    `<p>Revisad cuál se queda y cancelad o cambiad la otra para no tener la agenda ocupada dos veces.</p><p><a href="${APP_URL}/ventas/citas">Abrir las llamadas</a></p>`;
  for (const e of para) await email(c.empresa_id, e, `⚠️ Llamada duplicada · ${c.nombre ?? "lead"}`, html).catch((er) => console.error("duplicada", er));
}

async function avisar(momento: Momento, citaId: string, extra: { antes?: string; motivo?: string; por?: string } = {}, soloIds?: string[]) {
  const ctx = await contextoCita(citaId);
  if (!ctx?.agenda) return {} as Record<string, boolean>;
  const { cita, agenda, closer, preguntas } = ctx;
  const todas = notificacionesDe(agenda).filter((n) => n.momento === momento && aplica(n, cita) && (!soloIds || soloIds.includes(n.id)));
  // Los que van «X después» se dejan apuntados en la llamada (avisos.pend) y los manda el cron cuando toque.
  const tarde = soloIds || momento === "recordatorio" ? [] : todas.filter((n) => (n.despues_min ?? 0) > 0);
  if (tarde.length) {
    const { data: ya } = await db.from("mkt_citas").select("avisos").eq("id", citaId).single();
    const av = (ya?.avisos ?? {}) as Record<string, any>;
    const pend = { ...(av.pend ?? {}) };
    for (const n of tarde) pend[n.id] = { at: new Date(Date.now() + n.despues_min! * 60e3).toISOString(), m: momento };
    await db.from("mkt_citas").update({ avisos: { ...av, pend } }).eq("id", citaId);
  }
  const reglas = todas.filter((n) => !tarde.includes(n));
  // «Solo si no ha contestado»: ¿nos ha escrito el lead desde que reservó?
  let contesto: boolean | null = null;
  const haContestado = async () => {
    if (contesto != null) return contesto;
    const pid = cita.persona_id ?? await personaDe(db, cita.empresa_id, { email: cita.email, telefono: cita.telefono }, false).catch(() => null);
    if (!pid) return (contesto = false);
    const { data } = await db.from("mkt_mensajes").select("mid").eq("persona_id", pid).eq("nos", false).neq("canal", "NOTA").gte("at", cita.created_at ?? cita.inicio).limit(1);
    return (contesto = !!data?.length);
  };
  const zl = cita.zona || ZONA, ini = new Date(cita.inicio);
  const gestionar = ACTIVAS.includes(cita.estado) ? `${APP_URL}/c/${cita.token}` : null;
  const base = {
    ...await varsLanz(agenda, cita.created_at),
    nombre: (cita.nombre ?? "").split(" ")[0] || "", nombre_completo: cita.nombre ?? "Lead", calendario: agenda.nombre, closer: closer?.nombre ?? "",
    meet: cita.meet_url ?? "", enlace: gestionar ?? "", motivo: extra.motivo || "—", telefono: cita.telefono ?? "", email: cita.email ?? "", setter: cita.setter ?? "",
    no_cualifica: (cita.motivos ?? []).join(" · "), titulo: tituloAviso(momento, cita.cualifica), ficha: fichaDe(cita, agenda, closer, preguntas),
  };
  const vars = (zona: string) => ({
    ...base, cuando: `${fechaTxt(ini, zona)}${zona !== ZONA || cita.zona ? ` (${zonaTxt(zona)})` : ""}`,
    fecha: ini.toLocaleDateString("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long" }),
    hora: ini.toLocaleTimeString("es-ES", { timeZone: zona, hour: "2-digit", minute: "2-digit" }),
    antes: extra.antes ? fechaTxt(new Date(extra.antes), zona) : "",
  });
  const out: Record<string, boolean> = {};
  // Avisos al setter: el que lleva la llamada (por su nombre en el equipo).
  const setter = reglas.some((n) => n.para === "setter") ? await setterDe(cita as CitaFila & { atribucion_setter?: { a?: unknown[] } | null }) : null;
  for (const n of reglas) {
    const def = textoDefecto(n);
    const aLead = n.para === "lead";
    if (n.sin_respuesta && aLead && n.canal !== "slack" && await haContestado()) { out[n.id] = true; continue; }
    const eq = n.para === "setter" ? setter : closer;
    const v = vars(aLead ? zl : ZONA);
    let texto = rellenar(n.texto?.trim() || def.texto, v);
    // Escrito por la IA para esta persona (lee sus respuestas y su conversación). Si falla, sale el texto fijo.
    if (n.modo === "ia" && aLead && n.canal !== "slack") {
      try {
        texto = await flujos.textoIA({ tipo: "mensaje", para: "lead", canal: n.canal, modo: "ia", texto: n.texto?.trim() || def.texto,
          ia: { conversacion: n.ia?.conversacion !== false, instrucciones: n.ia?.instrucciones?.trim() || (momento === "recordatorio" ? "Recuérdale su llamada del {cuando} para que se conecte puntual." : "") } } as never, cita, v, n.canal);
      } catch (e) { console.error("aviso ia", n.id, e); }
    }
    const asunto = rellenar(n.asunto?.trim() || def.asunto, v).replace(/\*/g, "");
    let ok = false;
    try {
      if (n.canal === "slack") ok = await slack(cita.empresa_id, texto, n.desde);
      else if (n.canal === "email") {
        const para = aLead ? cita.email : eq?.email;
        const meet = momento === "cancelada" || momento === "no_asiste" ? null : cita.meet_url;
        if (para) ok = await email(cita.empresa_id, para, asunto, aLead ? emailLead(texto, momento === "cancelada" ? null : v.cuando, meet, n.enlaces ? gestionar : null) : emailEquipo(texto, meet), n.desde || "admin", closer);
      } else if (n.canal === "whatsapp") {
        const para = aLead ? cita.telefono : eq?.telefono;
        const conEnlace = n.enlaces && gestionar ? `${texto}\n\nCambiar la hora o cancelar: ${gestionar}` : texto;
        if (para) ok = await whatsapp(cita.empresa_id, n.desde || "empresa", para, conEnlace, closer, undefined, n.modo === "ia" && aLead);
      }
    } catch (e) { console.error("aviso", n.id, e); }
    out[n.id] = ok;
  }
  return out;
}
const marca = (ok: boolean) => (ok ? new Date().toISOString() : "error");

/** Recordatorios pendientes (cron). Por canal y destinatario solo se manda el más cercano que toque. */
/** Variables de los textos de una llamada (las mismas que en los avisos), en la zona horaria del lead. */
async function variablesCita(citaId: string): Promise<Record<string, string>> {
  const ctx = await contextoCita(citaId);
  if (!ctx) return {};
  const { cita, agenda, closer, preguntas } = ctx;
  const zona = cita.zona || ZONA, ini = new Date(cita.inicio);
  const gestionar = ACTIVAS.includes(cita.estado) ? `${APP_URL}/c/${cita.token}` : "";
  return {
    ...await varsLanz(agenda, cita.created_at),
    nombre: (cita.nombre ?? "").split(" ")[0] || "", nombre_completo: cita.nombre ?? "Lead", calendario: agenda?.nombre ?? "", closer: closer?.nombre ?? "",
    meet: cita.meet_url ?? "", enlace: gestionar, telefono: cita.telefono ?? "", email: cita.email ?? "", setter: cita.setter ?? "",
    no_cualifica: (cita.motivos ?? []).join(" · "), ficha: fichaDe(cita, agenda, closer, preguntas), motivo: "—", antes: "",
    cuando: `${fechaTxt(ini, zona)}${cita.zona ? ` (${zonaTxt(zona)})` : ""}`,
    fecha: ini.toLocaleDateString("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long" }),
    hora: ini.toLocaleTimeString("es-ES", { timeZone: zona, hour: "2-digit", minute: "2-digit" }),
  };
}
const flujos = motorFlujos({
  db: db as any,
  contexto: async (id) => { const c = await contextoCita(id); return c ? { cita: c.cita, agenda: c.agenda, closer: c.closer } : null; },
  variables: variablesCita,
  whatsapp: (eid, desde, para, texto, closer, media, porIA) => whatsapp(eid, desde, para, texto, closer, media, porIA),
  grupo: (p, ctx, vars) => crearGrupoWa(p, ctx, vars).catch((e) => ({ ok: false, detalle: "No se pudo crear el grupo: " + String((e as Error).message ?? e).slice(0, 200) })),
  email: (eid, para, asunto, texto, closer, desde) => email(eid, para, asunto, emailLead(texto, null, null, null), desde || "admin", closer),
});
/** Empieza los flujos sin hacer esperar a quien llama (el lead o el panel). */
function lanzarFlujos(citaId: string, disparador: "reservada" | "reagendada" | "cancelada" | "no_asiste") {
  const t = flujos.iniciar(citaId, disparador).catch((e) => console.error("flujos", e));
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(t); else return t;
}

async function enviarRecordatorios() {
  const ahora = Date.now();
  const { data: citas } = await db.from("mkt_citas").select("id,agenda_id,inicio,avisos,cualifica,cualificacion,estado,zona")
    .in("estado", ACTIVAS).gt("inicio", new Date(ahora).toISOString()).lt("inicio", new Date(ahora + 8 * 864e5).toISOString());
  if (!citas?.length) return { enviados: 0 };
  const ids = [...new Set(citas.map((c) => c.agenda_id).filter(Boolean))];
  const { data: ags } = await db.from("mkt_agendas").select("id,recordatorios,notificaciones").in("id", ids);
  let enviados = 0;
  for (const c of citas) {
    const ag = (ags ?? []).find((a) => a.id === c.agenda_id);
    if (!ag) continue;
    const avisos = (c.avisos ?? {}) as Record<string, unknown>;
    const inicio = Date.parse(c.inicio);
    // Cada uno en su hora, salvo en las horas en que no se escribe (hora de quien lo recibe).
    const zonaDe = (n: { para: string; canal: string }) => (n.para === "lead" && n.canal !== "slack" ? c.zona || ZONA : ZONA);
    const toca = notificacionesDe(ag as Agenda).filter((n) => n.momento === "recordatorio" && aplica(n, c) && !avisos[`n_${n.id}`] && !avisos[`email_${n.antes_min}`]
      && ahora >= envioRecordatorio(n, inicio, zonaDe(n)) && !enSilencio(ahora, n.silencio, zonaDe(n)));
    if (!toca.length) continue;
    const grupos = new Map<string, typeof toca>();
    for (const n of toca) grupos.set(`${n.canal}|${n.para}`, [...(grupos.get(`${n.canal}|${n.para}`) ?? []), n]);
    const mandar = [...grupos.values()].map((g) => g.sort((a, b) => (a.antes_min ?? 0) - (b.antes_min ?? 0))[0].id);
    // Se marca antes de mandar: si el envío tarda, el siguiente cron no lo repite.
    const marcas = Object.fromEntries(toca.map((n) => [`n_${n.id}`, mandar.includes(n.id) ? "enviando" : "saltado"]));
    await db.from("mkt_citas").update({ avisos: { ...avisos, ...marcas } }).eq("id", c.id);
    const r = await avisar("recordatorio", c.id, {}, mandar);
    const { data: ya } = await db.from("mkt_citas").select("avisos").eq("id", c.id).single();
    await db.from("mkt_citas").update({ avisos: { ...(ya?.avisos ?? {}), ...Object.fromEntries(Object.entries(r).map(([k, ok]) => [`n_${k}`, marca(ok)])) } }).eq("id", c.id);
    enviados += Object.values(r).filter(Boolean).length;
  }
  return { enviados };
}

/** Avisos «X después» (de reservar, cambiar, cancelar o no presentarse) que ya tocan. Si la llamada ya no está en ese punto, no se mandan. */
async function enviarPendientes() {
  const ahora = Date.now();
  const { data: citas } = await db.from("mkt_citas").select("id,estado,inicio,avisos").not("avisos->pend", "is", null).limit(300);
  let enviados = 0;
  for (const c of citas ?? []) {
    const av = (c.avisos ?? {}) as Record<string, any>;
    const pend = { ...(av.pend ?? {}) } as Record<string, { at: string; m: Momento }>;
    const tocan = Object.entries(pend).filter(([, x]) => Date.parse(x.at) <= ahora);
    if (!tocan.length) continue;
    for (const [id] of tocan) delete pend[id];
    const resto = Object.keys(pend).length ? pend : undefined;
    const { pend: _p, ...sin } = av;
    await db.from("mkt_citas").update({ avisos: resto ? { ...sin, pend: resto } : sin }).eq("id", c.id);
    const sigue = (m: Momento) => m === "no_asiste" ? c.estado === "no_asiste" : m === "cancelada" ? c.estado === "cancelada"
      : ACTIVAS.includes(c.estado) && Date.parse(c.inicio) > ahora;
    const porMomento = new Map<Momento, string[]>();
    for (const [id, x] of tocan) if (sigue(x.m)) porMomento.set(x.m, [...(porMomento.get(x.m) ?? []), id]);
    for (const [m, ids] of porMomento) {
      const r = await avisar(m, c.id, {}, ids).catch((e) => { console.error("pendientes", e); return {} as Record<string, boolean>; });
      enviados += Object.values(r).filter(Boolean).length;
    }
  }
  return enviados;
}

/** Avisos por cambios (cancelada, reagendada, no se presenta) que dejó el disparador de mkt_citas. */
async function procesarCola() {
  const { data: cola } = await db.from("mkt_avisos_cola").select("*").is("procesado_at", null).order("created_at").limit(30);
  let hechos = 0;
  for (const x of cola ?? []) {
    // Se reclama la fila (si otra ejecución ya la cogió, no se repite).
    const { data: mia } = await db.from("mkt_avisos_cola").update({ procesado_at: new Date().toISOString() }).eq("id", x.id).is("procesado_at", null).select("id");
    if (!mia?.length) continue;
    const r = x.momento === "confirmada" ? {} as Record<string, boolean> : await avisar(x.momento as Momento, x.cita_id, x.datos ?? {});
    if (["reagendada", "cancelada", "no_asiste", "confirmada"].includes(x.momento)) await flujos.iniciar(x.cita_id, x.momento as "reagendada").catch((e) => console.error("flujos", e));
    const { data: c } = await db.from("mkt_citas").select("avisos,agenda_id,inicio").eq("id", x.cita_id).maybeSingle();
    if (c) {
      let avisos = { ...(c.avisos ?? {}) } as Record<string, unknown>;
      if (x.momento === "reagendada") {
        // Nueva hora → los recordatorios vuelven a empezar (los que ya «tocarían» se dan por avisados con este cambio).
        const { data: ag } = await db.from("mkt_agendas").select("recordatorios,notificaciones").eq("id", c.agenda_id).maybeSingle();
        avisos = Object.fromEntries(Object.entries(avisos).filter(([k]) => !/^(n_rec|email_\d)/.test(k) && !(ag && notificacionesDe(ag as Agenda).some((n) => n.momento === "recordatorio" && k === `n_${n.id}`))));
        for (const n of ag ? notificacionesDe(ag as Agenda).filter((n) => n.momento === "recordatorio") : []) if (Date.now() >= Date.parse(c.inicio) - (n.antes_min ?? 0) * 60e3) avisos[`n_${n.id}`] = "cambio";
      }
      for (const [k, ok] of Object.entries(r)) avisos[`${x.momento}_${k}`] = marca(ok);
      await db.from("mkt_citas").update({ avisos }).eq("id", x.cita_id);
    }
    hechos++;
  }
  return { cola: hechos };
}

/** Datos del navegador del lead al reservar, para que Meta lo empareje mejor (IP, navegador, cookies _fbp/_fbc y la página). */
function pixelCtx(req: Request, px: any): Record<string, string> {
  const s = (v: unknown, n = 300) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
  const ip = s(req.headers.get("x-forwarded-for")?.split(",")[0], 60) ?? s(req.headers.get("cf-connecting-ip"), 60);
  const o: Record<string, string | null> = { ip, ua: s(req.headers.get("user-agent")), fbp: s(px?.fbp, 120), fbc: s(px?.fbc, 300), url: s(px?.url, 500) };
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as Record<string, string>;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion");
  let body: any = {};
  try { body = await req.json(); } catch { /* sin cuerpo */ }

  try {
    if (accion === "recordatorios") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      const cola = await procesarCola();
      const pasos = await flujos.procesar().catch((e) => { console.error("flujos", e); return 0; });
      const despues = await enviarPendientes().catch((e) => { console.error("pendientes", e); return 0; });
      return json({ ...(await enviarRecordatorios()), ...cola, flujos: pasos, despues });
    }
    // La llamada ha cambiado de estado (lo avisa un trigger de la base de datos): envíos a píxeles configurados para ese estado.
    if (accion === "pixel") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      const { data: c } = await db.from("mkt_citas").select("agenda_id,estado").eq("id", String(body.cita ?? "")).maybeSingle();
      if (!c?.agenda_id || c.estado !== body.estado) return json({ enviados: 0 });
      const { data: ag } = await db.from("mkt_agendas").select("*").eq("id", c.agenda_id).maybeSingle();
      return json({ enviados: ag ? await enviarPixeles(db, ag as Agenda, String(body.cita), { tipo: "estado", estado: c.estado }) : 0 });
    }
    // ── Acceso a la app: el admin invita (JWT) o la persona pide su enlace desde /login ──
    if (accion === "invitar") {
      const eid = String(body.empresa ?? "");
      const correo = String(body.email ?? "").trim().toLowerCase();
      const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
      const { data: u } = jwt ? await db.auth.getUser(jwt) : { data: { user: null } };
      if (!u?.user) return json({ error: "Sin sesión" }, 401);
      const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", u.user.id).maybeSingle();
      if (m?.rol !== "admin") return json({ error: "Solo un administrador puede invitar" }, 403);
      if (!(await empresaDeAcceso(correo, eid))) return json({ error: "Ese email no está en Usuarios" }, 400);
      const { data: yo } = await db.from("mkt_equipo").select("nombre").eq("empresa_id", eid).eq("user_id", u.user.id).limit(1).maybeSingle();
      const tipo = await enviarAcceso(eid, correo, (yo?.nombre as string | undefined)?.split(" ")[0] ?? null);
      return json({ ok: true, tipo });
    }
    if (accion === "acceso") {
      const correo = String(body.email ?? "").trim().toLowerCase();
      // Siempre la misma respuesta: no se dice si el email existe.
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        const eid = await empresaDeAcceso(correo);
        if (eid) { try { await enviarAcceso(eid, correo, null); } catch (e) { console.error("acceso", correo, e); } }
      }
      return json({ ok: true });
    }
    // ── Enlace del lead (/c/<token>) para cambiar la hora o cancelar, siempre con motivo ──
    if (accion === "cita" || accion === "cita_huecos" || accion === "cancelar" || accion === "reagendar") {
      const token = String(body.token ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(token)) return json({ error: "Enlace no válido" }, 400);
      const { data: c0 } = await db.from("mkt_citas").select("*").eq("token", token).maybeSingle();
      if (!c0) return json({ error: "No encontramos esta llamada" }, 404);
      const cita = c0 as CitaFila & { historial: unknown[] };
      const { data: ag } = cita.agenda_id ? await db.from("mkt_agendas").select("*").eq("id", cita.agenda_id).maybeSingle() : { data: null };
      const { data: cl } = cita.equipo_id ? await db.from("mkt_equipo").select("*").eq("id", cita.equipo_id).maybeSingle() : { data: null };
      // Pendiente de reagenda: el lead puede elegir hora nueva con su enlace aunque la antigua ya haya pasado (no puede cancelarla otra vez).
      const reagenda = cita.estado === POR_REAGENDAR;
      const puede = (reagenda || (ACTIVAS.includes(cita.estado) && Date.parse(cita.inicio) > Date.now())) && !!ag;
      if (accion === "cita") {
        return json({ nombre: (cita.nombre ?? "").split(" ")[0], inicio: cita.inicio, fin: cita.fin, estado: cita.estado, calendario: ag?.nombre ?? "", closer: (cl?.nombre ?? "").split(" ")[0],
          zona: cita.zona || ZONA, meet_url: ACTIVAS.includes(cita.estado) ? cita.meet_url : null, puede, duracion_min: ag?.duracion_min ?? 60 });
      }
      if (!puede) return json({ error: cita.estado === "cancelada" ? "Esta llamada ya está cancelada" : "Esta llamada ya no se puede cambiar. Escríbenos por WhatsApp." }, 400);
      const motivo = String(body.motivo ?? "").trim().slice(0, 500);
      if (accion !== "cita_huecos" && motivo.length < 3) return json({ error: "Cuéntanos el motivo, por favor" }, 400);
      // Desde el chat de la app (setter con sesión): el cambio queda como hecho por el equipo, no por el lead.
      const jwtEq = req.headers.get("authorization")?.replace(/^Bearer /, "");
      const { data: uEq } = jwtEq && jwtEq.split(".").length === 3 ? await db.auth.getUser(jwtEq).catch(() => ({ data: { user: null } })) : { data: { user: null } };
      const { data: mEq } = uEq?.user ? await db.from("mkt_miembros").select("rol").eq("empresa_id", cita.empresa_id).eq("user_id", uEq.user.id).maybeSingle() : { data: null };
      const { data: yoEq } = mEq ? await db.from("mkt_equipo").select("nombre").eq("empresa_id", cita.empresa_id).eq("user_id", uEq!.user!.id).maybeSingle() : { data: null };
      const quienEq = mEq ? (yoEq?.nombre?.split(" ")[0] ?? uEq!.user!.email ?? "El equipo") : null;
      const historial = Array.isArray(cita.historial) ? cita.historial : [];

      if (accion === "cancelar") {
        if (reagenda) return json({ error: "Esta llamada está pendiente de nueva hora: elige una o escríbenos por WhatsApp." }, 400);
        await tocarEvento(cita.empresa_id, cl as Persona | null, cita.google_event_id, "cancelar");
        await db.from("mkt_citas").update({ estado: "cancelada", updated_at: new Date().toISOString(),
          historial: [...historial, { t: new Date().toISOString(), tipo: "cancelada", por: "lead", motivo }] }).eq("id", cita.id);
        await notaLead(db, cita.empresa_id, cita as CitaFila & { persona_id?: string | null }, `🚫 Ha cancelado su llamada del ${fechaTxt(new Date(cita.inicio))}. Motivo: «${motivo}»`, { minutos: 5 });
        await procesarCola();
        return json({ ok: true });
      }

      const { a } = await agendaDe(cita.enlace || (ag as Agenda).slug).catch(() => agendaDe((ag as Agenda).slug));
      const { huecos, equipo } = await huecosDe(a);
      if (accion === "cita_huecos") return json({ huecos: huecos.filter((h) => h.inicio !== new Date(cita.inicio).toISOString()).map((h) => ({ inicio: h.inicio })) });

      // reagendar
      const h = huecos.find((x) => x.inicio === new Date(String(body.inicio)).toISOString());
      if (!h) return json({ error: "Esa hora ya no está libre. Elige otra, por favor." }, 409);
      const inicio = new Date(h.inicio), fin = new Date(inicio.getTime() + a.duracion_min * 60e3);
      const mismo = cita.equipo_id && h.libres.includes(cita.equipo_id);
      const closerId = mismo ? cita.equipo_id! : elegirCloser(a, h.libres, {})!;
      const nuevo = equipo.find((p) => p.id === closerId)!;
      const cambios: Record<string, unknown> = { inicio: inicio.toISOString(), fin: fin.toISOString(), updated_at: new Date().toISOString(),
        historial: [...historial, { t: new Date().toISOString(), tipo: "reagendada", por: quienEq ? "equipo" : "lead", ...(quienEq ? { quien: uEq!.user!.email ?? null } : {}), motivo, antes: cita.inicio }] };
      if (reagenda) {
        cita.estado = estadoAlReagendar(cita.estado, ((ag as { tipo?: string | null }).tipo ?? "leads") === "leads", quienEq ? "setter" : "lead", !!(cita as { fup_at?: string | null }).fup_at);
        Object.assign(cambios, { estado: cita.estado, fup_at: null });
      }
      if (mismo && cita.google_event_id) {
        await tocarEvento(cita.empresa_id, cl as Persona | null, cita.google_event_id, { inicio, fin });
      } else {
        // Otro closer: se quita el evento del anterior y se crea en el calendario del nuevo.
        await tocarEvento(cita.empresa_id, cl as Persona | null, cita.google_event_id, "borrar");
        const ev = await crearEvento(a, nuevo, inicio, fin, { citaId: cita.id, estado: cita.estado, nombre: cita.nombre, email: cita.email, telefono: cita.telefono, instagram: cita.instagram, motivos: cita.motivos ?? [], respuestas: cita.respuestas ?? [] });
        Object.assign(cambios, { equipo_id: closerId, google_event_id: ev?.id ?? null, meet_url: ev?.meet ?? null });
      }
      await db.from("mkt_citas").update(cambios).eq("id", cita.id);
      await notaLead(db, cita.empresa_id, cita as CitaFila & { persona_id?: string | null },
        `🔁 ${quienEq ? `${quienEq} le ha cambiado la llamada` : reagenda ? "Ha elegido nueva hora" : "Ha cambiado su llamada"}: ${reagenda ? "" : "del " + fechaTxt(new Date(cita.inicio)) + " "}al ${fechaTxt(inicio)} con ${nuevo.nombre.split(" ")[0]}. Motivo: «${motivo}»`, { minutos: 5 });
      await procesarCola();
      return json({ ok: true, inicio: inicio.toISOString(), fin: fin.toISOString(), closer: nuevo.nombre.split(" ")[0] });
    }

    // ── «Revisar calendario» (admin o editor): cada hora de los próximos días, libre o con el motivo ──
    if (accion === "revisar") {
      const eid = String(body.empresa ?? "");
      const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
      const { data: u } = jwt ? await db.auth.getUser(jwt) : { data: { user: null } };
      if (!u?.user) return json({ error: "Sin sesión" }, 401);
      const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", u.user.id).maybeSingle();
      if (!m || !["admin", "editor"].includes(m.rol)) return json({ error: "Sin permiso" }, 403);
      const { data: ag } = await db.from("mkt_agendas").select("*").eq("empresa_id", eid).eq("id", String(body.agenda ?? "")).maybeSingle();
      if (!ag) return json({ error: "Calendario no encontrado" }, 404);
      const a = conEnlace(ag as Agenda, String(body.enlace ?? ""));
      const dias = Math.min(42, Math.max(1, Number(body.dias) || 7));
      // desde (AAAA-MM-DD): primer día a revisar (la vista de calendario pide su semana o su mes). Vacío = hoy.
      const desde = /^\d{4}-\d{2}-\d{2}$/.test(String(body.desde ?? "")) ? String(body.desde) : undefined;
      const hastaDias = Math.ceil(((desde ? Date.parse(desde + "T00:00:00Z") : Date.now()) - Date.now()) / 864e5) + dias + 1;
      const { equipo, ocupado } = await ocupadoDe(a, null, Math.max(hastaDias, a.ventana_dias * 3 + 14) + 1, true);
      const avisos: string[] = [];
      if (!a.activo) avisos.push(a.enlace ? "Este enlace (o su calendario) está desactivado: no deja reservar." : "El calendario está desactivado: no deja reservar.");
      for (const p of equipo) {
        if (!p.activo) avisos.push(`${p.nombre} está desactivado.`);
        else if (!p.google?.conectado) avisos.push(`${p.nombre} no tiene Google Calendar conectado: no se ve lo que tiene ocupado ni se crea la llamada en su calendario.`);
      }
      return json({ dias: revisarHuecos(a, equipo, ocupado, new Date(), ZONA, dias, desde), closers: equipo.map((p) => ({ id: p.id, nombre: p.nombre })), avisos, zona: ZONA,
        reglas: { duracion_min: a.duracion_min, intervalo_min: a.intervalo_min, antelacion_h: a.antelacion_h, ventana_dias: a.ventana_dias, por_hueco: a.por_hueco } });
    }

    // ── Desde la app: añadir una llamada a mano (cualquier día y hora, sin mirar huecos) ──
    if (accion === "panel_crear") {
      const eid = String(body.empresa ?? "");
      const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
      const { data: u } = jwt ? await db.auth.getUser(jwt) : { data: { user: null } };
      if (!u?.user) return json({ error: "Sin sesión" }, 401);
      const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", u.user.id).maybeSingle();
      if (!m) return json({ error: "Sin permiso" }, 403);
      // Setter desde el chat (📅 › Agendar yo): calendario por su enlace, hora entre las libres y closer según el reparto.
      const porSetter = !!body.slug && !body.equipo_id;
      let agSetter: Agenda | null = null;
      let equipoId = String(body.equipo_id ?? "");
      if (porSetter) {
        const r0 = await agendaDe(String(body.slug)).catch(() => null);
        if (!r0 || r0.a.empresa_id !== eid) return json({ error: "Ese calendario no existe o está desactivado" }, 400);
        agSetter = r0.a;
        // Calendario de clientes «solo su coach»: con el email y el teléfono de su ficha.
        const sc = await soloSuCoach(agSetter, { email: body.email, telefono: body.telefono });
        if (sc.bloquear) return json({ error: "No encontramos el coach de este cliente: ponle uno en su ficha o usa otro calendario." }, 400);
        agSetter = sc.a;
        const { huecos } = await huecosDe(agSetter);
        const h = huecos.find((x) => x.inicio === new Date(String(body.inicio ?? "")).toISOString());
        if (!h) return json({ error: "Esa hora ya no está libre. Elige otra." }, 409);
        const { data: rec } = await db.from("mkt_citas").select("equipo_id").neq("estado", "cancelada").eq("agenda_id", agSetter.id).gte("inicio", new Date(Date.now() - 30 * 864e5).toISOString());
        const cuenta: Record<string, number> = {};
        for (const c of rec ?? []) if (c.equipo_id) cuenta[c.equipo_id] = (cuenta[c.equipo_id] ?? 0) + 1;
        equipoId = elegirCloser(agSetter, h.libres, cuenta, { cualifica: true }) ?? "";
        body.duracion_min = agSetter.duracion_min;
      }
      const { data: per } = await db.from("mkt_equipo").select("*").eq("empresa_id", eid).eq("id", equipoId).maybeSingle();
      if (!per) return json({ error: "Elige quién hace la llamada" }, 400);
      // Quien solo ve puede añadirse llamadas a sí mismo (Mi agenda); como setter, agendar con el closer que toque.
      if (m.rol === "lector" && per.user_id !== u.user.id && !porSetter) return json({ error: "Solo puedes añadir llamadas tuyas" }, 403);
      const inicio = new Date(String(body.inicio ?? ""));
      if (isNaN(+inicio)) return json({ error: "Fecha no válida" }, 400);
      const dur = Math.min(480, Math.max(5, Math.round(Number(body.duracion_min) || 60)));
      const fin = new Date(inicio.getTime() + dur * 60e3);
      const { data: ag } = agSetter ? { data: agSetter } : body.agenda ? await db.from("mkt_agendas").select("*").eq("empresa_id", eid).eq("id", String(body.agenda)).maybeSingle() : { data: null };
      // Sin calendario: lo justo para crear el evento (título, tipo de llamada).
      const a: Agenda = agSetter ?? (ag ? conEnlace(ag as Agenda, String(body.enlace ?? "")) : null) ?? ({ id: "", empresa_id: eid, nombre: "Llamada", titulo_evento: null, tipo_llamada: null } as unknown as Agenda);
      const tipo = String(body.tipo ?? "").trim();
      if (tipo) a.tipo_llamada = tipo;
      const txt = (k: string, n = 200) => (String(body[k] ?? "").trim().slice(0, n) || null);
      let fijos = { nombre: txt("nombre"), email: txt("email")?.toLowerCase() ?? null, telefono: txt("telefono", 40), instagram: txt("instagram", 80) };
      let persona_id: string | null = null;
      if (body.persona_id) {
        const { data: pe } = await db.from("mkt_personas").select("id,nombre,email,telefono,instagram").eq("empresa_id", eid).eq("id", String(body.persona_id)).maybeSingle();
        if (pe) { persona_id = pe.id; fijos = { nombre: fijos.nombre ?? pe.nombre, email: fijos.email ?? pe.email, telefono: fijos.telefono ?? pe.telefono, instagram: fijos.instagram ?? pe.instagram }; }
      }
      const nota = txt("nota", 2000);
      const respuestas = nota ? [{ id: "nota", titulo: "Nota", valor: nota }] : [];
      // Agendada por el setter = ya cualificada por chat: entra como «Confirmada por setter» y el setter queda apuntado.
      const { data: yo } = porSetter ? await db.from("mkt_equipo").select("nombre").eq("empresa_id", eid).eq("user_id", u.user.id).maybeSingle() : { data: null };
      const estadoIni = porSetter ? "confirmada" : "agendada";
      const momento = porSetter ? (String(a.momento ?? "").slice(0, 80) || null) : null;
      const { data: cita, error } = await db.from("mkt_citas").insert({
        empresa_id: eid, agenda_id: ag?.id ?? null, equipo_id: per.id, inicio: inicio.toISOString(), fin: fin.toISOString(), estado: estadoIni, cualifica: null, motivos: [],
        ...fijos, ...(persona_id ? { persona_id } : {}), respuestas, atribucion: { origen: porSetter ? "setter" : "manual" }, enlace: ag ? (a as { enlace?: string | null }).enlace ?? null : null,
        ...(porSetter ? { setter: yo?.nombre ?? u.user.email ?? null, momento } : {}),
        historial: [{ t: new Date().toISOString(), tipo: porSetter ? "agendada_por_setter" : "creada_a_mano", por: "equipo", quien: u.user.email ?? null }],
      }).select("id").single();
      if (error) return json({ error: error.message }, 400);
      const ev = await crearEvento(a, per as Persona, inicio, fin, { citaId: cita.id, estado: estadoIni, ...fijos, motivos: [], respuestas });
      if (ev) await db.from("mkt_citas").update({ google_event_id: ev.id, meet_url: ev.meet }).eq("id", cita.id);
      // Avisos del calendario (confirmación al lead, Slack…) solo si se pide y hay calendario.
      if (ag && body.avisar) {
        const env = await avisar("reservada", cita.id);
        await db.from("mkt_citas").update({ avisos: Object.fromEntries(Object.entries(env).map(([k, ok]) => [`reservada_${k}`, marca(ok)])) }).eq("id", cita.id);
        await lanzarFlujos(cita.id, "reservada");
      }
      if (porSetter && ag) {
        // Nota en su conversación y envíos a píxeles como «pasada al closer».
        await notaLead(db, eid, fijos, `📅 ${yo?.nombre?.split(" ")[0] ?? "El setter"} le ha agendado llamada en «${a.nombre}»: ${fechaTxt(inicio)} con ${String(per.nombre).split(" ")[0]}.`, { minutos: 5 }).catch(() => null);
        if (momento && persona_id) await db.from("mkt_personas").update({ momento_embudo: momento }).eq("id", persona_id);
        if (a.pixeles?.length) await enviarPixeles(db, a, cita.id, { tipo: "estado", estado: "confirmada" }).catch((e) => console.error("pixeles", e));
      }
      await avisarDuplicada(cita.id).catch((e) => console.error("duplicada", e));
      return json({ ok: true, id: cita.id, meet_url: ev?.meet ?? null, sin_google: !per.google?.conectado, closer: per.nombre });
    }

    // ── Desde la app (admin, editor o el closer de la llamada): cambiar la hora y/o el closer de una llamada ──
    if (accion === "panel_huecos" || accion === "panel_mover") {
      const eid = String(body.empresa ?? "");
      const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
      const { data: u } = jwt ? await db.auth.getUser(jwt) : { data: { user: null } };
      if (!u?.user) return json({ error: "Sin sesión" }, 401);
      const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", u.user.id).maybeSingle();
      if (!m) return json({ error: "Sin permiso para cambiar llamadas" }, 403);
      const { data: c0 } = await db.from("mkt_citas").select("*").eq("empresa_id", eid).eq("id", String(body.cita ?? "")).maybeSingle();
      if (!c0) return json({ error: "Llamada no encontrada" }, 404);
      const cita = c0 as CitaFila & { historial: unknown[] };
      const destino = String(body.equipo_id || cita.equipo_id || "");
      // El closer (y su responsable) reagenda sus llamadas y solo entre él y su gente; quien edita, cualquiera.
      if (!["admin", "editor"].includes(m.rol) && !((await closerVe(jwt!, eid, cita.equipo_id)) && (destino === cita.equipo_id || (await closerVe(jwt!, eid, destino)))))
        return json({ error: "Solo puedes reagendar tus llamadas" }, 403);
      const { data: ag0 } = cita.agenda_id ? await db.from("mkt_agendas").select("*").eq("id", cita.agenda_id).maybeSingle() : { data: null };
      // Llamada suelta (sin calendario): no hay horas libres que proponer; se mueve al día y hora que se elija, con la misma duración.
      if (!ag0 && accion === "panel_huecos") return json({ huecos: [], sin_calendario: true });
      if (!ag0 && !body.fuera) return json({ error: "Esta llamada no tiene calendario: elige día y hora a mano." }, 400);
      const ag = ag0 ?? { id: "", empresa_id: eid, nombre: "Llamada", titulo_evento: null, tipo_llamada: null, enlaces: [], horario: null, tipo: "leads",
        duracion_min: Math.max(5, Math.round((Date.parse(cita.fin) - Date.parse(cita.inicio)) / 60e3)) };
      const { data: per } = await db.from("mkt_equipo").select("*").eq("empresa_id", eid).eq("id", destino).maybeSingle();
      if (!per) return json({ error: "Closer no encontrado" }, 404);
      // El calendario tal cual, pero solo con ese closer, sin antelación mínima y con dos semanas por delante.
      const base = conEnlace(ag as Agenda, cita.enlace ?? "");
      const a: Agenda = { ...base, miembros: [{ equipo_id: destino, prioridad: 1 }], antelacion_h: 0, ventana_dias: 14, solo_dias_disponibles: false, dia_extra: null };
      const { huecos } = ag0 ? await huecosDe(a, cita) : { huecos: [] as { inicio: string; libres: string[] }[] };
      if (accion === "panel_huecos") return json({ huecos: huecos.map((h) => h.inicio), duracion_min: a.duracion_min });

      const inicio = new Date(String(body.inicio));
      if (isNaN(+inicio)) return json({ error: "Fecha no válida" }, 400);
      if (!body.fuera && !huecos.some((h) => h.inicio === inicio.toISOString())) return json({ error: "A esa hora el closer no está libre. Elige otra o marca «fuera de su horario».", ocupado: true }, 409);
      const fin = new Date(inicio.getTime() + a.duracion_min * 60e3);
      const motivo = String(body.motivo ?? "").trim().slice(0, 500);
      const historial = Array.isArray(cita.historial) ? cita.historial : [];
      const mismoCloser = destino === cita.equipo_id;
      // Pendiente de reagenda, no asistió o cancelada: con otra hora vuelve a estar en pie y se quita el día para escribirle.
      const nuevoEstado = inicio.toISOString() === new Date(cita.inicio).toISOString() ? cita.estado : estadoAlReagendar(cita.estado, ((ag as { tipo?: string | null }).tipo ?? "leads") === "leads", "closer");
      const reagenda = nuevoEstado !== cita.estado;
      cita.estado = nuevoEstado;
      const { data: viejo } = cita.equipo_id && !mismoCloser ? await db.from("mkt_equipo").select("*").eq("id", cita.equipo_id).maybeSingle() : { data: per };
      const cambios: Record<string, unknown> = { inicio: inicio.toISOString(), fin: fin.toISOString(), updated_at: new Date().toISOString(),
        historial: [...historial, { t: new Date().toISOString(), tipo: mismoCloser ? "reagendada" : "cambio_closer", por: "equipo", quien: u.user.email ?? null, motivo: motivo || null,
          antes: cita.inicio, ...(mismoCloser ? {} : { closer_antes: cita.equipo_id, closer: destino }) }], ...(reagenda ? { estado: nuevoEstado, fup_at: null } : {}) };
      if (mismoCloser && cita.google_event_id) {
        await tocarEvento(eid, per as Persona, cita.google_event_id, { inicio, fin });
      } else {
        await tocarEvento(eid, viejo as Persona | null, cita.google_event_id, "borrar");
        const ev = ACTIVAS.includes(cita.estado) ? await crearEvento(a, per as Persona, inicio, fin, { citaId: cita.id, estado: cita.estado, nombre: cita.nombre, email: cita.email, telefono: cita.telefono, instagram: cita.instagram, motivos: cita.motivos ?? [], respuestas: cita.respuestas ?? [] }) : null;
        Object.assign(cambios, { equipo_id: destino, google_event_id: ev?.id ?? null, meet_url: ev?.meet ?? cita.meet_url ?? null });
      }
      const { error } = await db.from("mkt_citas").update(cambios).eq("id", cita.id);
      if (error) return json({ error: error.message }, 400);
      await procesarCola();
      return json({ ok: true, inicio: inicio.toISOString(), fin: fin.toISOString(), equipo_id: destino });
    }

    const { a, f, frm } = await agendaDe(body.slug);
    const pre: Prellamada = (a as Agenda & { prellamada?: Prellamada }).prellamada ?? {};

    // Clic del lead en un botón de la página de confirmación → nota en su conversación.
    if (accion === "clic") {
      const { data: c } = await db.from("mkt_citas").select("id,persona_id,nombre,email,telefono,instagram,created_at").eq("id", String(body.cita ?? "")).eq("agenda_id", a.id).maybeSingle();
      if (c && Date.now() - Date.parse(c.created_at) < 3 * 864e5) {
        await notaLead(db, a.empresa_id, { persona_id: c.persona_id, email: c.email, telefono: c.telefono, instagram: c.instagram },
          `🖱 Ha pulsado «${String(body.que ?? "un botón").slice(0, 80)}» en la página de confirmación.`, { minutos: 10, crear: false });
      }
      return json({ ok: true });
    }

    if (accion === "info") {
      if (!body.prueba) await db.rpc("mkt_agenda_contar", { aid: a.id, que: "visita", enl: a.enlace ?? "" });
      // Enlace personal del lead (?l=…, creado desde su chat): sus datos para no pedírselos y nota «ha abierto su enlace».
      const el = await enlaceLead(body.l, a.empresa_id), onb = await deOnboarding(body.onb, a.empresa_id);
      if (el) {
        if (!body.prueba) {
          await db.from("mkt_enlaces_lead").update({ clics: (el.clics ?? 0) + 1, abierto_at: new Date().toISOString() }).eq("codigo", el.codigo);
          await notaLead(db, a.empresa_id, { persona_id: el.persona_id, ...el.p }, `👀 Ha abierto su enlace personal para reservar «${a.nombre}»${el.por ? ` (se lo mandó ${el.por}${el.canal ? " por " + (el.canal === "IG" ? "Instagram" : "WhatsApp") : ""})` : ""}.`, { minutos: 60, crear: false });
        }
      }
      // Si sabemos quién es (enlace personal con sus datos o enlace de un recordatorio), queda la nota en su conversación.
      if (!body.prueba && !el) {
        const qn = body.quien ?? {};
        const rs = body.seguir ? await respuestaFrm(frm, body.seguir) : null;
        const ct = { nombre: limpio(qn.nombre) ?? rs?.nombre, email: limpio(qn.email) ?? rs?.email, telefono: limpio(qn.telefono, 40) ?? rs?.telefono, instagram: limpio(qn.instagram, 80) };
        if (ct.email || ct.telefono || ct.instagram) await notaLead(db, a.empresa_id, ct, `👀 Ha abierto el enlace para reservar «${a.nombre}»${rs ? " (desde el recordatorio, para seguir donde lo dejó)" : ""}.`, { minutos: 60, crear: false });
      }
      return json({ nombre: a.nombre, descripcion: conVars(a.descripcion, await varsLanz(a)), duracion_min: a.duracion_min, zona: ZONA, formulario: f ? formPublico(f) : null, apariencia: a.apariencia ?? null,
        // Formulario nuevo: la página carga sus preguntas de mkt-formularios con este slug. pasos = orden de la reserva.
        frm: frm ? { slug: frm.slug } : null, pasos: frm ? pasosDe(a) : PASOS_DEFECTO, whatsapp: frm ? pre.whatsapp ?? null : f?.ajustes?.whatsapp ?? null,
        quien: el ? el.p : onb ? { nombre: onb.nombre } : null, ...(onb ? { onb: true } : {}), por_coach: a.tipo === "clientes" && !!a.reparto_cfg?.solo_coach });
    }

    // El lead avanza un paso (eligió hora, dio sus datos o empezó/terminó las preguntas): se guarda en su respuesta
    // para medir hasta dónde llega la gente y para repescar a quien lo deja a medias. Sin token, se crea la respuesta.
    if (accion === "paso") {
      if (!frm) return json({ ok: true });
      const paso = ["calendario", "contacto", "preguntas"].includes(body.paso) ? body.paso : null;
      if (body.paso === "hora") { await db.rpc("mkt_agenda_contar", { aid: a.id, que: "hora", enl: a.enlace ?? "" }); if (!body.token) return json({ ok: true }); }
      const ct = body.contacto ?? {};
      const contacto = Object.fromEntries(Object.entries({ nombre: limpio(ct.nombre), email: limpio(ct.email)?.toLowerCase() ?? null, telefono: limpio(ct.telefono, 40) }).filter(([, v]) => v));
      const r = await respuestaFrm(frm, body.token);
      // Deja sus datos (con un teléfono válido): nota en su conversación (se crea su ficha si no la tenía).
      const notaDatos = async (x: { nombre?: string | null; email?: string | null; telefono?: string | null }) => {
        if (paso === "contacto" && String(x.telefono ?? "").replace(/\D/g, "").length >= 9 && !body.prueba)
          await notaLead(db, a.empresa_id, { ...x, instagram: limpio(ct.instagram, 80) }, `✍️ Ha dejado sus datos para reservar «${a.nombre}» (aún no ha reservado).`, { minutos: 120 });
      };
      if (r) {
        await db.from("mkt_frm_respuestas").update({ agenda_id: a.id, ...(paso ? { paso } : {}), ...contacto, actividad_at: new Date().toISOString() }).eq("id", r.id);
        await notaDatos({ nombre: r.nombre, email: r.email, telefono: r.telefono, ...contacto });
        return json({ token: r.token });
      }
      const params: Record<string, string> = {};
      for (const [k, v] of Object.entries(body.params ?? {}).slice(0, 40)) if (typeof v === "string" && /^[\w-]{1,60}$/.test(k)) params[k] = v.slice(0, 300);
      // Enlace por el que reserva: el recordatorio de «lo dejó a medias» vuelve a ese mismo enlace (con su formulario).
      if (a.enlace) params.enlace = a.enlace;
      const t = nuevoToken();
      const { error } = await db.from("mkt_frm_respuestas").insert({ empresa_id: a.empresa_id, formulario_id: frm.id, token: t, version: frm.publicado_at, params,
        agenda_id: a.id, paso, ...contacto, user_agent: String(req.headers.get("user-agent") ?? "").slice(0, 300) });
      if (error) return json({ error: error.message }, 400);
      await notaDatos(contacto);
      return json({ token: t });
    }

    // Enlace de un recordatorio (?seguir=<token>): datos de contacto y si ya terminó las preguntas.
    if (accion === "retomar") {
      const r = await respuestaFrm(frm, body.token);
      if (!r || r.cita_id) return json({ token: null });
      return json({ token: r.token, nombre: r.nombre, email: r.email, telefono: r.telefono, completa: r.fase === "completa" });
    }

    // Cualificación del formulario nuevo, en cuanto termina las preguntas (por si no se le deja reservar).
    if (accion === "comprobar" && frm) {
      const r = await respuestaFrm(frm, body.token);
      const q = cualificacionDe(r?.fase === "completa" ? r : null);
      const bloquear = q.c === "no_cualifica" && pre.no_cualifica === "bloquear";
      if (r?.fase === "completa" && !body.prueba) {
        const txt = { cualifica: "✅ Cualifica", setteo: "◐ Requiere setteo", no_cualifica: "❌ No cualifica" }[q.c];
        await notaLead(db, a.empresa_id, { nombre: r.nombre, email: r.email, telefono: r.telefono },
          `📝 Ha respondido las preguntas de «${a.nombre}»: ${txt}${q.motivos.length ? "\n· " + q.motivos.slice(0, 6).join("\n· ") : ""}${bloquear ? "\n(No se le deja reservar.)" : ""}`, { minutos: 30, crear: false });
      }
      return json({ bloquear, mensaje: bloquear ? (pre.mensaje_bloqueo || "Por lo que nos cuentas, ahora mismo no es el momento de una llamada. Si tienes dudas, escríbenos.") : null });
    }

    if (accion === "comprobar") {
      const motivos = f ? motivosNoCualifica(f.preguntas, body.respuestas ?? {}) : [];
      const bloquear = motivos.length > 0 && f?.ajustes?.si_no_cualifica === "bloquear";
      return json({ bloquear, mensaje: bloquear ? (f?.ajustes?.mensaje_bloqueo || "Por lo que nos cuentas, ahora mismo no es el momento de una llamada. Si tienes dudas, escríbenos.") : null });
    }

    if (accion === "huecos") {
      const o = await deOnboarding(body.onb, a.empresa_id), sc = await soloSuCoach(a, { l: body.l, onb: body.onb, email: o ? o.email : body.email, telefono: o ? o.telefono : body.telefono });
      if (sc.bloquear) return json({ huecos: [], sin_coach: true });
      const { huecos } = await huecosDe(sc.a);
      return json({ huecos: huecos.map((h) => ({ inicio: h.inicio })) });
    }

    if (accion === "reservar") {
      const r = (body.respuestas ?? {}) as Record<string, string | string[]>;
      const onb = await deOnboarding(body.onb, a.empresa_id), suyo: Record<string, string | null> = onb ? { nombre: onb.nombre, email: onb.email, telefono: onb.telefono, instagram: onb.instagram } : {};
      // De su onboarding: los datos de contacto se ponen aquí y no se exigen.
      const preguntas = (frm ? [] : f?.preguntas ?? []).map((p) => { if (!onb || !p.campo || !(p.campo in suyo)) return p; r[p.id] = suyo[p.campo] ?? ""; return { ...p, obligatoria: false }; });
      for (const p of preguntas) {
        const v = r[p.id];
        if (p.obligatoria && p.tipo !== "oculto" && (!v || (Array.isArray(v) ? !v.length : !String(v).trim()))) return json({ error: `Falta responder: ${p.titulo}` }, 400);
      }
      // Formulario nuevo: las respuestas ya están guardadas (y puntuadas) en su respuesta; aquí se lee cómo ha quedado.
      const rf = frm ? await respuestaFrm(frm, body.token) : null;
      if (frm && (!rf || rf.fase !== "completa")) return json({ error: "Faltan respuestas del formulario. Vuelve a las preguntas, por favor." }, 400);
      if (rf?.cita_id) return json({ error: "Ya tienes una llamada reservada con estas respuestas." }, 409);
      const q = frm ? cualificacionDe(rf) : null;
      const motivos = q ? q.motivos : f ? motivosNoCualifica(preguntas, r) : [];
      const noCualifica = q ? q.c === "no_cualifica" : motivos.length > 0;
      const accionNo = (frm ? pre.no_cualifica : f?.ajustes?.si_no_cualifica) ?? "avisar";
      if (noCualifica && accionNo === "bloquear") return json({ error: "No es posible reservar con estas respuestas" }, 400);
      const ctFrm = rf ? onb ? { nombre: onb.nombre, email: onb.email, telefono: onb.telefono, instagram: onb.instagram } : { nombre: limpio(body.contacto?.nombre) ?? rf.nombre, email: (limpio(body.contacto?.email) ?? rf.email)?.toLowerCase() ?? null, telefono: limpio(body.contacto?.telefono, 40) ?? rf.telefono, instagram: limpio(body.contacto?.instagram, 80)?.replace(/^@/, "") ?? null } : null;
      if (ctFrm && !onb && String(ctFrm.telefono ?? "").replace(/\D/g, "").length < 8) return json({ error: "Falta tu teléfono" }, 400);

      // Calendario de clientes «solo su coach»: la hora tiene que estar libre con su coach.
      const fj = frm ? {} as Record<string, string> : ordenar(preguntas, r).fijos;
      const sc = await soloSuCoach(a, { l: body.l, onb: body.onb, email: onb ? onb.email : ctFrm?.email ?? body.contacto?.email ?? fj.email, telefono: onb ? onb.telefono : ctFrm?.telefono ?? body.contacto?.telefono ?? fj.telefono });
      if (sc.bloquear) return json({ error: "No encontramos a tu coach con estos datos. Pídele que te mande su enlace, por favor." }, 400);
      const { huecos, equipo } = await huecosDe(sc.a);
      const h = huecos.find((x) => x.inicio === new Date(body.inicio).toISOString());
      if (!h) return json({ error: sc.coach ? "Esa hora no está libre con tu coach. Elige otra, por favor." : "Esa hora ya no está libre. Elige otra, por favor." }, 409);
      // Llamadas que lleva cada uno: las de los últimos N días (y las ya agendadas), de este calendario o de todos.
      const rc = a.reparto_cfg ?? {};
      let qr = db.from("mkt_citas").select("equipo_id").neq("estado", "cancelada").gte("inicio", new Date(Date.now() - Math.max(1, rc.llamadas_dias || 30) * 864e5).toISOString());
      qr = rc.llamadas_de === "todos" ? qr.in("equipo_id", a.miembros.map((m) => m.equipo_id)) : qr.eq("agenda_id", a.id);
      const { data: recientes } = await qr;
      const cuenta: Record<string, number> = {};
      for (const c of recientes ?? []) if (c.equipo_id) cuenta[c.equipo_id] = (cuenta[c.equipo_id] ?? 0) + 1;
      // Reparto por cualificación: % de cierre de cada persona (cerradas ÷ cerradas + no cerradas) en los últimos N días.
      let cierre: Record<string, { pct: number; n: number }> | undefined;
      if (a.reparto === "cualificacion" && a.reparto_cfg?.modo !== "manual" && h.libres.length > 1) {
        const { data: hechas } = await db.from("mkt_citas").select("equipo_id,estado").in("equipo_id", a.miembros.map((m) => m.equipo_id)).in("estado", CON_RESULTADO).gte("inicio", new Date(Date.now() - (a.reparto_cfg?.dias || 90) * 864e5).toISOString());
        cierre = porcentajesCierre(hechas ?? []);
      }
      let leadCualifica: boolean | null = q ? q.c === "cualifica" : (frm || f) ? !noCualifica : null;
      // Lead «bueno» por puntuación (no tan absoluto como cualifica sí/no): por encima de la media del formulario o de un mínimo.
      const crit = a.reparto_cfg?.criterio;
      // Nota de lead que aprende de quién compra (en las llamadas hechas de este calendario).
      const respPre = rf ? respuestasLegibles(frm!, rf.respuestas ?? {}) : ordenar(preguntas, r).respuestas;
      const { data: nl } = await db.rpc("mkt_nota_lead_calc", { aid: a.id, resp: respPre }).then((x) => x, () => ({ data: null }));
      const notaCalc = nl as { nota: number | null; frase: string } | null;
      if (a.reparto === "cualificacion" && crit === "nota" && notaCalc?.nota != null && leadCualifica !== false) leadCualifica = notaCalc.nota >= Number(a.reparto_cfg?.nota_min ?? 6);
      if (a.reparto === "cualificacion" && rf && q && q.c !== "no_cualifica" && (crit === "media" || crit === "minimo")) {
        const pts = Number(rf.puntos_total ?? 0);
        if (crit === "minimo") leadCualifica = pts >= Number(a.reparto_cfg?.minimo ?? 0);
        else {
          const { data: otras } = await db.from("mkt_frm_respuestas").select("puntos_total").eq("formulario_id", frm!.id).eq("fase", "completa").neq("id", rf.id)
            .gte("created_at", new Date(Date.now() - (a.reparto_cfg?.dias || 90) * 864e5).toISOString()).limit(5000);
          const xs = (otras ?? []).map((o) => Number(o.puntos_total ?? 0));
          leadCualifica = xs.length >= 5 ? pts > xs.reduce((s2, v) => s2 + v, 0) / xs.length : q.c === "cualifica";
        }
        // «Que cualifique Y tenga más puntos»: las dos cosas.
        if (a.reparto_cfg?.con_cualifica && q.c !== "cualifica") leadCualifica = false;
      }
      const closerId = elegirCloser(a, h.libres, cuenta, { cualifica: leadCualifica, cierre })!;
      const closer = equipo.find((p) => p.id === closerId)!;

      const ord = ordenar(preguntas, r);
      const respuestas = rf ? respuestasLegibles(frm!, rf.respuestas ?? {}) : ord.respuestas;
      const fijos: Record<string, string> = rf ? Object.fromEntries(Object.entries(ctFrm!).filter(([, v]) => v)) as Record<string, string> : onb ? { ...ord.fijos, ...Object.fromEntries(Object.entries(suyo).filter(([, v]) => v)) as Record<string, string> } : ord.fijos;
      const inicio = new Date(h.inicio), fin = new Date(inicio.getTime() + a.duracion_min * 60e3);
      const atribucion = Object.fromEntries(Object.entries(body.atribucion ?? {}).slice(0, 20).map(([k, v]) => [k.slice(0, 40), String(v).slice(0, 200)]));
      // Con esto su onboarding sabe que la ha reservado, aunque aún falte su email o su teléfono (se ponen en la cita al saberlos).
      delete atribucion.onb; if (onb) atribucion.onb = onb.id;
      // Momento del embudo: el del enlace o, si el mismo enlace sale en varios sitios, ?momento= en la dirección.
      const elr = await enlaceLead(atribucion.l, a.empresa_id);
      const momento = String(a.momento || atribucion.momento || elr?.momento || "").slice(0, 80) || null;
      const estado = noCualifica ? (accionNo === "cancelar" ? "cancelada" : "pendiente_setteo") : q?.c === "setteo" ? "pendiente_setteo" : "agendada";
      const { data: cita, error } = await db.from("mkt_citas").insert({
        empresa_id: a.empresa_id, agenda_id: a.id, equipo_id: closerId, inicio: inicio.toISOString(), fin: fin.toISOString(), estado,
        cualifica: frm || f ? !noCualifica : null, motivos, ...(q ? { cualificacion: q.c, frm_respuesta_id: rf!.id } : {}), nombre: fijos.nombre ?? null, email: fijos.email ?? null, telefono: fijos.telefono ?? null,
        instagram: fijos.instagram ?? null, respuestas, atribucion, setter: a.setter, enlace: a.enlace, momento, ...(elr ? { persona_id: elr.persona_id } : onb?.persona_id ? { persona_id: onb.persona_id } : {}), nota_lead: notaCalc?.nota ?? null, nota_frase: notaCalc?.frase ?? null, zona: zonaValida(body.zona),
        pixel_ctx: pixelCtx(req, body.px),
      }).select("id").single();
      if (error) throw new Error(error.message);
      // instagram va solo a la cita (la respuesta del formulario no tiene esa columna).
      if (rf) { const { instagram: _ig, ...ct } = fijos; await db.from("mkt_frm_respuestas").update({ cita_id: cita.id, paso: "reservada", agenda_id: a.id, ...ct }).eq("id", rf.id); }
      // Nota en su conversación (y la llamada queda unida a su ficha).
      const pidNota = await notaLead(db, a.empresa_id, { nombre: fijos.nombre, email: fijos.email, telefono: fijos.telefono, instagram: fijos.instagram },
        `📅 Ha reservado llamada en «${a.nombre}»: ${fechaTxt(inicio)} con ${closer.nombre.split(" ")[0]}` +
        (estado === "cancelada" ? " (cancelada al momento: no cualifica)" : estado === "pendiente_setteo" ? " · pendiente de setteo" : "") + (momento ? ` · 📍 ${momento}` : "") + (notaCalc?.nota != null ? ` · nota de lead ${String(notaCalc.nota).replace(".", ",")}/10` : "") + ".", { minutos: 5 });
      if (pidNota) await db.from("mkt_citas").update({ persona_id: pidNota }).eq("id", cita.id).is("persona_id", null);
      // ¿Ya tenía otra llamada por hacer? Aviso a quien las gestiona.
      if (estado !== "cancelada") await avisarDuplicada(cita.id).catch((e) => console.error("duplicada", e));
      if (elr) await db.from("mkt_enlaces_lead").update({ cita_id: cita.id }).eq("codigo", elr.codigo);
      if (pidNota && momento) await db.from("mkt_personas").update({ momento_embudo: momento }).eq("id", pidNota);
      if (a.setter === "Atribución automática" && (a as { atribucion_id?: string | null }).atribucion_id) {
        await atribuirCita(cita.id, (a as { atribucion_id: string }).atribucion_id).catch((e) => console.error("atribucion", e));
      }
      // Contratación: une la reserva a la respuesta del candidato en el formulario de preselección (mismo email o teléfono).
      if (a.tipo === "contratacion" && a.frm_preseleccion_id) await unirCandidato(cita.id, a.frm_preseleccion_id, fijos.email ?? null, fijos.telefono ?? null).catch((e) => console.error("candidato", e));

      // Evento en el Google Calendar del closer, con Meet (si la cita sigue en pie).
      let meet: string | null = null;
      if (estado !== "cancelada") {
        const otros = modoDe(a) === "colectivo" ? equipo.filter((p) => p.id !== closerId && a.miembros.some((m) => m.equipo_id === p.id)) : [];
        const ev = await crearEvento(a, closer, inicio, fin, { citaId: cita.id, estado, ...fijos, motivos, respuestas, otros });
        if (ev) { meet = ev.meet; await db.from("mkt_citas").update({ google_event_id: ev.id, meet_url: meet }).eq("id", cita.id); }
      }

      // Avisos configurados en el calendario (confirmación al lead, al closer, Slack…).
      const env: Record<string, boolean> = estado === "cancelada" ? {} : await avisar("reservada", cita.id);
      // Los recordatorios que ya «tocarían» (reserva de última hora) se dan por enviados con la confirmación.
      const ya = Object.fromEntries(notificacionesDe(a).filter((n) => n.momento === "recordatorio" && Date.now() >= inicio.getTime() - (n.antes_min ?? 0) * 60e3).map((n) => [`n_${n.id}`, "confirmacion"]));
      const leadEmail = notificacionesDe(a).find((n) => n.momento === "reservada" && n.canal === "email" && n.para === "lead" && n.id in env);
      await db.from("mkt_citas").update({ avisos: { ...(leadEmail ? { confirmacion: marca(env[leadEmail.id]) } : {}), ...Object.fromEntries(Object.entries(env).map(([k, ok]) => [`reservada_${k}`, marca(ok)])), ...ya } }).eq("id", cita.id);

      // Automatizaciones de prellamada «cuando reserva».
      if (estado !== "cancelada") await lanzarFlujos(cita.id, "reservada");
      // Envíos a píxeles «al reservar» (Meta, webhooks…), sin hacer esperar al lead.
      if (a.pixeles?.length) {
        const px = enviarPixeles(db, a, cita.id, { tipo: "reserva" }).catch((e) => console.error("pixeles", e));
        const er = (globalThis as any).EdgeRuntime;
        if (er?.waitUntil) er.waitUntil(px); else await px;
      }

      const msg = a.gracias?.mensaje || MENSAJE_GRACIAS;
      const res: ResultadoReserva = q ? q.c : noCualifica ? "no_cualifica" : "cualifica";
      const pf = paginaFin(a.gracias, res), vl = await varsLanz(a);
      return json({ ok: true, cita: cita.id, titulo: conVars(a.gracias?.titulo || TITULO_GRACIAS, vl), mensaje: conVars(msg, vl), url: pf.url && conVars(pf.url, vl), bloques: conVars(pf.bloques, vl), resultado: res, nombre: fijos.nombre ?? null, meet_url: meet,
        inicio: inicio.toISOString(), fin: fin.toISOString(), calendario: a.nombre, closer: closer.nombre.split(" ")[0], whatsapp: (frm ? pre.whatsapp : f?.ajustes?.whatsapp) ?? null });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
