// Agenda pública de Ventas (la usa la página de reserva /r/<slug>, sin sesión).
//   POST ?accion=info       {slug}                      datos de la agenda y su formulario (sin las reglas)
//   POST ?accion=comprobar  {slug, respuestas}          ¿se le deja reservar? (reglas del formulario)
//   POST ?accion=huecos     {slug}                      horas libres (horario de cada closer + su Google Calendar + citas)
//   POST ?accion=reservar   {slug, inicio, respuestas, atribucion, zona}
// Despliegue con verify_jwt = false (es pública). Escribe con service role.
import { createClient } from "npm:@supabase/supabase-js@2";
import { ACTIVAS, calcularHuecos, elegirCloser, formPublico, motivosNoCualifica, type Agenda, type Formulario, type Ocupado, type Persona, type Pregunta } from "./logica.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const ZONA = "Europe/Madrid";

async function agendaDe(slug: string) {
  const { data: a } = await db.from("mkt_agendas").select("*").eq("slug", String(slug ?? "").toLowerCase()).maybeSingle();
  if (!a || !a.activo) throw new Error("Esta agenda no existe o no está disponible ahora mismo");
  const { data: f } = a.formulario_id ? await db.from("mkt_formularios").select("*").eq("id", a.formulario_id).maybeSingle() : { data: null };
  return { a: a as Agenda, f: (f as Formulario) ?? null };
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
/** Horas ocupadas en el Google Calendar de cada closer conectado. */
async function ocupadoGoogle(eid: string, personas: Persona[], desde: Date, hasta: Date): Promise<Ocupado[]> {
  const out: Ocupado[] = [];
  await Promise.all(personas.filter((p) => p.google?.conectado).map(async (p) => {
    try {
      const t = await tokenGoogle(eid, p.id);
      if (!t) return;
      const r = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
        method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
        body: JSON.stringify({ timeMin: desde.toISOString(), timeMax: hasta.toISOString(), items: [{ id: "primary" }] }),
      });
      const j = await r.json();
      for (const b of j.calendars?.primary?.busy ?? []) out.push({ equipo_id: p.id, inicio: Date.parse(b.start), fin: Date.parse(b.end), agenda_id: "google" });
    } catch (e) { console.error("freebusy", p.id, e); }
  }));
  return out;
}

async function huecosDe(a: Agenda) {
  const ids = a.miembros.map((m) => m.equipo_id);
  if (!ids.length) return { huecos: [], equipo: [] as Persona[] };
  const ahora = new Date(), hasta = new Date(ahora.getTime() + (a.ventana_dias * 3 + 14) * 864e5);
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

const fechaTxt = (d: Date, zona = ZONA) => d.toLocaleString("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion");
  let body: any = {};
  try { body = await req.json(); } catch { /* sin cuerpo */ }

  try {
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
        instagram: fijos.instagram ?? null, respuestas, atribucion, setter: a.setter,
      }).select("id").single();
      if (error) throw new Error(error.message);

      // Evento en el Google Calendar del closer, con Meet (si la cita sigue en pie).
      let meet: string | null = null;
      if (estado !== "cancelada" && closer.google?.conectado) {
        try {
          const t = await tokenGoogle(a.empresa_id, closer.id);
          if (t) {
            const ev = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all", {
              method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
              body: JSON.stringify({
                summary: `${fijos.nombre ?? "Lead"} - ${a.nombre}`,
                description: [
                  ...[motivos.length ? `⚠️ NO CUALIFICA: ${motivos.join(" · ")}` : "", fijos.telefono && `Teléfono: ${fijos.telefono}`, fijos.email && `Email: ${fijos.email}`, fijos.instagram && `Instagram: ${fijos.instagram}`].filter(Boolean),
                  "",
                  ...respuestas.filter((x) => x.valor && x.valor.length).map((x) => `${x.titulo}: ${Array.isArray(x.valor) ? x.valor.join(", ") : x.valor}`),
                ].join("\n"),
                start: { dateTime: inicio.toISOString() }, end: { dateTime: fin.toISOString() },
                attendees: fijos.email ? [{ email: fijos.email, displayName: fijos.nombre }] : [],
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
      const lineas = [
        `*Nombre:* ${fijos.nombre ?? "—"}`, fijos.telefono && `*Teléfono:* ${fijos.telefono}`, fijos.instagram && `*Instagram:* ${fijos.instagram}`,
        `*Agenda:* ${a.nombre}`, `*Fecha:* ${cuando}`, `*Closer:* ${closer.nombre}`, a.setter && `*Setter:* ${a.setter}`,
      ].filter(Boolean).join("\n");
      await slack(a.empresa_id, motivos.length
        ? `⚠️ *LLAMADA PENDIENTE DE SETTEO*${estado === "cancelada" ? " (cancelada)" : ""}\n${lineas}\n*No cualifica por:* ${motivos.join(" · ")}\n*Siguiente paso:* escríbele y decide si se mantiene o se cancela.`
        : `✅ *NUEVA LLAMADA AGENDADA*\n${lineas}\n*Siguiente paso:* escríbele para confirmar.`);

      const msg = a.gracias?.mensaje || `Tu llamada es el ${fechaTxt(inicio, body.zona || ZONA)}. Te escribiremos por WhatsApp para confirmarla.`;
      return json({ ok: true, mensaje: msg, url: a.gracias?.url || null, meet_url: meet });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
