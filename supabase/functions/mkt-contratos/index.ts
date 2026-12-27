// Contratos: enviar a firmar, recordar, firmar y repartir el PDF firmado. La lógica común está en contrato.ts (copia: npm run copiar-contratos).
//   POST ?accion=enviar   (JWT) {empresa, plantilla, compra?, persona?, equipo? (contrato con alguien del equipo), programa, valores, cliente, closer, coach, sustituye?, via?}  crea el contrato y avisa (via «enlace»: al cliente se lo manda el equipo)
//   POST ?accion=reenviar (JWT) {contrato}   al cliente otra vez: el enlace o, si ya firmó, su copia. Uno caducado vuelve a valer
//   POST ?accion=anular   (JWT) {contrato}
//   POST ?accion=leer     {t}                lo que ve el cliente con su enlace
//   POST ?accion=firmar   {t, nombre, dni, domicilio, comentarios, email?, firma, acepto}
//   POST ?accion=pdf      {t}                enlace de 5 minutos al PDF firmado
//   POST ?accion=tick     (cron, x-sync-key) recordatorios, caducados y firmados cuyo PDF o emails se quedaron a medias
// Despliegue con verify_jwt = false: la función valida el JWT, el enlace del cliente o la clave del cron.
import { createClient } from "npm:@supabase/supabase-js@2";
import { bloques } from "./rico-texto.ts";
import { alFirmar, conAjustes, emailsMomento, emailValido, enTexto, faltan, fechaLarga, FIRMANTE, maximo, nombreVar, pideCliente, rellenar, vale, type Ajustes, type Estado, type Momento, type Para, type Valores } from "./contrato.ts";
import { hacerPdf, pngValido } from "./pdf.ts";
import { b64, enviar as enviarEmail, remitente, type Adjunto } from "./correo.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const APP = Deno.env.get("APP_URL") ?? "https://team.fitmanpower.com";
const ZONA = "Europe/Madrid", CUBO = "mkt-contratos", DIA = 86400_000;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-sync-key" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
/** Error que se le puede enseñar a quien llama. */
class Aviso extends Error { constructor(m: string, public status = 400) { super(m); } }
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

type Contrato = {
  id: string; empresa_id: string; numero: string; token: string; compra_id: string | null; titulo: string; programa: string; texto: string; valores: Valores; empresa_firma: { firmante?: string; cargo?: string; firma?: string };
  cliente_nombre: string; cliente_email: string; closer_nombre: string | null; closer_email: string | null; coach_nombre: string | null; coach_email: string | null; estado: Estado;
  enviado_at: string; visto_at: string | null; caduca_at: string; recordatorios: number; firmado_at: string | null; firma: { imagen: string; ip: string; agente: string; huella: string } | null; pdf_ruta: string | null; avisado_at: string | null; creado_por: string | null; para: Para; equipo_id: string | null;
};
const diaMadrid = (d: string | Date) => new Date(d).toLocaleDateString("sv-SE", { timeZone: ZONA });
const cuando = (d: string) => `${fechaLarga(diaMadrid(d))}, ${new Date(d).toLocaleTimeString("es-ES", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", second: "2-digit" })} (hora de Madrid)`;
const corto = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const mal = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

async function ajustesDe(eid: string): Promise<Ajustes> {
  const { data, error } = await db.from("mkt_ctr_ajustes").select("datos").eq("empresa_id", eid).maybeSingle(); mal(error);
  const a = conAjustes(data?.datos);
  if (!a.empresa_email.trim()) { const r = await remitente(db, eid); a.empresa_email = r.reply_to || r.gmail || ""; }
  return a;
}
const evento = async (c: Contrato, tipo: string, datos: Record<string, unknown> = {}, por: string | null = null) => { const { error } = await db.from("mkt_ctr_eventos").insert({ empresa_id: c.empresa_id, contrato_id: c.id, tipo, datos, por }); if (error) console.error("evento", error.message); };

