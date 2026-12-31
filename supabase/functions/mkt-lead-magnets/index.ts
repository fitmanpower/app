// Lead magnets: trae el artefacto de Claude, guarda los datos de cada persona y le manda su email.
//   POST ?accion=traer (JWT) {pagina}                       avisa a Claude para que traiga el artefacto. Sin conectar, devuelve el mensaje para pegárselo
//                                                         con {pagina, cambio} o una página sin enlace, le encarga hacerla o cambiarla (encargoClaude)
//   POST ?accion=subir&p=<pagina>&t=<caduca>&c=<clave>      (Claude) el HTML del artefacto en el cuerpo; con &fallo=1, el motivo por el que no se pudo. GET = la página de ahora
//   POST ?accion=lead {id, slug, nombre, email, telefono, acepta, consentimiento, respuestas, utm}   (página pública)
//   POST ?accion=email (JWT) {visita, asunto, texto}        email escrito por el equipo a un lead
// La app no puede leer un artefacto por su enlace (Claude solo se lo enseña a personas), así que lo trae una tarea programada de Claude de Carlos:
// mkt_credenciales «claude_tarea»: secreto = su token, datos.url = su dirección /fire. La clave de «subir» sale de sync_key, vale 1 día y solo para esa página.
// Despliegue con verify_jwt = false: la función valida el JWT o la clave.
import { createClient } from "npm:@supabase/supabase-js@2";
import { b64, enviar } from "./correo.ts";
import { type CasoEncargo, encargoClaude, enlaceArtefacto, type Formato, malHtml, MAX_HTML, rellenar, tituloDe, WEB } from "./logica.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
/** Error que se le puede enseñar a quien llama. */
class Aviso extends Error { constructor(m: string, public status = 400) { super(m); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (x: unknown, n: number) => (typeof x === "string" || typeof x === "number" ? String(x).replace(/\s+/g, " ").trim().slice(0, n) : "");
const mal = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

async function firma(t: string): Promise<string> {
  const { data } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!data?.valor) throw new Error("Falta sync_key");
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(data.valor), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("lm-subir:" + t)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/** Cliente con la sesión de quien llama: mandan los permisos de la base de datos. */
async function sesion(req: Request) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const { data, error } = await db.auth.getUser(jwt);
  if (!jwt || error || !data.user) throw new Aviso("Tu sesión ha caducado: vuelve a entrar", 401);
  return createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { authorization: `Bearer ${jwt}` } } });
}
async function editor(suya: ReturnType<typeof createClient>, eid: string) {
  const { data } = await suya.rpc("mkt_es_miembro", { eid, puede_editar: true });
  if (data !== true) throw new Aviso("Tu usuario no puede cambiar esto", 403);
}

