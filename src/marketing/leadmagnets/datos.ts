// Datos del módulo de lead magnets: mkt_lead_magnets (con página), mkt_recursos_lm, respuestas y su enlace corto (mkt_enlaces).
import { supabase } from "@/lib/supabase";
import { fallo } from "../datos/sesion";
import { guardarEnlace } from "../datos/perfil";
import { claveCta, idLM } from "../logica/contenido";
import { configVacia, entregaVacia, normalizar, slugDe, type Caso, type Config, type Entrega, type LMPublico, type TipoLM } from "./motor";

export type LM = {
  id: string; cta: string; nombre: string; estado: string; link: string; slug: string | null; enlace_slug: string | null; tipo: TipoLM | null; promesa: string;
  config: Config; pieza_ids: string[]; caso_ids: string[]; origen: "manual" | "auto_contenido"; auto_cfg: Record<string, unknown>; entrega_cfg: Entrega;
  publicado: boolean; actualizado: string;
  /** La página, si es a medida. En la lista no se lee (pesa). */
  html: string;
};
export type Metricas = { lead_magnet_id: string; visitas: number; semana: number; respuestas: number; pdf: number; cta: number; ultima: string | null; top: { p: string; v: string; n: number }[]; clics: { v: string; n: number }[] };
export type Categoria = "caso_exito" | "bloque_valor" | "objecion" | "cta";
export const CATEGORIAS: { k: Categoria; t: string; ico: string }[] = [
  { k: "caso_exito", t: "Casos de éxito", ico: "🏆" }, { k: "bloque_valor", t: "Bloques de valor", ico: "💡" }, { k: "objecion", t: "Objeciones", ico: "💬" }, { k: "cta", t: "Llamadas a la acción", ico: "👉" },
];
export type ContenidoRecurso = Partial<Caso> & { autorizado?: boolean; texto?: string };
export type Recurso = { id: string; categoria: Categoria; titulo: string; contenido: ContenidoRecurso; tags: string[]; activo: boolean; created_at: string };
export type Enlace = { slug: string; nombre: string; destino: string };

export const WEB = "https://team.fitmanpower.com";
export const pagina = (slug: string) => `${WEB}/lm/${slug}`;
export const corto = (slug: string) => `${WEB}/l/${slug}`;

const CAMPOS = "id,cta,nombre,estado,link,slug,enlace_slug,tipo,promesa,config,pieza_ids,caso_ids,origen,auto_cfg,entrega_cfg,publicado,actualizado";
const aLM = (f: Record<string, unknown>): LM => ({
  ...(f as unknown as LM), config: f.tipo ? normalizar(f.config, f.tipo as TipoLM) : configVacia("hibrido_2_pasos"),
  entrega_cfg: { ...entregaVacia(String(f.cta ?? "")), ...(f.entrega_cfg as Partial<Entrega>) }, pieza_ids: (f.pieza_ids as string[]) ?? [], caso_ids: (f.caso_ids as string[]) ?? [], html: String(f.html ?? ""),
});

export async function leerTodos(eid: string): Promise<LM[]> {
  const { data, error } = await supabase().from("mkt_lead_magnets").select(CAMPOS).eq("empresa_id", eid).order("actualizado", { ascending: false });
  fallo(error);
  return (data ?? []).map(aLM);
}
export async function leerUno(eid: string, id: string): Promise<LM | null> {
  const { data, error } = await supabase().from("mkt_lead_magnets").select(`${CAMPOS},html`).eq("empresa_id", eid).eq("id", id).maybeSingle();
  fallo(error);
  return data ? aLM(data) : null;
}
const legible = (e: { message: string; code?: string } | null) =>
  e?.code === "23505" ? { ...e, message: "Esa dirección /lm/… ya está cogida. Pon otra." } : e;

export async function guardar(eid: string, id: string, cambios: Partial<Omit<LM, "id" | "cta">>) {
  const { data, error } = await supabase().from("mkt_lead_magnets").update({ ...cambios, actualizado: new Date().toISOString() }).eq("empresa_id", eid).eq("id", id).select("id");
  fallo(legible(error));
  if (!data?.length) throw new Error("No se ha guardado: recarga la página y prueba otra vez.");
}

