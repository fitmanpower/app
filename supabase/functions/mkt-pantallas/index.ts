// Grabaciones de pantalla (nuestro propio «Loom»). El navegador graba y sube el vídeo y el audio por trozos al bucket mkt-pantallas;
// esta función hace lo que necesita IA o permisos de servidor:
//   POST ?accion=procesar {empresa, id}   (JWT, quien la grabó) junta el audio, lo transcribe, la IA resume y saca capítulos; si es feedback, avisa por email
//   POST ?accion=resumir {empresa, id}    (JWT, quien la grabó o admin) vuelve a hacer el resumen con la transcripción (p. ej. tras editarla)
//   POST ?accion=sop {empresa, id}        (JWT, quien puede verla) la IA escribe el SOP paso a paso con el segundo de cada paso (el navegador saca las capturas)
//   POST ?accion=publica {token}          (sin sesión) datos, comentarios y enlaces firmados de una grabación con el enlace público activado
//   POST ?accion=comentar {token, nombre, texto, s, emoji?} (sin sesión) comentario o reacción de quien la ve por el enlace; los comentarios avisan por email a quien la grabó
//   POST ?accion=repasar                  (cron cada 5 min, x-sync-key) termina las que se quedaron a medias
// Despliegue con verify_jwt = false (la página pública no tiene sesión): la función valida el JWT o la clave del cron.
// deno-lint-ignore-file no-explicit-any
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ia, json as jsonIA, LimiteIA } from "./ia.ts";
import { modelosGemini, olvidarSiRetirado, pensarGemini, probarOtro } from "./gemini-modelos.ts";
import { enviarPorGestores } from "./envio-email.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const CLAVE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GEMINI = Deno.env.get("GEMINI_API_KEY") ?? "";
const APP = Deno.env.get("APP_URL") ?? "https://team.fitmanpower.com";
const GM = "https://generativelanguage.googleapis.com";
const BUCKET = "mkt-pantallas";
const db: SupabaseClient = createClient(URL_SB, CLAVE);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
class Fallo extends Error {}
const EMOJIS = ["👍", "❤️", "😂", "😮", "👏", "🔥", "🙌", "🤔"];

type Linea = { s: number; t: string };
type Pan = {
  id: string; empresa_id: string; user_id: string; autor_nombre: string | null; autor_email: string | null; titulo: string; descripcion: string | null;
  tipo: "normal" | "sop" | "feedback"; estado: string; motivo: string | null; video: Record<string, any>; audio: Record<string, any>; poster: string | null;
  duracion_s: number | null; recortes: { a: number; b: number }[]; transcripcion: Linea[]; resumen: Record<string, any> | null; compartir: string; publico: boolean;
  grabacion_id: string | null; para_email: string | null; coach_email: string | null; para_nombre: string | null; avisado_at: string | null; intentos: number; updated_at: string;
};

async function usuario(req: Request, eid: string) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Fallo("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Fallo("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m) throw new Fallo("Sin permiso");
  return { id: data.user.id, email: (data.user.email ?? "").toLowerCase(), admin: m.rol === "admin" };
}
async function leer(eid: string, id: string): Promise<Pan> {
  const { data } = await db.from("mkt_pantallas").select("*").eq("id", id).eq("empresa_id", eid).maybeSingle();
  if (!data) throw new Fallo("Grabación no encontrada");
  return data as Pan;
}
const puedeVer = (p: Pan, u: { id: string; email: string; admin: boolean }) =>
  u.admin || p.user_id === u.id || (p.para_email ?? "").toLowerCase() === u.email || (p.coach_email ?? "").toLowerCase() === u.email || (p.compartir === "empresa" && p.tipo !== "feedback");

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const textoDe = (l: Linea[]) => l.map((x) => `[${mmss(x.s)}] ${x.t}`).join("\n");

