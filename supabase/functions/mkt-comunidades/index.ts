// Comunidades de WhatsApp (nuestro «Sendflow»): grupos de campañas en el servidor propio (Evolution API), envíos con cola
// anti-bloqueo, comprobación de los números y repaso de miembros. Los datos y las cuentas están en SQL (mkt_com_*).
//   POST ?accion=tick         (cron, x-sync-key) envíos que tocan → cola; manda la cola con pausas aleatorias; comprueba números (5 min),
//                             repasa miembros (10 min), manda las alertas al webhook externo y los eventos a Meta.
//   POST ?accion=flujos       (cron, x-sync-key) mensajes al entrar en un grupo: bienvenida, respuesta y repesca que tocan ahora (flujo.ts)
//   POST ?accion=probar_flujo (JWT editor, {empresa, campana, regla, tel}) lanza esos mensajes a un teléfono, con esperas de 2 min
//   POST ?accion=estado       (JWT miembro, {empresa}) números y su semáforo (comprueba al momento)
//   POST ?accion=sincronizar  (JWT editor, {empresa, numero?}) lista los grupos que ya existen en cada número
//   POST ?accion=vincular     (JWT editor, {empresa, campana, grupos[]}) vincula grupos a una campaña: enlace de invitación y miembros actuales
//   POST ?accion=crear_grupo  (JWT editor, {empresa, campana, nombre, descripcion?, cantidad?, cerrar?, bloquear?}) crea grupos nuevos en el número de la campaña
//   POST ?accion=reponer      (JWT editor, {empresa, campana}) crea los grupos que falten para el que se llena + los de reserva
//   POST ?accion=masivo       (JWT editor, {empresa, grupos[], nombre?, descripcion?, foto?, cerrar?, bloquear?}) cerrar = solo admins escriben; bloquear = solo admins editan la info cambia todos a la vez («{n}» = número del grupo)
//   POST ?accion=invitacion   (JWT editor, {empresa, grupo, nueva?}) vuelve a leer (o renueva) el enlace de invitación
//   POST ?accion=mover        (JWT editor, {empresa, grupos[], destino, congelar, transicion{nombre?, descripcion?, mensaje?}})
//   POST ?accion=subida       (JWT editor, {empresa, nombre, tipo?}) dirección firmada para subir audio/imagen/vídeo de un envío. Los audios
//                             llegan ya en OGG/Opus: los convierte el navegador (src/comunidades/audio.ts), aquí no hay CPU para hacerlo
//   POST ?accion=ver_media    (JWT miembro, {empresa, ruta}) enlace temporal para escuchar/ver un archivo de un envío
//   POST ?accion=reintentar   (JWT editor, {empresa, cola, forzar?}) mira si ya está en el grupo y, si no, lo vuelve a poner en cola (fallido o «revisar»);
//                             si no se puede saber devuelve {duda} y solo reenvía con forzar (decisión de una persona)
//   POST ?accion=marcar_enviado (JWT editor, {empresa, cola}) da por enviado un destino fallido o «revisar» (lo ha visto una persona en el grupo)
//   POST ?accion=probar_alerta (JWT admin, {empresa}) manda una alerta de prueba al webhook externo
//   POST ?accion=probar_meta  (JWT editor, {empresa, campana}) manda un evento de prueba al píxel de la campaña (con su código de prueba)
// Despliegue con verify_jwt = false: la función valida el JWT o la clave del cron.
import { edita } from "./permisos.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { avisoOficial, type Contenido, enviarOficial } from "./wa-oficial.ts";
import { claveFlujo, type Fila as FilaFlujo, type Flujo, mensajeDe, nombrePila, textoFlujo, trasEnviar, trasFallo } from "./flujo.ts";
import { cfgMeta, eventoMeta, mandarMeta } from "./meta.ts";
import { buscarPrivado, type Cambio, ErrorEnvio, errorClaro, type Fila, grupoAGrupo, leerOgg, localizar, margen, type Medio, mensajes, parteDe, procesarFila, type Puerto } from "./envio.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json" } });
const BUCKET = "mkt-wa";
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
  if (!m || (rol === "editar" && !(await edita(req, eid, ["comunidades"]))) || (rol === "admin" && m.rol !== "admin")) throw new Error("Sin acceso");
  return data.user.id;
}
async function servidor(eid: string): Promise<Servidor> {
  const { data: sv } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle();
  if (!sv?.secreto || !sv.datos?.url) throw new Error("Servidor de WhatsApp sin conectar (Configuración › Conexiones › WhatsApp)");
  return { url: String(sv.datos.url).replace(/\/+$/, ""), key: sv.secreto as string };
}
async function evo(s: Servidor, ruta: string, cuerpo?: unknown, metodo?: string, ms = 60000) {
  let r: Response, t: string;
  try {
    r = await fetch(s.url + ruta, {
      method: metodo ?? (cuerpo === undefined ? "GET" : "POST"), headers: { apikey: s.key, "content-type": "application/json" },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(ms),
    });
    t = await r.text();
  } catch (e) { // sin respuesta: no se sabe si Evolution lo ha hecho
    throw new ErrorEnvio((e as Error).name === "TimeoutError" ? `WhatsApp no ha contestado en ${Math.round(ms / 1000)} s` : `Corte de red con WhatsApp: ${(e as Error).message ?? e}`, false);
  }
  let j: any = null; try { j = JSON.parse(t); } catch { /* texto */ }
  if (!r.ok) throw new ErrorEnvio(`WhatsApp ${r.status}: ${String(j?.response?.message ?? j?.message ?? t).slice(0, 200)}`, errorClaro(r.status, t));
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

/** Grupos en los que está un número, sacados de sus chats guardados en el servidor (rápido).
 *  No se usa /group/fetchAllGroups: con cientos de grupos el servidor no contesta en minutos. */
async function listarGrupos(s: Servidor, n: Numero): Promise<{ jid: string; nombre: string | null; foto: string | null }[]> {
  const j = await evo(s, `/chat/findChats/${inst(n)}`, { where: {} });
  const lista = (Array.isArray(j) ? j : j?.chats ?? []) as any[];
  const vistos = new Set<string>();
  const out: { jid: string; nombre: string | null; foto: string | null }[] = [];
  for (const c of lista) {
    const jid = String(c?.remoteJid ?? c?.id ?? "");
    if (!jid.endsWith("@g.us") || vistos.has(jid)) continue;
    vistos.add(jid);
    out.push({ jid, nombre: c.pushName || c.name || c.subject || null, foto: c.profilePicUrl || null });
  }
  return out;
}
const infoGrupo = (s: Servidor, n: Numero, jid: string) => evo(s, `/group/findGroupInfos/${inst(n)}?groupJid=${encodeURIComponent(jid)}`);
/** Datos de un grupo para guardar (miembros, si somos administradores, chat cerrado…). */
function datosGrupo(g: any, yo: string) {
  const parts = (g?.participants ?? []) as any[];
  const yoP = parts.find((p) => telDe(p) === yo);
  return {
    nombre: g?.subject ?? undefined, descripcion: g?.desc ?? g?.description ?? null, foto: g?.pictureUrl ?? undefined,
    miembros: Number(g?.size ?? parts.length) || parts.length,
    admin: !!(yoP?.admin || (yo && telDe(g?.owner ?? "") === yo)),
    cerrado: !!g?.announce, info_at: new Date().toISOString(), sincronizado_at: new Date().toISOString(), fuera: false,
  };
}
// Solo estos errores significan que ya no estamos en el grupo; cualquier otro (servidor ocupado, tiempo agotado…) se reintenta.
const FUERA = /not-authorized|item-not-found|forbidden|not a participant|no participa/i;

/** Lee los datos de los grupos pendientes (o los más antiguos) de un número, varios a la vez, hasta agotar el tiempo. */
async function completarGrupos(eid: string, n: Numero, s: Servidor, hasta: number, todos = false) {
  const yo = await propioTel(s, eid, n);
  let q = db.from("mkt_com_grupos").select("id,jid").eq("empresa_id", eid).eq("numero", n.herramienta).eq("fuera", false);
  if (!todos) q = q.is("info_at", null);
  const { data: gs } = await q.order("info_at", { ascending: true, nullsFirst: true }).limit(600);
  const cola = [...(gs ?? [])] as { id: string; jid: string }[];
  let hechos = 0, seguidos = 0;
  const trabajador = async () => {
    while (cola.length && Date.now() < hasta && seguidos < 8) {
      const g = cola.shift()!;
      try {
        const info = await infoGrupo(s, n, g.jid);
        if (!info?.id) throw new Error("Respuesta vacía");
        await db.from("mkt_com_grupos").update(datosGrupo(info, yo)).eq("id", g.id);
        seguidos = 0;
      } catch (e) {
        const msg = String((e as Error).message ?? e);
        if (FUERA.test(msg)) await db.from("mkt_com_grupos").update({ info_at: new Date().toISOString(), fuera: true }).eq("id", g.id);
        else { seguidos++; console.error("info grupo", g.jid, msg.slice(0, 200)); await dormir(1500); }
      }
      hechos++;
    }
  };
  await Promise.all(Array.from({ length: 3 }, trabajador));
  return { hechos, pendientes: cola.length };
}

/** Lista los grupos de un número y los guarda en mkt_com_grupos (sin tocar la campaña de los ya vinculados);
 *  después lee los datos de cada uno poco a poco (lo que no dé tiempo lo sigue el repaso de cada minuto). */
async function sincronizar(eid: string, n: Numero, s: Servidor, hasta: number) {
  const lista = await listarGrupos(s, n);
  const { data: ya } = await db.from("mkt_com_grupos").select("jid,numero,fuera").eq("empresa_id", eid);
  const prev = new Map((ya ?? []).map((g: any) => [g.jid, g]));
  const nuevos = lista.filter((g) => !prev.has(g.jid)).map((g) => ({ empresa_id: eid, jid: g.jid, numero: n.herramienta, nombre: g.nombre, foto: g.foto }));
  for (let i = 0; i < nuevos.length; i += 200) {
    const { error } = await db.from("mkt_com_grupos").upsert(nuevos.slice(i, i + 200), { onConflict: "empresa_id,jid", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  // Grupos que estaban marcados como «fuera» y vuelven a salir: se vuelven a leer.
  const vuelven = lista.filter((g) => (prev.get(g.jid) as any)?.fuera).map((g) => g.jid);
  if (vuelven.length) await db.from("mkt_com_grupos").update({ fuera: false, info_at: null }).eq("empresa_id", eid).in("jid", vuelven);
  await db.from("mkt_com_numeros").upsert({ empresa_id: eid, numero: n.herramienta, instancia: n.datos.instancia, grupos_at: new Date().toISOString() }, { onConflict: "empresa_id,numero" });
  const r = await completarGrupos(eid, n, s, hasta);
  if (nuevos.length) await log(eid, "info", "grupos", `${nuevos.length} grupos nuevos encontrados en ${n.datos.nombre ?? n.herramienta}.`, { numero: n.herramienta });
  return { grupos: lista.length, nuevos: nuevos.length, pendientes: r.pendientes };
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

/** Ajustes de los grupos de una campaña (auto.grupo): cómo se crean y cuándo se crea uno solo. */
type CfgGrupo = { nombre?: string; descripcion?: string; foto?: string | null; cerrar?: boolean; bloquear?: boolean; auto_crear?: boolean; margen?: number; cantidad?: number;
  reserva?: number; creador?: string | null; emisores?: string[] };
const cfgGrupo = (c: any): CfgGrupo => (c?.auto?.grupo && typeof c.auto.grupo === "object" ? c.auto.grupo : {}) as CfgGrupo;

/** Variables de texto de una campaña: las que pone el usuario + {{campana}} + {{fecha_<clave>}} y {{hora_<clave>}} de cada fecha clave. */
function varsDe(c: any): Record<string, string> {
  const v: Record<string, string> = { campana: String(c?.nombre ?? "") };
  for (const h of (Array.isArray(c?.hitos) ? c.hitos : []) as { k?: string; at?: string | null }[]) {
    if (!h?.k || !h.at || isNaN(Date.parse(h.at))) continue;
    const p = Object.fromEntries(new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(h.at)).map((x) => [x.type, x.value]));
    v[`fecha_${h.k}`] = `${p.weekday} ${p.day} de ${p.month}`;
    v[`hora_${h.k}`] = `${p.hour}:${p.minute}`;
  }
  for (const [k, x] of Object.entries((c?.variables ?? {}) as Record<string, unknown>)) if (typeof x === "string") v[k] = x;
  return v;
}

/** Crea grupos nuevos para una campaña (con nombre «… {n}»). Lo que no se pase sale de los ajustes de grupo de la campaña. */
async function crearGrupos(eid: string, cid: string, o: { nombre?: string; descripcion?: string; cantidad?: number; cerrar?: boolean; bloquear?: boolean; foto?: string | null } = {}) {
  const s = await servidor(eid);
  const { data: c } = await db.from("mkt_com_campanas").select("*").eq("id", cid).eq("empresa_id", eid).maybeSingle();
  if (!c) throw new Error("Campaña no encontrada");
  const cfg = cfgGrupo(c), vars = varsDe(c);
  const nombre = rellenar(o.nombre?.trim() || cfg.nombre?.trim() || `${c.nombre} {n}`, vars);
  const descripcion = rellenar(o.descripcion ?? cfg.descripcion ?? "", vars).trim();
  const cerrar = o.cerrar ?? cfg.cerrar ?? true, bloquear = o.bloquear ?? cfg.bloquear ?? true;
  const foto = o.foto ?? cfg.foto ?? null, cantidad = o.cantidad ?? 1;
  // Número que crea los grupos (queda de administrador y no manda mensajes) y números que mandan (se añaden como administradores,
  // uno por grupo, por turnos). Sin emisores, el que crea también manda.
  const ns = await numeros(eid);
  const n = ns.find((x) => x.herramienta === cfg.creador) ?? await numeroDe(eid, c.numero);
  if (!n) throw new Error("No hay ningún número de WhatsApp en el servidor propio");
  const emisores = (cfg.emisores ?? []).map((h) => ns.find((x) => x.herramienta === h)).filter((x): x is Numero => !!x && x.herramienta !== n.herramienta);
  const telEmisor = new Map<string, string>();
  for (const e of emisores) { const t = await propioTel(s, eid, e).catch(() => ""); if (t && /^\d+$/.test(t)) telEmisor.set(e.herramienta, t); }
  const telCreador = await propioTel(s, eid, n).catch(() => "");
  const { count } = await db.from("mkt_com_grupos").select("id", { count: "exact", head: true }).eq("campana_id", cid);
  let orden = count ?? 0;
  const creados: string[] = [];
  for (let i = 0; i < Math.min(Math.max(cantidad, 1), 10); i++) {
    orden++;
    const subject = (nombre.includes("{n}") ? nombre.replaceAll("{n}", String(orden)) : cantidad > 1 || orden > 1 ? `${nombre} ${orden}` : nombre).slice(0, 100);
    const e = emisores.length ? emisores[(orden - 1) % emisores.length] : null;
    const telE = e ? telEmisor.get(e.herramienta) ?? "" : "";
    const j = await evo(s, `/group/create/${inst(n)}`, { subject, description: descripcion || undefined, participants: telE ? [telE] : [] });
    const jid = String(j?.id ?? j?.groupJid ?? j?.gid ?? j?.groupMetadata?.id ?? "");
    if (!jid.endsWith("@g.us")) throw new Error("WhatsApp no devolvió el grupo creado");
    const q = `${inst(n)}?groupJid=${encodeURIComponent(jid)}`;
    if (cerrar) await evo(s, `/group/updateSetting/${q}`, { action: "announcement" }).catch((e) => log(eid, "aviso", "grupos", `«${subject}»: no se pudo cerrar el chat (${e})`));
    if (bloquear) await evo(s, `/group/updateSetting/${q}`, { action: "locked" }).catch((e) => log(eid, "aviso", "grupos", `«${subject}»: no se pudo bloquear la info (${e})`));
    const url = await invitacion(s, n, jid).catch(() => null);
    // El emisor: miembro de partida (no cuenta como entrada) y administrador. Si no entró al crear el grupo, entra con el enlace.
    let emisorOk = false;
    if (e && telE) {
      try {
        const yaDentro = (await participantes(s, n, jid).catch(() => [] as string[])).includes(telE);
        if (!yaDentro && url) { await evo(s, `/group/acceptInviteCode/${inst(e)}?inviteCode=${encodeURIComponent(url.split("/").pop() ?? "")}`); await dormir(2000); }
        await evo(s, `/group/updateParticipant/${q}`, { action: "promote", participants: [telE] });
        emisorOk = true;
      } catch (er) { await log(eid, "aviso", "grupos", `«${subject}»: no se pudo poner de administrador al número que envía (${er}); enviará el que lo creó.`); }
    } else if (e) await log(eid, "aviso", "grupos", `«${subject}»: no sé el teléfono del número que envía (¿está conectado?); enviará el que lo creó.`);
    const { data: g } = await db.from("mkt_com_grupos").upsert({
      empresa_id: eid, jid, campana_id: cid, numero: emisorOk && e ? e.herramienta : n.herramienta, nombre: subject, descripcion: descripcion || null, invitacion: url,
      miembros: 1, admin: true, cerrado: cerrar, orden, origen: "creado", vinculado_at: new Date().toISOString(), sincronizado_at: new Date().toISOString(), info_at: new Date().toISOString(),
    }, { onConflict: "empresa_id,jid" }).select("id").single();
    if (g) {
      creados.push(g.id);
      const propios = [telCreador, telE].filter((t) => t && /^\d+$/.test(t));
      if (propios.length) await db.from("mkt_com_miembros").upsert(propios.map((t) => ({ grupo_id: g.id, tel: t, empresa_id: eid, alta_at: null, baja_at: null })), { onConflict: "grupo_id,tel", ignoreDuplicates: true });
      if (emisorOk) await db.from("mkt_com_grupos").update({ miembros: 2 }).eq("id", g.id);
    }
    await log(eid, "info", "grupos", `Grupo «${subject}» creado en «${c.nombre}»${emisorOk && e ? ` (lo creó ${n.datos?.nombre ?? n.herramienta}; envía ${e.datos?.nombre ?? e.herramienta})` : ""}.`, { grupo: g?.id, campana: cid });
    await dormir(3000 + Math.random() * 3000);
  }
  if (foto && creados.length) await masivo(eid, creados, { foto }).catch((e) => log(eid, "aviso", "grupos", `No se pudo poner la foto a los grupos nuevos (${e})`));
  return creados;
}

/** Cambios masivos (nombre, descripción, foto, abrir/cerrar chat) en varios grupos, con pausa entre uno y otro. */
async function masivo(eid: string, ids: string[], cambios: { nombre?: string; descripcion?: string; foto?: string; cerrar?: boolean; bloquear?: boolean }) {
  const s = await servidor(eid);
  const { data: gs } = await db.from("mkt_com_grupos").select("*").eq("empresa_id", eid).in("id", ids).order("orden");
  const foto = cambios.foto ? await urlFirmada(cambios.foto) : null;
  const cids = [...new Set((gs ?? []).map((g: any) => g.campana_id).filter(Boolean))];
  const { data: cs } = cids.length ? await db.from("mkt_com_campanas").select("id,nombre,hitos,variables").in("id", cids) : { data: [] };
  const varsC = new Map<string, Record<string, string>>(((cs ?? []) as any[]).map((c) => [c.id, varsDe(c)]));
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
        const subject = rellenar(cambios.nombre, varsC.get(g.campana_id) ?? {}).replaceAll("{n}", String(g.orden || i)).slice(0, 100);
        await evo(s, `/group/updateGroupSubject/${q}`, { subject }); upd.nombre = subject;
      }
      if (cambios.descripcion !== undefined && cambios.descripcion !== null) {
        const desc = rellenar(cambios.descripcion, varsC.get(g.campana_id) ?? {}).replaceAll("{n}", String(g.orden || i));
        await evo(s, `/group/updateGroupDescription/${q}`, { description: desc }); upd.descripcion = desc;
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

/** Envíos cuya hora ha llegado → una fila de cola por grupo (clave única envío:grupo, nunca se duplica).
 *  Los de una tanda (varios mensajes seguidos) se toman y se encolan juntos: grupo a grupo, todos sus mensajes en orden. */
async function expandir() {
  const ahora = new Date().toISOString();
  const { data: envs } = await db.from("mkt_com_envios").select("*").eq("estado", "programado").lte("programado_at", ahora).order("programado_at").order("created_at").limit(20);
  for (const e of envs ?? []) {
    // Se marca primero «enviando» (si otro proceso ya lo tomó, no se repite).
    const q = db.from("mkt_com_envios").update({ estado: "enviando" }).eq("estado", "programado");
    const { data: tomados } = await (e.tanda ? q.eq("tanda", e.tanda).lte("programado_at", ahora) : q.eq("id", e.id)).select("*");
    if (!tomados?.length) continue;
    const vs = [...tomados].sort((x: any, y: any) => (x.tanda_orden ?? 0) - (y.tanda_orden ?? 0));
    const a = await ajustes(e.empresa_id);
    const porMensaje: any[][] = [];
    for (const v of vs) {
      const filas: any[] = [];
      for (const cid of v.campanas ?? []) {
        const { data: c } = await db.from("mkt_com_campanas").select("id,nombre,hitos,variables,numero,estado").eq("id", cid).maybeSingle();
        if (!c || c.estado === "archivada") continue;
        let g = db.from("mkt_com_grupos").select("id,jid,numero").eq("campana_id", cid);
        if (v.grupos?.length) g = g.in("id", v.grupos);
        const { data: gs } = await g.order("orden");
        let texto = v.texto ? rellenar(String(v.texto), varsDe(c)) : null;
        if (texto) texto = await acortar(v.empresa_id, cid, v.id, texto, a.base_url);
        filas.push(...(gs ?? []).map((g: any) => ({
          empresa_id: v.empresa_id, envio_id: v.id, campana_id: cid, grupo_id: g.id, jid: g.jid, numero: g.numero ?? c.numero, clave: `${v.id}:${g.id}`, texto,
        })));
      }
      porMensaje.push(filas);
    }
    const cola = grupoAGrupo(porMensaje);
    if (cola.length) {
      const { error } = await db.from("mkt_com_cola").upsert(cola, { onConflict: "clave", ignoreDuplicates: true });
      if (error) await log(e.empresa_id, "error", "fallo", `No se pudo preparar el envío: ${error.message}`, { envio: e.id });
    }
    for (const [i, v] of vs.entries()) await db.from("mkt_com_envios").update({ total: porMensaje[i].length }).eq("id", v.id);
    if (!cola.length) {
      await db.from("mkt_com_envios").update({ estado: "con_fallos", terminado_at: new Date().toISOString() }).in("id", vs.map((v: any) => v.id));
      await log(e.empresa_id, "error", "fallo", "Un envío programado no tenía grupos a los que mandarse.", { envio: e.id });
    } else await log(e.empresa_id, "info", "envio", `Envío en marcha a ${porMensaje[0].length} grupos${vs.length > 1 ? ` (${vs.length} mensajes seguidos)` : ""}.`, { envio: e.id });
  }
}

/** Tamaño de un archivo y, si es OGG/Opus, su duración (lee solo el principio y el final). */
async function leerMedio(ruta: string): Promise<Medio> {
  const url = await urlFirmada(ruta);
  const trozo = async (rango: string) => {
    const r = await fetch(url, { headers: { range: `bytes=${rango}` }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { await r.body?.cancel(); throw new Error(`No se puede leer el archivo (${r.status})`); }
    return { b: new Uint8Array(await r.arrayBuffer()), total: Number(r.headers.get("content-range")?.split("/")[1]) };
  };
  const ini = await trozo("0-4095");
  const bytes = ini.total || ini.b.length;
  if (!leerOgg(ini.b, new Uint8Array()).opus) return { bytes, opus: false, segundos: null };
  return { bytes, ...leerOgg(ini.b, bytes > 4096 ? (await trozo(`${Math.max(0, bytes - 131072)}-${bytes - 1}`)).b : ini.b) };
}

/** Lo que necesita envio.ts para mandar y comprobar una fila de la cola. */
async function puerto(q: any, medios: Map<string, Medio>): Promise<Puerto> {
  let s: Servidor | null = null, n: Numero | null = null, fallo = "";
  try { s = await servidor(q.empresa_id); n = await numeroDe(q.empresa_id, q.numero); if (!n) fallo = "Sin número de WhatsApp"; } catch (e) { fallo = String((e as Error).message ?? e); }
  return {
    instancia: n ? inst(n) : "",
    evo: (ruta, cuerpo, ms) => { if (!s || !n) throw new ErrorEnvio(fallo, true); return evo(s, ruta, cuerpo, undefined, ms); },
    url: (ruta) => urlFirmada(ruta),
    medio: async (ruta) => { if (!medios.has(ruta)) medios.set(ruta, await leerMedio(ruta)); return medios.get(ruta)!; },
    conectado: async () => { const j = await evo(s!, `/instance/connectionState/${inst(n!)}`); return String(j?.instance?.state ?? j?.state ?? "") === "open"; },
    usados: async (jid, fila) => {
      const { data, error } = await db.from("mkt_com_cola").select("mid,mid_texto").eq("jid", jid).neq("id", fila).not("mid", "is", null).order("id", { ascending: false }).limit(500);
      if (error) throw new Error(error.message);
      return new Set((data ?? []).flatMap((x: any) => [x.mid, x.mid_texto]).filter(Boolean).map((x: string) => x.replace(/^wa:/, "")));
    },
    guardar: (c) => guardarCola(q, c),
    avisar: async (texto) => {
      const { data: g } = q.grupo_id ? await db.from("mkt_com_grupos").select("nombre").eq("id", q.grupo_id).maybeSingle() : { data: null };
      await log(q.empresa_id, "error", "fallo", `«${g?.nombre ?? q.jid}»: ${texto}`, { envio: q.envio_id, cola: q.id, grupo: q.grupo_id });
    },
    ahora: () => Date.now(),
  };
}
/** Guarda el resultado de un intento solo si la fila sigue siendo de ese intento. Un «enviado» que llega tarde vale siempre. */
async function guardarCola(q: any, c: Cambio) {
  const { data, error } = await db.from("mkt_com_cola").update(c).eq("id", q.id).eq("estado", "enviando").eq("tomado_at", q.tomado_at).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length && c.estado === "enviado") {
    await db.from("mkt_com_cola").update(c).eq("id", q.id).in("estado", ["pendiente", "enviando", "revisar", "fallido"]);
    await recontar(q.envio_id);
  }
}
/** Vuelve a contar enviados y fallidos de un envío que ya se había cerrado. */
async function recontar(envio: string) {
  await db.from("mkt_com_envios").update({ estado: "enviando", terminado_at: null }).eq("id", envio).in("estado", ["con_fallos", "enviado"]);
  await db.rpc("mkt_com_cerrar_envios");
}

/** Manda la cola con pausas aleatorias entre grupos, hasta ~100 s por llamada. Un audio o vídeo grande puede tardar más de lo que
 *  puede durar la petición del cron (150 s): sigue en segundo plano (la función vive hasta 400 s) y `sigue` avisa de que no se haga nada más. */
async function procesarCola(t0: number) {
  const ajs = new Map<string, Ajustes>();
  const medios = new Map<string, Medio>();
  let mandados = 0, fallos = 0;
  while (Date.now() - t0 < 95000) {
    const { data: q, error } = await db.rpc("mkt_com_tomar_envio");
    if (error) { console.error("com tomar", error.message); break; }
    if (!q?.id) break;
    if (!ajs.has(q.empresa_id)) ajs.set(q.empresa_id, await ajustes(q.empresa_id));
    const { data: v } = await db.from("mkt_com_envios").select("*").eq("id", q.envio_id).maybeSingle();
    const a = ajs.get(q.empresa_id)!;
    // Cancelado: no se manda más, pero si un intento anterior pudo salir se comprueba antes, para enseñar lo que pasó de verdad.
    if (!v || (v.estado === "cancelado" && !q.comprobar)) { await db.from("mkt_com_cola").update({ estado: "cancelado" }).eq("id", q.id); continue; }
    const p = await puerto(q, medios);
    const trabajo = procesarFila(p, q as Fila, v, () => t0 + 380000 - Date.now())
      .catch((e) => { console.error("com fila", q.id, e); return "comprobar" as const; }) // la fila se queda bloqueada y, al caducar, se comprueba
      .then(async (r) => { await db.rpc("mkt_com_cerrar_envios"); return r; });
    (globalThis as any).EdgeRuntime?.waitUntil?.(trabajo);
    const r = await Promise.race([trabajo, dormir(Math.max(1000, t0 + 130000 - Date.now())).then(() => "sigue" as const)]);
    if (r === "sigue") return { mandados, fallos, sigue: true };
    if (r === "enviado") mandados++; else fallos++;
    if (q.comprobar) continue; // solo se ha mirado: no hace falta pausa
    // Pausa aleatoria antes del siguiente grupo (anti-bloqueo). Entre mensajes de una tanda en el mismo grupo, solo unos segundos.
    const seguida = r === "enviado" && v.tanda && (await db.from("mkt_com_envios").select("id", { count: "exact", head: true })
      .eq("tanda", v.tanda).gt("tanda_orden", v.tanda_orden).eq("estado", "enviando")).count;
    const min = seguida ? 2 : Math.max(1, Number(a.pausa_min) || 5), max = seguida ? 4 : Math.max(min, Number(a.pausa_max) || 15);
    const pausa = (min + Math.random() * (max - min)) * 1000;
    if (Date.now() - t0 + pausa > 95000) break;
    await dormir(pausa);
  }
  await db.rpc("mkt_com_cerrar_envios");
  return { mandados, fallos, sigue: false };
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
  const { data: gs } = await db.from("mkt_com_grupos").select("id,jid,numero,miembros").eq("empresa_id", eid).not("campana_id", "is", null).eq("fuera", false);
  let cambios = 0;
  const ns = await numeros(eid);
  // Nuestros propios números (el que crea, el que envía…) no cuentan como entradas ni salidas.
  const propios = new Set<string>();
  for (const x of ns) { const t = await propioTel(s, eid, x).catch(() => ""); if (t) propios.add(t); }
  for (const n of ns) {
    const mios = (gs ?? []).filter((g: any) => g.numero === n.herramienta);
    if (!mios.length) continue;
    const yo = await propioTel(s, eid, n);
    for (const g of mios.slice(0, 80)) {
      const r: any = await infoGrupo(s, n, g.jid).catch(() => null);
      if (!r) continue;
      const tels = new Set(((r.participants ?? []) as any[]).map(telDe).filter((t) => t && t !== yo && !propios.has(t)));
      const { data: act } = await db.from("mkt_com_miembros").select("tel").eq("grupo_id", g.id).is("baja_at", null);
      const guardados = new Set<string>((act ?? []).map((m: any) => String(m.tel)).filter((t) => !propios.has(t)));
      const altas = [...tels].filter((t) => !guardados.has(t));
      const bajas = [...guardados].filter((t) => !tels.has(t));
      if (altas.length) await db.rpc("mkt_com_participantes", { eid, p_jid: g.jid, accion: "add", tels: altas, cuando: new Date().toISOString(), aproximado: true });
      if (bajas.length) await db.rpc("mkt_com_participantes", { eid, p_jid: g.jid, accion: "remove", tels: bajas, cuando: new Date().toISOString(), aproximado: true });
      cambios += altas.length + bajas.length;
      await db.from("mkt_com_grupos").update(datosGrupo(r, yo)).eq("id", g.id);
    }
  }
  await db.from("mkt_com_ajustes").update({ reconciliar_at: new Date().toISOString() }).eq("empresa_id", eid);
  return cambios;
}

// ─────────────────────────────── automatizaciones de cada campaña (las de entrar/salir van en SQL)

type Regla = { id: string; cuando: string; accion: string; valor?: string; at?: string; activa?: boolean; hecho_at?: string | null;
  margen?: number; descripcion?: string; cerrar?: boolean; bloquear?: boolean; foto?: string;
  via?: "cola" | "api"; numero?: string; por_hora?: number; por_dia?: number; horario?: boolean; plantilla?: string };

// ─────────────────────────────── secuencia de cada campaña (pasos anclados a sus fechas clave)

type Accion = { tipo: string; valor?: string; numero?: string; envio?: { tipo?: string; texto?: string; media_ruta?: string | null; mime?: string | null };
  ruta?: string; destino?: string; dias?: number; nombre?: string; descripcion?: string; crear_grupos?: boolean };

async function ejecutarPasos(t0: number) {
  const { data: tocan } = await db.rpc("mkt_com_pasos_tocan");
  let hechos = 0;
  for (const t of (tocan ?? []) as { campana_id: string; empresa_id: string; paso: any; n: number; at: string }[]) {
    if (Date.now() - t0 > 60000) break;
    // Se apunta antes de hacerlo (unique): si otro proceso ya lo tomó, no se repite.
    const { data: ok } = await db.from("mkt_com_pasos").insert({ empresa_id: t.empresa_id, campana_id: t.campana_id, paso_id: String(t.paso.id), n: t.n, at: t.at, estado: "enmarcha" }).select("id");
    if (!ok?.length) continue;
    const pid = ok[0].id;
    const { data: c } = await db.from("mkt_com_campanas").select("*").eq("id", t.campana_id).single();
    const nombrePaso = t.paso.nombre || "Paso de la secuencia";
    const errores: string[] = [];
    // Los mensajes del paso salen seguidos y en su orden: se programan todos de una vez, al llegar al primero.
    const mensajesPaso = ((t.paso.acciones ?? []) as Accion[]).filter((a) => a.tipo === "mensaje" && (a.envio?.texto?.trim() || a.envio?.media_ruta));
    const tanda = mensajesPaso.length > 1 ? crypto.randomUUID() : null;
    let destinoSiguiente: string | null = (c?.auto?.siguiente_id as string) ?? null;
    for (const a of ((t.paso.acciones ?? []) as Accion[])) {
      try {
        const { data: gs } = await db.from("mkt_com_grupos").select("id").eq("campana_id", t.campana_id).eq("fuera", false);
        const ids = (gs ?? []).map((g: any) => g.id);
        if (a.tipo === "mensaje") {
          if (a !== mensajesPaso[0]) continue;
          const { error } = await db.from("mkt_com_envios").insert(mensajesPaso.map(({ envio: v }, i) => ({ empresa_id: t.empresa_id, campanas: [t.campana_id], tipo: v!.tipo || "texto", texto: v!.texto?.trim() || null,
            media_ruta: v!.media_ruta ?? null, mime: v!.mime ?? null, programado_at: new Date().toISOString(), motivo: "secuencia", estado: "programado", ...(tanda ? { tanda, tanda_orden: i } : {}) })));
          if (error) throw new Error(error.message);
        } else if (["descripcion", "foto", "nombre", "cerrar", "abrir"].includes(a.tipo)) {
          if (!ids.length) continue;
          const cambios: Record<string, any> = a.tipo === "cerrar" ? { cerrar: true } : a.tipo === "abrir" ? { cerrar: false }
            : a.tipo === "nombre" ? { nombre: a.valor } : a.tipo === "descripcion" ? { descripcion: a.valor ?? "" } : { foto: a.ruta };
          if ((a.tipo === "nombre" && !a.valor?.trim()) || (a.tipo === "foto" && !a.ruta)) continue;
          const r = await masivo(t.empresa_id, ids, cambios);
          const mal = r.filter((x) => !x.ok);
          if (mal.length) errores.push(`${a.tipo}: ${mal.length} grupos con error (${mal[0].error})`);
        } else if (a.tipo === "crear_grupo") {
          await crearGrupos(t.empresa_id, t.campana_id, { nombre: a.valor?.trim() || undefined, descripcion: a.descripcion?.trim() ? a.descripcion : undefined });
        } else if (a.tipo === "siguiente") {
          const { data: nid, error } = await db.rpc("mkt_com_duplicar_int", { cid: t.campana_id, dias: Number(a.dias) || 7, nuevo_nombre: a.nombre?.trim() || null });
          if (error) throw new Error(error.message);
          destinoSiguiente = String(nid);
          if (a.crear_grupos !== false) await crearGrupos(t.empresa_id, destinoSiguiente)
            .catch((e) => errores.push(`crear grupo en la siguiente: ${(e as Error).message ?? e}`));
        } else if (a.tipo === "mover") {
          const destino = a.destino === "siguiente" ? destinoSiguiente : a.destino;
          if (!destino) throw new Error("No hay campaña de destino (¿falta el paso «crear la siguiente campaña»?)");
          if (!ids.length) continue;
          const { error } = a.numero
            ? await db.rpc("mkt_com_mover_emisor_int", { eid: t.empresa_id, origen: t.campana_id, grupos: ids, destino, emisor: a.numero })
            : await db.rpc("mkt_com_mover_int", { eid: t.empresa_id, grupos: ids, destino, congelar: true, trans: {}, uid: null });
          if (error) throw new Error(error.message);
        }
      } catch (e) { errores.push(`${a.tipo}: ${(e as Error).message ?? e}`); }
    }
    await db.from("mkt_com_pasos").update({ estado: errores.length ? "error" : "hecho", error: errores.join(" · ").slice(0, 900) || null, hecho_at: new Date().toISOString() }).eq("id", pid);
    await log(t.empresa_id, errores.length ? "aviso" : "info", "secuencia", `«${c?.nombre ?? ""}» · ${nombrePaso}${t.n ? ` (repetición ${t.n + 1})` : ""}: ${errores.length ? errores.join(" · ") : "hecho"}.`, { campana: t.campana_id, paso: t.paso.id, n: t.n });
    hechos++;
  }
  return hechos;
}

// ─────────────────────────────── privados al entrar (cola de seguridad o API oficial)

/** Hora en Madrid (0-23). */
const horaMadrid = (d = new Date()) => Number(new Intl.DateTimeFormat("es-ES", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Madrid" }).format(d));

async function enviarPrivado(eid: string, n: { herramienta: string; secreto: string; datos: Record<string, any> }, tel: string, texto: string, plantilla: string | undefined, clave: string) {
  const d = n.datos ?? {};
  if (d.modo === "api") {
    const r = await avisoOficial(db, { eid, numero: n.herramienta, tel, origen: "comunidades", texto, plantilla, clave });
    if (!r.ok) throw Object.assign(new Error(r.error), { definitivo: true });
    return;
  }
  const s = await servidor(eid);
  await evo(s, `/message/sendText/${encodeURIComponent(String(d.instancia))}`, { number: tel, text: texto, delay: 1200 + Math.floor(Math.random() * 2500) });
}

/** Mientras dura este rato, un privado «enviando» es de quien lo tomó; después se mira si llegó. */
const TURNO_PRIVADO = 10 * 60000;
const textoPrivado = async (p: any, c: any, r: Regla) => {
  let nombre = "";
  if (p.persona_id) { const { data: per } = await db.from("mkt_personas").select("nombre").eq("id", p.persona_id).maybeSingle(); nombre = String(per?.nombre ?? "").split(" ")[0]; }
  return rellenar(String(r.valor ?? ""), varsDe(c)).replace(/\{\s*nombre\s*\}/gi, nombre).replace(/\{\s*campa(ñ|n)a\s*\}/gi, c.nombre).replace(/ {2,}/g, " ").replace(/ ([,.!?])/g, "$1").trim();
};
/** Privados que se quedaron sin respuesta clara: si están en WhatsApp quedan como enviados; si no, no se repiten solos y se avisa. */
async function comprobarPrivados() {
  const { data: ps } = await db.from("mkt_com_privados").select("*").eq("estado", "enviando").lte("proximo_at", new Date().toISOString()).order("proximo_at").limit(20);
  for (const p of (ps ?? []) as any[]) {
    const { data: c } = await db.from("mkt_com_campanas").select("id,nombre,auto,hitos,variables").eq("id", p.campana_id).maybeSingle();
    const r = ((c?.auto?.reglas ?? []) as Regla[]).find((x) => x.id === p.regla_id);
    const n = p.via === "cola" ? (await numeros(p.empresa_id)).find((x) => x.herramienta === p.numero) : null;
    let en: { r: string; at?: number } = { r: "error" };
    if (c && r && n) {
      try {
        const s = await servidor(p.empresa_id), desde = Date.parse(p.proximo_at) - TURNO_PRIVADO - 30000;
        const rs = await mensajes({ instancia: inst(n), ahora: () => Date.now(), evo: (ruta, cuerpo, ms) => evo(s, ruta, cuerpo, undefined, ms) }, { key: { fromMe: true } }, desde, 5);
        if (rs) en = buscarPrivado(rs, { tel: p.tel, texto: await textoPrivado(p, c, r), desde });
      } catch (e) { console.error("com privado comprobar", p.id, e); }
    }
    const llego = en.r === "si";
    const { data: ok } = await db.from("mkt_com_privados").update(llego ? { estado: "enviado", enviado_at: new Date(en.at!).toISOString(), error: null }
      : { estado: "fallido", error: "No se sabe si llegó: no se repite solo, para no duplicarlo" }).eq("id", p.id).eq("estado", "enviando").select("id");
    if (ok?.length && !llego) await log(p.empresa_id, "aviso", "privado", `«${c?.nombre ?? ""}»: no se sabe si llegó un privado de bienvenida (termina en ${String(p.tel).slice(-4)}). No se repite solo: míralo en WhatsApp.`, { campana: p.campana_id, privado: p.id });
  }
}

/** Manda los privados pendientes. Por la cola de seguridad: como mucho 1 por número y minuto, con tope por hora y por día,
 *  solo de 9 a 21 h (Madrid) y caducan a las 24 h sin mandarse. Por la API oficial: hasta 20 por minuto. */
async function procesarPrivados(t0: number) {
  await comprobarPrivados();
  const { data: pend } = await db.from("mkt_com_privados").select("*").eq("estado", "pendiente").lte("proximo_at", new Date().toISOString()).order("proximo_at").limit(100);
  if (!pend?.length) return 0;
  const usados = new Map<string, number>(); // envíos de este minuto por número
  let hechos = 0;
  const camps = new Map<string, any>();
  const creds = new Map<string, any[]>();
  for (const p of pend as any[]) {
    if (Date.now() - t0 > 125000) break;
    const pospone = (min: number, error?: string) => db.from("mkt_com_privados").update({ proximo_at: new Date(Date.now() + min * 60000).toISOString(), error: error ?? null }).eq("id", p.id);
    if (Date.parse(p.at) < Date.now() - 24 * 3600000) { await db.from("mkt_com_privados").update({ estado: "omitido", error: "Caducado: no hubo hueco en 24 h" }).eq("id", p.id); continue; }
    if (!camps.has(p.campana_id)) camps.set(p.campana_id, (await db.from("mkt_com_campanas").select("id,nombre,numero,estado,auto,hitos,variables").eq("id", p.campana_id).maybeSingle()).data);
    const c = camps.get(p.campana_id);
    const r = ((c?.auto?.reglas ?? []) as Regla[]).find((x) => x.id === p.regla_id);
    if (!c || c.estado === "archivada" || !r || r.activa === false || r.accion !== "privado") { await db.from("mkt_com_privados").update({ estado: "cancelado", error: "La automatización ya no está activa" }).eq("id", p.id); continue; }
    if (!creds.has(p.empresa_id)) creds.set(p.empresa_id, ((await db.from("mkt_credenciales").select("herramienta,secreto,datos").eq("empresa_id", p.empresa_id).like("herramienta", "wa\\_%")).data ?? []));
    const ns = creds.get(p.empresa_id)!;
    const api = p.via === "api";
    const n = ns.find((x: any) => x.herramienta === (p.numero || r.numero) && (api ? x.datos?.modo === "api" : x.datos?.modo === "evo"))
      ?? (api ? null : // un número oficial no se elige solo
        ns.find((x: any) => x.herramienta === c.numero && x.datos?.modo === "evo") ?? ns.find((x: any) => x.datos?.modo === "evo" && x.datos?.principal) ?? ns.find((x: any) => x.datos?.modo === "evo"));
    if (!n) {
      const error = api ? "Nadie ha elegido el número oficial (o ya no está conectado). Elígelo en la automatización de la campaña" : "No hay número conectado por QR";
      await db.from("mkt_com_privados").update({ estado: "fallido", error }).eq("id", p.id);
      if (api) await log(p.empresa_id, "aviso", "privado", `«${c.nombre}»: no se ha mandado un privado de bienvenida. ${error}`, { campana: c.id, privado: p.id });
      continue;
    }
    if (!api) {
      if (r.horario !== false) { const h = horaMadrid(); if (h < 9 || h >= 21) { await pospone(30); continue; } }
      if ((usados.get(n.herramienta) ?? 0) >= 1) continue;
      const hace = (ms: number) => new Date(Date.now() - ms).toISOString();
      const { count: h1 } = await db.from("mkt_com_privados").select("id", { count: "exact", head: true }).eq("numero", n.herramienta).eq("estado", "enviado").gte("enviado_at", hace(3600000));
      const { count: d1 } = await db.from("mkt_com_privados").select("id", { count: "exact", head: true }).eq("numero", n.herramienta).eq("estado", "enviado").gte("enviado_at", hace(86400000));
      if ((h1 ?? 0) >= Math.min(r.por_hora ?? 20, 60)) { await pospone(10); continue; }
      if ((d1 ?? 0) >= Math.min(r.por_dia ?? 100, 300)) { await pospone(60); continue; }
    } else if ((usados.get(n.herramienta) ?? 0) >= 20) continue;
    usados.set(n.herramienta, (usados.get(n.herramienta) ?? 0) + 1);
    // Se toma (si otro proceso ya lo tomó, no se repite).
    const { data: tomado } = await db.from("mkt_com_privados").update({ estado: "enviando", numero: n.herramienta, intentos: p.intentos + 1, proximo_at: new Date(Date.now() + TURNO_PRIVADO).toISOString() }).eq("id", p.id).eq("estado", "pendiente").select("id");
    if (!tomado?.length) continue;
    const texto = await textoPrivado(p, c, r);
    try {
      await enviarPrivado(p.empresa_id, n, p.tel, texto, r.plantilla, `com:${p.id}`);
      await db.from("mkt_com_privados").update({ estado: "enviado", enviado_at: new Date().toISOString(), error: null }).eq("id", p.id);
      hechos++;
    } catch (e) {
      const err = String((e as Error).message ?? e).slice(0, 300);
      // Sin respuesta clara: se queda «enviando» y, pasado el turno, comprobarPrivados mira si llegó. Nunca se repite a ciegas.
      if (!api && e instanceof ErrorEnvio && !e.claro) { await db.from("mkt_com_privados").update({ error: `${err} · comprobando si llegó` }).eq("id", p.id); continue; }
      // La API oficial ha dicho que no, o no se sabe si salió: no se reintenta solo.
      if (p.intentos + 1 >= 3 || (e as { definitivo?: boolean }).definitivo) {
        await db.from("mkt_com_privados").update({ estado: "fallido", error: err }).eq("id", p.id);
        await log(p.empresa_id, "aviso", "privado", `«${c.nombre}»: no se pudo mandar un privado de bienvenida: ${err}`, { campana: c.id, privado: p.id });
      } else await db.from("mkt_com_privados").update({ estado: "pendiente", error: err, proximo_at: new Date(Date.now() + 5 * 60000 * (p.intentos + 1)).toISOString() }).eq("id", p.id);
    }
  }
  return hechos;
}

// ─────────────────────────────── mensajes al entrar en un grupo: bienvenida → si contesta, respuesta; si no, repesca (API oficial)

/** Manda lo que toca, de uno en uno. SQL da cada persona una sola vez y la clave fija impide que un mensaje salga dos veces. */
async function procesarFlujos(t0: number) {
  let hechos = 0;
  while (Date.now() - t0 < 100000) {
    const { data: x, error } = await db.rpc("mkt_com_flujo_tomar");
    if (error) { console.error("com flujo tomar", error.message); break; }
    if (!x?.p) break;
    const p = x.p as FilaFlujo & { empresa_id: string; campana_id: string; tel: string; numero: string; persona_id: string | null }, f = x.regla as Flujo;
    const guardar = async (c: Record<string, unknown>) => {
      const { error } = await db.from("mkt_com_flujo_personas").update(c).eq("id", p.id).eq("estado", "enviando");
      if (error) throw new Error(error.message);
    };
    const avisar = async (texto: string) => {
      const { data: ya } = await db.from("mkt_com_log").select("id").eq("empresa_id", p.empresa_id).eq("tipo", "flujo").eq("datos->>regla", f.id).gte("at", new Date(Date.now() - 3600000).toISOString()).limit(1);
      if (!ya?.length) await log(p.empresa_id, "aviso", "flujo", `«${x.campana?.nombre ?? ""}» · mensajes al entrar: ${texto}`, { campana: p.campana_id, regla: f.id, persona: p.id });
    };
    try {
      const m = mensajeDe(f, p);
      if (!m) { await guardar(p.fase === "repesca" ? { estado: "activo", proximo_at: null } : { estado: "terminado" }); continue; } // lo han quitado mientras esperaba
      const vars = varsDe(x.campana), nombre = nombrePila(x.nombre), clave = claveFlujo(p, m);
      let contenido: Contenido;
      try {
        const archivo = m.ruta ? { url: await urlFirmada(m.ruta), mime: m.mime || "application/octet-stream", nombre: m.archivo || "archivo",
          adjunto: `st:${m.ruta}|${(m.mime || "").split(";")[0]}|${String(m.archivo || "").replace(/\|/g, " ")}` } : null;
        contenido = m.tipo === "plantilla"
          ? { tipo: "plantilla", nombre: m.plantilla ?? "", idioma: m.idioma || "es", valores: (m.valores ?? []).map((v) => textoFlujo(v, vars, nombre, f.sin_nombre?.trim() || "😊")), media: archivo }
          : archivo ? { tipo: "media", ...archivo, texto: textoFlujo(m.texto ?? "", vars, nombre), voz: archivo.mime.startsWith("audio/ogg") }
          : { tipo: "texto", texto: textoFlujo(m.texto ?? "", vars, nombre) };
      } catch (e) { await guardar(trasFallo(p, "servidor", String((e as Error).message ?? e), Date.now())); continue; }
      const r = await enviarOficial(db, { eid: p.empresa_id, numero: p.numero, tel: p.tel, origen: "comunidades", persona: p.persona_id, contenido, clave });
      if (r.ok || r.codigo === "revisar") { // «revisar»: no se sabe si salió. No se repite; se sigue esperando su respuesta.
        await guardar(trasEnviar(f, p, clave, Date.now()));
        if (!r.ok) await avisar(`no se sabe si salió un mensaje (termina en ${p.tel.slice(-4)}). No se repite solo: míralo en Conversaciones.`);
        hechos++;
      } else {
        const c = trasFallo(p, r.codigo ?? "", r.error ?? "No se ha enviado", Date.now());
        await guardar(c);
        if (c.estado === "fallido") await avisar(`no ha salido un mensaje. ${r.error ?? ""}`);
      }
    } catch (e) { console.error("com flujo", p.id, e); } // se queda «enviando»: a los 10 min se vuelve a mirar con la misma clave
  }
  return hechos;
}

/** Cuántos grupos faltan para tener el que se está llenando + los de reserva (grupos con enlace, dentro y sin llenar). */
async function faltanReserva(cid: string) {
  const { data: c } = await db.from("mkt_com_campanas").select("id,empresa_id,tope,auto").eq("id", cid).single();
  if (!c) return 0;
  const a = await ajustes(c.empresa_id);
  const tope = c.tope ?? a.tope ?? 850;
  const { count } = await db.from("mkt_com_grupos").select("id", { count: "exact", head: true }).eq("campana_id", cid).eq("fuera", false).not("invitacion", "is", null).lt("miembros", tope);
  const reserva = Math.min(10, Math.max(0, Number(cfgGrupo(c).reserva ?? 2)));
  return Math.max(0, 1 + reserva - (count ?? 0));
}

async function automatizaciones() {
  // Reglas con fecha: cerrar/abrir el chat, cambiar nombre, descripción o foto de todos los grupos de la campaña.
  const { data: fechas } = await db.rpc("mkt_com_reglas_fecha");
  for (const f of (fechas ?? []) as { campana_id: string; regla: Regla }[]) {
    const { data: c } = await db.from("mkt_com_campanas").select("id,empresa_id,nombre,auto").eq("id", f.campana_id).single();
    if (!c) continue;
    const reglas = ((c.auto?.reglas ?? []) as Regla[]).map((r) => r.id === f.regla.id ? { ...r, hecho_at: new Date().toISOString() } : r);
    // Primero se marca como hecha (si algo falla no se repite en bucle; queda en el registro).
    await db.from("mkt_com_campanas").update({ auto: { ...c.auto, reglas } }).eq("id", c.id);
    const { data: gs } = await db.from("mkt_com_grupos").select("id").eq("campana_id", c.id).eq("fuera", false);
    const ids = (gs ?? []).map((g: any) => g.id);
    if (!ids.length) continue;
    const r = f.regla, cambios: Record<string, any> = {};
    if (r.accion === "cerrar") cambios.cerrar = true;
    else if (r.accion === "abrir") cambios.cerrar = false;
    else if (r.accion === "nombre" && r.valor?.trim()) cambios.nombre = r.valor;
    else if (r.accion === "descripcion") cambios.descripcion = r.valor ?? "";
    else if (r.accion === "foto" && r.foto) cambios.foto = r.foto;
    else continue;
    await log(c.empresa_id, "info", "auto", `«${c.nombre}»: automatización programada en marcha (${r.accion}).`, { campana: c.id, regla: r.id });
    await masivo(c.empresa_id, ids, cambios).catch((e) => log(c.empresa_id, "error", "auto", `«${c.nombre}»: la automatización falló: ${e}`, { campana: c.id, regla: r.id }));
  }
  // Grupo lleno → crear uno nuevo (copiando nombre con {n}, descripción y ajustes de la regla).
  const { data: llenas } = await db.rpc("mkt_com_necesitan_grupo");
  for (const x of (llenas ?? []) as any[]) {
    const cid = typeof x === "string" ? x : x.mkt_com_necesitan_grupo ?? x.id;
    const { data: c } = await db.from("mkt_com_campanas").select("id,empresa_id,nombre,auto").eq("id", cid).single();
    if (!c) continue;
    await db.from("mkt_com_campanas").update({ auto: { ...c.auto, auto_grupo_at: new Date().toISOString() } }).eq("id", c.id);
    const r = ((c.auto?.reglas ?? []) as Regla[]).find((y) => y.cuando === "lleno" && y.accion === "crear_grupo" && y.activa !== false);
    const falta = cfgGrupo(c).auto_crear ? await faltanReserva(c.id) : 0;
    if (!r && !falta) continue;
    try {
      await crearGrupos(c.empresa_id, c.id, falta ? { cantidad: Math.min(falta, 5) }
        : { nombre: r!.valor?.trim() || undefined, descripcion: r!.descripcion?.trim() ? r!.descripcion : undefined, cerrar: r!.cerrar, bloquear: r!.bloquear, foto: r!.foto || undefined });
      await log(c.empresa_id, "info", "auto", `«${c.nombre}»: los grupos se estaban llenando y se ha creado uno nuevo automáticamente.`, { campana: c.id });
    } catch (e) {
      await log(c.empresa_id, "error", "auto", `«${c.nombre}»: no se pudo crear el grupo nuevo automáticamente: ${(e as Error).message ?? e}`, { campana: c.id });
    }
  }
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

// ─────────────────────────────── eventos a Meta (entradas en grupos de campañas con ⚙ Ajustes › Meta)
async function tokenPixel(eid: string, pixel: string): Promise<string | null> {
  const { data } = await db.from("mkt_credenciales").select("herramienta,secreto").eq("empresa_id", eid).in("herramienta", [`pixel_${pixel}`, "meta"]);
  return (data ?? []).find((x: any) => x.herramienta === `pixel_${pixel}`)?.secreto ?? (data ?? []).find((x: any) => x.herramienta === "meta")?.secreto ?? null;
}

async function enviarEventosMeta(t0: number): Promise<number> {
  // IP, fbc y fbp de los clics que no acabaron en evento (no entraron, o por un enlace que no cuenta): fuera a los 3 días.
  await db.from("mkt_com_clics").update({ meta: null }).not("meta", "is", null).lt("at", new Date(Date.now() - 3 * 86400000).toISOString());
  const { data: evs } = await db.from("mkt_com_eventos").select("id,empresa_id,campana_id,tel,at,persona_id,clic_id")
    .eq("meta_estado", "pendiente").order("id").limit(100);
  if (!evs?.length) return 0;
  const camps = new Map<string, any>();
  let n = 0;
  for (const ev of evs as any[]) {
    if (Date.now() - t0 > 110000) break;
    const marcar = (estado: string, error?: string) => db.from("mkt_com_eventos").update({ meta_estado: estado, meta_at: new Date().toISOString(), meta_error: error ?? null }).eq("id", ev.id);
    if (!camps.has(ev.campana_id)) {
      const { data: c } = await db.from("mkt_com_campanas").select("id,slug,auto").eq("id", ev.campana_id).maybeSingle();
      camps.set(ev.campana_id, c);
    }
    const c = camps.get(ev.campana_id);
    const cfg = cfgMeta(c?.auto);
    const pixel = String(cfg.pixel_id ?? "").replace(/\D/g, "");
    if (!c || !cfg.activo || !pixel) { await marcar("error", "La campaña ya no manda eventos a Meta"); continue; }
    if (Date.now() - Date.parse(ev.at) > 6.9 * 86400000) { await marcar("error", "Más de 7 días: Meta ya no lo acepta"); continue; }
    const token = await tokenPixel(ev.empresa_id, pixel);
    if (!token) { await marcar("error", "Falta el token del píxel (Calendarios › Enviar a píxeles) o conectar Meta"); continue; }
    const { data: k } = ev.clic_id ? await db.from("mkt_com_clics").select("ua,meta").eq("id", ev.clic_id).maybeSingle() : { data: null };
    const { data: pe } = ev.persona_id ? await db.from("mkt_personas").select("nombre,email").eq("id", ev.persona_id).maybeSingle() : { data: null };
    const e = await eventoMeta(cfg, { id: ev.id, tel: ev.tel, at: ev.at, persona_id: ev.persona_id, slug: c.slug }, k ? { ...(k.meta ?? {}), ua: k.ua } : null, pe);
    if (!e) { await marcar("sin_datos", "WhatsApp no dio el teléfono y no hay datos del clic"); continue; }
    const err = await mandarMeta(pixel, token, [e], cfg.test_code);
    await marcar(err ? "error" : "ok", err ?? undefined);
    if (!err) {
      n++;
      // Los datos del clic (IP, fbc, fbp) solo hacían falta para esto.
      if (ev.clic_id) await db.from("mkt_com_clics").update({ meta: null }).eq("id", ev.clic_id);
    } else console.error("com meta", ev.id, err);
  }
  return n;
}

async function tick() {
  const t0 = Date.now();
  await ejecutarPasos(t0).catch((e) => console.error("com pasos", e));
  await expandir();
  const r = await procesarCola(t0);
  if (r.sigue) return r;
  const { data: emps } = await db.from("mkt_com_ajustes").select("*");
  await automatizaciones().catch((e) => console.error("com auto", e));
  const privados = await procesarPrivados(t0).catch((e) => { console.error("com privados", e); return 0; });
  const meta = await enviarEventosMeta(t0).catch((e) => { console.error("com meta", e); return 0; });
  for (const a of (emps ?? []) as Ajustes[]) {
    try {
      if (!a.salud_at || Date.now() - Date.parse(a.salud_at) > 4.5 * 60000) await comprobarNumeros(a.empresa_id);
      if ((!a.reconciliar_at || Date.now() - Date.parse(a.reconciliar_at) > 9.5 * 60000) && Date.now() - t0 < 100000) await reconciliar(a.empresa_id);
      // Lista de grupos de cada número conectado (cada hora) y datos de los grupos que faltan por leer.
      const s = await servidor(a.empresa_id).catch(() => null);
      const { data: est } = await db.from("mkt_com_numeros").select("numero,estado,grupos_at").eq("empresa_id", a.empresa_id);
      for (const n of s ? await numeros(a.empresa_id) : []) {
        if (Date.now() - t0 > 115000) break;
        const e: any = (est ?? []).find((x: any) => x.numero === n.herramienta);
        if (e?.estado !== "conectado") continue;
        const hasta = Math.min(t0 + 125000, Date.now() + 45000);
        if (!e.grupos_at || Date.now() - Date.parse(e.grupos_at) > 59 * 60000) await sincronizar(a.empresa_id, n, s!, hasta);
        else await completarGrupos(a.empresa_id, n, s!, hasta);
      }
    } catch (e) { console.error("com tick", a.empresa_id, e); }
    await notificar(a.empresa_id, a.alerta_webhook).catch(() => {});
  }
  return { ...r, privados, meta };
}

// ─────────────────────────────── entrada

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion") ?? "";
  const body = await req.json().catch(() => ({}));
  const eid = String(body.empresa ?? "");
  try {
    if (accion === "tick" || accion === "flujos") {
      const { data: k } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!k?.valor || req.headers.get("x-sync-key") !== k.valor) return json({ error: "No autorizado" }, 401);
      return json(accion === "flujos" ? { flujos: await procesarFlujos(Date.now()) } : await tick());
    }
    if (accion === "probar_flujo") {
      await miembro(req, eid, "editar");
      const { error } = await db.rpc("mkt_com_flujo_probar", { eid, cid: String(body.campana ?? ""), rid: String(body.regla ?? ""), p_tel: String(body.tel ?? "").replace(/\D/g, "") });
      if (error) throw new Error(error.message);
      const t = procesarFlujos(Date.now()).catch((e) => console.error("com probar flujo", e));
      (globalThis as any).EdgeRuntime?.waitUntil?.(t); // el primer mensaje sale ya; los demás, con el repaso de cada minuto
      return json({ ok: true });
    }
    if (accion === "probar_meta") {
      await miembro(req, eid, "editar");
      const { data: c } = await db.from("mkt_com_campanas").select("id,slug,auto").eq("id", String(body.campana ?? "")).eq("empresa_id", eid).maybeSingle();
      if (!c) throw new Error("No encuentro la campaña");
      const cfg = cfgMeta(c.auto);
      const pixel = String(cfg.pixel_id ?? "").replace(/\D/g, "");
      if (!pixel) throw new Error("Pon el id del píxel y guarda");
      if (!cfg.test_code?.trim()) throw new Error("Pon el código de prueba (Administrador de eventos › Probar eventos) y guarda, para que no cuente como una entrada real");
      const token = await tokenPixel(eid, pixel);
      if (!token) throw new Error("Falta el token de ese píxel: guárdalo en un calendario (Enviar a píxeles) o conecta Meta en Conexiones");
      const e = await eventoMeta(cfg, { id: Date.now(), tel: "34600000000", at: new Date().toISOString(), persona_id: null, slug: c.slug },
        { ua: req.headers.get("user-agent") ?? "Mozilla/5.0", ip: (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || undefined }, null);
      const err = await mandarMeta(pixel, token, [{ ...e!, event_id: `com_prueba_${Date.now()}` }], cfg.test_code);
      if (err) throw new Error(err);
      return json({ ok: true });
    }
    if (accion === "estado") {
      await miembro(req, eid);
      await ajustes(eid);
      return json({ numeros: await comprobarNumeros(eid) });
    }
    if (accion === "numeros") {
      // Todos los números de WhatsApp (QR del servidor propio y API oficial), para elegir por cuál salen los privados.
      await miembro(req, eid);
      const { data } = await db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%");
      return json({ numeros: (data ?? []).map((n: any) => ({ numero: n.herramienta, nombre: n.datos?.nombre ?? n.herramienta, modo: n.datos?.modo ?? "", plantilla: n.datos?.plantilla ?? "" })) });
    }
    if (accion === "sincronizar") {
      await miembro(req, eid, "editar");
      const s = await servidor(eid);
      const ns = (await numeros(eid)).filter((n) => !body.numero || n.herramienta === body.numero);
      if (!ns.length) throw new Error("No hay números de WhatsApp en el servidor propio: añádelo en Configuración › Conexiones › WhatsApp");
      // Hasta ~40 s esperando; lo que falte por leer lo sigue el repaso de cada minuto.
      const hasta = Date.now() + 40000;
      const r = { grupos: 0, nuevos: 0, pendientes: 0 };
      const errores: string[] = [];
      const { data: est } = await db.from("mkt_com_numeros").select("numero,estado").eq("empresa_id", eid);
      for (const n of ns) {
        if ((est ?? []).find((x: any) => x.numero === n.herramienta)?.estado === "desconectado") { errores.push(`${n.datos.nombre ?? n.herramienta} está desconectado (reconéctalo con el QR)`); continue; }
        try { const x = await sincronizar(eid, n, s, hasta); r.grupos += x.grupos; r.nuevos += x.nuevos; r.pendientes += x.pendientes; }
        catch (e) { errores.push(`${n.datos.nombre ?? n.herramienta}: ${(e as Error).message ?? e}`); }
      }
      if (errores.length && !r.grupos) throw new Error(errores.join(" · "));
      return json({ ok: true, ...r, errores });
    }
    if (accion === "vincular") {
      await miembro(req, eid, "editar");
      const ids = (Array.isArray(body.grupos) ? body.grupos : []).map(String).slice(0, 60);
      if (!ids.length) throw new Error("Elige al menos un grupo");
      return json({ resultado: await vincular(eid, String(body.campana ?? ""), ids) });
    }
    if (accion === "crear_grupo") {
      await miembro(req, eid, "editar");
      const bool = (x: unknown) => typeof x === "boolean" ? x : undefined;
      return json({ creados: await crearGrupos(eid, String(body.campana ?? ""), {
        nombre: String(body.nombre ?? "").trim() || undefined, descripcion: typeof body.descripcion === "string" ? body.descripcion : undefined,
        cantidad: Number(body.cantidad) || 1, cerrar: bool(body.cerrar), bloquear: bool(body.bloquear), foto: typeof body.foto === "string" && body.foto ? body.foto : undefined,
      }) });
    }
    if (accion === "reponer") {
      await miembro(req, eid, "editar");
      const cid = String(body.campana ?? "");
      const falta = await faltanReserva(cid);
      if (!falta) return json({ creados: [] });
      const { data: c } = await db.from("mkt_com_campanas").select("auto").eq("id", cid).eq("empresa_id", eid).single();
      await db.from("mkt_com_campanas").update({ auto: { ...(c?.auto ?? {}), auto_grupo_at: new Date().toISOString() } }).eq("id", cid);
      return json({ creados: await crearGrupos(eid, cid, { cantidad: Math.min(falta, 5) }) });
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
      let nombre = String(body.nombre ?? "archivo").normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
      if (body.tipo === "audio") nombre = nombre.replace(/\.\w{1,5}$/, "") + ".ogg";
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
    if (accion === "reintentar" || accion === "marcar_enviado") {
      const uid = await miembro(req, eid, "editar");
      const { data: q } = await db.from("mkt_com_cola").select("*").eq("id", Number(body.cola)).eq("empresa_id", eid).in("estado", ["fallido", "revisar"]).maybeSingle();
      if (!q) throw new Error("Este envío ya no está pendiente de revisar: actualiza la pantalla");
      const { data: v } = await db.from("mkt_com_envios").select("*").eq("id", q.envio_id).single();
      const cambiar = async (c: Record<string, unknown>) => {
        const { data, error } = await db.from("mkt_com_cola").update(c).eq("id", q.id).in("estado", ["fallido", "revisar"]).select("id");
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error("Este envío acaba de cambiar: actualiza la pantalla");
        await recontar(q.envio_id);
      };
      const fila: Fila = { ...q, primer_intento_at: q.primer_intento_at ?? q.tomado_at };
      const parte = parteDe(fila, v);
      const h = await localizar(await puerto(q, new Map()), fila, v, { borrados: false }); // si lo borraron del grupo, se puede reenviar
      const idDe = (id: string) => (parte === "texto" && v.tipo === "audio" && q.mid ? { mid_texto: `wa:${id}` } : { mid: `wa:${id}` });
      const hecho = { estado: "enviado", comprobar: false, error: null };
      const faltaTexto = parte === "audio" && !!q.texto; // la voz está, el texto de después no se ha mandado
      if (accion === "marcar_enviado") {
        await cambiar({ ...hecho, ...(h.r === "si" ? { ...idDe(h.id), enviado_at: new Date(h.at).toISOString() } : { enviado_at: q.tomado_at ?? new Date().toISOString() }), manual_por: uid, manual_at: new Date().toISOString() });
        await log(eid, "info", "envio", "Un envío se ha marcado como enviado a mano.", { envio: q.envio_id, cola: q.id, por: uid });
        return json({ ok: true });
      }
      if (h.r === "si" && !faltaTexto) {
        await cambiar({ ...hecho, ...idDe(h.id), enviado_at: new Date(h.at).toISOString() });
        return json({ ok: true, ya: true });
      }
      const reciente = Date.now() - Date.parse(q.fallo_at ?? q.tomado_at ?? "") < margen(parte) && q.estado === "revisar";
      if (h.r !== "si" && (h.r !== "no" || reciente) && body.forzar !== true) {
        return json({ ok: false, duda: h.r === "dudoso" ? "Hay un mensaje parecido en el grupo y podría ser este."
          : h.r === "error" ? "No se ha podido mirar en WhatsApp si ya había llegado." : "El último intento es muy reciente y aún podría llegar." });
      }
      await cambiar({ estado: "pendiente", intentos: 0, comprobar: false, comprobaciones: 0, primer_intento_at: null, fallo_at: null, proximo_at: new Date().toISOString(), error: null, ...(h.r === "si" ? idDe(h.id) : {}) });
      return json({ ok: true });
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
