// Onboarding: empezar el de un cliente, sus pasos y su automatización («cuando pase esto, haz esto»): grupo de WhatsApp, mensajes, emails, esperas, menú… La lógica común está en onboarding.ts y clientes/ (copias: npm run copiar-onboarding).
//   POST ?accion=preparar  (JWT) {empresa, compra, plantilla}   quién entraría en el grupo y si ya hay uno de la prellamada
//   POST ?accion=crear     (JWT) {empresa, compra, plantilla, grupo?: "previo" | "nuevo" | "no"}
//   POST ?accion=reservar  (JWT) {empresa, compra, plantilla}   ha pagado una reserva: solo su grupo. Al cerrar la venta, «crear» sigue con él
//   POST ?accion=enlace    (JWT) {empresa, plantilla, nombre, telefono?, email?, programa?, coach?, auto}   para alguien sin venta
//   POST ?accion=respuestas (JWT) {id}                  lo que ha contestado
//   POST ?accion=grupo     (JWT) {id, modo: "nuevo" | "previo" | "enlace" | "faltan" | "dentro", url?}
//   POST ?accion=amano     (JWT) {id, que}   lo que falló ya lo ha hecho alguien a mano
//   POST ?accion=marcar    (JWT) {id, paso, hecho}      POST ?accion=repetir (JWT) {id, que}      POST ?accion=reenviar | anular (JWT) {id}
//   POST ?accion=leer      {t}                          lo que ve el cliente con su enlace
//   POST ?accion=hecho     {t, paso}                    POST ?accion=evaluacion {t, paso, a}
//   POST ?accion=dictar    {t, paso, pregunta, mime, audio} → {texto}   la respuesta hablada, pasada a texto
//   POST ?accion=subir     {t, paso, pieza, nombre, mime, bytes} → subida firmada      ?accion=subido {t, id, mini?}      ?accion=quitar {t, id}
//   POST ?accion=dibujar   (JWT) {empresa, que}         una ilustración para una explicación, hecha por la IA
//   POST ?accion=ejemplo   (JWT) {empresa, a, dice}     qué escribiría la IA en ese WhatsApp si el cliente hubiera dicho eso
//   POST ?accion=tick      (cron o entrada en un grupo, x-sync-key) {jid?}   {siguientes: true}: pone los programas enlazados que ya tocan
// Despliegue con verify_jwt = false: la función valida el JWT, el enlace del cliente o la clave del cron.
// El enlace puede acabar en un grupo de WhatsApp: con él nunca se devuelve lo que el cliente respondió ni sus fotos.
import { edita } from "./permisos.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { abierto, accionesDe, avance, completo, conBase, conIA, cuenta, cumple, diaInicio, EJEMPLO, emailValido, espera, estaDentro, grupoDe, GRUPO_BASE, hayApp, pantallaAlDia, participantes, pendiente, quienEntra, rellenar, rellenarPantallas, resumenAccion, tel9, telWa, tocan, sinOcultos, sinVenta, webFuera, type Media, type Accion, type CfgGrupo, type Contenido, type Grupo, type Hechos, type Marcha, type Momento, type Paso, type Regla, type Resultado } from "./onboarding.ts";
import { enviar as enviarEmail } from "./correo.ts";
import { dibujar } from "./dibujar.ts";
import { conEvaluacion, datosIniciales, menuInicial, nutriDe, type Siguiente, tareasDePrograma } from "./clientes/altas.ts";
import { aDoc, aFila, type Doc } from "./clientes/modelo.ts";
import { tareasSeguimiento } from "./clientes/seguimiento.ts";
import { cerrar, leidas, PARA_LA_LLAMADA, pega, SECCIONES_EV, toca } from "./clientes/nutri/cuestionario.ts";
import { charla, leerIA, pedido, type Dicho, type Escrito } from "./redactar.ts";
import { ia, json as deJson, transcribir } from "./ia.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const APP = Deno.env.get("APP_URL") ?? "https://team.fitmanpower.com";
const ZONA = "Europe/Madrid", CUBO = "mkt-onboarding", MIN = 60_000, MAX_ARCHIVOS = 40, MAX_BYTES = 50 * 1024 * 1024;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
/** Error que se le puede enseñar a quien llama. */
class Aviso extends Error { constructor(m: string, public status = 400) { super(m); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;
type P = Record<string, unknown>;
// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;
type Onb = {
  id: string; empresa_id: string; plantilla_id: string | null; token: string; persona_id: string | null; compra_id: string | null; titulo: string; programa: string; cliente_nombre: string; cliente_email: string | null; cliente_telefono: string | null; coach: string | null;
  inicio: string | null; contenido: Contenido; pasos: Hechos; grupo: Grupo; acciones: Record<string, Resultado>; privado: Record<string, Fila>; estado: "en_curso" | "terminado" | "anulado"; visto_at: string | null; terminado_at: string | null; acciones_at: string | null; created_at: string;
};
const mal = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
const iso = () => new Date().toISOString();
const hoyMadrid = () => new Date().toLocaleDateString("sv-SE", { timeZone: ZONA });
const corto = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const err = (e: unknown) => ((e as Error)?.message ?? String(e)).slice(0, 220);
// deno-lint-ignore no-explicit-any
const aparte = (p: Promise<unknown>) => { const q = p.catch((e) => console.error("aparte", err(e))); (globalThis as any).EdgeRuntime?.waitUntil?.(q); };
const enlaceDe = (o: Pick<Onb, "token">) => `${APP}/bienvenida/${o.token}`;
const panelDe = (o: Pick<Onb, "id">) => `${APP}/productos/onboarding/clientes?ver=${o.id}`;
const varsDe = (o: Onb): Record<string, string> => ({ nombre: o.cliente_nombre.split(" ")[0], nombre_completo: o.cliente_nombre, programa: o.programa, coach: o.coach || "tu coach", enlace: enlaceDe(o), enlace_grupo: o.grupo.url ?? "", panel: panelDe(o) });
/** Los empezados con la primera versión ya hicieron lo del principio (y, si acabaron, lo del final): no se repite. */
function alDia(d: Fila): Onb {
  const contenido = conBase(d.contenido), privado = { ...d.privado }, g = d.grupo ?? {}, hecho: Marcha = { at: d.created_at, i: 0, n: 1, fin: true };
  if (!d.contenido?.flujo) { privado["m:empieza"] ??= hecho; if (d.acciones_at) privado["m:acaba"] ??= hecho; }
  return { ...d, contenido, privado, grupo: g.cola ? { ...g, cola: g.cola.map((x: unknown) => (typeof x === "string" ? { t: x } : x)) } : g } as Onb;
}
async function releer(id: string): Promise<Onb> {
  const { data, error } = await db.from("mkt_onboardings").select("*").eq("id", id).single(); mal(error);
  // Muchas ventas se cierran sin saber el coach: al ponerlo después, el onboarding se entera.
  if (!data.coach && data.compra_id) { const { data: c } = await db.from("mkt_compras").select("coach").eq("id", data.compra_id).maybeSingle(); if (c?.coach?.trim()) { data.coach = corto(c.coach, 120); await db.from("mkt_onboardings").update({ coach: data.coach }).eq("id", id); } }
  return alDia(data);
}
const poner = async (o: Onb, col: "pasos" | "acciones" | "privado", clave: string, valor: unknown) => { const { error } = await db.rpc("mkt_onb_poner", { p_id: o.id, p_col: col, p_clave: clave, p_valor: valor }); mal(error); };

// ───── WhatsApp: solo con números conectados por QR (la API oficial de Meta no crea grupos normales) ─────
type Num = { herramienta: string; datos: Fila };
type Evo = (ruta: string, cuerpo?: unknown, tope?: number) => Promise<Fila>;
async function whatsapp(eid: string): Promise<{ nums: Num[]; de: (n: Num) => { evo: Evo; ins: string } }> {
  const [{ data: ns, error }, { data: sv }] = await Promise.all([
    db.from("mkt_credenciales").select("herramienta,datos").eq("empresa_id", eid).like("herramienta", "wa\\_%"),
    db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", eid).eq("herramienta", "evolution").maybeSingle()]);
  mal(error);
  const nums = ((ns ?? []) as Num[]).filter((x) => x.datos?.modo === "evo" && x.datos?.instancia);
  const evo: Evo = async (ruta, cuerpo, tope = 60_000) => {
    if (!sv?.secreto || !sv.datos?.url) throw new Error("Falta el servidor de WhatsApp en Conexiones");
    const r = await fetch(String(sv.datos.url).replace(/\/+$/, "") + ruta, { method: cuerpo === undefined ? "GET" : "POST", headers: { apikey: sv.secreto, "content-type": "application/json" },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(tope) });
    const t = await r.text(); let j: Fila = {}; try { j = JSON.parse(t); } catch { /* texto */ }
    if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${String(j?.response?.message ?? j?.message ?? t).slice(0, 160)}`);
    return j;
  };
  return { nums, de: (n) => ({ evo, ins: encodeURIComponent(String(n.datos.instancia)) }) };
}
const palabras = (t: string | null | undefined) => new Set(String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-zñ]+/).filter((x) => x.length > 1));
/** Coach, closer y resto del equipo de esa venta. El coach se busca por su nombre: solo vale si encaja con uno. */
async function equipoDe(o: Pick<Onb, "empresa_id" | "compra_id" | "coach">) {
  const [{ data: eq, error }, { data: c }] = await Promise.all([
    db.from("mkt_equipo").select("id,nombre,email,telefono").eq("empresa_id", o.empresa_id).eq("activo", true),
    o.compra_id ? db.from("mkt_compras").select("equipo_id").eq("id", o.compra_id).maybeSingle() : Promise.resolve({ data: null })]);
  mal(error);
  const cw = palabras(o.coach), todos = eq ?? [], son = cw.size ? todos.filter((e) => { const w = palabras(e.nombre); return w.size && ([...w].every((x) => cw.has(x)) || [...cw].every((x) => w.has(x))); }) : [];
  return { todos, closer: todos.find((e) => e.id === c?.equipo_id) ?? null, coach: son.length === 1 ? son[0] : null };
}
type Wa = Awaited<ReturnType<typeof whatsapp>>; type Equipo = Awaited<ReturnType<typeof equipoDe>>;
const nombreNum = (n: Num) => String(n.datos.nombre ?? n.datos.numero ?? "Número conectado");
const deEmpresa = (wa: Wa) => wa.nums.find((x) => x.datos.principal && !x.datos.equipo_id) ?? wa.nums.find((x) => !x.datos.equipo_id) ?? null;
/** El número elegido en el editor. null = esa persona no tiene el suyo conectado. */
function numeroDe(wa: Wa, eq: Equipo, desde: string): Num | null {
  const suyo = (id?: string) => (id ? wa.nums.find((x) => x.datos.equipo_id === id) ?? null : null);
  return desde.startsWith("wa_") ? wa.nums.find((x) => x.herramienta === desde) ?? null : desde === "closer" ? suyo(eq.closer?.id) : desde === "coach" ? suyo(eq.coach?.id) : deEmpresa(wa);
}
/** Quién crea el grupo y quién entra, con lo que se sabe ahora. */
async function planGrupo(o: Onb) {
  const g: CfgGrupo = grupoDe(o.contenido) ?? { ...GRUPO_BASE, nombre: "{{nombre}} · {{programa}}" }, [wa, eq] = await Promise.all([whatsapp(o.empresa_id), equipoDe(o)]);
  const empresa = deEmpresa(wa), creador = numeroDe(wa, eq, g.desde) ?? empresa;
  const tel = (k: string) => {
    if (k === "cliente") return { nombre: o.cliente_nombre, tel: o.cliente_telefono };
    if (k === "coach") return { nombre: eq.coach?.nombre ?? (o.coach || "su coach"), tel: eq.coach?.telefono };
    if (k === "closer") return { nombre: eq.closer?.nombre ?? "el closer", tel: eq.closer?.telefono };
    if (k === "empresa") return { nombre: "la empresa", tel: empresa?.datos.numero };
    const f = g.fijos.find((x) => x.id === k); if (!f) return null;
    const e = f.equipo ? eq.todos.find((x) => x.id === f.equipo) : null;
    return { nombre: e?.nombre ?? (f.t || "otra persona"), tel: e?.telefono ?? f.tel };
  };
  const q = quienEntra(g, tel, creador?.datos.numero ?? "");
  // Los números que van a escribir en el grupo tienen que estar dentro.
  for (const a of accionesDe(o.contenido)) if (a.tipo === "mensaje" && a.a === "grupo" && a.desde) {
    const n = numeroDe(wa, eq, a.desde), t = telWa(n?.datos.numero);
    if (n && n !== creador && t.length > 8 && !q.entran.some((e) => tel9(e.tel) === tel9(t))) q.entran.push({ quien: nombreNum(n), clave: n.herramienta, tel: t });
  }
  const f = g.foto, suya = eq.coach && f?.modo === "coach" ? f.coach?.[eq.coach.id]?.url : null, foto = !f || f.modo === "no" ? null : suya || f.una?.url || null;
  return { ...wa, eq, cfg: g, creador, foto, ...q };
}
/** El último grupo que creó la automatización de la prellamada con esta persona. */
async function grupoPrevio(o: Pick<Onb, "empresa_id" | "persona_id" | "compra_id">): Promise<{ jid: string; nombre: string; url?: string } | null> {
  if (!o.persona_id) return null;
  const { data, error } = await db.from("mkt_citas").select("avisos").eq("empresa_id", o.empresa_id).eq("persona_id", o.persona_id).not("avisos->grupos", "is", null).order("inicio", { ascending: false }).limit(10); mal(error);
  for (const c of data ?? []) { const g = (Object.values(c.avisos?.grupos ?? {}) as Fila[]).filter((x) => String(x?.jid ?? "").endsWith("@g.us")).sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")))[0]; if (g) return { jid: g.jid, nombre: g.nombre || "Grupo de la prellamada", url: g.url || undefined }; }
  return null;
}
const guardarGrupo = async (o: Onb, g: Grupo) => { o.grupo = g; const { error } = await db.from("mkt_onboardings").update({ grupo: g }).eq("id", o.id); mal(error); };
const leerDentro = async (evo: Evo, ins: string, jid: string) => participantes(await evo(`/group/participants/${ins}?groupJid=${encodeURIComponent(jid)}`));
const TIPO_WA = { video: "video", imagen: "image", documento: "document" } as const;
/** Un WhatsApp. Con archivo, el texto va debajo (o aparte, si es largo o es una nota de voz). */
async function mandar(evo: Evo, ins: string, a: string, texto: string, m?: Media | null) {
  if (m && !m.url) throw new Error("Falta subir el archivo del mensaje");
  if (m) {
    const junto = m.tipo !== "audio" && texto.length <= 1000;
    if (m.tipo === "audio") await evo(`/message/sendWhatsAppAudio/${ins}`, { number: a, audio: m.url, encoding: true }, 110_000);
    else await evo(`/message/sendMedia/${ins}`, { number: a, mediatype: TIPO_WA[m.tipo], mimetype: m.mime || undefined, media: m.url, fileName: m.nombre || m.url.split("/").pop(), caption: junto && texto ? texto : undefined }, 110_000);
    if (junto || !texto) return;
  }
  await evo(`/message/sendText/${ins}`, { number: a, text: texto });
}

/** Crea el grupo o sigue con uno que ya existe. Lo que haya que escribir en él espera en «cola» a que el cliente esté dentro. */
async function montarGrupo(id: string, modo: "nuevo" | "previo" | "enlace" | "faltan", urlDada = "") {
  let o = await releer(id);
  const antes = o.grupo;
  // Uno solo a la vez: dos pulsaciones no crean dos grupos.
  const claim: Grupo = { ...(modo === "faltan" ? antes : {}), cola: antes.cola, estado: "creando", at: iso() };
  let q = db.from("mkt_onboardings").update({ grupo: claim }).eq("id", id);
  q = antes.estado ? q.eq("grupo->>estado", antes.estado).eq("grupo->>at", antes.at ?? "") : q.is("grupo->>estado", null);
  const { data: mio, error } = await q.select("id"); mal(error);
  if (!mio?.length) return;
  let creado: Grupo | null = null;
  try {
    const pl = await planGrupo(o), cfg = pl.cfg;
    if (!pl.creador) throw new Error("No hay ningún número conectado por QR para llevar el grupo. Conecta uno en Conexiones › WhatsApp.");
    let num = pl.creador, jid = "", nombre = "", url = "", entran = pl.entran, faltan: typeof pl.entran = [], seremos = 0;
    if (modo === "nuevo") {
      if (!entran.length) throw new Error(`Nadie a quien meter en el grupo${pl.sinTel.length ? ` (sin teléfono: ${pl.sinTel.join(", ")})` : ""}`);
      const { evo, ins } = pl.de(num);
      nombre = rellenar(cfg.nombre, varsDe(o)).replace(/\*/g, "").trim().slice(0, 100) || o.cliente_nombre;
      const g = await evo(`/group/create/${ins}`, { subject: nombre, description: cfg.descripcion ? rellenar(cfg.descripcion, varsDe(o)).slice(0, 2000) : undefined, participants: entran.map((e) => e.tel) });
      jid = String(g?.id ?? g?.groupJid ?? g?.jid ?? g?.groupMetadata?.id ?? "");
      if (!jid.endsWith("@g.us")) throw new Error("WhatsApp no devolvió el grupo creado. Míralo en el móvil antes de repetir.");
      seremos = entran.length + 1;
    } else {
      // Un grupo de antes: hay que encontrar un número nuestro que esté dentro (y mejor si es administrador, para poder añadir).
      const orden = [num, ...pl.nums.filter((n) => n !== num)];
      if (modo === "enlace") {
        const code = urlDada.match(/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{10,40})/)?.[1];
        if (!code) throw new Error("Ese enlace no es de un grupo de WhatsApp");
        const { evo, ins } = pl.de(num), i = await evo(`/group/inviteInfo/${ins}?inviteCode=${code}`);
        jid = String(i?.id ?? i?.jid ?? ""); nombre = String(i?.subject ?? ""); url = `https://chat.whatsapp.com/${code}`;
      } else {
        const p = modo === "previo" ? await grupoPrevio(o) : antes.jid ? { jid: antes.jid, nombre: antes.nombre ?? "", url: antes.url } : null;
        if (!p) throw new Error("No hay ningún grupo de la prellamada con esta persona");
        ({ jid, nombre } = p); url = p.url ?? "";
        const de = modo === "faltan" && orden.find((n) => n.herramienta === antes.numero); if (de) orden.unshift(de);
      }
      if (!jid.endsWith("@g.us")) throw new Error("WhatsApp no encuentra ese grupo");
      let den: ReturnType<typeof participantes> | null = null, ult = "";
      for (const n of [...new Set(orden)]) { const { evo, ins } = pl.de(n); try { den = await leerDentro(evo, ins, jid); num = n; break; } catch (e) { ult = err(e); } }
      if (!den) throw new Error(`Ninguno de los números conectados está en ese grupo (${ult})`);
      entran = entran.filter((e) => !den!.tels.has(tel9(e.tel)) && tel9(e.tel) !== tel9(num.datos.numero));
      if (entran.length) { const { evo, ins } = pl.de(num); await evo(`/group/updateParticipant/${ins}?groupJid=${encodeURIComponent(jid)}`, { action: "add", participants: entran.map((e) => e.tel) }).catch((e) => { ult = err(e); }); }
    }
    // Desde aquí el grupo existe: lo que falle no lo pierde.
    creado = { estado: "esperando", jid, nombre, url, numero: num.herramienta, previo: modo !== "nuevo" && (modo !== "faltan" || !!antes.previo), sin_tel: pl.sinTel, seremos, cola: antes.cola ?? [], at: iso() };
    await guardarGrupo(o, creado);
    // En Llamadas de venta, el alta ya no pide el grupo.
    if (o.compra_id) { const { data: c } = await db.from("mkt_compras").select("cita_id").eq("id", o.compra_id).maybeSingle(); if (c?.cita_id) await db.from("mkt_citas").update({ grupo_wa: true }).eq("id", c.cita_id).eq("empresa_id", o.empresa_id); }
    const { evo, ins } = pl.de(num), gj = encodeURIComponent(jid);
    if (!url) try { const j = await evo(`/group/inviteCode/${ins}?groupJid=${gj}`); creado.url = String(j?.inviteUrl ?? (j?.inviteCode ? `https://chat.whatsapp.com/${j.inviteCode}` : "")); } catch (e) { console.error("grupo enlace", err(e)); }
    if (modo === "nuevo" && pl.foto) await evo(`/group/updateGroupPicture/${ins}?groupJid=${gj}`, { image: pl.foto }).catch((e) => { creado!.detalle = "No se pudo poner la foto: " + err(e); });
    const den = await leerDentro(evo, ins, jid).catch(() => null);
    if (den && !(den.ocultos && seremos && den.tels.size + den.ocultos >= seremos)) faltan = pl.entran.filter((e) => !den.tels.has(tel9(e.tel)) && tel9(e.tel) !== tel9(num.datos.numero) && !den.ocultos);
    const admins = pl.admins.filter((t) => tel9(t) !== tel9(num.datos.numero) && !faltan.some((f) => tel9(f.tel) === tel9(t)));
    if (admins.length) await evo(`/group/updateParticipant/${ins}?groupJid=${gj}`, { action: "promote", participants: admins }).catch((e) => { creado!.detalle = "No se pudo nombrar administradores: " + err(e); });
    creado.faltan = faltan.map((f) => f.quien);
    if (modo === "faltan" && antes.entro_at) { creado.estado = "listo"; creado.entro_at = antes.entro_at; }
    await guardarGrupo(o, creado);
    if (!creado.estado || creado.estado === "listo") return;
    const dentro = den ? estaDentro(den, o.cliente_telefono, seremos) : null;
    if (dentro) { await entro(o); return; }
    // No se deja añadir: su invitación, por privado. Nada se escribe en el grupo hasta que entre.
    if (dentro === false && creado.url && telWa(o.cliente_telefono).length > 8) {
      o = { ...o, grupo: creado };
      const ok = await mandar(evo, ins, telWa(o.cliente_telefono), rellenar(cfg.invitacion.includes("enlace_grupo") ? cfg.invitacion : cfg.invitacion + "\n{{enlace_grupo}}", varsDe(o))).then(() => true, (e) => { console.error("invitación", err(e)); return false; });
      await guardarGrupo(o, { ...creado, detalle: ok ? "WhatsApp no deja añadirle: le ha llegado el enlace para entrar" : "WhatsApp no deja añadirle y no se pudo mandar el enlace: mándaselo tú" });
    }
  } catch (e) {
    console.error("grupo", id, err(e));
    await guardarGrupo(o, creado ? { ...creado, detalle: err(e) } : modo === "faltan" ? { ...antes, detalle: err(e) } : { estado: "error", detalle: err(e), at: iso(), cola: antes.cola });
  }
}
/** Escribe en su grupo desde el número elegido. Si ese no está dentro, desde el que lleva el grupo. */
async function alGrupo(o: Onb, wa: Wa, eq: Equipo, texto: string, desde?: string, m?: Media | null): Promise<string> {
  const lleva = wa.nums.find((x) => x.herramienta === o.grupo.numero), n = desde ? numeroDe(wa, eq, desde) : null;
  if (n && n !== lleva) try { const { evo, ins } = wa.de(n); await mandar(evo, ins, o.grupo.jid!, texto, m); return nombreNum(n); }
  // Solo si WhatsApp ha dicho que no: con un corte no se sabe si salió.
  catch (e) { if (!lleva || !err(e).startsWith("WhatsApp ")) throw e; }
  if (!lleva) throw new Error("El número que lleva el grupo ya no está conectado");
  const { evo, ins } = wa.de(lleva); await mandar(evo, ins, o.grupo.jid!, texto, m); return nombreNum(lleva);
}
// ───── WhatsApps que escribe la IA, después de leer lo que se ha hablado con ese cliente ─────
type ConIA = Extract<Accion, { tipo: "mensaje" }>;
/** Lo último hablado con él, por privado y en su grupo. Las notas internas no: podrían acabar en el mensaje. */
async function hablado(o: Onb): Promise<string> {
  const cols = "mid,at,nos,texto,transcripcion,contacto,autor,autor_tel", tel = telWa(o.cliente_telefono), donde = [tel.length > 8 && tel, o.grupo.jid].filter((x): x is string => !!x);
  const q = () => db.from("mkt_mensajes").select(cols).eq("empresa_id", o.empresa_id).neq("canal", "NOTA").is("borrado_at", null).order("at", { ascending: false }).limit(40);
  const rs = await Promise.all([o.persona_id ? q().eq("persona_id", o.persona_id) : null, ...donde.map((c) => q().eq("contacto", c))]), m = new Map<string, Dicho>();
  for (const r of rs) if (r) { mal(r.error); for (const x of r.data as (Dicho & { mid: string })[]) m.set(x.mid, x); }
  return charla([...m.values()], o.cliente_telefono);
}
const FORMA = { type: "OBJECT", properties: { mandar: { type: "BOOLEAN" }, texto: { type: "STRING" }, motivo: { type: "STRING" } }, required: ["mandar", "texto"] };
async function redacta(eid: string, a: Pick<ConIA, "texto" | "ia" | "a" | "media">, d: Omit<Parameters<typeof pedido>[1], "empresa" | "ahora">): Promise<Escrito> {
  const { data: e } = await db.from("mkt_empresas").select("nombre").eq("id", eid).maybeSingle(), p = pedido(a, { ...d, empresa: corto(e?.nombre, 80), ahora: Date.now() });
  const r = await ia(db, eid, p.sistema, [{ rol: "user", t: p.datos }], { tarea: "pensar", json: true, esquema: FORMA, max: 1500, esfuerzo: "low", tope: 50_000 });
  return leerIA(deJson(r.texto), a.texto, d.vars, d.parar);
}
/** El texto que sale: el de la IA o, si falla, el que escribió el equipo. */
async function escribir(o: Onb, a: ConIA, wa: Wa, eq: Equipo, parar: boolean): Promise<Escrito & { nota: string }> {
  try {
    const n = a.desde ? numeroDe(wa, eq, a.desde) : null, quien = n?.datos.equipo_id ? eq.todos.find((x) => x.id === n.datos.equipo_id) : null, titulos = (si: boolean) => o.contenido.pasos.filter((p) => cuenta(p) && !!o.pasos[p.id] === si).map((p) => rellenar(p.titulo, varsDe(o)));
    const r = await redacta(o.empresa_id, { ...a, a: a.a === "grupo" && !o.grupo.no ? "grupo" : "cliente" }, { firma: quien ? `Escribes como ${quien.nombre}${quien.id === eq.coach?.id ? ", su coach" : ""}, en primera persona. ` : "", vars: varsDe(o), hechos: titulos(true), faltan: titulos(false), charla: await hablado(o), parar });
    return { ...r, nota: " · escrito por la IA" };
  } catch (e) { console.error("redactar", o.id, err(e)); return { mandar: true, texto: rellenar(a.texto, varsDe(o)).trim(), nota: " · con tu texto: la IA no ha podido" }; }
}
/** No se le ha mandado porque hace falta una persona: se entera su coach o, si no se sabe su teléfono, el closer. */
async function haceFalta(o: Onb, wa: Wa, eq: Equipo, motivo: string): Promise<string> {
  const n = deEmpresa(wa), p = [eq.coach, eq.closer].find((x) => x && telWa(x.telefono).length > 8 && tel9(x.telefono) !== tel9(n?.datos.numero)); let avisado = "";
  if (n && p) try { const { evo, ins } = wa.de(n); await mandar(evo, ins, telWa(p.telefono), `⚠️ No le he mandado a ${o.cliente_nombre} el WhatsApp automático de su onboarding: ${motivo}. Mejor contéstale tú.\n${panelDe(o)}`); avisado = ` Avisado: ${p.nombre}.`; } catch (e) { console.error("aviso", err(e)); }
  return `No se ha mandado: ${motivo}. Contéstale tú.${avisado}`;
}
/** El cliente ya está en el grupo: salen los mensajes que esperaban, en orden y una sola vez. */
async function entro(o: Onb) {
  const { data, error } = await db.from("mkt_onboardings").update({ grupo: { ...o.grupo, estado: "listo", entro_at: o.grupo.entro_at ?? iso(), visto_at: iso(), cola: [], detalle: undefined, faltan: (o.grupo.faltan ?? []).filter((f) => f !== o.cliente_nombre) } })
    .eq("id", o.id).eq("grupo->>estado", "esperando").select("*").maybeSingle(); mal(error);
  if (!data) return;
  const cola = [...(o.grupo.cola ?? [])];
  try { if (cola.length) { const [wa, eq] = await Promise.all([whatsapp(o.empresa_id), equipoDe(o)]); while (cola.length) {
    const x = cola[0], a = x.ia ? accionesDe(o.contenido).find((y) => y.id === x.ia) : null;
    if (a && conIA(a)) {
      const dentro = { ...o, grupo: data.grupo as Grupo }, r = await escribir(dentro, a, wa, eq, a.ia.parar);
      const res = r.mandar ? { ok: true, detalle: `Enviado a su grupo desde ${await alGrupo(o, wa, eq, r.texto, x.desde, x.media)}${r.nota}` } : { ok: false, detalle: await haceFalta(o, wa, eq, r.motivo) };
      cola.shift(); await poner(o, "acciones", a.id, { ...res, at: iso() }).catch((e) => console.error("entro", err(e)));
    } else { await alGrupo(o, wa, eq, x.t, x.desde, x.media); cola.shift(); }
  } } }
  catch (e) {
    // Vuelve a esperar: el repaso lo intenta otra vez, hasta 10 veces.
    const intentos = (o.grupo.intentos ?? 0) + 1, detalle = "El mensaje del grupo no ha salido: " + err(e);
    await guardarGrupo(o, { ...data.grupo, estado: intentos < 10 ? "esperando" : "error", cola, intentos, detalle });
  }
  aparte(correr(o.id));
}
/** Mira si ya ha entrado, como mucho cada «cada» ms. */
async function mirarGrupo(o: Onb, cada: number) {
  const g = o.grupo; if (g.estado !== "esperando" || !g.jid || (g.visto_at && Date.now() - Date.parse(g.visto_at) < cada)) return;
  const { data } = await db.from("mkt_onboardings").update({ grupo: { ...g, visto_at: iso() } }).eq("id", o.id).eq("grupo->>estado", "esperando").eq("grupo->>at", g.at ?? "").select("id");
  if (!data?.length) return;
  const wa = await whatsapp(o.empresa_id), n = wa.nums.find((x) => x.herramienta === g.numero); if (!n) return;
  const { evo, ins } = wa.de(n);
  if (g.intentos || estaDentro(await leerDentro(evo, ins, g.jid), o.cliente_telefono, g.seremos)) await entro(await releer(o.id));
}

// ───── Pasos ─────
type Vivo = { hechos: Hechos; respuestas: Record<string, Record<string, unknown>>; contrato: { token: string; estado: string; vale: boolean } | null };
/** Lo hecho fuera de esta página (formularios y contrato), apuntado como hecho. */
/** Su email o su teléfono, en cuanto los da en cualquier paso: valen para todos los demás (el contrato que falta por firmar y la llamada ya reservada). */
async function saber(o: Onb, x: { email?: unknown; telefono?: unknown }) {
  const email = corto(x.email, 200).toLowerCase(), tel = corto(x.telefono, 40);
  const n = { ...(!o.cliente_email && emailValido(email) ? { cliente_email: email } : {}), ...(!o.cliente_telefono && telWa(tel).length > 8 ? { cliente_telefono: tel } : {}) };
  if (!Object.keys(n).length) return;
  const { error } = await db.from("mkt_onboardings").update(n).eq("id", o.id); mal(error); Object.assign(o, n);
  const suya = (campo: "email" | "telefono", v: string) => db.from("mkt_citas").update({ [campo]: v }).eq("empresa_id", o.empresa_id).eq("atribucion->>onb", o.id).is(campo, null);
  const ct = o.contenido.pasos.find((p) => p.tipo === "contrato")?.contrato, rs = await Promise.all([n.cliente_email && suya("email", n.cliente_email), n.cliente_telefono && suya("telefono", n.cliente_telefono),
    ct && n.cliente_email && db.from("mkt_contratos").select("id,valores").eq("id", ct).eq("cliente_email", "").in("estado", ["enviado", "visto"]).maybeSingle().then(({ data: k, error }) => (k ? db.from("mkt_contratos").update({ cliente_email: n.cliente_email, valores: { ...k.valores, email: n.cliente_email } }).eq("id", k.id).eq("cliente_email", "") : { error }))]);
  for (const r of rs) if (r && r.error) console.error("saber", r.error.message);
}
async function repasar(o: Onb): Promise<Vivo> {
  const forms = o.contenido.pasos.filter((p) => p.tipo === "formulario"), ctr = o.contenido.pasos.filter((p) => p.tipo === "contrato"), cts = o.contenido.pasos.filter((p) => p.tipo === "cita" && p.agenda && !o.pasos[p.id]), respuestas: Vivo["respuestas"] = { ...(o.privado.evaluacion ?? {}) };
  const [f, c, r] = await Promise.all([
    forms.length ? db.from("mkt_frm_respuestas").select("formulario_id,respuestas,completada_at").eq("params->>onb", o.id).eq("fase", "completa").order("completada_at") : Promise.resolve({ data: [], error: null }),
    ctr.length && (o.compra_id || ctr[0].contrato) ? db.from("mkt_contratos").select("token,estado,caduca_at,cliente_email,cliente_telefono").eq("empresa_id", o.empresa_id).eq(o.compra_id ? "compra_id" : "id", o.compra_id ?? ctr[0].contrato!).in("estado", ["enviado", "visto", "firmado"]).limit(1).maybeSingle() : Promise.resolve({ data: null, error: null }),
    // Reservada después de empezar, con su ficha, su email o su teléfono.
    cts.length ? db.from("mkt_citas").select("agenda_id,persona_id,email,telefono,onb:atribucion->>onb").eq("empresa_id", o.empresa_id).in("agenda_id", cts.map((p) => p.agenda!)).not("estado", "in", "(cancelada,pendiente_reagenda)").gte("created_at", o.created_at).order("created_at", { ascending: false }).limit(500) : Promise.resolve({ data: [], error: null })]);
  mal(f.error); mal(c.error); mal(r.error);
  const suya = (x: Fila) => x.onb === o.id || (o.persona_id && x.persona_id === o.persona_id) || (o.cliente_email && String(x.email ?? "").toLowerCase() === o.cliente_email.toLowerCase()) || (tel9(o.cliente_telefono).length === 9 && tel9(x.telefono) === tel9(o.cliente_telefono));
  const hechos: Hechos = { ...o.pasos }, nuevo = async (p: Paso) => { if (hechos[p.id]) return; hechos[p.id] = { at: iso(), por: "cliente" }; await poner(o, "pasos", p.id, hechos[p.id]); };
  for (const p of forms) { const r = (f.data as Fila[]).find((x) => x.formulario_id === p.formulario); if (r) { respuestas[p.id] = r.respuestas ?? {}; await nuevo(p); } }
  if (c.data?.estado === "firmado") { await saber(o, { email: c.data.cliente_email, telefono: c.data.cliente_telefono }); for (const p of ctr) await nuevo(p); }
  for (const p of cts) if ((r.data as Fila[]).some((x) => x.agenda_id === p.agenda && suya(x))) await nuevo(p);
  // Sin grupo no hay donde entrar: ese paso no frena.
  if (o.grupo.entro_at || o.grupo.no) for (const p of o.contenido.pasos) if (p.tipo === "grupo") await nuevo(p);
  o.pasos = hechos;
  return { hechos, respuestas, contrato: c.data ? { token: c.data.token, estado: c.data.estado, vale: Date.parse(c.data.caduca_at) > Date.now() } : null };
}
async function siAcaba(o: Onb): Promise<boolean> {
  if (o.estado !== "en_curso" || !completo(o.contenido, o.pasos)) return false;
  const { error } = await db.from("mkt_onboardings").update({ estado: "terminado", terminado_at: iso() }).eq("id", o.id).eq("estado", "en_curso"); mal(error);
  o.estado = "terminado";
  return true;
}

// ───── Lo que se hace solo ─────
async function fichaDe(o: Onb): Promise<Doc | null> {
  if (!o.persona_id) return null;
  const { data: p } = await db.from("mkt_personas").select("cliente_id").eq("id", o.persona_id).maybeSingle();
  if (!p?.cliente_id) return null;
  const [{ data: c, error }, { data: m }] = await Promise.all([db.from("mkt_cl_clientes").select("*").eq("id", p.cliente_id).eq("empresa_id", o.empresa_id).maybeSingle(), db.from("mkt_cl_medidas").select("id").eq("cliente_id", p.cliente_id).limit(1)]);
  mal(error);
  return c ? { ...aDoc("clients", c), metrics: m ?? [] } : null;
}
/** Cambia solo esas columnas de la ficha. */
async function cambiarFicha(o: Onb, id: string, cambios: Fila) { if (Object.keys(cambios).length) { const { error } = await db.from("mkt_cl_clientes").update(cambios).eq("id", id).eq("empresa_id", o.empresa_id); mal(error); } }
/** Lo que ha respondido, para el equipo. La evaluación inicial es de salud: el closer no la recibe. */
async function resumen(o: Onb, resp: Vivo["respuestas"], salud: boolean): Promise<string> {
  const ids = o.contenido.pasos.map((p) => p.formulario).filter((x): x is string => !!x), partes: string[] = [];
  const { data: fs, error } = ids.length ? await db.from("mkt_frm_formularios").select("id,publicado").in("id", ids) : { data: [], error: null }; mal(error);
  const val = (v: unknown, t = (x: string) => x) => (Array.isArray(v) ? v.map((x) => t(String(x))).join(", ") : typeof v === "object" && v ? "" : t(String(v ?? "")));
  for (const p of o.contenido.pasos) {
    const r = resp[p.id]; if (!r || (p.tipo === "evaluacion" && !salud)) continue;
    const qs = p.tipo === "evaluacion" ? [...leidas(r).filter((q) => !["nombre", "email", "tel"].includes(q.id)), { t: "Para hablar en la primera llamada", v: PARA_LA_LLAMADA.join("; ") }]
      : ((fs!.find((f) => f.id === p.formulario)?.publicado?.preguntas ?? []) as Fila[]).map((q) => ({ t: q.titulo, v: val(r[q.id], (x) => q.opciones?.find((y: Fila) => y.id === x)?.t ?? x) }));
    const xs = qs.filter((q) => q.v.trim()); if (xs.length) partes.push(`*${rellenar(p.titulo, varsDe(o))}*\n${xs.map((q) => `${corto(q.t, 140)}: ${q.v.trim()}`).join("\n")}`);
  }
  const { count } = await db.from("mkt_onb_archivos").select("id", { count: "exact", head: true }).eq("onboarding_id", o.id).eq("listo", true);
  if (count) partes.push(`Ha subido ${count === 1 ? "1 archivo" : `${count} archivos`}: se ven en la app.`);
  const t = partes.join("\n\n"); return t.length > 12_000 ? t.slice(0, 12_000) + "…\n(El resto, en la app)" : t;
}
/** aMano = lo ha pedido alguien del equipo: la IA lo escribe, pero no lo frena. */
async function hacer(o: Onb, a: Accion, resp: Vivo["respuestas"], aMano = false): Promise<{ ok: boolean; detalle: string }> {
  const eid = o.empresa_id, bien = (detalle: string) => ({ ok: true, detalle }), no = (detalle: string) => ({ ok: false, detalle });
  if (a.tipo === "esperar") return bien("Espera terminada");
  if (a.tipo === "grupo") {
    if (o.grupo.no) return bien("Se empezó sin grupo");
    if (o.grupo.jid) return bien("Ya tenía grupo");
    const previo = o.grupo.modo !== "nuevo" && (o.grupo.modo === "previo" || a.aprovechar) && (await grupoPrevio(o));
    await montarGrupo(o.id, previo ? "previo" : "nuevo");
    const g = o.grupo = (await releer(o.id)).grupo;
    return g.jid ? bien(previo ? `Sigue con «${g.nombre}»` : `Creado «${g.nombre}»`) : no(g.detalle ?? "No se pudo crear");
  }
  if (a.tipo === "mensaje") {
    const alCliente = a.a === "grupo" || a.a === "cliente"; let texto = [rellenar(a.texto, varsDe(o)).trim(), !alCliente && a.respuestas && (await resumen(o, resp, a.a !== "closer"))].filter(Boolean).join("\n\n");
    const [wa, eq] = await Promise.all([whatsapp(eid), equipoDe(o)]); let nota = "";
    const redactado = async () => { if (!conIA(a)) return null; const r = await escribir(o, a, wa, eq, a.ia.parar && !aMano); if (!r.mandar) return no(await haceFalta(o, wa, eq, r.motivo)); texto = r.texto; nota = r.nota; return null; };
    if (a.a === "grupo" && !o.grupo.no) {
      o.grupo = (await releer(o.id)).grupo;
      if (o.grupo.estado !== "listo") {
        // Aún no está dentro (o el grupo no ha salido bien): espera a que entre.
        const { data, error } = await db.from("mkt_onboardings").update({ grupo: { ...o.grupo, cola: [...(o.grupo.cola ?? []), { t: texto, ...(a.desde ? { desde: a.desde } : {}), ...(a.media ? { media: a.media } : {}), ...(conIA(a) ? { ia: a.id } : {}) }] } }).eq("id", o.id).or("grupo->>estado.is.null,grupo->>estado.neq.listo").select("grupo"); mal(error);
        if (data?.length) { o.grupo = data[0].grupo; return bien("Saldrá en cuanto entre en el grupo"); }
        o.grupo = (await releer(o.id)).grupo;
      }
      const para = await redactado(); if (para) return para;
      return bien(`Enviado a su grupo desde ${await alGrupo(o, wa, eq, texto, a.desde, a.media)}${nota}`);
    }
    const p = a.a === "coach" ? eq.coach : a.a === "closer" ? eq.closer : a.a === "equipo" ? eq.todos.find((x) => x.id === a.equipo) : null, tel = telWa(alCliente ? o.cliente_telefono : a.a === "otro" ? a.tel : p?.telefono);
    if (tel.length < 9) return no(alCliente ? "No se sabe su teléfono" : p ? `${p.nombre} no tiene teléfono en el equipo` : a.a === "coach" ? "No se sabe quién es su coach" : "No se sabe a qué teléfono");
    const pedido = a.desde ? numeroDe(wa, eq, a.desde) : null, n = pedido ?? wa.nums.find((x) => x.herramienta === o.grupo.numero) ?? deEmpresa(wa);
    if (!n) return no("No hay ningún número de WhatsApp conectado por QR");
    if (tel9(n.datos.numero) === tel9(tel)) return no("Es el mismo número que lo manda: elige otro");
    const para = await redactado(); if (para) return para;
    const { evo, ins } = wa.de(n); await mandar(evo, ins, tel, texto, a.media);
    return bien(`Enviado ${alCliente ? "por privado" : `a ${p?.nombre ?? a.tel}`} desde ${nombreNum(n)}${a.desde && !pedido ? " (el elegido no está conectado)" : ""}${nota}`);
  }
  if (a.tipo === "email") {
    const eq = a.a === "coach" || a.a === "closer" || a.a === "equipo" ? await equipoDe(o) : null, cli = a.a === "cliente", p = a.a === "coach" ? eq!.coach : a.a === "closer" ? eq!.closer : a.a === "equipo" ? eq!.todos.find((x) => x.id === a.equipo) : null;
    const para = (cli ? o.cliente_email : a.a === "otro" ? a.email : p?.email)?.trim();
    if (!emailValido(para)) return no(cli ? "No se sabe su email" : a.a === "otro" ? "El email no es válido" : p ? `${p.nombre} no tiene email en el equipo` : a.a === "coach" ? "No se sabe quién es su coach" : "No se sabe a quién");
    const texto = [rellenar(a.texto, varsDe(o)).trim(), !cli && a.respuestas && (await resumen(o, resp, a.a !== "closer"))].filter(Boolean).join("\n\n");
    const ok = await enviarEmail(db, eid, { para, asunto: rellenar(a.asunto, varsDe(o)), texto, boton: cli ? { url: enlaceDe(o), t: "Ver mis pasos" } : { url: panelDe(o), t: "Ver su onboarding" }, adjunto: null });
    return ok ? bien(`Enviado a ${para}`) : no("El email no ha salido");
  }
  if (a.tipo === "etiqueta") {
    if (!o.persona_id) return no("No tiene ficha en el CRM");
    const { data: p, error } = await db.from("mkt_personas").select("etiquetas").eq("id", o.persona_id).maybeSingle(); mal(error);
    const v = corto(a.valor, 60), xs = (p?.etiquetas ?? []) as string[];
    if (!xs.includes(v)) { const { error: e2 } = await db.from("mkt_personas").update({ etiquetas: [...xs, v] }).eq("id", o.persona_id).eq("empresa_id", eid); mal(e2); }
    return bien(`Etiqueta «${v}» puesta`);
  }
  if (a.tipo === "webhook") {
    if (!webFuera(a.url)) return no("Esa dirección no es válida");
    const r = await fetch(a.url, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "content-type": "application/json" }, body: JSON.stringify({ id: `${o.id}:${a.id}`, at: iso(), estado: o.estado, onboarding: o.titulo, programa: o.programa, inicio: o.inicio, coach: o.coach,
      cliente: { nombre: o.cliente_nombre, email: o.cliente_email, telefono: o.cliente_telefono }, enlace: enlaceDe(o), pasos: o.contenido.pasos.map((x) => ({ titulo: x.titulo, tipo: x.tipo, hecho: o.pasos[x.id]?.at ?? null })) }) });
    await r.body?.cancel();
    return r.ok ? bien("Avisada") : no(`La otra herramienta ha respondido ${r.status}`);
  }
  const c = await fichaDe(o);
  if (!c) return no("Aún no tiene ficha en Clientes");
  if (a.tipo === "seguimiento") {
    if (c.seguimientoCada) return bien(`Ya tenía seguimiento cada ${c.seguimientoCada} semanas`);
    const alta = c.start ?? o.inicio ?? hoyMadrid(), t = tareasSeguimiento({ ...c, start: alta, seguimientoCada: String(a.cada) }, hoyMadrid());
    if (t.length) { const { error } = await db.from("mkt_cl_tareas").insert(t.map((x) => aFila("tasks", eid, x as Doc))); mal(error); }
    if (!c.start) await cambiarFicha(o, c.id, { alta });
    const { error } = await db.rpc("mkt_onb_ficha", { p_cliente: c.id, p_extra: { seguimientoCada: String(a.cada) } }); mal(error);
    return bien(`Llamada cada ${a.cada} semanas`);
  }
  if (a.tipo === "programa") {
    const { data: ya } = await db.from("mkt_cl_tareas").select("id").eq("cliente_id", c.id).eq("extra->>onb", o.id).limit(1);
    if (ya?.length) return bien("Ya estaba asignado");
    const [{ data: ps, error }, { data: pl, error: e2 }] = await Promise.all([db.from("mkt_cl_programas").select("*").eq("empresa_id", eid), db.from("mkt_cl_planes").select("id,nombre").eq("empresa_id", eid)]); mal(error); mal(e2);
    const programs = Object.fromEntries((ps ?? []).map((x) => [x.id, aDoc("programs", x)])), plans = Object.fromEntries((pl ?? []).map((x) => [x.id, { name: x.nombre }])), p = programs[a.programa ?? ""];
    if (!p) return no("Ese programa ya no existe");
    const desde = diaInicio(a.empieza, hoyMadrid(), o.inicio), { tareas, ficha, siguiente } = tareasDePrograma({ programs, plans }, p, c.id, desde, hoyMadrid());
    if (!tareas.length) return no("Ese programa no tiene tareas");
    // De una vez: o entran todas o ninguna.
    const { error: e3 } = await db.from("mkt_cl_tareas").insert(tareas.map((t) => aFila("tasks", eid, { ...t, onb: o.id }))); mal(e3);
    await apuntarSiguiente(eid, c.id, siguiente);
    await cambiarFicha(o, c.id, { ...(ficha.nutritionId ? { plan_nutricional_id: ficha.nutritionId } : {}), ...(ficha.archiveOn ? { archivar_el: ficha.archiveOn } : {}) });
    return bien(`«${p.name}» desde el ${desde.split("-").reverse().join("/")}`);
  }
  const { data: ya } = await db.from("mkt_cl_menus").select("id").eq("cliente_id", c.id).eq("tipo", "menu").eq("numero", 1).limit(1);
  if (ya?.length) return bien("Ya tenía su Menú 1");
  if (!c.nutri?.eval) return no("Falta su evaluación inicial");
  let tpl: Doc | null = null;
  if (a.plantilla) { const { data } = await db.from("mkt_cl_menus").select("*").eq("id", a.plantilla).eq("empresa_id", eid).eq("tipo", "plantilla").maybeSingle(); if (!data) return no("Esa plantilla de menú ya no existe"); tpl = aDoc("mplantillas", data); }
  const hoy = hoyMadrid(), r = menuInicial(c, tpl, a.publicar, o.inicio && o.inicio > hoy ? o.inicio : hoy);
  if (!r) return no("En la evaluación faltan el peso, la altura o la edad: elige tú sus raciones en Nutrición");
  const { error } = await db.from("mkt_cl_menus").insert(aFila("menus", eid, r.menu)); mal(error);
  const { error: e2 } = await db.rpc("mkt_onb_ficha", { p_cliente: c.id, p_extra: { nutri: r.nutri } }); mal(e2);
  return bien(a.publicar ? "Menú 1 creado y publicado" : "Menú 1 creado en borrador: revísalo y publícalo");
}
const momento = (o: Onb): Momento => ({ estado: o.estado, hechos: o.pasos, entro: o.grupo.entro_at ?? (o.grupo.no ? o.created_at : null), creado: o.created_at, marcha: Object.fromEntries(o.contenido.flujo.map((r) => [r.id, o.privado["m:" + r.id] as Marcha | undefined])) });
/** Si algo tiene que ocurrir ya, ocurre aparte: quien llama no espera. */
const mover = (o: Onb) => { if (tocan(o.contenido, momento(o), Date.now()).length) aparte(correr(o.id)); };
/** Reserva el turno: solo uno a la vez mueve un onboarding. Un turno sin señales de vida en 4 minutos se da por cortado. */
async function turno(id: string): Promise<{ sigo: () => Promise<boolean>; suelta: () => Promise<void> } | null> {
  const { data: x, error: e0 } = await db.from("mkt_onboardings").select("intento_at").eq("id", id).single(); mal(e0);
  let mio = x!.intento_at as string | null;
  if (mio && Date.now() - Date.parse(mio) < 4 * MIN) return null;
  const pon = async (v: string | null) => {
    const q = db.from("mkt_onboardings").update({ intento_at: v }).eq("id", id).neq("estado", "anulado");
    const { data, error } = await (mio ? q.eq("intento_at", mio) : q.is("intento_at", null)).select("intento_at"); mal(error);
    if (data?.length) mio = data[0].intento_at; return !!data?.length;
  };
  return (await pon(iso())) ? { sigo: () => pon(iso()), suelta: async () => { await pon(null); } } : null;
}
async function una(o: Onb, a: Accion, resp: Vivo["respuestas"], aMano = false) {
  if (!cumple(a.si, resp)) { if (a.tipo === "grupo" && !o.grupo.jid) await guardarGrupo(o, { ...o.grupo, no: true }); await poner(o, "acciones", a.id, { ok: true, detalle: "No hacía falta en este caso", at: iso() }); return; }
  await poner(o, "acciones", a.id, { ok: null, detalle: "En marcha…", at: iso() });
  const r = await hacer(o, a, resp, aMano).catch((e) => { console.error("acción", a.tipo, err(e)); return { ok: false, detalle: err(e) }; });
  await poner(o, "acciones", a.id, { ...r, at: iso() });
}
/** Una regla, desde donde se quedara hasta la siguiente espera. */
async function regla(o: Onb, r: Regla, nueva: boolean, resp: Vivo["respuestas"], sigo: () => Promise<boolean>): Promise<boolean> {
  const antes = o.privado["m:" + r.id] as Marcha | undefined;
  let m: Marcha = nueva || !antes ? { at: iso(), i: 0, n: (antes?.n ?? 0) + 1 } : antes;
  const guarda = async (x: Marcha) => { m = x; o.privado["m:" + r.id] = x; await poner(o, "privado", "m:" + r.id, x); };
  if (nueva) await guarda(m); else if (m.hasta) { await poner(o, "acciones", r.haz[m.i].id, { ok: true, detalle: "Espera terminada", at: iso() }); await guarda({ ...m, i: m.i + 1, hasta: null }); }
  // Un recordatorio que esperaba se deja si ya se ha movido.
  if (r.cuando.t === "parado" && !nueva && (o.estado !== "en_curso" || Object.values(o.pasos).some((h) => h && h.at > m.at))) { await guarda({ ...m, fin: true, hasta: null }); return true; }
  for (; m.i < r.haz.length; await guarda({ ...m, i: m.i + 1 })) {
    if (!(await sigo())) return false;
    const a = r.haz[m.i], ya = o.acciones[a.id];
    if (a.tipo === "esperar") {
      if (!cumple(a.si, resp)) { await una(o, a, resp); continue; }
      const hasta = espera(a, Date.now()); await poner(o, "acciones", a.id, { ok: null, detalle: `Sigue el ${new Date(hasta).toLocaleString("es-ES", { timeZone: ZONA, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`, at: iso() });
      await guarda({ ...m, hasta }); return true;
    }
    // Lo que se manda solo se intenta una vez: si se cortó a medias, lo decide el equipo.
    if (ya?.ok === null && ya.at >= m.at && ["mensaje", "email", "webhook", "grupo"].includes(a.tipo)) { await poner(o, "acciones", a.id, { ok: false, detalle: "Se cortó a medias: comprueba si salió antes de repetirlo", at: iso() }); continue; }
    if (ya && ya.ok !== null && ya.at >= m.at) continue;
    await una(o, a, resp);
  }
  await guarda({ ...m, fin: true, hasta: null });
  return true;
}
/** Mueve la automatización de un cliente: todo lo que toque ahora, en orden. */
async function correr(id: string) {
  const t = await turno(id); if (!t) return;
  for (let k = 0; k < 20; k++) {
    const o = await releer(id); if (o.estado === "anulado") break;
    const v = await repasar(o); await siAcaba(o);
    const x = tocan(o.contenido, momento(o), Date.now())[0]; if (!x) break;
    if (!(await regla(o, x.r, x.nueva, v.respuestas, t.sigo))) return;
  }
  await t.suelta();
  const o = await releer(id), m = momento(o), ahora = Date.now();
  // Lo que haya pasado mientras se soltaba el turno.
  if (o.estado !== "anulado" && tocan(o.contenido, m, ahora).length) return void aparte(correr(id));
  if (o.estado === "terminado") { const falta = pendiente(o.contenido, m, ahora); if (falta === !!o.acciones_at) { const { error } = await db.from("mkt_onboardings").update({ acciones_at: falta ? null : iso() }).eq("id", id); mal(error); } }
}