// ───── Audio: juntar los trozos y transcribir con Gemini ─────
async function audioEntero(p: Pan): Promise<{ blob: Blob; mime: string } | null> {
  const base = `${p.empresa_id}/${p.id}`;
  const mime = String(p.audio?.mime || "audio/webm");
  let ruta: string = p.audio?.path ?? "";
  if (!ruta) {
    const { data: l } = await db.storage.from(BUCKET).list(base, { limit: 5000, sortBy: { column: "name", order: "asc" } });
    const partes = (l ?? []).filter((x) => /^a-\d+\.\w+$/.test(x.name)).sort((a, b) => a.name.localeCompare(b.name));
    if (!partes.length) return null;
    const trozos: Uint8Array[] = [];
    for (const x of partes) {
      const { data, error } = await db.storage.from(BUCKET).download(`${base}/${x.name}`);
      if (error || !data) throw new Error("No se pudo leer un trozo del audio");
      trozos.push(new Uint8Array(await data.arrayBuffer()));
    }
    const todo = new Uint8Array(trozos.reduce((s, t) => s + t.length, 0));
    let o = 0;
    for (const t of trozos) { todo.set(t, o); o += t.length; }
    ruta = `${base}/audio.${mime.includes("mp4") ? "mp4" : "webm"}`;
    const { error } = await db.storage.from(BUCKET).upload(ruta, todo, { contentType: mime, upsert: true });
    if (error) throw new Error("No se pudo juntar el audio: " + error.message);
    await db.storage.from(BUCKET).remove(partes.map((x) => `${base}/${x.name}`));
    p.audio = { ...p.audio, path: ruta, tam: todo.length };
    await db.from("mkt_pantallas").update({ audio: p.audio }).eq("id", p.id);
    return { blob: new Blob([todo], { type: mime }), mime };
  }
  const { data, error } = await db.storage.from(BUCKET).download(ruta);
  if (error || !data) throw new Error("No se pudo leer el audio");
  return { blob: data, mime };
}

async function transcribir(blob: Blob, mime: string, quien: string): Promise<Linea[]> {
  if (!GEMINI) throw new Error("Falta el secreto GEMINI_API_KEY para transcribir");
  const ini = await fetch(`${GM}/upload/v1beta/files`, {
    method: "POST",
    headers: { "x-goog-api-key": GEMINI, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start", "X-Goog-Upload-Header-Content-Length": String(blob.size),
      "X-Goog-Upload-Header-Content-Type": mime, "content-type": "application/json" },
    body: JSON.stringify({ file: { display_name: "grabacion-pantalla" } }),
  });
  const up = ini.headers.get("x-goog-upload-url");
  if (!up) throw new Error("Gemini no dejó subir el audio (" + ini.status + ")");
  const r = await fetch(up, { method: "POST", headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize", "content-type": mime }, body: blob });
  const f = (await r.json().catch(() => ({})))?.file;
  if (!f?.uri) throw new Error("Gemini no aceptó el audio");
  for (let i = 0; i < 30 && f.state === "PROCESSING"; i++) {
    await new Promise((x) => setTimeout(x, 2000));
    const s = await fetch(`${GM}/v1beta/${f.name}`, { headers: { "x-goog-api-key": GEMINI } }).then((x) => x.json()).catch(() => ({}));
    f.state = s.state ?? f.state;
  }
  if (f.state !== "ACTIVE") throw new Error("Gemini sigue preparando el audio");
  const pide = `Es una grabación de pantalla en la que ${quien} explica algo mientras enseña su pantalla (un proceso, un feedback, una idea). Transcribe en español, entero y literal, lo que se dice. Si no se dice nada, devuelve la lista vacía. Devuelve JSON {"l": [{"s": segundo_de_inicio, "t": "texto"}]} con frases de 1 a 3 líneas.`;
  let j: any = {}, ok = false, ultimo = "", limite = false;
  for (const mo of await modelosGemini(GEMINI)) {
    const res = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": GEMINI, "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ file_data: { mime_type: mime, file_uri: f.uri } }, { text: pide }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 65000, responseMimeType: "application/json", ...pensarGemini(mo, 0) } }),
    }).catch(() => null);
    if (!res) { ultimo = "tardó demasiado"; continue; }
    j = await res.json().catch(() => ({}));
    if (res.ok && !j.error) { ok = true; break; }
    const msg = String(j.error?.message ?? res.status);
    // Un modelo retirado no es la causa: se guarda el error de los que sí existen (p. ej. el cupo).
    if (!ultimo || !/no longer available|not found|is not supported/i.test(msg)) ultimo = msg;
    if (res.status === 429 || /quota|exhausted/i.test(msg)) limite = true; // cada modelo tiene su cupo: se prueba el siguiente
    olvidarSiRetirado(msg, mo);
    if (!probarOtro(res.status, msg)) break;
  }
  fetch(`${GM}/v1beta/${f.name}`, { method: "DELETE", headers: { "x-goog-api-key": GEMINI } }).catch(() => {});
  if (!ok) throw (limite || /429|quota|cupo/i.test(ultimo) ? new LimiteIA("La IA ha llegado a su límite gratuito; se reintentará sola.") : new Error("Gemini no pudo transcribir: " + ultimo));
  const txt = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
  let l: any[] = [];
  try { l = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1)).l ?? []; } catch { l = []; }
  return l.map((x) => ({ s: Math.max(0, Math.round(Number(x.s) || 0)), t: String(x.t ?? "").trim() })).filter((x) => x.t);
}

