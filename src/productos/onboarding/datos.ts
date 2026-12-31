// Lectura y guardado de onboardings (mkt_onb_*). Empezarlos, el grupo de WhatsApp y los pasos del cliente los lleva la función mkt-onboarding.
import { contrastar, quitarFondo, recorte } from "./logo";
import type { Escrito } from "./redactar";
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { claveFoto, conBase, pantallaAlDia, type Accion, type Contenido, tipoMedia, type FotoGrupo, type Grupo, type Hechos, type Imagen, type Media, type Pantalla, type Resultado, type TipoPaso } from "./onboarding";

export type Plantilla = { id: string; empresa_id: string; nombre: string; productos: string[]; contenido: Contenido; /** Sale al cerrar la venta de sus productos. */ activa: boolean; archivada: boolean; updated_at: string };
export type Guia = { id: string; empresa_id: string; nombre: string; pantallas: Pantalla[]; archivada: boolean; updated_at: string };
export type Onboarding = {
  id: string; token: string; plantilla_id: string | null; persona_id: string | null; compra_id: string | null; titulo: string; programa: string; cliente_nombre: string; cliente_email: string | null; cliente_telefono: string | null; coach: string | null; inicio: string | null;
  contenido: Contenido; pasos: Hechos; grupo: Grupo; acciones: Record<string, Resultado>; estado: "en_curso" | "terminado" | "anulado"; visto_at: string | null; terminado_at: string | null; acciones_at: string | null; created_at: string;
};
export type VentaOnb = { compra_id: string; persona_id: string | null; producto_id: string | null; programa: string; fecha: string; inicio: string | null; coach: string | null; nombre: string | null; email: string | null; telefono: string | null };
export type Archivo = { id: string; paso: string; pieza: string; ruta: string; nombre: string; mime: string | null };
const COLS = "id,token,plantilla_id,persona_id,compra_id,titulo,programa,cliente_nombre,cliente_email,cliente_telefono,coach,inicio,contenido,pasos,grupo,acciones,estado,visto_at,terminado_at,acciones_at,created_at";
const conC = <T extends { contenido: Contenido }>(x: T): T => ({ ...x, contenido: conBase(x.contenido) });
/** Recién publicado, un par de minutos sin las tablas todavía. */
const aunNo = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST202";