// ───── Equipo ─────
async function sesion(req: Request) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const { data, error } = await db.auth.getUser(jwt);
  if (!jwt || error || !data.user) throw new Aviso("Tu sesión ha caducado: vuelve a entrar", 401);
  // Con su sesión: así mandan los permisos de la base de datos.
  return { uid: data.user.id, suya: createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { authorization: `Bearer ${jwt}` } } }) };
}
async function suyo(req: Request, id: unknown): Promise<Onb> {
  const s = await sesion(req);
  if (!UUID.test(String(id))) throw new Aviso("Falta el onboarding");
  const { data: ve } = await s.suya.from("mkt_onboardings").select("id,empresa_id,compra_id").eq("id", id).maybeSingle();
  if (!ve) throw new Aviso("Ese onboarding no existe o no lo puedes ver", 404);
  const { data: ok, error } = await s.suya.rpc("mkt_ctr_envia", { eid: ve.empresa_id, p_compra: ve.compra_id }); mal(error);
  if (!ok) throw new Aviso("No tienes permiso para este onboarding", 403);
  return await releer(String(id));
}
async function borrador(req: Request, p: P) {
  const s = await sesion(req), eid = String(p.empresa), compra = String(p.compra), plantilla = String(p.plantilla);
  if (![eid, compra, plantilla].every((x) => UUID.test(x))) throw new Aviso("Faltan datos");
  const { data: v, error } = await s.suya.rpc("mkt_onb_ventas", { eid, p_compra: compra }); mal(error);
  const venta = (v as Fila[] | null)?.[0]; if (!venta) throw new Aviso("Esa venta no existe o no la puedes llevar", 403);
  const { data: pl, error: e2 } = await db.from("mkt_onb_plantillas").select("id,nombre,contenido").eq("empresa_id", eid).eq("id", plantilla).eq("archivada", false).maybeSingle(); mal(e2);
  if (!pl) throw new Aviso("Ese onboarding ya no existe");
  const contenido = sinOcultos(conBase(pl.contenido));
  if (!contenido.pasos.length) throw new Aviso("Ese onboarding no tiene pasos");
  const fila = { empresa_id: eid, plantilla_id: pl.id, persona_id: venta.persona_id, compra_id: compra, titulo: pl.nombre, programa: venta.programa ?? "", cliente_nombre: corto(venta.nombre, 160) || "Cliente", cliente_email: corto(venta.email, 200) || null,
    cliente_telefono: corto(venta.telefono, 40) || null, coach: corto(venta.coach, 120) || null, inicio: venta.inicio, contenido, creado_por: s.uid };
  return { fila, o: { ...fila, id: "", token: "", pasos: {}, grupo: {}, acciones: {}, privado: {}, created_at: iso() } as unknown as Onb };
}
/** Solo quien puede cambiar los onboardings: cada vez que se usa la IA tiene un coste. */
async function cambia(req: Request, eid: string) {
  await sesion(req); if (!UUID.test(eid)) throw new Aviso("Falta la empresa");
  if (!(await edita(req, eid, ["productos"]))) throw new Aviso("No tienes permiso para cambiar los onboardings", 403);
}
async function ilustrar(req: Request, p: P) {
  const eid = String(p.empresa), que = corto(p.que, 700); await cambia(req, eid);
  if (que.length < 4) throw new Aviso("Di qué hay que dibujar");
  try { return await dibujar(db, eid, que); } catch (e) { console.error("dibujar", err(e)); throw new Aviso(`La IA no ha podido hacer el dibujo: ${err(e)}`); }
}
/** Para verlo en el editor: con un cliente inventado y lo que se quiera que haya dicho. No manda nada. */
async function ejemplo(req: Request, p: P): Promise<Escrito> {
  const eid = String(p.empresa), x = (p.a ?? {}) as Fila, dice = String(p.dice ?? "").trim().slice(0, 1500); await cambia(req, eid);
  const a = { texto: String(x.texto ?? "").slice(0, 4000), ia: { di: String(x.ia?.di ?? "").slice(0, 1000), parar: !!x.ia?.parar }, a: x.a === "grupo" ? "grupo" as const : "cliente" as const, media: x.media as Media | null };
  if (!a.texto.trim()) throw new Aviso("Escribe antes el mensaje");
  const contacto = a.a === "grupo" ? "x@g.us" : "34600000000", ayer = Date.now() - 86_400_000, dichos: Dicho[] = dice ? [{ at: new Date(ayer - MIN).toISOString(), nos: true, texto: "¡Hola! ¿Qué tal, cómo lo llevas?", contacto }, { at: new Date(ayer).toISOString(), nos: false, texto: dice, contacto, autor_tel: "34600000000" }] : [];
  try { return await redacta(eid, a, { firma: "", vars: EJEMPLO, hechos: [], faltan: ((Array.isArray(p.pasos) ? p.pasos : []) as unknown[]).slice(0, 20).map((t) => rellenar(corto(t, 120), EJEMPLO)), charla: charla(dichos, "34600000000"), parar: a.ia.parar }); }
  catch (e) { console.error("ejemplo", err(e)); throw new Aviso(`La IA no ha podido escribirlo: ${err(e)}. Si pasa con un cliente, sale tu texto.`); }
}
async function preparar(req: Request, p: P) {
  const { o } = await borrador(req, p);
  // Con el grupo ya creado en la reserva no hay nada que elegir.
  if (!grupoDe(o.contenido) || (await enEspera(o))?.grupo.jid) return { grupo: null };
  const [pl, previo] = await Promise.all([planGrupo(o), grupoPrevio(o)]);
  return { grupo: { crea: pl.creador ? nombreNum(pl.creador) : null, entran: pl.entran.map((e) => ({ quien: e.quien, clave: e.clave, admin: pl.admins.some((t) => tel9(t) === tel9(e.tel)) })), sin_tel: pl.sinTel, previo: previo ? previo.nombre : null } };
}
async function emailEnlace(o: Onb): Promise<boolean> {
  if (!emailValido(o.cliente_email)) return false;
  const a = accionesDe(o.contenido).find((x) => x.tipo === "email" && x.a === "cliente"), suyo = a?.tipo === "email" && a.texto.trim() ? a : null;
  return await enviarEmail(db, o.empresa_id, { para: o.cliente_email, asunto: rellenar(suyo?.asunto || "Tus primeros pasos", varsDe(o)), texto: suyo ? rellenar(suyo.texto, varsDe(o)) : `¡Hola, ${varsDe(o).nombre}!\n\nEstos son tus primeros pasos para empezar${o.programa ? ` *${o.programa}*` : ""}. Los puedes hacer desde el móvil y volver cuando quieras con este mismo enlace.`, boton: { url: enlaceDe(o), t: "Empezar" }, adjunto: null })
    .catch((e) => { console.error("email", err(e)); return false; });
}
/** El que se quedó solo con su grupo al pagar la reserva: el de esta venta o, si la reserva se deshizo y se volvió a vender, el que quedó suelto de esa persona. */
async function enEspera(o: Pick<Onb, "empresa_id" | "compra_id" | "persona_id">): Promise<Onb | null> {
  if (!o.persona_id) return null;
  const { data, error } = await db.from("mkt_onboardings").select("*").eq("empresa_id", o.empresa_id).eq("persona_id", o.persona_id).eq("estado", "en_curso").eq("contenido->>soloGrupo", "true").order("created_at", { ascending: false }).limit(10); mal(error);
  const xs = (data ?? []) as Fila[], x = xs.find((y) => y.compra_id === o.compra_id) ?? xs.find((y) => !y.compra_id);
  return x ? alDia(x) : null;
}
const creandose = (g: Grupo) => g.estado === "creando" && Date.now() - Date.parse(g.at ?? "") < 5 * MIN;
/** Ha pagado una reserva: se crea su grupo y nada más. */
async function reservar(req: Request, p: P) {
  const { fila, o: b } = await borrador(req, p), ya = await enEspera(b), contenido = { ...fila.contenido, soloGrupo: true };
  if (ya && creandose(ya.grupo)) return { id: ya.id };
  const { data, error } = ya ? await db.from("mkt_onboardings").update({ ...fila, contenido }).eq("id", ya.id).eq("contenido->>soloGrupo", "true").select("id").maybeSingle() : await db.from("mkt_onboardings").insert({ ...fila, contenido, grupo: {} }).select("id").single();
  if (error?.code === "23505" || (!error && !data)) throw new Aviso("Esta venta ya tiene un onboarding en marcha");
  mal(error);
  const id = data!.id as string, a = grupoDe(contenido) ?? { id: "grupo", tipo: "grupo" as const, ...GRUPO_BASE };
  // Lo ha pedido el closer: no cuenta la condición «Solo si», que depende de lo que el cliente aún no ha contestado.
  if (!ya?.grupo.jid) aparte((async () => {
    const o = await releer(id); await poner(o, "acciones", a.id, { ok: null, detalle: "En marcha…", at: iso() });
    const r = await hacer(o, a, {}, true).catch((e) => ({ ok: false, detalle: err(e) })); await poner(o, "acciones", a.id, { ...r, at: iso() });
  })());
  return { id };
}
async function crear(req: Request, p: P) {
  const { fila, o: b } = await borrador(req, p), g: Grupo = p.grupo === "no" ? { no: true } : p.grupo === "previo" || p.grupo === "nuevo" ? { modo: p.grupo } : {}, ya = await enEspera(b);
  if (ya) {
    const { data: c, error: e0 } = await db.from("mkt_compras").select("estado").eq("id", fila.compra_id).single(); mal(e0);
    if (c!.estado !== "activa") throw new Aviso("Todavía es una reserva: su onboarding empieza al marcar la venta como cerrada");
    if (creandose(ya.grupo)) throw new Aviso("Se está creando su grupo de WhatsApp. Prueba otra vez en un momento.");
  }
  // Con reserva se sigue con el mismo: conserva su grupo y cuenta desde hoy.
  const { data, error } = ya ? await db.from("mkt_onboardings").update({ ...fila, created_at: iso(), ...(ya.grupo.jid ? {} : { grupo: g }) }).eq("id", ya.id).eq("contenido->>soloGrupo", "true").select("*").maybeSingle()
    : await db.from("mkt_onboardings").insert({ ...fila, grupo: g }).select("*").single();
  if (error?.code === "23505" || (!error && !data)) throw new Aviso("Esta venta ya tiene un onboarding en marcha");
  mal(error);
  // En la reserva muchas veces no se sabía el coach: entra ahora, antes de que se le escriba.
  aparte((async () => { if (ya?.grupo.jid) await montarGrupo(data!.id, "faltan").catch((e) => console.error("faltan", err(e))); await correr(data!.id); })());
  const hace = b.contenido.flujo.filter((r) => r.cuando.t === "empieza").flatMap((r) => r.haz).filter((a) => a.tipo !== "esperar" && !(a.tipo === "grupo" && (g.no || ya?.grupo.jid))).map((a) => resumenAccion(a));
  return { id: data!.id, enlace: enlaceDe(data!), hace, email: null, para: null };
}
/** Sin venta ni ficha: su enlace, con el contrato que se acaba de preparar para él y, si se pide, lo automático. */
async function enlaceSuelto(req: Request, p: P) {
  const s = await sesion(req), eid = String(p.empresa), nombre = corto(p.nombre, 160), telefono = corto(p.telefono, 40) || null, email = corto(p.email, 200) || null, auto = p.auto === true;
  if (![eid, String(p.plantilla)].every((x) => UUID.test(x))) throw new Aviso("Faltan datos");
  const { data: puede, error } = await s.suya.rpc("mkt_ctr_envia", { eid, p_compra: null }); mal(error);
  if (!puede) throw new Aviso("No tienes permiso para sacar enlaces", 403);
  if (!nombre) throw new Aviso("Pon su nombre");
  if (telefono && telWa(telefono).length < 9) throw new Aviso("Ese teléfono no es válido");
  if (email && !emailValido(email)) throw new Aviso("Ese email no es válido");
  if (auto && !telefono) throw new Aviso("Para el grupo y los mensajes hace falta su teléfono");
  const { data: pl, error: e2 } = await db.from("mkt_onb_plantillas").select("id,nombre,contenido").eq("empresa_id", eid).eq("id", String(p.plantilla)).eq("archivada", false).maybeSingle(); mal(e2);
  if (!pl) throw new Aviso("Ese onboarding ya no existe");
  const contrato = p.contrato ? String(p.contrato) : null;
  if (contrato) {
    if (!UUID.test(contrato)) throw new Aviso("Ese contrato no vale");
    const { data: k, error: e4 } = await db.from("mkt_contratos").select("id").eq("id", contrato).eq("empresa_id", eid).eq("creado_por", s.uid).eq("para", "cliente").is("compra_id", null).in("estado", ["enviado", "visto"]).maybeSingle(); mal(e4);
    if (!k) throw new Aviso("Ese contrato ya no vale: prepara otro");
  }
  const contenido = sinVenta(sinOcultos(conBase(pl.contenido)), auto, contrato), hay = (t: Paso["tipo"]) => contenido.pasos.some((x) => x.tipo === t);
  if (!contenido.pasos.length) throw new Aviso("Quitando el contrato, ese onboarding no tiene pasos");
  // La reserva se reconoce por su teléfono o su email; la evaluación los pregunta.
  if (hay("cita") && !hay("evaluacion") && !telefono && !email) throw new Aviso("Pon su teléfono o su email: sin él no se sabe si ha reservado la llamada");
  const { data, error: e3 } = await db.from("mkt_onboardings").insert({ empresa_id: eid, plantilla_id: pl.id, titulo: pl.nombre, programa: corto(p.programa, 160), cliente_nombre: nombre, cliente_email: email, cliente_telefono: telefono, coach: corto(p.coach, 120) || null, contenido, creado_por: s.uid }).select("*").single(); mal(e3);
  if (auto) aparte(correr(data!.id));
  return { id: data!.id, enlace: enlaceDe(data!), hace: contenido.flujo.filter((r) => r.cuando.t === "empieza").flatMap((r) => r.haz).filter((a) => a.tipo !== "esperar").map((a) => resumenAccion(a)) };
}
/** La evaluación inicial es de salud: solo la ven los mismos que ven sus fotos. */
async function respuestas(req: Request, p: P) {
  const o = await suyo(req, p.id), s = await sesion(req);
  const ve = await Promise.all(["crm_clientes", "clientes", "productos"].map(async (ap) => { const { data, error } = await s.suya.rpc("mkt_ve_apartado", { eid: o.empresa_id, ap }); mal(error); return !!data; })), salud = ve.some(Boolean);
  const v = await repasar(o);
  return { texto: await resumen(o, v.respuestas, salud), salud: !salud && o.contenido.pasos.some((x) => x.tipo === "evaluacion" && v.respuestas[x.id]) };
}
async function grupo(req: Request, p: P) {
  const o = await suyo(req, p.id), modo = String(p.modo);
  if (o.estado === "anulado") throw new Aviso("Este onboarding está anulado");
  if (modo === "dentro") { if (o.grupo.estado !== "esperando") throw new Aviso("El grupo no está esperando a nadie"); await entro(o); }
  else if (modo === "nuevo" || modo === "previo" || modo === "enlace" || modo === "faltan") {
    if (o.grupo.estado === "creando" && Date.now() - Date.parse(o.grupo.at ?? "") < 5 * MIN) throw new Aviso("Se está creando: espera un momento");
    if (modo !== "faltan" && o.grupo.jid) throw new Aviso("Ya tiene grupo");
    await montarGrupo(o.id, modo, String(p.url ?? ""));
    const n = await releer(o.id), a = grupoDe(n.contenido);
    if (a && n.grupo.jid && n.acciones[a.id]?.ok === false) await poner(n, "acciones", a.id, { ok: true, detalle: `Grupo «${n.grupo.nombre}»`, at: iso() });
  } else throw new Aviso("No sé qué hacer con el grupo");
  return { grupo: (await releer(o.id)).grupo };
}
async function marcar(req: Request, p: P) {
  const o = await suyo(req, p.id), paso = o.contenido.pasos.find((x) => x.id === p.paso);
  if (!paso) throw new Aviso("Ese paso ya no existe");
  if (o.estado !== "en_curso") throw new Aviso("Este onboarding ya no está en marcha");
  await poner(o, "pasos", paso.id, p.hecho ? { at: iso(), por: "equipo" } : null);
  const n = await releer(o.id); await repasar(n);
  const terminado = await siAcaba(n); mover(n);
  return { terminado };
}
async function repetir(req: Request, p: P) {
  const o = await suyo(req, p.id), a = accionesDe(o.contenido).find((x) => x.id === p.que);
  if (!a || a.tipo === "esperar" || a.tipo === "grupo" || o.estado === "anulado" || o.acciones[a.id]?.ok !== false) throw new Aviso("Eso no se puede repetir");
  const t = await turno(o.id); if (!t) throw new Aviso("Se está moviendo ahora mismo: prueba en un minuto");
  try { const n = await releer(o.id), v = await repasar(n); await una(n, a, v.respuestas, true); } finally { await t.suelta(); }
  return { accion: (await releer(o.id)).acciones[a.id] };
}
/** «Ya lo he hecho yo»: deja de salir como fallido y no se repite. */
async function amano(req: Request, p: P) {
  const o = await suyo(req, p.id), a = accionesDe(o.contenido).find((x) => x.id === p.que);
  if (!a || a.tipo === "grupo" || o.acciones[a.id]?.ok !== false) throw new Aviso("Eso ya no está pendiente");
  await poner(o, "acciones", a.id, { ok: true, detalle: "Hecho a mano", at: iso() });
  return { ok: true };
}
async function anular(req: Request, p: P) {
  const o = await suyo(req, p.id);
  const { error } = await db.from("mkt_onboardings").update({ estado: "anulado" }).eq("id", o.id); mal(error);
  // El contrato que se preparó solo para este enlace se anula con él, y así no se le recuerda. Lo firmado no cambia.
  const delEnlace = o.compra_id ? null : o.contenido.pasos.find((x) => x.contrato)?.contrato;
  if (delEnlace) {
    const { data: k, error: e2 } = await db.from("mkt_contratos").update({ estado: "anulado" }).eq("id", delEnlace).in("estado", ["enviado", "visto", "caducado"]).select("id"); mal(e2);
    if (k?.length) await db.from("mkt_ctr_eventos").insert({ empresa_id: o.empresa_id, contrato_id: delEnlace, tipo: "anulado", datos: { motivo: "Se ha anulado su onboarding" }, por: (await sesion(req)).uid });
  }
  return { ok: true };
}

