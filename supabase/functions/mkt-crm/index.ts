// CRM: lo que la app necesita del exterior para la ficha de cada persona.
//   POST ?accion=conversacion  (JWT de un miembro, body {empresa, persona}) lee en directo de Instagram las conversaciones de esa persona.
//                              y los guarda en mkt_mensajes (la bandeja los muestra y recibe los nuevos por el webhook mkt-ig-webhook).
//   POST ?accion=enviar        (JWT de un miembro que puede editar, body {empresa, persona, texto}) escribe al lead por Instagram.
//                              Con canal 'WA' (y persona o grupo) escribe por WhatsApp desde el número al que escribió la persona.
//                              numero = el que enseña la pantalla: si ya no es ese, no se envía. plantilla = {nombre, idioma, valores} (API oficial).
//                              Meta solo deja escribir en las 24 h siguientes a su último mensaje (hasta 7 días con la etiqueta HUMAN_AGENT).
//                              Con telefono (sin persona) empieza una conversación nueva. uso = setting | closer elige el número de ese apartado;
//                              desde Closer solo se escribe a quien ha agendado una llamada con ese closer.
//   POST ?accion=crear_grupo   (JWT editor, body {empresa, nombre, telefonos[]}) grupo de soporte desde el número de la empresa con esa función
//   POST ?accion=borrar        (JWT de un miembro que puede editar, body {empresa, mid}) borra una nota interna o un mensaje de WhatsApp para todos
//   POST ?accion=reaccionar    (JWT de un miembro que puede editar, body {empresa, mid, emoji}) reacciona a un mensaje de WhatsApp
//                              (emoji vacío = quitar la reacción) y la guarda en mkt_mensajes.reacciones.
//   POST ?accion=fotos         (JWT de un miembro, body {empresa, personas[], grupos[]}) foto de perfil de leads (Instagram o WhatsApp) y de grupos
//                              de WhatsApp; se guarda en mkt_personas.foto / mkt_wa_grupos.foto y se renueva a los 3 días (los enlaces caducan).
// La importación de la hoja «📞 Llamadas» a mkt_crm_llamadas se hará una sola vez, al pasar la app al equipo
// (código en la PR 28, commit 3aa3a63: accion=sheet con una credencial «sheets» de Google).
// Despliegue con verify_jwt = false: la función valida el JWT o la clave del cron.
import { CHATS, edita } from "./permisos.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { enviarOficial } from "./wa-oficial.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const G = "https://graph.facebook.com/v23.0";
const TOKEN = Deno.env.get("META_IG_TOKEN") ?? "";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });

