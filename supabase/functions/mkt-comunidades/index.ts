// Comunidades de WhatsApp (nuestro «Sendflow»): grupos de campañas en el servidor propio (Evolution API), envíos con cola
// anti-bloqueo, comprobación de los números y repaso de miembros. Los datos y las cuentas están en SQL (mkt_com_*).
//   POST ?accion=tick         (cron, x-sync-key) envíos que tocan → cola; manda la cola con pausas aleatorias; comprueba números (5 min),
//                             repasa miembros (10 min) y manda las alertas al webhook externo.
//   POST ?accion=estado       (JWT miembro, {empresa}) números y su semáforo (comprueba al momento)
//   POST ?accion=sincronizar  (JWT editor, {empresa, numero?}) lista los grupos que ya existen en cada número
//   POST ?accion=vincular     (JWT editor, {empresa, campana, grupos[]}) vincula grupos a una campaña: enlace de invitación y miembros actuales
//   POST ?accion=crear_grupo  (JWT editor, {empresa, campana, nombre, descripcion?, cantidad?, cerrar?, bloquear?}) crea grupos nuevos en el número de la campaña
//   POST ?accion=masivo       (JWT editor, {empresa, grupos[], nombre?, descripcion?, foto?, cerrar?, bloquear?}) cerrar = solo admins escriben; bloquear = solo admins editan la info cambia todos a la vez («{n}» = número del grupo)
//   POST ?accion=invitacion   (JWT editor, {empresa, grupo, nueva?}) vuelve a leer (o renueva) el enlace de invitación
//   POST ?accion=mover        (JWT editor, {empresa, grupos[], destino, congelar, transicion{nombre?, descripcion?, mensaje?}})
//   POST ?accion=subida       (JWT editor, {empresa, nombre}) dirección firmada para subir audio/imagen/vídeo de un envío
//   POST ?accion=ver_media    (JWT miembro, {empresa, ruta}) enlace temporal para escuchar/ver un archivo de un envío
//   POST ?accion=reintentar   (JWT editor, {empresa, cola}) vuelve a poner en cola un envío fallido o «revisar» (decisión de una persona)
//   POST ?accion=probar_alerta (JWT admin, {empresa}) manda una alerta de prueba al webhook externo
// Despliegue con verify_jwt = false: la función valida el JWT o la clave del cron.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const BUCKET = "mkt-wa";
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_INTENTOS = 5;

type Servidor = { url: string; key: string };
type Numero = { herramienta: string; datos: Record<string, any> };
type Ajustes = { empresa_id: string; pausa_min: number; pausa_max: number; max_por_minuto: number; tope: number; alerta_webhook: string | null; base_url: string; salud_at: string | null; reconciliar_at: string | null };

