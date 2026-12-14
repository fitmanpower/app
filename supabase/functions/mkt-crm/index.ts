// CRM: lo que la app necesita del exterior para la ficha de cada persona.
//   POST ?accion=conversacion  (JWT de un miembro, body {empresa, persona}) lee en directo de Instagram las conversaciones de esa persona.
//                              No se guarda el texto en la base de datos: se lee cada vez que se abre.
//   POST ?accion=sheet         (cabecera x-sync-key o JWT de admin, body {empresa?}) importa la hoja «📞 Llamadas» del Dashboard
//                              a mkt_crm_llamadas y enlaza cada llamada con su persona. Se usará una vez, al pasar la app al equipo
//                              (Carlos lo pedirá); necesita una credencial «sheets» de Google con permiso spreadsheets.readonly.
// Despliegue con verify_jwt = false: la función valida el JWT o la clave del cron.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const G = "https://graph.facebook.com/v23.0";
const TOKEN = Deno.env.get("META_IG_TOKEN") ?? "";
const SHEET_LLAMADAS = { id: "15uDoW6IdBB2nb8GmxsJawlLh5AcRYqXdCtFG4RnnDYs", pestana: "📞 Llamadas" };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });

async function miembro(req: Request, eid: string, admin = false) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (admin && m.rol !== "admin")) throw new Error("Sin acceso");
  return data.user.id;
}
async function cred(eid: string, h: string) {
  const { data } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", h).maybeSingle();
  return data as { secreto: string; datos: Record<string, any> } | null;
}