/** Crea la página de una palabra clave, sin publicar. Si la palabra ya estaba en el calendario se completa su ficha, sin perder nada. */
export async function crear(eid: string, d: { cta: string; tipo: TipoLM } & Partial<Pick<LM, "nombre" | "promesa" | "slug" | "config" | "caso_ids" | "pieza_ids" | "origen" | "auto_cfg" | "entrega_cfg" | "html">>): Promise<string> {
  const cta = claveCta(d.cta), id = idLM(cta), sb = supabase();
  if (!cta) throw new Error("Escribe la palabra clave.");
  const antes = await leerUno(eid, id);
  if (antes?.tipo) throw new Error(`${cta} ya tiene su lead magnet.`);
  const base = slugDe(d.slug || cta).padEnd(2, "0");
  const { data: usados, error: e1 } = await sb.from("mkt_lead_magnets").select("slug").like("slug", `${base}%`);
  fallo(e1);
  const cogidos = new Set((usados ?? []).map((x) => x.slug));
  let slug = base, i = 2;
  while (cogidos.has(slug)) slug = `${base.slice(0, 36)}-${i++}`;
  const fila = {
    slug, enlace_slug: slug, tipo: d.tipo, promesa: d.promesa ?? "", config: d.config ?? configVacia(d.tipo), pieza_ids: d.pieza_ids ?? [], caso_ids: d.caso_ids ?? [],
    origen: d.origen ?? "manual", auto_cfg: d.auto_cfg ?? {}, entrega_cfg: d.entrega_cfg ?? entregaVacia(cta), publicado: false, actualizado: new Date().toISOString(), html: d.html ?? "",
    nombre: antes?.nombre || d.nombre || "",
  };
  const { error } = antes ? await sb.from("mkt_lead_magnets").update(fila).eq("empresa_id", eid).eq("id", id)
    : await sb.from("mkt_lead_magnets").insert({ ...fila, empresa_id: eid, id, cta, estado: "Por preparar" });
  fallo(legible(error));
  return id;
}
export async function borrar(eid: string, id: string) {
  const { error } = await supabase().from("mkt_lead_magnets").delete().eq("empresa_id", eid).eq("id", id);
  fallo(error);
}