async function miembro(req: Request, eid: string, rol: "ver" | "editar" | "admin" = "ver") {
  if (!/^[0-9a-f-]{36}$/.test(eid)) throw new Error("Falta la empresa");
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) throw new Error("Sin sesión");
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Sesión no válida");
  const { data: m } = await db.from("mkt_miembros").select("rol").eq("empresa_id", eid).eq("user_id", data.user.id).maybeSingle();
  if (!m || (rol === "editar" && m.rol === "lector") || (rol === "admin" && m.rol !== "admin")) throw new Error("Sin acceso");
  return data.user.id;
}
async function servidor(eid: string): Promise<Servidor> {
  const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
  if (!sv?.secreto || !sv.datos?.url) throw new Error("Servidor de WhatsApp sin conectar (Configuración › Conexiones › WhatsApp)");
  return { url: String(sv.datos.url).replace(/\/+$/, ""), key: sv.secreto as string };
}
async function evo(s: Servidor, ruta: string, cuerpo?: unknown, metodo?: string) {
  const r = await fetch(s.url + ruta, {
    method: metodo ?? (cuerpo === undefined ? "GET" : "POST"), headers: { apikey: s.key, "content-type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(60000),
  });
  const t = await r.text();
  let j: any = null; try { j = JSON.parse(t); } catch { /* texto */ }
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${String(j?.response?.message ?? j?.message ?? t).slice(0, 200)}`);
  return j;
}
/** Números de la app en el servidor propio (Conexiones › WhatsApp, modo «evo»). */
async function numeros(eid: string): Promise<Numero[]> {
  const { data } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
  return (data ?? []).filter((n: any) => n.datos?.modo === "evo" && n.datos?.instancia) as Numero[];
}
const inst = (n: Numero) => encodeURIComponent(String(n.datos.instancia));
async function ajustes(eid: string): Promise<Ajustes> {
  const { data } = await db.from("mkt_com_ajustes").select("*").eq("empresa_id", eid).maybeSingle();
  if (data) return data as Ajustes;
  const { data: n } = await db.from("mkt_com_ajustes").upsert({ empresa_id: eid }, { onConflict: "empresa_id" }).select("*").single();
  return n as Ajustes;
}
async function log(eid: string, nivel: "info" | "aviso" | "error", tipo: string, texto: string, datos: Record<string, unknown> = {}) {
  await db.from("mkt_com_log").insert({ empresa_id: eid, nivel, tipo, texto: texto.slice(0, 1000), datos });
}
/** Teléfono (solo dígitos) de un participante; si WhatsApp solo da un id oculto (@lid), «lid:<id>». */
function telDe(p: any): string {
  if (!p) return "";
  if (typeof p === "string") p = { id: p };
  for (const c of [p.phoneNumber, p.jid, p.pn, p.id]) {
    const x = String(c ?? "");
    if (x.endsWith("@s.whatsapp.net") || x.endsWith("@c.us")) return x.split("@")[0].split(":")[0].replace(/\D/g, "");
    if (/^\+?\d{8,15}$/.test(x)) return x.replace(/\D/g, "");
  }
  const lid = String(p.lid ?? p.id ?? "");
  return lid.endsWith("@lid") ? "lid:" + lid.split("@")[0] : "";
}
/** Nuestro jid en un número (para saber si somos administradores de un grupo). */
async function propioTel(s: Servidor, eid: string, n: Numero): Promise<string> {
  const { data: f } = await db.from("mkt_com_numeros").select("propio_jid").eq("empresa_id", eid).eq("numero", n.herramienta).maybeSingle();
  if (f?.propio_jid) return f.propio_jid;
  const j = await evo(s, `/instance/fetchInstances?instanceName=${inst(n)}`).catch(() => null);
  const x = Array.isArray(j) ? j[0] : j;
  const own = String(x?.ownerJid ?? x?.instance?.owner ?? x?.owner ?? "");
  const tel = telDe(own);
  if (tel) await db.from("mkt_com_numeros").upsert({ empresa_id: eid, numero: n.herramienta, instancia: n.datos.instancia, propio_jid: tel }, { onConflict: "empresa_id,numero" });
  return tel;
}
const numeroDe = async (eid: string, herr: string | null | undefined) => {
  const ns = await numeros(eid);
  return ns.find((x) => x.herramienta === herr) ?? ns.find((x) => x.datos?.principal) ?? ns[0] ?? null;
};
const urlFirmada = async (ruta: string, seg = 3600) => {
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(ruta, seg);
  if (error || !data?.signedUrl) throw new Error("No se encuentra el archivo: " + (error?.message ?? ruta));
  return data.signedUrl;
};

// ─────────────────────────────── grupos

/** Lista los grupos de un número y los guarda en mkt_com_grupos (sin tocar la campaña de los ya vinculados). */
async function sincronizar(eid: string, n: Numero, s: Servidor) {
  const yo = await propioTel(s, eid, n);
  const lista = await evo(s, `/group/fetchAllGroups/${inst(n)}?getParticipants=true`);
  const grupos = (Array.isArray(lista) ? lista : lista?.groups ?? []) as any[];
  const { data: ya } = await db.from("mkt_com_grupos").select("jid,numero,admin").eq("empresa_id", eid);
  const prev = new Map((ya ?? []).map((g: any) => [g.jid, g]));
  const ahora = new Date().toISOString();
  const filas = grupos.filter((g) => String(g.id ?? "").endsWith("@g.us")).map((g) => {
    const parts = (g.participants ?? []) as any[];
    const yoP = parts.find((p) => telDe(p) === yo);
    const admin = !!(yoP?.admin || (yo && telDe(g.owner ?? g.subjectOwner) === yo));
    const p = prev.get(g.id) as any;
    // Si el grupo está en dos de nuestros números, se queda con el que es administrador.
    const numero = !p?.numero || admin || !p.admin ? n.herramienta : p.numero;
    return {
      empresa_id: eid, jid: g.id, nombre: g.subject ?? null, descripcion: g.desc ?? g.description ?? null,
      miembros: Number(g.size ?? parts.length) || parts.length, admin: numero === n.herramienta ? admin : p.admin,
      cerrado: !!g.announce, numero, sincronizado_at: ahora,
    };
  });
  for (let i = 0; i < filas.length; i += 200) {
    const { error } = await db.from("mkt_com_grupos").upsert(filas.slice(i, i + 200), { onConflict: "empresa_id,jid" });
    if (error) throw new Error(error.message);
  }
  await db.from("mkt_com_numeros").upsert({ empresa_id: eid, numero: n.herramienta, instancia: n.datos.instancia, grupos_at: ahora }, { onConflict: "empresa_id,numero" });
  await log(eid, "info", "grupos", `Sincronizados ${filas.length} grupos de ${n.datos.nombre ?? n.herramienta}.`, { numero: n.herramienta });
  return filas.length;
}

async function invitacion(s: Servidor, n: Numero, jid: string, nueva = false) {
  if (nueva) await evo(s, `/group/revokeInviteCode/${inst(n)}?groupJid=${encodeURIComponent(jid)}`, {}, "POST").catch(() => null);
  const j = await evo(s, `/group/inviteCode/${inst(n)}?groupJid=${encodeURIComponent(jid)}`);
  const url = String(j?.inviteUrl ?? (j?.inviteCode ? `https://chat.whatsapp.com/${j.inviteCode}` : ""));
  return url.startsWith("https://") ? url : null;
}
async function participantes(s: Servidor, n: Numero, jid: string): Promise<string[]> {
  const j = await evo(s, `/group/participants/${inst(n)}?groupJid=${encodeURIComponent(jid)}`);
  return ((j?.participants ?? j ?? []) as any[]).map(telDe).filter(Boolean);
}

/** Vincula grupos a una campaña: guarda su enlace de invitación y los miembros que ya tiene (no cuentan como entradas). */
async function vincular(eid: string, cid: string, ids: string[]) {
  const s = await servidor(eid);
  const { data: c } = await db.from("mkt_com_campanas").select("id,nombre").eq("id", cid).eq("empresa_id", eid).maybeSingle();
  if (!c) throw new Error("Campaña no encontrada");
  const { data: gs } = await db.from("mkt_com_grupos").select("*").eq("empresa_id", eid).in("id", ids);
  const { data: ult } = await db.from("mkt_com_grupos").select("orden").eq("campana_id", cid).order("orden", { ascending: false }).limit(1);
  let orden = Number(ult?.[0]?.orden ?? 0);
  const res: { id: string; ok: boolean; error?: string }[] = [];
  for (const g of gs ?? []) {
    try {
      const n = await numeroDe(eid, g.numero);
      if (!n) throw new Error("Sin número de WhatsApp");
      const url = await invitacion(s, n, g.jid).catch(() => null);
      const tels = await participantes(s, n, g.jid).catch(() => [] as string[]);
      const yo = await propioTel(s, eid, n);
      const mios = tels.filter((t) => t !== yo);
      await db.from("mkt_com_grupos").update({ campana_id: cid, orden: ++orden, invitacion: url, vinculado_at: new Date().toISOString(), miembros: tels.length || g.miembros }).eq("id", g.id);
      for (let i = 0; i < mios.length; i += 500) {
        await db.from("mkt_com_miembros").upsert(mios.slice(i, i + 500).map((t) => ({ grupo_id: g.id, tel: t, empresa_id: eid, alta_at: null, baja_at: null })), { onConflict: "grupo_id,tel", ignoreDuplicates: true });
      }
      await log(eid, url ? "info" : "aviso", "grupos", url ? `«${g.nombre ?? g.jid}» vinculado a «${c.nombre}» (${tels.length} miembros).`
        : `«${g.nombre ?? g.jid}» vinculado a «${c.nombre}» pero sin enlace de invitación: nuestro número no es administrador.`, { grupo: g.id, campana: cid });
      res.push({ id: g.id, ok: !!url, error: url ? undefined : "Sin enlace: el número no es administrador" });
    } catch (e) {
      res.push({ id: g.id, ok: false, error: String((e as Error).message ?? e) });
    }
    await dormir(800);
  }
  return res;
}

/** Crea grupos nuevos para una campaña (con nombre «… {n}»). */
async function crearGrupos(eid: string, cid: string, nombre: string, descripcion: string, cantidad: number, cerrar = false, bloquear = false) {
  const s = await servidor(eid);
  const { data: c } = await db.from("mkt_com_campanas").select("*").eq("id", cid).eq("empresa_id", eid).maybeSingle();
  if (!c) throw new Error("Campaña no encontrada");
  const n = await numeroDe(eid, c.numero);
  if (!n) throw new Error("No hay ningún número de WhatsApp en el servidor propio");
  const { count } = await db.from("mkt_com_grupos").select("id", { count: "exact", head: true }).eq("campana_id", cid);
  let orden = count ?? 0;
  const creados: string[] = [];
  for (let i = 0; i < Math.min(Math.max(cantidad, 1), 10); i++) {
    orden++;
    const subject = (nombre.includes("{n}") ? nombre.replaceAll("{n}", String(orden)) : cantidad > 1 || orden > 1 ? `${nombre} ${orden}` : nombre).slice(0, 100);
    const j = await evo(s, `/group/create/${inst(n)}`, { subject, description: descripcion || undefined, participants: [] });
    const jid = String(j?.id ?? j?.groupJid ?? j?.gid ?? j?.groupMetadata?.id ?? "");
    if (!jid.endsWith("@g.us")) throw new Error("WhatsApp no devolvió el grupo creado");
    const q = `${inst(n)}?groupJid=${encodeURIComponent(jid)}`;
    if (cerrar) await evo(s, `/group/updateSetting/${q}`, { action: "announcement" }).catch((e) => log(eid, "aviso", "grupos", `«${subject}»: no se pudo cerrar el chat (${e})`));
    if (bloquear) await evo(s, `/group/updateSetting/${q}`, { action: "locked" }).catch((e) => log(eid, "aviso", "grupos", `«${subject}»: no se pudo bloquear la info (${e})`));
    const url = await invitacion(s, n, jid).catch(() => null);
    const { data: g } = await db.from("mkt_com_grupos").upsert({
      empresa_id: eid, jid, campana_id: cid, numero: n.herramienta, nombre: subject, descripcion: descripcion || null, invitacion: url,
      miembros: 1, admin: true, cerrado: cerrar, orden, origen: "creado", vinculado_at: new Date().toISOString(), sincronizado_at: new Date().toISOString(),
    }, { onConflict: "empresa_id,jid" }).select("id").single();
    if (g) creados.push(g.id);
    await log(eid, "info", "grupos", `Grupo «${subject}» creado en «${c.nombre}».`, { grupo: g?.id, campana: cid });
    await dormir(3000 + Math.random() * 3000);
  }
  return creados;
}

/** Cambios masivos (nombre, descripción, foto, abrir/cerrar chat) en varios grupos, con pausa entre uno y otro. */
async function masivo(eid: string, ids: string[], cambios: { nombre?: string; descripcion?: string; foto?: string; cerrar?: boolean; bloquear?: boolean }) {
  const s = await servidor(eid);
  const { data: gs } = await db.from("mkt_com_grupos").select("*").eq("empresa_id", eid).in("id", ids).order("orden");
  const foto = cambios.foto ? await urlFirmada(cambios.foto) : null;
  const res: { id: string; ok: boolean; error?: string }[] = [];
  let i = 0;
  for (const g of gs ?? []) {
    i++;
    try {
      const n = await numeroDe(eid, g.numero);
      if (!n) throw new Error("Sin número");
      const q = `${inst(n)}?groupJid=${encodeURIComponent(g.jid)}`;
      const upd: Record<string, unknown> = {};
      if (cambios.nombre?.trim()) {
        const subject = cambios.nombre.replaceAll("{n}", String(g.orden || i)).slice(0, 100);
        await evo(s, `/group/updateGroupSubject/${q}`, { subject }); upd.nombre = subject;
      }
      if (cambios.descripcion !== undefined && cambios.descripcion !== null) {
        await evo(s, `/group/updateGroupDescription/${q}`, { description: cambios.descripcion.replaceAll("{n}", String(g.orden || i)) }); upd.descripcion = cambios.descripcion;
      }
      if (foto) await evo(s, `/group/updateGroupPicture/${q}`, { image: foto });
      if (typeof cambios.cerrar === "boolean") {
        await evo(s, `/group/updateSetting/${q}`, { action: cambios.cerrar ? "announcement" : "not_announcement" }); upd.cerrado = cambios.cerrar;
      }
      if (typeof cambios.bloquear === "boolean") await evo(s, `/group/updateSetting/${q}`, { action: cambios.bloquear ? "locked" : "unlocked" });
      if (Object.keys(upd).length) await db.from("mkt_com_grupos").update(upd).eq("id", g.id);
      res.push({ id: g.id, ok: true });
    } catch (e) {
      res.push({ id: g.id, ok: false, error: String((e as Error).message ?? e) });
    }
    await dormir(1500 + Math.random() * 2500);
  }
  const mal = res.filter((r) => !r.ok).length;
  await log(eid, mal ? "aviso" : "info", "grupos", `Cambio masivo en ${res.length} grupos${mal ? ` (${mal} con error: ¿el número es administrador?)` : ""}.`, { cambios: { ...cambios, foto: !!cambios.foto }, grupos: ids });
  return res;
}

// ─────────────────────────────── envíos

const CODIGO = "abcdefghijkmnpqrstuvwxyz23456789";
const codigo = () => Array.from(crypto.getRandomValues(new Uint8Array(7)), (b) => CODIGO[b % CODIGO.length]).join("");
const rellenar = (t: string, vars: Record<string, string>) => t.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (m, k) => (vars[k] ?? vars[k.toLowerCase()] ?? m));