export async function leerPlantillas(eid: string): Promise<Plantilla[]> {
  const { data, error } = await supabase().from("mkt_onb_plantillas").select("*").eq("empresa_id", eid).eq("archivada", false).order("created_at");
  if (aunNo(error)) return [];
  fallo(error); return ((data ?? []) as Plantilla[]).map(conC);
}
export async function leerGuias(eid: string): Promise<Guia[]> {
  const { data, error } = await supabase().from("mkt_onb_guias").select("*").eq("empresa_id", eid).eq("archivada", false).order("created_at");
  if (aunNo(error)) return [];
  fallo(error); return ((data ?? []) as Guia[]).map((g) => ({ ...g, pantallas: g.pantallas.map(pantallaAlDia) }));
}
async function guardar(tabla: "mkt_onb_plantillas" | "mkt_onb_guias", p: { id?: string; empresa_id: string } & Record<string, unknown>): Promise<string> {
  const { id, ...resto } = p, fila = { ...resto, updated_at: new Date().toISOString() }, t = supabase().from(tabla);
  const { data, error } = await (id ? t.update(fila).eq("id", id) : t.insert(fila)).select("id");
  fallo(error); if (!data?.length) throw new Error("No tienes permiso para cambiarlo.");
  return data[0].id as string;
}
export const guardarPlantilla = (p: Partial<Plantilla> & { empresa_id: string }) => guardar("mkt_onb_plantillas", p);
export const guardarGuia = (g: Partial<Guia> & { empresa_id: string }) => guardar("mkt_onb_guias", g);
/** Asocia o quita un onboarding de un producto, sin tocar sus otros productos. */
export async function asociar(eid: string, plantilla: string, producto: string, si: boolean) {
  const p = (await leerPlantillas(eid)).find((x) => x.id === plantilla); if (!p) throw new Error("Ese onboarding ya no existe.");
  await guardarPlantilla({ id: p.id, empresa_id: eid, productos: [...p.productos.filter((x) => x !== producto), ...(si ? [producto] : [])] });
}
const MAX = 50 * 1024 * 1024;
async function publicar(eid: string, f: File): Promise<string> {
  const ext = (f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, ""), ruta = `onboarding/${eid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`, c = supabase().storage.from("mkt-portadas");
  const { error } = await c.upload(ruta, f, { upsert: false, contentType: f.type });
  if (error) throw new Error("No se pudo subir: " + error.message);
  return c.getPublicUrl(ruta).data.publicUrl;
}
/** Vídeo, foto, audio o documento para un WhatsApp o un ejercicio: público, porque lo abren WhatsApp y el cliente. */
export async function subirMedia(eid: string, f: File, solo?: Media["tipo"]): Promise<Media> {
  const tipo = tipoMedia(f.type || (/\.(mp4|mov|m4v|webm)$/i.test(f.name) ? "video/mp4" : ""));
  if (solo && tipo !== solo) throw new Error(solo === "video" ? "Tiene que ser un vídeo." : "Ese archivo no es del tipo que toca.");
  if (f.size > MAX) throw new Error(`${tipo === "video" ? "Ese vídeo" : "Ese archivo"} pesa ${Math.round(f.size / 1048576)} MB y el máximo son 50. Recórtalo o bájale la calidad a 720p.`);
  return { tipo, url: await publicar(eid, f), nombre: f.name.slice(0, 120), mime: f.type || undefined };
}
/** Imagen de una explicación: pública, porque la ve el cliente sin entrar en la app. */
export async function subirImagen(eid: string, f: File): Promise<string> {
  if (!f.type.startsWith("image/")) throw new Error("Tiene que ser una imagen.");
  if (f.size > 10 * 1024 * 1024) throw new Error("La imagen puede ocupar como mucho 10 MB.");
  return publicar(eid, f);
}

