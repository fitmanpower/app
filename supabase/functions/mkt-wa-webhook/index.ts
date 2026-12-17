// Webhook de nuestro servidor WhatsApp (Evolution API): cada mensaje nuevo, de un chat o de un grupo, nuestro o del otro,
// entra al momento en mkt_mensajes (canal 'WA') y la bandeja de Conversaciones lo muestra en directo.
//   POST ?e=<empresa>&k=<token>   (Evolution) evento «messages.upsert»; el token está en la credencial «evolution» (datos.webhook_token)
//   POST ?accion=historial  (JWT admin, body {empresa, pagina}) importa los mensajes antiguos que guarda el servidor (por páginas)
//   POST ?accion=media      (JWT miembro, body {empresa, mid}) enlace temporal a la foto/audio/documento de un mensaje (lo copia a Storage)
//   POST ?accion=subida     (JWT editor, body {empresa, nombre}) dirección firmada para subir un archivo a mkt-wa/<empresa>/salida/
//   POST ?accion=archivo    (JWT editor, body {empresa, persona|grupo, ruta, mime, nombre, texto, audio}) envía un archivo subido a mkt-wa/<empresa>/salida/
//   POST ?accion=transcribir (JWT miembro, body {empresa, mid}) transcribe con IA una nota de voz y la guarda (una vez)
//   POST ?accion=resumen    (JWT miembro, body {empresa, persona|grupo}) resumen con IA (Gemini) que queda como nota interna fijada
//   POST ?accion=resumen_noche (cron, x-sync-key) resume las conversaciones con mensajes nuevos desde su último resumen
//   POST ?accion=guardar_media (cron, x-sync-key) copia a Storage los archivos que aún solo están en el servidor de WhatsApp
// La dirección la da de alta mkt-conexiones en cada instancia al comprobar el número. No toca la integración con Chatwoot.
// Despliegue con verify_jwt = false: Evolution no manda JWT; la función comprueba el token.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const ok = () => new Response("ok");
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const BUCKET = "mkt-wa";
/** Crea el almacén privado de archivos si aún no existe (así no depende de ninguna migración). */
let hayBucket = false;
async function asegurarBucket() {
  if (hayBucket) return;
  const { data } = await db.storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await db.storage.createBucket(BUCKET, { public: false });
    if (error && !/exist/i.test(error.message)) throw new Error("Almacén de archivos: " + error.message);
  }
  hayBucket = true;
}
/** Quita los envoltorios de WhatsApp (mensajes temporales, «ver una vez», documento con texto…). */
function desenvolver(m: Record<string, any> = {}): Record<string, any> {
  for (let i = 0; i < 4; i++) {
    const dentro = m.ephemeralMessage?.message ?? m.viewOnceMessage?.message ?? m.viewOnceMessageV2?.message ?? m.viewOnceMessageV2Extension?.message
      ?? m.documentWithCaptionMessage?.message ?? m.editedMessage?.message;
    if (!dentro) break;
    m = dentro;
  }
  return m;
}

