// WhatsApp por la API oficial de Meta (números «wa_…» con modo = api). Es el único sitio que envía y recibe por esa vía.
//   GET  ?hub.mode=subscribe…      (Meta) verificación inicial del webhook: el token está en mkt_config «wa_oficial_verify»
//   POST (con X-Hub-Signature-256) (Meta) mensajes que llegan y estados de los enviados → mkt_mensajes. No contesta ni lanza nada.
//   POST ?accion=enviar            (otras funciones, x-sync-key) EnvioOficial: cuenta que paga, modo prueba, 24 h, registro y estado
//   POST ?accion=comprobar         (otras funciones, x-sync-key, body {eid, numero}) comprueba token, cuenta y número, y lo activa o no
//   POST ?accion=media             (otras funciones, x-sync-key, body {eid, mid}) copia a la app un archivo recibido
//   POST ?accion=plantillas        (JWT miembro, body {empresa, numero}) plantillas aprobadas de la cuenta que paga
//   POST ?accion=plantillas_cuenta (JWT admin, body {empresa, numero}) todas, con su estado y el motivo si la rechazan
//   POST ?accion=plantilla_crear   (JWT admin, body {empresa, numero, plantilla}) la envía a revisión de Meta
//   POST ?accion=plantilla_subida  (JWT admin, body {empresa, nombre}) dónde subir la foto, el vídeo o el PDF
//   POST ?accion=plantilla_archivo (JWT admin, body {empresa, numero, nombre, idioma, archivo}) archivo con el que se envía una que ya existe ({ruta, nombre} o {de_meta, nombre})
//   POST ?accion=recepcion         (JWT admin, body {empresa, numero, activar}) alta o baja de NUESTRA app en los avisos de esa cuenta
// Nunca registra, da de baja ni migra números, ni cambia su PIN.
// Despliegue con verify_jwt = false: Meta no manda JWT; cada acción comprueba lo suyo.
import { createClient } from "npm:@supabase/supabase-js@2";
import { comprobarNumero, copiarMediaOficial, enviarOficial, motivo, numeroOficial, plantillasOficiales, recepcion } from "./meta.ts";
import { archivoPlantilla, archivosDe, crearPlantilla, plantillasCuenta, subidaPlantilla } from "./plantillas.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const config = async (clave: string) => {
  const { data, error } = await db.from("mkt_config").select("valor").eq("clave", clave).maybeSingle();
  if (error) throw new Error(error.message);
  return String(data?.valor ?? "");
};
async function miembro(req: Request, eid: string, admin = false) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (admin && m.rol !== "admin")) throw new Error(admin ? "Solo un administrador puede hacer esto" : "Sin acceso");
  return data.user.id;
}
const enSegundoPlano = (p: Promise<unknown>) => {
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(p);
};

// ───── Webhook ─────
/** Empresas cuya app de Meta ha firmado el aviso (HMAC-SHA256 del cuerpo tal cual). Ninguna = firma falsa. */
async function firmantes(cuerpo: Uint8Array<ArrayBuffer>, firma: string): Promise<Set<string>> {
  const hex = firma.match(/^sha256=([0-9a-f]{64})$/i)?.[1];
  if (!hex) return new Set();
  const { data, error } = await db.from("mkt_credenciales").select("empresa_id,secreto").eq("herramienta", "meta_app");
  if (error) throw new Error(error.message);
  const bytes = Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16)), out = new Set<string>();
  for (const c of (data ?? []) as Any[]) {
    if (!c.secreto) continue;
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(c.secreto), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (await crypto.subtle.verify("HMAC", k, bytes, cuerpo)) out.add(c.empresa_id);
  }
  return out;
}
const sinBarras = (t: unknown) => String(t ?? "").replace(/\|/g, " ");
/** Texto y archivo de un mensaje recibido. null = no se guarda. */
function contenido(m: Any): { texto: string; adjunto: string | null } | null {
  const t = String(m.type ?? ""), x = m[t] ?? {};
  const archivo = (nombre = "") => (x.id ? `meta:${sinBarras(x.id)}|${sinBarras(x.mime_type).replace(/\s/g, "")}|${sinBarras(nombre)}|` : null);
  switch (t) {
    case "text": return { texto: String(x.body ?? ""), adjunto: null };
    case "image": return { texto: x.caption || "📷 Foto", adjunto: archivo() };
    case "video": return { texto: x.caption || "🎥 Vídeo", adjunto: archivo() };
    case "audio": return { texto: "🎤 Audio", adjunto: archivo() };
    case "document": return { texto: x.caption || `📄 ${x.filename || "archivo"}`, adjunto: archivo(x.filename) };
    case "sticker": return { texto: "Sticker", adjunto: archivo() };
    case "button": return { texto: String(x.text ?? x.payload ?? "Botón"), adjunto: null };
    case "interactive": return { texto: String(x.button_reply?.title ?? x.list_reply?.title ?? "Respuesta"), adjunto: null };
    case "location": return { texto: `📍 ${[x.name, x.address].filter(Boolean).join(" · ") || "Ubicación"} https://maps.google.com/?q=${x.latitude},${x.longitude}`, adjunto: null };
    case "contacts": return { texto: `👤 ${(Array.isArray(m.contacts) ? m.contacts : []).map((c: Any) => [c.name?.formatted_name, c.phones?.[0]?.phone].filter(Boolean).join(" · ")).join(", ") || "Contacto"}`, adjunto: null };
    case "system": return null; // avisos de WhatsApp (p. ej. ha cambiado de número)
    default: return { texto: "Mensaje de un tipo que la API de WhatsApp no deja ver. Míralo en el móvil o pídele que lo mande de otra forma", adjunto: null };
  }
}
const ESTADOS: Record<string, string> = { sent: "enviado", delivered: "entregado", read: "leido", played: "leido", failed: "fallido" };

