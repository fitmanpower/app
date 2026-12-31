// Plantillas de WhatsApp desde Configuración › Plantillas de WhatsApp: verlas con su estado, crear una (revisión de Meta) y guardar el archivo
// de las que llevan foto, vídeo o PDF arriba. Solo en la cuenta que paga los mensajes de la app; la de Funnelchat no se toca.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { BUCKET, CUENTA_AJENA, ErrorMeta, graph, leerPlantilla, type NumeroOficial, tokenOficial } from "./meta.ts";
import { ARCHIVOS, errorArchivo, erroresPlantilla, type MediaPlantilla, type NuevaPlantilla, pedirAMeta, type PlantillaCuenta } from "./plantillas-wa.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
type Archivo = { ruta: string; mime: string; nombre: string };
const TABLA = "mkt_wa_plantilla_archivos";

function cuentaDe(n: NumeroOficial): string {
  if (!n.waba_id) throw new Error("Falta el «ID de la cuenta de WhatsApp» que paga los mensajes (Conexiones › WhatsApp)");
  if (n.waba_id === CUENTA_AJENA) throw new Error("Esa es la cuenta de Funnelchat: no se toca");
  return n.waba_id;
}
/** Archivos guardados en la app, por «nombre|idioma». */
export async function archivosDe(db: SupabaseClient, n: NumeroOficial): Promise<Map<string, Archivo>> {
  const { data, error } = await db.from(TABLA).select("nombre,idioma,ruta,mime,archivo").eq("empresa_id", n.empresa_id).eq("waba_id", n.waba_id ?? "");
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as Any[]).map((x) => [`${x.nombre}|${x.idioma}`, { ruta: x.ruta, mime: x.mime, nombre: x.archivo }]));
}

/** Todas las plantillas de la cuenta, estén como estén. */
export async function plantillasCuenta(db: SupabaseClient, n: NumeroOficial): Promise<PlantillaCuenta[]> {
  const waba = cuentaDe(n), tk = await tokenOficial(db, n.empresa_id, n.numero);
  const leer = async () => {
    const todas: Any[] = [];
    for (let i = 0, after = ""; i < 10; i++) {
      const j = await graph(tk, `${waba}/message_templates?${new URLSearchParams({ fields: "name,language,status,category,parameter_format,components,rejected_reason,quality_score", limit: "100", ...(after ? { after } : {}) })}`);
      todas.push(...(j.data ?? []));
      after = j.paging?.next ? j.paging?.cursors?.after ?? "" : "";
      if (!after) break;
    }
    return todas;
  };
  const [todas, archivos] = await Promise.all([leer(), archivosDe(db, n)]);
  const rutas = [...archivos.values()].map((a) => a.ruta), urls = new Map<string, string>();
  if (rutas.length) for (const x of (await db.storage.from(BUCKET).createSignedUrls(rutas, 3600)).data ?? []) if (x.path && x.signedUrl) urls.set(x.path, x.signedUrl);
  return todas.map((t) => {
    const p = leerPlantilla(t), c = (tipo: string) => (t.components ?? []).find((x: Any) => String(x.type).toUpperCase() === tipo), ej = c("BODY")?.example ?? {}, a = p.media ? archivos.get(`${p.nombre}|${p.idioma}`) : null;
    const nombrados = new Map<string, string>(((ej.body_text_named_params ?? []) as Any[]).map((x) => [x.param_name, String(x.example ?? "")]));
    return {
      nombre: p.nombre, idioma: p.idioma, categoria: p.categoria, estado: String(t.status ?? ""), motivo: String(t.rejected_reason ?? ""), calidad: String(t.quality_score?.score ?? ""),
      titulo: p.cabecera, media: p.media, cuerpo: p.cuerpo, pie: p.pie,
      botones: ((c("BUTTONS")?.buttons ?? []) as Any[]).map((b) => (String(b.type).toUpperCase() === "URL" ? { tipo: "enlace" as const, texto: String(b.text ?? ""), url: String(b.url ?? "") } : { tipo: String(b.type).toUpperCase() === "QUICK_REPLY" ? "respuesta" as const : "otro" as const, texto: String(b.text ?? "") })),
      ejemplos: Object.fromEntries(p.variables.map((k) => [k, p.con_nombre ? nombrados.get(k) ?? "" : String(ej.body_text?.[0]?.[Number(k) - 1] ?? "")])),
      archivo: a ? { ...a, url: urls.get(a.ruta) ?? null } : null, no_vale: a ? null : p.no_vale,
    };
  });
}