const logos = new Map<string, Promise<HTMLCanvasElement>>();
/** El logo sin fondo, sin márgenes y con los colores que haga falta para verse sobre «fondo». */
export function logoListo(url: string, fondo: string): Promise<HTMLCanvasElement> {
  const k = url + "|" + fondo, ya = logos.get(k); if (ya) return ya;
  const hacer = async () => {
    const i = new Image(); i.crossOrigin = "anonymous"; i.src = url; await i.decode().catch(() => { throw new Error("No se pudo abrir el logo del grupo."); });
    const e = Math.min(1, 640 / Math.max(i.width, i.height)), c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true })!; c.width = Math.max(1, Math.round(i.width * e)); c.height = Math.max(1, Math.round(i.height * e)); x.drawImage(i, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height); quitarFondo(d.data, c.width, c.height); contrastar(d.data, c.width, c.height, fondo); const r = recorte(d.data, c.width, c.height), z = document.createElement("canvas"); z.width = r.w; z.height = r.h; z.getContext("2d")!.putImageData(d, -r.x, -r.y); return z;
  };
  const p = hacer(); if (logos.size > 60) logos.clear(); logos.set(k, p); p.catch(() => logos.delete(k)); return p;
}
/** El emoji o el logo sobre su color, en un cuadrado: es lo que WhatsApp admite como foto de grupo. */
async function dibujarFoto(f: FotoGrupo): Promise<File> {
  const c = document.createElement("canvas"), x = c.getContext("2d")!; c.width = c.height = 640;
  x.fillStyle = f.fondo || "#f9b900"; x.fillRect(0, 0, 640, 640);
  if (f.logo) {
    const l = await logoListo(f.logo, x.fillStyle), k = Math.min(560 / Math.max(l.width, l.height), 600 / Math.hypot(l.width, l.height)); // que quepa en el círculo
    x.imageSmoothingQuality = "high"; x.drawImage(l, 320 - (l.width * k) / 2, 320 - (l.height * k) / 2, l.width * k, l.height * k); return aJpg(c);
  }
  x.font = '330px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.fillStyle = "#111"; x.textAlign = "center"; x.textBaseline = "alphabetic";
  const m = x.measureText(f.emoji!); x.fillText(f.emoji!, 320 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, 320 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  return aJpg(c);
}
const aJpg = (c: HTMLCanvasElement) => new Promise<File>((ok, no) => c.toBlob((b) => (b ? ok(new File([b], "grupo.jpg", { type: "image/jpeg" })) : no(new Error("No se pudo preparar la foto."))), "image/jpeg", 0.92));
/** Una foto cualquiera, recortada por el centro a cuadrado. */
export async function fotoCuadrada(f: File): Promise<File> {
  if (!f.type.startsWith("image/")) throw new Error("Tiene que ser una imagen.");
  const b = await createImageBitmap(f).catch(() => { throw new Error("Esa imagen no se puede abrir. Prueba con un JPG o un PNG."); }), l = Math.min(b.width, b.height), c = document.createElement("canvas"); c.width = c.height = 640;
  const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, 640, 640); x.drawImage(b, (b.width - l) / 2, (b.height - l) / 2, l, l, 0, 0, 640, 640); return aJpg(c);
}
/** Antes de guardar: dibuja y sube las fotos de emoji o logo que hayan cambiado. */
export async function conFotos(eid: string, c: Contenido): Promise<Contenido> {
  const lista = async (f: FotoGrupo): Promise<FotoGrupo> => (!claveFoto(f) || (f.url && f.hecha === claveFoto(f)) ? f : { ...f, url: await subirImagen(eid, await dibujarFoto(f)), hecha: claveFoto(f) });
  return { ...c, flujo: await Promise.all(c.flujo.map(async (r) => ({ ...r, haz: await Promise.all(r.haz.map(async (a) => {
    if (a.tipo !== "grupo" || !a.foto || a.foto.modo === "no") return a;
    const f = a.foto; return { ...a, foto: { ...f, ...(f.una ? { una: await lista(f.una) } : {}), ...(f.modo === "coach" && f.coach ? { coach: Object.fromEntries(await Promise.all(Object.entries(f.coach).map(async ([k, x]) => [k, await lista(x)] as const))) } : {}) } };
  })) }))) };
}