export async function leerMetricas(eid: string): Promise<Map<string, Metricas>> {
  const { data, error } = await supabase().rpc("mkt_lm_metricas", { eid });
  fallo(error);
  return new Map(((data ?? []) as Metricas[]).map((m) => [m.lead_magnet_id, m]));
}
/** Avisa cuando alguien contesta, descarga o pulsa WhatsApp (como mucho una vez cada 2 segundos). */
export function suscribirRespuestas(eid: string, alCambiar: () => void) {
  const sb = supabase();
  let t: ReturnType<typeof setTimeout> | null = null;
  const canal = sb.channel(`mkt_lm_r-${eid}-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "mkt_lead_magnet_respuestas", filter: `empresa_id=eq.${eid}` }, () => { t ??= setTimeout(() => { t = null; alCambiar(); }, 2000); })
    .subscribe();
  return () => { if (t) clearTimeout(t); sb.removeChannel(canal); };
}

/* ---------- enlace corto ---------- */
export async function leerEnlaces(eid: string): Promise<Map<string, Enlace>> {
  const { data, error } = await supabase().from("mkt_enlaces").select("slug,nombre,destino").eq("empresa_id", eid);
  fallo(error);
  return new Map(((data ?? []) as Enlace[]).map((e) => [e.slug, e]));
}
export async function apuntarEnlace(eid: string, lm: Pick<LM, "cta" | "slug" | "enlace_slug">, actual?: Enlace) {
  if (!lm.slug || !lm.enlace_slug) throw new Error("Falta la dirección.");
  try { await guardarEnlace(eid, lm.enlace_slug, actual?.nombre || `Lead magnet ${lm.cta}`, pagina(lm.slug)); }
  catch (e) { throw (e as { code?: string }).code === "42501" ? new Error(`/l/${lm.enlace_slug} ya lo usa otra cuenta. Pon otro enlace corto.`) : e; }
}

/* ---------- biblioteca ---------- */
export async function leerRecursos(eid: string): Promise<Recurso[]> {
  const { data, error } = await supabase().from("mkt_recursos_lm").select("id,categoria,titulo,contenido,tags,activo,created_at").eq("empresa_id", eid).order("created_at", { ascending: false });
  fallo(error);
  return (data ?? []) as Recurso[];
}
export async function guardarRecurso(eid: string, r: Omit<Recurso, "id" | "created_at"> & { id?: string }) {
  const fila = { categoria: r.categoria, titulo: r.titulo, contenido: r.contenido, tags: r.tags, activo: r.activo };
  const { error } = r.id ? await supabase().from("mkt_recursos_lm").update(fila).eq("id", r.id) : await supabase().from("mkt_recursos_lm").insert({ ...fila, empresa_id: eid });
  fallo(error);
}
export async function borrarRecurso(id: string) {
  const { error } = await supabase().from("mkt_recursos_lm").delete().eq("id", id);
  fallo(error);
}
export const esCaso = (r: Recurso) => r.categoria === "caso_exito";
export const usable = (r: Recurso) => r.activo && r.contenido.autorizado === true;

/** Los casos que saldrían en la página: los elegidos y, si está marcado, se completa con los últimos autorizados. */
export function casosDe(rs: Recurso[], ids: string[], c: Config["casos"]): Caso[] {
  const ok = rs.filter((r) => esCaso(r) && usable(r)), sel = ids.map((i) => ok.find((r) => r.id === i)).filter((r): r is Recurso => !!r);
  return [...sel, ...(c.auto ? ok.filter((r) => !ids.includes(r.id)) : [])].slice(0, c.max).map((r) => ({ ...r.contenido, id: r.id, nombre: r.contenido.nombre || r.titulo }));
}

/** Vista previa del equipo (con sesión): lo guardado, aunque no esté publicado. */
export async function leerParaPrueba(slug: string): Promise<LMPublico | null> {
  const sb = supabase();
  if (!(await sb.auth.getSession()).data.session) return null;
  const { data, error } = await sb.from("mkt_lead_magnets").select(`empresa_id,html,${CAMPOS}`).eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  const lm = aLM(data), rs = await leerRecursos(String(data.empresa_id));
  if (!lm.tipo) return null;
  return { ...paraVer(lm, rs), slug };
}
/** Lo que recibe la página, hecho con lo que hay en el editor. */
export function paraVer(lm: LM, rs: Recurso[]): LMPublico {
  return {
    slug: lm.slug ?? "", html: lm.html, cta: lm.cta, nombre: lm.nombre, tipo: lm.tipo as TipoLM, promesa: lm.promesa, config: lm.config, casos: casosDe(rs, lm.caso_ids, lm.config.casos),
    recursos: (lm.config.recurso_ids ?? []).map((i) => rs.find((r) => r.id === i && r.activo && !esCaso(r))).filter((r): r is Recurso => !!r)
      .map((r) => ({ id: r.id, categoria: r.categoria, titulo: r.titulo, texto: r.contenido.texto ?? "" })),
  };
}

/* ---------- agente de IA ---------- */
export type CambiosIA = { nombre?: string; promesa?: string; config?: Config; mensaje_envio?: string; instrucciones_ia?: string };
/** Un mensaje al agente y lo que contestó. Si cambió algo, trae la versión entera (html o cambios.config). */
export type Turno = { id: string; peticion: string; respuesta: string; estado: "haciendo" | "lista" | "error"; html: string | null; cambios: CambiosIA | null; avisos: string[]; created_at: string };
const leerFallo = async (error: unknown) => {
  const r = (error as { context?: Response }).context, j = r && typeof r.json === "function" ? await r.json().catch(() => null) : null;
  return new Error(j?.error || "La IA no está disponible ahora mismo.");
};
export async function leerCharla(eid: string, id: string): Promise<Turno[]> {
  const { data, error } = await supabase().from("mkt_lm_charla").select("id,peticion,respuesta,estado,html,cambios,avisos,created_at").eq("empresa_id", eid).eq("lead_magnet_id", id)
    .order("created_at", { ascending: false }).limit(30);
  fallo(error);
  // Si la función se cortó a medias, la fila se queda en «haciendo»: a los 7 minutos se da por fallida.
  return ((data ?? []) as Turno[]).reverse().map((t) => (t.estado === "haciendo" && Date.now() - Date.parse(t.created_at) > 7 * 60e3 ? { ...t, estado: "error", respuesta: "Se cortó antes de terminar. Vuelve a pedirlo." } : t));
}
/** Manda un mensaje con la página tal como está en el editor. Contesta en segundo plano: aparece en la charla aunque se cierre la app. */
export async function pedirAlAgente(eid: string, lm: Pick<LM, "id" | "nombre" | "promesa" | "config" | "html">, mensaje: string) {
  const { error } = await supabase().functions.invoke("mkt-ia-lead-magnet", { body: { accion: "charla", empresa: eid, id: lm.id, mensaje, nombre: lm.nombre, promesa: lm.promesa, config: lm.config, html: lm.html } });
  if (error) throw await leerFallo(error);
}
/** Guarda en la charla una página traída de fuera, para poder volver a ella. */
export async function apuntarTraida(eid: string, id: string, html: string) {
  const sb = supabase(), { data } = await sb.auth.getSession();
  const { error } = await sb.from("mkt_lm_charla").insert({ empresa_id: eid, lead_magnet_id: id, autor: data.session?.user.id, estado: "lista", peticion: "He traído una página ya hecha.", respuesta: "Página cargada.", html });
  fallo(error);
}

/* ---------- contenido → lead magnet → envío ---------- */
export type Generado = { cta: string; nombre: string; promesa: string; tipo: TipoLM; config: Config; caso_ids: string[]; entrega_cfg: Entrega; auto_cfg: Record<string, unknown>; avisos: string[] };
/** La IA lee la pieza y propone el lead magnet entero. No guarda nada. */
export async function generarDesdeContenido(eid: string, pieza: string, tipo: TipoLM): Promise<Generado> {
  const { data, error } = await supabase().functions.invoke("mkt-ia-lead-magnet", { body: { accion: "generar", empresa: eid, pieza, tipo } });
  if (error) throw await leerFallo(error);
  return data as Generado;
}
export type EntregaLista = { id: string; cta: string; pagina: string; enlace: string; enlace_destino: string | null; enlace_al_dia: boolean; proveedor: string; mensaje_envio: string; instrucciones_ia: string; auto_publicar: boolean };
/** Qué se envía a quien escribe una palabra clave (rpc mkt_lm_por_palabra, la misma que usará la IA interna). null = no hay ninguno publicado. */
export async function porPalabra(eid: string, palabra: string): Promise<EntregaLista | null> {
  const { data, error } = await supabase().rpc("mkt_lm_por_palabra", { eid, palabra });
  fallo(error);
  return data as EntregaLista | null;
}
