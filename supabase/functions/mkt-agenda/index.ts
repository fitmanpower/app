// Agenda pública de Ventas (la usa la página de reserva /r/<slug>, sin sesión).
//   POST ?accion=info       {slug}                      datos de la agenda y su formulario (sin las reglas)
//   POST ?accion=comprobar  {slug, respuestas}          ¿se le deja reservar? (reglas del formulario)
//   POST ?accion=huecos     {slug}                      horas libres (horario de cada closer + su Google Calendar + citas)
//   POST ?accion=reservar   {slug, inicio, respuestas, atribucion, zona}
// Despliegue con verify_jwt = false (es pública). Escribe con service role.
import { createClient } from "npm:@supabase/supabase-js@2";
import { ACTIVAS, calcularHuecos, conEnlace, conTelefono, elegirCloser, formPublico, motivosNoCualifica, origenDe, tituloEvento, type Agenda, type Formulario, type Ocupado, type Persona, type Pregunta } from "./logica.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const ZONA = "Europe/Madrid";

async function agendaDe(slugIn: string) {
  const slug = String(slugIn ?? "").toLowerCase();
  let { data: a } = await db.from("mkt_agendas").select("*").eq("slug", slug).maybeSingle();
  // Si no es el enlace principal, se busca entre los enlaces de cada calendario.
  if (!a) ({ data: a } = await db.from("mkt_agendas").select("*").contains("enlaces", JSON.stringify([{ slug }])).limit(1).maybeSingle());
  if (!a || !a.activo) throw new Error("Esta agenda no existe o no está disponible ahora mismo");
  const { data: f } = a.formulario_id ? await db.from("mkt_formularios").select("*").eq("id", a.formulario_id).maybeSingle() : { data: null };
  const form = (f as Formulario) ?? null;
  // El teléfono siempre es obligatorio.
  const conTel = form ? { ...form, preguntas: conTelefono(form.preguntas ?? []) } : { id: "", empresa_id: a.empresa_id, nombre: "", preguntas: conTelefono([{ id: "nombre", tipo: "texto", titulo: "Nombre completo", obligatoria: true, campo: "nombre" }]), ajustes: {} } as Formulario;
  return { a: conEnlace(a as Agenda, slug), f: conTel };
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

async function huecosDe(a: Agenda) {
  const ids = a.miembros.map((m) => m.equipo_id);
  if (!ids.length) return { huecos: [], equipo: [] as Persona[] };
  const ahora = new Date(), hasta = new Date(ahora.getTime() + (a.ventana_dias * 3 + 14 + (a.dia_extra?.activo ? 21 : 0)) * 864e5);
  const { data: eq } = await db.from("mkt_equipo").select("*").in("id", ids).eq("activo", true);
  const equipo = (eq ?? []) as Persona[];
  const [{ data: citas }, google] = await Promise.all([
    db.from("mkt_citas").select("equipo_id,agenda_id,inicio,fin").in("equipo_id", ids).in("estado", ACTIVAS).gte("fin", ahora.toISOString()).lt("inicio", hasta.toISOString()),
    ocupadoGoogle(a.empresa_id, equipo, ahora, hasta),
  ]);
  // Una cita de la app ya está en su Google Calendar: se quita el evento de Google con la misma hora para no contarla dos veces.
  const deApp: Ocupado[] = (citas ?? []).map((c) => ({ equipo_id: c.equipo_id, agenda_id: c.agenda_id, inicio: Date.parse(c.inicio), fin: Date.parse(c.fin) }));
  const g = google.filter((o) => !deApp.some((c) => c.equipo_id === o.equipo_id && c.inicio === o.inicio && c.fin === o.fin));
  return { huecos: calcularHuecos(a, equipo, [...deApp, ...g], ahora, ZONA), equipo };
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

async function slack(eid: string, texto: string) {
  const { data: c } = await db.from("mkt_credenciales").select("secreto").eq("empresa_id", eid).eq("herramienta", "slack").maybeSingle();
  if (!c?.secreto) return;
  await fetch(c.secreto, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: texto }) }).catch((e) => console.error("slack", e));
}

