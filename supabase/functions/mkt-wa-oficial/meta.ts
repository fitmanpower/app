// Todo lo que la app habla con la API oficial de WhatsApp (Graph API). Solo lo usa mkt-wa-oficial: ninguna otra función envía por aquí.
// La base de datos (mkt_wa_oficial_autorizar) comprueba la cuenta que paga, el modo prueba y las 24 h, y solo entonces entrega el token.
// Un envío del que no se sabe si salió queda «para revisar» y no se repite.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { EnvioOficial, ResultadoOficial } from "./wa-oficial.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
/** messaging_account_id: https://developers.facebook.com/documentation/business-messaging/whatsapp/account-model-evolution/messaging/ */
export const GRAPH = "https://graph.facebook.com/v26.0";
/** Cuenta de Funnelchat, que usa el mismo número en producción: la app no puede llegar a ella ni tocar sus suscripciones. */
export const CUENTA_AJENA = "1661434902687603";
export const BUCKET = "mkt-wa";

export type NumeroOficial = { empresa_id: string; numero: string; phone_number_id: string | null; waba_id: string | null; token_at: string | null; activo: boolean; prueba: boolean };
export async function numeroOficial(db: SupabaseClient, eid: string, numero: string): Promise<NumeroOficial | null> {
  const { data, error } = await db.from("mkt_wa_oficial").select("empresa_id,numero,phone_number_id,waba_id,token_at,activo,prueba").eq("empresa_id", eid).eq("numero", numero).maybeSingle();
  if (error) throw new Error(error.message);
  return data as NumeroOficial | null;
}

const limpiar = (t: string, token?: string) => (token ? t.split(token).join("•••") : t).replace(/EAA[\w-]{20,}/g, "•••");
const ERRORES: Record<number, string> = {
  190: "El token no es válido o ha caducado: pega uno nuevo en Conexiones › WhatsApp",
  10: "El token no tiene permiso para enviar desde este número",
  200: "El token no tiene permiso para enviar desde este número",
  131005: "El token no tiene permiso para enviar desde este número",
  131026: "No se puede entregar: puede que ese teléfono no tenga WhatsApp o no acepte mensajes de empresas",
  131042: "La cuenta de WhatsApp que paga no tiene un método de pago válido",
  131047: "Han pasado más de 24 h desde su último mensaje: solo se puede enviar una plantilla",
  131049: "WhatsApp ha decidido no entregarlo para no cansar a esa persona con mensajes de marketing",
  132001: "Esa plantilla no existe en ese idioma en la cuenta que paga",
  132015: "Esa plantilla está pausada por Meta",
};
/** Motivo de un error de Meta, sin datos secretos. */
export function motivo(e: Any, token?: string): string {
  const code = Number(e?.code) || 0;
  const det = String(e?.error_data?.details ?? e?.message ?? e?.title ?? "error desconocido");
  return limpiar(`${ERRORES[code] ? ERRORES[code] + ". " : ""}Meta${code ? ` (${code})` : ""}: ${det}`, token).slice(0, 400);
}
export class ErrorMeta extends Error {
  /** definitivo: Meta ha contestado que no (no es un corte ni un fallo suyo). */
  constructor(m: string, readonly definitivo: boolean, readonly codigo = 0) { super(m); }
}
/** Consulta (o alta de avisos) en Graph API. El token va en la cabecera, nunca en la dirección. */
export async function graph(token: string, ruta: string, init: RequestInit = {}): Promise<Any> {
  let r: Response, j: Any;
  try {
    r = await fetch(`${GRAPH}/${ruta}`, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers ?? {}) }, signal: init.signal ?? AbortSignal.timeout(15000) });
    j = await r.json().catch(() => null);
  } catch { throw new ErrorMeta("Meta no ha contestado. Prueba en un momento", false); }
  if (!r.ok || j?.error) {
    const code = Number(j?.error?.code) || 0;
    throw new ErrorMeta(j?.error ? motivo(j.error, token) : `Meta respondió ${r.status}`, !!j?.error && r.status < 500 && ![1, 2, 4, 17, 32, 80007].includes(code) && !j.error.is_transient, code);
  }
  return j;
}
export async function tokenOficial(db: SupabaseClient, eid: string, numero: string): Promise<string> {
  const { data } = await db.rpc("mkt_wa_oficial_token", { eid, p_numero: numero });
  if (!data) throw new Error("Este número no tiene token: pégalo en Conexiones › WhatsApp");
  return data as string;
}