/** Manda los emails de ese momento y apunta cada uno. saltar = direcciones que ya lo recibieron. */
async function avisar(c: Contrato, m: Momento, a: Ajustes, o: { adjunto?: Adjunto | null; soloCliente?: boolean; sinCliente?: boolean; saltar?: Set<string> } = {}): Promise<{ para: string; ok: boolean }[]> {
  const es = emailsMomento(m, { ...c, caduca: fechaLarga(diaMadrid(c.caduca_at)), enlace: `${APP}/firma/${c.token}` }, a, APP).filter((e) => (!o.soloCliente || e.papel === "cliente") && (!o.sinCliente || e.papel !== "cliente") && !o.saltar?.has(e.para));
  return await Promise.all(es.map(async (e) => {
    const ok = await enviarEmail(db, c.empresa_id, { ...e, adjunto: e.adjunto ? o.adjunto ?? null : null }).catch((x) => { console.error("email", (x as Error).message); return false; });
    await evento(c, "email", { momento: m, papel: e.papel, para: e.para, ok });
    return { para: e.para, ok };
  }));
}

// ───── Equipo ─────
async function sesion(req: Request) {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const { data, error } = await db.auth.getUser(jwt);
  if (!jwt || error || !data.user) throw new Aviso("Tu sesión ha caducado: vuelve a entrar", 401);
  // Con su sesión: así mandan los permisos de la base de datos.
  return { uid: data.user.id, suya: createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { authorization: `Bearer ${jwt}` } } }) };
}
async function contratoDe(req: Request, id: unknown) {
  const s = await sesion(req);
  if (!UUID.test(String(id))) throw new Aviso("Falta el contrato");
  const { data: c, error } = await db.from("mkt_contratos").select("*").eq("id", id).maybeSingle(); mal(error);
  if (!c) throw new Aviso("Ese contrato ya no existe", 404);
  // Puede quien podría enviarlo, o quien lo envió. Los del equipo, solo los administradores.
  const deEquipo = c.para === "equipo";
  const { data: ok, error: e2 } = await (deEquipo ? s.suya.rpc("mkt_es_admin", { eid: c.empresa_id }) : s.suya.rpc("mkt_ctr_envia", { eid: c.empresa_id, p_compra: c.compra_id })); mal(e2);
  const { data: ve } = await s.suya.from("mkt_contratos").select("id").eq("id", id).maybeSingle();
  if (!ve || (!ok && (deEquipo || c.creado_por !== s.uid))) throw new Aviso("No tienes permiso para este contrato", 403);
  return { ...s, c: c as Contrato };
}
type Persona = { nombre?: string; email?: string; telefono?: string };
async function enviar(req: Request, p: Record<string, unknown>) {
  const s = await sesion(req), eid = String(p.empresa), compra = p.compra ? String(p.compra) : null, sustituye = p.sustituye ? String(p.sustituye) : null, equipo = p.equipo ? String(p.equipo) : null;
  if (!UUID.test(eid) || (compra && !UUID.test(compra)) || (sustituye && !UUID.test(sustituye)) || (equipo && !UUID.test(equipo)) || (p.persona && !UUID.test(String(p.persona)))) throw new Aviso("Faltan datos");
  const { data: ok, error } = await (equipo ? s.suya.rpc("mkt_es_admin", { eid }) : s.suya.rpc("mkt_ctr_envia", { eid, p_compra: compra })); mal(error);
  if (!ok) throw new Aviso("No tienes permiso para enviar este contrato", 403);
  if (sustituye) { const x = await contratoDe(req, sustituye); if (x.c.empresa_id !== eid || x.c.compra_id !== compra || x.c.equipo_id !== equipo) throw new Aviso("Ese contrato es de otra venta"); }
  const { data: pl, error: e2 } = await db.from("mkt_ctr_plantillas").select("*").eq("empresa_id", eid).eq("id", String(p.plantilla)).eq("archivada", false).maybeSingle();
  if (e2 || !pl?.texto.trim()) throw new Aviso("Elige una plantilla que tenga texto");
  const para: Para = equipo ? "equipo" : "cliente";
  if ((pl.para ?? "cliente") !== para) throw new Aviso(equipo ? "Esa plantilla es para clientes" : "Esa plantilla es para el equipo");
  let persona = p.persona && !equipo ? String(p.persona) : null;
  if (equipo) { const { data: k } = await db.from("mkt_equipo").select("id").eq("id", equipo).eq("empresa_id", eid).maybeSingle(); if (!k || compra) throw new Aviso("Esa persona ya no está en el equipo"); }
  else if (compra) { const { data: k } = await db.from("mkt_compras").select("persona_id").eq("id", compra).eq("empresa_id", eid).maybeSingle(); if (!k) throw new Aviso("Esa venta ya no existe"); persona = k.persona_id; }
  else if (persona) { const { data: k } = await db.from("mkt_personas").select("id").eq("id", persona).eq("empresa_id", eid).maybeSingle(); if (!k) persona = null; }
  const cl = (p.cliente ?? {}) as Persona, closer = (p.closer ?? {}) as Persona, coach = (p.coach ?? {}) as Persona;
  const nombre = corto(cl.nombre, 160), email = corto(cl.email, 200);
  if (!nombre) throw new Aviso("Pon el nombre de quien firma");
  // Con el enlace puede no saberse su email: lo pone al firmar.
  const enlace = p.via === "enlace";
  if (!emailValido(email) && !(enlace && !email)) throw new Aviso("El email de quien firma no es válido");
  for (const [q, x] of [["closer", closer], ["coach", coach]] as const) if (corto(x.email, 200) && !emailValido(corto(x.email, 200))) throw new Aviso(`El email del ${q} no es válido`);
  const valores: Valores = Object.fromEntries(Object.entries((p.valores ?? {}) as Valores).filter(([k]) => /^[a-z0-9_]{1,40}$/.test(k)).map(([k, v]) => [k, corto(v, 2000)]));
  Object.assign(valores, { nombre, email: email.toLowerCase(), telefono: corto(cl.telefono, 40), closer: corto(closer.nombre, 120), coach: corto(coach.nombre, 120) });
  delete valores.fecha; delete valores.numero;
  const sin = faltan(pl.texto, valores);
  if (sin.length) throw new Aviso(`Falta rellenar: ${sin.map(nombreVar).join(", ")}`);
  const a = await ajustesDe(eid);
  const { data: id, error: e3 } = await db.rpc("mkt_ctr_crear", { p_sustituye: sustituye, p: {
    empresa_id: eid, plantilla_id: pl.id, persona_id: persona, compra_id: compra, titulo: pl.nombre, programa: corto(p.programa, 200) || valores.programa || pl.nombre, texto: pl.texto, valores,
    empresa_firma: { firmante: a.firmante, cargo: a.cargo, firma: a.firma }, cliente_nombre: nombre, cliente_email: email, cliente_telefono: corto(cl.telefono, 40),
    closer_nombre: corto(closer.nombre, 120), closer_email: corto(closer.email, 200), coach_nombre: corto(coach.nombre, 120), coach_email: corto(coach.email, 200),
    caduca_at: new Date(Date.now() + a.caduca_dias * DIA).toISOString(), creado_por: s.uid, para, equipo_id: equipo } });
  if (e3) throw e3.code === "P0001" ? new Aviso(e3.message) : new Error(e3.message);
  const { data: c, error: e4 } = await db.from("mkt_contratos").select("*").eq("id", id).single(); mal(e4);
  // El corregido ocupa su sitio en el onboarding que se sacó con un enlace (con venta, se encuentra por ella).
  if (sustituye && !compra) {
    const { data: os, error: e6 } = await db.from("mkt_onboardings").select("id,contenido").eq("empresa_id", eid).contains("contenido", { pasos: [{ contrato: sustituye }] }); if (e6) console.error("onboarding", e6.message);
    for (const o of os ?? []) { const { error: e7 } = await db.from("mkt_onboardings").update({ contenido: { ...o.contenido, pasos: o.contenido.pasos.map((x: { contrato?: string }) => (x.contrato === sustituye ? { ...x, contrato: id } : x)) } }).eq("id", o.id); if (e7) console.error("onboarding", e7.message); }
  }
  if (enlace) { const { error: e5 } = await db.from("mkt_ctr_eventos").update({ datos: { via: "enlace" } }).eq("contrato_id", id).eq("tipo", "enviado"); if (e5) console.error("evento", e5.message); }
  return { id, enlace: `${APP}/firma/${c.token}`, emails: await avisar(c as Contrato, "enviado", a, { sinCliente: enlace }) };
}
async function reenviar(req: Request, p: Record<string, unknown>) {
  let { c, uid } = await contratoDe(req, p.contrato);
  const a = await ajustesDe(c.empresa_id);
  if (c.estado === "anulado") throw new Aviso("Este contrato está anulado: envía uno nuevo");
  if (c.estado === "firmado") return { emails: await avisar(c, "firmado", a, { soloCliente: true, adjunto: await adjuntoDe(c) }) };
  if (c.estado === "caducado" || Date.parse(c.caduca_at) < Date.now()) {
    const { data, error } = await db.from("mkt_contratos").update({ estado: c.visto_at ? "visto" : "enviado", enviado_at: new Date().toISOString(), caduca_at: new Date(Date.now() + a.caduca_dias * DIA).toISOString(), recordatorios: 0 })
      .eq("id", c.id).eq("estado", c.estado).select("*").maybeSingle();
    if (error?.code === "23505") throw new Aviso("Este programa ya tiene otro contrato en marcha");
    mal(error); if (!data) throw new Aviso("El contrato acaba de cambiar: vuelve a abrirlo");
    c = data as Contrato;
  }
  await evento(c, "enviado", { otra_vez: true }, uid);
  return { emails: await avisar(c, "enviado", a, { soloCliente: true }) };
}
async function anular(req: Request, p: Record<string, unknown>) {
  const { c, uid } = await contratoDe(req, p.contrato);
  const { data, error } = await db.from("mkt_contratos").update({ estado: "anulado" }).eq("id", c.id).in("estado", ["enviado", "visto", "caducado"]).select("id"); mal(error);
  if (!data?.length) throw new Aviso("Un contrato firmado no se puede anular");
  await evento(c, "anulado", {}, uid);
  return { ok: true };
}