// ───── Emails: desde el Gmail del admin (si está configurado) y, si no, por Resend ─────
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
  if (!r.ok) { console.error("gmail", r.status, (await r.text()).slice(0, 200)); return false; }
  return true;
}
async function email(eid: string, para: string, asunto: string, html: string) {
  if (!para) return false;
  const { data: c } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "resend").maybeSingle();
  const d = (c?.datos ?? {}) as { from?: string; gmail?: string; gmail_nombre?: string; reply_to?: string };
  // 1) Desde el Gmail elegido (llega desde un buzón real, casi nunca a spam y las respuestas van a ese correo).
  if (d.gmail) {
    try { if (await enviarGmail(eid, d.gmail.trim().toLowerCase(), d.gmail_nombre || "FitManPower", para, asunto, html)) return true; }
    catch (e) { console.error("gmail", e); }
  }
  // 2) Respaldo: Resend.
  if (!c?.secreto) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: `Bearer ${c.secreto}`, "content-type": "application/json" },
    body: JSON.stringify({ from: d.from || "FitManPower <agenda@avisos.fitmanpower.com>", to: [para], subject: asunto, html, text: aTexto(html), ...((d.reply_to || d.gmail) ? { reply_to: d.reply_to || d.gmail } : {}) }),
  });
  if (!r.ok) { console.error("resend", r.status, (await r.text()).slice(0, 200)); return false; }
  return true;
}
/** Versión en texto plano del email (sin ella, Gmail lo manda más a spam). */
const aTexto = (html: string) => html.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, "$2: $1").replace(/<(br|\/p|\/h\d|\/div|\/tr|\/li)[^>]*>/g, "\n").replace(/<[^>]+>/g, "")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
const LOGO_URL = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/mkt-portadas/marca/logo.webp`;
function plantilla(titulo: string, nombre: string | null, cuando: string, meet: string | null, texto: string) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1d2433">
  <img src="${LOGO_URL}" alt="FitManPower" width="90" style="display:block;margin:10px 0 18px">
  <h2 style="margin:0 0 12px;font-size:22px">${esc(titulo)}</h2>
  <p style="font-size:15px;line-height:1.5">${nombre ? `Hola, ${esc(nombre.split(" ")[0])}:` : "Hola:"}</p>
  <p style="font-size:15px;line-height:1.5">${esc(texto)}</p>
  <div style="background:#fffaf0;border:1px solid #fde6a3;border-radius:8px;padding:14px 18px;margin:16px 0;font-size:15px">
    <b>📅 ${esc(cuando)}</b><br>Videollamada por Google Meet</div>
  ${meet ? `<p><a href="${meet}" style="display:inline-block;background:#f9b900;color:#111;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">Entrar a la videollamada</a></p>` : ""}
  <p style="font-size:13px;color:#667085;line-height:1.5">Si no puedes asistir, respóndenos por WhatsApp para cambiar la hora. Si no te presentas y no nos avisas, no podremos ofrecerte otra oportunidad.</p></div>`;
}
const antesTxt = (m: number) => (m >= 1440 && m % 1440 === 0 ? (m === 1440 ? "mañana" : `en ${m / 1440} días`) : m >= 60 && m % 60 === 0 ? `en ${m / 60} h` : `en ${m} minutos`);

/** Recordatorios por email pendientes (cron cada 5 min). Se marca cada uno en mkt_citas.avisos para no repetirlo. */
async function enviarRecordatorios() {
  const ahora = Date.now();
  const { data: citas } = await db.from("mkt_citas").select("id,empresa_id,agenda_id,inicio,nombre,email,meet_url,avisos,estado")
    .in("estado", ACTIVAS).not("email", "is", null).gt("inicio", new Date(ahora).toISOString()).lt("inicio", new Date(ahora + 8 * 864e5).toISOString());
  if (!citas?.length) return { enviados: 0 };
  const ids = [...new Set(citas.map((c) => c.agenda_id).filter(Boolean))];
  const { data: ags } = await db.from("mkt_agendas").select("id,recordatorios").in("id", ids);
  let enviados = 0;
  for (const c of citas) {
    const recs = ((ags ?? []).find((a) => a.id === c.agenda_id)?.recordatorios ?? []) as { canal: string; antes_min: number }[];
    const inicio = Date.parse(c.inicio);
    // Solo el recordatorio más cercano que toque (si se reserva tarde no se mandan todos de golpe).
    const toca = recs.filter((r) => r.canal === "email" && ahora >= inicio - r.antes_min * 60e3 && !(c.avisos ?? {})[`email_${r.antes_min}`]).sort((a, b) => a.antes_min - b.antes_min);
    if (!toca.length) continue;
    const r = toca[0];
    const marcas = Object.fromEntries(toca.map((x) => [`email_${x.antes_min}`, new Date().toISOString()]));
    // Un recordatorio no se manda si faltan más de 5 min de diferencia con lo previsto y ya se mandó la confirmación hace nada.
    const ok = await email(c.empresa_id, c.email, `Recordatorio: tu llamada es ${antesTxt(Math.round((inicio - ahora) / 60e3 / 5) * 5 || r.antes_min)}`,
      plantilla("Recordatorio de tu llamada", c.nombre, fechaTxt(new Date(inicio)), c.meet_url, "Te recordamos tu llamada con el equipo de FitManPower. Conéctate 5 minutos antes desde un lugar tranquilo."));
    await db.from("mkt_citas").update({ avisos: { ...(c.avisos ?? {}), ...marcas, ...(ok ? {} : { [`email_${r.antes_min}_error`]: true }) } }).eq("id", c.id);
    if (ok) enviados++;
  }
  return { enviados };
}