// ───── Comprobar un número (solo consultas) ─────
export type Comprobacion = { ok: boolean; error?: string; detalle?: string; avisos: string[]; recibe: boolean };
const soloCifras = (t: unknown) => String(t ?? "").replace(/\D/g, "");
/** El token llega a la cuenta que paga, el Phone number ID es de esa cuenta y NO llega a la cuenta ajena. Si algo no cuadra, el número no se activa. */
export async function comprobarNumero(db: SupabaseClient, eid: string, numero: string): Promise<Comprobacion> {
  const n = await numeroOficial(db, eid, numero);
  if (!n) return { ok: false, error: "Ese número no está conectado por la API oficial", avisos: [], recibe: false };
  const activar = async (si: boolean) => {
    const { data, error } = await db.rpc("mkt_wa_oficial_activar", { eid, p_numero: numero, p_token_at: n.token_at, p_activo: si });
    if (error) throw new Error(error.message);
    if (si && !data) throw new Error("El token ha cambiado mientras se comprobaba: vuelve a guardar");
  };
  const avisos: string[] = [];
  try {
    const no = (t: string) => { throw new ErrorMeta(t, true); };
    if (!n.waba_id) no("Falta el «ID de la cuenta de WhatsApp» que paga los mensajes");
    if (!n.phone_number_id) no("Falta el Phone number ID");
    if (n.waba_id === CUENTA_AJENA) no("Esa es la cuenta de Funnelchat: pon el ID de la cuenta que debe pagar los mensajes de la app");
    const tk = await tokenOficial(db, eid, numero);

    // De qué app es el token, si caduca, qué permisos tiene y a qué cuentas llega.
    const { data: app } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "meta_app").maybeSingle();
    const appId = String((app?.datos as Any)?.app_id ?? "");
    if (!appId || !app?.secreto) no("Falta la app de Meta en Conexiones (ID y clave secreta): hace falta para comprobar el token y recibir mensajes");
    const d = (await graph(`${appId}|${app!.secreto}`, `debug_token?${new URLSearchParams({ input_token: tk })}`).catch((e) => {
      throw e instanceof ErrorMeta && e.definitivo ? new ErrorMeta(`Meta no reconoce el token con la app de Conexiones (${appId}). Genera el token para esa misma app`, true) : e;
    })).data ?? {};
    if (!d.is_valid) no("El token no es válido o ha caducado");
    if (String(d.app_id) !== appId) no(`El token es de otra app de Meta (${d.app_id}). Genéralo para la app de Conexiones (${appId}): si no, no llegarían los mensajes ni los estados`);
    const faltan = ["whatsapp_business_messaging", "whatsapp_business_management"].filter((p) => !(d.scopes ?? []).includes(p));
    if (faltan.length) no(`Al token le falta el permiso ${faltan.join(" y ")}`);
    if (Number(d.expires_at)) avisos.push(`El token caduca el ${new Date(Number(d.expires_at) * 1000).toLocaleDateString("es-ES")}: mejor uno permanente de usuario del sistema`);

    // La cuenta de Funnelchat: ni en la lista de cuentas del token ni preguntando por ella.
    const cuentas = new Set<string>(((d.granular_scopes ?? []) as Any[]).filter((g) => String(g.scope).startsWith("whatsapp_business")).flatMap((g) => (g.target_ids ?? []).map(String)));
    const llega = cuentas.has(CUENTA_AJENA) || await graph(tk, `${CUENTA_AJENA}?fields=id`).then(() => true, (e) => {
      if (e instanceof ErrorMeta && e.definitivo) return false;
      throw e; // sin respuesta clara no se puede asegurar: no se activa
    });
    if (llega) no(`El token también llega a la cuenta de Funnelchat (${CUENTA_AJENA}). El número NO se ha activado: quita esa cuenta al usuario del sistema y genera otro token solo con ${n.waba_id}`);
    const otras = [...cuentas].filter((x) => x !== n.waba_id);
    if (otras.length) avisos.push(`El token también llega a otras cuentas de WhatsApp: ${otras.join(", ")}`);

    // La cuenta que paga y su lista de números.
    const w = await graph(tk, `${n.waba_id}?fields=id,name`).catch((e) => { throw e instanceof ErrorMeta && e.definitivo ? new ErrorMeta(`El token no llega a la cuenta ${n.waba_id}`, true) : e; });
    let ruta = `${n.waba_id}/phone_numbers?fields=id,display_phone_number,verified_name&limit=100`, tel: Any = null;
    for (let i = 0; i < 10 && ruta && !tel; i++) {
      const j = await graph(tk, ruta);
      tel = (j.data ?? []).find((x: Any) => String(x.id) === n.phone_number_id) ?? null;
      const sig = j.paging?.next ? j.paging?.cursors?.after : null;
      ruta = sig ? `${n.waba_id}/phone_numbers?fields=id,display_phone_number,verified_name&limit=100&after=${encodeURIComponent(sig)}` : "";
    }
    if (!tel) no(`El Phone number ID ${n.phone_number_id} no está en la cuenta «${w.name ?? n.waba_id}»`);
    const { data: c } = await db.from("mkt_credenciales").select("datos").eq("empresa_id", eid).eq("herramienta", numero).maybeSingle();
    const escrito = soloCifras((c?.datos as Any)?.numero);
    if (escrito && soloCifras(tel.display_phone_number) !== escrito) no(`Ese Phone number ID es del número ${tel.display_phone_number}, no del que has escrito`);

    const recibe = await recibiendo(tk, n.waba_id!, appId).catch(() => false);
    if (!recibe) avisos.push("Falta activar la recepción de mensajes");
    await activar(true);
    return { ok: true, detalle: `API oficial · ${tel.verified_name ?? ""} ${tel.display_phone_number ?? ""} · paga «${w.name ?? n.waba_id}»`.replace(/ +/g, " "), avisos, recibe };
  } catch (e) {
    // Un corte de Meta no desactiva un número que ya funcionaba; un «no» claro, sí.
    if (e instanceof ErrorMeta && e.definitivo) await activar(false);
    return { ok: false, error: (e as Error).message, avisos, recibe: false };
  }
}
const recibiendo = async (tk: string, waba: string, appId: string) =>
  ((await graph(tk, `${waba}/subscribed_apps`)).data ?? []).some((x: Any) => String(x.whatsapp_business_api_data?.id ?? x.id) === appId);