// ───── Cliente ─────
async function porEnlace(t: unknown): Promise<Contrato> {
  if (!/^[0-9a-f]{48}$/.test(String(t))) throw new Aviso("Este enlace no es válido", 404);
  const { data, error } = await db.from("mkt_contratos").select("*").eq("token", String(t)).maybeSingle(); mal(error);
  if (!data) throw new Aviso("Este enlace no es válido", 404);
  return data as Contrato;
}
const vivo = (c: Contrato) => (c.estado === "enviado" || c.estado === "visto") && Date.parse(c.caduca_at) > Date.now();
async function leer(p: Record<string, unknown>) {
  const c = await porEnlace(p.t);
  const base = { estado: !vivo(c) && c.estado !== "firmado" && c.estado !== "anulado" ? "caducado" : c.estado, numero: c.numero, programa: c.programa };
  if (base.estado === "caducado" || base.estado === "anulado") return base;
  if (c.estado === "enviado") {
    const { data } = await db.from("mkt_contratos").update({ estado: "visto", visto_at: c.visto_at ?? new Date().toISOString() }).eq("id", c.id).eq("estado", "enviado").select("id");
    if (data?.length) await evento(c, "visto");
  }
  const { firmante, cargo, firma } = c.empresa_firma;
  return { ...base, para: c.para, titulo: c.titulo, texto: c.texto, valores: { ...c.valores, numero: c.numero }, empresa: { firmante, cargo, firma }, caduca: fechaLarga(diaMadrid(c.caduca_at)), ...(emailValido(c.cliente_email) ? {} : { pide_email: true }),
    ...(c.estado === "firmado" ? { firma: c.firma?.imagen, firmado: cuando(c.firmado_at!), pdf: !!c.pdf_ruta } : {}) };
}
const documento = (c: Pick<Contrato, "texto" | "valores" | "numero">) => rellenar(bloques(c.texto), { ...c.valores, numero: c.numero });
async function firmar(req: Request, p: Record<string, unknown>) {
  const c = await porEnlace(p.t);
  if (c.estado === "firmado") return { ok: true };
  if (!vivo(c)) throw new Aviso("Este contrato ya no se puede firmar. Escríbenos y te mandamos otro enlace.", 409);
  if (p.acepto !== true) throw new Aviso("Marca que has leído y aceptas el contrato");
  const campos: Valores = {};
  for (const v of pideCliente(c.texto)) { campos[v.k] = corto(p[v.k], maximo(v.k)) || (v.vacia ?? ""); if (!vale(v, campos[v.k])) throw new Aviso(`Rellena: ${v.t}`); }
  let email = c.cliente_email;
  if (!emailValido(email)) { email = corto(p.email, 200).toLowerCase(); if (!emailValido(email)) throw new Aviso("Pon tu email: ahí te mandamos tu copia firmada"); campos.email = email; }
  const firma = String(p.firma ?? "");
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(firma) || firma.length > 700_000 || !(await pngValido(firma))) throw new Aviso("Haz tu firma en el recuadro");
  const ahora = new Date().toISOString(), valores = alFirmar({ ...c.valores, ...campos }, diaMadrid(ahora));
  const ip = corto((req.headers.get("x-forwarded-for") ?? "").split(",")[0], 60), agente = corto(req.headers.get("user-agent"), 300);
  // Huella de lo firmado: si cambia una letra del documento, los datos o la firma, ya no coincide.
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([c.numero, c.titulo, enTexto(documento({ ...c, valores })), campos.nombre, campos.dni, ahora, firma].join("\n")));
  const huella = [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const { data, error } = await db.from("mkt_contratos").update({ estado: "firmado", firmado_at: ahora, valores, cliente_nombre: campos.nombre, cliente_email: email, firma: { imagen: firma, ip, agente, huella }, intento_at: ahora })
    .eq("id", c.id).in("estado", ["enviado", "visto"]).gt("caduca_at", ahora).select("*").maybeSingle(); mal(error);
  if (!data) { if ((await porEnlace(p.t)).estado === "firmado") return { ok: true }; throw new Aviso("Este contrato ya no se puede firmar. Escríbenos y te mandamos otro enlace.", 409); }
  await evento(data as Contrato, "firmado", { ip });
  // El PDF y los emails, sin hacer esperar. Si algo falla, lo termina el repaso de cada 20 minutos.
  const resto = completar(data as Contrato).catch((e) => console.error("completar", (e as Error).message));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(resto);
  return { ok: true };
}

