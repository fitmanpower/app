// Grabaciones de pantalla (nuestro «Loom»): tabla mkt_pantallas, comentarios y vídeo por trozos en el bucket privado mkt-pantallas.
import { supabase } from "@/lib/supabase";
import { fallo } from "@/marketing/datos/sesion";

export const BUCKET = "mkt-pantallas";
export type TipoPantalla = "normal" | "sop" | "feedback";
export type EstadoPantalla = "grabando" | "procesando" | "lista" | "error";
export type Linea = { s: number; t: string };
export type Recorte = { a: number; b: number };
export type ResumenPantalla = {
  resumen?: string; puntos?: string[]; tareas?: string[]; capitulos?: { s: number; t: string }[];
  bien?: string[]; mejorar?: string[];
};
export type Pantalla = {
  id: string; empresa_id: string; user_id: string; autor_nombre: string | null; autor_email: string | null;
  titulo: string; descripcion: string | null; tipo: TipoPantalla; estado: EstadoPantalla; motivo: string | null;
  video: { partes?: number; mime?: string; tam?: number; ancho?: number; alto?: number };
  audio: { partes?: number; mime?: string; path?: string };
  poster: string | null; duracion_s: number | null; recortes: Recorte[]; transcripcion: Linea[]; resumen: ResumenPantalla | null; resumen_modelo: string | null;
  compartir: "empresa" | "privado"; token: string; publico: boolean;
  sistema_id: string | null; carpeta_id: string | null; grabacion_id: string | null;
  para_equipo_id: string | null; para_email: string | null; para_nombre: string | null; visto_at: string | null; avisado_at: string | null;
  vistas: number; created_at: string; updated_at: string;
  carpeta_pan_id: string | null; cliente_id: string | null; persona_id: string | null; grupo_jid: string | null; coach_id: string | null; coach_nombre: string | null; coach_email: string | null;
  enviada: Envio[];
};
export type Envio = { canal: "grupo" | "whatsapp" | "instagram"; destino: string; nombre: string; at: string; por: string; mid?: string; auto?: boolean };
export const canalTxt = (c: Envio["canal"]) => (c === "grupo" ? "grupo de soporte" : c === "instagram" ? "Instagram" : "WhatsApp");
export type CarpetaPan = { id: string; empresa_id: string; padre_id: string | null; nombre: string; icono: string | null; orden: number; created_by: string | null };
export type PantallaFila = Omit<Pantalla, "transcripcion"> & { trozo?: string };
export type Comentario = { id: string; pantalla_id: string; user_id: string | null; externo?: boolean; emoji?: string | null; nombre: string | null; s: number | null; texto: string; created_at: string };

export const TIPOS_PANTALLA: Record<TipoPantalla, { t: string; ico: string; d: string }> = {
  normal: { t: "Vídeo", ico: "🎬", d: "Explica algo enseñando tu pantalla" },
  sop: { t: "SOP", ico: "📋", d: "Enseña cómo se hace una tarea: la IA escribe el SOP paso a paso y lo deja en Sistemas" },
  feedback: { t: "Feedback de llamada", ico: "💬", d: "Comenta una llamada grabada: le llega a quien la hizo" },
};

const COLS = "id,empresa_id,user_id,autor_nombre,autor_email,titulo,descripcion,tipo,estado,motivo,video,audio,poster,duracion_s,recortes,resumen,resumen_modelo,compartir,token,publico,sistema_id,carpeta_id,grabacion_id,para_equipo_id,para_email,para_nombre,visto_at,avisado_at,vistas,created_at,updated_at,carpeta_pan_id,cliente_id,persona_id,coach_id,coach_nombre,coach_email,enviada,grupo_jid";

export const ext = (mime?: string | null) => (String(mime ?? "").includes("mp4") ? "mp4" : "webm");
export const rutaParte = (p: { empresa_id: string; id: string }, letra: "v" | "a", n: number, mime?: string) => `${p.empresa_id}/${p.id}/${letra}-${String(n).padStart(5, "0")}.${ext(mime)}`;