/** Empieza (o deja) de recibir los mensajes de la cuenta que paga. Solo cambia la suscripción de NUESTRA app en esa cuenta. */
export async function recepcion(db: SupabaseClient, eid: string, numero: string, activar: boolean): Promise<void> {
  const n = await numeroOficial(db, eid, numero);
  if (!n?.waba_id) throw new Error("Falta el «ID de la cuenta de WhatsApp»");
  if (n.waba_id === CUENTA_AJENA) throw new Error("Esa es la cuenta de Funnelchat: no se toca");
  if (activar && !n.activo) throw new Error("Primero guarda el número y corrige lo que falte");
  if (!activar) {
    const { data } = await db.from("mkt_wa_oficial").select("numero").eq("waba_id", n.waba_id).neq("numero", numero).limit(1);
    if (data?.length) throw new Error("Otro número de la app usa la misma cuenta de WhatsApp: si se corta, tampoco recibiría");
  }
  await graph(await tokenOficial(db, eid, numero), `${n.waba_id}/subscribed_apps`, { method: activar ? "POST" : "DELETE" });
}

// ───── Plantillas ─────
export type Plantilla = { nombre: string; idioma: string; categoria: string; cuerpo: string; cabecera: string; pie: string; variables: string[]; con_nombre: boolean; no_vale: string | null;
  /** Archivo que lleva arriba: hay que mandarlo cada vez (sin él, no_vale). */ media: "video" | "image" | "document" | null };