// ───── PDF firmado ─────
const nombrePdf = (c: Contrato) => `Contrato-${c.numero}.pdf`;
async function adjuntoDe(c: Contrato): Promise<Adjunto> {
  if (!c.pdf_ruta) throw new Aviso("El PDF se está preparando: prueba en unos minutos");
  const { data, error } = await db.storage.from(CUBO).download(c.pdf_ruta);
  if (error || !data) throw new Error("No se pudo leer el PDF");
  return { nombre: nombrePdf(c), base64: b64(new Uint8Array(await data.arrayBuffer())) };
}
async function completar(c: Contrato) {
  const { data: ev, error } = await db.from("mkt_ctr_eventos").select("tipo,datos,at").eq("contrato_id", c.id).order("at"); mal(error);
  if (!c.pdf_ruta) {
    const f = c.firma!;
    const pdf = await hacerPdf({ numero: c.numero, titulo: c.titulo, bloques: documento(c), empresa: { firmante: c.empresa_firma.firmante ?? "", cargo: c.empresa_firma.cargo ?? "", firma: c.empresa_firma.firma ?? "" },
      cliente: { quien: FIRMANTE[c.para] ?? FIRMANTE.cliente, nombre: c.valores.nombre, dni: c.valores.dni ?? "", firma: f.imagen, cuando: `Firmado el ${fechaLarga(diaMadrid(c.firmado_at!))}` },
      registro: [["Contrato", `${c.numero} · ${c.titulo}`], ["Firmado por", `${c.valores.nombre}, DNI ${c.valores.dni}`], [(ev ?? []).some((e) => e.tipo === "email" && e.datos.papel === "cliente" && e.datos.momento !== "firmado") ? "Email al que se envió el enlace" : "Email del cliente", c.cliente_email], ["Enviado", cuando((ev ?? []).find((e) => e.tipo === "enviado")?.at ?? c.enviado_at)],
        ...(c.visto_at ? [["Abierto por primera vez", cuando(c.visto_at)] as [string, string]] : []), ["Firmado", cuando(c.firmado_at!)], ["Dirección IP", f.ip || "No disponible"], ["Dispositivo", f.agente || "No disponible"],
        ["Aceptación", "Marcó «He leído el contrato y lo acepto» y dibujó su firma."], ["Huella del documento (SHA-256)", f.huella]] });
    const ruta = `${c.empresa_id}/${c.id}.pdf`;
    const { error: e2 } = await db.storage.from(CUBO).upload(ruta, pdf, { contentType: "application/pdf", upsert: true }); mal(e2);
    const { error: e3 } = await db.from("mkt_contratos").update({ pdf_ruta: ruta }).eq("id", c.id); mal(e3);
    c.pdf_ruta = ruta;
  }
  const ya = new Set((ev ?? []).filter((e) => e.tipo === "email" && e.datos.momento === "firmado" && e.datos.ok).map((e) => String(e.datos.para)));
  const r = await avisar(c, "firmado", await ajustesDe(c.empresa_id), { adjunto: await adjuntoDe(c), saltar: ya });
  // Lo que falle se reintenta durante un día.
  if (r.every((x) => x.ok) || Date.now() - Date.parse(c.firmado_at!) > DIA) { const { error: e4 } = await db.from("mkt_contratos").update({ avisado_at: new Date().toISOString() }).eq("id", c.id); mal(e4); }
}