export async function leerOnboardings(eid: string, de: { compras?: string[]; id?: string } = {}): Promise<Onboarding[]> {
  if (de.compras && !de.compras.length) return [];
  let q = supabase().from("mkt_onboardings").select(COLS).eq("empresa_id", eid).order("created_at", { ascending: false }).limit(500);
  if (de.compras) q = q.in("compra_id", de.compras).neq("estado", "anulado");
  if (de.id) q = q.eq("id", de.id);
  const { data, error } = await q.overrideTypes<Onboarding[], { merge: false }>();
  if (aunNo(error)) return [];
  fallo(error); return (data ?? []).map(conC);
}
/** Sin nada, las ventas activas sin onboarding. Con una compra (o su llamada), solo esa. */
export async function leerVentas(eid: string, de: { compra?: string; cita?: string } = {}): Promise<VentaOnb[]> {
  let compra = de.compra;
  if (de.cita) { const { data, error } = await supabase().from("mkt_compras").select("id").eq("cita_id", de.cita).in("estado", ["activa", "reserva"]).limit(1); fallo(error); compra = data?.[0]?.id as string | undefined; if (!compra) return []; }
  const { data, error } = await supabase().rpc("mkt_onb_ventas", { eid, p_compra: compra ?? null });
  if (aunNo(error)) return [];
  fallo(error); return (data ?? []) as VentaOnb[];
}
/** El onboarding de la venta de cada llamada. */
export async function onboardingsDeCitas(eid: string, citas: string[]): Promise<Map<string, Onboarding>> {
  const de = new Map<string, string>(), m = new Map<string, Onboarding>();
  for (let i = 0; i < citas.length; i += 200) { const { data, error } = await supabase().from("mkt_compras").select("id,cita_id").eq("empresa_id", eid).in("cita_id", citas.slice(i, i + 200)); fallo(error); for (const x of data ?? []) de.set(x.id as string, x.cita_id as string); }
  const ids = [...de.keys()];
  for (let i = 0; i < ids.length; i += 200) for (const o of await leerOnboardings(eid, { compras: ids.slice(i, i + 200) })) if (!m.has(de.get(o.compra_id!)!)) m.set(de.get(o.compra_id!)!, o);
  return m;
}
export async function leerArchivos(id: string): Promise<Archivo[]> {
  const { data, error } = await supabase().from("mkt_onb_archivos").select("id,paso,pieza,ruta,nombre,mime").eq("onboarding_id", id).eq("listo", true).order("created_at");
  fallo(error); return (data ?? []) as Archivo[];
}
export async function abrirArchivo(ruta: string) {
  const w = window.open("", "_blank"), { data, error } = await supabase().storage.from("mkt-onboarding").createSignedUrl(ruta, 300);
  if (error || !data) { w?.close(); throw new Error("No se pudo abrir el archivo."); }
  if (w) { w.opener = null; w.location.href = data.signedUrl; } else window.location.href = data.signedUrl;
}
/** Lo que se busca, palabra a palabra, para «ilike». */
const palabras = (t: string) => t.trim().split(/\s+/).filter(Boolean).slice(0, 5).map((w) => `%${w.replace(/[%_\\]/g, "\\$&")}%`);
/** Librería de ejercicios de Clientes, para no volver a subir un vídeo que ya está. */
export async function buscarEjercicios(eid: string, t: string): Promise<{ id: string; nombre: string; video: string }[]> {
  let q = supabase().from("mkt_cl_ejercicios").select("id,nombre,video").eq("empresa_id", eid).like("video", "https://%").order("nombre").limit(12);
  for (const w of palabras(t)) q = q.ilike("nombre", w);
  const { data, error } = await q; fallo(error); return data ?? [];
}
/** Grabaciones de pantalla de la app que se pueden enseñar a un cliente (el feedback del equipo, nunca). */
export type Grabacion = { id: string; titulo: string; created_at: string };
export async function grabaciones(eid: string, t: string): Promise<Grabacion[]> {
  let q = supabase().from("mkt_pantallas").select("id,titulo,created_at").eq("empresa_id", eid).neq("tipo", "feedback").in("estado", ["lista", "procesando"]).order("created_at", { ascending: false }).limit(12);
  for (const w of palabras(t)) q = q.ilike("titulo", w);
  const { data, error } = await q; fallo(error); return data ?? [];
}
/** Su enlace para verla sin entrar en la app; si no lo tenía, se activa. */
export async function usarGrabacion(id: string): Promise<string> {
  const c = supabase().from("mkt_pantallas"), { data, error } = await c.select("token,publico,tipo").eq("id", id).maybeSingle(); fallo(error);
  if (!data) throw new Error("Esa grabación no existe o no la puedes ver.");
  if (data.tipo === "feedback") throw new Error("Esa grabación es un feedback para el equipo: no se puede enseñar a un cliente.");
  if (!data.publico) { const r = await supabase().from("mkt_pantallas").update({ publico: true }).eq("id", id).select("id"); fallo(r.error); if (!r.data?.length) throw new Error("Solo quien la grabó o un administrador puede activar su enlace."); }
  return `${window.location.origin}/v/${data.token}`;
}
// Para elegir en el editor. Quien no ve ese apartado se queda con la lista vacía.
type Cosa = { id: string; nombre: string };
export type PreguntaCond = { id: string; t: string; opciones: { v: string; t: string }[] };
export type Listas = { agendas: Cosa[]; formularios: (Cosa & { preguntas: PreguntaCond[] })[]; programas: Cosa[]; menus: Cosa[]; equipo: (Cosa & { telefono: string | null; email: string | null })[] };
export async function leerListas(eid: string): Promise<Listas> {
  const sb = supabase(), [f, p, m, e, a] = await Promise.all([
    sb.from("mkt_frm_formularios").select("id,nombre,publicado").eq("empresa_id", eid).eq("activo", true).not("publicado", "is", null).order("nombre"), sb.from("mkt_cl_programas").select("id,nombre").eq("empresa_id", eid).order("nombre"),
    sb.from("mkt_cl_menus").select("id,nombre").eq("empresa_id", eid).eq("tipo", "plantilla").order("nombre"), sb.from("mkt_equipo").select("id,nombre,telefono,email").eq("empresa_id", eid).eq("activo", true).order("nombre"),
    sb.from("mkt_agendas").select("id,nombre").eq("empresa_id", eid).eq("activo", true).order("nombre")]);
  type Pub = { preguntas?: { id: string; titulo: string; opciones?: { id: string; t: string }[] }[] };
  return { agendas: a.data ?? [], formularios: (f.data ?? []).map((x) => ({ id: x.id, nombre: x.nombre, preguntas: ((x.publicado as Pub | null)?.preguntas ?? []).filter((q) => q.opciones?.length).map((q) => ({ id: q.id, t: q.titulo, opciones: q.opciones!.map((o) => ({ v: o.id, t: o.t })) })) })),
    programas: p.data ?? [], menus: m.data ?? [], equipo: (e.data ?? []) as Listas["equipo"] };
}