/** Cambia cada enlace del texto por uno corto propio (cuenta clics por campaña y envío). Los de invitación a grupos se dejan. */
async function acortar(eid: string, cid: string, envio: string, texto: string, base: string) {
  const urls = [...new Set(texto.match(/https?:\/\/[^\s<>"')]+/g) ?? [])].filter((u) => !/chat\.whatsapp\.com|\/wl\//.test(u));
  for (const u of urls) {
    const { data: ya } = await db.from("mkt_com_cortos").select("codigo").eq("envio_id", envio).eq("campana_id", cid).eq("destino", u).maybeSingle();
    let k = ya?.codigo as string | undefined;
    if (!k) {
      k = codigo();
      const { error } = await db.from("mkt_com_cortos").insert({ codigo: k, empresa_id: eid, campana_id: cid, envio_id: envio, destino: u });
      if (error) continue;
    }
    texto = texto.split(u).join(`${base.replace(/\/+$/, "")}/wl/${k}`);
  }
  return texto;
}

/** Envíos cuya hora ha llegado → una fila de cola por grupo (clave única envío:grupo, nunca se duplica). */
async function expandir() {
  const { data: envs } = await db.from("mkt_com_envios").select("*").eq("estado", "programado").lte("programado_at", new Date().toISOString()).limit(20);
  for (const v of envs ?? []) {
    // Se marca primero «enviando» (si otro proceso ya lo tomó, no se repite).
    const { data: tomado } = await db.from("mkt_com_envios").update({ estado: "enviando" }).eq("id", v.id).eq("estado", "programado").select("id");
    if (!tomado?.length) continue;
    const a = await ajustes(v.empresa_id);
    let total = 0;
    for (const cid of v.campanas ?? []) {
      const { data: c } = await db.from("mkt_com_campanas").select("id,nombre,variables,numero,estado").eq("id", cid).maybeSingle();
      if (!c || c.estado === "archivada") continue;
      let q = db.from("mkt_com_grupos").select("id,jid,numero").eq("campana_id", cid);
      if (v.grupos?.length) q = q.in("id", v.grupos);
      const { data: gs } = await q;
      let texto = v.texto ? rellenar(String(v.texto), (c.variables ?? {}) as Record<string, string>) : null;
      if (texto) texto = await acortar(v.empresa_id, cid, v.id, texto, a.base_url);
      const filas = (gs ?? []).map((g: any) => ({
        empresa_id: v.empresa_id, envio_id: v.id, campana_id: cid, grupo_id: g.id, jid: g.jid, numero: g.numero ?? c.numero, clave: `${v.id}:${g.id}`, texto,
      }));
      if (filas.length) {
        const { error } = await db.from("mkt_com_cola").upsert(filas, { onConflict: "clave", ignoreDuplicates: true });
        if (error) await log(v.empresa_id, "error", "fallo", `No se pudo preparar el envío: ${error.message}`, { envio: v.id });
      }
      total += filas.length;
    }
    await db.from("mkt_com_envios").update({ total }).eq("id", v.id);
    if (!total) {
      await db.from("mkt_com_envios").update({ estado: "con_fallos", terminado_at: new Date().toISOString() }).eq("id", v.id);
      await log(v.empresa_id, "error", "fallo", "Un envío programado no tenía grupos a los que mandarse.", { envio: v.id });
    } else await log(v.empresa_id, "info", "envio", `Envío en marcha a ${total} grupos.`, { envio: v.id });
  }
}

/** Manda un mensaje de la cola por su número. Las notas de voz van como audio de voz real (PTT), no como archivo. */
async function mandar(q: any, v: any): Promise<string | null> {
  const s = await servidor(q.empresa_id);
  const n = await numeroDe(q.empresa_id, q.numero);
  if (!n) throw new Error("Sin número de WhatsApp");
  let j: any;
  if (v.tipo === "audio" && v.media_ruta) {
    j = await evo(s, `/message/sendWhatsAppAudio/${inst(n)}`, { number: q.jid, audio: await urlFirmada(v.media_ruta), encoding: true });
    if (q.texto) await evo(s, `/message/sendText/${inst(n)}`, { number: q.jid, text: q.texto, linkPreview: true });
  } else if ((v.tipo === "imagen" || v.tipo === "video") && v.media_ruta) {
    j = await evo(s, `/message/sendMedia/${inst(n)}`, {
      number: q.jid, mediatype: v.tipo === "imagen" ? "image" : "video", mimetype: v.mime || undefined, media: await urlFirmada(v.media_ruta),
      caption: q.texto || undefined, fileName: String(v.media_ruta).split("/").pop(),
    });
  } else {
    if (!q.texto) throw new Error("Mensaje vacío");
    j = await evo(s, `/message/sendText/${inst(n)}`, { number: q.jid, text: q.texto, linkPreview: true });
  }
  return j?.key?.id ? `wa:${j.key.id}` : null;
}

/** Manda la cola con pausas aleatorias entre grupos, hasta ~100 s por llamada. Reintentos con espera exponencial. */
async function procesarCola(t0: number) {
  const envios = new Map<string, any>();
  const ajs = new Map<string, Ajustes>();
  let mandados = 0, fallos = 0;
  while (Date.now() - t0 < 95000) {
    const { data: q } = await db.rpc("mkt_com_tomar");
    if (!q?.id) break;
    if (!envios.has(q.envio_id)) envios.set(q.envio_id, (await db.from("mkt_com_envios").select("*").eq("id", q.envio_id).single()).data);
    if (!ajs.has(q.empresa_id)) ajs.set(q.empresa_id, await ajustes(q.empresa_id));
    const v = envios.get(q.envio_id), a = ajs.get(q.empresa_id)!;
    if (!v || v.estado === "cancelado") { await db.from("mkt_com_cola").update({ estado: "cancelado" }).eq("id", q.id); continue; }
    try {
      const mid = await mandar(q, v);
      await db.from("mkt_com_cola").update({ estado: "enviado", enviado_at: new Date().toISOString(), mid, error: null }).eq("id", q.id);
      mandados++;
    } catch (e) {
      const err = String((e as Error).message ?? e).slice(0, 300);
      fallos++;
      if (q.intentos >= MAX_INTENTOS) {
        await db.from("mkt_com_cola").update({ estado: "fallido", error: err }).eq("id", q.id);
        await log(q.empresa_id, "error", "fallo", `No se pudo enviar a un grupo tras ${q.intentos} intentos: ${err}`, { envio: q.envio_id, cola: q.id, grupo: q.grupo_id });
      } else {
        const espera = 30 * 2 ** (q.intentos - 1); // 30 s, 1 min, 2 min, 4 min…
        await db.from("mkt_com_cola").update({ estado: "pendiente", error: err, proximo_at: new Date(Date.now() + espera * 1000).toISOString() }).eq("id", q.id);
      }
    }
    // Pausa aleatoria antes del siguiente grupo (anti-bloqueo).
    const min = Math.max(1, Number(a.pausa_min) || 5), max = Math.max(min, Number(a.pausa_max) || 15);
    const pausa = (min + Math.random() * (max - min)) * 1000;
    if (Date.now() - t0 + pausa > 95000) break;
    await dormir(pausa);
  }
  await db.rpc("mkt_com_cerrar_envios");
  return { mandados, fallos };
}

// ─────────────────────────────── salud de los números, repaso de miembros y alertas

async function comprobarNumeros(eid: string) {
  const s = await servidor(eid).catch(() => null);
  const ns = await numeros(eid);
  const { data: prev } = await db.from("mkt_com_numeros").select("numero,estado").eq("empresa_id", eid);
  const antes = new Map((prev ?? []).map((p: any) => [p.numero, p.estado]));
  const out: any[] = [];
  for (const n of ns) {
    let estado = "desconectado", error: string | null = null;
    if (!s) error = "Servidor de WhatsApp sin conectar";
    else {
      try {
        const j = await evo(s, `/instance/connectionState/${inst(n)}`);
        const st = String(j?.instance?.state ?? j?.state ?? "");
        estado = st === "open" ? "conectado" : "desconectado";
        if (estado !== "conectado") error = st ? `Estado: ${st}` : "Sin sesión";
      } catch (e) { error = String((e as Error).message ?? e).slice(0, 200); }
    }
    const fila = { empresa_id: eid, numero: n.herramienta, instancia: n.datos.instancia, estado, error, comprobado_at: new Date().toISOString() };
    await db.from("mkt_com_numeros").upsert(fila, { onConflict: "empresa_id,numero" });
    if (estado !== "conectado" && antes.get(n.herramienta) !== "desconectado") {
      await log(eid, "error", "sesion", `El número ${n.datos.nombre ?? n.herramienta} se ha desconectado de WhatsApp (${error}). Reconéctalo con el QR.`, { numero: n.herramienta });
    } else if (estado === "conectado" && antes.get(n.herramienta) === "desconectado") {
      await log(eid, "info", "sesion", `El número ${n.datos.nombre ?? n.herramienta} vuelve a estar conectado.`, { numero: n.herramienta });
    }
    out.push({ ...fila, nombre: n.datos.nombre ?? null, telefono: n.datos.telefono ?? null, principal: !!n.datos.principal });
  }
  await db.from("mkt_com_ajustes").update({ salud_at: new Date().toISOString() }).eq("empresa_id", eid);
  return out;
}

/** Compara los miembros reales de los grupos vinculados con los guardados: altas y bajas aunque el webhook no haya avisado. */
async function reconciliar(eid: string) {
  const s = await servidor(eid);
  const { data: gs } = await db.from("mkt_com_grupos").select("id,jid,numero,miembros").eq("empresa_id", eid).not("campana_id", "is", null);
  if (!gs?.length) return 0;
  let cambios = 0;
  for (const n of await numeros(eid)) {
    const mios = gs.filter((g: any) => g.numero === n.herramienta);
    if (!mios.length) continue;
    const yo = await propioTel(s, eid, n);
    const lista = await evo(s, `/group/fetchAllGroups/${inst(n)}?getParticipants=true`).catch(() => null);
    if (!Array.isArray(lista)) continue;
    const real = new Map(lista.map((g: any) => [g.id, g]));
    for (const g of mios) {
      const r: any = real.get(g.jid);
      if (!r) continue;
      const tels = new Set(((r.participants ?? []) as any[]).map(telDe).filter((t) => t && t !== yo));
      const { data: act } = await db.from("mkt_com_miembros").select("tel").eq("grupo_id", g.id).is("baja_at", null);
      const guardados = new Set<string>((act ?? []).map((m: any) => String(m.tel)));
      const altas = [...tels].filter((t) => !guardados.has(t));
      const bajas = [...guardados].filter((t) => !tels.has(t));
      if (altas.length) await db.rpc("mkt_com_participantes", { eid, p_jid: g.jid, accion: "add", tels: altas, cuando: new Date().toISOString(), aproximado: true });
      if (bajas.length) await db.rpc("mkt_com_participantes", { eid, p_jid: g.jid, accion: "remove", tels: bajas, cuando: new Date().toISOString(), aproximado: true });
      cambios += altas.length + bajas.length;
      await db.from("mkt_com_grupos").update({ miembros: Number(r.size ?? r.participants?.length ?? g.miembros), nombre: r.subject ?? undefined, cerrado: !!r.announce, sincronizado_at: new Date().toISOString() }).eq("id", g.id);
    }
  }
  await db.from("mkt_com_ajustes").update({ reconciliar_at: new Date().toISOString() }).eq("empresa_id", eid);
  return cambios;
}

/** Manda al webhook externo (Slack u otro) las alertas nuevas. */
async function notificar(eid: string, url: string | null) {
  const { data: al } = await db.from("mkt_com_log").select("id,nivel,texto,at").eq("empresa_id", eid).neq("nivel", "info").eq("notificado", false).order("at").limit(20);
  if (!al?.length) return;
  if (url && /^https:\/\//.test(url)) {
    const texto = al.map((x: any) => `${x.nivel === "error" ? "🔴" : "🟡"} Comunidades WhatsApp: ${x.texto}`).join("\n");
    await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: texto }), signal: AbortSignal.timeout(10000) }).catch((e) => console.error("alerta", e));
  }
  await db.from("mkt_com_log").update({ notificado: true }).in("id", al.map((x: any) => x.id));
}