export const mmss = (s: number) => {
  const t = Math.max(0, Math.floor(s)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0");
};
export const duracionTxt = (s: number | null) => (s == null ? "—" : s < 60 ? `${Math.round(s)} s` : mmss(s));

export type FiltroPantallas = { q?: string; vista?: "todas" | "mias" | "para_mi" | "sop" | "feedback" | "clientas"; email?: string; userId?: string; carpeta?: string | null; cliente?: string; persona?: string; grupo?: string };
export async function leerPantallas(eid: string, f: FiltroPantallas): Promise<PantallaFila[]> {
  const sb = supabase();
  let ids: string[] | null = null, trozos: Record<string, string> = {};
  const q = (f.q ?? "").trim();
  if (q) {
    const { data, error } = await sb.rpc("mkt_buscar_pantallas", { eid, q, lim: 200 });
    fallo(error);
    const r = (data ?? []) as { id: string; trozo: string }[];
    ids = r.map((x) => x.id);
    trozos = Object.fromEntries(r.map((x) => [x.id, x.trozo]));
    if (!ids.length) return [];
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- encadenar filtros desborda los tipos de supabase-js
  let c: any = sb.from("mkt_pantallas").select(COLS).eq("empresa_id", eid);
  if (ids) c = c.in("id", ids);
  if (f.vista === "mias" && f.userId) c = c.eq("user_id", f.userId);
  if (f.vista === "para_mi" && f.email) c = c.ilike("para_email", f.email);
  if (f.vista === "sop") c = c.eq("tipo", "sop");
  if (f.vista === "feedback") c = c.eq("tipo", "feedback");
  if (f.vista === "clientas") c = c.not("cliente_id", "is", null);
  if (f.carpeta) c = c.eq("carpeta_pan_id", f.carpeta);
  if (f.cliente) c = c.eq("cliente_id", f.cliente);
  if (f.persona) c = c.eq("persona_id", f.persona);
  if (f.grupo) c = c.eq("grupo_jid", f.grupo);
  const { data, error } = await c.order("created_at", { ascending: false }).limit(300);
  fallo(error);
  return ((data ?? []) as PantallaFila[]).map((x) => ({ ...x, recortes: x.recortes ?? [], trozo: trozos[x.id] }));
}
export async function leerPantalla(id: string): Promise<Pantalla | null> {
  const { data, error } = await supabase().from("mkt_pantallas").select("*").eq("id", id).maybeSingle();
  fallo(error);
  return data ? { ...(data as Pantalla), recortes: (data as Pantalla).recortes ?? [], transcripcion: (data as Pantalla).transcripcion ?? [] } : null;
}
export async function feedbackDeLlamada(grabacionId: string): Promise<PantallaFila[]> {
  const { data, error } = await supabase().from("mkt_pantallas").select(COLS).eq("grabacion_id", grabacionId).order("created_at", { ascending: false });
  fallo(error);
  return (data ?? []) as PantallaFila[];
}
export type CambiosPantalla = Partial<Pick<Pantalla, "carpeta_pan_id" | "cliente_id" | "persona_id" | "grupo_jid" | "coach_id" | "coach_nombre" | "coach_email" | "enviada" | "titulo" | "descripcion" | "recortes" | "transcripcion" | "resumen" | "compartir" | "publico" | "sistema_id" | "carpeta_id" | "estado" | "motivo" | "video" | "audio" | "poster" | "duracion_s">>;
export async function guardarPantalla(id: string, cambios: CambiosPantalla) {
  const { error } = await supabase().from("mkt_pantallas").update(cambios).eq("id", id);
  fallo(error);
}
export async function crearPantalla(fila: Partial<Pantalla> & { empresa_id: string }): Promise<Pantalla> {
  const { data, error } = await supabase().from("mkt_pantallas").insert(fila).select("*").single();
  fallo(error);
  return data as Pantalla;
}
/** Borra la grabación y sus archivos. */
export async function borrarPantalla(p: { id: string; empresa_id: string }) {
  const sb = supabase();
  const base = `${p.empresa_id}/${p.id}`;
  const { data: l } = await sb.storage.from(BUCKET).list(base, { limit: 5000 });
  if (l?.length) await sb.storage.from(BUCKET).remove(l.map((x) => `${base}/${x.name}`));
  const { error } = await sb.from("mkt_pantallas").delete().eq("id", p.id);
  fallo(error);
}
export async function marcarVista(id: string) { await supabase().rpc("mkt_pan_visto", { pid: id }); }
export async function sinVer(eid: string): Promise<number> {
  const { data } = await supabase().rpc("mkt_pan_sin_ver", { eid });
  return Number(data ?? 0);
}

/** Enlaces firmados de los trozos del vídeo (en orden). */
export async function enlacesVideo(p: Pick<Pantalla, "id" | "empresa_id" | "video">): Promise<string[]> {
  const n = Number(p.video?.partes ?? 0);
  if (!n) return [];
  const rutas = Array.from({ length: n }, (_, i) => rutaParte(p, "v", i, p.video?.mime));
  const { data, error } = await supabase().storage.from(BUCKET).createSignedUrls(rutas, 6 * 3600);
  fallo(error);
  return (data ?? []).map((x) => x.signedUrl ?? "").filter(Boolean);
}
/** Miniaturas firmadas de varias grabaciones a la vez. */
export async function posters(filas: { id: string; poster: string | null }[]): Promise<Record<string, string>> {
  const con = filas.filter((f) => f.poster);
  if (!con.length) return {};
  const { data } = await supabase().storage.from(BUCKET).createSignedUrls(con.map((f) => f.poster!), 6 * 3600);
  const out: Record<string, string> = {};
  (data ?? []).forEach((x, i) => { if (x.signedUrl) out[con[i].id] = x.signedUrl; });
  return out;
}

export async function leerComentarios(pid: string): Promise<Comentario[]> {
  const { data, error } = await supabase().from("mkt_pan_comentarios").select("*").eq("pantalla_id", pid).order("created_at");
  fallo(error);
  return (data ?? []) as Comentario[];
}
export async function comentar(c: { pantalla_id: string; empresa_id: string; nombre: string; s: number | null; texto: string; emoji?: string }) {
  const { error } = await supabase().from("mkt_pan_comentarios").insert(c);
  fallo(error);
}
export async function borrarComentario(id: string) {
  const { error } = await supabase().from("mkt_pan_comentarios").delete().eq("id", id);
  fallo(error);
}

/** Llamar a la función mkt-pantallas (procesar, resumir, sop…). */
export async function fnPan<T>(accion: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(`mkt-pantallas?accion=${accion}`, { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* sin cuerpo */ }
    throw new Error(msg);
  }
  return data as T;
}

/** Quién soy (para firmar grabaciones y comentarios): mi nombre del equipo o, si no estoy, mi email. */
let yoCache: { email: string; nombre: string; equipoId: string | null } | null = null;
export async function yo(eid: string): Promise<{ email: string; nombre: string; equipoId: string | null }> {
  if (yoCache) return yoCache;
  const sb = supabase();
  const { data: u } = await sb.auth.getUser();
  const email = (u.user?.email ?? "").toLowerCase();
  const { data: e } = email ? await sb.from("mkt_equipo").select("id,nombre").eq("empresa_id", eid).ilike("email", email).maybeSingle() : { data: null };
  const meta = (u.user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  yoCache = { email, nombre: (e as { nombre?: string } | null)?.nombre ?? meta.full_name ?? meta.name ?? email.split("@")[0], equipoId: (e as { id?: string } | null)?.id ?? null };
  return yoCache;
}

// ─────────────── carpetas
export async function leerCarpetasPan(eid: string): Promise<CarpetaPan[]> {
  const { data, error } = await supabase().from("mkt_pan_carpetas").select("*").eq("empresa_id", eid).order("orden").order("nombre");
  fallo(error);
  return (data ?? []) as CarpetaPan[];
}
export async function guardarCarpetaPan(c: Partial<CarpetaPan> & { empresa_id: string }): Promise<CarpetaPan> {
  const { id, ...resto } = c;
  const { data, error } = id
    ? await supabase().from("mkt_pan_carpetas").update(resto).eq("id", id).select("*").single()
    : await supabase().from("mkt_pan_carpetas").insert(resto).select("*").single();
  fallo(error);
  return data as CarpetaPan;
}
export async function borrarCarpetaPan(id: string) {
  const { error } = await supabase().from("mkt_pan_carpetas").delete().eq("id", id);
  fallo(error);
}
/** «Coaching › Clientas › Onboarding» */
export function rutaCarpeta(cs: CarpetaPan[], id: string | null): string {
  const out: string[] = [];
  let c = cs.find((x) => x.id === id);
  for (let i = 0; c && i < 10; i++) { out.unshift(c.nombre); c = cs.find((x) => x.id === c!.padre_id); }
  return out.join(" › ");
}

/** Enlace para verla sin entrar en la app (activa el enlace público si no lo estaba). */
export function enlacePublico(p: Pick<Pantalla, "token">) { return `${window.location.origin}/v/${p.token}`; }
/** Código para insertar el reproductor en cualquier página (iframe de /e/<token>, 16:9 y adaptable). */
export function codigoInsertar(p: Pick<Pantalla, "token" | "titulo">) {
  const t = p.titulo.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  return `<div style="position:relative;width:100%;aspect-ratio:16/9"><iframe src="${window.location.origin}/e/${p.token}" title="${t}" style="position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:12px" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
}

/** Guarda la miniatura (fotograma, 1200 px de ancho como mucho): es la imagen de la lista y de la vista previa del enlace al compartirlo. */
export async function subirMiniatura(p: Pick<Pantalla, "id" | "empresa_id">, img: CanvasImageSource, ancho: number, alto: number): Promise<string | null> {
  if (!ancho || !alto) return null;
  const c = document.createElement("canvas");
  const k = Math.min(1, 1200 / ancho);
  c.width = Math.round(ancho * k); c.height = Math.round(alto * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.8));
  if (!b) return null;
  const ruta = `${p.empresa_id}/${p.id}/poster.jpg`;
  const { error } = await supabase().storage.from(BUCKET).upload(ruta, b, { contentType: "image/jpeg", upsert: true });
  if (error) return null;
  await guardarPantalla(p.id, { poster: ruta });
  return ruta;
}
