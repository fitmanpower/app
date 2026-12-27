// Lectura y guardado de onboardings (mkt_onb_*). Empezarlos, el grupo de WhatsApp y los pasos del cliente los lleva la función mkt-onboarding.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";
import { claveFoto, conBase, pantallaAlDia, type Contenido, type FotoGrupo, type Grupo, type Hechos, type Pantalla, type Resultado, type TipoPaso } from "./onboarding";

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
/** Imagen de una explicación: pública, porque la ve el cliente sin entrar en la app. */
export async function subirImagen(eid: string, f: File): Promise<string> {
  if (!f.type.startsWith("image/")) throw new Error("Tiene que ser una imagen.");
  if (f.size > 10 * 1024 * 1024) throw new Error("La imagen puede ocupar como mucho 10 MB.");
  const ext = (f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, ""), ruta = `onboarding/${eid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`, c = supabase().storage.from("mkt-portadas");
  const { error } = await c.upload(ruta, f, { upsert: false, contentType: f.type });
  if (error) throw new Error("No se pudo subir: " + error.message);
  return c.getPublicUrl(ruta).data.publicUrl;
}

/** El emoji sobre su color, en un cuadrado: es lo que WhatsApp admite como foto de grupo. */
async function dibujarEmoji(f: FotoGrupo): Promise<File> {
  const c = document.createElement("canvas"), x = c.getContext("2d")!; c.width = c.height = 640;
  x.fillStyle = f.fondo || "#f9b900"; x.fillRect(0, 0, 640, 640);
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
/** Antes de guardar: dibuja y sube las fotos de emoji que hayan cambiado. */
export async function conFotos(eid: string, c: Contenido): Promise<Contenido> {
  const lista = async (f: FotoGrupo): Promise<FotoGrupo> => (!f.emoji || (f.url && f.hecha === claveFoto(f)) ? f : { ...f, url: await subirImagen(eid, await dibujarEmoji(f)), hecha: claveFoto(f) });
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
  if (de.cita) { const { data, error } = await supabase().from("mkt_compras").select("id").eq("cita_id", de.cita).eq("estado", "activa").limit(1); fallo(error); compra = data?.[0]?.id as string | undefined; if (!compra) return []; }
  const { data, error } = await supabase().rpc("mkt_onb_ventas", { eid, p_compra: compra ?? null });
  if (aunNo(error)) return [];
  fallo(error); return (data ?? []) as VentaOnb[];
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
export const llevarGrupo = (id: string, modo: "nuevo" | "previo" | "enlace" | "faltan" | "dentro", url?: string) => llamar<{ grupo: Grupo }>("grupo", { id, modo, url }, true);
export const marcarPaso = (id: string, paso: string, hecho: boolean) => llamar<{ terminado: boolean }>("marcar", { id, paso, hecho }, true);
export const repetirAccion = (id: string, que: string) => llamar<{ accion?: Resultado }>("repetir", { id, que }, true);
export const reenviar = (id: string) => llamar<{ para: string }>("reenviar", { id }, true);
export const anular = (id: string) => llamar<{ ok: true }>("anular", { id }, true);
export const enlaceDe = (token: string) => `${window.location.origin}/bienvenida/${token}`;

// ───── Cliente ─────
export type PasoCliente = { id: string; tipo: TipoPaso; titulo: string; texto: string; opcional: boolean; hecho: boolean; abierto: boolean; enlace?: string | null; piezas?: { id: string; t: string; opcional: boolean; foto: boolean; archivos: { id: string; nombre: string }[] }[]; url?: string; entero?: boolean; boton?: string; pantallas?: Pantalla[] };
export type LeidoCliente = { estado: "en_curso" | "terminado" | "anulado"; titulo: string; texto: string; pasos: PasoCliente[]; fin: { titulo: string; texto: string }; app: { ios: string; android: string; texto: string }; grupo: { url: string } | null; datos: { nombre: string; email: string; tel: string } };
export const leerComoCliente = (t: string) => llamar<LeidoCliente>("leer", { t }, false);
export const hechoCliente = (t: string, paso: string) => llamar<{ terminado: boolean }>("hecho", { t, paso }, false);
export const evaluacionCliente = (t: string, paso: string, a: Record<string, unknown>) => llamar<{ terminado: boolean }>("evaluacion", { t, paso, a }, false);
export const quitarArchivo = (t: string, id: string) => llamar<{ ok: true }>("quitar", { t, id }, false);
export async function subirArchivo(t: string, paso: string, pieza: string, f: File, mini: string | null) {
  const x = await llamar<{ id: string; url: string }>("subir", { t, paso, pieza, nombre: f.name, mime: f.type, bytes: f.size }, false);
  const r = await fetch(x.url, { method: "PUT", headers: { "content-type": f.type || "application/octet-stream" }, body: f }).catch(() => null);
  if (!r?.ok) throw new Error("No se ha podido subir. Mira tu conexión y prueba otra vez.");
  await llamar("subido", { t, id: x.id, mini }, false);
}