// ───── Resumen con IA ─────
async function resumir(p: Pan, lineas: Linea[]) {
  if (!lineas.length) return { resumen: null, modelo: null, titulo: null };
  const sis = `Eres el asistente de FitManPower. Te paso la transcripción (con minuto:segundo) de una grabación de pantalla de ${p.autor_nombre ?? "alguien del equipo"}` +
    (p.tipo === "feedback" ? `: es el feedback que le da a ${p.para_nombre ?? "un compañero"} sobre una llamada grabada.` : p.tipo === "sop" ? ": explica paso a paso cómo se hace una tarea (servirá para un SOP)." : ".") +
    ` Responde en español, claro y breve, en JSON: {"titulo": "título corto (máx. 8 palabras)", "resumen": "2-4 frases", "puntos": ["ideas clave"], "capitulos": [{"s": segundo, "t": "título del capítulo"}] (de 2 a 8, el primero en 0), "tareas": ["cosas que hay que hacer, si se dicen"]` +
    (p.tipo === "feedback" ? `, "bien": ["lo que hizo bien"], "mejorar": ["lo que tiene que mejorar, concreto y accionable"]` : "") + `}.`;
  const r = await ia(db, p.empresa_id, sis, [{ rol: "user", t: textoDe(lineas).slice(0, 180000) }], { json: true, max: 6000 });
  const j = jsonIA<any>(r.texto);
  const lista = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 20) : []);
  const resumen = {
    resumen: String(j.resumen ?? "").trim(), puntos: lista(j.puntos), tareas: lista(j.tareas),
    capitulos: (Array.isArray(j.capitulos) ? j.capitulos : []).map((c: any) => ({ s: Math.max(0, Math.round(Number(c.s) || 0)), t: String(c.t ?? "").trim() })).filter((c: any) => c.t).slice(0, 12),
    ...(p.tipo === "feedback" ? { bien: lista(j.bien), mejorar: lista(j.mejorar) } : {}),
  };
  return { resumen, modelo: r.modelo, titulo: String(j.titulo ?? "").trim().slice(0, 120) || null };
}