/** Plantilla de Meta → lo que necesita la app. no_vale: por qué no se puede enviar desde aquí. */
export function leerPlantilla(t: Any): Plantilla {
  const c = (tipo: string) => (t.components ?? []).find((x: Any) => String(x.type).toUpperCase() === tipo);
  const cuerpo = String(c("BODY")?.text ?? ""), cab = c("HEADER"), vars = (x: string) => [...new Set([...x.matchAll(/\{\{\s*([\w]+)\s*\}\}/g)].map((m) => m[1]))];
  const botones = (c("BUTTONS")?.buttons ?? []) as Any[];
  const formato = String(cab?.format ?? "TEXT").toUpperCase(), lleva = ({ VIDEO: "video", IMAGE: "image", DOCUMENT: "document" } as const)[formato] ?? null;
  const otro = formato !== "TEXT" && !lleva ? "lleva una cabecera que la app no sabe enviar"
    : vars(String(cab?.text ?? "")).length ? "lleva variables en la cabecera"
    : botones.some((b) => /\{\{/.test(String(b.url ?? "")) || !["URL", "QUICK_REPLY", "PHONE_NUMBER"].includes(String(b.type).toUpperCase())) ? "lleva un botón con datos variables" : null;
  const no_vale = otro ?? (lleva ? "le falta el archivo que lleva arriba (Configuración › Plantillas de WhatsApp)" : null);
  return { nombre: t.name, idioma: t.language, categoria: String(t.category ?? ""), cuerpo, cabecera: String(cab?.text ?? ""), pie: String(c("FOOTER")?.text ?? ""),
    variables: vars(cuerpo), con_nombre: String(t.parameter_format ?? "").toUpperCase() === "NAMED", no_vale, media: otro ? null : lleva };
}
/** Plantillas aprobadas de la cuenta que paga (las de otras cuentas del mismo número no sirven). */
export async function plantillasOficiales(db: SupabaseClient, n: NumeroOficial, nombre?: string): Promise<Plantilla[]> {
  if (!n.waba_id) throw new Error("Falta el «ID de la cuenta de WhatsApp» que paga los mensajes (Conexiones › WhatsApp)");
  const tk = await tokenOficial(db, n.empresa_id, n.numero);
  const q = new URLSearchParams({ fields: "name,language,status,category,parameter_format,components", status: "APPROVED", limit: "200", ...(nombre ? { name: nombre } : {}) });
  const j = await graph(tk, `${n.waba_id}/message_templates?${q}`);
  const l = ((j.data ?? []) as Any[]).filter((t) => t.status === "APPROVED" && (!nombre || t.name === nombre)).map(leerPlantilla);
  for (const p of l) recientes.set(claveDe(n, p.nombre, p.idioma), { p, at: Date.now() });
  return l;
}
/** Plantillas leídas hace menos de 5 minutos: al enviar no se le vuelven a pedir a Meta. Si ya no vale, Meta rechaza el envío y se olvida. */
const recientes = new Map<string, { p: Plantilla; at: number }>();
const claveDe = (n: NumeroOficial, nombre: string, idioma: string) => [n.empresa_id, n.numero, n.waba_id, nombre, idioma].join("|");
async function plantillaPara(db: SupabaseClient, n: NumeroOficial, nombre: string, idioma: string): Promise<{ p: Plantilla | null; reciente: boolean }> {
  const r = recientes.get(claveDe(n, nombre, idioma));
  if (r && Date.now() - r.at < 5 * 60e3) return { p: r.p, reciente: true };
  return { p: (await plantillasOficiales(db, n, nombre)).find((x) => x.idioma === idioma) ?? null, reciente: false };
}
/** Archivo con el que se envía una plantilla que lo lleva arriba: el guardado en Configuración › Plantillas de WhatsApp. */
async function archivoGuardado(db: SupabaseClient, n: NumeroOficial, nombre: string, idioma: string): Promise<{ url: string; mime: string; nombre: string; adjunto: string }> {
  const { data: a, error } = await db.from("mkt_wa_plantilla_archivos").select("ruta,mime,archivo").eq("empresa_id", n.empresa_id).eq("waba_id", n.waba_id ?? "").eq("nombre", nombre).eq("idioma", idioma).maybeSingle();
  if (error) throw new Error(error.message);
  if (!a) throw new Error("A esa plantilla le falta el archivo que lleva arriba: súbelo en Configuración › Plantillas de WhatsApp");
  const { data: f, error: e2 } = await db.storage.from(BUCKET).createSignedUrl(a.ruta, 3600);
  if (e2 || !f) throw new Error("No se ha podido leer el archivo de la plantilla");
  return { url: f.signedUrl, mime: a.mime, nombre: a.archivo, adjunto: `st:${a.ruta}|${a.mime}|${a.archivo}` };
}
const unaLinea = (t: string) => t.replace(/\s*\n+\s*/g, " · ").replace(/\t/g, " ").replace(/ {4,}/g, "   ").slice(0, 1000);
export function montarPlantilla(p: Plantilla, valores: string[], media?: { url: string; mime: string; nombre: string } | null): { envio: Any; texto: string } {
  if (p.media && media) {
    if (tipoMedia(media.mime) !== p.media) throw new Error(`Esa plantilla lleva arriba ${{ video: "un vídeo MP4", image: "una foto JPG o PNG", document: "un documento" }[p.media]}, y el archivo es de otro tipo`);
  } else if (p.no_vale) throw new Error(`Esa plantilla no se puede enviar desde la app: ${p.no_vale}`);
  const v = p.variables.map((_, i) => unaLinea(String(valores[i] ?? "").trim()));
  if (v.length !== valores.length || v.some((x) => !x)) throw new Error(`Rellena los ${p.variables.length} huecos de la plantilla`);
  const texto = [p.cabecera, p.cuerpo.replace(/\{\{\s*([\w]+)\s*\}\}/g, (_, k) => v[p.variables.indexOf(k)] ?? ""), p.pie].filter(Boolean).join("\n\n");
  // Posicionales: Meta los espera por su número ({{1}}, {{2}}…), aunque en el texto salgan en otro orden.
  const orden = p.variables.map((k, i) => ({ k, t: v[i] })).sort((a, b) => (p.con_nombre ? 0 : Number(a.k) - Number(b.k)));
  const cabecera = p.media && media ? [{ type: "header", parameters: [{ type: p.media, [p.media]: { link: media.url, ...(p.media === "document" ? { filename: media.nombre || "documento.pdf" } : {}) } }] }] : [];
  return { texto, envio: { name: p.nombre, language: { code: p.idioma },
    ...(v.length || cabecera.length ? { components: [...cabecera, ...(!v.length ? [] : [{ type: "body", parameters: orden.map((x) => ({ type: "text", ...(p.con_nombre ? { parameter_name: x.k } : {}), text: x.t })) }])] } : {}) } };
}

// ───── Envío ─────
/** Lo que admite la API de Meta para cada tipo de archivo. */
export function tipoMedia(mime: string): "image" | "video" | "audio" | "document" {
  const m = mime.split(";")[0];
  if (m.startsWith("image/")) return ["image/jpeg", "image/png"].includes(m) ? "image" : "document";
  if (m.startsWith("video/")) return ["video/mp4", "video/3gpp"].includes(m) ? "video" : "document";
  if (m.startsWith("audio/")) return "audio";
  return "document";
}
const AUDIOS = ["audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/amr"];
const ADJUNTO: Record<string, string> = { image: "📷 Foto", video: "🎥 Vídeo", audio: "🎤 Audio" };
/** Plantilla con la que sale un aviso automático fuera de las 24 h: el texto va en su única variable. */
async function plantillaAviso(db: SupabaseClient, o: EnvioOficial): Promise<EnvioOficial | null> {
  if (o.origen === "manual" || o.contenido.tipo !== "texto") return null;
  const { data: c } = await db.from("mkt_credenciales").select("datos").eq("empresa_id", o.eid).eq("herramienta", o.numero).maybeSingle();
  const d = (c?.datos ?? {}) as Any, nombre = o.plantilla || d.plantilla;
  return nombre ? { ...o, contenido: { tipo: "plantilla", nombre, idioma: d.idioma || "es", valores: [o.contenido.texto] } } : null;
}

/** El único sitio de la app que envía por la API oficial. */
export async function enviarOficial(db: SupabaseClient, o: EnvioOficial): Promise<ResultadoOficial> {
  const c = o.contenido;
  let cuerpo: Any, texto = "", adjunto: string | null = null, deMemoria = "";
  if (c.tipo === "texto") { cuerpo = { type: "text", text: { body: c.texto, preview_url: true } }; texto = c.texto; }
  else if (c.tipo === "media") {
    const t = tipoMedia(c.mime), mime = c.mime.split(";")[0];
    if (t === "audio" && !AUDIOS.includes(mime)) return { ok: false, codigo: "formato", error: "La API oficial de WhatsApp no admite este formato de audio. Usa OGG, MP3 o M4A, o graba con otro navegador" };
    cuerpo = { type: t, [t]: { link: c.url, ...(c.texto && t !== "audio" ? { caption: c.texto } : {}), ...(t === "document" ? { filename: c.nombre || "archivo" } : {}), ...(t === "audio" && c.voz && mime === "audio/ogg" ? { voice: true } : {}) } };
    texto = c.texto || ADJUNTO[t] || `📄 ${c.nombre || "archivo"}`;
    adjunto = c.adjunto ?? null;
  } else {
    const n = await numeroOficial(db, o.eid, o.numero);
    if (!n) return { ok: false, codigo: "numero", error: "Ese número no está conectado por la API oficial" };
    try {
      const { p, reciente } = await plantillaPara(db, n, c.nombre, c.idioma);
      if (reciente) deMemoria = claveDe(n, c.nombre, c.idioma);
      if (!p) return { ok: false, codigo: "plantilla", error: `La plantilla «${c.nombre}» (${c.idioma}) no está aprobada en la cuenta que paga` };
      const media = p.media && !c.media ? await archivoGuardado(db, n, c.nombre, c.idioma) : c.media;
      const m = montarPlantilla(p, c.valores, media);
      cuerpo = { type: "template", template: m.envio }; texto = m.texto; adjunto = media?.adjunto ?? null;
    } catch (e) { return { ok: false, codigo: "plantilla", error: (e as Error).message }; }
  }

  const { data: a, error } = await db.rpc("mkt_wa_oficial_autorizar", { eid: o.eid, p_numero: o.numero, p_tel: o.tel, p_tipo: c.tipo, p_origen: o.origen,
    p_uid: o.uid ?? null, p_clave: o.clave, p_ia: !!o.ia, p_msg: { texto, adjunto, persona: o.persona ?? null, cita: o.cita ?? null } });
  if (error) return { ok: false, codigo: "servidor", error: `No se ha enviado: ${error.message}` };
  const leer = async (envio: string, mid?: string | null) => {
    if (mid) { // recién enviado: ya se sabe cuál es
      const { data: m } = await db.from("mkt_mensajes").select("*").eq("empresa_id", o.eid).eq("mid", mid).maybeSingle();
      if (m) return m as Record<string, Any>;
    }
    const { data: e } = await db.from("mkt_wa_envios").select("mid").eq("id", envio).maybeSingle();
    const { data: m } = await db.from("mkt_mensajes").select("*").eq("mid", e?.mid ?? `wa:envio:${envio}`).maybeSingle();
    return m as Record<string, Any>;
  };
  if (a.repetido) { // ya se pidió: se dice cómo está, sin volver a enviar
    const m = await leer(a.envio), mal = ["fallido", "revisar"].includes(m?.estado);
    return { ok: !mal, ...(mal ? { codigo: m.estado, error: m.error } : {}), mensaje: m };
  }
  if (!a.ok) {
    const otra = a.codigo === "ventana" ? await plantillaAviso(db, o) : null;
    return otra ? await enviarOficial(db, otra) : { ok: false, codigo: a.codigo, error: a.error };
  }

  // Desde aquí el mensaje puede haber salido: cualquier duda queda «para revisar».
  let estado = "revisar", mid: string | null = null, err: string | null = "No se sabe si salió: Meta no contestó a tiempo. Compruébalo antes de volver a escribirle";
  try {
    const citado = o.cita?.mid?.startsWith("wa:wamid") ? { context: { message_id: o.cita.mid.slice(3) } } : {};
    const r = await fetch(`${GRAPH}/${a.phone_number_id}/messages`, {
      method: "POST", signal: AbortSignal.timeout(25000), headers: { authorization: `Bearer ${a.token}`, "content-type": "application/json" },
      // Como flujo y no como texto: si se corta la conexión, Deno repite solo los POST con texto y el mensaje podría salir dos veces.
      body: new Blob([JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: o.tel, messaging_account_id: a.waba_id, biz_opaque_callback_data: a.envio, ...citado, ...cuerpo })]).stream(),
    });
    const j = await r.json().catch(() => null);
    const id = j?.messages?.[0]?.id;
    if (r.ok && id) { estado = "enviado"; mid = id; err = null; }
    else if (r.status >= 400 && r.status < 500 && j?.error && !j.error.is_transient) { estado = "fallido"; err = motivo(j.error, a.token); if (deMemoria) recientes.delete(deMemoria); }
    else if (j?.error) err = `No se sabe si salió. ${motivo(j.error, a.token)}`;
  } catch { /* sin respuesta: queda para revisar */ }
  const { error: e2 } = await db.rpc("mkt_wa_oficial_resultado", { p_envio: a.envio, p_mid: mid, p_estado: estado, p_error: err });
  if (e2) console.error("wa oficial resultado", a.envio, e2.message);
  const mensaje = await leer(a.envio, mid ? `wa:${mid}` : null);
  // Rechazado por Meta: el mensaje se queda en el chat como fallido, con su motivo.
  return { ok: estado === "enviado", ...(err ? { error: err, codigo: estado } : {}), mensaje };
}

