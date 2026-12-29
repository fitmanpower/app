// Traspaso de GoHighLevel: contratos firmados (con su PDF original) y clientes. Se puede repetir: lo ya traído se salta.
//   POST ?accion=contratos {simular?, omitir?: [ids de GHL], max?}   contratos firmados; crea la ficha de quien no la tenga
//   POST ?accion=duraciones {simular?, max?}                         cuánto dura cada contrato ya traído, leído de su PDF (para Renovaciones)
//   POST ?accion=clientes  {simular?, etiqueta?: "cliente"}          contactos con esa etiqueta (el traspaso total)
// No avisa a nadie: los contratos entran como ya avisados y no se crean ventas. Con simular no guarda nada.
// Solo con x-sync-key; no la llama el panel. Despliegue con verify_jwt = false.
import { createClient } from "npm:@supabase/supabase-js@2";
import { extractText, getDocumentProxy } from "npm:unpdf@1.4.0";
import { duracionDe, enlaceEnEmail, leerDoc, rutaPdf, type DocGhl, type Leido } from "./logica.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const API = "https://services.leadconnectorhq.com", CUBO = "mkt-contratos", PRESUPUESTO_MS = 100_000;
type Cred = { eid: string; clave: string; loc: string };
// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- respuestas de GHL
type J = any;

async function ghl(c: Cred, ruta: string, o: { version?: string; cuerpo?: unknown } = {}): Promise<J> {
  for (let i = 0; ; i++) {
    const r = await fetch(API + ruta, { method: o.cuerpo ? "POST" : "GET", body: o.cuerpo ? JSON.stringify(o.cuerpo) : undefined,
      headers: { Authorization: `Bearer ${c.clave}`, Version: o.version ?? "2021-07-28", Accept: "application/json", ...(o.cuerpo ? { "content-type": "application/json" } : {}) } });
    if ((r.status === 429 || r.status >= 500) && i < 4) { await r.body?.cancel(); await new Promise((ok) => setTimeout(ok, 1500 * (i + 1))); continue; }
    const t = await r.text();
    if (!r.ok) throw new Error(`GHL ${r.status} en ${ruta.split("?")[0]}: ${t.slice(0, 160)}`);
    return JSON.parse(t);
  }
}
async function firmados(c: Cred): Promise<DocGhl[]> {
  const out = new Map<string, DocGhl>();
  for (let skip = 0; ; skip += 20) {
    const j = await ghl(c, `/proposals/document?locationId=${c.loc}&status=completed&limit=20&skip=${skip}`), ds = (j.documents ?? []) as (DocGhl & { deleted?: boolean })[];
    for (const d of ds) if (d.status === "completed" && !d.deleted) out.set(d._id, d);
    if (ds.length < 20) return [...out.values()];
  }
}
async function bajar(url: string): Promise<Uint8Array | null> {
  const r = await fetch(url);
  if (!r.ok) { await r.body?.cancel(); return null; }
  const b = new Uint8Array(await r.arrayBuffer());
  return new TextDecoder().decode(b.slice(0, 5)) === "%PDF-" ? b : null;
}
async function pdfDe(c: Cred, d: DocGhl, contacto: string): Promise<Uint8Array | null> {
  const directo = await bajar(`${API}/proposals/document/public/download-pdf?p=${rutaPdf(c.loc, d)}`);
  if (directo || !contacto) return directo;
  const { conversations } = await ghl(c, `/conversations/search?locationId=${c.loc}&contactId=${contacto}`, { version: "2021-04-15" });
  for (const v of conversations ?? []) {
    let ultimo = "";
    for (let p = 0; p < 5; p++) {
      const j = await ghl(c, `/conversations/${v.id}/messages?limit=100${ultimo ? `&lastMessageId=${ultimo}` : ""}`, { version: "2021-04-15" }), ms = j.messages?.messages ?? [];
      for (const m of ms) { const u = enlaceEnEmail(String(m.body ?? ""), d._id); if (u) return await bajar(u); }
      if (!j.messages?.nextPage || !ms.length) break;
      ultimo = j.messages.lastMessageId;
    }
  }
  return null;
}
async function traer(p: unknown) {
  const { data, error } = await db.rpc("mkt_ghl_traer", { p });
  if (error) throw new Error(error.message);
  return data as { contrato?: string; cliente?: string; nuevo?: boolean; estado?: string; ya?: boolean };
}
const textoPdf = async (pdf: Uint8Array) => (await extractText(await getDocumentProxy(new Uint8Array(pdf)), { mergePages: true })).text;
/** De tres en tres, sin empezar nada nuevo si se acaba el tiempo. */
async function aTandas<T>(xs: T[], hasta: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all([0, 1, 2].map(async () => { while (i < xs.length && Date.now() < hasta) await fn(xs[i++]); }));
}