/** Dirección firmada para que la pantalla suba el archivo directamente al almacén. */
export async function subidaPlantilla(db: SupabaseClient, eid: string, nombre: string): Promise<{ ruta: string; token: string }> {
  const { data: b } = await db.storage.getBucket(BUCKET);
  if (!b) await db.storage.createBucket(BUCKET, { public: false });
  const limpio = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_").slice(-80) || "archivo", ruta = `${eid}/plantillas/${crypto.randomUUID()}-${limpio}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(ruta);
  if (error) throw new Error(error.message);
  return { ruta, token: data.token };
}
/** Baja el archivo del almacén y comprueba que WhatsApp lo admite. */
async function bajar(db: SupabaseClient, eid: string, media: MediaPlantilla, a: Any): Promise<{ archivo: Archivo; blob: Blob }> {
  const ruta = String(a?.ruta ?? "");
  if (!ruta.startsWith(`${eid}/plantillas/`) || ruta.includes("..")) throw new Error(`Falta el archivo (${ARCHIVOS[media].pide})`);
  const { data, error } = await db.storage.from(BUCKET).download(ruta);
  if (error || !data) throw new Error("El archivo no ha terminado de subir. Prueba otra vez");
  const mime = data.type.split(";")[0], mal = errorArchivo(media, mime, data.size);
  if (mal) throw new Error(mal);
  return { blob: data, archivo: { ruta, mime, nombre: String(a?.nombre ?? "").replace(/[|\n]/g, " ").trim().slice(0, 120) || "archivo" } };
}
const fila = (n: NumeroOficial, nombre: string, idioma: string, a: Archivo) =>
  ({ empresa_id: n.empresa_id, waba_id: n.waba_id, nombre, idioma, ruta: a.ruta, mime: a.mime, archivo: a.nombre, at: new Date().toISOString() });

/** Sube el archivo de muestra a Meta, que lo pide para revisar la plantilla. Devuelve su identificador. */
async function subirAMeta(db: SupabaseClient, n: NumeroOficial, tk: string, a: Archivo, blob: Blob): Promise<string> {
  const { data: app } = await db.from("mkt_credenciales").select("datos").eq("empresa_id", n.empresa_id).eq("herramienta", "meta_app").maybeSingle();
  const appId = String((app?.datos as Any)?.app_id ?? "");
  if (!appId) throw new Error("Falta la app de Meta en Conexiones: hace falta para subir el archivo");
  const s = await graph(tk, `${appId}/uploads?${new URLSearchParams({ file_name: a.nombre, file_length: String(blob.size), file_type: a.mime })}`, { method: "POST" });
  const r = await graph(tk, String(s.id), { method: "POST", headers: { authorization: `OAuth ${tk}`, file_offset: "0", "content-type": a.mime }, body: blob, signal: AbortSignal.timeout(90000) });
  if (!r.h) throw new Error("Meta no ha aceptado el archivo. Prueba otra vez");
  return String(r.h);
}

/** Crea la plantilla en la cuenta que paga: Meta la revisa antes de que se pueda enviar. */
export async function crearPlantilla(db: SupabaseClient, n: NumeroOficial, x: Any): Promise<{ estado: string }> {
  const waba = cuentaDe(n), t = (v: unknown) => String(v ?? "");
  const p: NuevaPlantilla = {
    nombre: t(x?.nombre), idioma: t(x?.idioma), categoria: x?.categoria, titulo: t(x?.titulo), media: x?.media || null, cuerpo: t(x?.cuerpo), pie: t(x?.pie),
    ejemplos: Object.fromEntries(Object.entries(x?.ejemplos ?? {}).map(([k, v]) => [k, t(v)])),
    botones: (Array.isArray(x?.botones) ? x.botones : []).map((b: Any) => ({ tipo: ["enlace", "respuesta"].includes(b?.tipo) ? b.tipo : "otro", texto: t(b?.texto), url: t(b?.url) })),
  };
  const mal = erroresPlantilla(p);
  if (mal.length) throw new Error(mal.join(". "));
  const tk = await tokenOficial(db, n.empresa_id, n.numero), arriba = p.media ? await bajar(db, n.empresa_id, p.media, x.archivo) : null;
  const handle = arriba ? await subirAMeta(db, n, tk, arriba.archivo, arriba.blob) : undefined;
  let estado = "PENDING";
  try {
    const j = await graph(tk, `${waba}/message_templates`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pedirAMeta(p, handle)), signal: AbortSignal.timeout(40000) });
    estado = String(j.status ?? "PENDING");
  } catch (e) {
    if (!(e instanceof ErrorMeta) || e.definitivo) throw e;
    // Puede haberse creado: se guarda su archivo sin pisar el de otra con el mismo nombre.
    if (arriba) await db.from(TABLA).upsert(fila(n, p.nombre, p.idioma, arriba.archivo), { onConflict: "empresa_id,waba_id,nombre,idioma", ignoreDuplicates: true });
    throw new Error("Meta no ha contestado a tiempo. Actualiza la lista antes de repetir: puede que ya esté creada");
  }
  if (arriba) {
    const { error } = await db.from(TABLA).upsert(fila(n, p.nombre, p.idioma, arriba.archivo), { onConflict: "empresa_id,waba_id,nombre,idioma" });
    if (error) throw new Error(`La plantilla se ha enviado a revisión, pero su archivo no se ha guardado: súbelo desde la lista (${error.message})`);
  }
  return { estado };
}