// ───── Aviso del feedback a quien hizo la llamada ─────
async function avisar(p: Pan) {
  if (p.tipo !== "feedback" || !p.para_email || p.avisado_at || p.para_email.toLowerCase() === (p.autor_email ?? "").toLowerCase()) return;
  let llamada = "";
  if (p.grabacion_id) {
    const { data: g } = await db.from("mkt_grabaciones").select("titulo,inicio,mkt_personas(nombre)").eq("id", p.grabacion_id).maybeSingle();
    const g2 = g as any;
    if (g2) llamada = g2.mkt_personas?.nombre ? `tu llamada con ${g2.mkt_personas.nombre}` : `la llamada «${g2.titulo ?? "grabada"}»`;
  }
  const enlace = `${APP}/grabaciones-pantalla/${p.id}`;
  const de = p.autor_nombre ?? "Tu equipo";
  const asunto = `🎬 ${de} te ha grabado feedback${llamada ? " de " + llamada : ""}`;
  const r = p.resumen ?? {};
  const li = (t: string, l?: string[]) => (l?.length ? `<p style="margin:14px 0 4px"><b>${t}</b></p><ul style="margin:0;padding-left:18px">${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#222;max-width:560px">
<p>Hola${p.para_nombre ? " " + esc(p.para_nombre.split(" ")[0]) : ""},</p>
<p><b>${esc(de)}</b> te ha dejado un vídeo con feedback${llamada ? " sobre " + esc(llamada) : ""}.</p>
${r.resumen ? `<p style="background:#f6f6f6;padding:10px 12px;border-radius:8px">${esc(r.resumen)}</p>` : ""}
${li("✅ Lo que hiciste bien", r.bien)}${li("🎯 Lo que puedes mejorar", r.mejorar)}
<p style="margin-top:20px"><a href="${enlace}" style="background:#111;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">▶ Ver el feedback</a></p>
</div>`;
  const texto = `${de} te ha dejado un vídeo con feedback${llamada ? " sobre " + llamada : ""}.\n\n${r.resumen ?? ""}\n\nVerlo: ${enlace}`;
  const ok = await enviarPorGestores(db, p.empresa_id, { para: p.para_email, asunto, html, texto, reply_to: p.autor_email }).catch(() => false);
  if (ok) await db.from("mkt_pantallas").update({ avisado_at: new Date().toISOString() }).eq("id", p.id);
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** Transcribir + resumir. Deja la grabación en «lista» (aunque la IA falle: el vídeo se puede ver igual). */
async function procesar(p: Pan) {
  await db.from("mkt_pantallas").update({ estado: "procesando", motivo: "Transcribiendo", intentos: p.intentos + 1 }).eq("id", p.id);
  let lineas = p.transcripcion ?? [];
  let motivo: string | null = null;
  try {
    if (!lineas.length) {
      const a = await audioEntero(p);
      lineas = a ? await transcribir(a.blob, a.mime, p.autor_nombre ?? "la persona") : [];
      if (!a) motivo = "Sin audio: se grabó sin micrófono";
      else if (!lineas.length) motivo = "No se dijo nada (o no se entendió el audio)";
    }
    const cambios: Record<string, unknown> = { transcripcion: lineas, estado: "lista", motivo };
    if (lineas.length) {
      const r = await resumir(p, lineas);
      Object.assign(cambios, { resumen: r.resumen, resumen_modelo: r.modelo });
      if (r.titulo && (!p.titulo || /^Grabación del /.test(p.titulo))) cambios.titulo = r.titulo;
    }
    await db.from("mkt_pantallas").update(cambios).eq("id", p.id);
    Object.assign(p, cambios);
  } catch (e) {
    const limite = e instanceof LimiteIA;
    const msg = String((e as Error).message ?? e).slice(0, 300);
    // Con límite de la IA se reintenta en el repaso (hasta 6 veces); el vídeo ya se puede ver.
    await db.from("mkt_pantallas").update({ transcripcion: lineas, estado: limite && p.intentos < 6 ? "procesando" : "lista", motivo: (limite ? "⏳ " : "⚠️ ") + msg }).eq("id", p.id);
    p.estado = "lista";
  }
  await avisar(p).catch((e) => console.error("avisar", p.id, e));
  return { ok: true };
}

/** SOP paso a paso con el segundo de cada paso (las capturas las saca el navegador de esos segundos). */
async function sop(p: Pan) {
  const l = p.transcripcion ?? [];
  if (!l.length) throw new Fallo("Esta grabación no tiene transcripción: sin lo que se dice la IA no puede escribir el SOP.");
  const sis = `Eres experto en procesos de FitManPower (coaching de pérdida de grasa). Con la transcripción (minuto:segundo) de una grabación de pantalla en la que ${p.autor_nombre ?? "alguien"} enseña cómo hacer una tarea, escribe un SOP claro para que cualquier persona nueva lo haga igual.
Responde en español, JSON: {"titulo": "Cómo …", "objetivo": "para qué sirve, 1 frase", "cuando": "cuándo se hace", "quien": "quién lo hace (puesto), si se sabe", "antes": ["lo que hace falta antes de empezar"], "pasos": [{"s": segundo_donde_se_ve_el_paso, "titulo": "verbo + qué", "detalle": "cómo exactamente, con nombres de botones o pantallas que se ven o se dicen"}], "errores": ["errores típicos a evitar"], "hecho": "cómo saber que está bien hecho"}.
De 3 a 15 pasos, en orden, sin inventar nada que no se diga o no se deduzca de la grabación.`;
  const r = await ia(db, p.empresa_id, sis, [{ rol: "user", t: `Título: ${p.titulo}\n${p.descripcion ?? ""}\n\n${textoDe(l).slice(0, 180000)}` }], { json: true, max: 8000, esfuerzo: "medium" });
  const j = jsonIA<any>(r.texto);
  const lista = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 20) : []);
  return {
    titulo: String(j.titulo ?? p.titulo ?? "SOP").trim().slice(0, 140), objetivo: String(j.objetivo ?? "").trim(), cuando: String(j.cuando ?? "").trim(), quien: String(j.quien ?? "").trim(),
    antes: lista(j.antes), errores: lista(j.errores), hecho: String(j.hecho ?? "").trim(),
    pasos: (Array.isArray(j.pasos) ? j.pasos : []).map((x: any) => ({ s: Math.max(0, Math.round(Number(x.s) || 0)), titulo: String(x.titulo ?? "").trim(), detalle: String(x.detalle ?? "").trim() })).filter((x: any) => x.titulo).slice(0, 20),
    modelo: r.modelo,
  };
}