async function miembro(req: Request, eid: string, editar: string[] | null = null) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (editar && !(await edita(req, eid, editar)))) throw new Error("Sin acceso");
  return data.user.id;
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
  // (la misma página sirve para leer y para enviar)
  const j = await g(`${G}/me/accounts?fields=id,access_token,instagram_business_account&limit=100&access_token=${TOKEN}`);
  const p = (j.data ?? []).find((x: any) => x.instagram_business_account?.id === igId) ?? (j.data ?? [])[0];
  if (!p) throw new Error("Sin página de Facebook vinculada a Instagram");
  paginas.set(igId, p.access_token);
  return p.access_token as string;
}
type Mensaje = { mid: string; at: string; nos: boolean; texto: string; story?: string | null; adjunto?: string | null };
async function conversacion(convId: string, pt: string, yo: { id: string; username: string }): Promise<Mensaje[]> {
  let url: string | null = `${G}/${convId}/messages?fields=id,created_time,from,message,story,reply_to,attachments{image_data,video_data,file_url}&limit=100&access_token=${pt}`;
  const out: Mensaje[] = [];
  for (let n = 0; url && n < 20; n++) { // hasta 2.000 mensajes
    const d = await g(url);
    for (const x of d.data ?? []) {
      const s = x.story?.reply_to ?? x.story?.mention ?? x.reply_to?.story ?? null;
      const a = x.attachments?.data?.[0];
      out.push({
        mid: x.id, at: x.created_time, nos: x.from?.id === yo.id || x.from?.username === yo.username, texto: x.message || "",
        story: s ? String(s.link ?? s.url ?? "story") : null,
        adjunto: a ? (a.image_data?.url ?? a.video_data?.url ?? a.file_url ?? "adjunto") : null,
      });
    }
    url = d.paging?.next ?? null;
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

// ───── Fotos de perfil ─────
const DIAS_FOTO = 3;
const caducada = (at: string | null) => !at || Date.now() - Date.parse(at) > DIAS_FOTO * 864e5;
async function fotos(eid: string, pids: string[], jids: string[]) {
  const out: { personas: Record<string, string | null>; grupos: Record<string, string | null> } = { personas: {}, grupos: {} };
  const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
  const { data: nums } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  const evos = (nums ?? []).filter((n: any) => n.datos?.modo === "evo" && n.datos?.instancia);
  const inst = (evos.find((x: any) => x.datos?.principal) ?? evos[0])?.datos?.instancia as string | undefined;
  const fotoWa = async (numero: string) => {
    if (!sv?.datos?.url || !inst) return null;
    const r = await fetch(`${String(sv.datos.url).replace(/\/+$/, "")}/chat/fetchProfilePictureUrl/${encodeURIComponent(inst)}`, {
      method: "POST", headers: { apikey: sv.secreto, "content-type": "application/json" }, body: JSON.stringify({ number: numero }), signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    return (j?.profilePictureUrl as string) || null;
  };
  let pt: string | null | undefined;
  const fotoIg = async (igsid: string) => {
    if (pt === undefined) {
      const { data: c } = await db.from("mkt_ig_cuentas").select("ig_user_id").eq("empresa_id", eid).eq("activa", true).limit(1);
      pt = c?.[0] ? await tokenPagina(c[0].ig_user_id).catch(() => null) : null;
    }
    if (!pt) return null;
    const j = await fetch(`${G}/${igsid}?fields=profile_pic&access_token=${pt}`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).catch(() => null);
    return (j?.profile_pic as string) || null;
  };
  if (pids.length) {
    const { data } = await db.from("mkt_personas").select("id,ig_id,telefono,foto,foto_at").eq("empresa_id", eid).in("id", pids.slice(0, 60));
    await Promise.all((data ?? []).map(async (p: any) => {
      if (!caducada(p.foto_at)) { out.personas[p.id] = p.foto; return; }
      let f: string | null = null;
      if (p.ig_id) f = await fotoIg(p.ig_id);
      const tel = String(p.telefono ?? "").replace(/\D/g, "");
      if (!f && tel.length >= 8) f = await fotoWa(tel);
      out.personas[p.id] = f;
      await db.from("mkt_personas").update({ foto: f, foto_at: new Date().toISOString() }).eq("id", p.id);
    }));
  }
  if (jids.length) {
    const { data } = await db.from("mkt_wa_grupos").select("jid,foto,foto_at").eq("empresa_id", eid).in("jid", jids.slice(0, 60));
    await Promise.all((data ?? []).map(async (g: any) => {
      if (!caducada(g.foto_at)) { out.grupos[g.jid] = g.foto; return; }
      const f = await fotoWa(g.jid);
      out.grupos[g.jid] = f;
      await db.from("mkt_wa_grupos").update({ foto: f, foto_at: new Date().toISOString() }).eq("empresa_id", eid).eq("jid", g.jid);
    }));
  }
  return out;
}

// ───── Número de WhatsApp según el apartado (Setting, Closer o Soporte) ─────
type NumWa = { herramienta: string; datos: Record<string, any> };
/** Números con una función (setting, contratacion, closer, soporte o comunidades): Configuración › Números de WhatsApp. */
async function conFuncion(eid: string, funcion: string): Promise<string[]> {
  const { data, error } = await db.rpc("mkt_wa_con_funcion", { eid, p_funcion: funcion });
  if (error) throw new Error(error.message);
  return (data ?? []) as string[];
}
const usoDe = (x: unknown) => (["closer", "soporte", "contratacion"].includes(String(x)) ? String(x) : "setting");
async function numerosEvo(eid: string): Promise<NumWa[]> {
  const { data } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  return ((data ?? []) as NumWa[]).filter((n) => n.datos?.modo === "evo" && n.datos?.instancia);
}
async function esAdmin(eid: string, uid: string) {
  const { data } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", uid).maybeSingle();
  return data?.rol === "admin";
}
async function miEquipo(eid: string, uid: string): Promise<string[]> {
  const { data } = await db.from("mkt_equipo").select("id").eq("empresa_id", eid).eq("user_id", uid);
  return (data ?? []).map((e: any) => String(e.id));
}
const SIN_NUMERO = "No tienes acceso a ese número de WhatsApp. Conecta el tuyo en «Mi agenda» o pide acceso a un administrador";
const AJENO = "Este chat no es de un número de WhatsApp al que tengas acceso";
/** Quien no es administrador solo ve los chats de los números a los que tiene acceso (misma regla que la política de mkt_mensajes). */
async function veMensaje(eid: string, uid: string, mid: string) {
  const { data } = await db.rpc("mkt_wa_ve_mensaje", { eid, p_uid: uid, p_mid: mid });
  return data === true;
}
/** Números desde los que puede escribir: el suyo y los de empresa a los que tiene acceso (un administrador, todos los de empresa). */
async function numerosPropios(eid: string, uid: string): Promise<string[]> {
  const { data, error } = await db.rpc("mkt_wa_numeros_propios", { eid, p_uid: uid });
  if (error) throw new Error(error.message);
  return (data ?? []) as string[];
}
/** Un grupo, por el número que ya está en él entre los que puede usar; si no se sabe cuál está, un administrador por el principal. */
async function numeroGrupo(eid: string, grupo: string, uid: string) {
  const evos = await numerosEvo(eid);
  const { data } = await db.rpc("mkt_wa_grupo_desde", { eid, p_uid: uid, p_jid: grupo });
  const dentro = evos.find((x) => x.herramienta === data);
  if (dentro || !(await esAdmin(eid, uid))) return dentro ?? null;
  // En el grupo solo hay números personales de otros: desde ellos solo escribe su dueño.
  const { count } = await db.from("mkt_wa_grupo_numeros").select("numero", { count: "exact", head: true }).eq("empresa_id", eid).eq("jid", grupo).in("numero", evos.map((x) => x.herramienta));
  if (count) return null;
  return evos.find((x) => x.datos?.principal) ?? evos[0] ?? null;
}
/** El closer solo escribe a quien ha agendado con él (los administradores, a quien haya agendado con cualquiera). */
async function puedeCloser(eid: string, uid: string, pid: string | null) {
  if (!pid) return false;
  let q = db.from("mkt_citas").select("id").eq("empresa_id", eid).eq("persona_id", pid).limit(1);
  if (!(await esAdmin(eid, uid))) { const eq = await miEquipo(eid, uid); if (!eq.length) return false; q = q.in("equipo_id", eq); }
  const { data } = await q;
  return !!data?.length;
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
      const { data: per } = await db.from("mkt_personas").select("ig_id").eq("id", pid).maybeSingle();
      const convs = [];
      for (const l of leads ?? []) {
        if (l.canal !== "IG" || !cuenta) continue;
        try {
          const pt = await tokenPagina(cuenta.ig_user_id);
          const mensajes = await conversacion(l.conv_id, pt, { id: cuenta.ig_user_id, username: cuenta.username });
          convs.push({ canal: "Instagram", conv_id: l.conv_id, mensajes });
          // Se guardan para la bandeja (los que ya estaban no se tocan).
          if (per?.ig_id && mensajes.length) {
            const filas = mensajes.filter((m) => m.mid).map((m) => ({ mid: m.mid, empresa_id: eid, canal: "IG", contacto: per.ig_id, conv_id: l.conv_id, persona_id: pid, at: m.at, nos: m.nos, texto: m.texto, adjunto: m.adjunto, story: m.story, origen: "sync" }));
            for (let i = 0; i < filas.length; i += 500) await db.from("mkt_mensajes").upsert(filas.slice(i, i + 500), { onConflict: "mid", ignoreDuplicates: true });
          }
        } catch (e) { convs.push({ canal: "Instagram", conv_id: l.conv_id, error: String((e as Error).message ?? e), mensajes: [] }); }
      }
      return json({ conversaciones: convs, cuenta: cuenta?.username ?? null });
    }
    if (accion === "fotos") {
      const eid = String(body.empresa ?? "");
      await miembro(req, eid);
      const pids = (Array.isArray(body.personas) ? body.personas : []).map(String).filter((x: string) => /^[0-9a-f-]{36}$/.test(x));
      const jids = (Array.isArray(body.grupos) ? body.grupos : []).map(String).filter((x: string) => /^[0-9-]+@g\.us$/.test(x));
      return json(await fotos(eid, pids, jids));
    }
    if (accion === "reaccionar") {
      const eid = String(body.empresa ?? ""), mid = String(body.mid ?? ""), emoji = String(body.emoji ?? "").slice(0, 16);
      const uid = await miembro(req, eid, CHATS);
      if (!(await veMensaje(eid, uid, mid))) return json({ error: AJENO }, 403);
      const { data: m } = await db.from("mkt_mensajes").select("mid,contacto,nos,autor_tel,conv_id,numero").eq("empresa_id", eid).eq("mid", mid).eq("canal", "WA").maybeSingle();
      if (!m) return json({ error: "Mensaje no encontrado" }, 404);
      const { data: nums } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
      const evos = (nums ?? []).filter((n: any) => n.datos?.modo === "evo" && n.datos?.instancia);
      if ((nums ?? []).some((n: any) => n.herramienta === m.numero && n.datos?.modo === "api")) return json({ error: "En los números por API oficial aún no se puede reaccionar desde la app" }, 400);
      const propios = await numerosPropios(eid, uid);
      // Por el número que recibió el mensaje, si puede usarlo. En un grupo puede haberlo recibido antes otro número: vale cualquiera de los suyos que esté en él.
      const n = evos.find((x: any) => x.herramienta === m.numero && propios.includes(x.herramienta)) ?? (String(m.contacto).endsWith("@g.us") ? await numeroGrupo(eid, m.contacto, uid) : null);
      if (!n) return json({ error: "Solo puedes reaccionar desde un número al que tengas acceso" }, 400);
      const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
      if (!sv?.datos?.url) return json({ error: "Servidor de WhatsApp sin conectar" }, 400);
      const c = String(m.contacto);
      const key = { remoteJid: c.includes("@") ? c : `${c}@s.whatsapp.net`, fromMe: !!m.nos, id: m.mid.slice(3), ...(c.endsWith("@g.us") && !m.nos && m.autor_tel ? { participant: `${m.autor_tel}@s.whatsapp.net` } : {}) };
      const r = await fetch(`${String(sv.datos.url).replace(/\/+$/, "")}/message/sendReaction/${encodeURIComponent(n.datos.instancia)}`, {
        method: "POST", headers: { apikey: sv.secreto, "content-type": "application/json" }, body: JSON.stringify({ key, reaction: emoji }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return json({ error: `WhatsApp: ${String(j?.response?.message ?? j?.message ?? r.status).slice(0, 200)}` }, 400);
      await db.rpc("mkt_wa_reaccion", { m: m.mid, quien: "nos", emoji, nombre: null });
      return json({ ok: true });
    }
    if (accion === "borrar") {
      // Nota interna: se borra de la app. WhatsApp: se elimina «para todos» (los nuestros, o los de otros en un grupo si somos admin).
      const eid = String(body.empresa ?? ""), mid = String(body.mid ?? "");
      const uid = await miembro(req, eid, CHATS);
      if (!(await veMensaje(eid, uid, mid))) return json({ error: AJENO }, 403);
      const { data: m } = await db.from("mkt_mensajes").select("mid,canal,contacto,nos,autor_tel,conv_id,numero").eq("empresa_id", eid).eq("mid", mid).maybeSingle();
      if (!m) return json({ error: "Mensaje no encontrado" }, 404);
      const propios = m.canal === "WA" ? await numerosPropios(eid, uid) : null;
      if (propios && !propios.includes(m.numero)) return json({ error: "Solo puedes borrar mensajes de números a los que tengas acceso" }, 403);
      if (m.canal === "NOTA") {
        const { error } = await db.from("mkt_mensajes").delete().eq("empresa_id", eid).eq("mid", mid);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true, borrado: "nota" });
      }
      if (m.canal !== "WA" || !m.mid.startsWith("wa:")) return json({ error: "Solo se pueden borrar mensajes de WhatsApp y notas internas" }, 400);
      const c = String(m.contacto);
      if (!m.nos && !c.endsWith("@g.us")) return json({ error: "WhatsApp solo deja borrar para todos tus propios mensajes" }, 400);
      const { data: nums } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
      const evos = (nums ?? []).filter((n: any) => n.datos?.modo === "evo" && n.datos?.instancia);
      if ((nums ?? []).some((n: any) => n.herramienta === m.numero && n.datos?.modo === "api")) return json({ error: "WhatsApp no deja borrar mensajes enviados por la API oficial" }, 400);
      const n = evos.find((x: any) => x.herramienta === m.numero) ?? evos.find((x: any) => x.datos?.instancia === m.conv_id) ?? evos.find((x: any) => x.datos?.principal) ?? evos[0];
      if (!n) return json({ error: "No hay ningún número de WhatsApp en el servidor propio" }, 400);
      const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
      if (!sv?.datos?.url) return json({ error: "Servidor de WhatsApp sin conectar" }, 400);
      const r = await fetch(`${String(sv.datos.url).replace(/\/+$/, "")}/chat/deleteMessageForEveryone/${encodeURIComponent(n.datos.instancia)}`, {
        method: "DELETE", headers: { apikey: sv.secreto, "content-type": "application/json" },
        body: JSON.stringify({ id: m.mid.slice(3), remoteJid: c.includes("@") ? c : `${c}@s.whatsapp.net`, fromMe: !!m.nos, ...(c.endsWith("@g.us") && !m.nos && m.autor_tel ? { participant: `${m.autor_tel}@s.whatsapp.net` } : {}) }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return json({ error: `WhatsApp no dejó borrarlo: ${String(j?.response?.message ?? j?.message ?? r.status).slice(0, 200)}` }, 400);
      const ahora = new Date().toISOString();
      await db.from("mkt_mensajes").update({ borrado_at: ahora, anclado_at: null }).eq("empresa_id", eid).eq("mid", mid);
      return json({ ok: true, borrado: ahora });
    }
    if (accion === "enviar" && body.canal === "WA") {
      // WhatsApp, a una persona (por su teléfono) o a un grupo: por nuestro servidor (Evolution) o, si es un número oficial, por mkt-wa-oficial.
      const eid = String(body.empresa ?? ""), pid = String(body.persona ?? ""), grupo = String(body.grupo ?? ""), texto = String(body.texto ?? "").trim();
      const uso = usoDe(body.uso);
      // Lo que no depende de quién escribe se va leyendo a la vez que se comprueba la sesión (sin sesión válida no se usa ni se devuelve nada).
      const conPersona = !grupo && (pid || !body.telefono);
      const leerPersona = conPersona ? db.from("mkt_personas").select("id,telefono").eq("id", pid).eq("empresa_id", eid).maybeSingle() : null;
      const leerUltimo = conPersona ? db.from("mkt_mensajes").select("contacto").eq("persona_id", pid).eq("canal", "WA").order("at", { ascending: false }).limit(1) : null;
      const [uid, rPersona, rUltimo] = await Promise.all([miembro(req, eid, CHATS), leerPersona, leerUltimo]);
      if (!texto && !body.plantilla) return json({ error: "Escribe un mensaje" }, 400);
      if (texto.length > 4000) return json({ error: "Mensaje demasiado largo" }, 400);
      let contacto = "", persona: string | null = null;
      if (grupo) {
        if (!/^[0-9-]+@g\.us$/.test(grupo)) return json({ error: "Grupo no válido" }, 400);
        contacto = grupo;
      } else if (!pid && body.telefono) {
        // Conversación nueva a un teléfono (si son 9 cifras, se entiende España).
        let tel = String(body.telefono).replace(/\D/g, "").replace(/^00/, "");
        if (tel.length === 9) tel = "34" + tel;
        if (tel.length < 10 || tel.length > 15) return json({ error: "Teléfono no válido: ponlo con prefijo, p. ej. +34 600 000 000" }, 400);
        contacto = tel;
        const { data: per } = await db.from("mkt_personas").select("id").eq("empresa_id", eid).eq("tel9", tel.slice(-9)).limit(1);
        persona = per?.[0]?.id ?? null;
      } else {
        const per = rPersona?.data;
        if (!per) return json({ error: "Persona no encontrada" }, 400);
        persona = per.id;
        contacto = rUltimo?.data?.[0]?.contacto ?? String(per.telefono ?? "").replace(/\D/g, "");
        if (contacto.length < 8) return json({ error: "Esta persona no tiene teléfono" }, 400);
      }
      if (uso === "closer" && !grupo && !(await puedeCloser(eid, uid, persona))) return json({ error: "Desde Closer solo se puede escribir a personas que han agendado una llamada contigo" }, 403);
      // Respuesta citando un mensaje concreto (como «Responder» en WhatsApp).
      const citaMid = String(body.cita ?? "");
      const { data: cm } = citaMid.startsWith("wa:")
        ? await db.from("mkt_mensajes").select("mid,texto,nos,autor,autor_tel,contacto,transcripcion").eq("empresa_id", eid).eq("mid", citaMid).maybeSingle()
        : { data: null };
      const cita = cm ? { mid: cm.mid, texto: String(cm.transcripcion || cm.texto || "Mensaje").slice(0, 300), autor: cm.nos ? null : (cm.autor_tel || null), n: cm.nos ? null : (cm.autor || null), nos: !!cm.nos } : null;
      // Desde qué número: en un grupo, el que está en él. A una persona, el número al que escribió (mkt_wa_desde); si ese no puede, error: nunca otro.
      // Al empezar una conversación nueva se puede elegir otro a mano (nueva + numero). Uno por la API oficial va aparte: solo sale por él
      // lo que se envía eligiéndolo.
      let n: NumWa | null = null;
      if (grupo) {
        n = await numeroGrupo(eid, contacto, uid);
        if (!n) return json({ error: "Ninguno de tus números de WhatsApp está en este grupo: pide que lo añadan para poder escribir" }, 403);
      }
      else {
        const pedido = String(body.numero ?? "");
        const credencial = (numero: string) => db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).eq("herramienta", numero).maybeSingle();
        const [rOficiales, { data: d, error }, mios, rPedido] = await Promise.all([
          pedido ? db.rpc("mkt_wa_oficiales_de", { eid, p_uid: uid, p_uso: uso }) : null,
          db.rpc("mkt_wa_desde", { eid, p_contacto: contacto, p_uso: uso, p_uid: uid }),
          pedido ? numerosPropios(eid, uid) : null,
          pedido ? credencial(pedido) : null,
        ]);
        const oficial = !!pedido && ((rOficiales?.data ?? []) as string[]).includes(pedido);
        if (error) return json({ error: `No se ha enviado: ${error.message}` }, 400);
        const elegido = pedido && (body.nueva || oficial) ? pedido : null;
        if (elegido && !mios?.includes(elegido)) return json({ error: SIN_NUMERO }, 403);
        if (elegido && !(await conFuncion(eid, uso === "soporte" ? "setting" : uso)).includes(elegido)) return json({ error: "Ese número no es de este apartado" }, 400);
        if (!elegido && d.error) return json({ error: d.error }, 400);
        if (!elegido && pedido && pedido !== d.numero) return json({ error: `No se ha enviado: esta conversación va ahora por «${d.nombre}»${d.telefono ? ` (${d.telefono})` : ""}. Revisa el número y vuelve a pulsar Enviar`, codigo: "numero" }, 409);
        const numero = elegido ?? d.numero;
        n = (rPedido && numero === pedido ? rPedido : await credencial(numero)).data as NumWa | null;
        if (n && !(n.datos?.modo === "api" || (n.datos?.modo === "evo" && n.datos?.instancia))) n = null;
      }
      if (!n) return json({ error: "Ese número de WhatsApp no está conectado (Conexiones › WhatsApp)" }, 400);
      if (n.datos?.modo === "api") {
        const pl = body.plantilla as { nombre?: string; idioma?: string; valores?: unknown[] } | undefined;
        const r = await enviarOficial(db, { eid, numero: n.herramienta, tel: contacto, origen: "manual", uid, clave: String(body.clave || crypto.randomUUID()), persona, cita,
          contenido: pl?.nombre ? { tipo: "plantilla", nombre: String(pl.nombre), idioma: String(pl.idioma ?? "es"), valores: (pl.valores ?? []).map(String) } : { tipo: "texto", texto } });
        // Si el intento ya está en el chat (fallido o para revisar) se devuelve tal cual, con su motivo.
        return r.mensaje ? json({ ok: r.ok, mensaje: r.mensaje }) : json({ error: r.error, codigo: r.codigo }, 400);
      }
      if (body.plantilla) return json({ error: "Las plantillas son solo para números por API oficial" }, 400);
      const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
      if (!sv?.datos?.url) return json({ error: "Servidor de WhatsApp sin conectar" }, 400);
      const quoted = cm ? { key: { id: cm.mid.slice(3), fromMe: !!cm.nos, remoteJid: contacto.includes("@") ? contacto : `${contacto}@s.whatsapp.net`, ...(cm.autor_tel ? { participant: `${cm.autor_tel}@s.whatsapp.net` } : {}) }, message: { conversation: String(cm.texto ?? "") } } : undefined;
      const r = await fetch(`${String(sv.datos.url).replace(/\/+$/, "")}/message/sendText/${encodeURIComponent(n.datos.instancia)}`, {
        method: "POST", headers: { apikey: sv.secreto, "content-type": "application/json" }, body: JSON.stringify({ number: contacto, text: texto, ...(quoted ? { quoted } : {}) }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return json({ error: `WhatsApp: ${String(j?.response?.message ?? j?.message ?? r.status).slice(0, 200)}` }, 400);
      const fila = { mid: `wa:${j?.key?.id ?? crypto.randomUUID()}`, empresa_id: eid, canal: "WA", contacto, numero: n.herramienta, conv_id: n.datos.instancia,
        persona_id: persona, at: new Date().toISOString(), nos: true, texto, origen: "app", enviado_por: uid, estado: "enviado",
        cita };
      await db.from("mkt_mensajes").upsert(fila, { onConflict: "mid", ignoreDuplicates: true });
      // Si el aviso de WhatsApp llegó antes, el mensaje ya estaba como «fuera de la app»: se apunta quién lo envió.
      await db.from("mkt_mensajes").update({ origen: "app", enviado_por: uid }).eq("mid", fila.mid).is("enviado_por", null);
      // Conversación nueva: la persona la crea o la encuentra el disparador de mkt_mensajes.
      if (!fila.persona_id && !grupo) {
        const { data: g } = await db.from("mkt_mensajes").select("persona_id").eq("mid", fila.mid).maybeSingle();
        fila.persona_id = g?.persona_id ?? null;
      }
      return json({ ok: true, mensaje: fila });
    }
    if (accion === "crear_grupo") {
      // Grupo de soporte: lo crea un número de la empresa con la función Soporte (el principal, si la tiene) con la clienta y su coach.
      // Si quien lo pide no es administrador ni tiene acceso a ese número, entra también el suyo: es con el que verá y contestará el grupo.
      const eid = String(body.empresa ?? ""), nombre = String(body.nombre ?? "").trim().slice(0, 100);
      const uid = await miembro(req, eid, ["soporte", "crm_clientes"]);
      const propios = await numerosPropios(eid, uid);
      if (!nombre) return json({ error: "Pon un nombre al grupo" }, 400);
      const tels = (Array.isArray(body.telefonos) ? body.telefonos : []).map((t: unknown) => { let x = String(t).replace(/\D/g, "").replace(/^00/, ""); if (x.length === 9) x = "34" + x; return x; })
        .filter((x: string) => x.length >= 10 && x.length <= 15);
      if (!tels.length) return json({ error: "Pon al menos el teléfono de la clienta, con prefijo" }, 400);
      const evos = await numerosEvo(eid);
      const deSoporte = await conFuncion(eid, "soporte"), empresa = evos.filter((x) => !x.datos?.equipo_id && deSoporte.includes(x.herramienta));
      const n = empresa.find((x) => x.datos?.principal) ?? empresa[0];
      if (!n) return json({ error: "Ningún número de la empresa por QR tiene la función Soporte (Configuración › Números de WhatsApp)" }, 400);
      let mio: NumWa | undefined;
      if (!propios.includes(n.herramienta)) {
        const suyos = evos.filter((x) => propios.includes(x.herramienta));
        mio = suyos.find((x) => x.datos?.equipo_id) ?? suyos[0];
        const miTel = String(mio?.datos?.numero ?? "").replace(/\D/g, "");
        if (!miTel) return json({ error: "Para ver y contestar el grupo conecta tu número en «Mi agenda» o pide a un administrador acceso al de Soporte" }, 403);
        if (!tels.includes(miTel)) tels.push(miTel);
      }
      const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
      if (!sv?.datos?.url) return json({ error: "Servidor de WhatsApp sin conectar" }, 400);
      const r = await fetch(`${String(sv.datos.url).replace(/\/+$/, "")}/group/create/${encodeURIComponent(n.datos.instancia)}`, {
        method: "POST", headers: { apikey: sv.secreto, "content-type": "application/json" }, body: JSON.stringify({ subject: nombre, participants: tels }),
      });
      const j = await r.json().catch(() => ({}));
      const jid = String(j?.id ?? j?.groupJid ?? j?.gid ?? j?.groupMetadata?.id ?? "");
      if (!r.ok || !jid.endsWith("@g.us")) return json({ error: `WhatsApp no creó el grupo: ${String(j?.response?.message ?? j?.message ?? r.status).slice(0, 200)}` }, 400);
      await db.from("mkt_wa_grupos").upsert({ empresa_id: eid, jid, nombre, numero: n.herramienta, msg_at: new Date().toISOString(), msg_texto: "Grupo creado", msg_nos: true }, { onConflict: "empresa_id,jid" });
      if (mio) await db.from("mkt_wa_grupo_numeros").upsert({ empresa_id: eid, jid, numero: mio.herramienta }, { onConflict: "empresa_id,jid,numero", ignoreDuplicates: true });
      return json({ ok: true, jid });
    }
    if (accion === "enviar") {
      const eid = String(body.empresa ?? ""), pid = String(body.persona ?? ""), texto = String(body.texto ?? "").trim();
      const uid = await miembro(req, eid, CHATS);
      if (!texto) return json({ error: "Escribe un mensaje" }, 400);
      if (texto.length > 1000) return json({ error: "Instagram admite hasta 1.000 caracteres por mensaje" }, 400);
      const { data: per } = await db.from("mkt_personas").select("ig_id,msg_lead_at").eq("id", pid).eq("empresa_id", eid).maybeSingle();
      if (!per?.ig_id) return json({ error: "Esta persona no tiene conversación de Instagram" }, 400);
      const { data: cuentas } = await db.from("mkt_ig_cuentas").select("ig_user_id").eq("empresa_id", eid).eq("activa", true);
      if (!cuentas?.[0]) return json({ error: "No hay cuenta de Instagram conectada" }, 400);
      // Ventana de Meta: 24 h desde su último mensaje; hasta 7 días con HUMAN_AGENT (respuesta de una persona del equipo).
      const { data: ult } = await db.from("mkt_mensajes").select("at").eq("empresa_id", eid).eq("contacto", per.ig_id).eq("nos", false).order("at", { ascending: false }).limit(1);
      const ultLead = Date.parse(ult?.[0]?.at ?? per.msg_lead_at ?? "") || 0;
      const horas = (Date.now() - ultLead) / 3600e3;
      if (ultLead && horas > 24 * 7) return json({ error: "Han pasado más de 7 días desde su último mensaje: Instagram no deja escribirle hasta que vuelva a escribir" }, 400);
      const pt = await tokenPagina(cuentas[0].ig_user_id);
      const cuerpo: Record<string, unknown> = { recipient: { id: per.ig_id }, message: { text: texto } };
      if (ultLead && horas > 24) { cuerpo.messaging_type = "MESSAGE_TAG"; cuerpo.tag = "HUMAN_AGENT"; }
      const r = await fetch(`${G}/me/messages?access_token=${pt}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
      const j = await r.json().catch(() => ({}));
      if (j.error) {
        const fuera = j.error.code === 10 || j.error.error_subcode === 2534022;
        return json({ error: fuera ? "Fuera de la ventana de Instagram: solo se puede escribir en las 24 h siguientes a su último mensaje" : `Instagram: ${j.error.message}` }, 400);
      }
      const fila = { mid: j.message_id, empresa_id: eid, canal: "IG", contacto: per.ig_id, persona_id: pid, at: new Date().toISOString(), nos: true, texto, origen: "app", enviado_por: uid, estado: "enviado" };
      await db.from("mkt_mensajes").upsert(fila, { onConflict: "mid", ignoreDuplicates: true });
      await db.from("mkt_mensajes").update({ origen: "app", enviado_por: uid }).eq("mid", fila.mid).is("enviado_por", null);
      return json({ ok: true, mensaje: fila });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