// ───── Cliente ─────
async function porEnlace(t: unknown, vivo = true): Promise<Onb> {
  if (!/^[0-9a-f]{48}$/.test(String(t))) throw new Aviso("Este enlace no es válido", 404);
  const { data, error } = await db.from("mkt_onboardings").select("*").eq("token", String(t)).maybeSingle(); mal(error);
  if (!data) throw new Aviso("Este enlace no es válido", 404);
  const o = alDia(data);
  if (vivo && o.estado !== "en_curso") throw new Aviso(o.estado === "anulado" ? "Este enlace ya no está activo. Escríbenos." : "Ya has terminado todos tus pasos", 409);
  return o;
}
function pasoAbierto(o: Onb, id: unknown, tipo?: Paso["tipo"]): Paso {
  const p = o.contenido.pasos.find((x) => x.id === id);
  if (!p || (tipo && p.tipo !== tipo)) throw new Aviso("Ese paso ya no existe");
  if (!abierto(o.contenido, o.pasos, p.id)) throw new Aviso("Haz antes los pasos anteriores");
  return p;
}
const esVideo = (p: Paso, k: { video?: boolean }) => p.tipo === "ejercicios" || !!k.video;
const archivosDe = async (o: Onb) => { const { data, error } = await db.from("mkt_onb_archivos").select("id,paso,pieza,nombre,ruta,listo").eq("onboarding_id", o.id).order("created_at"); mal(error); return data ?? []; };
/** Si al empezar aún no había app, la que tenga ahora su onboarding: así les sale también a los que ya estaban. */
async function appDe(o: Onb): Promise<Contenido["app"]> {
  if (hayApp(o.contenido.app) || !o.plantilla_id) return o.contenido.app;
  const { data } = await db.from("mkt_onb_plantillas").select("contenido").eq("id", o.plantilla_id).maybeSingle(), a = data?.contenido?.app;
  return hayApp(a) ? a : o.contenido.app;
}
async function leer(p: P) {
  const o = await porEnlace(p.t, false);
  if (o.estado === "anulado") return { estado: "anulado" };
  if (!o.visto_at) await db.from("mkt_onboardings").update({ visto_at: iso() }).eq("id", o.id).is("visto_at", null);
  const v = await repasar(o); await siAcaba(o); mover(o);
  aparte(mirarGrupo(o, 20_000));
  const c = o.contenido, r = (t?: string) => rellenar(t ?? "", varsDe(o)), de = (k: "formulario" | "guia" | "agenda") => c.pasos.map((x) => x[k]).filter((x): x is string => !!x);
  const [app, arch, fs, gs, ags] = await Promise.all([appDe(o), c.pasos.some((x) => x.tipo === "archivos" || x.tipo === "ejercicios") ? archivosDe(o) : [],
    de("formulario").length ? db.from("mkt_frm_formularios").select("id,slug,activo").eq("empresa_id", o.empresa_id).in("id", de("formulario")).then((x) => x.data ?? []) : [],
    de("guia").length ? db.from("mkt_onb_guias").select("id,pantallas").eq("empresa_id", o.empresa_id).in("id", de("guia")).then((x) => x.data ?? []) : [],
    de("agenda").length ? db.from("mkt_agendas").select("id,slug,activo").eq("empresa_id", o.empresa_id).in("id", de("agenda")).then((x) => x.data ?? []) : []]);
  const suGuia = (x: Paso) => rellenarPantallas((gs.find((y) => y.id === x.guia)?.pantallas ?? []).map(pantallaAlDia), varsDe(o));
  const pasos = c.pasos.map((x) => {
    const hecho = !!v.hechos[x.id], ok = abierto(c, v.hechos, x.id), base = { id: x.id, tipo: x.tipo, titulo: r(x.titulo), texto: r(x.texto), opcional: !!x.opcional, hecho, abierto: ok };
    if (!ok) return base;
    if (x.tipo === "formulario") { const f = fs.find((y) => y.id === x.formulario && y.activo); return { ...base, enlace: f && !hecho ? `/f/${f.slug}?onb=${o.id}&volver=${o.token}` : null }; }
    if (x.tipo === "contrato") return { ...base, enlace: !hecho && v.contrato?.vale ? `/firma/${v.contrato.token}?volver=${o.token}` : null };
    if (x.tipo === "archivos" || x.tipo === "ejercicios") return { ...base, pantallas: x.guia ? suGuia(x) : undefined, piezas: (x.piezas ?? []).map((k) => ({ id: k.id, t: r(k.t), opcional: !!k.opcional, foto: !!k.pose, video: esVideo(x, k), url: k.url, texto: r(k.texto), archivos: arch.filter((a) => a.listo && a.paso === x.id && a.pieza === k.id).map((a) => ({ id: a.id, nombre: a.nombre })) })) };
    if (x.tipo === "video") return { ...base, url: x.url, entero: !!x.entero };
    if (x.tipo === "intermedio") return { ...base, url: x.url, imagen: x.imagen, boton: r(x.boton) };
    if (x.tipo === "guia") return { ...base, pantallas: suGuia(x) };
    if (x.tipo === "cita") { const a = ags.find((y) => y.id === x.agenda && y.activo); return { ...base, enlace: a && !hecho ? `/r/${a.slug}?volver=${o.token}` : null }; }
    if (x.tipo === "grupo") return { ...base, enlace: o.grupo.url && !hecho ? o.grupo.url : null };
    if (x.tipo === "enlace") return { ...base, url: x.url, boton: r(x.boton) };
    if (x.tipo === "confirmar") return { ...base, boton: r(x.boton) };
    return base;
  });
  const g = o.grupo;
  return { estado: o.estado, titulo: r(c.bienvenida.titulo), texto: r(c.bienvenida.texto), pasos, fin: { titulo: r(c.fin.titulo), texto: r(c.fin.texto) }, app, avance: avance(c, v.hechos),
    grupo: g.estado === "esperando" && g.url && !g.entro_at && !c.pasos.some((x) => x.tipo === "grupo") ? { url: g.url } : null, datos: { nombre: o.cliente_nombre, email: o.cliente_email ?? "", tel: o.cliente_telefono ?? "" } };
}
async function cerrarPaso(o: Onb, id: string) { await poner(o, "pasos", id, { at: iso(), por: "cliente" }); const n = await releer(o.id); await repasar(n); const terminado = await siAcaba(n); mover(n); return { ok: true, terminado }; }
async function hecho(p: P) {
  const o = await porEnlace(p.t); await repasar(o);
  const x = pasoAbierto(o, p.paso);
  if (x.tipo === "archivos" || x.tipo === "ejercicios") { const a = await archivosDe(o), f = (x.piezas ?? []).find((k) => !k.opcional && !a.some((y) => y.listo && y.paso === x.id && y.pieza === k.id)); if (f) throw new Aviso(`Falta subir: ${rellenar(f.t, varsDe(o))}`); }
  else if (x.tipo === "grupo") {
    if (!o.grupo.jid || o.grupo.estado === "creando") throw new Aviso("Tu grupo se está preparando. Prueba en un rato.");
    const wa = await whatsapp(o.empresa_id), n = wa.nums.find((y) => y.herramienta === o.grupo.numero), den = n ? await leerDentro(wa.de(n).evo, wa.de(n).ins, o.grupo.jid).catch(() => null) : null;
    if (den && estaDentro(den, o.cliente_telefono, o.grupo.seremos) === false) throw new Aviso("Aún no te vemos dentro. Entra con el botón y vuelve a probar.");
    if (o.grupo.estado === "esperando") aparte(entro(o));
  }
  else if (!["video", "guia", "texto", "app", "enlace", "confirmar", "intermedio"].includes(x.tipo)) throw new Aviso("Este paso se marca solo al terminarlo");
  return await cerrarPaso(o, x.id);
}
async function evaluacion(p: P) {
  const o = await porEnlace(p.t); await repasar(o);
  const x = pasoAbierto(o, p.paso, "evaluacion"), dado = (p.a ?? {}) as Fila, a: Fila = {};
  // Solo las preguntas que existen, con su tipo.
  const qs = SECCIONES_EV.flatMap((s) => s.preguntas), sabe: Fila = { nombre: o.cliente_nombre, email: o.cliente_email, tel: o.cliente_telefono }, tiene = Object.keys(sabe).filter((k) => sabe[k]);
  for (const q of qs) {
    const v = dado[q.id], ok = q.tipo === "check" && !q.enTexto ? (Array.isArray(v) ? v.map((y) => corto(y, 200)).filter(Boolean).slice(0, 60) : []) : String(v ?? "").trim().slice(0, 5000);
    if (ok.length) a[q.id] = ok;
    if (q.noDecir && dado[q.noDecir.id] === "Sí") a[q.noDecir.id] = "Sí";
    if (q.tipo === "comidas") { const h = corto(dado.horasComida, 200); if (h) a.horasComida = h; }
  }
  for (const k of tiene) a[k] = sabe[k];
  for (const q of qs) { const m = toca(q, a, tiene) && pega(q, a, hoyMadrid()); if (m) throw new Aviso(`${q.texto} ${m}`); }
  Object.assign(a, { afecta: a.afecta ?? "No" }); const limpias = cerrar(a, hoyMadrid()); for (const k of Object.keys(a)) if (!(k in limpias)) delete a[k]; Object.assign(a, limpias);
  await poner(o, "privado", "evaluacion", { ...(o.privado.evaluacion ?? {}), [x.id]: a });
  await saber(o, { email: a.email, telefono: a.tel });
  const c = await fichaDe(o);
  if (c) {
    // Lo que el equipo ya hubiera puesto en su ficha se queda; solo se rellena lo vacío.
    const nutri = conEvaluacion(nutriDe(c), a), d = datosIniciales(c, a, hoyMadrid()), n = aFila("clients", o.empresa_id, d as Doc), antes = aFila("clients", o.empresa_id, c);
    await cambiarFicha(o, c.id, Object.fromEntries(["email", "telefono", "objetivo", "sexo", "nacimiento", "edad", "altura", "alergias"].filter((k) => n[k] !== antes[k] && n[k] != null).map((k) => [k, n[k]])));
    const { error } = await db.rpc("mkt_onb_ficha", { p_cliente: c.id, p_extra: { nutri } }); mal(error);
    if (d.metrics?.[0]?.weight && !(c.metrics ?? []).length) { const { error: e2 } = await db.from("mkt_cl_medidas").insert({ empresa_id: o.empresa_id, cliente_id: c.id, fecha: d.metrics[0].date, peso: d.metrics[0].weight }); if (e2) console.error("medida", e2.message); }
  }
  return await cerrarPaso(o, x.id);
}
/** Pasa a texto lo que ha contestado hablando, para que lo repase. El audio no se guarda. */
async function dictar(p: P) {
  const o = await porEnlace(p.t), x = pasoAbierto(o, p.paso, "evaluacion"), q = SECCIONES_EV.flatMap((s) => s.preguntas).find((y) => y.id === p.pregunta && y.audio), b = String(p.audio ?? "");
  if (!q || o.pasos[x.id]) throw new Aviso("Esa pregunta ya no está abierta");
  if (!b || b.length > 14_000_000) throw new Aviso("Ese audio es demasiado largo. Grábalo en trozos.");
  const n = Number((o.privado.audios as Fila | undefined)?.n) || 0; if (n >= 60) throw new Aviso("Has mandado muchos audios. Sigue escribiendo, por favor.");
  await poner(o, "privado", "audios", { n: n + 1 });
  const mime = /^(audio|video)\/[a-z0-9.+-]+$/i.test(String(p.mime)) ? String(p.mime) : "audio/webm", mal = "No hemos podido pasar tu audio a texto. Prueba otra vez o escríbelo.";
  let blob: Blob; try { blob = new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], { type: mime }); } catch { throw new Aviso(mal); }
  const r = await transcribir(db, o.empresa_id, { blob, mime, que: `Es la respuesta hablada de una persona a esta pregunta: «${q.texto}».` }, 90e3).catch((e) => { console.error("dictar", err(e)); throw new Aviso(mal, 503); });
  const texto = r.lineas.map((l) => l.t).join(" ").trim().slice(0, 5000);
  if (!texto) throw new Aviso("No se te oye. Acércate al micrófono y prueba otra vez, o escríbelo.");
  return { texto };
}
async function subir(p: P) {
  const o = await porEnlace(p.t); await repasar(o);
  const x = pasoAbierto(o, p.paso), k = (x.piezas ?? []).find((y) => y.id === p.pieza), bytes = Number(p.bytes) || 0, nombre = corto(p.nombre, 160) || "archivo", mime = corto(p.mime, 100);
  if (!k) throw new Aviso("Eso ya no hace falta subirlo");
  if (!bytes || bytes > MAX_BYTES) throw new Aviso(esVideo(x, k) ? "Ese vídeo pesa más de 50 MB. Grábalo aquí con «Grabar vídeo» o recórtalo un poco." : "El archivo puede ocupar como mucho 50 MB");
  if (esVideo(x, k) && !/^video\//.test(mime) && !/\.(mp4|mov|m4v|webm|3gp)$/i.test(nombre)) throw new Aviso("Aquí tiene que ir un vídeo");
  if (k.pose && !/^image\//.test(mime)) throw new Aviso("Aquí tiene que ir una foto");
  if ((await archivosDe(o)).length >= MAX_ARCHIVOS) throw new Aviso("Has subido demasiados archivos. Escríbenos y te ayudamos.");
  const ext = (nombre.match(/\.([a-z0-9]{1,8})$/i)?.[1] ?? "bin").toLowerCase(), ruta = `${o.empresa_id}/${o.id}/${crypto.randomUUID()}.${ext}`;
  const { data: f, error } = await db.from("mkt_onb_archivos").insert({ empresa_id: o.empresa_id, onboarding_id: o.id, paso: x.id, pieza: k.id, ruta, nombre, mime, bytes }).select("id").single(); mal(error);
  const { data: u, error: e2 } = await db.storage.from(CUBO).createSignedUploadUrl(ruta); mal(e2);
  return { id: f!.id, url: u!.signedUrl };
}
async function borrarArchivos(o: Onb, fs: { id: string; ruta: string }[]) {
  if (!fs.length) return;
  const { error } = await db.storage.from(CUBO).remove(fs.map((f) => f.ruta)); mal(error);
  const { error: e2 } = await db.from("mkt_onb_archivos").delete().in("id", fs.map((f) => f.id)); mal(e2);
  const c = await fichaDe(o); if (c) { const { error: e3 } = await db.rpc("mkt_onb_ficha", { p_cliente: c.id, p_quitar: fs.map((f) => f.id) }); mal(e3); }
}
async function subido(p: P) {
  const o = await porEnlace(p.t), todos = await archivosDe(o), f = todos.find((x) => x.id === p.id);
  if (!f) throw new Aviso("No encuentro ese archivo: súbelo otra vez");
  if (f.listo) return { ok: true };
  const { data: info, error } = await db.storage.from(CUBO).info(f.ruta);
  if (error || !info) throw new Aviso("El archivo no ha llegado entero: súbelo otra vez");
  const paso = o.contenido.pasos.find((x) => x.id === f.paso), k = paso?.piezas?.find((y) => y.id === f.pieza), mini = String(p.mini ?? "");
  // Una foto con pose, o un vídeo, sustituye al anterior que subió aquí.
  if (paso && k && (k.pose || esVideo(paso, k))) await borrarArchivos(o, todos.filter((x) => x.id !== f.id && x.listo && x.paso === f.paso && x.pieza === f.pieza));
  const { error: e2 } = await db.from("mkt_onb_archivos").update({ listo: true }).eq("id", f.id); mal(e2);
  if (k?.pose && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(mini) && mini.length < 600_000) {
    const c = await fichaDe(o);
    if (c) { const { error: e3 } = await db.rpc("mkt_onb_ficha", { p_cliente: c.id, p_fotos: [{ date: hoyMadrid(), src: mini, pose: k.pose, onb: f.id }] }); mal(e3); }
  }
  return { ok: true };
}
async function quitar(p: P) {
  const o = await porEnlace(p.t), f = (await archivosDe(o)).find((x) => x.id === p.id);
  if (f && o.pasos[f.paso]) throw new Aviso("Ese paso ya está hecho");
  if (f) await borrarArchivos(o, [f]);
  return { ok: true };
}

// ───── Programas enlazados ─────
/** Deja apuntado el programa que viene después. Cada programa espera una sola vez por clienta. */
async function apuntarSiguiente(eid: string, cliente: string, s: Siguiente | null) {
  if (!s) return;
  const { data: ya, error } = await db.from("mkt_cl_siguientes").select("id").eq("cliente_id", cliente).eq("programa_id", s.programId).is("puesto_el", null).limit(1); mal(error);
  const { error: e2 } = await db.from("mkt_cl_siguientes").upsert(aFila("nexts", eid, { id: ya?.[0]?.id ?? crypto.randomUUID(), clientId: cliente, ...s })); mal(e2);
}
/** Pone en el calendario los que ya tocan. Si se corta a medias, la siguiente vez sigue donde estaba sin repetir tareas. */
async function ponerSiguientes() {
  const { data, error } = await db.rpc("mkt_cl_siguientes_tocan"); mal(error);
  let n = 0;
  for (const s of (data ?? []) as Fila[]) try {
    const eid = s.empresa_id, [{ data: ps, error: e1 }, { data: pl, error: e2 }, { data: ya, error: e3 }] = await Promise.all([
      db.from("mkt_cl_programas").select("*").eq("empresa_id", eid), db.from("mkt_cl_planes").select("id,nombre").eq("empresa_id", eid),
      db.from("mkt_cl_tareas").select("id").eq("cliente_id", s.cliente_id).eq("extra->>sig", s.id).limit(1)]); mal(e1); mal(e2); mal(e3);
    const programs = Object.fromEntries((ps ?? []).map((x) => [x.id, aDoc("programs", x)])), plans = Object.fromEntries((pl ?? []).map((x) => [x.id, { name: x.nombre }])), p = programs[s.programa_id];
    const { tareas, ficha, siguiente } = tareasDePrograma({ programs, plans }, s.extra?.archiveEnd ? { ...p, archiveEnd: true } : p, s.cliente_id, s.empieza, hoyMadrid());
    // De una vez: o entran todas o ninguna.
    if (!ya?.length && tareas.length) { const { error: e4 } = await db.from("mkt_cl_tareas").insert(tareas.map((t) => aFila("tasks", eid, { ...t, sig: s.id }))); mal(e4); }
    await apuntarSiguiente(eid, s.cliente_id, siguiente);
    const cambios = { ...(ficha.nutritionId ? { plan_nutricional_id: ficha.nutritionId } : {}), ...(ficha.archiveOn ? { archivar_el: ficha.archiveOn } : {}) };
    if (Object.keys(cambios).length) { const { error: e5 } = await db.from("mkt_cl_clientes").update(cambios).eq("id", s.cliente_id).eq("empresa_id", eid); mal(e5); }
    const { error: e6 } = await db.from("mkt_cl_siguientes").update({ puesto_el: iso() }).eq("id", s.id); mal(e6);
    n++;
  } catch (e) { console.error("siguiente", s.id, err(e)); }
  return { n };
}

// ───── Repaso ─────
async function tick(p: P) {
  let q = db.from("mkt_onboardings").select("*").neq("estado", "anulado");
  q = p.jid ? q.eq("grupo->>jid", String(p.jid)).eq("grupo->>estado", "esperando") : q.or("estado.eq.en_curso,acciones_at.is.null,grupo->>estado.eq.esperando");
  const { data, error } = await q.order("created_at", { ascending: false }).limit(300); mal(error);
  // WhatsApp avisa un poco antes de que la lista de participantes esté al día.
  if (p.jid) await new Promise((r) => setTimeout(r, 4000));
  let n = 0;
  for (const f of data ?? []) try {
    const o = alDia(f), edad = Date.now() - Date.parse(o.grupo.at ?? f.created_at);
    if (o.grupo.estado === "creando" && edad > 5 * MIN) await guardarGrupo(o, { ...o.grupo, estado: o.grupo.jid ? "esperando" : "error", detalle: "Se cortó a medias: mira en WhatsApp si el grupo llegó a crearse antes de repetirlo" });
    // Cuanto más tarda, menos se mira: al entrar avisa WhatsApp.
    await mirarGrupo(o, p.jid ? 0 : Math.max(4 * MIN, edad / 10));
    if (p.jid) { n++; continue; }
    if (o.estado === "en_curso") { await repasar(o); await siAcaba(o); }
    if (tocan(o.contenido, momento(o), Date.now()).length || (o.estado === "terminado" && !o.acciones_at)) await correr(o.id);
    n++;
  } catch (e) { console.error("tick", f.id, err(e)); }
  return { n };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const accion = new URL(req.url).searchParams.get("accion");
  try {
    const p = (await req.json().catch(() => ({}))) as P;
    if (accion === "tick") {
      const { data } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!data?.valor || req.headers.get("x-sync-key") !== data.valor) throw new Aviso("No autorizado", 401);
      return json(p.siguientes ? await ponerSiguientes() : await tick(p));
    }
    if (accion === "dibujar") return json(await ilustrar(req, p));
    if (accion === "ejemplo") return json(await ejemplo(req, p));
    if (accion === "preparar") return json(await preparar(req, p));
    if (accion === "crear") return json(await crear(req, p));
    if (accion === "reservar") return json(await reservar(req, p));
    if (accion === "amano") return json(await amano(req, p));
    if (accion === "enlace") return json(await enlaceSuelto(req, p));
    if (accion === "respuestas") return json(await respuestas(req, p));
    if (accion === "grupo") return json(await grupo(req, p));
    if (accion === "marcar") return json(await marcar(req, p));
    if (accion === "repetir") return json(await repetir(req, p));
    if (accion === "reenviar") { const o = await suyo(req, p.id); if (!(await emailEnlace(o))) throw new Aviso(o.cliente_email ? "El email no ha salido. Copia el enlace y mándaselo tú." : "No se sabe su email. Copia el enlace y mándaselo tú."); return json({ para: o.cliente_email }); }
    if (accion === "anular") return json(await anular(req, p));
    if (accion === "leer") return json(await leer(p));
    if (accion === "hecho") return json(await hecho(p));
    if (accion === "evaluacion") return json(await evaluacion(p));
    if (accion === "dictar") return json(await dictar(p));
    if (accion === "subir") return json(await subir(p));
    if (accion === "subido") return json(await subido(p));
    if (accion === "quitar") return json(await quitar(p));
    throw new Aviso("No existe", 404);
  } catch (e) {
    if (e instanceof Aviso) return json({ error: e.message }, e.status);
    console.error(accion, (e as Error).stack ?? e);
    return json({ error: "Algo ha fallado. Prueba otra vez en un momento." }, 500);
  }
});