// ───── Archivos recibidos ─────
/** Los archivos de Meta caducan: se copian al almacén de la app. adjunto «meta:<id>|<tipo>|<nombre>» → «st:<ruta>|<tipo>|<nombre>». */
export async function copiarMediaOficial(db: SupabaseClient, eid: string, mid: string): Promise<string | null> {
  const { data: m } = await db.from("mkt_mensajes").select("adjunto,numero").eq("empresa_id", eid).eq("mid", mid).maybeSingle();
  const adj = String(m?.adjunto ?? "");
  if (adj.startsWith("st:")) return adj.slice(3).split("|")[0];
  if (!adj.startsWith("meta:") || !m?.numero) return null;
  const [id, mime = "", ...resto] = adj.slice(5).split("|");
  const n = await numeroOficial(db, eid, m.numero);
  if (!n) throw new Error("El número por el que llegó ya no está conectado");
  const tk = await tokenOficial(db, eid, m.numero);
  const j = await graph(tk, `${encodeURIComponent(id)}?phone_number_id=${n.phone_number_id}`);
  const u = new URL(String(j.url));
  // El token solo viaja a servidores de Meta.
  if (u.protocol !== "https:" || !/(^|\.)(fbsbx\.com|facebook\.com|fbcdn\.net|whatsapp\.net)$/.test(u.hostname)) throw new Error("Dirección de archivo no esperada");
  let r: Response;
  try { r = await fetch(u, { headers: { authorization: `Bearer ${tk}`, "user-agent": "app" }, signal: AbortSignal.timeout(60000) }); }
  catch { throw new Error("Meta no ha dado el archivo"); }
  if (!r.ok) throw new Error(`Meta no ha dado el archivo (${r.status})`);
  const tipo = (mime || String(j.mime_type ?? "application/octet-stream")).split(";")[0];
  const ruta = `${eid}/wa/${mid.replace(/[^\w-]/g, "_")}`;
  const { data: b } = await db.storage.getBucket(BUCKET);
  if (!b) await db.storage.createBucket(BUCKET, { public: false });
  const { error } = await db.storage.from(BUCKET).upload(ruta, await r.blob(), { contentType: tipo, upsert: true });
  if (error) throw new Error("Almacén: " + error.message);
  await db.from("mkt_mensajes").update({ adjunto: `st:${ruta}|${tipo}|${resto.join("|")}` }).eq("empresa_id", eid).eq("mid", mid);
  return ruta;
}