/** El archivo de muestra con el que se creó la plantilla en Meta (p. ej. las copiadas de Funnelchat) → al almacén de la app. */
async function traerDeMeta(db: SupabaseClient, eid: string, media: MediaPlantilla, muestra: unknown, nombre: string): Promise<{ ruta: string; nombre: string }> {
  let u: URL;
  try { u = new URL(String(muestra ?? "")); } catch { throw new Error("Meta no tiene el archivo de esta plantilla: súbelo desde tu ordenador"); }
  if (u.protocol !== "https:" || !/(^|\.)(fbsbx\.com|facebook\.com|fbcdn\.net|whatsapp\.net)$/.test(u.hostname)) throw new Error("Dirección de archivo no esperada");
  const r = await fetch(u, { signal: AbortSignal.timeout(40000) }).catch(() => null); // sin token: la dirección ya va firmada
  if (!r?.ok) throw new Error("Meta no ha dado el archivo: súbelo desde tu ordenador");
  const bytes = new Uint8Array(await r.arrayBuffer()), dice = (r.headers.get("content-type") ?? "").split(";")[0];
  const mime = String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-" ? "application/pdf" : dice, mal = errorArchivo(media, mime, bytes.length);
  if (mal) throw new Error(mal);
  const ext = { image: mime === "image/png" ? ".png" : ".jpg", video: ".mp4", document: ".pdf" }[media], limpio = nombre.trim() || "archivo", final = limpio.toLowerCase().endsWith(ext) ? limpio : limpio + ext;
  const ruta = `${eid}/plantillas/${crypto.randomUUID()}${ext}`;
  const { error } = await db.storage.from(BUCKET).upload(ruta, bytes, { contentType: mime });
  if (error) throw new Error("Almacén: " + error.message);
  return { ruta, nombre: final };
}
/** Pone (o cambia) el archivo con el que se envía una plantilla que ya existe. No cambia nada en Meta. */
export async function archivoPlantilla(db: SupabaseClient, n: NumeroOficial, nombre: string, idioma: string, a: Any): Promise<void> {
  const waba = cuentaDe(n), tk = await tokenOficial(db, n.empresa_id, n.numero);
  const j = await graph(tk, `${waba}/message_templates?${new URLSearchParams({ fields: "name,language,status,category,parameter_format,components", name: nombre, limit: "100" })}`);
  const t = ((j.data ?? []) as Any[]).find((x) => x.name === nombre && x.language === idioma), media = t ? leerPlantilla(t).media : null;
  if (!media) throw new Error("Esa plantilla no existe o no lleva ningún archivo arriba");
  const muestra = (t.components ?? []).find((x: Any) => String(x.type).toUpperCase() === "HEADER")?.example?.header_handle?.[0];
  const { archivo } = await bajar(db, n.empresa_id, media, a?.de_meta ? await traerDeMeta(db, n.empresa_id, media, muestra, String(a.nombre ?? "")) : a);
  const { error } = await db.from(TABLA).upsert(fila(n, nombre, idioma, archivo), { onConflict: "empresa_id,waba_id,nombre,idioma" });
  if (error) throw new Error(error.message);
}