// ───── Repaso ─────
async function tick() {
  const ahora = Date.now(), iso = new Date(ahora).toISOString(), hecho = { recordatorios: 0, caducados: 0, firmados: 0 };
  const { data: cad, error } = await db.from("mkt_contratos").update({ estado: "caducado" }).in("estado", ["enviado", "visto"]).lte("caduca_at", iso).select("*"); mal(error);
  const aj = new Map<string, Ajustes>(), de = async (eid: string) => { if (!aj.has(eid)) aj.set(eid, await ajustesDe(eid)); return aj.get(eid)!; };
  for (const c of (cad ?? []) as Contrato[]) { await evento(c, "caducado"); await avisar(c, "caducado", await de(c.empresa_id)); hecho.caducados++; }
  // Recordatorios, solo de 9 a 21 h.
  const hora = Number(new Date(ahora).toLocaleTimeString("es-ES", { timeZone: ZONA, hour: "2-digit", hour12: false }).slice(0, 2));
  if (hora >= 9 && hora < 21) {
    const { data, error: e2 } = await db.from("mkt_contratos").select("*").in("estado", ["enviado", "visto"]).lte("enviado_at", new Date(ahora - DIA).toISOString()).order("enviado_at").limit(500); mal(e2);
    for (const c of (data ?? []) as Contrato[]) {
      const a = await de(c.empresa_id), dias = (ahora - Date.parse(c.enviado_at)) / DIA, tocan = a.recordatorios.filter((d) => d <= dias).length;
      if (tocan <= c.recordatorios || !a.avisos.recordatorio.length) continue;
      // Se apunta antes de enviar: dos repasos a la vez no lo mandan dos veces, y si se acumulan varios sale uno.
      const { data: mio } = await db.from("mkt_contratos").update({ recordatorios: tocan }).eq("id", c.id).eq("recordatorios", c.recordatorios).in("estado", ["enviado", "visto"]).select("id");
      if (!mio?.length) continue;
      await evento(c, "recordatorio", { n: tocan }); await avisar(c, "recordatorio", a); hecho.recordatorios++;
    }
  }
  const antes = new Date(ahora - 10 * 60_000).toISOString();
  const { data: med, error: e3 } = await db.from("mkt_contratos").select("id,intento_at").eq("estado", "firmado").is("avisado_at", null).lt("intento_at", antes).limit(20); mal(e3);
  for (const x of med ?? []) {
    const { data: c } = await db.from("mkt_contratos").update({ intento_at: iso }).eq("id", x.id).eq("intento_at", x.intento_at).is("avisado_at", null).select("*").maybeSingle();
    if (c) try { await completar(c as Contrato); hecho.firmados++; } catch (e) { console.error("completar", (e as Error).message); }
  }
  return hecho;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Solo POST" }, 405);
  try {
    const accion = new URL(req.url).searchParams.get("accion");
    if (accion === "tick") {
      const { data } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
      if (!data?.valor || req.headers.get("x-sync-key") !== data.valor) return json({ error: "Sin permiso" }, 401);
      return json(await tick());
    }
    const p = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!p || typeof p !== "object") throw new Aviso("Faltan datos");
    if (accion === "enviar") return json(await enviar(req, p));
    if (accion === "reenviar") return json(await reenviar(req, p));
    if (accion === "anular") return json(await anular(req, p));
    if (accion === "leer") return json(await leer(p));
    if (accion === "firmar") return json(await firmar(req, p));
    if (accion === "pdf") {
      const c = await porEnlace(p.t);
      if (!c.pdf_ruta) throw new Aviso("El PDF se está preparando: prueba en un minuto");
      const { data, error } = await db.storage.from(CUBO).createSignedUrl(c.pdf_ruta, 300, { download: nombrePdf(c) }); mal(error);
      return json({ url: data!.signedUrl });
    }
    return json({ error: "Acción desconocida" }, 400);
  } catch (e) {
    if (e instanceof Aviso) return json({ error: e.message }, e.status);
    console.error("mkt-contratos:", (e as Error).message);
    return json({ error: "Algo ha fallado. Prueba otra vez en un momento." }, 500);
  }
});