// ───── Conversación de Instagram en directo ─────
async function g(url: string) {
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (j.error) throw new Error(`${j.error.code}: ${j.error.message}`);
  return j;
}
const paginas = new Map<string, string>();
async function tokenPagina(igId: string) {
  if (paginas.has(igId)) return paginas.get(igId)!;
  const j = await g(`${G}/me/accounts?fields=id,access_token,instagram_business_account&limit=100&access_token=${TOKEN}`);
  const p = (j.data ?? []).find((x: any) => x.instagram_business_account?.id === igId) ?? (j.data ?? [])[0];
  if (!p) throw new Error("Sin página de Facebook vinculada a Instagram");
  paginas.set(igId, p.access_token);
  return p.access_token as string;
}
type Mensaje = { at: string; nos: boolean; texto: string; story?: string | null; adjunto?: string | null };
async function conversacion(convId: string, pt: string, yo: { id: string; username: string }): Promise<Mensaje[]> {
  let url: string | null = `${G}/${convId}/messages?fields=created_time,from,message,story,reply_to,attachments{image_data,video_data,file_url}&limit=100&access_token=${pt}`;
  const out: Mensaje[] = [];
  for (let n = 0; url && n < 20; n++) { // hasta 2.000 mensajes
    const d = await g(url);
    for (const x of d.data ?? []) {
      const s = x.story?.reply_to ?? x.story?.mention ?? x.reply_to?.story ?? null;
      const a = x.attachments?.data?.[0];
      out.push({
        at: x.created_time, nos: x.from?.id === yo.id || x.from?.username === yo.username, texto: x.message || "",
        story: s ? String(s.link ?? s.url ?? "story") : null,
        adjunto: a ? (a.image_data?.url ?? a.video_data?.url ?? a.file_url ?? "adjunto") : null,
      });
    }
    url = d.paging?.next ?? null;
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

// ───── Hoja 📞 Llamadas ─────
async function tokenSheets(eid: string) {
  const c = await cred(eid, "sheets"), app = await cred(eid, "google_app");
  if (!c || !app) throw new Error("Conecta Google Sheets en Configuración → Conexiones");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: app.datos.client_id, client_secret: app.secreto, refresh_token: c.secreto, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error("Google no dio acceso a la hoja: vuelve a conectar Google Sheets");
  return { token: j.access_token as string, hoja: c.datos?.hoja ?? SHEET_LLAMADAS.id, pestana: c.datos?.pestana ?? SHEET_LLAMADAS.pestana };
}

const t = (s?: string) => { const x = (s ?? "").trim(); return !x || x.startsWith("#") || x === "FORMULA" ? null : x; };
/** «16/08/2026 14:56:00» (hora de España) → ISO con su desfase. */
function fecha(s?: string): string | null {
  const m = (s ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  const [, d, mo, y, h = "0", mi = "0", se = "0"] = m;
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se);
  // Desfase de Madrid ese día (CET/CEST).
  const madrid = new Date(new Date(utc).toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
  const enUtc = new Date(new Date(utc).toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(utc - (madrid.getTime() - enUtc.getTime())).toISOString();
}
const dia = (s?: string) => { const m = (s ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null; };
const num = (s?: string) => { const x = (s ?? "").replace(/[€\s ]/g, ""); if (!x || x.startsWith("#")) return null; const n = Number(x.replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
const boo = (s?: string) => ({ TRUE: true, FALSE: false } as Record<string, boolean>)[(s ?? "").trim().toUpperCase()] ?? null;
const ETIQ_CUALI: Record<string, string> = { "Tiempo siguiendonos": "Tiempo siguiéndonos", "Rel. Comida": "Relación con la comida", "Rel. Ejercicio": "Relación con el ejercicio", "Peso y Altura": "Peso y altura", "Info Relevante": "Info relevante", "Dispuesto asistir": "Dispuesta a asistir" };
const CUALI = ["Tiempo siguiendonos", "Trabajo", "Rel. Comida", "Rel. Ejercicio", "Peso y Altura", "Inversión pasada", "Disposición a invertir", "Patologías", "Info Relevante", "Dispuesto asistir", "Dispuesta a empezar", "Dispuesta a cambiar de entrenador", "Ha visto webinar"];
const ATRIB = ["Resumen captación", "Anuncio origen", "Ángulo", "Canal", "Anuncio", "Anuncio ID", "Ángulo anuncio", "Frío/Templado", "Enlace anuncio", "Registro→agenda (h)", "Protagonista", "Audiencia (conjunto)", "Campaña", "Tipo de atribución", "Publicación IG"];

async function huella(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function importarHoja(eid: string) {
  const { token, hoja, pestana } = await tokenSheets(eid);
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${hoja}/values/${encodeURIComponent(`'${pestana}'!A1:BZ`)}?valueRenderOption=FORMATTED_VALUE`, { headers: { authorization: `Bearer ${token}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message ?? `Google Sheets ${r.status}`);
  const [cab, ...filas] = (j.values ?? []) as string[][];
  if (!cab) throw new Error("La hoja está vacía");
  const norm = (x: string) => x.replace(/\s+/g, " ").trim().toLowerCase();
  // Columna por su título exacto (o, si no, la primera que empieza así: «Comisión closer (TOTAL)»).
  const col = (n: string) => { const k = norm(n), e = cab.findIndex((x) => norm(x) === k); return e >= 0 ? e : cab.findIndex((x) => norm(x).startsWith(k)); };
  const I: Record<string, number> = {};
  for (const n of ["Nombre", "Móvil", "Email", "Instagram", "Fecha agenda", "Fecha llamada", "Setter", "Enlace conversación", "Closer", "Sistema Captación", "Subtipo", "Estado",
    "Observaciones", "¿FUp?", "Fecha FUp", "¿Cerrada?", "Oferta", "¿Pago en Follow up?", "Fecha pago", "Inicio programa", "Coach", "Objetivo y notas", "Dar de Alta",
    "Recolectado", "Contratado", "Comisión setter", "Comisión closer", "ID Notion", "Tipo de avatar", ...CUALI, ...ATRIB]) I[n] = col(n);
  if (I["Nombre"] < 0 || I["Fecha llamada"] < 0) throw new Error("No encuentro las columnas Nombre y Fecha llamada en la hoja");
  const v = (f: string[], n: string) => (I[n] >= 0 ? f[I[n]] : undefined);
  const vistas = new Set<string>();
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < filas.length; i++) {
    const f = filas[i];
    if (!["Nombre", "Móvil", "Email", "Instagram"].some((n) => t(v(f, n)))) continue;
    let clave = await huella([(v(f, "Nombre") ?? "").trim().toLowerCase(), (v(f, "Email") ?? "").trim().toLowerCase(), (v(f, "Móvil") ?? "").replace(/\D/g, ""), (v(f, "Fecha agenda") ?? "").trim()].join("|"));
    if (vistas.has(clave)) clave += "-" + (i + 2);
    vistas.add(clave);
    const conv = t(v(f, "Enlace conversación"));
    out.push({
      empresa_id: eid, clave, origen: "sheet", fila: i + 2,
      nombre: t(v(f, "Nombre")), telefono: t(v(f, "Móvil")), email: t(v(f, "Email")), instagram: t(v(f, "Instagram")),
      agenda_at: fecha(v(f, "Fecha agenda")), llamada_at: fecha(v(f, "Fecha llamada")), setter: t(v(f, "Setter")),
      conversacion_url: conv?.startsWith("http") ? conv : null, closer: t(v(f, "Closer")), sistema: t(v(f, "Sistema Captación")), subtipo: t(v(f, "Subtipo")),
      estado: t(v(f, "Estado")), observaciones: t(v(f, "Observaciones")), fup: t(v(f, "¿FUp?")), fup_at: dia(v(f, "Fecha FUp")),
      cerrada: t(v(f, "¿Cerrada?")), oferta: t(v(f, "Oferta")), pago_fup: boo(v(f, "¿Pago en Follow up?")), pago_at: dia(v(f, "Fecha pago")),
      inicio_programa: dia(v(f, "Inicio programa")), coach: t(v(f, "Coach")), objetivo: t(v(f, "Objetivo y notas")), alta: boo(v(f, "Dar de Alta")),
      recolectado: num(v(f, "Recolectado")), contratado: num(v(f, "Contratado")), comision_setter: num(v(f, "Comisión setter")), comision_closer: num(v(f, "Comisión closer")),
      cualificacion: Object.fromEntries(CUALI.map((n) => [ETIQ_CUALI[n] ?? n, t(v(f, n))]).filter(([, x]) => x)),
      atribucion: Object.fromEntries(ATRIB.map((n) => [n, t(v(f, n))]).filter(([, x]) => x)),
      avatar: t(v(f, "Tipo de avatar")), notion_id: t(v(f, "ID Notion")), actualizado: new Date().toISOString(),
    });
  }
  for (let i = 0; i < out.length; i += 300) {
    const { error } = await db.from("mkt_crm_llamadas").upsert(out.slice(i, i + 300), { onConflict: "empresa_id,clave" });
    if (error) throw new Error(error.message);
  }
  // Filas que ya no están en la hoja (borradas o cambiadas): fuera.
  const { data: viejas } = await db.from("mkt_crm_llamadas").select("id,clave").eq("empresa_id", eid).eq("origen", "sheet");
  const quitar = (viejas ?? []).filter((x) => !vistas.has(x.clave)).map((x) => x.id);
  for (let i = 0; i < quitar.length; i += 200) await db.from("mkt_crm_llamadas").delete().in("id", quitar.slice(i, i + 200));
  const { data: enl, error: e2 } = await db.rpc("mkt_crm_enlazar", { eid });
  if (e2) throw new Error(e2.message);
  await db.from("mkt_conexiones").upsert({ empresa_id: eid, herramienta: "sheets", estado: "ok", detalle: `Hoja de llamadas: ${out.length} filas importadas ${new Date().toLocaleString("es-ES", { timeZone: "Europe/Madrid" })}`, updated_at: new Date().toISOString() });
  return { filas: out.length, quitadas: quitar.length, enlazadas: enl };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion");
  const body = await req.json().catch(() => ({}));
  try {
    if (accion === "conversacion") {
      const eid = String(body.empresa ?? ""), pid = String(body.persona ?? "");
      await miembro(req, eid);
      const { data: leads } = await db.from("mkt_leads").select("canal,conv_id,primer_at").eq("empresa_id", eid).eq("persona_id", pid).order("primer_at");
      const { data: cuentas } = await db.from("mkt_ig_cuentas").select("ig_user_id,username").eq("empresa_id", eid).eq("activa", true);
      const cuenta = cuentas?.[0];
      const convs = [];
      for (const l of leads ?? []) {
        if (l.canal !== "IG" || !cuenta) continue;
        try {
          const pt = await tokenPagina(cuenta.ig_user_id);
          convs.push({ canal: "Instagram", conv_id: l.conv_id, mensajes: await conversacion(l.conv_id, pt, { id: cuenta.ig_user_id, username: cuenta.username }) });
        } catch (e) { convs.push({ canal: "Instagram", conv_id: l.conv_id, error: String((e as Error).message ?? e), mensajes: [] }); }
      }
      return json({ conversaciones: convs, cuenta: cuenta?.username ?? null });
    }
    if (accion === "sheet") {
      const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      const porCron = !!cfg?.valor && req.headers.get("x-sync-key") === cfg.valor;
      let empresas: string[];
      if (porCron) {
        const { data } = await db.from("mkt_credenciales").select("empresa_id").eq("herramienta", "sheets");
        empresas = (data ?? []).map((x) => x.empresa_id);
      } else {
        await miembro(req, String(body.empresa ?? ""), true);
        empresas = [String(body.empresa)];
      }
      const res: Record<string, unknown> = {};
      for (const eid of empresas) {
        try { res[eid] = await importarHoja(eid); } catch (e) {
          res[eid] = { error: String((e as Error).message ?? e) };
          await db.from("mkt_conexiones").upsert({ empresa_id: eid, herramienta: "sheets", estado: "error", detalle: String((e as Error).message ?? e).slice(0, 300), updated_at: new Date().toISOString() });
        }
      }
      return json(porCron ? res : res[empresas[0]]);
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