async function traer(req: Request) {
  const suya = await sesion(req), { pagina, cambio } = await req.json();
  if (!UUID.test(pagina)) throw new Aviso("Falta la página");
  const { data: p, error } = await suya.from("mkt_lm_paginas").select("id,empresa_id,enlace,formato,encargo,fotos,casos").eq("id", pagina).maybeSingle(); mal(error);
  if (!p) throw new Aviso("Esa página ya no existe", 404);
  await editor(suya, p.empresa_id);
  const pide = typeof cambio === "string" ? cambio.trim().slice(0, 6000) : "", hacer = !!pide || !p.enlace, enlace = enlaceArtefacto(p.enlace);
  if (hacer && !pide && !p.encargo.trim()) throw new Aviso("Escribe qué quieres que haga");
  if (!hacer && !enlace) throw new Aviso("Ese enlace no es de un artefacto de Claude (https://claude.ai/artifact/…)");
  const caduca = Math.floor(Date.now() / 1000) + 86400;
  const subida = `${URL_SB}/functions/v1/mkt-lead-magnets?accion=subir&p=${p.id}&t=${caduca}&c=${await firma(`${p.id}:${caduca}`)}`;
  let mensaje = `Trae este artefacto mío a mi app. Lee su index.html (con read_file y paths, para tenerlo como archivo) y, si usa otros archivos suyos, mételos dentro. No cambies nada más. Luego súbelo con: curl --data-binary @index.html -H "content-type: text/html" "${subida}"\nArtefacto: ${enlace}`;
  if (hacer) {
    // El permiso se mira aquí, al usarlos: si se retira, dejan de salir en lo siguiente que se haga.
    const { data: casos, error: ec } = p.casos.length ? await suya.from("mkt_lm_casos").select("nombre,resultado,historia,frase,temas,fotos,enlace").eq("empresa_id", p.empresa_id).eq("autorizado", true).in("id", p.casos) : { data: [], error: null }; mal(ec);
    mensaje = encargoClaude({ formato: p.formato as Formato, encargo: p.encargo, cambio: pide, casos: (casos ?? []) as CasoEncargo[], fotos: p.fotos, subida });
  }
  const { data: c } = await db.from("mkt_credenciales").select("secreto,datos").eq("empresa_id", p.empresa_id).eq("herramienta", "claude_tarea").maybeSingle();
  const url = String((c?.datos as { url?: string } | null)?.url ?? "");
  const conectada = !!c?.secreto && /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[A-Za-z0-9]+\/fire$/.test(url);
  let detalle = "";
  if (conectada) {
    const r = await fetch(url, {
      method: "POST", signal: AbortSignal.timeout(20000),
      headers: { authorization: `Bearer ${c!.secreto}`, "anthropic-beta": "experimental-cc-routine-2026-04-01", "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ text: hacer ? mensaje : `Artefacto: ${enlace}\nSubida: ${subida}` }),
    }).catch((e) => { console.error("claude", (e as Error).message); return null; });
    if (!r?.ok) {
      if (r) console.error("claude", r.status, (await r.text()).slice(0, 300));
      detalle = r && [401, 403, 404].includes(r.status) ? "Claude no acepta la conexión: vuelve a conectarla." : r?.status === 429 ? "Claude ha llegado a su límite de uso. Prueba más tarde." : "Claude no ha contestado.";
    }
  }
  const avisado = conectada && !detalle;
  mal((await db.from("mkt_lm_paginas").update({ estado: "esperando", detalle: conectada ? detalle : "Falta pasarle el mensaje a Claude.", pedido_at: new Date().toISOString() }).eq("id", p.id)).error);
  return json({ avisado, detalle, mensaje: avisado ? "" : mensaje });
}

async function subir(req: Request, q: URLSearchParams) {
  const p = q.get("p") ?? "", t = Number(q.get("t")), c = q.get("c") ?? "";
  if (!UUID.test(p) || !(t > Date.now() / 1000)) throw new Aviso("Enlace de subida caducado: vuelve a pedirlo en la app", 403);
  if (c !== await firma(`${p}:${t}`)) throw new Aviso("Enlace de subida no válido", 403);
  if (req.method === "GET") {
    const { data, error } = await db.from("mkt_lm_paginas").select("html").eq("id", p).maybeSingle(); mal(error);
    return new Response(data?.html ?? "", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_HTML * 2) throw new Aviso("Pesa demasiado", 413);
  const cuerpo = (await req.text()).replace(/^\uFEFF/, "").replace(/\0/g, "").trim();
  if (q.get("fallo")) {
    const { error } = await db.from("mkt_lm_paginas").update({ estado: "error", detalle: texto(cuerpo, 300) || "Claude no ha podido traerlo." }).eq("id", p); mal(error);
    return json({ ok: true });
  }
  const no = malHtml(cuerpo);
  if (no) { mal((await db.from("mkt_lm_paginas").update({ estado: "error", detalle: no }).eq("id", p)).error); throw new Aviso(no); }
  const { data: antes } = await db.from("mkt_lm_paginas").select("nombre").eq("id", p).maybeSingle();
  if (!antes) throw new Aviso("Esa página ya no existe", 404);
  mal((await db.from("mkt_lm_paginas").update({ html: cuerpo, estado: "lista", detalle: "", nombre: antes.nombre || tituloDe(cuerpo), actualizado: new Date().toISOString() }).eq("id", p)).error);
  return json({ ok: true, caracteres: cuerpo.length });
}

async function lead(req: Request) {
  const d = await req.json().catch(() => ({}));
  if (!UUID.test(d.id) || typeof d.slug !== "string") throw new Aviso("Faltan datos");
  // Quién manda, cifrado con sync_key: sirve para contar, no para saber su dirección.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim(), huella = ip ? (await firma(`ip:${ip}`)).slice(0, 24) : null;
  const tel = texto(d.telefono, 30), objeto = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  const { data: r, error } = await db.rpc("mkt_lm_lead", {
    p_id: d.id, s: d.slug, p_nombre: texto(d.nombre, 80), p_email: texto(d.email, 200), p_tel: tel.replace(/\D/g, "").length >= 8 ? tel : "",
    p_acepta: typeof d.acepta === "boolean" ? d.acepta : null, p_respuestas: objeto(d.respuestas), p_utm: objeto(d.utm), p_huella: huella, p_consentimiento: texto(d.consentimiento, 600) || null,
  }); mal(error);
  if (r?.manda) {
    const enlace = `${WEB}/lm/${d.slug}?v=${d.id}`, x = { nombre: r.nombre, enlace, respuestas: r.respuestas };
    const ok = await enviar(db, r.empresa, { para: r.email, asunto: rellenar(r.asunto, x), texto: rellenar(r.texto, x) }).catch((e) => { console.error("email", (e as Error).message); return false; });
    mal((await db.from("mkt_lm_visitas").update({ email_estado: ok ? "enviado" : "error", email_at: new Date().toISOString() }).eq("id", d.id)).error);
  }
  return json({ ok: !!r?.lead });
}

async function email(req: Request) {
  const suya = await sesion(req), d = await req.json();
  const asunto = texto(d.asunto, 200), cuerpo = String(d.texto ?? "").trim().slice(0, 10000);
  if (!UUID.test(d.visita) || !asunto || !cuerpo) throw new Aviso("Escribe el asunto y el mensaje");
  const { data: v, error } = await suya.from("mkt_lm_visitas").select("id,empresa_id,email,nombre,respuestas,mkt_lm_paginas(slug)").eq("id", d.visita).maybeSingle(); mal(error);
  if (!v?.email) throw new Aviso("Ese lead no tiene email");
  await editor(suya, v.empresa_id);
  const x = { nombre: v.nombre, enlace: `${WEB}/lm/${(v.mkt_lm_paginas as unknown as { slug: string }).slug}?v=${v.id}`, respuestas: v.respuestas };
  if (!await enviar(db, v.empresa_id, { para: v.email, asunto: rellenar(asunto, x), texto: rellenar(cuerpo, x) })) throw new Aviso("No se ha podido enviar. Revisa el email en Conexiones.", 502);
  mal((await db.from("mkt_lm_visitas").update({ email_estado: "enviado", email_at: new Date().toISOString() }).eq("id", v.id)).error);
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const q = new URL(req.url).searchParams, accion = q.get("accion");
  try {
    if (req.method !== "POST" && !(req.method === "GET" && accion === "subir")) throw new Aviso("Usa POST", 405);
    if (accion === "traer") return await traer(req);
    if (accion === "subir") return await subir(req, q);
    if (accion === "lead") return await lead(req);
    if (accion === "email") return await email(req);
    throw new Aviso("Acción desconocida", 404);
  } catch (e) {
    if (e instanceof Aviso) return json({ error: e.message }, e.status);
    console.error(accion, (e as Error).message);
    return json({ error: "Algo ha fallado. Prueba otra vez." }, 500);
  }
});