async function contratos(c: Cred, p: { simular?: boolean; omitir?: string[]; max?: number }, hasta: number) {
  const ds = await firmados(c), { data: ya, error } = await db.from("mkt_contratos").select("ghl_id").eq("empresa_id", c.eid).not("ghl_id", "is", null);
  if (error) throw new Error(error.message);
  const tengo = new Set((ya ?? []).map((x) => x.ghl_id)), fuera = new Set(p.omitir ?? []), errores: { id: string; error: string }[] = [], otroFirmante: string[] = [], sinFirma: string[] = [];
  const leidos: { d: DocGhl; l: Leido }[] = [];
  for (const d of ds) if (!tengo.has(d._id) && !fuera.has(d._id)) try { leidos.push({ d, l: leerDoc(d) }); } catch (e) { errores.push({ id: d._id, error: (e as Error).message }); }
  leidos.sort((a, b) => a.l.firmado_at.localeCompare(b.l.firmado_at));
  let hechos = 0, clientes = 0;
  await aTandas(leidos.slice(0, p.max ?? leidos.length), hasta, async ({ d, l }) => {
    try {
      const contacto = l.contacto ? (await ghl(c, `/contacts/${l.contacto}`).catch((e) => { if (/^GHL (400|404)/.test(e.message)) return {}; throw e; })).contact : null;
      const pdf = await pdfDe(c, d, l.contacto);
      if (!pdf) throw new Error("no se ha podido bajar el PDF firmado");
      if (!l.propio) otroFirmante.push(d._id);
      if (!l.firma) sinFirma.push(d._id);
      if (p.simular) { hechos++; return; }
      const ruta = `${c.eid}/ghl-${d._id}.pdf`, sube = await db.storage.from(CUBO).upload(ruta, pdf, { contentType: "application/pdf", upsert: true });
      if (sube.error) throw new Error(sube.error.message);
      const valores = Object.fromEntries(Object.entries({ nombre: l.nombre, dni: l.dni, domicilio: l.domicilio, comentarios: l.comentarios, programa: l.programa, duracion: l.equipo ? "" : duracionDe(await textoPdf(pdf).catch(() => ""), l.titulo) }).filter(([, v]) => v));
      const r = await traer({ empresa_id: c.eid, propio: l.propio, contacto: { id: l.contacto, nombre: l.nombre, email: l.email, telefono: contacto?.phone ?? null },
        contrato: { ghl_id: d._id, para: l.equipo ? "equipo" : "cliente", titulo: l.titulo, programa: l.programa, valores, enviado_at: l.enviado_at, firmado_at: l.firmado_at, firma: { imagen: l.firma, ip: "", agente: "", huella: "" }, pdf_ruta: ruta } });
      hechos++; if (r.nuevo) clientes++;
    } catch (e) { errores.push({ id: d._id, error: (e as Error).message.slice(0, 200) }); }
  });
  return { en_ghl: ds.length, ya_estaban: tengo.size, omitidos: ds.filter((d) => fuera.has(d._id)).length, traidos: hechos, clientes_nuevos: clientes, pendientes: leidos.length - hechos, firma_otra_persona: otroFirmante, sin_imagen_de_firma: sinFirma, errores };
}