const fechaTxt = (d: Date, zona = ZONA) => d.toLocaleString("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion");
  let body: any = {};
  try { body = await req.json(); } catch { /* sin cuerpo */ }

  try {
    if (accion === "recordatorios") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      return json(await enviarRecordatorios());
    }
    const { a, f } = await agendaDe(body.slug);

    if (accion === "info") {
      return json({ nombre: a.nombre, descripcion: a.descripcion, duracion_min: a.duracion_min, zona: ZONA, formulario: f ? formPublico(f) : null });
    }

    if (accion === "comprobar") {
      const motivos = f ? motivosNoCualifica(f.preguntas, body.respuestas ?? {}) : [];
      const bloquear = motivos.length > 0 && f?.ajustes?.si_no_cualifica === "bloquear";
      return json({ bloquear, mensaje: bloquear ? (f?.ajustes?.mensaje_bloqueo || "Por lo que nos cuentas, ahora mismo no es el momento de una llamada. Si tienes dudas, escríbenos.") : null });
    }

    if (accion === "huecos") {
      const { huecos } = await huecosDe(a);
      return json({ huecos: huecos.map((h) => ({ inicio: h.inicio })) });
    }

    if (accion === "reservar") {
      const r = (body.respuestas ?? {}) as Record<string, string | string[]>;
      const preguntas = f?.preguntas ?? [];
      for (const p of preguntas) {
        const v = r[p.id];
        if (p.obligatoria && p.tipo !== "oculto" && (!v || (Array.isArray(v) ? !v.length : !String(v).trim()))) return json({ error: `Falta responder: ${p.titulo}` }, 400);
      }
      const motivos = f ? motivosNoCualifica(preguntas, r) : [];
      const accionNo = f?.ajustes?.si_no_cualifica ?? "avisar";
      if (motivos.length && accionNo === "bloquear") return json({ error: "No es posible reservar con estas respuestas" }, 400);

      const { huecos, equipo } = await huecosDe(a);
      const h = huecos.find((x) => x.inicio === new Date(body.inicio).toISOString());
      if (!h) return json({ error: "Esa hora ya no está libre. Elige otra, por favor." }, 409);
      const { data: recientes } = await db.from("mkt_citas").select("equipo_id").eq("agenda_id", a.id).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString());
      const cuenta: Record<string, number> = {};
      for (const c of recientes ?? []) if (c.equipo_id) cuenta[c.equipo_id] = (cuenta[c.equipo_id] ?? 0) + 1;
      const closerId = elegirCloser(a, h.libres, cuenta)!;
      const closer = equipo.find((p) => p.id === closerId)!;

      const { respuestas, fijos } = ordenar(preguntas, r);
      const inicio = new Date(h.inicio), fin = new Date(inicio.getTime() + a.duracion_min * 60e3);
      const atribucion = Object.fromEntries(Object.entries(body.atribucion ?? {}).slice(0, 20).map(([k, v]) => [k.slice(0, 40), String(v).slice(0, 200)]));
      const estado = motivos.length ? (accionNo === "cancelar" ? "cancelada" : "pendiente_setteo") : "agendada";
      const { data: cita, error } = await db.from("mkt_citas").insert({
        empresa_id: a.empresa_id, agenda_id: a.id, equipo_id: closerId, inicio: inicio.toISOString(), fin: fin.toISOString(), estado,
        cualifica: f ? motivos.length === 0 : null, motivos, nombre: fijos.nombre ?? null, email: fijos.email ?? null, telefono: fijos.telefono ?? null,
        instagram: fijos.instagram ?? null, respuestas, atribucion, setter: a.setter, enlace: a.enlace,
      }).select("id").single();
      if (error) throw new Error(error.message);

      // Evento en el Google Calendar del closer, con Meet (si la cita sigue en pie).
      let meet: string | null = null;
      if (estado !== "cancelada" && closer.google?.conectado) {
        try {
          const t = await tokenGoogle(a.empresa_id, closer.id);
          if (t) {
            // Invitados: el lead (ya aceptada, para que le salga confirmada) y, si la cuenta de Google es compartida, el email del closer.
            const invitados = [
              fijos.email && { email: fijos.email, displayName: fijos.nombre, responseStatus: "accepted" },
              closer.email && closer.google?.email && closer.email.toLowerCase() !== closer.google.email.toLowerCase() && { email: closer.email, displayName: closer.nombre, responseStatus: "accepted" },
            ].filter(Boolean);
            const ev = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calDe(closer.google))}/events?conferenceDataVersion=1&sendUpdates=all`, {
              method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
              body: JSON.stringify({
                summary: tituloEvento(a.titulo_evento, { lead: fijos.nombre, calendario: a.nombre, closer: closer.nombre }),
                description: [
                  ...[motivos.length ? `⚠️ NO CUALIFICA: ${motivos.join(" · ")}` : "", fijos.telefono && `Teléfono: ${fijos.telefono}`, fijos.email && `Email: ${fijos.email}`, fijos.instagram && `Instagram: ${fijos.instagram}`].filter(Boolean),
                  "",
                  ...respuestas.filter((x) => x.valor && x.valor.length).map((x) => `${x.titulo}: ${Array.isArray(x.valor) ? x.valor.join(", ") : x.valor}`),
                ].join("\n"),
                start: { dateTime: inicio.toISOString() }, end: { dateTime: fin.toISOString() },
                attendees: invitados, guestsCanInviteOthers: false,
                conferenceData: { createRequest: { requestId: cita.id, conferenceSolutionKey: { type: "hangoutsMeet" } } },
              }),
            });
            const j = await ev.json();
            if (j.id) {
              meet = j.hangoutLink ?? j.conferenceData?.entryPoints?.find((e: any) => e.entryPointType === "video")?.uri ?? null;
              await db.from("mkt_citas").update({ google_event_id: j.id, meet_url: meet }).eq("id", cita.id);
            } else console.error("evento google", j.error);
          }
        } catch (e) { console.error("evento google", e); }
      }

      const cuando = fechaTxt(inicio);
      const nombreEnlace = (a.enlaces ?? []).find((e) => e.slug === a.enlace)?.nombre;
      const cab = [
        `*Nombre:* ${fijos.nombre ?? "—"}`, fijos.telefono && `*Teléfono:* ${fijos.telefono}`, fijos.email && `*Email:* ${fijos.email}`, fijos.instagram && `*Instagram:* ${fijos.instagram}`,
        `*Calendario:* ${a.nombre}${nombreEnlace ? ` · ${nombreEnlace}` : ""}`, `*Fecha:* ${cuando}`, `*Closer:* ${closer.nombre}`, a.setter && `*Setter:* ${a.setter}`,
      ].filter(Boolean).join("\n");
      const form = respuestas.filter((x) => !preguntas.find((p) => p.id === x.id)?.campo && preguntas.find((p) => p.id === x.id)?.tipo !== "oculto")
        .map((x) => `• _${x.titulo}:_ ${Array.isArray(x.valor) ? x.valor.join(", ") || "—" : x.valor || "—"}`).join("\n");
      const ocultas = preguntas.filter((p) => p.tipo === "oculto").map((p) => [p.corto || p.titulo, String(r[p.id] ?? "")] as [string, string]).filter(([, v]) => v);
      const origen = [...origenDe(atribucion), ...ocultas.filter(([k]) => !origenDe(atribucion).some(([k2]) => k2 === k))];
      const texto = [
        motivos.length ? `⚠️ *LLAMADA PENDIENTE DE SETTEO*${estado === "cancelada" ? " (cancelada)" : ""}` : "✅ *NUEVA LLAMADA AGENDADA*",
        cab,
        motivos.length ? `*No cualifica por:* ${motivos.join(" · ")}` : "",
        form && `*Formulario*\n${form}`,
        origen.length ? `*Origen*\n${origen.map(([k, v]) => `• _${k}:_ ${v}`).join("\n")}` : "*Origen:* sin datos en el enlace",
        motivos.length ? "*Siguiente paso:* escríbele y decide si se mantiene o se cancela." : "*Siguiente paso:* escríbele para confirmar.",
      ].filter(Boolean).join("\n\n");
      await slack(a.empresa_id, texto);
      if (estado !== "cancelada" && fijos.email) {
        const ok = await email(a.empresa_id, fijos.email, `Tu llamada con FitManPower: ${fechaTxt(inicio, body.zona || ZONA)}`,
          plantilla(a.gracias?.titulo || "¡Tu llamada está reservada!", fijos.nombre ?? null, `${fechaTxt(inicio, body.zona || ZONA)} (${String(body.zona || ZONA).replace(/_/g, " ")})`, meet,
            a.gracias?.mensaje || "Te escribiremos por WhatsApp para confirmar la llamada. Asegúrate de estar en un lugar tranquilo y conéctate 5 minutos antes."));
        // Los recordatorios que ya «tocarían» (reserva de última hora) se dan por enviados con la confirmación.
        const ya = Object.fromEntries((a.recordatorios ?? []).filter((r) => Date.now() >= inicio.getTime() - r.antes_min * 60e3).map((r) => [`email_${r.antes_min}`, "confirmacion"]));
        await db.from("mkt_citas").update({ avisos: { confirmacion: ok ? new Date().toISOString() : "error", ...ya } }).eq("id", cita.id);
      }

      // Aviso por email al closer (Google no avisa al dueño del calendario de los eventos que crea la app).
      if (estado !== "cancelada" && closer.email) {
        const filas = [["Lead", fijos.nombre ?? "—"], ["Teléfono", fijos.telefono], ["Email", fijos.email], ["Instagram", fijos.instagram], ["Calendario", a.nombre + (nombreEnlace ? ` · ${nombreEnlace}` : "")], ["Setter", a.setter]]
          .filter(([, v]) => v).map(([k, v]) => `<tr><td style="color:#667085;padding:3px 12px 3px 0">${k}</td><td><b>${esc(String(v))}</b></td></tr>`).join("");
        const resp = respuestas.filter((x) => !preguntas.find((p) => p.id === x.id)?.campo && preguntas.find((p) => p.id === x.id)?.tipo !== "oculto" && x.valor && x.valor.length)
          .map((x) => `<li><i>${esc(x.titulo)}:</i> ${esc(Array.isArray(x.valor) ? x.valor.join(", ") : x.valor)}</li>`).join("");
        await email(a.empresa_id, closer.email, `${motivos.length ? "⚠️ Pendiente de setteo" : "Nueva llamada"}: ${fijos.nombre ?? "Lead"} · ${cuando}`,
          `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1d2433">
  <img src="${LOGO_URL}" alt="FitManPower" width="90" style="display:block;margin:10px 0 18px">
  <h2 style="margin:0 0 6px;font-size:20px">${motivos.length ? "⚠️ Llamada pendiente de setteo" : "✅ Nueva llamada agendada"}</h2>
  <p style="font-size:15px;margin:0 0 14px">📅 <b>${esc(cuando)}</b></p>
  ${motivos.length ? `<p style="background:#fff4e5;border-radius:8px;padding:10px 14px;font-size:14px">No cualifica por: ${esc(motivos.join(" · "))}</p>` : ""}
  <table style="font-size:14px;border-collapse:collapse">${filas}</table>
  ${resp ? `<h3 style="font-size:15px;margin:16px 0 6px">Formulario</h3><ul style="font-size:14px;line-height:1.5;padding-left:18px">${resp}</ul>` : ""}
  ${meet ? `<p><a href="${meet}" style="display:inline-block;background:#f9b900;color:#111;text-decoration:none;font-weight:bold;padding:10px 18px;border-radius:8px">Abrir Google Meet</a></p>` : ""}
  <p><a href="https://team.fitmanpower.com/ventas/mi-agenda" style="color:#1d2433">Ver en Mi agenda</a></p></div>`);
      }

      const msg = a.gracias?.mensaje || "Te escribiremos por WhatsApp para confirmar la llamada. Asegúrate de estar en un lugar tranquilo y conéctate 5 minutos antes.";
      return json({ ok: true, titulo: a.gracias?.titulo || "¡Tu llamada está reservada!", mensaje: msg, url: a.gracias?.url || null, meet_url: meet,
        inicio: inicio.toISOString(), fin: fin.toISOString(), calendario: a.nombre, closer: closer.nombre.split(" ")[0], whatsapp: f?.ajustes?.whatsapp ?? null });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
