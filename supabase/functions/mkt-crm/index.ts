// CRM: lo que la app necesita del exterior para la ficha de cada persona.
//   POST ?accion=conversacion  (JWT de un miembro, body {empresa, persona}) lee en directo de Instagram las conversaciones de esa persona.
//                              y los guarda en mkt_mensajes (la bandeja los muestra y recibe los nuevos por el webhook mkt-ig-webhook).
//   POST ?accion=enviar        (JWT de un miembro que puede editar, body {empresa, persona, texto}) escribe al lead por Instagram.
//                              Con canal 'WA' (y persona o grupo) escribe por WhatsApp desde nuestro servidor Evolution.
//                              Meta solo deja escribir en las 24 h siguientes a su último mensaje (hasta 7 días con la etiqueta HUMAN_AGENT).
//   POST ?accion=borrar        (JWT de un miembro que puede editar, body {empresa, mid}) borra una nota interna o un mensaje de WhatsApp para todos
//   POST ?accion=reaccionar    (JWT de un miembro que puede editar, body {empresa, mid, emoji}) reacciona a un mensaje de WhatsApp
//                              (emoji vacío = quitar la reacción) y la guarda en mkt_mensajes.reacciones.
//   POST ?accion=fotos         (JWT de un miembro, body {empresa, personas[], grupos[]}) foto de perfil de leads (Instagram o WhatsApp) y de grupos
//                              de WhatsApp; se guarda en mkt_personas.foto / mkt_wa_grupos.foto y se renueva a los 3 días (los enlaces caducan).
// La importación de la hoja «📞 Llamadas» a mkt_crm_llamadas se hará una sola vez, al pasar la app al equipo
// (código en la PR 28, commit 3aa3a63: accion=sheet con una credencial «sheets» de Google).
// Despliegue con verify_jwt = false: la función valida el JWT o la clave del cron.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const G = "https://graph.facebook.com/v23.0";
const TOKEN = Deno.env.get("META_IG_TOKEN") ?? "";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });

async function miembro(req: Request, eid: string, editar = false) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (editar && m.rol === "lector")) throw new Error("Sin acceso");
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
      await miembro(req, eid, true);
      const { data: m } = await db.from("mkt_mensajes").select("mid,contacto,nos,autor_tel,conv_id,numero").eq("empresa_id", eid).eq("mid", mid).eq("canal", "WA").maybeSingle();
      if (!m) return json({ error: "Mensaje no encontrado" }, 404);
      const { data: nums } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
      const evos = (nums ?? []).filter((n: any) => n.datos?.modo === "evo" && n.datos?.instancia);
      const n = evos.find((x: any) => x.herramienta === m.numero) ?? evos.find((x: any) => x.datos?.instancia === m.conv_id) ?? evos.find((x: any) => x.datos?.principal) ?? evos[0];
      if (!n) return json({ error: "No hay ningún número de WhatsApp en el servidor propio" }, 400);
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
      await miembro(req, eid, true);
      const { data: m } = await db.from("mkt_mensajes").select("mid,canal,contacto,nos,autor_tel,conv_id,numero").eq("empresa_id", eid).eq("mid", mid).maybeSingle();
      if (!m) return json({ error: "Mensaje no encontrado" }, 404);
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
      // WhatsApp por nuestro servidor (Evolution): a una persona (por su teléfono) o a un grupo.
      const eid = String(body.empresa ?? ""), pid = String(body.persona ?? ""), grupo = String(body.grupo ?? ""), texto = String(body.texto ?? "").trim();
      const uid = await miembro(req, eid, true);
      if (!texto) return json({ error: "Escribe un mensaje" }, 400);
      if (texto.length > 4000) return json({ error: "Mensaje demasiado largo" }, 400);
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
      // Por el mismo número por el que hablamos la última vez; si no, el principal.
      const { data: ult } = await db.from("mkt_mensajes").select("numero").eq("empresa_id", eid).eq("canal", "WA").eq("contacto", contacto).not("numero", "is", null).order("at", { ascending: false }).limit(1);
      const { data: nums } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
      const evos = (nums ?? []).filter((n: any) => n.datos?.modo === "evo" && n.datos?.instancia);
      const n = evos.find((x: any) => x.herramienta === ult?.[0]?.numero) ?? evos.find((x: any) => x.datos?.principal) ?? evos[0];
      if (!n) return json({ error: "No hay ningún número de WhatsApp en el servidor propio (Conexiones › WhatsApp)" }, 400);
      const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
      if (!sv?.datos?.url) return json({ error: "Servidor de WhatsApp sin conectar" }, 400);
      // Respuesta citando un mensaje concreto (como «Responder» en WhatsApp).
      const citaMid = String(body.cita ?? "");
      const { data: cm } = citaMid.startsWith("wa:")
        ? await db.from("mkt_mensajes").select("mid,texto,nos,autor,autor_tel,contacto,transcripcion").eq("empresa_id", eid).eq("mid", citaMid).maybeSingle()
        : { data: null };
      const quoted = cm ? { key: { id: cm.mid.slice(3), fromMe: !!cm.nos, remoteJid: contacto.includes("@") ? contacto : `${contacto}@s.whatsapp.net`, ...(cm.autor_tel ? { participant: `${cm.autor_tel}@s.whatsapp.net` } : {}) }, message: { conversation: String(cm.texto ?? "") } } : undefined;
      const r = await fetch(`${String(sv.datos.url).replace(/\/+$/, "")}/message/sendText/${encodeURIComponent(n.datos.instancia)}`, {
        method: "POST", headers: { apikey: sv.secreto, "content-type": "application/json" }, body: JSON.stringify({ number: contacto, text: texto, ...(quoted ? { quoted } : {}) }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return json({ error: `WhatsApp: ${String(j?.response?.message ?? j?.message ?? r.status).slice(0, 200)}` }, 400);
      const fila = { mid: `wa:${j?.key?.id ?? crypto.randomUUID()}`, empresa_id: eid, canal: "WA", contacto, numero: n.herramienta, conv_id: n.datos.instancia,
        persona_id: persona, at: new Date().toISOString(), nos: true, texto, origen: "app", enviado_por: uid,
        cita: cm ? { mid: cm.mid, texto: String(cm.transcripcion || cm.texto || "Mensaje").slice(0, 300), autor: cm.nos ? null : (cm.autor_tel || null), n: cm.nos ? null : (cm.autor || null), nos: !!cm.nos } : null };
      await db.from("mkt_mensajes").upsert(fila, { onConflict: "mid", ignoreDuplicates: true });
      return json({ ok: true, mensaje: fila });
    }
    if (accion === "enviar") {
      const eid = String(body.empresa ?? ""), pid = String(body.persona ?? ""), texto = String(body.texto ?? "").trim();
      const uid = await miembro(req, eid, true);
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
      const fila = { mid: j.message_id, empresa_id: eid, canal: "IG", contacto: per.ig_id, persona_id: pid, at: new Date().toISOString(), nos: true, texto, origen: "app", enviado_por: uid };
      await db.from("mkt_mensajes").upsert(fila, { onConflict: "mid", ignoreDuplicates: true });
      return json({ ok: true, mensaje: fila });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