async function recibir(cuerpo: Any, quienes: Set<string>) {
  const archivos: { eid: string; mid: string }[] = [];
  for (const en of (cuerpo?.entry ?? []) as Any[]) for (const ch of (en.changes ?? []) as Any[]) {
    if (ch.field !== "messages") continue;
    const v = ch.value ?? {}, phone = String(v.metadata?.phone_number_id ?? "");
    if (!phone) continue;
    const { data: o, error } = await db.from("mkt_wa_oficial").select("empresa_id,numero").eq("phone_number_id", phone).maybeSingle();
    if (error) throw new Error(error.message);
    if (!o || !quienes.has(o.empresa_id)) continue; // número que la app no tiene
    const eid = o.empresa_id as string;

    // Estados de lo que ha enviado la app. Los de otras aplicaciones (Funnelchat) no están en mkt_wa_envios y se ignoran.
    for (const s of (v.statuses ?? []) as Any[]) {
      const estado = ESTADOS[s.status];
      if (!estado || !s.id) continue;
      const { error } = await db.rpc("mkt_wa_oficial_resultado", { p_envio: s.biz_opaque_callback_data ?? null, p_mid: String(s.id), p_estado: estado,
        p_error: estado === "fallido" ? motivo(s.errors?.[0] ?? {}) : null, p_phone: phone });
      if (error) throw new Error(error.message);
    }

    const contactos = (v.contacts ?? []) as Any[];
    for (const m of (v.messages ?? []) as Any[]) {
      if (!m.id) continue;
      // Quien tiene nombre de usuario puede no enseñar su teléfono: Meta manda entonces solo un identificador.
      const tel = String(m.from ?? "").replace(/\D/g, ""), bsuid = String(m.from_user_id ?? "");
      const quien = tel || (bsuid ? `bsuid:${bsuid}` : "");
      if (!quien) continue;
      const ficha = contactos.find((c) => (tel && String(c.wa_id) === tel) || (bsuid && c.user_id === bsuid)) ?? (contactos.length === 1 ? contactos[0] : null);
      const nombre = String(ficha?.profile?.name ?? "").trim() || null;
      if (m.type === "reaction") {
        const { error } = await db.rpc("mkt_wa_reaccion", { m: `wa:${m.reaction?.message_id}`, quien, emoji: String(m.reaction?.emoji ?? ""), nombre });
        if (error) throw new Error(error.message);
        continue;
      }
      const c = contenido(m);
      if (!c) continue;
      const mid = `wa:${m.id}`;
      const { data: ya, error: e0 } = await db.from("mkt_mensajes").select("mid").eq("mid", mid).maybeSingle();
      if (e0) throw new Error(e0.message);
      if (ya) continue; // aviso repetido
      let cita: Any = null;
      if (m.context?.id) {
        const { data: q } = await db.from("mkt_mensajes").select("mid,texto,nos,autor,transcripcion").eq("empresa_id", eid).eq("mid", `wa:${m.context.id}`).maybeSingle();
        cita = q ? { mid: q.mid, texto: String(q.transcripcion || q.texto || "Mensaje").slice(0, 300), autor: null, n: q.nos ? null : q.autor, nos: !!q.nos }
          : { mid: `wa:${m.context.id}`, texto: "Mensaje enviado desde fuera de la app (por ejemplo, Funnelchat)", autor: null, n: null, nos: true };
      }
      let persona: string | null = null;
      if (!tel) {
        // Sin teléfono: la persona se busca por la conversación anterior o se crea aquí (el disparador solo sabe de teléfonos).
        const { data: a } = await db.from("mkt_mensajes").select("persona_id").eq("empresa_id", eid).eq("contacto", quien).not("persona_id", "is", null).limit(1);
        persona = a?.[0]?.persona_id ?? null;
        if (!persona) {
          const { data: p, error } = await db.from("mkt_personas").insert({ empresa_id: eid, nombre: nombre ?? "WhatsApp sin teléfono", canal: "WhatsApp" }).select("id").single();
          if (error) throw new Error(error.message);
          persona = p.id;
        }
      }
      const { data: nueva, error } = await db.from("mkt_mensajes").upsert({ mid, empresa_id: eid, canal: "WA", contacto: quien, numero: o.numero, persona_id: persona,
        at: new Date(Number(m.timestamp) > 0 ? Number(m.timestamp) * 1000 : Date.now()).toISOString(), nos: false, texto: c.texto, adjunto: c.adjunto, autor: nombre, cita, origen: "webhook" },
        { onConflict: "mid", ignoreDuplicates: true }).select("mid");
      if (error) throw new Error(error.message);
      if (nueva?.length && c.adjunto) archivos.push({ eid, mid });
    }
  }
  if (archivos.length) enSegundoPlano(copiar(archivos));
}
/** Los archivos de Meta caducan: se copian al llegar, y de paso alguno que se quedara sin copiar. */
async function copiar(nuevos: { eid: string; mid: string }[]) {
  const { data } = await db.from("mkt_mensajes").select("empresa_id,mid").like("adjunto", "meta:%").is("media_falla", null).gt("at", new Date(Date.now() - 14 * 864e5).toISOString()).order("at").limit(5);
  const lista = new Map([...nuevos, ...((data ?? []) as Any[]).map((x) => ({ eid: x.empresa_id, mid: x.mid }))].map((x) => [x.mid, x]));
  for (const a of lista.values()) await copiarMediaOficial(db, a.eid, a.mid).catch((e) => console.error("wa oficial archivo", (e as Error).message));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const q = new URL(req.url).searchParams, accion = q.get("accion");
  if (req.method === "GET") {
    const esperado = await config("wa_oficial_verify").catch(() => "");
    if (q.get("hub.mode") !== "subscribe" || !esperado || q.get("hub.verify_token") !== esperado) return new Response("no", { status: 403 });
    return new Response(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
  }
  if (!accion) {
    try {
      const bytes = new Uint8Array(await req.arrayBuffer());
      const quienes = await firmantes(bytes, req.headers.get("x-hub-signature-256") ?? "");
      if (!quienes.size) return new Response("firma no válida", { status: 401 });
      await recibir(JSON.parse(new TextDecoder().decode(bytes)), quienes);
      return new Response("ok");
    } catch (e) {
      console.error("wa oficial webhook", (e as Error).message);
      return new Response("error", { status: 500 }); // Meta lo vuelve a mandar; lo ya guardado no se repite
    }
  }
  const body = await req.json().catch(() => ({}));
  try {
    if (accion === "enviar" || accion === "comprobar" || accion === "media") {
      const k = await config("sync_key");
      if (!k || req.headers.get("x-sync-key") !== k) return json({ error: "No autorizado" }, 401);
      const eid = String(body.eid ?? "");
      if (accion === "enviar") return json(await enviarOficial(db, body));
      if (accion === "comprobar") return json(await comprobarNumero(db, eid, String(body.numero ?? "")));
      return json({ ruta: await copiarMediaOficial(db, eid, String(body.mid ?? "")) });
    }
    const eid = String(body.empresa ?? ""), numero = String(body.numero ?? "");
    if (accion === "plantillas") {
      const uid = await miembro(req, eid);
      const { data: suyo } = await db.rpc("mkt_wa_numeros_propios", { eid, p_uid: uid });
      if (!((suyo ?? []) as string[]).includes(numero)) await miembro(req, eid, true); // los de empresa, solo administradores
      const n = await numeroOficial(db, eid, numero);
      if (!n) return json({ error: "Ese número no está conectado por la API oficial" }, 400);
      // Con su archivo guardado, las de foto, vídeo o PDF se envían como las demás. «archivo» = ya lo tiene.
      const [l, archivos] = await Promise.all([plantillasOficiales(db, n), archivosDe(db, n)]);
      return json({ plantillas: l.map((p) => { const a = p.media ? archivos.get(`${p.nombre}|${p.idioma}`) : null; return { ...p, archivo: a ? { nombre: a.nombre, mime: a.mime } : null, no_vale: a ? null : p.no_vale }; }) });
    }
    if (["plantillas_cuenta", "plantilla_crear", "plantilla_subida", "plantilla_archivo"].includes(accion)) {
      await miembro(req, eid, true);
      if (accion === "plantilla_subida") return json(await subidaPlantilla(db, eid, String(body.nombre ?? "archivo")));
      const n = await numeroOficial(db, eid, numero);
      if (!n) return json({ error: "Ese número no está conectado por la API oficial" }, 400);
      if (accion === "plantillas_cuenta") return json({ plantillas: await plantillasCuenta(db, n) });
      if (accion === "plantilla_crear") return json(await crearPlantilla(db, n, body.plantilla));
      await archivoPlantilla(db, n, String(body.nombre ?? ""), String(body.idioma ?? ""), body.archivo);
      return json({ ok: true });
    }
    if (accion === "recepcion") {
      await miembro(req, eid, true);
      await recepcion(db, eid, numero, !!body.activar);
      return json({ ok: true });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e), codigo: "servidor" }, 400);
  }
});