async function miembro(req: Request, eid: string, rol: "ver" | "editar" | "admin" = "ver") {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (rol === "editar" && m.rol === "lector") || (rol === "admin" && m.rol !== "admin")) throw new Error("Sin acceso");
  return data.user.id;
}
async function servidor(eid: string) {
  const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
  if (!sv?.secreto || !sv.datos?.url) throw new Error("Servidor de WhatsApp sin conectar");
  return { url: String(sv.datos.url).replace(/\/+$/, ""), key: sv.secreto as string, datos: sv.datos };
}
async function evo(s: { url: string; key: string }, ruta: string, cuerpo?: unknown) {
  const r = await fetch(s.url + ruta, { method: cuerpo === undefined ? "GET" : "POST", headers: { apikey: s.key, "content-type": "application/json" }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  const t = await r.text();
  let j: any = null; try { j = JSON.parse(t); } catch { /* texto */ }
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${String(j?.response?.message ?? j?.message ?? t).slice(0, 200)}`);
  return j;
}
/** Números de la app en el servidor: instancia → credencial «wa_…». */
async function numeros(eid: string) {
  const { data } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  return (data ?? []).filter((n: any) => n.datos?.modo === "evo" && n.datos?.instancia) as { herramienta: string; datos: Record<string, any> }[];
}
/** Mensaje de Evolution → fila de mkt_mensajes (null si no se guarda). */
function fila(eid: string, inst: string, numero: string, d: any, origen: string) {
  const key = d?.key ?? {};
  if (!key.id || String(key.remoteJid ?? "").endsWith("@broadcast")) return null;
  const contacto = jid(key.remoteJid, key.remoteJidAlt ?? key.senderPn ?? d.senderPn);
  if (!contacto) return null;
  const m = desenvolver(d.message ?? {});
  if (m.reactionMessage) return null; // las reacciones van sobre el mensaje al que reaccionan (reaccionDe)
  const texto = textoDe(m);
  if (!texto) return null; // avisos internos de WhatsApp (claves, ediciones…)
  const media = m.imageMessage ?? m.videoMessage ?? m.ptvMessage ?? m.audioMessage ?? m.documentMessage ?? m.stickerMessage;
  const grupo = contacto.endsWith("@g.us");
  const ts = Number(d.messageTimestamp ?? 0);
  return {
    mid: `wa:${key.id}`, empresa_id: eid, canal: "WA", contacto, numero, conv_id: inst,
    at: new Date(ts > 0 ? ts * 1000 : Date.now()).toISOString(), nos: !!key.fromMe, texto, origen, estado: key.fromMe ? "enviado" : null,
    // Los archivos se piden al servidor cuando alguien los abre (accion=media): evo:<instancia>|<tipo>|<nombre>|<segundos>
    adjunto: media ? `evo:${inst}|${media.mimetype ?? ""}|${String(media.fileName ?? "").replace(/\|/g, " ")}|${Number(media.seconds ?? 0) || ""}` : null,
    autor: key.fromMe ? null : (d.pushName || null),
    autor_tel: grupo && !key.fromMe ? jid(key.participant, key.participantAlt ?? key.participantPn) || null : null,
    cita: citaDe(m, d),
  };
}
/** Lo que guarda cada número según su uso (datos.uso): el de un closer, solo chats con personas que han agendado una llamada
 *  (nadie más ve sus otras conversaciones); el de un coach (soporte), solo grupos; el de setting, todo. */
async function filtrarPorUso<T extends { contacto: string }>(eid: string, uso: string, filas: T[]): Promise<T[]> {
  if (uso === "soporte") return filas.filter((f) => f.contacto.endsWith("@g.us"));
  if (uso !== "closer") return filas;
  const ind = filas.filter((f) => !f.contacto.endsWith("@g.us"));
  const t9 = [...new Set(ind.map((f) => f.contacto.slice(-9)))];
  if (!t9.length) return [];
  const { data: ps } = await db.from("mkt_personas").select("id,tel9").eq("empresa_id", eid).in("tel9", t9);
  const ids = (ps ?? []).map((p: any) => p.id);
  const { data: cs } = ids.length ? await db.from("mkt_citas").select("persona_id").eq("empresa_id", eid).in("persona_id", ids) : { data: [] as any[] };
  const conCita = new Set((cs ?? []).map((c: any) => c.persona_id));
  const ok = new Set((ps ?? []).filter((p: any) => conCita.has(p.id)).map((p: any) => p.tel9));
  return ind.filter((f) => ok.has(f.contacto.slice(-9)));
}
/** Mensaje al que responde (cita), como lo muestra WhatsApp encima del texto. */
function citaDe(m: Record<string, any>, d: any) {
  const ctx = d?.contextInfo ?? Object.values(m).find((x: any) => x && typeof x === "object" && x.contextInfo?.stanzaId)?.contextInfo;
  if (!ctx?.stanzaId) return null;
  const q = desenvolver(ctx.quotedMessage ?? {});
  return { mid: `wa:${ctx.stanzaId}`, texto: (textoDe(q) || "Mensaje").slice(0, 300), autor: jid(ctx.participant, ctx.participantAlt) || null };
}
/** Completa las citas con el nombre de quien escribió el mensaje citado (WhatsApp a veces solo da un id oculto «@lid»). */
async function nombrarCitas(eid: string, filas: { cita?: any }[]) {
  const con = filas.filter((f) => f.cita?.mid && !f.cita.n);
  if (!con.length) return;
  const { data } = await db.from("mkt_mensajes").select("mid,autor,autor_tel,nos").eq("empresa_id", eid).in("mid", [...new Set(con.map((f) => f.cita.mid))]);
  const por = new Map((data ?? []).map((o: any) => [o.mid, o]));
  for (const f of con) {
    const o: any = por.get(f.cita.mid);
    if (!o) continue;
    f.cita = { ...f.cita, n: o.nos ? null : o.autor || null, autor: f.cita.autor || o.autor_tel || null, nos: !!o.nos };
  }
}
/** Reacción (emoji) a un mensaje: se guarda en el mensaje reaccionado, no como mensaje suelto. */
function reaccionDe(d: any) {
  const r = desenvolver(d?.message ?? {}).reactionMessage;
  if (!r?.key?.id) return null;
  const key = d.key ?? {};
  const quien = key.fromMe ? "nos" : (jid(key.participant, key.participantAlt ?? key.participantPn) || jid(key.remoteJid, key.remoteJidAlt ?? key.senderPn) || "lead");
  return { mid: `wa:${r.key.id}`, quien, e: String(r.text ?? ""), n: key.fromMe ? null : (d.pushName || null) };
}
async function guardarReacciones(lista: any[]) {
  for (const d of lista) {
    const r = reaccionDe(d);
    if (r) await db.rpc("mkt_wa_reaccion", { m: r.mid, quien: r.quien, emoji: r.e, nombre: r.n }).then(({ error }) => error && console.error("wa reacción", error.message));
  }
}
/** Checks de nuestros mensajes (evento messages.update): entregado (doble check gris) y leído (doble check azul). */
const ESTADOS: Record<string, string> = { DELIVERY_ACK: "entregado", "3": "entregado", READ: "leido", "4": "leido", PLAYED: "leido", "5": "leido" };
async function guardarEstados(eid: string, data: any) {
  const lista = (Array.isArray(data) ? data : [data]).filter(Boolean);
  const por: Record<string, { ids: string[]; hasta: boolean }> = {};
  for (const d of lista) {
    const fromMe = d.fromMe ?? d.key?.fromMe;
    const id = d.keyId ?? d.key?.id;
    const e = ESTADOS[String(d.status ?? d.update?.status ?? "")];
    if (!fromMe || !id || !e) continue;
    const g = (por[e] ??= { ids: [], hasta: false });
    g.ids.push("wa:" + id);
    if (!String(d.remoteJid ?? d.key?.remoteJid ?? "").endsWith("@g.us")) g.hasta = true;
  }
  for (const [e, g] of Object.entries(por)) {
    const { error } = await db.rpc("mkt_msg_estado", { eid, mids: g.ids, nuevo: e, hasta: g.hasta });
    if (error) console.error("wa estado", error.message);
  }
}
/** Mensajes que alguien borró «para todos» en WhatsApp: se marcan como eliminados (como en WhatsApp). */
async function guardarBorrados(eid: string, lista: any[], esEventoBorrar: boolean) {
  const ids = new Set<string>();
  for (const d of lista) {
    const pm = desenvolver(d?.message ?? {}).protocolMessage;
    if (pm && (pm.type === 0 || pm.type === "REVOKE") && pm.key?.id) ids.add(String(pm.key.id));
    else if (esEventoBorrar) { const id = d?.key?.id ?? d?.id; if (id) ids.add(String(id)); }
  }
  if (!ids.size) return;
  const { error } = await db.from("mkt_mensajes").update({ borrado_at: new Date().toISOString() }).eq("empresa_id", eid).in("mid", [...ids].map((i) => "wa:" + i)).is("borrado_at", null);
  if (error) console.error("wa borrado", error.message);
}
/** Pone nombre a los grupos que aún no lo tienen. */
async function nombrarGrupos(eid: string, inst: string, jids?: string[]) {
  const s = await servidor(eid);
  const q = db.from("mkt_wa_grupos").select("jid,nombre").eq("empresa_id", eid).is("nombre", null);
  const { data: faltan } = jids ? await q.in("jid", jids) : await q;
  if (!faltan?.length) return;
  if (faltan.length > 3) {
    const todos = await evo(s, `/group/fetchAllGroups/${encodeURIComponent(inst)}?getParticipants=false`).catch(() => []);
    for (const g of Array.isArray(todos) ? todos : []) if (g?.id && g?.subject && faltan.some((x: any) => x.jid === g.id))
      await db.from("mkt_wa_grupos").update({ nombre: g.subject }).eq("empresa_id", eid).eq("jid", g.id);
    return;
  }
  for (const g of faltan) {
    const j = await evo(s, `/group/findGroupInfos/${encodeURIComponent(inst)}?groupJid=${encodeURIComponent(g.jid)}`).catch(() => null);
    if (j?.subject) await db.from("mkt_wa_grupos").update({ nombre: j.subject }).eq("empresa_id", eid).eq("jid", g.jid);
  }
}
const GM = "https://generativelanguage.googleapis.com";
const FIJOS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-flash-lite-latest", "gemini-2.5-flash-lite"];
let cacheModelos: { at: number; l: string[] } | null = null;
/** Modelos «flash» que la clave puede usar ahora mismo, del más nuevo al más viejo (Google retira modelos y así no se queda colgado). */
async function modelos(KEY: string): Promise<string[]> {
  if (cacheModelos && Date.now() - cacheModelos.at < 6 * 3600e3) return cacheModelos.l;
  const j = await fetch(`${GM}/v1beta/models?pageSize=1000`, { headers: { "x-goog-api-key": KEY }, signal: AbortSignal.timeout(10000) }).then((r) => r.json()).catch(() => null);
  const ver = (n: string) => Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  const vivos = ((j?.models ?? []) as any[])
    .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
    .map((m) => String(m.name).replace(/^models\//, ""))
    .filter((n) => /^gemini-.*flash/.test(n) && !/image|tts|live|audio|embed|exp|preview|\d{3}$/.test(n))
    .sort((a, b) => ver(b) - ver(a) || Number(a.includes("lite")) - Number(b.includes("lite")));
  const l = [...new Set([...vivos.filter((n) => !n.includes("lite")).slice(0, 2), ...FIJOS.filter((n) => !vivos.length || vivos.includes(n)), ...vivos])].slice(0, 5);
  cacheModelos = { at: Date.now(), l: l.length ? l : FIJOS };
  return cacheModelos.l;
}
const pensar = (mo: string) => (mo.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {});
// ───── Vídeos enlazados en la conversación (YouTube y Loom públicos) para que el resumen sepa qué se dice en ellos ─────
const RE_YT = /(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/gi;
const RE_LOOM = /loom\.com\/(?:share|embed)\/([0-9a-f]{20,})/gi;
/** Transcripción de un Loom público (la misma que enseña Loom debajo del vídeo). Pide lo mismo que la web de Loom
 *  (versión del cliente y cabeceras como yt-dlp); si la API no responde, busca los subtítulos en la página del vídeo. */
const LOOM_V = "45a5bd4";
const NAVEGADOR = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
async function transcripcionLoom(id: string): Promise<{ titulo: string; texto: string } | null> {
  const gql = async (operationName: string, query: string) => {
    const r = await fetch("https://www.loom.com/graphql", {
      method: "POST", signal: AbortSignal.timeout(12000),
      headers: { "content-type": "application/json", accept: "application/json", "apollographql-client-name": "web", "apollographql-client-version": LOOM_V,
        "x-loom-request-source": `loom_web_${LOOM_V}`, "graphql-operation-name": operationName, origin: "https://www.loom.com", referer: `https://www.loom.com/share/${id}`, "user-agent": NAVEGADOR },
      body: JSON.stringify({ operationName, variables: { videoId: id, password: null }, query }),
    }).catch((e) => { console.error("loom gql", operationName, String(e)); return null; });
    if (!r) return null;
    const t = await r.text();
    if (!r.ok) { console.error("loom gql", operationName, r.status, t.slice(0, 200)); return null; }
    try { return JSON.parse(t); } catch { console.error("loom gql", operationName, "no json", t.slice(0, 200)); return null; }
  };
  const [meta, tr] = await Promise.all([
    gql("GetVideoSSR", "query GetVideoSSR($videoId: ID!, $password: String) {\n  getVideo(id: $videoId, password: $password) {\n    __typename\n    ... on RegularUserVideo {\n      id\n      name\n      __typename\n    }\n  }\n}\n"),
    gql("FetchVideoTranscript", "query FetchVideoTranscript($videoId: ID!, $password: String) {\n  fetchVideoTranscript(videoId: $videoId, password: $password) {\n    ... on VideoTranscriptDetails {\n      id\n      video_id\n      source_url\n      captions_source_url\n      __typename\n    }\n    ... on GenericError {\n      message\n      __typename\n    }\n    __typename\n  }\n}\n"),
  ]);
  const t = { ...(tr?.data?.fetchVideoTranscript ?? {}) } as { captions_source_url?: string; source_url?: string; message?: string };
  let titulo = String(meta?.data?.getVideo?.name ?? "");
  if (t.message) console.error("loom transcripción", id, t.message);
  // Plan B: la página pública del vídeo lleva los mismos datos dentro.
  if (!t.captions_source_url && !t.source_url) {
    const html = await fetch(`https://www.loom.com/share/${id}`, { signal: AbortSignal.timeout(12000), headers: { "user-agent": NAVEGADOR, accept: "text/html" } })
      .then((r) => (r.ok ? r.text() : (console.error("loom página", r.status), ""))).catch(() => "");
    // Los datos van como JSON dentro de la página, a veces escapado (\" y /): se aceptan las dos formas.
    const url = (k: string) => {
      const m = html.match(new RegExp(`\\\\?"${k}\\\\?"\\s*:\\s*\\\\?"(https?:(?:[^"\\\\]|\\\\u002F|\\\\u0026|\\\\/)+)`));
      return m ? m[1].replace(/\\u002F/g, "/").replace(/\\u0026/g, "&").replace(/\\\//g, "/") : undefined;
    };
    t.captions_source_url = url("captions_source_url");
    t.source_url = url("source_url");
    titulo ||= (html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    if (!t.captions_source_url && !t.source_url) console.error("loom sin transcripción", id, html.length);
  }
  let texto = "";
  if (t.captions_source_url) {
    const vtt = await fetch(t.captions_source_url, { signal: AbortSignal.timeout(10000), headers: { "user-agent": NAVEGADOR } }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
    texto = vtt.split(/\r?\n/).filter((l) => l && !/^WEBVTT|-->|^\d+$|^NOTE/.test(l)).join(" ");
  }
  if (!texto && t.source_url) {
    const j = await fetch(t.source_url, { signal: AbortSignal.timeout(10000), headers: { "user-agent": NAVEGADOR } }).then((r) => r.json()).catch(() => null);
    const frases = (j?.phrases ?? j?.segments ?? (Array.isArray(j) ? j : [])) as any[];
    texto = frases.map((f) => f?.value ?? f?.text ?? "").join(" ");
  }
  texto = texto.replace(/\s+/g, " ").trim();
  return texto ? { titulo: titulo || "Loom", texto } : null;
}
/** Enlaces de vídeo más recientes de la conversación: hasta 3 de YouTube (los ve la IA) y 3 de Loom (por su transcripción). */
async function videosDe(lista: { at: string; texto?: string | null }[]) {
  const yt = new Set<string>(), loom = new Map<string, string>();
  for (const m of [...lista].reverse()) {
    const t = String(m.texto ?? "");
    for (const x of t.matchAll(RE_YT)) if (yt.size < 3) yt.add(x[1]);
    for (const x of t.matchAll(RE_LOOM)) if (loom.size < 3 && !loom.has(x[1])) loom.set(x[1], String(m.at).slice(0, 16).replace("T", " "));
  }
  const looms = (await Promise.all([...loom].map(async ([id, at]) => {
    const r = await transcripcionLoom(id).catch(() => null);
    return r ? `[${at}] Loom «${r.titulo}»: ${r.texto.slice(0, 12000)}` : null;
  }))).filter(Boolean) as string[];
  return { youtube: [...yt].map((id) => `https://www.youtube.com/watch?v=${id}`), looms };
}

async function resumirIA(texto: string, grupo: boolean, youtube: string[] = []) {
  const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
  if (!KEY) throw new Error("Falta la clave de Gemini en el servidor");
  const formato = " Formato muy escaneable en Markdown: secciones con el título en negrita en su propia línea (**Así**), debajo viñetas con «- » de una línea cada una, y en negrita lo clave (nombres, cifras, fechas, objeciones, lo pendiente). Sin introducción ni despedida, sin tablas ni títulos con #. Si un apartado no tiene datos, omítelo. Sin inventar nada. Si hay vídeos (YouTube adjuntos o transcripciones de Loom), añade el apartado **Vídeos enviados** con lo esencial de cada uno (quién lo envió y qué explica) y tenlo en cuenta en el resto.";
  const reglas = (grupo
    ? "Eres asistente de un equipo de coaching fitness. Resume en español este grupo de WhatsApp con estos apartados: **Situación actual** (en qué punto está ahora la persona: progreso, ánimo, problemas, lo último que ha contado; si escriben varias personas, una viñeta por persona con su nombre en negrita), **Desde el último resumen** (solo lo nuevo que ha pasado en los mensajes marcados como nuevos; omítelo si no hay resumen anterior), **Dudas o quejas**, **Pendiente de responder**. Usa el resumen anterior, si lo hay, como contexto, pero no lo repitas: lo que importa es cómo está la persona hoy."
    : "Eres asistente de un equipo de ventas de coaching fitness. Resume en español esta conversación con un lead o cliente con estos apartados: **Quién es**, **Objetivo y problema**, **Objeciones**, **Punto de la venta**, **Próximos pasos**, **Pendiente de responder**.") + formato;
  const fallos: string[] = [];
  let videos = youtube.map((u) => ({ file_data: { file_uri: u } }));
  for (const mo of await modelos(KEY)) {
    const r = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(videos.length ? 90000 : 30000), headers: { "x-goog-api-key": KEY, "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: reglas }] }, contents: [{ role: "user", parts: [...videos, { text: texto }] }],
        generationConfig: { temperature: 0.2, ...pensar(mo), ...(videos.length ? { mediaResolution: "MEDIA_RESOLUTION_LOW" } : {}) } }),
    }).catch(() => null);
    // Si el vídeo de YouTube no se puede ver (privado, demasiado largo…), se resume sin él.
    if (videos.length && (!r || r.status === 400)) { fallos.push(`${mo}: no pudo ver el vídeo`); videos = []; continue; }
    if (!r) { fallos.push(`${mo}: tardó demasiado`); continue; }
    const j = await r.json().catch(() => ({}));
    const t = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("").trim();
    if (r.ok && t) return t as string;
    fallos.push(`${mo}: ${(j.error?.message ?? `HTTP ${r.status}`).slice(0, 120)}`);
    if ([400, 401, 403].includes(r.status) && !/model|not found|no longer/i.test(j.error?.message ?? "")) break;
  }
  throw new Error("La IA no respondió: " + fallos.join(" · ").slice(0, 400));
}
/** Texto de una nota de voz (Gemini escucha el audio tal cual llega de WhatsApp). */
async function transcribirIA(b64: string, mime: string) {
  const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
  if (!KEY) throw new Error("Falta la clave de Gemini en el servidor");
  const reglas = "Transcribe literalmente esta nota de voz de WhatsApp, en el idioma en que se habla. Devuelve solo el texto, con puntuación, sin comillas ni comentarios. Si no se oye nadie hablar, devuelve exactamente: (sin voz)";
  const fallos: string[] = [];
  for (const mo of await modelos(KEY)) {
    const r = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(45000), headers: { "x-goog-api-key": KEY, "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: reglas }] },
        contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime.split(";")[0] || "audio/ogg", data: b64 } }, { text: "Transcribe el audio." }] }],
        generationConfig: { temperature: 0, ...pensar(mo) } }),
    }).catch(() => null);
    if (!r) { fallos.push(`${mo}: tardó demasiado`); continue; }
    const j = await r.json().catch(() => ({}));
    const t = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("").trim();
    if (r.ok && t) return t as string;
    fallos.push(`${mo}: ${(j.error?.message ?? `HTTP ${r.status}`).slice(0, 120)}`);
    if ([400, 401, 403].includes(r.status) && !/model|not found|no longer/i.test(j.error?.message ?? "")) break;
  }
  throw new Error("La IA no pudo transcribir: " + fallos.join(" · ").slice(0, 400));
}
/** Primer vídeo de YouTube o Loom enlazado en un texto. */
function videoEnlazado(t: string | null | undefined): { yt?: string; loom?: string } | null {
  const s = String(t ?? "");
  const yt = [...s.matchAll(RE_YT)][0]?.[1];
  if (yt) return { yt };
  const loom = [...s.matchAll(RE_LOOM)][0]?.[1];
  return loom ? { loom } : null;
}
/** Una frase corta (como la transcripción de un audio) sobre qué se explica en el vídeo enlazado; se guarda en el mensaje. */
async function resumirVideoMensaje(eid: string, mid: string, texto: string) {
  const v = videoEnlazado(texto);
  if (!v) throw new Error("El mensaje no tiene vídeo");
  const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
  if (!KEY) throw new Error("Falta la clave de Gemini en el servidor");
  let parts: unknown[];
  if (v.yt) parts = [{ file_data: { file_uri: `https://www.youtube.com/watch?v=${v.yt}` } }, { text: "Resume el vídeo." }];
  else {
    const l = await transcripcionLoom(v.loom!).catch(() => null);
    if (!l) throw new Error("No se pudo leer la transcripción del Loom (¿es privado?)");
    parts = [{ text: `Loom «${l.titulo}». Transcripción:\n${l.texto.slice(0, 20000)}` }];
  }
  const reglas = "Resume en español, en UNA sola frase corta (máximo 35 palabras), de qué trata este vídeo y sus puntos clave. Empieza por «En el vídeo». Ejemplo: «En el vídeo se explica cómo hacer la sentadilla y se comentan 3 puntos: la postura, la profundidad y la respiración.» Devuelve solo la frase, sin comillas. No inventes nada.";
  const fallos: string[] = [];
  for (const mo of await modelos(KEY)) {
    const r = await fetch(`${GM}/v1beta/models/${mo}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(v.yt ? 90000 : 30000), headers: { "x-goog-api-key": KEY, "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: reglas }] }, contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.2, ...pensar(mo), ...(v.yt ? { mediaResolution: "MEDIA_RESOLUTION_LOW" } : {}) } }),
    }).catch(() => null);
    if (!r) { fallos.push(`${mo}: tardó demasiado`); continue; }
    const j = await r.json().catch(() => ({}));
    const t = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("").trim();
    if (r.ok && t) {
      const frase = String(t).replace(/^["«»]+|["«»]+$/g, "").trim().slice(0, 600);
      await db.from("mkt_mensajes").update({ transcripcion: frase }).eq("empresa_id", eid).eq("mid", mid);
      return frase;
    }
    fallos.push(`${mo}: ${(j.error?.message ?? `HTTP ${r.status}`).slice(0, 120)}`);
    // Vídeo de YouTube que la IA no puede ver (privado, demasiado largo…): no insistir con otros modelos.
    if (r.status === 400 || [401, 403].includes(r.status) && !/model|not found|no longer/i.test(j.error?.message ?? "")) break;
  }
  throw new Error("La IA no pudo resumir el vídeo: " + fallos.join(" · ").slice(0, 400));
}
/** Descarga la nota de voz de un mensaje, la transcribe y guarda el texto en el mensaje. */
async function transcribirMensaje(eid: string, mid: string, adj: string) {
  const [donde, mime = ""] = adj.replace(/^(evo|st):/, "").split("|");
  let b64 = "";
  if (adj.startsWith("evo:")) {
    const j = await evo(await servidor(eid), `/chat/getBase64FromMediaMessage/${encodeURIComponent(donde)}`, { message: { key: { id: mid.slice(3) } }, convertToMp4: false });
    b64 = String(j?.base64 ?? "");
  } else if (adj.startsWith("st:")) {
    const { data: f } = await db.storage.from(BUCKET).download(donde);
    if (f) { const u8 = new Uint8Array(await f.arrayBuffer()); let bin = ""; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000)); b64 = btoa(bin); }
  }
  if (!b64) throw new Error("El servidor ya no tiene este audio");
  const texto = (await transcribirIA(b64, mime)).slice(0, 8000);
  await db.from("mkt_mensajes").update({ transcripcion: texto }).eq("empresa_id", eid).eq("mid", mid);
  return texto;
}
/** Pide a Evolution el archivo de un mensaje y lo sube a Storage sin cargarlo entero en memoria:
 *  lee la respuesta JSON por trozos, decodifica el campo "base64" sobre la marcha y lo envía en streaming. */
async function evoAStorage(s: { url: string; key: string }, inst: string, mid: string, mp4: boolean, ruta: string, tipo: string, cuenta?: (bytes: number) => void): Promise<boolean> {
  const r = await fetch(`${s.url}/chat/getBase64FromMediaMessage/${encodeURIComponent(inst)}`, {
    method: "POST", headers: { apikey: s.key, "content-type": "application/json" },
    body: JSON.stringify({ message: { key: { id: mid.slice(3) } }, convertToMp4: mp4 }),
  });
  if (!r.ok || !r.body) { await r.body?.cancel().catch(() => {}); throw new Error(`WhatsApp ${r.status}`); }
  const MARCA = '"base64":"';
  const dec = new TextDecoder();
  const lector = r.body.getReader();
  let previo = "", dentro = false, resto = "", fin = false, alguno = false;
  const bytes = (b64: string) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const flujo = new ReadableStream<Uint8Array>({
    async pull(ctl) {
      while (true) {
        if (fin) { if (resto) ctl.enqueue(bytes(resto)); resto = ""; ctl.close(); await lector.cancel().catch(() => {}); return; }
        const { value, done } = await lector.read();
        if (done) { if (!dentro) { ctl.error(new Error("sin archivo")); return; } fin = true; continue; }
        let t = dec.decode(value, { stream: true });
        if (!dentro) {
          t = previo + t;
          const i = t.indexOf(MARCA);
          if (i < 0) { previo = t.slice(-MARCA.length); continue; }
          dentro = true; t = t.slice(i + MARCA.length);
        }
        const q = t.indexOf('"');
        if (q >= 0) { t = t.slice(0, q); fin = true; }
        // Lo normal es base64 limpio: limpiar solo si hace falta (ahorra CPU en vídeos grandes).
        if (/[^A-Za-z0-9+/=]/.test(t)) t = t.replace(/\\\//g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
        t = resto + t;
        const corte = fin ? t.length : t.length - (t.length % 4);
        resto = t.slice(corte);
        if (corte) { alguno = true; const u = bytes(t.slice(0, corte)); cuenta?.(u.length); ctl.enqueue(u); return; }
      }
    },
    cancel() { lector.cancel().catch(() => {}); },
  });
  const sb = Deno.env.get("SUPABASE_URL")!, k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const up = await fetch(`${sb}/storage/v1/object/${BUCKET}/${ruta.split("/").map(encodeURIComponent).join("/")}`, {
    method: "POST", body: flujo, duplex: "half",
    headers: { authorization: `Bearer ${k}`, apikey: k, "content-type": tipo, "x-upsert": "true", "cache-control": "max-age=3600" },
  } as RequestInit);
  const txt = await up.text();
  if (!up.ok) { if (!alguno) return false; throw new Error(`Almacén ${up.status}: ${txt.slice(0, 160)}`); }
  return alguno;
}
/** Copia a Storage el archivo de un mensaje que solo está en el servidor de WhatsApp y apunta el mensaje a la copia
 *  (adjunto «st:…»): así sigue en la app aunque se desvincule el número o se borre la instancia. Devuelve la ruta, o null si el servidor ya no lo tiene. */
async function copiarMedia(eid: string, mid: string, adj: string, s?: { url: string; key: string }, cuenta?: (bytes: number) => void): Promise<string | null> {
  if (!adj.startsWith("evo:")) return adj.startsWith("st:") ? adj.slice(3).split("|")[0] : null;
  await asegurarBucket();
  const [inst, mime = "", nombre = "", seg = ""] = adj.slice(4).split("|");
  // Las notas de voz llegan en OGG/Opus, que Safari e iPhone no reproducen: el servidor las pasa a MP4 (AAC), que se oye en todos.
  const audio = mime.startsWith("audio/");
  let ruta = `${eid}/wa/${mid.replace(/[^\w-]/g, "_")}${audio ? ".m4a" : ""}`;
  let tipo = audio ? "audio/mp4" : (mime || "application/octet-stream");
  const { data: ya } = await db.storage.from(BUCKET).list(`${eid}/wa`, { search: ruta.split("/").pop() });
  if (!ya?.length) {
    const sv = s ?? await servidor(eid);
    // Por trozos: un vídeo de clienta en base64 no cabe en la memoria de la función si se carga entero.
    let hecho = await evoAStorage(sv, inst, mid, audio, ruta, tipo, cuenta).catch(() => false);
    if (!hecho && audio) { ruta = ruta.replace(/\.m4a$/, ""); tipo = mime || "audio/ogg"; hecho = await evoAStorage(sv, inst, mid, false, ruta, tipo, cuenta).catch(() => false); }
    if (!hecho) return null;
  }
  await db.from("mkt_mensajes").update({ adjunto: `st:${ruta}|${tipo}|${nombre}|${seg}` }).eq("empresa_id", eid).eq("mid", mid).like("adjunto", "evo:%");
  return ruta;
}
/** Copia a la app los archivos que aún solo están en el servidor (cron cada minuto, por tandas, más recientes primero).
 *  Cada función tiene 2 s de CPU: si se pasa, la cortan entera. Por eso cada archivo se «aparta» antes de copiarlo
 *  (media_falla = 1970): si un vídeo grande corta la tanda, la siguiente sigue con los demás. Cuando ya no quedan,
 *  los apartados se reintentan de uno en uno, solos en su llamada (si tampoco cabe, quedan marcados con la fecha). */
const APARTADO = "1970-01-01T00:00:00Z";
async function guardarMediaPendiente(): Promise<Record<string, number>> {
  const t0 = Date.now();
  let copiados = 0, perdidos = 0, mb = 0;
  const fallidos: string[] = [];
  const sv = new Map<string, { url: string; key: string } | null>();
  const pend = () => db.from("mkt_mensajes").select("mid,empresa_id,adjunto").like("adjunto", "evo:%").is("borrado_at", null);
  let { data } = await pend().is("media_falla", null).order("at", { ascending: false }).limit(40);
  let solo = false;
  if (!data?.length) { ({ data } = await pend().eq("media_falla", APARTADO).order("at", { ascending: false }).limit(1)); solo = true; }
  for (const m of data ?? []) {
    if (Date.now() - t0 > 100000 || mb > 12) break;
    if (!sv.has(m.empresa_id)) sv.set(m.empresa_id, await servidor(m.empresa_id).catch(() => null));
    const s = sv.get(m.empresa_id);
    if (!s) continue;
    await db.from("mkt_mensajes").update({ media_falla: solo ? new Date().toISOString() : APARTADO }).eq("mid", m.mid);
    const r = await copiarMedia(m.empresa_id, m.mid, String(m.adjunto), s, (n) => { mb += n / 1e6; }).catch((e) => { console.error("wa copiar", m.mid, String(e)); return undefined; });
    if (r) { copiados++; await db.from("mkt_mensajes").update({ media_falla: null }).eq("mid", m.mid); }
    else if (r === null) fallidos.push(m.mid);
    else if (!solo) await db.from("mkt_mensajes").update({ media_falla: null }).eq("mid", m.mid); // error pasajero: se reintenta
  }
  // Los que el servidor ya no tiene se marcan para no reintentarlo cada vez; solo si el servidor responde
  // (si está caído, se reintenta en la siguiente tanda).
  const vivo = async () => { for (const x of sv.values()) if (x && await evo(x, "/").then(() => true, () => false)) return true; return false; };
  if (fallidos.length) {
    const marca = (copiados || await vivo()) ? new Date().toISOString() : null;
    if (marca) perdidos = fallidos.length;
    await db.from("mkt_mensajes").update({ media_falla: marca }).in("mid", fallidos);
  }
  const { count } = await db.from("mkt_mensajes").select("mid", { count: "exact", head: true }).like("adjunto", "evo:%").is("borrado_at", null).or(`media_falla.is.null,media_falla.eq.${APARTADO}`);
  return { copiados, perdidos, quedan: count ?? 0 };
}
const tipoDe = (mime: string) => (mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "document");

/** Teléfono (solo dígitos) o id de grupo de un «jid» de WhatsApp. Los «@lid» (ids ocultos) se cambian por su número si viene. */
function jid(j: string | undefined, alt?: string) {
  const x = String(j ?? "");
  if (x.endsWith("@lid") && alt) return jid(alt);
  if (x.endsWith("@g.us")) return x;
  if (x.endsWith("@s.whatsapp.net") || x.endsWith("@c.us")) return x.split("@")[0].split(":")[0].replace(/\D/g, "");
  return "";
}
/** Texto que se ve en la bandeja para cada tipo de mensaje. */
function textoDe(m: Record<string, any> = {}) {
  const t = m.conversation ?? m.extendedTextMessage?.text ?? m.imageMessage?.caption ?? m.videoMessage?.caption ?? m.documentMessage?.caption
    ?? m.ephemeralMessage?.message?.conversation ?? m.ephemeralMessage?.message?.extendedTextMessage?.text;
  if (t) return String(t);
  if (m.imageMessage) return "📷 Foto";
  if (m.videoMessage || m.ptvMessage) return "🎥 Vídeo";
  if (m.audioMessage) return m.audioMessage.ptt ? "🎤 Audio" : "🎵 Audio";
  if (m.documentMessage || m.documentWithCaptionMessage) return `📄 ${m.documentMessage?.fileName ?? "Documento"}`;
  if (m.stickerMessage) return "Sticker";
  if (m.locationMessage) return "📍 Ubicación";
  if (m.contactMessage || m.contactsArrayMessage) return "👤 Contacto";
  if (m.reactionMessage) return m.reactionMessage.text ? `Reacción ${m.reactionMessage.text}` : "";
  if (m.pollCreationMessage || m.pollCreationMessageV3) return `📊 ${(m.pollCreationMessage ?? m.pollCreationMessageV3).name ?? "Encuesta"}`;
  return "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return ok();
  const u = new URL(req.url);
  const accion = u.searchParams.get("accion");
  if (accion) {
    const body = await req.json().catch(() => ({}));
    const eid = String(body.empresa ?? "");
    if (accion === "resumen_noche" || accion === "guardar_media") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      return json(accion === "guardar_media" ? await guardarMediaPendiente() : await resumenNoche());
    }
    try { return await acciones(req, accion, eid, body); }
    catch (e) { return json({ error: String((e as Error).message ?? e) }, 400); }
  }
  const eid = u.searchParams.get("e") ?? "", k = u.searchParams.get("k") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(eid) || k.length < 20) return new Response("no", { status: 403 });
  const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
  if (!sv || sv.datos?.webhook_token !== k) return new Response("no", { status: 403 });

  const b = await req.json().catch(() => null);
  const ev = String(b?.event ?? "").toLowerCase().replace("_", ".");
  if (ev === "messages.update") { await guardarEstados(eid, b.data); return ok(); }
  if (ev !== "messages.upsert" && ev !== "messages.delete") return ok();
  const inst = String(b.instance ?? "");
  const { data: nums } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  const cred = (nums ?? []).find((n: any) => n.datos?.modo === "evo" && n.datos?.instancia === inst);
  const numero = cred?.herramienta ?? null;
  if (!numero) return ok(); // instancia que la app no usa
  const uso = String(cred?.datos?.uso || "setting");

  const lista = Array.isArray(b.data) ? b.data : b.data?.messages ?? [b.data];
  await guardarBorrados(eid, lista, ev === "messages.delete");
  if (ev === "messages.delete") return ok();
  const filas = await filtrarPorUso(eid, uso, lista.map((d: any) => fila(eid, inst, numero, d, "webhook")).filter(Boolean) as NonNullable<ReturnType<typeof fila>>[]);
  const grupos = new Set<string>(filas.filter((f) => f.contacto.endsWith("@g.us")).map((f) => f.contacto));
  await nombrarCitas(eid, filas).catch((e) => console.error("wa citas", e));
  if (filas.length) {
    const { error } = await db.from("mkt_mensajes").upsert(filas, { onConflict: "mid", ignoreDuplicates: true });
    if (error) console.error("wa guardar", error.message);
  }
  await guardarReacciones(lista);
  // Archivos nuevos: se copian a la app al momento (no dependen del número ni del servidor) y las notas de voz se transcriben.
  const conArchivo = filas.filter((f) => f.adjunto?.startsWith("evo:"));
  if (conArchivo.length) {
    const t = (async () => {
      const s = await servidor(eid).catch(() => undefined);
      for (const f of conArchivo) {
        const ruta = await copiarMedia(eid, f.mid, f.adjunto!, s).catch((e) => { console.error("wa copiar", e); return null; });
        if (f.adjunto!.split("|")[1]?.startsWith("audio/")) {
          const { data: m } = await db.from("mkt_mensajes").select("adjunto").eq("mid", f.mid).maybeSingle();
          await transcribirMensaje(eid, f.mid, String(ruta && m?.adjunto ? m.adjunto : f.adjunto)).catch((e) => console.error("wa transcribir", e));
        }
      }
    })();
    (globalThis as any).EdgeRuntime?.waitUntil?.(t);
  }
  // Enlaces nuevos de YouTube o Loom: una frase con lo que explica el vídeo (aparece debajo, como en los audios).
  const conVideo = filas.filter((f) => videoEnlazado(f.texto));
  if (conVideo.length) {
    const t = (async () => { for (const f of conVideo) await resumirVideoMensaje(eid, f.mid, String(f.texto)).catch((e) => console.error("wa video", e)); })();
    (globalThis as any).EdgeRuntime?.waitUntil?.(t);
  }
  // Nombre de los grupos nuevos (una vez).
  if (grupos.size) {
    const t = nombrarGrupos(eid, inst, [...grupos]).catch((e) => console.error("wa grupo", e));
    (globalThis as any).EdgeRuntime?.waitUntil?.(t);
  }
  return ok();
});

async function acciones(req: Request, accion: string, eid: string, body: any): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/.test(eid)) return json({ error: "Falta la empresa" }, 400);

  // Mensajes antiguos que guarda el servidor: una página por llamada (la app va pidiendo la siguiente).
  if (accion === "historial") {
    await miembro(req, eid, "admin");
    const s = await servidor(eid);
    const nums = await numeros(eid);
    const pagina = Math.max(1, Number(body.pagina) || 1);
    let paginas = 0, guardados = 0, total = 0;
    for (const n of nums) {
      const j = await evo(s, `/chat/findMessages/${encodeURIComponent(n.datos.instancia)}`, { where: {}, page: pagina, offset: 250 });
      const m = j?.messages ?? j;
      const recs = (m?.records ?? (Array.isArray(m) ? m : [])) as any[];
      paginas = Math.max(paginas, Number(m?.pages ?? (recs.length ? pagina : 0)));
      total += Number(m?.total ?? recs.length);
      const filas = await filtrarPorUso(eid, String(n.datos?.uso || "setting"), recs.map((d) => fila(eid, n.datos.instancia, n.herramienta, d, "sync")).filter(Boolean) as any[]);
      await nombrarCitas(eid, filas).catch(() => {});
      for (let i = 0; i < filas.length; i += 250) {
        const { error } = await db.from("mkt_mensajes").upsert(filas.slice(i, i + 250), { onConflict: "mid", ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      }
      await guardarReacciones(recs);
      guardados += filas.length;
      if (pagina >= Number(m?.pages ?? 1)) await nombrarGrupos(eid, n.datos.instancia).catch(() => {});
    }
    return json({ pagina, paginas, total, guardados, sigue: pagina < paginas });
  }

  // Foto, audio, vídeo o documento de un mensaje: se copia a Storage la primera vez y se da un enlace de 1 hora.
  if (accion === "media") {
    await miembro(req, eid);
    const mid = String(body.mid ?? "");
    const { data: m } = await db.from("mkt_mensajes").select("mid,adjunto").eq("empresa_id", eid).eq("mid", mid).maybeSingle();
    const adj = String(m?.adjunto ?? "");
    if (!adj) return json({ error: "Este mensaje no tiene archivo" }, 404);
    await asegurarBucket();
    if (!adj.startsWith("st:") && !adj.startsWith("evo:")) return json({ url: adj }); // enlace normal (Instagram)
    const ruta = await copiarMedia(eid, mid, adj);
    if (!ruta) return json({ error: "El servidor ya no tiene este archivo" }, 404);
    const { data: f, error } = await db.storage.from(BUCKET).createSignedUrl(ruta, 3600);
    if (error) throw new Error(error.message);
    return json({ url: f.signedUrl });
  }

  // Dirección firmada para que la app suba el archivo a enviar (no depende de permisos del almacén).
  if (accion === "subida") {
    await miembro(req, eid, "editar");
    await asegurarBucket();
    const limpio = String(body.nombre ?? "archivo").normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80) || "archivo";
    const ruta = `${eid}/salida/${crypto.randomUUID()}-${limpio}`;
    const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(ruta);
    if (error) throw new Error(error.message);
    return json({ ruta, token: data.token });
  }

  // Enviar un archivo (o una nota de voz) que la app ya subió a mkt-wa/<empresa>/salida/.
  if (accion === "archivo") {
    const uid = await miembro(req, eid, "editar");
    const ruta = String(body.ruta ?? ""), mime = String(body.mime ?? "application/octet-stream"), nombre = String(body.nombre ?? "archivo").slice(0, 120);
    const texto = String(body.texto ?? "").trim().slice(0, 1000), grupo = String(body.grupo ?? ""), pid = String(body.persona ?? "");
    if (!ruta.startsWith(`${eid}/salida/`)) return json({ error: "Archivo no válido" }, 400);
    let contacto = "", persona: string | null = null;
    if (grupo) {
      if (!/^[0-9-]+@g\.us$/.test(grupo)) return json({ error: "Grupo no válido" }, 400);
      contacto = grupo;
    } else {
      const { data: per } = await db.from("mkt_personas").select("id,telefono").eq("id", pid).eq("empresa_id", eid).maybeSingle();
      if (!per) return json({ error: "Persona no encontrada" }, 400);
      persona = per.id;
      const { data: u } = await db.from("mkt_mensajes").select("contacto").eq("persona_id", pid).eq("canal", "WA").order("at", { ascending: false }).limit(1);
      contacto = u?.[0]?.contacto ?? String(per.telefono ?? "").replace(/\D/g, "");
      if (contacto.length < 8) return json({ error: "Esta persona no tiene teléfono" }, 400);
    }
    const { data: ult } = await db.from("mkt_mensajes").select("numero").eq("empresa_id", eid).eq("canal", "WA").eq("contacto", contacto).not("numero", "is", null).order("at", { ascending: false }).limit(1);
    // Por el número del apartado desde el que se envía: Closer, el del closer (solo a quien ha agendado con él); Setting, los de setting.
    const usoDe = (x: { datos: Record<string, any> }) => String(x.datos?.uso || "setting");
    let evos = await numeros(eid);
    if (body.uso === "closer" && !grupo) {
      const { data: rol } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", uid).maybeSingle();
      const { data: eq } = await db.from("mkt_equipo").select("id").eq("empresa_id", eid).eq("user_id", uid);
      const mio = (eq ?? []).map((e: any) => String(e.id));
      let cq = db.from("mkt_citas").select("id").eq("empresa_id", eid).eq("persona_id", persona ?? "").limit(1);
      if (rol?.rol !== "admin") cq = cq.in("equipo_id", mio.length ? mio : ["00000000-0000-0000-0000-000000000000"]);
      const { data: cita } = await cq;
      if (!persona || !cita?.length) return json({ error: "Desde Closer solo se puede escribir a personas que han agendado una llamada contigo" }, 403);
      evos = evos.filter((x) => usoDe(x) === "closer");
      if (!evos.length) return json({ error: "No hay ningún número de closer conectado (Conexiones › WhatsApp, uso «Closer»)" }, 400);
      const mios = evos.filter((x) => mio.includes(String(x.datos?.equipo_id ?? "")));
      if (mios.length) evos = mios;
    } else if (!grupo) {
      evos = evos.filter((x) => usoDe(x) === "setting");
    }
    const n = evos.find((x) => x.herramienta === ult?.[0]?.numero) ?? evos.find((x) => x.datos?.principal) ?? evos[0];
    if (!n) return json({ error: "No hay ningún número de WhatsApp en el servidor propio" }, 400);
    const { data: f, error: e1 } = await db.storage.from(BUCKET).createSignedUrl(ruta, 3600);
    if (e1) throw new Error(e1.message);
    const s = await servidor(eid);
    const inst = encodeURIComponent(n.datos.instancia);
    const j = body.audio
      ? await evo(s, `/message/sendWhatsAppAudio/${inst}`, { number: contacto, audio: f.signedUrl })
      : await evo(s, `/message/sendMedia/${inst}`, { number: contacto, mediatype: tipoDe(mime), mimetype: mime, media: f.signedUrl, fileName: nombre, caption: texto || undefined });
    const etiqueta = body.audio ? "🎤 Audio" : tipoDe(mime) === "image" ? "📷 Foto" : tipoDe(mime) === "video" ? "🎥 Vídeo" : `📄 ${nombre}`;
    const nueva = { mid: `wa:${j?.key?.id ?? crypto.randomUUID()}`, empresa_id: eid, canal: "WA", contacto, numero: n.herramienta, conv_id: n.datos.instancia,
      persona_id: persona, at: new Date().toISOString(), nos: true, texto: texto || etiqueta, adjunto: `st:${ruta}|${mime}|${nombre.replace(/\|/g, " ")}`, origen: "app", enviado_por: uid, estado: "enviado" };
    await db.from("mkt_mensajes").upsert(nueva, { onConflict: "mid", ignoreDuplicates: true });
    // Si el aviso de WhatsApp llegó antes, el mensaje ya estaba como «fuera de la app»: se apunta quién lo envió.
    await db.from("mkt_mensajes").update({ origen: "app", enviado_por: uid }).eq("mid", nueva.mid).is("enviado_por", null);
    return json({ ok: true, mensaje: nueva });
  }

  // Mi WhatsApp: cada persona del equipo conecta su propio número (QR en nuestro servidor). Su uso (setting, closer o soporte)
  // sale de su puesto y de sus permisos; sin ningún apartado de conversaciones no puede conectarlo.
  if (accion === "mi_whatsapp") {
    const uid = await miembro(req, eid);
    const { data: e } = await db.from("mkt_equipo").select("id,nombre").eq("empresa_id", eid).eq("user_id", uid).maybeSingle();
    if (!e) return json({ error: "Tu usuario no está en el equipo. Pide a un administrador que te añada." }, 403);
    const { data: uso } = await db.rpc("mkt_wa_uso_de", { eid, equipo: e.id });
    if (!uso) return json({ error: "No tienes permiso para conectar un número. Pide a un administrador acceso a Conversaciones (Setting, Closer o Soporte)." }, 403);
    const mio = (await numeros(eid)).find((x) => x.datos?.equipo_id === e.id);
    let herr = mio?.herramienta ?? "", inst = String(mio?.datos?.instancia ?? "");
    if (!mio) {
      if (!body.crear) return json({ numero: null, uso, conectado: false });
      const s = await servidor(eid);
      const base = String(e.nombre ?? "equipo").normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 24) || "equipo";
      inst = `${base}-${crypto.randomUUID().slice(0, 4)}`;
      herr = "wa_" + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      await evo(s, "/instance/create", { instanceName: inst, integration: "WHATSAPP-BAILEYS", qrcode: true });
      const { error } = await db.from("mkt_credenciales").insert({ empresa_id: eid, herramienta: herr, secreto: "evolution",
        datos: { nombre: `WhatsApp de ${e.nombre}`, numero: "", modo: "evo", instancia: inst, equipo_id: e.id, principal: "", idioma: "es" } });
      if (error) throw new Error(error.message);
      await db.from("mkt_conexiones").upsert({ empresa_id: eid, herramienta: herr, estado: "comprobando", detalle: "Esperando a que escanees el QR", updated_at: new Date().toISOString() }, { onConflict: "empresa_id,herramienta" });
    }
    const s = await servidor(eid);
    const st = await evo(s, `/instance/connectionState/${encodeURIComponent(inst)}`).catch(() => null);
    const conectado = (st?.instance?.state ?? st?.state) === "open";
    let qr: string | null = null;
    if (!conectado && body.qr) {
      const j = await evo(s, `/instance/connect/${encodeURIComponent(inst)}`);
      const b = String(j?.base64 ?? j?.qrcode?.base64 ?? "");
      if (b) qr = b.startsWith("data:") ? b : `data:image/png;base64,${b}`;
    }
    return json({ numero: herr, uso, conectado, qr });
  }

  // Transcripción de una nota de voz: se hace una vez y se guarda en el mensaje.
  if (accion === "transcribir") {
    await miembro(req, eid);
    const mid = String(body.mid ?? "");
    const { data: m } = await db.from("mkt_mensajes").select("mid,adjunto,texto,transcripcion").eq("empresa_id", eid).eq("mid", mid).maybeSingle();
    if (!m) return json({ error: "Mensaje no encontrado" }, 404);
    if (m.transcripcion) return json({ transcripcion: m.transcripcion });
    if (!m.adjunto && videoEnlazado(m.texto)) return json({ transcripcion: await resumirVideoMensaje(eid, mid, String(m.texto)) });
    if (!String(m.adjunto ?? "").replace(/^(evo|st):/, "").split("|")[1]?.startsWith("audio/")) return json({ error: "No es un audio" }, 400);
    const texto = await transcribirMensaje(eid, mid, String(m.adjunto));
    return json({ transcripcion: texto });
  }

  // Resumen con IA de la conversación (persona: WhatsApp + Instagram; o un grupo).
  if (accion === "resumen") {
    const uid = await miembro(req, eid);
    const r = await hacerResumen(eid, { grupo: String(body.grupo ?? ""), pid: String(body.persona ?? "") }, uid);
    if (!r) return json({ error: "Aún no hay mensajes para resumir" }, 400);
    return json({ ok: true, ...r });
  }

  return json({ error: "Acción no válida" }, 400);
}

/** Resume la conversación con IA y lo deja como nota interna fijada (la anterior del resumen se desfija). null si no hay mensajes. */
async function hacerResumen(eid: string, d: { grupo?: string; pid?: string }, uid: string | null) {
  const grupo = d.grupo ?? "", pid = d.pid ?? "";
  if (!grupo && !pid) return null;
  let q = db.from("mkt_mensajes").select("at,nos,texto,canal,autor,transcripcion,origen").eq("empresa_id", eid).is("borrado_at", null).order("at", { ascending: false }).limit(400);
  q = grupo ? q.eq("contacto", grupo) : q.eq("persona_id", pid);
  const { data: msgs } = await q;
  const lista = (msgs ?? []).reverse().filter((m: any) => m.origen !== "ia");
  const reales = lista.filter((m: any) => m.canal !== "NOTA");
  if (!reales.length) return null;
  // Grupos: el resumen parte del anterior y marca qué mensajes son nuevos desde entonces.
  const { data: prev } = grupo ? await db.from("mkt_wa_grupos").select("resumen_ia,resumen_at").eq("empresa_id", eid).eq("jid", grupo).maybeSingle() : { data: null };
  const corte = prev?.resumen_ia && prev?.resumen_at ? String(prev.resumen_at) : "";
  let marcado = false;
  const linea = (m: any) => {
    const sep = corte && !marcado && Date.parse(m.at) > Date.parse(corte) ? ((marcado = true), "\n——— MENSAJES NUEVOS DESDE EL ÚLTIMO RESUMEN ———\n") : "";
    return sep + `[${String(m.at).slice(0, 16).replace("T", " ")}] ${m.canal === "NOTA" ? "NOTA INTERNA DEL EQUIPO" : m.nos ? "Equipo" : (m.autor || "Lead")}: ${String(m.transcripcion ? (m.texto ? `${m.texto} (vídeo: ${m.transcripcion})` : `(audio) ${m.transcripcion}`) : m.texto ?? "").slice(0, 900)}`;
  };
  const cuerpo = lista.map(linea).join("\n").slice(-60000);
  const txt = corte ? `RESUMEN ANTERIOR (${corte.slice(0, 16).replace("T", " ")}):\n${String(prev!.resumen_ia).slice(0, 4000)}\n\nCONVERSACIÓN:\n${cuerpo}` : cuerpo;
  const v = await videosDe(lista).catch(() => ({ youtube: [] as string[], looms: [] as string[] }));
  const conVideos = v.looms.length ? `${txt}\n\nTRANSCRIPCIONES DE LOOM ENVIADOS EN LA CONVERSACIÓN:\n${v.looms.join("\n")}` : txt;
  const resumen = (await resumirIA(conVideos, !!grupo, v.youtube)).replace(/^```(?:markdown)?\s*|\s*```$/g, "").trim();
  const ahora = new Date().toISOString();
  const cambios = { resumen_ia: resumen, resumen_at: ahora, resumen_n: reales.length };
  if (grupo) await db.from("mkt_wa_grupos").update(cambios).eq("empresa_id", eid).eq("jid", grupo);
  else await db.from("mkt_personas").update(cambios).eq("id", pid).eq("empresa_id", eid);
  // Nota interna fijada: la ve todo el equipo arriba del chat.
  let viejas = db.from("mkt_mensajes").update({ anclado_at: null, anclado_por: null }).eq("empresa_id", eid).eq("canal", "NOTA").eq("origen", "ia").not("anclado_at", "is", null);
  viejas = grupo ? viejas.eq("contacto", grupo) : viejas.eq("persona_id", pid);
  await viejas;
  const nota = { mid: `nota:${crypto.randomUUID()}`, empresa_id: eid, canal: "NOTA", contacto: grupo || pid, persona_id: grupo ? null : pid, at: ahora, nos: true,
    texto: resumen.slice(0, 4000), origen: "ia", enviado_por: uid, anclado_at: ahora, anclado_por: uid };
  const { error } = await db.from("mkt_mensajes").insert(nota);
  if (error) throw new Error(error.message);
  return { ...cambios, nota };
}

/** Resumen nocturno (cron): las conversaciones con mensajes nuevos desde su último resumen, unas pocas por llamada. */
async function resumenNoche(): Promise<Record<string, number>> {
  const t0 = Date.now(), desde = new Date(Date.now() - 3 * 864e5).toISOString();
  let hechos = 0, saltados = 0, fallos = 0;
  const pendientes = async () => {
    const [{ data: ps }, { data: gs }] = await Promise.all([
      db.from("mkt_personas").select("id,empresa_id,msg_at,resumen_at").gte("msg_at", desde).order("msg_at", { ascending: false }).limit(400),
      db.from("mkt_wa_grupos").select("jid,empresa_id,msg_at,resumen_at").gte("msg_at", desde).order("msg_at", { ascending: false }).limit(200),
    ]);
    const viejo = (x: any) => !x.resumen_at || x.msg_at > x.resumen_at;
    return [...(gs ?? []).filter(viejo).map((g: any) => ({ eid: g.empresa_id, grupo: g.jid })), ...(ps ?? []).filter(viejo).map((p: any) => ({ eid: p.empresa_id, pid: p.id }))];
  };
  const cola = await pendientes();
  for (const c of cola) {
    if (Date.now() - t0 > 40000) break;
    try {
      const r = await hacerResumen(c.eid, c, null);
      if (r) hechos++;
      else {
        saltados++;
        const ahora = new Date().toISOString();
        if (c.grupo) await db.from("mkt_wa_grupos").update({ resumen_at: ahora }).eq("empresa_id", c.eid).eq("jid", c.grupo);
        else await db.from("mkt_personas").update({ resumen_at: ahora }).eq("id", c.pid);
      }
    } catch (e) { fallos++; console.error("resumen noche", (e as Error).message); if (/IA no respondió/.test((e as Error).message)) break; }
  }
  return { pendientes: cola.length, hechos, saltados, fallos };
}