// ───── Función mkt-onboarding ─────
const FN = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/mkt-onboarding`;
async function llamar<T>(accion: string, cuerpo: unknown, conSesion: boolean): Promise<T> {
  const cab: Record<string, string> = { "content-type": "application/json" };
  if (conSesion) { const { data } = await supabase().auth.getSession(); cab.authorization = `Bearer ${data.session?.access_token ?? ""}`; }
  const r = await fetch(`${FN}?accion=${accion}`, { method: "POST", headers: cab, body: JSON.stringify(cuerpo) }).catch(() => null);
  if (!r) throw new Error("No hay conexión. Prueba otra vez.");
  const j = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "Algo ha fallado. Prueba otra vez en un momento.");
  return j;
}
export type ModoGrupo = "previo" | "nuevo" | "no";
export type Preparado = { grupo: { crea: string | null; entran: { quien: string; clave: string; admin: boolean }[]; sin_tel: string[]; previo: string | null } | null };
type Venta = { empresa: string; compra: string; plantilla: string };
export const preparar = (v: Venta) => llamar<Preparado>("preparar", v, true);
export type Empezado = { id: string; enlace: string; /** Lo que ya está haciendo solo. */ hace?: string[] };
export const empezar = (v: Venta & { grupo?: ModoGrupo }) => llamar<Empezado>("crear", v, true);
/** Ha pagado una reserva: solo se crea su grupo. */
export const reservar = (v: Venta) => llamar<{ id: string }>("reservar", v, true);
/** Un enlace para alguien que no tiene una venta: basta con su nombre. */
export type SinVenta = { empresa: string; plantilla: string; nombre: string; telefono?: string; email?: string; programa?: string; coach?: string; /** El contrato ya preparado que firma dentro. */ contrato?: string | null; /** También el grupo, los mensajes y los emails. */ auto: boolean };
export const sacarEnlace = (v: SinVenta) => llamar<Empezado>("enlace", v, true);
/** Lo que ha contestado. «salud» = falta la evaluación inicial porque quien mira no la puede ver. */
export const leerRespuestas = (id: string) => llamar<{ texto: string; salud: boolean }>("respuestas", { id }, true);
export const llevarGrupo = (id: string, modo: "nuevo" | "previo" | "enlace" | "faltan" | "dentro", url?: string) => llamar<{ grupo: Grupo }>("grupo", { id, modo, url }, true);
export const marcarPaso = (id: string, paso: string, hecho: boolean) => llamar<{ terminado: boolean }>("marcar", { id, paso, hecho }, true);
export const repetirAccion = (id: string, que: string) => llamar<{ accion?: Resultado }>("repetir", { id, que }, true);
export const hechoAMano = (id: string, que: string) => llamar<{ ok: true }>("amano", { id, que }, true);
export const reenviar = (id: string) => llamar<{ para: string }>("reenviar", { id }, true);
export const anular = (id: string) => llamar<{ ok: true }>("anular", { id }, true);
/** Qué escribiría la IA si el cliente hubiera dicho eso. No manda nada. */
export const verEjemplo = (empresa: string, a: Accion, pasos: string[], dice: string) => llamar<Escrito>("ejemplo", { empresa, a, pasos, dice }, true);
/** La IA dibuja una ilustración y queda guardada. Pesa poco: la ve el cliente en el móvil. */
export async function ilustrar(eid: string, que: string): Promise<string> {
  const x = await llamar<{ mime: string; data: string }>("dibujar", { empresa: eid, que }, true), i = new Image(); i.src = `data:${x.mime};base64,${x.data}`; await i.decode();
  const k = Math.min(1, 1000 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height);
  return subirImagen(eid, await aJpg(c));
}
export const enlaceDe = (token: string) => `${window.location.origin}/bienvenida/${token}`;

// ───── Cliente ─────
export type PasoCliente = { id: string; tipo: TipoPaso; titulo: string; texto: string; opcional: boolean; hecho: boolean; abierto: boolean; enlace?: string | null; piezas?: { id: string; t: string; opcional: boolean; foto: boolean; video?: boolean; url?: string; texto?: string; archivos: { id: string; nombre: string }[] }[]; imagen?: Imagen | null; url?: string; entero?: boolean; boton?: string; pantallas?: Pantalla[] };
export type LeidoCliente = { estado: "en_curso" | "terminado" | "anulado"; titulo: string; texto: string; pasos: PasoCliente[]; fin: { titulo: string; texto: string }; app: { ios: string; android: string; texto: string }; grupo: { url: string } | null; datos: { nombre: string; email: string; tel: string } };
export const leerComoCliente = (t: string) => llamar<LeidoCliente>("leer", { t }, false);
export const hechoCliente = (t: string, paso: string) => llamar<{ terminado: boolean }>("hecho", { t, paso }, false);
export const evaluacionCliente = (t: string, paso: string, a: Record<string, unknown>) => llamar<{ terminado: boolean }>("evaluacion", { t, paso, a }, false);
/** Lo que ha dicho, escrito. El audio no se guarda. */
export async function dictarCliente(t: string, paso: string, pregunta: string, b: Blob): Promise<string> {
  const audio = await new Promise<string>((si, no) => { const r = new FileReader(); r.onload = () => si(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(new Error("No se ha podido leer el audio. Prueba otra vez.")); r.readAsDataURL(b); });
  return (await llamar<{ texto: string }>("dictar", { t, paso, pregunta, mime: b.type, audio }, false)).texto;
}
export const quitarArchivo = (t: string, id: string) => llamar<{ ok: true }>("quitar", { t, id }, false);
export async function subirArchivo(t: string, paso: string, pieza: string, f: File, mini: string | null, progreso?: (p: number) => void) {
  if (f.size > MAX) throw new Error(f.type.startsWith("video/") ? "Ese vídeo pesa más de 50 MB. Grábalo aquí con «Grabar vídeo» o recórtalo un poco." : "El archivo puede ocupar como mucho 50 MB.");
  const x = await llamar<{ id: string; url: string }>("subir", { t, paso, pieza, nombre: f.name, mime: f.type, bytes: f.size }, false);
  const ok = await new Promise<boolean>((fin) => { const r = new XMLHttpRequest(); r.open("PUT", x.url); r.setRequestHeader("content-type", f.type || "application/octet-stream"); r.upload.onprogress = (e) => { if (e.lengthComputable) progreso?.(e.loaded / e.total); }; r.onload = () => fin(r.status >= 200 && r.status < 300); r.onerror = r.onabort = () => fin(false); r.send(f); });
  if (!ok) throw new Error("No se ha podido subir. Mira tu conexión y prueba otra vez.");
  await llamar("subido", { t, id: x.id, mini }, false);
}