async function tick() {
  const t0 = Date.now();
  await expandir();
  const r = await procesarCola(t0);
  const { data: emps } = await db.from("mkt_com_ajustes").select("*");
  for (const a of (emps ?? []) as Ajustes[]) {
    try {
      if (!a.salud_at || Date.now() - Date.parse(a.salud_at) > 4.5 * 60000) await comprobarNumeros(a.empresa_id);
      if ((!a.reconciliar_at || Date.now() - Date.parse(a.reconciliar_at) > 9.5 * 60000) && Date.now() - t0 < 110000) await reconciliar(a.empresa_id);
    } catch (e) { console.error("com tick", a.empresa_id, e); }
    await notificar(a.empresa_id, a.alerta_webhook).catch(() => {});
  }
  return r;
}

// ─────────────────────────────── entrada

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion") ?? "";
  const body = await req.json().catch(() => ({}));
  const eid = String(body.empresa ?? "");
  try {
    if (accion === "tick") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      return json(await tick());
    }
    if (accion === "estado") {
      await miembro(req, eid);
      await ajustes(eid);
      return json({ numeros: await comprobarNumeros(eid) });
    }
    if (accion === "sincronizar") {
      await miembro(req, eid, "editar");
      const s = await servidor(eid);
      const ns = (await numeros(eid)).filter((n) => !body.numero || n.herramienta === body.numero);
      if (!ns.length) throw new Error("No hay números de WhatsApp en el servidor propio: añádelo en Configuración › Conexiones › WhatsApp");
      let total = 0;
      for (const n of ns) total += await sincronizar(eid, n, s);
      return json({ ok: true, grupos: total });
    }
    if (accion === "vincular") {
      await miembro(req, eid, "editar");
      const ids = (Array.isArray(body.grupos) ? body.grupos : []).map(String).slice(0, 60);
      if (!ids.length) throw new Error("Elige al menos un grupo");
      return json({ resultado: await vincular(eid, String(body.campana ?? ""), ids) });
    }
    if (accion === "crear_grupo") {
      await miembro(req, eid, "editar");
      const nombre = String(body.nombre ?? "").trim();
      if (!nombre) throw new Error("Pon un nombre al grupo");
      return json({ creados: await crearGrupos(eid, String(body.campana ?? ""), nombre, String(body.descripcion ?? "").trim(), Number(body.cantidad) || 1, !!body.cerrar, !!body.bloquear) });
    }
    if (accion === "masivo") {
      await miembro(req, eid, "editar");
      const ids = (Array.isArray(body.grupos) ? body.grupos : []).map(String).slice(0, 60);
      if (!ids.length) throw new Error("Elige al menos un grupo");
      return json({ resultado: await masivo(eid, ids, { nombre: body.nombre, descripcion: body.descripcion, foto: body.foto, cerrar: body.cerrar, bloquear: body.bloquear }) });
    }
    if (accion === "invitacion") {
      await miembro(req, eid, "editar");
      const { data: g } = await db.from("mkt_com_grupos").select("*").eq("id", String(body.grupo ?? "")).eq("empresa_id", eid).maybeSingle();
      if (!g) throw new Error("Grupo no encontrado");
      const n = await numeroDe(eid, g.numero);
      if (!n) throw new Error("Sin número");
      const url = await invitacion(await servidor(eid), n, g.jid, !!body.nueva);
      await db.from("mkt_com_grupos").update({ invitacion: url }).eq("id", g.id);
      return json({ invitacion: url });
    }
    if (accion === "mover") {
      const uid = await miembro(req, eid, "editar");
      const ids = (Array.isArray(body.grupos) ? body.grupos : []).map(String).slice(0, 100);
      const destino = String(body.destino ?? "");
      const tr = (body.transicion ?? {}) as { nombre?: string; descripcion?: string; mensaje?: string };
      if (!ids.length || !destino) throw new Error("Elige los grupos y la campaña de destino");
      const { data, error } = await db.rpc("mkt_com_mover_int", { eid, grupos: ids, destino, congelar: body.congelar !== false, trans: tr, uid });
      if (error) throw new Error(error.message);
      let cambios = null;
      if (tr.nombre?.trim() || tr.descripcion?.trim()) cambios = await masivo(eid, ids, { nombre: tr.nombre?.trim() || undefined, descripcion: tr.descripcion?.trim() || undefined });
      if (tr.mensaje?.trim()) {
        await db.from("mkt_com_envios").insert({ empresa_id: eid, campanas: [destino], grupos: ids, tipo: "texto", texto: tr.mensaje.trim(), programado_at: new Date().toISOString(), motivo: "transicion", estado: "programado", creado_por: uid });
      }
      return json({ ...data, cambios });
    }
    if (accion === "subida") {
      await miembro(req, eid, "editar");
      const nombre = String(body.nombre ?? "archivo").normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
      const ruta = `${eid}/comunidades/${Date.now()}-${nombre}`;
      const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(ruta);
      if (error) throw new Error(error.message);
      return json({ ruta, token: data.token });
    }
    if (accion === "ver_media") {
      await miembro(req, eid);
      const ruta = String(body.ruta ?? "");
      if (!ruta.startsWith(`${eid}/comunidades/`)) throw new Error("Archivo no válido");
      return json({ url: await urlFirmada(ruta, 600) });
    }
    if (accion === "reintentar") {
      await miembro(req, eid, "editar");
      const { data, error } = await db.from("mkt_com_cola").update({ estado: "pendiente", intentos: 0, proximo_at: new Date().toISOString(), error: null })
        .eq("id", Number(body.cola)).eq("empresa_id", eid).in("estado", ["fallido", "revisar"]).select("envio_id");
      if (error) throw new Error(error.message);
      if (data?.[0]) await db.from("mkt_com_envios").update({ estado: "enviando", terminado_at: null }).eq("id", data[0].envio_id);
      return json({ ok: !!data?.length });
    }
    if (accion === "probar_alerta") {
      await miembro(req, eid, "admin");
      const a = await ajustes(eid);
      if (!a.alerta_webhook) throw new Error("Pon primero la dirección del webhook");
      await log(eid, "aviso", "prueba", "Alerta de prueba: si la ves en Slack, las alertas funcionan.");
      await notificar(eid, a.alerta_webhook);
      return json({ ok: true });
    }
    return json({ error: "Acción desconocida" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 400);
  }
});