/** Enlaces firmados de los trozos del vídeo y la miniatura. */
async function enlaces(p: Pan) {
  const n = Math.max(0, Number(p.video?.partes ?? 0));
  const ext = String(p.video?.mime ?? "").includes("mp4") ? "mp4" : "webm";
  const rutas = Array.from({ length: n }, (_, i) => `${p.empresa_id}/${p.id}/v-${String(i).padStart(5, "0")}.${ext}`);
  const { data } = rutas.length ? await db.storage.from(BUCKET).createSignedUrls(rutas, 6 * 3600) : { data: [] as any[] };
  const poster = p.poster ? (await db.storage.from(BUCKET).createSignedUrl(p.poster, 6 * 3600)).data?.signedUrl ?? null : null;
  return { partes: (data ?? []).map((x: any) => x.signedUrl).filter(Boolean), poster };
}

/** Comentarios de la grabación (los de dentro y los de quien la ve por el enlace). */
async function comentariosDe(id: string) {
  const { data } = await db.from("mkt_pan_comentarios").select("id,nombre,s,texto,emoji,externo,created_at").eq("pantalla_id", id).order("created_at").limit(300);
  return data ?? [];
}

async function repasar() {
  const hace = (m: number) => new Date(Date.now() - m * 60e3).toISOString();
  // Cortadas a medias (pestaña cerrada mientras grababa): tras 3 h sin subir nada, se terminan con lo que haya.
  const { data: cortadas } = await db.from("mkt_pantallas").select("*").eq("estado", "grabando").lt("updated_at", hace(180)).limit(10);
  const { data: pendientes } = await db.from("mkt_pantallas").select("*").eq("estado", "procesando").lt("updated_at", hace(4)).lt("intentos", 7).limit(5);
  let n = 0;
  for (const p of [...(cortadas ?? []), ...(pendientes ?? [])] as Pan[]) {
    if (!Number(p.video?.partes ?? 0)) { await db.from("mkt_pantallas").update({ estado: "error", motivo: "No llegó a subirse vídeo" }).eq("id", p.id); continue; }
    await procesar(p).catch((e) => console.error("repasar", p.id, e));
    n++;
  }
  return { ok: true, procesadas: n };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion") ?? "";
  try {
    let body: any = {};
    try { body = await req.json(); } catch { /* sin cuerpo */ }

    if (accion === "repasar") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      return json(await repasar());
    }

    if (accion === "publica") {
      const tk = String(body.token ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(tk)) return json({ error: "Enlace no válido" }, 404);
      const { data } = await db.from("mkt_pantallas").select("*").eq("token", tk).eq("publico", true).maybeSingle();
      if (!data) return json({ error: "Este vídeo no existe o ya no se comparte" }, 404);
      const p = data as Pan;
      await db.from("mkt_pantallas").update({ vistas: (data as any).vistas + 1 }).eq("id", p.id);
      return json({ titulo: p.titulo, descripcion: p.descripcion, autor: p.autor_nombre, duracion_s: p.duracion_s, recortes: p.recortes, resumen: p.resumen,
        transcripcion: p.transcripcion, mime: p.video?.mime ?? null, creada: (data as any).created_at, comentarios: await comentariosDe(p.id), ...(await enlaces(p)) });
    }

    if (accion === "comentar") {
      const tk = String(body.token ?? "");
      // Reacción (emoji en un segundo del vídeo, sin texto) o comentario (nombre + texto).
      const emoji = EMOJIS.includes(String(body.emoji ?? "")) ? String(body.emoji) : null;
      const nombre = String(body.nombre ?? "").trim().slice(0, 60) || (emoji ? "Alguien" : ""), texto = emoji ? "" : String(body.texto ?? "").trim().slice(0, 2000);
      if (!/^[0-9a-f-]{36}$/i.test(tk)) return json({ error: "Enlace no válido" }, 404);
      if (!emoji && (!nombre || !texto)) return json({ error: "Pon tu nombre y el comentario" }, 400);
      const { data } = await db.from("mkt_pantallas").select("*").eq("token", tk).eq("publico", true).maybeSingle();
      if (!data) return json({ error: "Este vídeo no existe o ya no se comparte" }, 404);
      const p = data as Pan;
      // Freno a los abusos: como mucho 60 comentarios o reacciones de fuera por grabación y hora.
      const { count } = await db.from("mkt_pan_comentarios").select("id", { count: "exact", head: true }).eq("pantalla_id", p.id).eq("externo", true)
        .gte("created_at", new Date(Date.now() - 3600e3).toISOString());
      if ((count ?? 0) >= 60) return json({ error: "Demasiados comentarios seguidos: prueba en un rato" }, 429);
      const s = Number.isFinite(Number(body.s)) && body.s !== null ? Math.max(0, Math.round(Number(body.s))) : null;
      const { error } = await db.from("mkt_pan_comentarios").insert({ pantalla_id: p.id, empresa_id: p.empresa_id, user_id: null, externo: true, nombre, s, texto, emoji });
      if (error) throw new Error(error.message);
      if (p.autor_email && !emoji) {
        const enlace = `${APP}/grabaciones-pantalla/${p.id}`;
        const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#222;max-width:560px"><p><b>${esc(nombre)}</b> ha comentado tu vídeo «${esc(p.titulo)}»${s != null ? ` en el ${mmss(s)}` : ""}:</p>
<p style="background:#f6f6f6;padding:10px 12px;border-radius:8px;white-space:pre-wrap">${esc(texto)}</p><p><a href="${enlace}">Ver el vídeo y contestar</a></p></div>`;
        await enviarPorGestores(db, p.empresa_id, { para: p.autor_email, asunto: `💬 ${nombre} ha comentado «${p.titulo}»`, html, texto: `${nombre}: ${texto}\n\n${enlace}` }).catch(() => false);
      }
      return json({ ok: true, comentarios: await comentariosDe(p.id) });
    }

    const eid = String(body.empresa ?? "");
    const u = await usuario(req, eid);
    const p = await leer(eid, String(body.id ?? ""));
    if (!puedeVer(p, u)) throw new Fallo("Sin permiso");
    const mia = p.user_id === u.id || u.admin;

    if (accion === "procesar") {
      if (!mia) throw new Fallo("Solo quien la grabó");
      return json(await procesar(p));
    }
    if (accion === "resumir") {
      if (!mia) throw new Fallo("Solo quien la grabó");
      const r = await resumir(p, p.transcripcion ?? []);
      if (!r.resumen) throw new Fallo("No hay transcripción que resumir");
      await db.from("mkt_pantallas").update({ resumen: r.resumen, resumen_modelo: r.modelo }).eq("id", p.id);
      return json({ resumen: r.resumen, modelo: r.modelo });
    }
    if (accion === "sop") return json(await sop(p));
    return json({ error: "Acción desconocida" }, 400);
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    console.error(accion, msg);
    return json({ error: msg }, e instanceof Fallo ? 403 : e instanceof LimiteIA ? 429 : 500);
  }
});