async function duraciones(c: Cred, p: { simular?: boolean; max?: number }, hasta: number) {
  const { data, error } = await db.from("mkt_contratos").select("id,numero,titulo,pdf_ruta,valores").eq("empresa_id", c.eid).eq("para", "cliente").not("ghl_id", "is", null).not("pdf_ruta", "is", null).is("valores->>duracion", null).order("numero");
  if (error) throw new Error(error.message);
  const errores: { numero: string; error: string }[] = [], sinDuracion: string[] = [], cuantas: Record<string, number> = {};
  let hechos = 0;
  await aTandas((data ?? []).slice(0, p.max ?? 1000), hasta, async (x) => {
    try {
      const f = await db.storage.from(CUBO).download(x.pdf_ruta);
      if (f.error) throw new Error(f.error.message);
      const d = duracionDe(await textoPdf(new Uint8Array(await f.data.arrayBuffer())), x.titulo);
      hechos++;
      if (!d) { sinDuracion.push(x.numero); return; }
      cuantas[d] = (cuantas[d] ?? 0) + 1;
      if (!p.simular) { const u = await db.from("mkt_contratos").update({ valores: { ...x.valores, duracion: d } }).eq("id", x.id); if (u.error) throw new Error(u.error.message); }
    } catch (e) { errores.push({ numero: x.numero, error: (e as Error).message.slice(0, 200) }); }
  });
  return { por_leer: data?.length ?? 0, leidos: hechos, duraciones: cuantas, sin_duracion: sinDuracion, errores };
}

async function clientes(c: Cred, p: { simular?: boolean; etiqueta?: string }, hasta: number) {
  const cs: J[] = [], etiqueta = p.etiqueta ?? "cliente";
  for (let page = 1; ; page++) {
    const j = await ghl(c, "/contacts/search", { cuerpo: { locationId: c.loc, page, pageLimit: 100, filters: [{ field: "tags", operator: "eq", value: etiqueta }] } });
    cs.push(...(j.contacts ?? []));
    if ((j.contacts ?? []).length < 100) break;
  }
  const { data: ya, error } = await db.from("mkt_cl_clientes").select("ghl:extra->>ghl").eq("empresa_id", c.eid).not("extra->>ghl", "is", null).limit(5000);
  if (error) throw new Error(error.message);
  const tengo = new Set((ya ?? []).map((x) => x.ghl)), pend = cs.filter((x) => !tengo.has(x.id)), errores: { id: string; error: string }[] = [];
  let hechos = 0, nuevos = 0;
  if (!p.simular) await aTandas(pend, hasta, async (x) => {
    try {
      const nombre = [x.firstNameRaw ?? x.firstName, x.lastNameRaw ?? x.lastName].filter(Boolean).join(" ").trim() || x.contactName || x.email || x.phone;
      const r = await traer({ empresa_id: c.eid, propio: true, contacto: { id: x.id, nombre, email: x.email ?? null, telefono: x.phone ?? null, alta: x.dateAdded ?? null } });
      hechos++; if (r.nuevo) nuevos++;
    } catch (e) { errores.push({ id: x.id, error: (e as Error).message.slice(0, 200) }); }
  });
  return { etiqueta, en_ghl: cs.length, ya_estaban: cs.length - pend.length, traidos: hechos, clientes_nuevos: nuevos, pendientes: pend.length - hechos, errores };
}

Deno.serve(async (req) => {
  const hasta = Date.now() + PRESUPUESTO_MS;
  const { data: cfg } = await db.from("mkt_config").select("valor").eq("clave", "sync_key").maybeSingle();
  if (!cfg?.valor || req.headers.get("x-sync-key") !== cfg.valor) return new Response("no autorizado", { status: 401 });
  try {
    const p = await req.json().catch(() => ({})), { data: crs, error } = await db.from("mkt_credenciales").select("empresa_id,secreto,datos").eq("herramienta", "ghl");
    if (error) throw new Error(error.message);
    const accion = new URL(req.url).searchParams.get("accion"), out: unknown[] = [];
    for (const x of crs ?? []) {
      const c: Cred = { eid: x.empresa_id, clave: x.secreto, loc: x.datos?.location_id };
      if (!c.clave || !c.loc || (p.empresa && p.empresa !== c.eid)) continue;
      if (accion === "contratos") out.push(await contratos(c, p, hasta));
      else if (accion === "duraciones") out.push(await duraciones(c, p, hasta));
      else if (accion === "clientes") out.push(await clientes(c, p, hasta));
      else return Response.json({ error: "Acción desconocida" }, { status: 400 });
    }
    return Response.json(out);
  } catch (e) { console.error("mkt-ghl-clientes:", (e as Error).message); return Response.json({ error: (e as Error).message.slice(0, 300) }, { status: 500 }); }
});
